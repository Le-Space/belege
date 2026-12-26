// The crypto holdings at a balance-sheet date, put together for the page,
// the Bestandsliste PDF and its CSV (#1193): the valuation at the date
// (@le-space/holdings), the earlier fiscal years' dates it carries
// write-downs from, the closing rates with where they came from, and the
// bookings checked against the balances the sources reported.
//
// The closing rates are asked through a function handed in (closing-rates.js
// with the bridge), so this stays testable without a network.

import {
	checkBalances,
	countsBy,
	cutoffAt,
	earlierDates,
	holdingsAt,
	valuationSeries,
	valueHoldings
} from '@le-space/holdings';
import { listPositions } from './list.js';
import { movementsOf, reportedBalances } from './books.js';
import { fiscalYearOf } from '../year/year.js';

/** @typedef {Record<string, any>} Rec */
/** @typedef {import('@le-space/rates/closing-rate').ClosingRate} ClosingRate */

/**
 * @typedef {object} HoldingsReport
 * @property {import('@le-space/holdings/cutoff').Cutoff} cutoff
 * @property {import('./settings.js').HoldingsSettings} settings
 * @property {import('@le-space/holdings/value').Valuation} valuation at the date
 * @property {import('@le-space/holdings/value').Valuation | null} previous at the date a year before
 * @property {string[]} earlier the earlier dates the write-downs were carried through, oldest first
 * @property {Record<string, ClosingRate | { error: string }>} rates at the date, by asset
 * @property {Record<string, string>} rateErrors earlier dates' missing rates: `<date> <asset>` → why
 * @property {import('@le-space/holdings/balance-check').BalanceCheck[]} checks
 * @property {Map<string, Rec>} accounts by id
 * @property {RealisedOfYear} realised the realised results of the disposals since the date a
 *   year before, up to this one (#1224)
 */

/**
 * @typedef {object} RealisedOfYear
 * @property {{ fifo: number, average: number }} sum cents, of the known results
 * @property {number} count disposals
 * @property {{ fifo: number, average: number }} unknown of them, those whose result is not known
 */

/**
 * The realised results of the disposals after one cut-off up to another, by
 * both methods (#1224).
 *
 * @param {import('@le-space/holdings/holdings').Disposal[]} disposals
 * @param {import('@le-space/holdings/cutoff').Cutoff} since
 * @returns {RealisedOfYear}
 */
export function realisedSince(disposals, since) {
	const out = { sum: { fifo: 0, average: 0 }, count: 0, unknown: { fifo: 0, average: 0 } };
	for (const d of disposals) {
		if (countsBy(d, since)) continue;
		out.count++;
		for (const m of /** @type {const} */ (['fifo', 'average'])) {
			const r = d.result[m];
			if (r === null) out.unknown[m]++;
			else out.sum[m] += r;
		}
	}
	return out;
}

/**
 * The fiscal years of the books with crypto: from the first crypto booking's
 * to the current one, named as the year switch names them (year/year.js).
 *
 * @param {Rec[]} movements
 * @param {number} [startMonth] 1–12, the month the fiscal year starts in
 * @param {Date} [now]
 * @returns {number[]} newest first
 */
export function fiscalYears(movements, startMonth = 1, now = new Date()) {
	const days = movements.map((m) => String(m.at ?? m.day).slice(0, 10)).sort();
	const lastYear = /** @type {number} */ (fiscalYearOf(now.toISOString(), startMonth));
	if (!days.length) return [lastYear];
	const firstYear = /** @type {number} */ (fiscalYearOf(days[0], startMonth));
	const out = [];
	for (let y = lastYear; y >= firstYear; y--) out.push(y);
	return out;
}

/** @typedef {(assets: string[], cutoff: import('@le-space/holdings/cutoff').Cutoff, manual: Record<string, { rate: string, reason: string }>) => Promise<Record<string, ClosingRate | { error: string }>>} FetchRates */

/**
 * The closing rates at one balance-sheet date: its cut-off from the settings
 * (time zone, cut-off time), the assets held then – and any `also` asked for
 * besides – asked with the rates set by hand for that date. The one way both
 * the Bestandsliste and the year's statements (#1220) get a closing rate, so
 * the two always agree.
 *
 * @param {object} p
 * @param {import('@le-space/holdings/holdings').Movement[]} p.movements movementsOf(books)
 * @param {import('./settings.js').HoldingsSettings} p.settings
 * @param {string} p.date YYYY-MM-DD
 * @param {FetchRates} p.fetchRates
 * @param {string[]} [p.also] assets to ask for besides those held by the bookings
 * @returns {Promise<{ cutoff: import('@le-space/holdings/cutoff').Cutoff, rates: Record<string, ClosingRate | { error: string }> }>}
 */
async function ratesAt({ movements, settings, date, fetchRates, also = [] }) {
	const cutoff = cutoffAt({ date, time: settings.cutoffTime, timeZone: settings.timeZone });
	const held = holdingsAt({ movements, cutoff, scope: settings.scope })
		.pools.filter((p) => BigInt(p.units) > 0n)
		.map((p) => p.asset);
	const assets = [...new Set([...held, ...also])];
	const rates = assets.length
		? await fetchRates(assets, cutoff, settings.manualRates[date] ?? {})
		: {};
	return { cutoff, rates };
}

