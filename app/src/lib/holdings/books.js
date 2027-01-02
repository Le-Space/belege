// The books as @le-space/holdings reads them (#1193): every crypto booking
// as a movement, and every balance a source reported for a crypto account,
// to check the bookings against. Pure.
//
// A crypto account is a wallet or an exchange account in an asset other
// than the euro. Each of its bookings with a quantity is a movement: what
// came in at the euro value it was booked at (its acquisition cost), what
// went out as a disposal. An own transfer (classified so) moves cost from
// one account to the other – where its other side is the same asset on
// another crypto account, or is not in the books. The two legs of a trade on
// an exchange are classified as an own transfer too (paired by their
// reference: one line between the two ledger accounts in the export), but a
// leg against euros or another asset moves no cost: it is a disposal, or an
// acquisition at its value (#1247). A fake token is no holding and stays out;
// so does what moved before an account was taken over (takeover/rule.js).
// That rule is `ownTransferRule`, the one the export plan and the statements
// ask too (#1256).
//
// Two tokens of one symbol are two coins (coins.js): a movement whose symbol
// does not say which one it is of names it (`coin`).

import { cutoffAt, holdingsAt } from '@le-space/holdings';
import { hasQuantity } from '../assets/valuation.js';
import { lastDay } from '../export/statement.js';
import { toUnits } from '../assets/quantity.js';
import { beforeTakeover, monthBalancesInBooks } from '../takeover/rule.js';
import { groupCoins, symbolOf } from './coins.js';

/** @typedef {Record<string, any>} Rec */

/** Kinds that are no holding at all. */
const NOT_HELD = new Set(['token-spam']);

/**
 * The accounts without those that only ever held a fake token (`token-spam`):
 * what a chain or a contract says such an account holds is no holding, and no
 * balance to check the books against. An account with any other booking, or
 * with none, stays.
 *
 * @template {Rec} A
 * @param {A[]} accounts
 * @param {Rec[]} transactions
 * @param {Record<string, any>} classifications
 * @returns {A[]}
 */
export function withoutFakeAccounts(accounts, transactions, classifications) {
	const fake = new Set();
	const other = new Set();
	for (const tx of transactions) {
		if (tx.deleted) continue;
		(NOT_HELD.has(classifications[tx.id]?.kind) ? fake : other).add(tx.accountId);
	}
	return accounts.filter((a) => !fake.has(a.id) || other.has(a.id));
}

/** Far enough ahead that every booking counts. */
const ALL = cutoffAt({ date: '2999-12-31' });

/** @param {Rec} a */
export const isCryptoAccount = (a) =>
	!a.deleted &&
	(a.kind === 'wallet' || a.kind === 'exchange') &&
	typeof a.asset === 'string' &&
	a.asset !== '' &&
	a.asset !== 'EUR' &&
	Number.isInteger(a.decimals);

/**
 * @typedef {object} OwnTransfer what the books say about a crypto booking classified as an own transfer
 * @property {boolean} cost it moves cost: its other side is the same asset on another crypto
 *   account, or is not in the books. False for the leg of a trade, whose other side is euros or
 *   another asset: a disposal, or an acquisition at its value (#1247)
 * @property {Rec | null} other its other side in the books (the counter-booking the
 *   classification names), null when there is none
 */

/**
 * The one rule for "an own transfer that moves cost" (#1256): the holdings
 * (`movementsOf`), the export plan and the statements all ask it, so FIFO and
 * the statements cannot disagree.
 *
 * It goes by what was recognised – the classification –, not by the account a
 * person confirmed the booking on (Nico's decision on #1256): a booking
 * recognised as an own transfer moves cost also when it was confirmed on
 * another account than Geldtransit; the export then books that cost against
 * the confirmed account and says so (export/plan.js). Null for anything that
 * is no crypto booking classified as an own transfer.
 *
 * @param {object} p
 * @param {Rec[]} p.transactions
 * @param {Rec[]} p.accounts
 * @param {Record<string, any>} p.classifications
 * @returns {(tx: Rec) => OwnTransfer | null}
 */
export function ownTransferRule({ transactions, accounts, classifications }) {
	const crypto = new Map(accounts.filter(isCryptoAccount).map((a) => [a.id, a]));
	const live = new Map(transactions.filter((t) => !t.deleted).map((t) => [String(t.id), t]));
	return (tx) => {
		if (!crypto.has(tx.accountId) || !hasQuantity(tx)) return null;
		const c = classifications[tx.id];
		if (c?.kind !== 'own-transfer') return null;
		const other = c.counterBookingId ? live.get(String(c.counterBookingId)) : undefined;
		// Without a known other side it is a transfer sent or received on its own.
		if (!other) return { cost: true, other: null };
		return {
			cost: crypto.has(other.accountId) && hasQuantity(other) && other.asset === tx.asset,
			other
		};
	};
}

