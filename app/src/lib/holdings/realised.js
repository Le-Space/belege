// The realised result of each crypto disposal (#1224): what the units that
// went out cost by the books' method (FIFO or the moving weighted average,
// holdings/settings.js `costMethodOf`), against the euro value the booking
// carries. Every crypto booking is booked at the euro value of its day, so
// without this the difference stays on the asset's ledger account; the
// export books it as a gain or a loss (export/plan.js), the booking's detail,
// the yearly statement and the Bestandsliste show it. Its accounts are saved
// in Einstellungen → Buchhaltung (#1230, year-end-accounts.js); until they
// are, the export holds the lines back. Pure.
//
// A disposal is what goes out other than by an own transfer: a sale, a
// swap's outgoing side, a payment in crypto, a network fee booked on its own.
// Its cost comes from @le-space/holdings, the same code the Bestandsliste
// values with, in the same pool (`scope`). A result is never guessed: where
// the cost or the value is not known, it is null and says why.

import { cutoffAt, holdingsAt } from '@le-space/holdings';
import { inBooksDays } from './books-day.js';
import { movementsOf } from './books.js';

/** @typedef {Record<string, any>} Rec */

/**
 * @typedef {object} Realised one disposal's result under the books' method
 * @property {string} id the booking's
 * @property {string} accountId
 * @property {string} day the booking's day, YYYY-MM-DD
 * @property {string} asset
 * @property {number} decimals
 * @property {string} units what went out, positive
 * @property {'fifo' | 'average'} method
 * @property {number} proceeds the euro value booked, in cents
 * @property {number} cost the acquisition cost by the method, in cents
 * @property {number | null} result proceeds − cost: a gain above zero, a loss below; null not known
 * @property {import('@le-space/holdings/holdings').Unknown | null} unknown why not known
 */

/** Far enough ahead that every booking counts; a result depends only on what came before it. */
const ALL = cutoffAt({ date: '2999-12-31' });

/**
 * The result of every crypto disposal in the books, by booking id.
 *
 * @param {{ transactions: Rec[], accounts: Rec[], classifications: Record<string, any> }} books
 * @param {{ method: 'fifo' | 'average', scope?: 'asset' | 'wallet', timeZone?: string }} how
 *   `timeZone`: the books' (holdings/settings.js), Europe/Berlin by default; a disposal's day is
 *   the day of its moment there, as the export and the Bestandsliste cut (#1236)
 * @returns {Map<string, Realised>}
 */
export function realisedResults(books, { method, scope = 'asset', timeZone }) {
	const day = new Map(
		inBooksDays(books.transactions, books.accounts, timeZone).map((t) => [
			String(t.id),
			String(t.bookedOn ?? '')
		])
	);
	const { disposals } = holdingsAt({ movements: movementsOf(books), cutoff: ALL, scope });
	/** @type {Map<string, Realised>} */
	const out = new Map();
	for (const d of disposals) {
		out.set(d.id, {
			id: d.id,
			accountId: d.account,
			day: day.get(d.id) || String(d.day ?? d.at ?? '').slice(0, 10),
			asset: d.asset,
			decimals: d.decimals,
			units: d.units,
			method,
			proceeds: d.proceeds,
			cost: d.cost[method],
			result: d.result[method],
			unknown: d.unknown[method]
		});
	}
	return out;
}

/**
 * The results of the disposals booked from `from` to `to` (days, both
 * included), on one account or all: the sum of what is known, gains and
 * losses apart, and how many are not known.
 *
 * @param {Map<string, Realised>} results
 * @param {{ from: string, to: string, accountId?: string }} range
 */
export function realisedSum(results, { from, to, accountId }) {
	let gains = 0;
	let losses = 0;
	let proceeds = 0;
	let cost = 0;
	let count = 0;
	let unknown = 0;
	for (const r of results.values()) {
		if (r.day < from || r.day > to) continue;
		if (accountId !== undefined && r.accountId !== accountId) continue;
		count++;
		if (r.result === null) {
			unknown++;
			continue;
		}
		proceeds += r.proceeds;
		cost += r.cost;
		if (r.result > 0) gains += r.result;
		else losses += r.result;
	}
	return { gains, losses, sum: gains + losses, proceeds, cost, count, unknown };
}
