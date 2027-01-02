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
	coinOf,
	countsBy,
	cutoffAt,
	earlierDates,
	holdingsAt,
	valuationSeries,
	valueHoldings
} from '@le-space/holdings';
import { balancesOn } from '@le-space/holdings/daily';
import { toUnits } from '../assets/quantity.js';
import { accountStart, manualStarts } from './first-seen.js';
import { listPositions } from './list.js';
import {
	coinsOf,
	isCryptoAccount,
	movementsOf,
	reportedBalances,
	withoutFakeAccounts
} from './books.js';
import { coinNames } from './coins.js';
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
 * @property {Record<string, ClosingRate | { error: string }>} rates at the date, by coin
 * @property {Record<string, string>} rateErrors earlier dates' missing rates: `<date> <name>` → why
 * @property {import('./coins.js').Coins} coins which accounts hold the same coin
 * @property {Map<string, string>} names of the coins booked by the date: the symbol, with the
 *   contract where two share one (coins.js coinNames)
 * @property {import('@le-space/holdings/balance-check').BalanceCheck[]} checks
 * @property {Map<string, Rec>} accounts by id
 * @property {Absent[]} absent crypto accounts not in the list that may have held something
 *   at the date: nothing establishes that they did not exist yet
 * @property {number} notYet crypto accounts established not to have existed at the date
 * @property {RealisedOfYear} realised the realised results of the disposals since the date a
 *   year before, up to this one (#1224)
 */

/**
 * @typedef {object} Absent a crypto account without a booking by the date, and not known to be new
 * @property {string} account its id
 * @property {string} asset
 * @property {'before-first' | 'history-missing' | 'no-bookings'} reason `before-first`: its
 *   first booking is after the date and nothing says since when it exists; `history-missing`:
 *   it had appeared by the date and the books have no booking that early; `no-bookings`: no
 *   booking at all, while its source reports a balance
 * @property {string | null} first the day of its first booking
 * @property {string | null} start the day it first appeared, where established
 * @property {'takeover' | 'chain' | 'ledger' | 'manual' | null} startSource
 */

/**
 * The crypto accounts the list at a date does not have, and why that may be
 * a gap (first-seen.js): the list counts an account without a booking by the
 * date as holding nothing, which is right only for one that did not exist
 * yet. An account without any booking is named only where its source
 * reports a balance – a listed token never touched is no gap.
 *
 * @param {object} p
 * @param {import('@le-space/holdings/holdings').Movement[]} p.movements
 * @param {Rec[]} p.accounts
 * @param {import('./settings.js').HoldingsSettings} p.settings
 * @param {string} p.date
 * @param {Record<string, import('./first-seen.js').ManualStart>} p.starts
 * @returns {{ absent: Absent[], notYet: number }}
 */
export function absentAt({ movements, accounts, settings, date, starts }) {
	const crypto = accounts.filter(isCryptoAccount);
	const byId = new Map(crypto.map((a) => [String(a.id), a]));
	const startOf = (/** @type {Rec} */ a) => accountStart(a, starts);
	const { without } = balancesOn({
		movements,
		date,
		timeZone: settings.timeZone,
		time: settings.cutoffTime,
		accounts: crypto.map((a) => {
			const start = startOf(a);
			return {
				account: String(a.id),
				asset: String(a.asset),
				...(start ? { start: start.at ? { at: start.at } : { day: start.day } } : {})
			};
		})
	});
	const reportsBalance = (/** @type {Rec | undefined} */ a) => {
		try {
			return BigInt(toUnits(String(a?.balance), Number(a?.decimals))) !== 0n;
		} catch {
			return false;
		}
	};
	/** @type {Absent[]} */
	const absent = [];
	let notYet = 0;
	for (const w of without) {
		const a = byId.get(w.account);
		if (w.reason === 'not-yet') notYet++;
		else if (w.reason !== 'no-bookings' || reportsBalance(a))
			absent.push({
				account: w.account,
				asset: w.asset,
				reason: w.reason,
				first: w.first,
				start: w.start,
				startSource: (a && startOf(a)?.source) ?? null
			});
	}
	return { absent, notYet };
}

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
 * @param {string[]} [p.also] coins to ask for besides those held by the bookings
 * @returns {Promise<{ cutoff: import('@le-space/holdings/cutoff').Cutoff, rates: Record<string, ClosingRate | { error: string }> }>}
 */
async function ratesAt({ movements, settings, date, fetchRates, also = [] }) {
	const cutoff = cutoffAt({ date, time: settings.cutoffTime, timeZone: settings.timeZone });
	const held = holdingsAt({ movements, cutoff, scope: settings.scope })
		.pools.filter((p) => BigInt(p.units) > 0n)
		.map(coinOf);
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
 * @param {string[]} [p.also] coins the statements hold besides those the bookings give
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
 * @param {unknown} [p.starts] since when accounts exist, as a person states it (the daily
 *   balances' settings, `starts`): what no source proves
 * @returns {Promise<HoldingsReport>}
 */
export async function holdingsReport({ books, settings, date, fetchRates, starts }) {
	const held = withoutFakeAccounts(books.accounts, books.transactions, books.classifications);
	const movements = movementsOf(books);
	const at = (/** @type {string} */ d) =>
		cutoffAt({ date: d, time: settings.cutoffTime, timeZone: settings.timeZone });
	const cutoff = at(date);
	const coins = coinsOf(books);
	const names = coinNames(coins, movements.filter((m) => countsBy(m, cutoff)).map(coinOf));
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
				if (d !== date) rateErrors[`${d} ${names.get(asset) ?? asset}`] = r.error;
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
		coins,
		names,
		checks: checkBalances({ movements, balances: reportedBalances(held, cutoff) }),
		...absentAt({
			movements,
			accounts: held,
			settings,
			date,
			starts: manualStarts(starts)
		}),
		accounts: new Map(books.accounts.map((a) => [String(a.id), a]))
	};
}
