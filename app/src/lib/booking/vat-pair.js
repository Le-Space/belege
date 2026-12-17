// A fee and its VAT that a bank books as two lines (#927): the fee, net, and
// beside it a line whose purpose names the rate and the net amount it belongs
// to ("19 % Umsatzsteuer auf EUR 12,34"). Together they are one invoice.
//
// The rule, plain and without a model:
//   - two bookings of the same account, both money out, in euros, on the
//     same day or a day apart, in the same month (so the export can join them);
//   - one whose purpose names a tax word, a rate (19 % or 7 %, the rates the
//     books have keys for) and an amount – or no rate, then the ratio of the
//     two amounts gives it;
//   - the other with exactly that amount;
//   - and the tax equal to rate × net within a cent.
// Never by words alone, and never when more than one booking fits on either
// side: what the rule does not match exactly is left to the person.
//
// A pair the person confirmed (`booking.vatPair` on both, actions in
// vat-pair-actions.js) is the person's: the rule does not touch it. A pair
// the person said is none (`vatPairDismissed`) is not suggested again.
//
// Also here: what the pair is booked as (`vatPairPlan`). Three ways:
//   gross     both lines on the fee's expense account with the input-VAT key
//             (9 for 19 %, 8 for 7 %); the export joins them into one booking
//             of the gross amount (export/plan.js `joinVatPairs`). The key is
//             linear, so even two lines would come out right
//   separate  the fee on its expense account, the tax on the input-VAT account
//             (SKR 03 1576 / 1571), both without a key; two lines in the export
//   expense   books that deduct no input tax (Kleinunternehmer): both lines
//             on the expense account, no key, nothing joined
// Which of gross and separate is the tax adviser's call; gross is suggested,
// as the issue proposes. Pure.

import { dayNumber } from '../matching/normalize.js';
import { isBookingConfirmed } from './suggest.js';
import { FEE_ACCOUNT, isAccountNumber } from './skr03.js';

/** @typedef {Record<string, any>} Rec */
/** @typedef {'gross' | 'separate' | 'expense'} VatPairMode */

/**
 * @typedef {object} VatPair
 * @property {Rec} fee the net fee
 * @property {Rec} tax the line with the VAT
 * @property {number} rate 19 or 7
 * @property {number} netCents the fee, positive
 * @property {number} taxCents the VAT, positive
 * @property {number} grossCents both, positive
 * @property {'suggested' | 'confirmed'} state
 * @property {VatPairMode} [mode] how a confirmed pair is booked
 */

/** The rates the books have keys for (settings.js `taxKeys`). */
export const PAIR_RATES = /** @type {const} */ ([19, 7]);

const TAX_WORD = /\b(?:umsatzsteuer|ust|mwst|mehrwertsteuer|vat)\b/i;
const RATE = /(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:%|prozent\b)/i;
// An amount the purpose names: with a currency or after "auf" / "on" / "netto",
// so a date (31.10.) or a rate is never taken for one.
const NUMBER = String.raw`(\d{1,3}(?:[.\s']\d{3})+(?:[.,]\d{2})|\d+[.,]\d{2})`;
const AMOUNTS = [
	new RegExp(String.raw`(?:\beuro?|€)\s*${NUMBER}`, 'gi'),
	new RegExp(String.raw`${NUMBER}\s*(?:euro?\b|€)`, 'gi'),
	// eslint-disable-next-line belege/no-german -- the words a bank's purpose uses
	new RegExp(String.raw`\b(?:auf|on|of|netto|net)\s+${NUMBER}`, 'gi')
];

/**
 * "1.234,56", "1,234.56", "12,34", "12.34" → cents.
 *
 * @param {string} s
 */
