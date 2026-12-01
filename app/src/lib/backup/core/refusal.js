// Why Aleph refused to keep a backup, as data (#1074, BK1): a code a page, an
// agent or a test can read, the amounts when Aleph named them, and whether
// asking again can work. No words here – the page picks them (i18n).
//
// Headless: nothing in `backup/core/` imports Svelte, the session, the
// catalogue or browser storage (eslint.config.js).
//
// A refusal reaches the app three ways:
//   - thrown while the run waits for Aleph's word: keeper.js
//     `BackupRefusedError`, kind `credits` with the two amounts, or kind
//     `rejected` with Aleph's error code;
//   - thrown by the bridge, when it signs: an error with the code
//     `ALEPH_BACKUP_REJECTED` (bridge/client.js) – why is only in its text;
//   - found later, on a row Aleph had answered `pending` for: the row's
//     `status: 'rejected'` and `errorCode` (recheck.js).

/**
 * Aleph's error codes for a message it refused, as its node software names
 * them (pyaleph `ErrorCode`, read 2026-12-01). Only those a STORE can get.
 */
export const ALEPH_ERROR = Object.freeze({
	INVALID_FORMAT: 0,
	INVALID_SIGNATURE: 1,
	PERMISSION_DENIED: 2,
	FILE_UNAVAILABLE: 4,
	BALANCE_INSUFFICIENT: 5,
	CREDIT_INSUFFICIENT: 6,
	STORE_REF_NOT_FOUND: 200,
	STORE_UPDATE_UPDATE: 201,
	INVALID_PAYMENT_METHOD: 202
});

/**
 * @typedef {'credits' | 'file-unavailable' | 'not-allowed' | 'invalid' | 'unknown'} RefusalCode
 *   `credits`: the paying account has too few; `file-unavailable`: Aleph could
 *   not fetch the file; `not-allowed`: the key that signed may not act for the
 *   account; `invalid`: the message itself is wrong; `unknown`: Aleph gave no
 *   code, or one not listed here
 * @typedef {'no' | 'after-credits' | 'after-grant' | 'maybe'} RefusalRetry
 *   whether a new STORE for the same file can be kept: never, once credits
 *   were added, once the key was granted, or nobody can tell
 * @typedef {object} Refusal
 * @property {RefusalCode} code
 * @property {RefusalRetry} retry
 * @property {number} [alephCode] Aleph's own code, when it gave one
 * @property {number} [credits] what the account has, when Aleph said
 * @property {number} [required] what a day of this file needs, when Aleph said
 */

/** @type {Record<number, [RefusalCode, RefusalRetry]>} */
const BY_ALEPH_CODE = {
	[ALEPH_ERROR.INVALID_FORMAT]: ['invalid', 'no'],
	[ALEPH_ERROR.INVALID_SIGNATURE]: ['invalid', 'no'],
	[ALEPH_ERROR.PERMISSION_DENIED]: ['not-allowed', 'after-grant'],
	[ALEPH_ERROR.FILE_UNAVAILABLE]: ['file-unavailable', 'no'],
	[ALEPH_ERROR.BALANCE_INSUFFICIENT]: ['credits', 'after-credits'],
	[ALEPH_ERROR.CREDIT_INSUFFICIENT]: ['credits', 'after-credits'],
	[ALEPH_ERROR.STORE_REF_NOT_FOUND]: ['invalid', 'no'],
	[ALEPH_ERROR.STORE_UPDATE_UPDATE]: ['invalid', 'no'],
	[ALEPH_ERROR.INVALID_PAYMENT_METHOD]: ['invalid', 'no']
};

/**
 * The refusal Aleph's error code stands for; without a code, or with one not
 * listed, `unknown` – asking again may or may not work.
 *
 * @param {unknown} alephCode
 * @returns {Refusal}
 */
export function refusalOfCode(alephCode) {
	if (!Number.isInteger(alephCode)) return { code: 'unknown', retry: 'maybe' };
	const n = Number(alephCode);
	const [code, retry] = BY_ALEPH_CODE[n] ?? ['unknown', 'maybe'];
	return { code, retry, alephCode: n };
}

/** @param {unknown} n */
const amount = (n) => (Number.isFinite(Number(n)) && n !== null && n !== '' ? Number(n) : null);

/**
 * What a thrown error says about a refusal, or null when it is no refusal
 * (the network, a timeout, a limit of the upload).
 *
 * @param {unknown} error
 * @returns {Refusal | null}
 */
export function refusalOfError(error) {
	const e = /** @type {any} */ (error);
	if (!e || typeof e !== 'object') return null;
	if (e.name === 'BackupRefusedError') {
		if (e.kind === 'credits') {
			const credits = amount(e.reason?.credits);
			const required = amount(e.reason?.required);
			return {
				code: 'credits',
				retry: 'after-credits',
				...(credits !== null ? { credits } : {}),
				...(required !== null ? { required } : {})
			};
		}
		return refusalOfCode(e.reason?.errorCode);
	}
	// The bridge signed, and Aleph refused it: the reason stayed in its words.
	if (e.code === 'ALEPH_BACKUP_REJECTED') return { code: 'unknown', retry: 'maybe' };
	return null;
}

/**
 * Why Aleph refused a backup of the history, or null for one it did not refuse.
 *
 * @param {{ status?: string, errorCode?: number } | null | undefined} record
 * @returns {Refusal | null}
 */
export function refusalOfRecord(record) {
	return record?.status === 'rejected' ? refusalOfCode(record.errorCode) : null;
}
