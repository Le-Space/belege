// SPDX-License-Identifier: AGPL-3.0-or-later
// Holdings at a balance-sheet date: quantity per account and asset from the
// bookings, acquisition cost by FIFO and by the moving average, the lower of
// cost and market, and the write-down or write-up against the earlier date;
// and the balance of every account on every day.
// Browser and Node; no network, rates handed in.

export { cutoffAt, countsBy, localDay, isTimeZone, earlierDates } from './cutoff.js';
export { coinOf } from './coin.js';
export { holdingsAt, allocate } from './holdings.js';
export { valueHoldings, marketCents, METHODS } from './value.js';
export { scaleUnits, commonDecimals, onOneScale, MAX_DECIMALS } from './scale.js';
export { checkBalances } from './balance-check.js';
export {
	dailyBalances,
	balancesOn,
	noBalanceReason,
	daysBetween,
	addDays,
	MAX_DAYS
} from './daily.js';

import { holdingsAt } from './holdings.js';
import { valueHoldings } from './value.js';

/**
 * Several balance-sheet dates in a row, oldest first, each carrying its
 * write-downs to the next: the last one is the date asked for, with the
 * write-ups it may owe and the write-downs released by what went out since
 * the date before it (`released`).
 *
 * @param {object} p
 * @param {import('./holdings.js').Movement[]} p.movements
 * @param {{ cutoff: import('./cutoff.js').Cutoff, rates: Record<string, import('./value.js').ClosingRate | null | undefined> }[]} p.dates
 *   oldest first
 * @param {'asset' | 'wallet'} [p.scope]
 * @param {'fifo' | 'average'} [p.method]
 * @returns {import('./value.js').Valuation[]}
 */
export function valuationSeries({ movements, dates, scope = 'asset', method = 'average' }) {
	/** @type {import('./value.js').Valuation[]} */
	const out = [];
	for (const [i, d] of dates.entries()) {
		const before = out[i - 1];
		if (before && before.cutoff.ms >= d.cutoff.ms) throw new Error('dates must be oldest first');
		const holdings = holdingsAt({
			movements,
			cutoff: d.cutoff,
			since: before?.cutoff,
			scope,
			previous: before?.carry
		});
		out.push(valueHoldings({ holdings, rates: d.rates, method, previous: before?.carry }));
	}
	return out;
}
