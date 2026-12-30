// Bank accounts in a foreign currency at the balance-sheet date (#1222).
// Under § 256a HGB such a balance is converted at the spot middle rate of the
// balance-sheet date; for a balance due within a year the limits of the
// acquisition cost and of realisation do not apply. Belege takes the ECB
// reference rate of the date (or the last one before it, said so) through
// the rate package, as the app already asks it; a rate set by hand with its
// reason wins, as for crypto.
//
// For each such account: the balance at the cut-off from the bookings
// (checked against a balance the bank reported, where there is one), the
// rate, the euro value, the euro book value (the bookings' euro amounts at
// their day's rates) and the difference, an unrealised exchange gain or
// loss. What to book now is the change of that difference since the last
// balance-sheet date, so a line booked last year is not booked again.
//
// Stablecoin wallets stay crypto accounts (books.js), valued by peg. Pure;
// the rates are asked through a function handed in.

import { cutoffAt } from '@le-space/holdings/cutoff';
import { marketCents } from '@le-space/holdings/value';
import { hasQuantity } from '../assets/valuation.js';
import { toUnits } from '../assets/quantity.js';
import { accountLabel } from '../bank/format.js';
import { ledgerOf } from '../booking/settings.js';
import { lastDay } from '../export/statement.js';

/** @typedef {Record<string, any>} Rec */
/** @typedef {import('@le-space/rates/closing-rate').ClosingRate} ClosingRate */
/** @typedef {import('@le-space/holdings/cutoff').Cutoff} Cutoff */

/** Kinds of account that hold crypto or are no bank account. */
const NOT_BANK = new Set(['wallet', 'exchange', 'outlay', 'travel']);

const CURRENCY = /^[A-Z]{3}$/;

/**
 * The currency of a bank account in another currency than the euro, or null.
 * A CAMT account keeps it as `asset`, an Enable Banking one as `currency`.
 *
 * @param {Rec} a
 * @returns {string | null}
 */
export function foreignCurrency(a) {
	if (!a || a.deleted || NOT_BANK.has(a.kind)) return null;
	const c = String(a.asset || a.currency || '');
	return CURRENCY.test(c) && c !== 'EUR' ? c : null;
}

/** @param {Rec} a */
export const isForeignBankAccount = (a) => foreignCurrency(a) !== null;

/** Whether a booking counts at a cut-off: its moment where known, else its day. @param {Rec} tx @param {Cutoff | { date: string, ms: number }} c */
function bookedBy(tx, c) {
	if (typeof tx.bookedAt === 'string' && tx.bookedAt.includes('T')) {
		const ms = Date.parse(tx.bookedAt);
		if (Number.isFinite(ms)) return ms <= c.ms;
	}
	const day = String(tx.bookedOn ?? '');
	return /^\d{4}-\d{2}-\d{2}$/.test(day) && day <= c.date;
}

/**
 * @typedef {object} ForeignBalance
 * @property {string} accountId
 * @property {string} currency
 * @property {number} decimals
 * @property {string} units the balance from the bookings, smallest units
 * @property {number} bookCents the bookings' euro amounts, summed
 * @property {number} unquantified bookings without an amount in the currency
 * @property {number} rateMissing bookings without a euro amount (no rate on their day)
 */

/**
 * The balance of one foreign-currency account at a cut-off, from its bookings.
 *
 * @param {Rec} account
 * @param {Rec[]} transactions
 * @param {Cutoff | { date: string, ms: number }} c
 * @returns {ForeignBalance}
 */
export function foreignBalance(account, transactions, c) {
	const currency = /** @type {string} */ (foreignCurrency(account));
	const decimals = Number.isInteger(account.decimals) ? Number(account.decimals) : 2;
	let units = 0n;
	let bookCents = 0;
	let unquantified = 0;
	let rateMissing = 0;
	for (const tx of transactions) {
		if (tx.deleted || tx.accountId !== account.id || !bookedBy(tx, c)) continue;
		bookCents += Number.isSafeInteger(tx.amountCents) ? tx.amountCents : 0;
		if (tx.rateMissing) rateMissing++;
		if (hasQuantity(tx) && tx.asset === currency) units += BigInt(tx.quantity);
		else unquantified++;
	}
	return {
		accountId: String(account.id),
		currency,
		decimals,
		units: units.toString(),
		bookCents,
		unquantified,
		rateMissing
	};
}

