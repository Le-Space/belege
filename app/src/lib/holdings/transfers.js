// What an own crypto transfer is booked at (#1234, #1235): the acquisition
// cost of the units it moves, by the books' method (FIFO or the moving
// weighted average, holdings/settings.js `costMethodOf`) in the books' pool
// (`scope`) – not the euro value of its day. A transfer between two own
// accounts realises nothing: at cost, both sides carry the same amount, so
// nothing stays on Geldtransit, and each crypto ledger account keeps carrying
// the acquisition cost of what its accounts hold, as the Bestandsliste lists
// it. At the day's value the price gain up to the transfer would move from
// one ledger account to the other, and two sides valued at different moments
// would leave their difference on Geldtransit for good.
//
// The cost comes from @le-space/holdings (`transfers`), the code the
// Bestandsliste and the realised results (realised.js) compute with. It is
// never guessed: where units came in without a euro value, or more was sent
// than was held, the cost is not known and says why – the export then holds
// the transfer's line back and lists it (export/plan.js).
//
// Which euro amount stands where:
//   - DATEV export: the cost, on both sides (export/plan.js `transferAmount`);
//   - Kontoauszug and Jahresauszug: the same cost, marked "AK" in the rate
//     column, with a note – the statement is the transfer line's receipt
//     (export/statement.js);
//   - Bestandsliste: no transfer at all – the cost column of a row is what the
//     transfers left there;
//   - the booking itself keeps its day's value and rate: that is what moved,
//     valued at the market, and what the payment list shows.
//
// A write-down made on the units at an earlier balance-sheet date goes with
// them (holdings `writeDown`), but is not part of the transfer's amount: the
// month's export does not know it (it needs that date's closing rates). The
// export of the fiscal year's last month moves it between the two ledger
// accounts (datev-lines.js, kind `move`).
//
// Pure.

import { cutoffAt, holdingsAt } from '@le-space/holdings';
import { movementsOf } from './books.js';

/** @typedef {Record<string, any>} Rec */

/**
 * @typedef {object} TransferCost one side of an own transfer, at cost
 * @property {string} id the booking's
 * @property {string} accountId
 * @property {string} asset
 * @property {'out' | 'in'} side
 * @property {string} units what moved, positive
 * @property {string} paired of them, those whose other side is in the books
 * @property {'fifo' | 'average'} method
 * @property {number} cost the acquisition cost of the units by the method, in cents
 * @property {import('@le-space/holdings/holdings').Unknown | null} unknown why the cost is not known
 */

/** Far enough ahead that every booking counts. */
const ALL = cutoffAt({ date: '2999-12-31' });

/**
 * The cost every own crypto transfer in the books moves, by booking id.
 *
 * @param {{ transactions: Rec[], accounts: Rec[], classifications: Record<string, any> }} books
 * @param {{ method: 'fifo' | 'average', scope?: 'asset' | 'wallet' }} how
 * @returns {Map<string, TransferCost>}
 */
export function transferCosts(books, { method, scope = 'asset' }) {
	const { transfers } = holdingsAt({ movements: movementsOf(books), cutoff: ALL, scope });
	/** @type {Map<string, TransferCost>} */
	const out = new Map();
	for (const t of transfers) {
		out.set(t.id, {
			id: t.id,
			accountId: t.account,
			asset: t.asset,
			side: t.side,
			units: t.units,
			paired: t.paired,
			method,
			cost: t.cost[method],
			unknown: t.unknown[method]
		});
	}
	return out;
}
