// The carrying value on a year's statement of a crypto account (#1255): what
// the units held at the start of the year stand at in the books, and how the
// year leads from there to the closing carrying value.
//
// Opening: the acquisition cost of the units held at the earlier
// balance-sheet date by the books' method (FIFO or the moving average), less
// what was written down then – the value the Bestandsliste of that date
// carries for the account's row. No market rate: an opening balance is not
// revalued. Closing: the Bestandsliste's value of this date. Both come from
// the same holdings report the list is drawn from (holdings/report.js), so
// statement and list cannot drift.
//
// Between them, in euros: opening + additions at cost ± own transfers at cost
// − disposals at cost + the earlier write-down the units that left took with
// them ± the write-down or write-up of this date = closing.
//
// Where the cost is kept per asset across several accounts (`scope: 'asset'`,
// the default), an account carries a share of the pool's cost by its quantity.
// A disposal on one account takes the pool's oldest units, whoever held them,
// so the shares shift between the accounts. That shift is a line of its own
// (`parts.shift`). It is derived, not assumed: every account's shift is worked
// out the same way, and only when they add up to nothing over the pool – what
// one account gained the others lost – is it stated. Else the reason stands.
//
// Without a closing rate the write-down or write-up of the date is not known.
// What is known is the way to the closing balance at acquisition cost, and
// that is what `sum` then gives. Where the source reports another closing
// quantity than the bookings lead to, the sum ends at the bookings' quantity
// and says so (`sum.booked`).
//
// Never a guess. Where the source reports more (or less) at the start than
// the bookings lead to – a holding older than the history – the cost of those
// units is not known: there is no sum, and the reason is given. The same
// where an addition has no euro value: it counts as nothing in the cost, so
// the opening and the closing value are not known either – never 0.
//
// This prepares the figures from the books. It is not tax advice.

import {
	coinOf,
	countsBy,
	cutoffAt,
	earlierDates,
	holdingsAt,
	onOneScale
} from '@le-space/holdings';
import { holdingsReport } from '../holdings/report.js';
import { isCryptoAccount, movementsOf } from '../holdings/books.js';
import { listNumber, listPositions } from '../holdings/list.js';

/** @typedef {Record<string, any>} Rec */

/**
 * @typedef {'opening-units' | 'closing-units' | 'negative' | 'left-out' | 'cost-missing' | 'no-rate' | 'shared-pool' | 'difference'} NoReconciliation
 *   why the euro reconciliation is left out, or stops short of the closing value: `opening-units` / `closing-units` the source's
 *   balance is not the one the bookings lead to; `negative` more went out than the bookings
 *   brought in; `left-out` a booking the holdings cannot count, or a line of the statement they
 *   do not contain; `cost-missing` an addition without a euro value; `no-rate` no closing rate, so
 *   no closing carrying value; `shared-pool` the shift between the accounts of a pool does not
 *   come out at nothing; `difference` the parts do not add up
 */

/**
 * @typedef {object} CarryingSum what the year's parts lead to
 * @property {'value' | 'cost'} to `value` the carrying value, `cost` – without a closing rate –
 *   the acquisition cost: then the opening's write-down is added back and `shiftCost` counts
 * @property {number} cents
 * @property {boolean} booked the source reports another closing quantity: the sum is for the
 *   quantity the bookings give (`closing.booked`)
 */