/**
 * @typedef {object} ForeignCheck the bank's own balance compared with the bookings
 * @property {string} at the instant of the bank's figure
 * @property {'month' | 'sync'} source a statement's month-end balance, or the last sync's
 * @property {string} reported smallest units
 * @property {string} booked the bookings' balance at that instant
 * @property {string} difference reported − booked
 * @property {boolean} ok
 */

/**
 * The bank's reported balance nearest at or after the cut-off (else the
 * latest before it), compared with the bookings at its own instant.
 *
 * @param {Rec} account
 * @param {Rec[]} transactions
 * @param {Cutoff} cutoff
 * @returns {ForeignCheck | null}
 */
export function foreignCheck(account, transactions, cutoff) {
	const decimals = Number.isInteger(account.decimals) ? Number(account.decimals) : 2;
	const month = cutoff.date.slice(0, 7);
	/** @type {{ at: string, source: 'month' | 'sync', units: string }[]} */
	const reported = [];
	const known = account.monthBalances?.[month];
	if (known && /^-?\d+$/.test(String(known.closing ?? '')))
		reported.push({
			at: `${lastDay(month)}T23:59:59.999Z`,
			source: 'month',
			units: String(known.closing)
		});
	if (
		typeof account.balance === 'string' &&
		/^-?\d+(\.\d+)?$/.test(account.balance) &&
		/^\d{4}-\d{2}-\d{2}$/.test(String(account.balanceOn ?? ''))
	)
		reported.push({
			at: `${account.balanceOn}T23:59:59.999Z`,
			source: 'sync',
			units: String(toUnits(account.balance, decimals))
		});
	if (!reported.length) return null;
	reported.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
	const r = reported.find((x) => Date.parse(x.at) >= cutoff.ms) ?? reported[reported.length - 1];
	const ms = Date.parse(r.at);
	const booked = foreignBalance(account, transactions, { date: r.at.slice(0, 10), ms }).units;
	const difference = BigInt(r.units) - BigInt(booked);
	return {
		at: r.at,
		source: r.source,
		reported: r.units,
		booked,
		difference: difference.toString(),
		ok: difference === 0n
	};
}

/**
 * @typedef {object} ForeignLine one bank account in a foreign currency
 * @property {number} position its row in the Bestandsliste, after the crypto rows
 * @property {string} accountId
 * @property {string} account its label
 * @property {string} ledger its ledger account, '' when none
 * @property {string} currency
 * @property {number} decimals
 * @property {string} units the balance at the cut-off
 * @property {ClosingRate | null} rate
 * @property {number | null} value units × rate, cents; null when not valued
 * @property {number} bookCents the euro book value
 * @property {{ units: string, bookCents: number, incomplete: boolean }} before the balance and
 *   the book value the bookings gave at the last balance-sheet date
 * @property {number | null} difference value − book value: > 0 a gain, < 0 a loss
 * @property {number | null} previous the difference at the last balance-sheet date; null
 *   when it could not be valued
 * @property {number | null} change difference − previous: what to book now
 * @property {string | null} missing why not valued: the rate's error, `not-asked`
 * @property {boolean} incomplete bookings without a euro amount or without an amount in
 *   the currency: the book value or the balance is not complete
 * @property {ForeignCheck | null} check
 */

/**
 * @typedef {object} ForeignList
 * @property {Cutoff} cutoff
 * @property {string} previousDate the last balance-sheet date before
 * @property {ForeignLine[]} lines
 * @property {{ value: number, bookCents: number, difference: number, change: number, complete: boolean }} total
 */

/**
 * The balance-sheet date a year before. `2028-02-29` → `2027-02-28`.
 *
 * @param {string} date
 */
export function yearBefore(date) {
	const y = Number(date.slice(0, 4)) - 1;
	const md = date.slice(5);
	const last = new Date(Date.UTC(y, Number(md.slice(0, 2)), 0)).getUTCDate();
	const day = Math.min(Number(md.slice(3)), last);
	return `${y}-${md.slice(0, 2)}-${String(day).padStart(2, '0')}`;
}

/**
 * The currencies of the foreign-currency bank accounts, to be asked at the
 * reference rate.
 *
 * @param {Rec[]} accounts
 * @returns {string[]}
 */