/**
 * The closing rates at a balance-sheet date, for the year's statements
 * (#1220): the same cut-off, rates set by hand and way of asking as
 * holdingsReport's for that date – with the Bestandsliste's row number of
 * each account and asset (list.js listPositions over valueHoldings' rows,
 * whose order does not depend on the rates) and the method of the cost.
 *
 * @param {object} p
 * @param {{ transactions: Rec[], accounts: Rec[], classifications: Record<string, any> }} p.books
 * @param {import('./settings.js').HoldingsSettings} p.settings
 * @param {string} p.date YYYY-MM-DD, the balance-sheet date
 * @param {FetchRates} p.fetchRates
 * @param {string[]} [p.also] assets the statements hold besides those the bookings give
 */
export async function closingRatesAt({ books, settings, date, fetchRates, also = [] }) {
	const movements = movementsOf(books);
	const { cutoff, rates } = await ratesAt({ movements, settings, date, fetchRates, also });
	const holdings = holdingsAt({ movements, cutoff, scope: settings.scope });
	/** @type {Record<string, ClosingRate | null>} */
	const usable = {};
	for (const [asset, r] of Object.entries(rates)) usable[asset] = 'error' in r ? null : r;
	const { rows } = valueHoldings({ holdings, rates: usable, method: settings.method });
	return { cutoff, rates, position: listPositions(rows), method: settings.method };
}

/**
 * The number of crypto rows in the Bestandsliste at a date, without asking a
 * rate: valueHoldings' rows do not depend on the rates. The bank accounts in
 * another currency (#1222) are numbered after them.
 *
 * @param {object} p
 * @param {{ transactions: Rec[], accounts: Rec[], classifications: Record<string, any> }} p.books
 * @param {import('./settings.js').HoldingsSettings} p.settings
 * @param {string} p.date YYYY-MM-DD
 */
export function cryptoRowCount({ books, settings, date }) {
	const cutoff = cutoffAt({ date, time: settings.cutoffTime, timeZone: settings.timeZone });
	const holdings = holdingsAt({ movements: movementsOf(books), cutoff, scope: settings.scope });
	return valueHoldings({ holdings, rates: {}, method: settings.method }).rows.length;
}

/**
 * @param {object} p
 * @param {{ transactions: Rec[], accounts: Rec[], classifications: Record<string, any> }} p.books
 * @param {import('./settings.js').HoldingsSettings} p.settings
 * @param {string} p.date YYYY-MM-DD, the balance-sheet date
 * @param {FetchRates} p.fetchRates
 * @returns {Promise<HoldingsReport>}
 */
export async function holdingsReport({ books, settings, date, fetchRates }) {
	const movements = movementsOf(books);
	const at = (/** @type {string} */ d) =>
		cutoffAt({ date: d, time: settings.cutoffTime, timeZone: settings.timeZone });
	const cutoff = at(date);
	const firstDay = movements.map((m) => String(m.at ?? m.day).slice(0, 10)).sort()[0];
	const firstYear = firstDay ? Number(firstDay.slice(0, 4)) : Number(date.slice(0, 4));
	const earlier = earlierDates(date, firstYear)
		.filter((d) => firstDay && d >= firstDay)
		.reverse();

	/** @type {Record<string, string>} */
	const rateErrors = {};
	/** @type {{ cutoff: import('@le-space/holdings/cutoff').Cutoff, rates: Record<string, any> }[]} */
	const dates = [];
	/** @type {Record<string, ClosingRate | { error: string }>} */
	let rates = {};
	for (const d of [...earlier, date]) {
		const { cutoff: c, rates: answer } = await ratesAt({
			movements,
			settings,
			date: d,
			fetchRates
		});
		/** @type {Record<string, ClosingRate | null>} */
		const usable = {};
		for (const [asset, r] of Object.entries(answer)) {
			if ('error' in r) {
				usable[asset] = null;
				if (d !== date) rateErrors[`${d} ${asset}`] = r.error;
			} else usable[asset] = r;
		}
		dates.push({ cutoff: c, rates: usable });
		if (d === date) rates = answer;
	}
	const series = valuationSeries({
		movements,
		dates,
		scope: settings.scope,
		method: settings.method
	});
	const yearBefore = at(earlierDates(date, Number(date.slice(0, 4)) - 1)[0]);
	const { disposals } = holdingsAt({ movements, cutoff, scope: settings.scope });
	return {
		cutoff,
		settings,
		realised: realisedSince(disposals, yearBefore),
		valuation: series[series.length - 1],
		previous: series.length > 1 ? series[series.length - 2] : null,
		earlier,
		rates,
		rateErrors,
		checks: checkBalances({ movements, balances: reportedBalances(books.accounts, cutoff) }),
		accounts: new Map(books.accounts.map((a) => [String(a.id), a]))
	};
}