/**
 * @typedef {object} Carrying
 * @property {'fifo' | 'average'} method
 * @property {'asset' | 'wallet'} scope
 * @property {string} list the Bestandsliste of the closing date, `BL-2026-12-31`
 * @property {number | null} row the account's row in it
 * @property {string | null} previousList the Bestandsliste of the earlier date; null when the
 *   books have no crypto booking by then
 * @property {string} previousDate the earlier balance-sheet date, YYYY-MM-DD
 * @property {object} opening
 * @property {number | null} opening.cents the carrying value; null when not known
 * @property {number} opening.cost the acquisition cost of the units the bookings give
 * @property {number} opening.writeDown what was written down on them at the earlier date
 * @property {boolean} opening.unvalued the earlier date has no closing rate: at cost
 * @property {string} opening.booked the units the bookings give at the earlier date
 * @property {number} opening.decimals of `booked`
 * @property {boolean} opening.costMissing an addition by then came in without a euro value
 * @property {object} closing
 * @property {number | null} closing.cents the Bestandsliste's value; null when not known
 * @property {number} closing.cost
 * @property {string} closing.booked the units the bookings give at the date
 * @property {number} closing.decimals of `booked`
 * @property {object} parts the year's movements on the account, in cents, all ≥ 0 but `released`,
 *   `change` and the two shifts
 * @property {number} parts.additions what came in other than by an own transfer, at cost
 * @property {number} parts.transfersIn own transfers received, at cost
 * @property {number} parts.transfersOut own transfers sent, at cost
 * @property {number} parts.disposals what went out other than by an own transfer, at cost
 * @property {number} parts.released the earlier write-down on what left (disposals, transfers
 *   sent) less what came with transfers received; signed
 * @property {number | null} parts.change the write-down (< 0) or write-up (> 0) of this date
 * @property {number} parts.shift what shifted between the accounts of a shared pool, at the
 *   carrying value; signed, 0 for a pool of one account
 * @property {number} parts.shiftCost the same at acquisition cost
 * @property {CarryingSum | null} sum null when the parts lead nowhere that is known
 * @property {NoReconciliation | null} reason why there is no sum, or why it stops short; null
 *   when it leads to the closing value
 */

/**
 * Whether a statement gets a carrying value: a year's statement of a crypto
 * account that knows its balance.
 *
 * @param {import('./statement.js').Statement} statement
 */
const carried = (statement) =>
	statement.period?.kind === 'year' &&
	isCryptoAccount(statement.account) &&
	typeof statement.balances?.opening.units === 'string' &&
	typeof statement.balances?.closing.units === 'string';

/**
 * One statement's carrying values, from the holdings report of its closing
 * date; null for a statement that gets none.
 *
 * @param {import('./statement.js').Statement} statement
 * @param {object} p
 * @param {import('../holdings/report.js').HoldingsReport} p.report of the statement's last day
 * @param {import('@le-space/holdings/holdings').Movement[]} p.movements movementsOf(books)
 * @returns {Carrying | null}
 */
