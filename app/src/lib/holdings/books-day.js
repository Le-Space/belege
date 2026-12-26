// The booking day of a movement that has a moment (#1236): the calendar day
// of that moment in the books' time zone, not the UTC day its source gave.
//
// A chain's block and an exchange's ledger entry carry an instant; their
// readers cut the day off its UTC text (`2026-12-31T23:30:00Z` → 31.12.). The
// Bestandsliste counts up to the balance-sheet date as an instant in the
// books' time zone (@le-space/holdings `cutoffAt`), where that movement is
// already on 01.01. For bookkeeping and inventory to cut at the same place
// (§ 252 Abs. 1 Nr. 5 HGB), the export, the statements and the realised
// result take the day from here.
//
// Nothing stored changes: `bookedOn` in the books stays the source's day (the
// fingerprint and the day's rate hang on it). The day is derived when the
// books are read, so a changed time zone applies at once. A booking that
// moved keeps the source's day as `sourceDay`.
//
// Only an account of kind wallet or exchange: a bank's booking day is the
// bank's, whatever time it adds. Pure.

import { isTimeZone, localDay } from '@le-space/holdings/cutoff';

/** @typedef {Record<string, any>} Rec */

/** Where no zone is set (holdings/settings.js `timeZone`). */
export const BOOKS_TIME_ZONE = 'Europe/Berlin';

/** @param {unknown} timeZone */
const zoneOf = (timeZone) =>
	typeof timeZone === 'string' && isTimeZone(timeZone) ? timeZone : BOOKS_TIME_ZONE;

/**
 * The books' time zone from the stored holdings settings (the `holdings`
 * setting as it is kept, cleaned or not).
 *
 * @param {unknown} raw
 */
export const booksZone = (raw) => zoneOf(/** @type {any} */ (raw)?.timeZone);

/** @param {Rec} tx */
const momentOf = (tx) => {
	if (typeof tx?.bookedAt !== 'string' || !tx.bookedAt.includes('T')) return NaN;
	return Date.parse(tx.bookedAt);
};

/**
 * The day of a wallet's or an exchange's booking in the books' time zone;
 * its stored day when it has no moment.
 *
 * @param {Rec} tx
 * @param {string} [timeZone] IANA name; Europe/Berlin by default
 * @returns {string}
 */
export function booksDay(tx, timeZone = BOOKS_TIME_ZONE) {
	const ms = momentOf(tx);
	return Number.isFinite(ms) ? localDay(ms, zoneOf(timeZone)) : String(tx?.bookedOn ?? '');
}

/** The day the source gave: what is stored. @param {Rec} tx */
export const sourceDay = (tx) => String(tx?.sourceDay ?? tx?.bookedOn ?? '');

/** @type {WeakMap<object, Map<string, { accounts: unknown, out: Rec[] }>>} */
const cache = new WeakMap();

/**
 * The transactions with `bookedOn` as the day in the books' time zone, for
 * the bookings of wallets and exchange accounts that have a moment. A booking
 * whose day is the same either way is passed on as it is; one that moves is a
 * copy with the source's day kept as `sourceDay`. Applied twice it changes
 * nothing more.
 *
 * @param {Rec[]} transactions
 * @param {Rec[]} accounts
 * @param {string} [timeZone] IANA name; Europe/Berlin by default
 * @returns {Rec[]}
 */
export function inBooksDays(transactions, accounts, timeZone = BOOKS_TIME_ZONE) {
	const zone = zoneOf(timeZone);
	const kept = cache.get(transactions)?.get(zone);
	if (kept && kept.accounts === accounts) return kept.out;
	const timed = new Set(
		accounts.filter((a) => a.kind === 'wallet' || a.kind === 'exchange').map((a) => a.id)
	);
	let moved = false;
	const out = transactions.map((tx) => {
		if (!timed.has(tx.accountId)) return tx;
		const ms = momentOf(tx);
		if (!Number.isFinite(ms)) return tx;
		const day = localDay(ms, zone);
		if (day === tx.bookedOn) return tx;
		moved = true;
		return { ...tx, bookedOn: day, sourceDay: sourceDay(tx) };
	});
	const result = moved ? out : transactions;
	const byZone = cache.get(transactions) ?? new Map();
	byZone.set(zone, { accounts, out: result });
	cache.set(transactions, byZone);
	// The result maps to itself: a second pass is a lookup.
	if (moved) cache.set(result, new Map([[zone, { accounts, out: result }]]));
	return result;
}
