// What Aleph's answer changes on a row of the history. Made-up amounts.
import { describe, expect, it } from 'vitest';

import { rekeptPatch, settlePatch } from './settle.js';

/** Aleph's answer for too few credits, as measured: amounts as strings. */
const tooFew = {
	status: 'rejected',
	errorCode: 6,
	details: {
		errors: [{ account_credits: '12.9', min_runtime_days: 1, required_credits: '344.2' }]
	}
};

describe('settlePatch', () => {
	it('a pending row Aleph keeps: the status, and no reason', () => {
		expect(settlePatch({ status: 'pending' }, { status: 'processed' })).toEqual({
			status: 'processed',
			errorCode: undefined,
			refusal: undefined
		});
	});

	it('a pending row Aleph refuses: the status and why, with the amounts', () => {
		expect(settlePatch({ status: 'pending' }, tooFew)).toEqual({
			status: 'rejected',
			errorCode: 6,
			refusal: { code: 'credits', alephCode: 6, credits: 12, required: 345 }
		});
	});

	it('a row refused before the reason was kept gets it when Aleph still answers', () => {
		// With Aleph's code alone, as the card wrote it before #1067 …
		expect(settlePatch({ status: 'rejected', errorCode: 6 }, tooFew)?.refusal).toEqual({
			code: 'credits',
			alephCode: 6,
			credits: 12,
			required: 345
		});
		// … and with nothing at all, as a refusal during the run left it.
		expect(settlePatch({ status: 'rejected' }, { status: 'rejected', errorCode: 2 })).toEqual({
			status: 'rejected',
			errorCode: 2,
			refusal: { code: 'not-allowed', alephCode: 2 }
		});
	});

	it('keeps Aleph’s own words, shortened', () => {
		const patch = settlePatch(
			{ status: 'pending' },
			{ status: 'rejected', errorCode: 3, details: { errors: ['not authorized'] } }
		);
		expect(patch?.refusal).toEqual({ code: 'unknown', alephCode: 3, message: 'not authorized' });
		const long = settlePatch(
			{ status: 'pending' },
			{ status: 'rejected', errorCode: 0, details: { errors: ['x'.repeat(5_000)] } }
		);
		expect(long?.refusal?.message).toHaveLength(200);
	});

	it('nothing new writes nothing', () => {
		expect(settlePatch({ status: 'processed' }, { status: 'processed' })).toBeNull();
		const kept = settlePatch({ status: 'pending' }, tooFew);
		expect(settlePatch({ ...kept }, tooFew)).toBeNull();
		expect(
			settlePatch(
				{ status: 'rejected', errorCode: 4, refusal: { code: 'file-unavailable', alephCode: 4 } },
				{ status: 'rejected', errorCode: 4 }
			)
		).toBeNull();
	});

	it('a row kept again that still carries the old code loses it, once (#1069)', () => {
		const patch = settlePatch({ status: 'processed', errorCode: 5 }, { status: 'processed' });
		expect(patch).toEqual({ status: 'processed', errorCode: undefined, refusal: undefined });
		// As history.js updateBackup applies it: the field is gone, and the next answer changes nothing.
		const row = Object.fromEntries(
			Object.entries({ status: 'processed', errorCode: 5, ...patch }).filter(
				([, v]) => v !== undefined
			)
		);
		expect(row).toEqual({ status: 'processed' });
		expect(settlePatch(row, { status: 'processed' })).toBeNull();
	});

	it('a refusal Aleph has taken back: the reason goes with it', () => {
		expect(
			settlePatch(
				{ status: 'rejected', errorCode: 6, refusal: { code: 'credits', alephCode: 6 } },
				{ status: 'unknown' }
			)
		).toEqual({ status: 'unknown', errorCode: undefined, refusal: undefined });
	});

	it('no answer changes nothing', () => {
		expect(settlePatch({ status: 'pending' }, null)).toBeNull();
		expect(settlePatch({ status: 'pending' }, undefined)).toBeNull();
		expect(settlePatch({ status: 'pending' }, /** @type {any} */ ({}))).toBeNull();
	});
});

describe('rekeptPatch', () => {
	it('names the new order and takes the refusal off the row', () => {
		expect(rekeptPatch({ status: 'processed', itemHash: 'a'.repeat(64), sender: '0xabc' })).toEqual(
			{
				status: 'processed',
				itemHash: 'a'.repeat(64),
				sender: '0xabc',
				errorCode: undefined,
				refusal: undefined
			}
		);
		expect('sender' in rekeptPatch({ status: 'pending', itemHash: 'b'.repeat(64) })).toBe(false);
	});
});