function cents(s) {
	const clean = s.replace(/[\s']/g, '');
	const last = Math.max(clean.lastIndexOf(','), clean.lastIndexOf('.'));
	const whole = clean.slice(0, last).replace(/[.,]/g, '');
	const frac = clean.slice(last + 1);
	return Number(whole) * 100 + Number(frac);
}

/**
 * What a purpose says about VAT: the rate (null when it names none) and the
 * amounts it names. Null when it is no tax line: no tax word, or no amount.
 *
 * @param {unknown} purpose
 * @returns {{ rate: number | null, amounts: number[] } | null}
 */
export function readVatLine(purpose) {
	const text = String(purpose ?? '');
	if (!TAX_WORD.test(text)) return null;
	const r = RATE.exec(text);
	const rate = r ? Number(r[1].replace(',', '.')) : null;
	/** @type {Set<number>} */
	const amounts = new Set();
	for (const re of AMOUNTS) {
		for (const m of text.matchAll(re)) {
			const c = cents(m[1]);
			if (Number.isFinite(c) && c > 0) amounts.add(c);
		}
	}
	return amounts.size ? { rate, amounts: [...amounts] } : null;
}

/** Whether the tax is rate × net within a cent. @param {number} net @param {number} tax @param {number} rate */
export const taxFits = (net, tax, rate) => Math.abs(Math.round((net * rate) / 100) - tax) <= 1;

/**
 * The rate a tax line carries for a net amount: the one its purpose names when
 * the tax fits it, else the one rate of PAIR_RATES the ratio fits. Null when
 * the named rate does not fit, or it is not one of the books' rates.
 *
 * @param {number | null} named
 * @param {number} net
 * @param {number} tax
 */
function rateOf(named, net, tax) {
	if (named !== null) {
		return /** @type {readonly number[]} */ (PAIR_RATES).includes(named) && taxFits(net, tax, named)
			? named
			: null;
	}
	const fits = PAIR_RATES.filter((r) => taxFits(net, tax, r));
	return fits.length === 1 ? fits[0] : null;
}

/** @param {Rec} t */
const usable = (t) =>
	!t.deleted &&
	(t.currency ?? 'EUR') === 'EUR' &&
	Number.isInteger(t.amountCents) &&
	t.amountCents < 0 &&
	dayNumber(t.bookedOn) !== null;

/**
 * A confirmed pair: both bookings confirmed, each naming the other.
 *
 * @param {Rec} a
 * @param {Rec | undefined} b
 */
function confirmedWith(a, b) {
	const p = a?.booking?.vatPair;
	const q = b?.booking?.vatPair;
	return (
		Boolean(b) &&
		isBookingConfirmed(a) &&
		isBookingConfirmed(b) &&
		p?.with === b?.id &&
		q?.with === a?.id &&
		p?.role !== q?.role
	);
}

/**
 * Every pair in the books: those the person confirmed, and those the rule
 * finds among the others. Keyed by both bookings' ids.
 *
 * @param {Rec[]} transactions
 * @returns {Map<string, VatPair>}
 */
export function findVatPairs(transactions) {
	/** @type {Map<string, VatPair>} */
	const out = new Map();
	const byId = new Map(transactions.filter((t) => !t.deleted).map((t) => [t.id, t]));

	// Confirmed by the person: kept as they are.
	for (const t of byId.values()) {
		if (t.booking?.vatPair?.role !== 'fee' || out.has(t.id)) continue;
		const other = byId.get(t.booking.vatPair.with);
		if (!confirmedWith(t, other)) continue;
		const tax = /** @type {Rec} */ (other);
		const pair = {
			fee: t,
			tax,
			rate: Number(t.booking.vatPair.rate),
			netCents: -t.amountCents,
			taxCents: -tax.amountCents,
			grossCents: -t.amountCents - tax.amountCents,
			state: /** @type {const} */ ('confirmed'),
			mode: /** @type {VatPairMode} */ (t.booking.vatPair.mode)
		};
		out.set(t.id, pair);
		out.set(tax.id, pair);
	}

	// Found by the rule among the rest.
	const open = [...byId.values()].filter((t) => usable(t) && !out.has(t.id));
	/** @type {{ fee: Rec, tax: Rec, rate: number }[]} */
	const found = [];
	for (const tax of open) {
		const said = readVatLine(tax.purpose);
		if (!said) continue;
		const day = /** @type {number} */ (dayNumber(tax.bookedOn));
		const taxCents = -tax.amountCents;
		/** @type {{ fee: Rec, rate: number }[]} */
		const fits = [];
		for (const fee of open) {
			if (fee.id === tax.id || fee.accountId !== tax.accountId) continue;
			if (String(fee.bookedOn).slice(0, 7) !== String(tax.bookedOn).slice(0, 7)) continue;
			if (Math.abs(/** @type {number} */ (dayNumber(fee.bookedOn)) - day) > 1) continue;
			if (readVatLine(fee.purpose)) continue;
			const net = -fee.amountCents;
			if (!said.amounts.includes(net)) continue;
			if (dismissed(fee, tax)) continue;
			const rate = rateOf(said.rate, net, taxCents);
			if (rate !== null) fits.push({ fee, rate });
		}
		// Two candidates: neither is taken.
		if (fits.length === 1) found.push({ tax, ...fits[0] });
	}
	// A fee two tax lines would take: neither.
	const takers = new Map();
	for (const f of found) takers.set(f.fee.id, (takers.get(f.fee.id) ?? 0) + 1);
	for (const { fee, tax, rate } of found) {
		if (takers.get(fee.id) !== 1) continue;
		const pair = {
			fee,
			tax,
			rate,
			netCents: -fee.amountCents,
			taxCents: -tax.amountCents,
			grossCents: -fee.amountCents - tax.amountCents,
			state: /** @type {const} */ ('suggested')
		};
		out.set(fee.id, pair);
		out.set(tax.id, pair);
	}
	return out;
}

/** Whether the person said these two are no pair. @param {Rec} a @param {Rec} b */
function dismissed(a, b) {
	const of = (/** @type {Rec} */ t) =>
		Array.isArray(t.vatPairDismissed) ? t.vatPairDismissed : [];
	return of(a).includes(b.id) || of(b).includes(a.id);
}

/**
 * The pair a booking belongs to, or null.
 *
 * @param {Rec} tx
 * @param {Rec[]} transactions
 * @returns {VatPair | null}
 */
export function vatPairOf(tx, transactions) {
	return findVatPairs(transactions).get(tx.id) ?? null;
}

/**
 * An account of the person's chart whose name fits, else the fallback.
 *
 * @param {{ accounts: { number: string, name: string }[] } | null | undefined} chart
 * @param {RegExp[]} names tried in order
 * @param {string} fallback
 */
function fromChart(chart, names, fallback) {
	for (const re of names) {
		const hit = (chart?.accounts ?? []).find((a) => re.test(a.name));
		if (hit) return hit.number;
	}
	return fallback;
}

/**
 * The input-VAT account for a rate: from the person's chart by its name
 * (SKR 04 1406 / 1401), else SKR 03 1576 / 1571.
 *
 * @param {number} rate
 * @param {{ accounts: { number: string, name: string }[] } | null | undefined} chart
 */
export function inputVatAccount(rate, chart) {
	return rate === 7
		? fromChart(chart, [/abziehbare\s+vorsteuer\s+7\s*%/i, /^vorsteuer\s+7\s*%/i], '1571')
		: fromChart(chart, [/abziehbare\s+vorsteuer\s+19\s*%/i, /^vorsteuer\s+19\s*%/i], '1576');
}

/**
 * The fee's expense account: what the fee's own suggestion says (a confirmed
 * or learned account, or the bank fee's), else the chart's "Nebenkosten des
 * Geldverkehrs" (SKR 04 6855), else SKR 03 4970.
 *
 * @param {string | null | undefined} suggested
 * @param {{ accounts: { number: string, name: string }[] } | null | undefined} chart
 */
export function feeAccountOf(suggested, chart) {
	if (isAccountNumber(suggested)) return String(suggested);
	return fromChart(chart, [/nebenkosten\s+des\s+geldverkehrs/i], FEE_ACCOUNT);
}

/**
 * @typedef {object} VatPairBooking
 * @property {VatPairMode} mode
 * @property {{ account: string, taxKey: string }} fee
 * @property {{ account: string, taxKey: string }} tax
 */

/**
 * What a pair is booked as, in each way the books allow; the first is the
 * suggestion. Books without input tax deduction get only `expense`.
 *
 * @param {VatPair} pair
 * @param {object} context
 * @param {import('./settings.js').DatevSettings} context.settings cleaned
 * @param {{ accounts: { number: string, name: string }[] } | null} [context.chart]
 * @param {string | null} [context.feeAccount] the fee's suggested account
 * @returns {VatPairBooking[]}
 */
export function vatPairPlan(pair, { settings, chart = null, feeAccount = null }) {
	const expense = feeAccountOf(feeAccount, chart);
	if (settings.smallBusiness) {
		return [
			{
				mode: 'expense',
				fee: { account: expense, taxKey: '' },
				tax: { account: expense, taxKey: '' }
			}
		];
	}
	const key = pair.rate === 7 ? settings.taxKeys.input7 : settings.taxKeys.input19;
	return [
		{
			mode: 'gross',
			fee: { account: expense, taxKey: key },
			tax: { account: expense, taxKey: key }
		},
		{
			mode: 'separate',
			fee: { account: expense, taxKey: '' },
			tax: { account: inputVatAccount(pair.rate, chart), taxKey: '' }
		}
	];
}
