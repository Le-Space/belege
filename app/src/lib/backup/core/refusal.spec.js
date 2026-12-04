// A refusal as data: one case per way it reaches the app. Made-up amounts.
import { describe, expect, it } from 'vitest';

import { BackupRefusedError } from '../keeper.js';
import {
	ALEPH_ERROR,
	keptRefusal,
	refusalOfAnswer,
	refusalOfCode,
	refusalOfError,
	refusalOfRecord,
	sameRefusal,
	storeOfError
} from './refusal.js';

describe('refusalOfCode', () => {
	it('names what each of Aleph’s codes means, and whether asking again can work', () => {
		expect(refusalOfCode(ALEPH_ERROR.FILE_UNAVAILABLE)).toEqual({
			code: 'file-unavailable',
			retry: 'no',
			alephCode: 4
		});
		expect(refusalOfCode(ALEPH_ERROR.CREDIT_INSUFFICIENT)).toEqual({
			code: 'credits',
			retry: 'after-credits',
			alephCode: 6
		});
		expect(refusalOfCode(ALEPH_ERROR.BALANCE_INSUFFICIENT).code).toBe('credits');
		expect(refusalOfCode(ALEPH_ERROR.PERMISSION_DENIED)).toEqual({
			code: 'not-allowed',
			retry: 'after-grant',
			alephCode: 2
		});
		for (const n of [0, 1, 200, 201, 202]) {
			expect(refusalOfCode(n)).toEqual({ code: 'invalid', retry: 'no', alephCode: n });
		}
	});

	it('keeps a code it does not know, and does not guess', () => {
		expect(refusalOfCode(-1)).toEqual({ code: 'unknown', retry: 'maybe', alephCode: -1 });
		expect(refusalOfCode(3)).toEqual({ code: 'unknown', retry: 'maybe', alephCode: 3 });
	});

	it('is unknown without a code', () => {
		for (const none of [undefined, null, '4', 4.5, NaN]) {
			expect(refusalOfCode(none)).toEqual({ code: 'unknown', retry: 'maybe' });
		}
	});
});

describe('refusalOfError', () => {
	it('reads the amounts of a refusal for credits thrown while the run waits', () => {
		const e = new BackupRefusedError('credits', { credits: 12, required: 345 });
		expect(refusalOfError(e)).toEqual({
			code: 'credits',
			retry: 'after-credits',
			credits: 12,
			required: 345
		});
	});

	it('leaves out an amount Aleph did not name', () => {
		const e = new BackupRefusedError('credits', { credits: NaN, required: 345 });
		expect(refusalOfError(e)).toEqual({ code: 'credits', retry: 'after-credits', required: 345 });
	});

	it('reads Aleph’s code of any other refusal thrown while the run waits', () => {
		expect(refusalOfError(new BackupRefusedError('rejected', { errorCode: 4 }))).toEqual({
			code: 'file-unavailable',
			retry: 'no',
			alephCode: 4
		});
		expect(refusalOfError(new BackupRefusedError('rejected', { errorCode: null }))).toEqual({
			code: 'unknown',
			retry: 'maybe'
		});
	});

	it('reads the code with the amounts, and Aleph’s words, when the error carries them', () => {
		const e = new BackupRefusedError(
			'credits',
			{ errorCode: 6, credits: 12, required: 345, message: 'too few' },
			'a'.repeat(64)
		);
		expect(refusalOfError(e)).toEqual({
			code: 'credits',
			retry: 'after-credits',
			alephCode: 6,
			credits: 12,
			required: 345,
			message: 'too few'
		});
		expect(storeOfError(e)).toEqual({ itemHash: 'a'.repeat(64) });
	});

	it('reads what a bridge since #1067 reports as data', () => {
		const refused = (/** @type {Record<string, unknown>} */ reason) =>
			Object.assign(new Error('said in words'), {
				status: 402,
				code: 'ALEPH_BACKUP_REJECTED',
				reason
			});
		const credits = refused({ itemHash: 'b'.repeat(64), errorCode: 6, credits: 0, required: 162 });
		expect(refusalOfError(credits)).toEqual({
			code: 'credits',
			retry: 'after-credits',
			alephCode: 6,
			credits: 0,
			required: 162
		});
		expect(storeOfError(credits)).toEqual({ itemHash: 'b'.repeat(64) });
		// It uploaded the file too: the app learns its CID from the refusal.
		const cid = `Qm${'a'.repeat(44)}`;
		const put = refused({ itemHash: 'c'.repeat(64), errorCode: 2, cid });
		expect(refusalOfError(put)).toEqual({
			code: 'not-allowed',
			retry: 'after-grant',
			alephCode: 2
		});
		expect(storeOfError(put)).toEqual({ itemHash: 'c'.repeat(64), cid });
	});

	it('takes no item hash or CID that is not one', () => {
		const e = Object.assign(new Error('x'), {
			code: 'ALEPH_BACKUP_REJECTED',
			reason: { itemHash: '../etc', cid: 'https://example.com/x' }
		});
		expect(storeOfError(e)).toEqual({});
		expect(storeOfError(null)).toEqual({});
		expect(storeOfError(new TypeError('Failed to fetch'))).toEqual({});
	});

	it('knows a refusal the bridge reports, without its reason', () => {
		const e = Object.assign(new Error('said in words'), {
			status: 402,
			code: 'ALEPH_BACKUP_REJECTED'
		});
		expect(refusalOfError(e)).toEqual({ code: 'unknown', retry: 'maybe' });
	});

	it('is null for what is no refusal', () => {
		expect(refusalOfError(new TypeError('Failed to fetch'))).toBeNull();
		expect(refusalOfError(Object.assign(new Error('x'), { reason: 'signed-limit' }))).toBeNull();
		expect(
			refusalOfError(Object.assign(new Error('x'), { name: 'UploadTimeoutError' }))
		).toBeNull();
		expect(refusalOfError(null)).toBeNull();
		expect(refusalOfError('rejected')).toBeNull();
	});
});

