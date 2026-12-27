// SPDX-License-Identifier: AGPL-3.0-or-later
// Simple interest on a running balance, line by line.
//
// An account – a loan, say – has movements: money that came (positive) and
// money that went back (negative), each on a day. A rate was agreed, maybe
// changed later: each rate holds from a day on. Between two changes of the
// balance or the rate, the interest is
//
//   balance × rate × days / days of the year
//
// and that is one line: from, to, days, balance, rate, interest – to be
// checked with a pocket calculator. Each line is rounded to the cent, half
// away from zero, and the sum is the sum of the lines.
//
// What is not decided here but handed in:
//   dayCount     'act/act'  the real days, over 365 or 366 by the year (a span
//                           across New Year is two lines)
//                'act/365'  the real days over 365
//                '30/360'   every month 30 days, the year 360 (the German
//                           commercial method: the 31st and February's last
//                           day count as the 30th)
//   dayOfChange  'excluded' a movement changes the balance from the next day
//                           on: the day money comes bears no interest yet,
//                           the day it goes back still does (§ 187 Abs. 1 BGB)
//                'included' it changes the balance on its own day
//
// Simple interest: interest is never added to the balance here. No rate for
// a span – no interest computed for it, and the result says so; a rate is
// never assumed. A balance of zero or below bears none.
//
// Money in integer cents (or any smallest unit), rates as decimal strings.
// Browser and Node; no clock, no network.

/** @typedef {'act/act' | 'act/365' | '30/360'} DayCount */
/** @typedef {'excluded' | 'included'} DayOfChange */

/** @type {readonly DayCount[]} */
export const DAY_COUNTS = Object.freeze(['act/act', 'act/365', '30/360']);

/**
 * @typedef {object} Movement
 * @property {string} date YYYY-MM-DD
 * @property {number} cents signed: positive raises the balance
 */

/**
 * @typedef {object} Rate
 * @property {string} from YYYY-MM-DD, the first day the rate holds
 * @property {string | number} percent per year, e.g. '3' or '2.5'; '0' is a rate: none agreed is no entry
 */

/**
 * @typedef {object} InterestLine
 * @property {string} from the first day of the span
 * @property {string} to its last day
 * @property {number} days by the day count
 * @property {number} basis the days of the year the rate is for: 365, 366 or 360
 * @property {number} balanceCents the balance that bears the interest
 * @property {string | null} percent the rate, as handed in; null: none holds
 * @property {number | null} interestCents rounded to the cent; null without a rate
 */

/**
 * @typedef {object} InterestResult
 * @property {InterestLine[]} lines
 * @property {number} interestCents the sum of the lines that have a rate
 * @property {number} openingCents the balance that bears interest on the first day
 * @property {number} closingCents the balance after every movement up to the last day
 * @property {boolean} missingRate a span with a balance above zero has no rate
 */

const DAY = 86_400_000;

/** @param {string} day */
function parts(day) {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day));
	if (!m) throw new Error(`Not a day: ${day}`);
	const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
	const t = Date.UTC(y, mo - 1, d);
	const back = new Date(t);
	if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d)
		throw new Error(`Not a day: ${day}`);
	return { y, mo, d, t };
}

/** @param {number} t */
const dayOf = (t) => new Date(t).toISOString().slice(0, 10);

/** The day `n` days after `day`. @param {string} day @param {number} n */
export function addDays(day, n) {
	return dayOf(parts(day).t + n * DAY);
}

/** @param {number} y */
export const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** A day's place on the 30/360 calendar; the 31st and February's last day are the 30th. @param {string} day */
function place360(day) {
	const { y, mo, d } = parts(day);
	const lastOfFebruary = mo === 2 && d === (isLeapYear(y) ? 29 : 28);
	return y * 360 + (mo - 1) * 30 + (lastOfFebruary ? 30 : Math.min(d, 30));
}

/**
 * The interest days of the span `from`..`to`, both days counted.
 *
 * @param {string} from
 * @param {string} to
 * @param {DayCount} dayCount
 */
export function interestDays(from, to, dayCount) {
	if (dayCount === '30/360') return place360(to) - place360(addDays(from, -1));
	return Math.round((parts(to).t - parts(from).t) / DAY) + 1;
}

/** A rate as millionths of a percent. @param {string | number} percent */
function micro(percent) {
	const s = String(percent).trim().replace(',', '.');
	const m = /^(\d{1,3})(?:\.(\d{1,6}))?$/.exec(s);
	if (!m) throw new Error(`Not a rate: ${percent}`);
	return BigInt(m[1]) * 1_000_000n + BigInt((m[2] ?? '').padEnd(6, '0') || '0');
}

