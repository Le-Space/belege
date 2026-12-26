// The books as @le-space/holdings reads them (#1193): every crypto booking
// as a movement, and every balance a source reported for a crypto account,
// to check the bookings against. Pure.
//
// A crypto account is a wallet or an exchange account in an asset other
// than the euro. Each of its bookings with a quantity is a movement: what
// came in at the euro value it was booked at (its acquisition cost), what
// went out as a disposal. An own transfer (classified so) moves cost from
// one account to the other. A fake token is no holding and stays out.

import { hasQuantity } from '../assets/valuation.js';
import { lastDay } from '../export/statement.js';
import { toUnits } from '../assets/quantity.js';

/** @typedef {Record<string, any>} Rec */

/** Kinds that are no holding at all. */
const NOT_HELD = new Set(['token-spam']);

/** @param {Rec} a */
export const isCryptoAccount = (a) =>
	!a.deleted &&
	(a.kind === 'wallet' || a.kind === 'exchange') &&
	typeof a.asset === 'string' &&
	a.asset !== '' &&
	a.asset !== 'EUR' &&
	Number.isInteger(a.decimals);

/**
 * @param {object} p
 * @param {Rec[]} p.transactions
 * @param {Rec[]} p.accounts
 * @param {Record<string, any>} p.classifications
 * @returns {import('@le-space/holdings/holdings').Movement[]}
 */
export function movementsOf({ transactions, accounts, classifications }) {
	const crypto = new Map(accounts.filter(isCryptoAccount).map((a) => [a.id, a]));
	/** @type {import('@le-space/holdings/holdings').Movement[]} */
	const out = [];
	for (const tx of transactions) {
		if (tx.deleted || !crypto.has(tx.accountId) || !hasQuantity(tx)) continue;
		// The classification itself: a transfer with a receipt is still an own transfer.
		const kind = classifications[tx.id]?.kind ?? null;
		if (kind && NOT_HELD.has(kind)) continue;
		const at = typeof tx.bookedAt === 'string' && tx.bookedAt.includes('T') ? tx.bookedAt : null;
		if (!at && !/^\d{4}-\d{2}-\d{2}$/.test(String(tx.bookedOn ?? ''))) continue;
		out.push({
			id: String(tx.id),
			account: String(tx.accountId),
			asset: String(tx.asset),
			decimals: Number(tx.decimals),
			units: String(tx.quantity),
			costCents: Math.abs(Number(tx.amountCents ?? 0)),
			...(at ? { at } : { day: String(tx.bookedOn) }),
			...(kind === 'own-transfer' ? { transfer: true } : {}),
			// No euro value: what came in has no known cost, what went out no known proceeds (#1224).
			...(tx.rateMissing ? { costMissing: true } : {})
		});
	}
	return out;
}

/** `2026-12` → the last millisecond of that month, UTC. @param {string} month */
const monthEnd = (month) => `${lastDay(month)}T23:59:59.999Z`;

/**
 * The balances the sources reported for the crypto accounts, to check the
 * bookings against: the source's own balance at the end of the month the
 * balance-sheet date is in (an explorer's running balance, a wallet's whole
 * history, Kraken's ledger; kept by the sync as `monthBalances`, by UTC
 * month), and the balance read at the last sync. Each is compared at its own
 * instant (checkBalances), so one a little after the date checks the books
 * as well.
 *
 * @param {Rec[]} accounts
 * @param {{ date: string }} cutoff
 * @returns {import('@le-space/holdings/balance-check').ReportedBalance[]}
 */
export function reportedBalances(accounts, cutoff) {
	const month = cutoff.date.slice(0, 7);
	/** @type {import('@le-space/holdings/balance-check').ReportedBalance[]} */
	const out = [];
	for (const a of accounts.filter(isCryptoAccount)) {
		const known = a.monthBalances?.[month];
		if (known && /^-?\d+$/.test(String(known.closing ?? ''))) {
			out.push({
				account: String(a.id),
				asset: String(a.asset),
				units: String(known.closing),
				at: monthEnd(month),
				source: ['explorer', 'history'].includes(known.source) ? known.source : 'kraken'
			});
		}
		if (
			typeof a.balance === 'string' &&
			/^\d{4}-\d{2}-\d{2}$/.test(String(a.balanceOn ?? '')) &&
			/^-?\d+(\.\d+)?$/.test(a.balance)
		) {
			out.push({
				account: String(a.id),
				asset: String(a.asset),
				units: String(toUnits(a.balance, Number(a.decimals))),
				at: `${a.balanceOn}T23:59:59.999Z`,
				source: 'sync'
			});
		}
	}
	return out;
}
