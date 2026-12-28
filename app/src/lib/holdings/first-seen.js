// When a crypto account first appeared, where that is established: the day
// before it the account did not exist, which the daily balances and the
// holdings list must tell apart from "the books do not reach that far back".
//
// Established by, in this order:
// - `takeover`: the moment a wallet that existed before became the company's
//   (takeover/rule.js): before it the account held nothing of the company's,
//   whatever the chain shows, and the take-over's booking is its first,
// - `chain`: the asset's first transaction on the address, found by a reader
//   that read from the address's beginning (@le-space/chains history-start;
//   the wallet sync keeps it on the account as `firstSeen`),
// - `ledger`: the asset's first entry in an exchange's ledger read from the
//   exchange's own beginning (exchanges/kraken-sync.js),
// - `manual`: what a person states, with a reason (the daily balances'
//   settings) – for what no source can prove: a wallet imported from a file,
//   a chain whose reader does not see everything.
// Pure.

import { takeoverOf } from '../takeover/rule.js';

/** @typedef {Record<string, any>} Rec */

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * @typedef {object} AccountStart
 * @property {'takeover' | 'chain' | 'ledger' | 'manual'} source
 * @property {string} [at] ISO 8601: the instant of the first transaction or entry
 * @property {string} [day] YYYY-MM-DD: the day a person states
 * @property {string} [checkedOn] YYYY-MM-DD: when the source was read
 * @property {string} [reason] a person's reason
 */

/**
 * @typedef {object} ManualStart
 * @property {string} on YYYY-MM-DD: the account exists since this day
 * @property {string} reason
 */

/**
 * The stored statements, checked: by account id.
 *
 * @param {unknown} raw
 * @returns {Record<string, ManualStart>}
 */
export function manualStarts(raw) {
	/** @type {Record<string, ManualStart>} */
	const out = {};
	for (const [account, m] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
		const reason = String(m?.reason ?? '').trim();
		if (account.length > 200 || !DATE.test(String(m?.on ?? '')) || !reason) continue;
		out[account] = { on: String(m.on), reason: reason.slice(0, 500) };
	}
	return out;
}

/**
 * What a source proved of an account's start, as the sync stored it.
 *
 * @param {Rec} account
 * @returns {AccountStart | null}
 */
export function provenStart(account) {
	const f = account?.firstSeen;
	if (!f || typeof f !== 'object') return null;
	if (f.source !== 'chain' && f.source !== 'ledger') return null;
	if (typeof f.at !== 'string' || !Number.isFinite(Date.parse(f.at))) return null;
	return {
		source: f.source,
		at: new Date(f.at).toISOString(),
		...(DATE.test(String(f.checkedOn ?? '')) ? { checkedOn: String(f.checkedOn) } : {})
	};
}

/**
 * An account's established first appearance: its take-over, else what a
 * source proved, else what a person states; null when none.
 *
 * @param {Rec} account
 * @param {Record<string, ManualStart>} [manual]
 * @returns {AccountStart | null}
 */
export function accountStart(account, manual = {}) {
	const taken = takeoverOf(account);
	if (taken) return { source: 'takeover', at: new Date(taken.at).toISOString() };
	const proven = provenStart(account);
	if (proven) return proven;
	const m = Object.hasOwn(manual, String(account?.id)) ? manual[String(account.id)] : null;
	return m ? { source: 'manual', day: m.on, reason: m.reason } : null;
}