/**
 * Which accounts hold the same coin (coins.js). An own transfer that moves
 * cost joins its two sides, so it never crosses from one pool into another.
 *
 * @param {{ transactions: Rec[], accounts: Rec[], classifications: Record<string, any> }} books
 * @returns {import('./coins.js').Coins}
 */
export function coinsOf(books) {
	const rule = ownTransferRule(books);
	/** @type {[string, string][]} */
	const transfers = [];
	for (const tx of books.transactions) {
		const own = tx.deleted ? null : rule(tx);
		if (own?.cost && own.other) transfers.push([String(tx.accountId), String(own.other.accountId)]);
	}
	return groupCoins(books.accounts.filter(isCryptoAccount), transfers);
}

/**
 * @param {object} p
 * @param {Rec[]} p.transactions
 * @param {Rec[]} p.accounts
 * @param {Record<string, any>} p.classifications
 * @returns {import('@le-space/holdings/holdings').Movement[]}
 */
export function movementsOf({ transactions, accounts, classifications }) {
	const crypto = new Map(accounts.filter(isCryptoAccount).map((a) => [a.id, a]));
	const rule = ownTransferRule({ transactions, accounts, classifications });
	/** An own transfer that moves cost, by the one rule. @param {Rec} tx */
	const movesCost = (tx) => rule(tx)?.cost === true;
	const coins = coinsOf({ transactions, accounts, classifications });
	// Before the account was taken over it held nothing of the company's.
	const before = beforeTakeover(accounts);
	/** @type {import('@le-space/holdings/holdings').Movement[]} */
	const out = [];
	for (const tx of transactions) {
		if (tx.deleted || !crypto.has(tx.accountId) || !hasQuantity(tx) || before(tx)) continue;
		// The classification itself: a transfer with a receipt is still an own transfer.
		const kind = classifications[tx.id]?.kind ?? null;
		if (kind && NOT_HELD.has(kind)) continue;
		const at = typeof tx.bookedAt === 'string' && tx.bookedAt.includes('T') ? tx.bookedAt : null;
		const asset = String(tx.asset);
		const coin = coins.of(tx.accountId);
		out.push({
			id: String(tx.id),
			account: String(tx.accountId),
			asset,
			...(coin && coin !== asset && symbolOf(coin) === asset ? { coin } : {}),
			// Not said is not 0: such a booking, and one without a day, is `invalid` and named.
			decimals: Number.isInteger(tx.decimals) ? tx.decimals : NaN,
			units: String(tx.quantity),
			costCents: Math.abs(Number(tx.amountCents ?? 0)),
			...(at ? { at } : { day: String(tx.bookedOn ?? '') }),
			...(movesCost(tx) ? { transfer: true } : {}),
			// No euro value: what came in has no known cost, what went out no known proceeds (#1224).
			...(tx.rateMissing ? { costMissing: true } : {})
		});
	}
	return out;
}

/**
 * The crypto bookings the holdings cannot count – no whole number of units, or no value that is a
 * number – and so leave out: named by the holdings themselves (`invalid`), never decided here. A
 * booking is not left out for its decimals: an exchange and a wallet may keep one asset with
 * different ones (@le-space/holdings, scale.js).
 *
 * @param {{ transactions: Rec[], accounts: Rec[], classifications: Record<string, any> }} books
 * @returns {Rec[]}
 */
export function leftOutOfHoldings(books) {
	const { warnings } = holdingsAt({ movements: movementsOf(books), cutoff: ALL });
	const ids = new Set(warnings.filter((w) => w.code === 'invalid').map((w) => w.id));
	return ids.size ? books.transactions.filter((tx) => ids.has(String(tx.id))) : [];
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
		const known = monthBalancesInBooks(a)[month];
		if (known && /^-?\d+$/.test(String(known.closing ?? ''))) {
			out.push({
				account: String(a.id),
				asset: String(a.asset),
				units: String(known.closing),
				decimals: Number(a.decimals),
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
				decimals: Number(a.decimals),
				at: `${a.balanceOn}T23:59:59.999Z`,
				source: 'sync'
			});
		}
	}
	return out;
}
