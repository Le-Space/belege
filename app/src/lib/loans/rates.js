// The interest rate of a loan (#1258): one balance per lender, one rate at a
// time for the whole of it. A default rate stands in the settings; a lender
// can have rates of their own, each "valid from" a day – from that day on the
// lender's rate holds for the whole balance, before it the default.
//
// No rate is never a rate: without a default and without a rate of the
// lender's, nothing is computed. Interest-free is said: 0 %.
//
// The day count is the lender's (act/act unless chosen otherwise); the day
// money comes bears no interest, the day it goes back does (§ 187 Abs. 1
// BGB). Pure.

/** @typedef {import('@le-space/interest').DayCount} DayCount */
/** @typedef {{ from: string, percent: string }} LoanRate */

/** @type {readonly DayCount[]} */
export const LOAN_DAY_COUNTS = Object.freeze(['act/act', 'act/365', '30/360']);
/** @type {DayCount} */
export const DEFAULT_DAY_COUNT = 'act/act';
/** The day a payout or repayment changes the balance for the interest: the next. */
export const LOAN_DAY_OF_CHANGE = 'excluded';
/** The default rate holds from before any booking. */
const EVER = '1900-01-01';

/**
 * A rate per year as typed (`3`, `2,5`, `2.50 %`) in the form the books keep:
 * `'3'`, `'2.5'`; `'0'` is interest-free. Null for nothing or what is no
 * rate (negative, above 100, more than four decimals).
 *
 * @param {unknown} value
 * @returns {string | null}
 */
export function cleanPercent(value) {
	const s = String(value ?? '')
		.replace(/[\s%]/g, '')
		.replace(',', '.');
	const m = /^(\d{1,3})(?:\.(\d{0,4}))?$/.exec(s);
	if (!m) return null;
	const int = String(Number(m[1]));
	const frac = (m[2] ?? '').replace(/0+$/, '');
	if (Number(int) > 100 || (Number(int) === 100 && frac)) return null;
	return frac ? `${int}.${frac}` : int;
}

/** A day as stored or typed: `YYYY-MM-DD` that exists; '' for anything else. @param {unknown} day */
export function cleanDay(day) {
	const s = String(day ?? '').trim();
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
	if (!m || Number(m[1]) < 1900) return '';
	const t = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
	return t.toISOString().slice(0, 10) === s ? s : '';
}

/**
 * A lender's own rates, cleaned: each with a day and a rate, one per day (the
 * last one typed wins), oldest first.
 *
 * @param {unknown} value
 * @returns {LoanRate[]}
 */
export function cleanRates(value) {
	/** @type {Map<string, string>} */
	const byDay = new Map();
	for (const r of Array.isArray(value) ? value : []) {
		const from = cleanDay(r?.from);
		const percent = cleanPercent(r?.percent);
		if (from && percent !== null) byDay.set(from, percent);
	}
	return [...byDay]
		.map(([from, percent]) => ({ from, percent }))
		.sort((a, b) => (a.from < b.from ? -1 : 1));
}

/** @param {unknown} value @returns {DayCount} */
export const cleanDayCount = (value) =>
	LOAN_DAY_COUNTS.includes(/** @type {DayCount} */ (value))
		? /** @type {DayCount} */ (value)
		: DEFAULT_DAY_COUNT;

/**
 * The rates that hold for a lender's balance, oldest first: the default from
 * the beginning, then each of the lender's own from its day on.
 *
 * @param {{ rates?: LoanRate[] } | null | undefined} lender
 * @param {string | null | undefined} defaultPercent
 * @returns {LoanRate[]}
 */
export function ratesFor(lender, defaultPercent) {
	const base = cleanPercent(defaultPercent);
	return [...(base === null ? [] : [{ from: EVER, percent: base }]), ...cleanRates(lender?.rates)];
}

/**
 * The rate that holds on a day, and whose it is.
 *
 * @param {{ rates?: LoanRate[] } | null | undefined} lender
 * @param {string | null | undefined} defaultPercent
 * @param {string} day
 * @returns {{ percent: string, own: boolean, from: string | null } | null} null: none
 */
export function rateOn(lender, defaultPercent, day) {
	let found = null;
	for (const r of ratesFor(lender, defaultPercent)) if (r.from <= day) found = r;
	if (!found) return null;
	const own = found.from !== EVER;
	return { percent: found.percent, own, from: own ? found.from : null };
}