export function carryingValue(statement, { report, movements }) {
	if (!carried(statement)) return null;
	const { settings, cutoff, valuation, previous } = report;
	const m = settings.method;
	const scope = settings.scope;
	const id = String(statement.account.id);
	const asset = String(statement.account.asset);
	/** The pool is the coin's: another token of the same symbol is none of it. */
	const coin = report.coins.of(id) ?? asset;
	const inPool = (/** @type {Rec} */ x) => coinOf(/** @type {any} */ (x)) === coin;
	const previousDate = earlierDates(cutoff.date, Number(cutoff.date.slice(0, 4)) - 1)[0];
	const since = cutoffAt({
		date: previousDate,
		time: settings.cutoffTime,
		timeZone: settings.timeZone
	});
	// The same call the report's last valuation was made from (valuationSeries).
	const holdings = holdingsAt({
		movements,
		cutoff,
		since: previous?.cutoff,
		scope,
		previous: previous?.carry
	});
	/** Of an account of the pool. @param {string} account */
	const of = (account) => (/** @type {{ account: string, asset: string }} */ x) =>
		x.account === account && x.asset === asset;
	const mine = of(id);
	const inYear = (/** @type {{ at?: string, day?: string }} */ x) => !countsBy(x, since);
	const total = (/** @type {number[]} */ n) => n.reduce((s, x) => s + x, 0);

	const before = previous?.rows.find(mine);
	const now = valuation.rows.find(mine);
	const booked = { opening: before?.units ?? '0', closing: now?.units ?? '0' };
	const reported = /** @type {{ opening: { units: string }, closing: { units: string } }} */ (
		statement.balances
	);
	// The statement counts in the account's decimals, a row says its own: compared on one scale.
	const own = Number(statement.account.decimals);
	const same = (/** @type {string} */ units, /** @type {typeof now} */ row) => {
		const [a, b] = onOneScale(
			{ units, decimals: own },
			{ units: row?.units ?? '0', decimals: row?.decimals ?? own }
		);
		return a === b;
	};
	const agrees = {
		opening: same(reported.opening.units, before),
		closing: same(reported.closing.units, now)
	};
	const negative = BigInt(booked.opening) < 0n || BigInt(booked.closing) < 0n;
	/** An addition without a euro value in the pool the account's cost is kept in. */
	const missingIn = (/** @type {Rec[] | undefined} */ warnings) =>
		(warnings ?? []).some(
			(w) => w.code === 'cost-missing' && inPool(w) && (scope === 'asset' || w.account === id)
		);
	/** Held at a cost an addition without a euro value is part of: the figure would be too low. */
	const unknownCost = {
		opening: missingIn(previous?.warnings) && BigInt(booked.opening) !== 0n,
		closing: missingIn(valuation.warnings) && BigInt(booked.closing) !== 0n
	};

	/** A booking the holdings left out: what the account carries is not all it moved. */
	const invalid = holdings.warnings.filter((w) => w.code === 'invalid');
	/**
	 * What the holdings have of the account, by booking: what went out and every transfer from
	 * their own result, an acquisition from the movements they counted. A line that moved
	 * something and is in none of them is missing from the parts, also where 0 = 0 adds up.
	 */
	const uncounted = new Set(invalid.map((w) => w.id));
	const contained = new Set([
		...holdings.disposals.filter(mine).map((d) => d.id),
		...holdings.transfers.filter(mine).map((t) => t.id),
		...movements
			.filter(
				(x) =>
					mine(x) &&
					!x.transfer &&
					!x.units.startsWith('-') &&
					!uncounted.has(x.id) &&
					countsBy(x, cutoff)
			)
			.map((x) => x.id)
	]);
	const leftOut =
		invalid.some((w) =>
			scope === 'asset' ? !w.asset || inPool(w) : !w.account || w.account === id
		) ||
		statement.lines.some(
			(l) => l.quantity !== null && !/^-?0+$/.test(l.quantity) && !contained.has(String(l.tx.id))
		);

	const openingCost = before?.[m].cost ?? 0;
	const openingValue = before ? before[m].value : 0;
	const opening = {
		cents:
			agrees.opening && !negative && !unknownCost.opening ? (openingValue ?? openingCost) : null,
		cost: openingCost,
		writeDown: openingValue === null ? 0 : openingCost - openingValue,
		unvalued: Boolean(before) && openingValue === null,
		booked: booked.opening,
		decimals: before?.decimals ?? own,
		costMissing: missingIn(previous?.warnings)
	};
	const closingValue = now ? now[m].value : 0;
	const closing = {
		cents: agrees.closing && !negative && !unknownCost.closing ? closingValue : null,
		cost: now?.[m].cost ?? 0,
		booked: booked.closing,
		decimals: now?.decimals ?? own
	};

	/** The year's parts on one account of the pool. @param {string} account */
	const partsOf = (account) => {
		const its = of(account);
		const disposals = holdings.disposals.filter((d) => its(d) && inYear(d));
		const transfers = holdings.transfers.filter((t) => its(t) && inYear(t));
		const sent = transfers.filter((t) => t.side === 'out');
		const received = transfers.filter((t) => t.side === 'in');
		const start = previous?.rows.find(its);
		const end = valuation.rows.find(its);
		const startCost = start?.[m].cost ?? 0;
		const writeDown = start && start[m].value !== null ? startCost - Number(start[m].value) : 0;
		const parts = {
			additions: total(
				movements
					.filter(
						(x) =>
							its(x) &&
							!x.transfer &&
							/^\d*[1-9]\d*$/.test(x.units) &&
							countsBy(x, cutoff) &&
							inYear(x)
					)
					.map((x) => Math.abs(Math.round(Number(x.costCents ?? 0))))
			),
			transfersIn: total(received.map((t) => t.cost[m])),
			transfersOut: total(sent.map((t) => t.cost[m])),
			disposals: total(disposals.map((d) => d.cost[m])),
			released:
				total(disposals.map((d) => d.released[m])) +
				total(sent.map((t) => t.writeDown[m])) -
				total(received.map((t) => t.writeDown[m])),
			change: end ? end[m].change : 0
		};
		// What the account's share of the pool's cost moved beyond its own movements, and the
		// same for the earlier write-down still on it.
		const shiftCost =
			(end?.[m].cost ?? 0) -
			(startCost + parts.additions + parts.transfersIn - parts.transfersOut - parts.disposals);
		const shiftWriteDown = (end?.[m].carried ?? 0) - (writeDown - parts.released);
		return { ...parts, shiftCost, shift: shiftCost - shiftWriteDown };
	};
	const parts = partsOf(id);
	const pool =
		scope === 'asset'
			? [
					...new Set([
						id,
						...[
							...(previous?.rows ?? []),
							...valuation.rows,
							...holdings.disposals,
							...holdings.transfers,
							...movements.filter((x) => countsBy(x, cutoff))
						]
							.filter(inPool)
							.map((x) => x.account)
					])
				].map(partsOf)
			: [parts];
	// One account's shift is another's: over the pool nothing is left, or a part is missing.
	const exact =
		total(pool.map((p) => p.shiftCost)) === 0 &&
		total(pool.map((p) => p.shift)) === 0 &&
		(scope === 'asset' || (parts.shiftCost === 0 && parts.shift === 0));

	/** @type {NoReconciliation | null} */
	const reason = !agrees.opening
		? 'opening-units'
		: negative
			? 'negative'
			: leftOut
				? 'left-out'
				: opening.costMissing || missingIn(valuation.warnings)
					? 'cost-missing'
					: !exact
						? scope === 'asset'
							? 'shared-pool'
							: 'difference'
						: !agrees.closing
							? 'closing-units'
							: closingValue === null
								? 'no-rate'
								: null;
	/** @type {CarryingSum | null} */
	const sum =
		reason === null || reason === 'no-rate' || reason === 'closing-units'
			? {
					to: closingValue === null ? 'cost' : 'value',
					cents: closingValue ?? closing.cost,
					booked: !agrees.closing
				}
			: null;

	return {
		method: m,
		scope,
		list: listNumber(cutoff.date),
		row: listPositions(valuation.rows)(id, asset),
		previousList: previous ? listNumber(previous.cutoff.date) : null,
		previousDate,
		opening,
		closing,
		parts,
		sum,
		reason
	};
}

