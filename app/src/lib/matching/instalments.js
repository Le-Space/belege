// One invoice, paid in instalments (issue #258). A receipt can carry several
// payments until they add up to it: each instalment is covered by the same
// invoice, and the invoice says what is still open. Pure.
//
// What is paid is derived from the active links, never stored: unlinking one
// instalment reopens exactly its part. Payments the other way than the
// receipt's direction (a refund) are not counted as paid.
//
// Amounts are compared in the receipt's currency only: a payment booked in
// another (a USD invoice paid from a EUR account, or in Monero, valued in
// euros) counts by its original amount where the bank gives one (`original`,
// Wise and CAMT), else by its euro amount at the ECB's rate of its day, kept
// on the booking (`fx`, matching/fx.js). A crypto payment of a USD invoice
// counts first by the USD rate its own valuation came with (CoinGecko and
// Kraken's USD pair give one: `valuation.usdRate`), then by its euro value at the ECB's rate. Where
// nothing is known, nothing is reckoned – euros are never taken for dollars –
// and the receipt counts as paid by its links, with nothing open.
//
// A day's ECB rate is an estimate of what a payment was worth in the invoice's
// currency: a bank card adds its own margin, a crypto payment its own rate. A
// difference within FX_TOLERANCE of the total is no amount open or over-paid –
// else every card payment of a USD invoice would read "überzahlt um 1,26 USD",
// and an invoice a few cents short would be offered for the next payment.

// Our own invoice paid on a chain through its payment page is the one case where
// euros are not simply the booking's euros (chain-payments.js): the payment counts
// with what the page asked for, while the booking keeps its market value.

import { valueCents } from '../assets/quantity.js';
import { paidOnPage } from './chain-payments.js';

/** @typedef {Record<string, any>} Rec */

/** A link that counts (engine.js `isActive`, kept here so the scorer can use this file). @param {Rec} m */
const isActive = (m) => !m.deleted && (m.state === 'auto' || m.state === 'confirmed');

/**
 * Words a bank purpose uses for a part of an invoice: an instalment, a down
 * payment, the rest.
 */
export const INSTALMENT_WORDS =
	/\b(teilzahlung|teilbetrag|ratenzahlung|rate|anzahlung|abschlag(?:szahlung)?|restzahlung|restbetrag|instal?lment|partial payment|down payment|remaining amount)\b/i;

/** A receipt's amount in cents, without sign, or null when it has none. @param {Rec} r */
export function receiptTotal(r) {
	const x = r?.extraction ?? {};
	const cents =
		typeof r?.amountCents === 'number'
			? r.amountCents
			: typeof x.gross === 'number' && Number.isFinite(x.gross)
				? Math.round(x.gross * 100)
				: null;
	return cents === null || cents === 0 ? null : Math.abs(cents);
}

/** A receipt's currency. @param {Rec} r */
const currencyOf = (r) => String(r?.currency ?? r?.extraction?.currency ?? 'EUR').toUpperCase();

/** `40.00` → 4000; null when it is no amount. @param {unknown} amount */
function centsOf(amount) {
	const m = /^-?\d+(?:\.\d{1,2})?$/.exec(String(amount ?? '').trim());
	return m ? Math.round(Math.abs(Number(m[0])) * 100) : null;
}

/** Within this share of the total, an amount reckoned at a day's rate is settled (see above). */
export const FX_TOLERANCE = 0.05;

/**
 * How a payment's amount in a currency came about:
 *   `same`      booked in that currency;
 *   `original`  the bank's original amount in it;
 *   `usd-rate`  a crypto payment's quantity at the USD rate of its own valuation;
 *   `fx`        its euro amount at the day's rate kept for that currency (`fx[currency]`);
 *   `page`      what the invoice's payment page asked for (chain-payments.js).
 * @typedef {'same' | 'original' | 'usd-rate' | 'fx' | 'page'} PaidBasis
 */

/** `"123.45"` → true. @param {unknown} v */
const isRate = (v) => typeof v === 'string' && /^\d+(?:\.\d+)?$/.test(v) && Number(v) > 0;

/**
 * What a payment paid in a currency, and how that is known; null when it
 * cannot be said. Without `estimate`, only what needs no rate.
 *
 * @param {Rec} t
 * @param {string} currency
 * @param {{ estimate?: boolean }} [options]
 * @returns {{ cents: number, basis: PaidBasis, source?: string } | null}
 */
export function paidWith(t, currency, { estimate = true } = {}) {
	const own = String(t.currency ?? 'EUR').toUpperCase();
	if (own === currency) return { cents: Math.abs(Number(t.amountCents ?? 0)), basis: 'same' };
	const original = t.original;
	if (original && String(original.currency ?? '').toUpperCase() === currency) {
		const cents = centsOf(original.amount);
		return cents === null ? null : { cents, basis: 'original' };
	}
	if (!estimate || own !== 'EUR') return null;
	// A crypto payment valued by a source that also named its USD rate (CoinGecko, Kraken's USD pair).
	const v = t.valuation;
	if (
		currency === 'USD' &&
		typeof t.quantity === 'string' &&
		Number.isInteger(t.decimals) &&
		isRate(v?.usdRate)
	) {
		try {
			return {
				cents: Math.abs(valueCents(t.quantity, t.decimals, v.usdRate)),
				basis: 'usd-rate',
				source: String(v.source ?? '')
			};
		} catch {
			// not a quantity: on to the day's rate
		}
	}
	const rate = Number(t.fx?.[currency]?.rate);
	if (Number.isFinite(rate) && rate > 0) {
		return {
			cents: Math.round(Math.abs(Number(t.amountCents ?? 0)) / rate),
			basis: 'fx',
			source: String(t.fx[currency].source ?? 'ecb')
		};
	}
	return null;
}

