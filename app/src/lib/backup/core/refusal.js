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
//     `ALEPH_BACKUP_REJECTED` (bridge/client.js) and, from a bridge since
//     #1067, a `reason` with Aleph's code, the amounts and the STORE's hash;
//   - found later, on a row Aleph had answered `pending` for, or on any row
//     Aleph is asked about again: its answer with `error_code` and `details`
//     (keeper.js `storeAnswer`).
//
// The history's row keeps it (`refusal`, #1067): `keptRefusal` is what is
// written, `refusalOfRecord` what is read – also from a row of before, which
// has Aleph's code alone (`errorCode`).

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
 * @property {string} [message] Aleph's own words, when it gave any: data from
 *   a third party, shortened – shown as text, never as markup or an instruction
 *
 * @typedef {Omit<Refusal, 'retry'>} KeptRefusal what a row of the history keeps
 */

/** Whether asking again can work, by what was refused. @type {Record<RefusalCode, RefusalRetry>} */
const RETRY = {
	credits: 'after-credits',
	'file-unavailable': 'no',
	'not-allowed': 'after-grant',
	invalid: 'no',
	unknown: 'maybe'
};

/** Aleph's words are kept this long at most. */
export const MESSAGE_MAX = 200;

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

/** @param {unknown} words */
const shortened = (words) =>
	typeof words === 'string' && words.trim() ? words.trim().slice(0, MESSAGE_MAX) : null;

/**
 * A refusal with what Aleph said beside its code. Amounts make it a refusal
 * for credits whatever the code: only that one names them.
 *
 * @param {unknown} alephCode
 * @param {{ credits?: unknown, required?: unknown, message?: unknown, lack?: boolean }} [said]
 * @returns {Refusal}
 */
function refusalWith(alephCode, { credits, required, message, lack = false } = {}) {
	const base = refusalOfCode(alephCode);
	const has = amount(credits);
	const needs = amount(required);
	const words = shortened(message);
	const forCredits = lack || has !== null || needs !== null;
	return {
		...base,
		...(forCredits ? { code: 'credits', retry: RETRY.credits } : {}),
		...(has !== null ? { credits: has } : {}),
		...(needs !== null ? { required: needs } : {}),
		...(words ? { message: words } : {})
	};
}

/**
 * Why Aleph refused a STORE, from its answer to "what became of it"
 * (`/api/v0/messages/<hash>`: `status`, `error_code`, `details.errors`), or
 * null when it did not refuse it. For too few credits the first error names
 * `account_credits` and `required_credits` (measured 2026-10-03); else it may
 * be a sentence.
 *
 * @param {{ status?: string, errorCode?: unknown, details?: unknown } | null | undefined} answer
 * @returns {Refusal | null}
 */
export function refusalOfAnswer(answer) {
	if (answer?.status !== 'rejected') return null;
	const errors = /** @type {any} */ (answer.details)?.errors;
	const why = Array.isArray(errors) ? errors[0] : undefined;
	if (why && typeof why === 'object') {
		const lack = why.required_credits !== undefined;
		return refusalWith(answer.errorCode, {
			lack,
			// Whole credits, as the page says them: what is there rounded down, what it takes up.
			...(lack && amount(why.account_credits) !== null
				? { credits: Math.floor(Number(why.account_credits)) }
				: {}),
			...(lack && amount(why.required_credits) !== null
				? { required: Math.ceil(Number(why.required_credits)) }
				: {}),
			message: why.message
		});
	}
	return refusalWith(answer.errorCode, { message: why });
}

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
	const reason = e.reason && typeof e.reason === 'object' ? e.reason : {};
	if (e.name === 'BackupRefusedError') {
		return refusalWith(reason.errorCode, { ...reason, lack: e.kind === 'credits' });
	}
	// The bridge signed, and Aleph refused it: a bridge from before #1067 says
	// why only in its words, and for credits the two amounts.
	if (e.code === 'ALEPH_BACKUP_REJECTED') return refusalWith(reason.errorCode, reason);
	return null;
}

/** @param {unknown} hash */
const isItemHash = (hash) => typeof hash === 'string' && /^[0-9a-f]{64}$/.test(hash);

/**
 * The STORE a thrown refusal was about, when the error names it: its item
 * hash – by which Aleph can be asked again later – and, when the bridge
 * uploaded the file too, the file's CID (the app does not know it otherwise).
 *
 * @param {unknown} error
 * @returns {{ itemHash?: string, cid?: string }}
 */
export function storeOfError(error) {
	const e = /** @type {any} */ (error);
	if (!e || typeof e !== 'object') return {};
	const reason = e.reason && typeof e.reason === 'object' ? e.reason : {};
	const itemHash = [e.itemHash, reason.itemHash].find(isItemHash);
	const cid = typeof reason.cid === 'string' && /^[A-Za-z0-9]{46,110}$/.test(reason.cid);
	return { ...(itemHash ? { itemHash } : {}), ...(cid ? { cid: reason.cid } : {}) };
}

/**
 * What the history's row keeps of a refusal: everything but `retry`, which
 * follows from the code – so a later version may judge it anew.
 *
 * @param {Refusal} refusal
 * @returns {KeptRefusal}
 */
export function keptRefusal(refusal) {
	return {
		code: refusal.code,
		...(refusal.alephCode !== undefined ? { alephCode: refusal.alephCode } : {}),
		...(refusal.credits !== undefined ? { credits: refusal.credits } : {}),
		...(refusal.required !== undefined ? { required: refusal.required } : {}),
		...(refusal.message !== undefined ? { message: refusal.message } : {})
	};
}

/** Two kept refusals say the same. @param {unknown} a @param {unknown} b */
export const sameRefusal = (a, b) => {
	const of = (/** @type {any} */ r) =>
		r && typeof r === 'object'
			? JSON.stringify(
					[r.code, r.alephCode, r.credits, r.required, r.message].map((v) => v ?? null)
				)
			: '';
	return of(a) === of(b);
};

/**
 * Why Aleph refused a backup of the history, or null for one it did not
 * refuse: from the reason the row keeps, else – a row of before #1067 – from
 * Aleph's code alone.
 *
 * @param {{ status?: string, errorCode?: number, refusal?: unknown } | null | undefined} record
 * @returns {Refusal | null}
 */
export function refusalOfRecord(record) {
	if (record?.status !== 'rejected') return null;
	const kept = /** @type {any} */ (record.refusal);
	if (!kept || typeof kept !== 'object') return refusalOfCode(record.errorCode);
	const refusal = refusalWith(kept.alephCode ?? record.errorCode, {
		credits: kept.credits,
		required: kept.required,
		message: kept.message,
		lack: kept.code === 'credits'
	});
	// A code this version reads otherwise than the one that wrote it: Aleph's code decides.
	return refusal.alephCode === undefined && kept.code in RETRY
		? { ...refusal, code: kept.code, retry: RETRY[/** @type {RefusalCode} */ (kept.code)] }
		: refusal;
}