/** `n / d` rounded half away from zero. @param {bigint} n @param {bigint} d */
function divRound(n, d) {
	const neg = n < 0n;
	const a = neg ? -n : n;
	const q = (2n * a + d) / (2n * d);
	return neg ? -q : q;
}

/**
 * One line's interest: balance × rate × days / basis, to the cent.
 *
 * @param {number} balanceCents
 * @param {string | number} percent
 * @param {number} days
 * @param {number} basis
 */
export function lineInterest(balanceCents, percent, days, basis) {
	if (!Number.isSafeInteger(balanceCents)) throw new Error('The balance is not an integer');
	if (balanceCents <= 0 || days <= 0) return 0;
	const n = BigInt(balanceCents) * micro(percent) * BigInt(days);
	return Number(divRound(n, BigInt(basis) * 100n * 1_000_000n));
}

/**
 * The interest of `from`..`to` (both days counted) on the running balance.
 *
 * @param {object} p
 * @param {Movement[]} p.movements all of them, also before `from`: they make the opening balance
 * @param {Rate[]} p.rates
 * @param {string} p.from
 * @param {string} p.to
 * @param {DayCount} p.dayCount
 * @param {DayOfChange} p.dayOfChange
 * @param {number} [p.openingCents] a balance from before the first movement handed in
 * @returns {InterestResult}
 */
export function interestLines({
	movements,
	rates,
	from,
	to,
	dayCount,
	dayOfChange,
	openingCents = 0
}) {
	if (!DAY_COUNTS.includes(dayCount)) throw new Error(`Not a day count: ${dayCount}`);
	if (dayOfChange !== 'excluded' && dayOfChange !== 'included')
		throw new Error(`Not a rule for the day of a change: ${dayOfChange}`);
	if (!Number.isSafeInteger(openingCents)) throw new Error('The opening balance is not an integer');
	if (parts(to).t < parts(from).t) throw new Error('The span ends before it starts');

	// The day from which each movement counts for the interest.
	const shift = dayOfChange === 'excluded' ? 1 : 0;
	const changes = movements
		.map((m) => {
			if (!Number.isSafeInteger(m.cents)) throw new Error('A movement is not an integer');
			return { date: m.date, effective: addDays(m.date, shift), cents: m.cents };
		})
		.sort((a, b) => (a.effective < b.effective ? -1 : a.effective > b.effective ? 1 : 0));
	const sorted = rates
		.map((r) => ({
			from: (parts(r.from), r.from),
			percent: String(r.percent).trim(),
			micro: micro(r.percent)
		}))
		.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));

	// Where a new line starts: a change of the balance, of the rate, and –
	// for act/act – New Year.
	const starts = new Set([from]);
	for (const c of changes) if (c.effective > from && c.effective <= to) starts.add(c.effective);
	for (const r of sorted) if (r.from > from && r.from <= to) starts.add(r.from);
	if (dayCount === 'act/act') {
		for (let y = parts(from).y + 1; y <= parts(to).y; y++) starts.add(`${y}-01-01`);
	}
	const cuts = [...starts].sort();

	const balanceOn = (/** @type {string} */ day) =>
		changes.reduce((n, c) => (c.effective <= day ? n + c.cents : n), openingCents);
	const rateOn = (/** @type {string} */ day) => {
		let found = null;
		for (const r of sorted) if (r.from <= day) found = r;
		return found;
	};

	/** @type {InterestLine[]} */
	const lines = [];
	let interestCents = 0;
	let missingRate = false;
	cuts.forEach((start, i) => {
		const end = i + 1 < cuts.length ? addDays(cuts[i + 1], -1) : to;
		const balanceCents = balanceOn(start);
		const rate = rateOn(start);
		const days = interestDays(start, end, dayCount);
		const basis =
			dayCount === '30/360'
				? 360
				: dayCount === 'act/365'
					? 365
					: isLeapYear(parts(start).y)
						? 366
						: 365;
		const interest = rate ? lineInterest(balanceCents, rate.percent, days, basis) : null;
		if (interest === null && balanceCents > 0) missingRate = true;
		interestCents += interest ?? 0;
		lines.push({
			from: start,
			to: end,
			days,
			basis,
			balanceCents,
			percent: rate ? rate.percent : null,
			interestCents: interest
		});
	});

	return {
		lines,
		interestCents,
		openingCents: balanceOn(from),
		closingCents: movements.reduce((n, m) => (m.date <= to ? n + m.cents : n), openingCents),
		missingRate
	};
}
