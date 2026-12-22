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
	cutoffAt,
	earlierDates,
	holdingsAt,
	valuationSeries
} from '@le-space/holdings';
import { movementsOf, reportedBalances } from './books.js';
import { balanceSheetDate } from './settings.js';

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
 */

/**
 * The fiscal years of the books with crypto: from the first crypto booking's
 * to the current one.
 *
 * @param {Rec[]} movements
 * @param {string} yearEnd MM-DD
 * @param {Date} [now]
 * @returns {number[]} newest first
 */
export function fiscalYears(movements, yearEnd, now = new Date()) {
	const days = movements.map((m) => String(m.at ?? m.day).slice(0, 10)).sort();
	const year = now.getUTCFullYear();
	if (!days.length) return [year];
	const first = Number(days[0].slice(0, 4));
	/** A day belongs to the fiscal year whose end is on or after it. */
	const firstYear = days[0] > balanceSheetDate(first, yearEnd) ? first + 1 : first;
	const today = now.toISOString().slice(0, 10);
	const lastYear = today > balanceSheetDate(year, yearEnd) ? year + 1 : year;
	const out = [];
	for (let y = lastYear; y >= firstYear; y--) out.push(y);
	return out;
}

/**
 * @param {object} p
 * @param {{ transactions: Rec[], accounts: Rec[], classifications: Record<string, any> }} p.books
 * @param {import('./settings.js').HoldingsSettings} p.settings
 * @param {string} p.date YYYY-MM-DD, the balance-sheet date
 * @param {(assets: string[], cutoff: import('@le-space/holdings/cutoff').Cutoff, manual: Record<string, { rate: string, reason: string }>) => Promise<Record<string, ClosingRate | { error: string }>>} p.fetchRates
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
		const c = at(d);
		const held = holdingsAt({ movements, cutoff: c, scope: settings.scope })
			.pools.filter((p) => BigInt(p.units) > 0n)
			.map((p) => p.asset);
		const answer = held.length ? await fetchRates(held, c, settings.manualRates[d] ?? {}) : {};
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
	return {
		cutoff,
		settings,
		valuation: series[series.length - 1],
		previous: series.length > 1 ? series[series.length - 2] : null,
		earlier,
		rates,
		rateErrors,
		checks: checkBalances({ movements, balances: reportedBalances(books.accounts, cutoff) }),
		accounts: new Map(books.accounts.map((a) => [String(a.id), a]))
	};
}
