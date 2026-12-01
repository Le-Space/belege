// A refusal as data: one case per way it reaches the app. Made-up amounts.
import { describe, expect, it } from 'vitest';

import { BackupRefusedError } from '../keeper.js';
import { ALEPH_ERROR, refusalOfCode, refusalOfError, refusalOfRecord } from './refusal.js';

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