/**
 * The year's statements of crypto accounts with their carrying values (#1255):
 * one holdings report of the year's last day for all of them – the
 * Bestandsliste's, asked the same way. Where the rates cannot be asked at all,
 * the cost still stands and the values say they are not known. Other
 * statements are returned as they are, and nothing is asked without one.
 *
 * @param {import('./statement.js').Statement[]} statements
 * @param {object} p
 * @param {{ transactions: Rec[], accounts: Rec[], classifications: Record<string, any> }} p.books
 * @param {import('../holdings/settings.js').HoldingsSettings} p.settings
 * @param {import('../holdings/report.js').FetchRates} p.fetchRates
 * @returns {Promise<import('./statement.js').Statement[]>}
 */
export async function withCarryingValues(statements, { books, settings, fetchRates }) {
	const first = statements.find(carried);
	if (!first) return statements;
	const date = first.period.to;
	/** @type {import('../holdings/report.js').HoldingsReport} */
	let report;
	try {
		report = await holdingsReport({ books, settings, date, fetchRates });
	} catch (error) {
		const why = error instanceof Error ? error.message : String(error);
		report = await holdingsReport({
			books,
			settings,
			date,
			fetchRates: async (assets) => Object.fromEntries(assets.map((a) => [a, { error: why }]))
		});
	}
	const movements = movementsOf(books);
	return statements.map((s) => {
		const carrying = carryingValue(s, { report, movements });
		return carrying ? { ...s, carrying } : s;
	});
}