export function foreignCurrencies(accounts) {
	return [...new Set(accounts.map(foreignCurrency).filter((c) => c !== null))].sort();
}

/**
 * The value of one balance at a rate, or why there is none.
 *
 * @param {ForeignBalance} b
 * @param {ClosingRate | { error: string } | undefined} r
 */
function valueOf(b, r) {
	// Nothing held is worth nothing: no rate is needed, and one not found is no gap.
	if (BigInt(b.units) === 0n && (!r || 'error' in r))
		return { rate: null, value: 0, missing: null };
	if (!r) return { rate: null, value: null, missing: 'not-asked' };
	if ('error' in r) return { rate: null, value: null, missing: String(r.error || 'not-asked') };
	return { rate: r, value: marketCents(BigInt(b.units), b.decimals, r.rate), missing: null };
}

/**
 * The foreign-currency bank accounts at a balance-sheet date.
 *
 * @param {object} p
 * @param {{ transactions: Rec[], accounts: Rec[] }} p.books
 * @param {import('./settings.js').HoldingsSettings} p.settings
 * @param {string} p.date YYYY-MM-DD
 * @param {import('./report.js').FetchRates} p.fetchRates asked with the currencies
 * @param {number} [p.offset] the number of crypto rows before them in the Bestandsliste
 * @returns {Promise<ForeignList>}
 */
export async function foreignList({ books, settings, date, fetchRates, offset = 0 }) {
	const at = (/** @type {string} */ d) =>
		cutoffAt({ date: d, time: settings.cutoffTime, timeZone: settings.timeZone });
	const cutoff = at(date);
	const previousDate = yearBefore(date);
	const before = at(previousDate);
	const accounts = books.accounts
		.filter(isForeignBankAccount)
		.filter((a) => books.transactions.some((t) => !t.deleted && t.accountId === a.id))
		.sort((a, b) => (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0));
	const balances = accounts.map((a) => foreignBalance(a, books.transactions, cutoff));
	const earlier = accounts.map((a) => foreignBalance(a, books.transactions, before));
	const ask = async (
		/** @type {ForeignBalance[]} */ bs,
		/** @type {Cutoff} */ c,
		/** @type {string} */ d
	) => {
		const currencies = [...new Set(bs.filter((b) => b.units !== '0').map((b) => b.currency))];
		if (!currencies.length) return {};
		try {
			return await fetchRates(currencies, c, settings.manualRates[d] ?? {});
		} catch (error) {
			const why = error instanceof Error ? error.message : String(error);
			return Object.fromEntries(currencies.map((x) => [x, { error: why }]));
		}
	};
	const rates = await ask(balances, cutoff, date);
	const ratesBefore = await ask(earlier, before, previousDate);
	const lines = accounts.map((a, i) => {
		const b = balances[i];
		const e = earlier[i];
		const now = valueOf(b, rates[b.currency]);
		const then = valueOf(e, ratesBefore[e.currency]);
		const difference = now.value === null ? null : now.value - b.bookCents;
		const previous = then.value === null ? null : then.value - e.bookCents;
		return {
			position: offset + i + 1,
			accountId: b.accountId,
			account: accountLabel(a),
			ledger: String(ledgerOf(a) ?? ''),
			currency: b.currency,
			decimals: b.decimals,
			units: b.units,
			rate: now.rate,
			value: now.value,
			bookCents: b.bookCents,
			before: {
				units: e.units,
				bookCents: e.bookCents,
				incomplete: e.rateMissing > 0 || e.unquantified > 0
			},
			difference,
			previous,
			change: difference === null || previous === null ? null : difference - previous,
			missing: now.missing,
			incomplete: b.rateMissing > 0 || b.unquantified > 0,
			check: foreignCheck(a, books.transactions, cutoff)
		};
	});
	const sum = (/** @type {(l: ForeignLine) => number | null} */ f) =>
		lines.reduce((s, l) => s + (f(l) ?? 0), 0);
	return {
		cutoff,
		previousDate,
		lines,
		total: {
			value: sum((l) => l.value),
			bookCents: sum((l) => l.bookCents),
			difference: sum((l) => l.difference),
			change: sum((l) => l.change),
			complete: lines.every((l) => l.value !== null && l.change !== null && !l.incomplete)
		}
	};
}