describe('refusalOfAnswer', () => {
	it('is null for what Aleph did not refuse', () => {
		for (const status of ['processed', 'pending', 'unknown', 'forgotten']) {
			expect(refusalOfAnswer({ status, errorCode: 6 })).toBeNull();
		}
		expect(refusalOfAnswer(null)).toBeNull();
	});

	it('reads the amounts of a refusal for credits, in whole credits', () => {
		expect(
			refusalOfAnswer({
				status: 'rejected',
				errorCode: 6,
				details: { errors: [{ account_credits: '12.9', required_credits: '344.2' }] }
			})
		).toEqual({
			code: 'credits',
			retry: 'after-credits',
			alephCode: 6,
			credits: 12,
			required: 345
		});
	});

	it('reads a sentence Aleph gives as its words, and nothing from other shapes', () => {
		expect(
			refusalOfAnswer({ status: 'rejected', errorCode: 2, details: { errors: ['no grant'] } })
		).toEqual({ code: 'not-allowed', retry: 'after-grant', alephCode: 2, message: 'no grant' });
		for (const details of [
			undefined,
			null,
			'x',
			{ errors: 'x' },
			{ errors: [] },
			{ errors: [7] }
		]) {
			expect(refusalOfAnswer({ status: 'rejected', errorCode: 4, details })).toEqual({
				code: 'file-unavailable',
				retry: 'no',
				alephCode: 4
			});
		}
	});
});

describe('what a row keeps of a refusal', () => {
	it('everything but whether asking again can work, and reads back the same', () => {
		const why = refusalOfAnswer({
			status: 'rejected',
			errorCode: 6,
			details: { errors: [{ account_credits: '0', required_credits: '54' }] }
		});
		const kept = keptRefusal(/** @type {any} */ (why));
		expect(kept).toEqual({ code: 'credits', alephCode: 6, credits: 0, required: 54 });
		expect(refusalOfRecord({ status: 'rejected', errorCode: 6, refusal: kept })).toEqual(why);
	});

	it('a refusal for credits without Aleph’s code stays one', () => {
		const kept = keptRefusal({ code: 'credits', retry: 'after-credits', credits: 1, required: 2 });
		expect(refusalOfRecord({ status: 'rejected', refusal: kept })).toEqual({
			code: 'credits',
			retry: 'after-credits',
			credits: 1,
			required: 2
		});
	});

	it('is not read from a row Aleph did not refuse, and not from what is no reason', () => {
		expect(refusalOfRecord({ status: 'processed', refusal: { code: 'credits' } })).toBeNull();
		expect(refusalOfRecord({ status: 'rejected', errorCode: 4, refusal: 'x' })?.code).toBe(
			'file-unavailable'
		);
	});

	it('compares two of them by what they say', () => {
		expect(sameRefusal({ code: 'credits', alephCode: 6 }, { alephCode: 6, code: 'credits' })).toBe(
			true
		);
		expect(sameRefusal(undefined, undefined)).toBe(true);
		expect(sameRefusal(undefined, { code: 'unknown' })).toBe(false);
		expect(sameRefusal({ code: 'credits', credits: 1 }, { code: 'credits', credits: 2 })).toBe(
			false
		);
	});
});

describe('refusalOfRecord', () => {
	it('reads the code a row was given when Aleph refused it later', () => {
		expect(refusalOfRecord({ status: 'rejected', errorCode: 4 })?.code).toBe('file-unavailable');
		expect(refusalOfRecord({ status: 'rejected', errorCode: 6 })?.retry).toBe('after-credits');
	});

	it('is unknown for a refused row without a code', () => {
		expect(refusalOfRecord({ status: 'rejected' })).toEqual({ code: 'unknown', retry: 'maybe' });
	});

	it('is null for a row Aleph did not refuse, whatever code it still carries', () => {
		for (const status of ['processed', 'pending', 'unknown', 'forgotten']) {
			expect(refusalOfRecord({ status, errorCode: 4 })).toBeNull();
		}
		expect(refusalOfRecord(null)).toBeNull();
	});
});