/**
 * What a payment paid in a currency, in cents (paidWith), or null.
 *
 * @param {Rec} t
 * @param {string} currency
 * @param {{ estimate?: boolean }} [options]
 */
export function paidIn(t, currency, options) {
	return paidWith(t, currency, options)?.cents ?? null;
}

/**
 * @typedef {object} Settlement
 * @property {number | null} totalCents the receipt's amount; null when it has none
 * @property {number} paidCents what the linked payments add up to
 * @property {number} openCents what is still open (0 when paid or over-paid, or without a total)
 * @property {number} overCents what was paid beyond the total
 * @property {'open' | 'partial' | 'paid' | 'overpaid'} state
 * @property {Rec[]} payments the linked payments, oldest first
 * @property {boolean} comparable every payment's amount is known in the receipt's currency
 * @property {boolean} [estimated] some amount is reckoned at a day's rate (`fx`): a difference
 *   within FX_TOLERANCE of the total counts as settled
 * @property {Record<string, { basis: PaidBasis, source?: string }>} [bases] how each payment's
 *   amount in the receipt's currency is known, by transaction id (paidWith)
 * @property {string} currency the currency it is reckoned in: the receipt's
 */

/**
 * What a receipt's linked payments settle of it.
 *
 * @param {Rec} receipt
 * @param {Rec[]} matches
 * @param {Rec[] | Map<string, Rec>} transactions
 * @returns {Settlement}
 */
export function settlement(receipt, matches, transactions) {
	const byId =
		transactions instanceof Map ? transactions : new Map(transactions.map((t) => [t.id, t]));
	const payments = matches
		.filter((m) => m.receiptId === receipt?.id && isActive(m))
		.map((m) => byId.get(m.transactionId))
		.filter(/** @returns {t is Rec} */ (t) => Boolean(t) && !t?.deleted)
		.sort((a, b) => String(a.bookedOn).localeCompare(String(b.bookedOn)) || (a.id < b.id ? -1 : 1));
	// The way the money goes: the first payment's (the invoice's own direction).
	const sign = Math.sign(Number(payments[0]?.amountCents ?? 0));
	const currency = currencyOf(receipt);
	const counted = payments.filter((t) => Math.sign(Number(t.amountCents ?? 0)) === sign);
	const paid = counted.map((t) => {
		const page = paidOnPage(receipt, t, currency);
		return page === null
			? paidWith(t, currency)
			: { cents: page, basis: /** @type {const} */ ('page') };
	});
	const amounts = paid.map((p) => p?.cents ?? null);
	/** @type {Record<string, { basis: PaidBasis, source?: string }>} */
	const bases = {};
	counted.forEach((t, i) => {
		const p = paid[i];
		if (p) bases[t.id] = { basis: p.basis, ...(p.source ? { source: p.source } : {}) };
	});
	const comparable = amounts.every((a) => a !== null);
	const paidCents = amounts.reduce((/** @type {number} */ n, a) => n + (a ?? 0), 0);
	const totalCents = receiptTotal(receipt);
	if (totalCents === null || !comparable) {
		// Nothing to compare with, or not in the same currency: paid by its links, nothing open.
		return {
			totalCents,
			paidCents,
			openCents: 0,
			overCents: 0,
			state: payments.length ? 'paid' : 'open',
			payments,
			comparable,
			bases,
			currency
		};
	}
	// Some amount only reckoned at a day's rate: a small difference is the rate's.
	const estimated = paid.some((p) => p?.basis === 'usd-rate' || p?.basis === 'fx');
	const settled = estimated && Math.abs(totalCents - paidCents) <= totalCents * FX_TOLERANCE;
	const openCents = settled ? 0 : Math.max(0, totalCents - paidCents);
	const overCents = settled ? 0 : Math.max(0, paidCents - totalCents);
	return {
		totalCents,
		paidCents,
		openCents,
		overCents,
		state: !paidCents ? 'open' : overCents ? 'overpaid' : openCents ? 'partial' : 'paid',
		payments,
		comparable,
		estimated,
		bases,
		currency
	};
}

/**
 * Which instalment a payment is of its receipt: `{ index, count }`, 1-based,
 * or null when the receipt has only this payment and nothing is open.
 *
 * @param {Settlement} s
 * @param {string} transactionId
 */
export function instalmentOf(s, transactionId) {
	const index = s.payments.findIndex((t) => t.id === transactionId);
	if (index < 0) return null;
	if (s.payments.length === 1 && s.state !== 'partial') return null;
	return { index: index + 1, count: s.payments.length };
}

/**
 * How a settlement's payments were counted in the receipt's currency, for its
 * explanation: each way and source once, with how many payments, without
 * those booked in it. Empty when nothing needed a rate or the bank's word.
 *
 * @param {Settlement} s
 * @returns {{ basis: PaidBasis, source: string, count: number }[]}
 */
export function basisSummary(s) {
	/** @type {Map<string, { basis: PaidBasis, source: string, count: number }>} */
	const out = new Map();
	for (const { basis, source = '' } of Object.values(s.bases ?? {})) {
		if (basis === 'same') continue;
		const key = `${basis}|${source}`;
		const entry = out.get(key) ?? { basis, source, count: 0 };
		entry.count += 1;
		out.set(key, entry);
	}
	return [...out.values()];
}
