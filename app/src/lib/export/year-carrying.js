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
// Never a guess. Where the source reports more (or less) at the start than
// the bookings lead to – a holding older than the history – the cost of those
// units is not known: the statement says so and leaves the reconciliation
// out, with the reason. The same where an addition has no euro value, where
// there is no closing rate, and where the cost is kept per asset across
// several accounts (`scope: 'asset'`), so that an account's share shifts with
// its quantity and its own movements do not add up to it.
//
// This prepares the figures from the books. It is not tax advice.

import { countsBy, cutoffAt, earlierDates, holdingsAt, onOneScale } from '@le-space/holdings';
import { holdingsReport } from '../holdings/report.js';
import { isCryptoAccount, movementsOf } from '../holdings/books.js';
import { listNumber, listPositions } from '../holdings/list.js';

/** @typedef {Record<string, any>} Rec */

/**
 * @typedef {'opening-units' | 'closing-units' | 'negative' | 'left-out' | 'cost-missing' | 'no-rate' | 'shared-pool' | 'difference'} NoReconciliation
 *   why the euro reconciliation is left out: `opening-units` / `closing-units` the source's
 *   balance is not the one the bookings lead to; `negative` more went out than the bookings
 *   brought in; `left-out` a booking the holdings cannot count, or a line of the
 *   statement they do not contain; `cost-missing` an addition without a euro value; `no-rate` no closing rate, so
 *   no closing carrying value; `shared-pool` the cost is kept per asset across accounts;
 *   `difference` the parts do not add up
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
 * @property {object} parts the year's movements on the account, in cents, all ≥ 0 but the last two
 * @property {number} parts.additions what came in other than by an own transfer, at cost
 * @property {number} parts.transfersIn own transfers received, at cost
 * @property {number} parts.transfersOut own transfers sent, at cost
 * @property {number} parts.disposals what went out other than by an own transfer, at cost
 * @property {number} parts.released the earlier write-down on what left (disposals, transfers
 *   sent) less what came with transfers received; signed
 * @property {number | null} parts.change the write-down (< 0) or write-up (> 0) of this date
 * @property {NoReconciliation | null} reason why there is no reconciliation; null when there is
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
	const mine = (/** @type {{ account: string, asset: string }} */ x) =>
		x.account === id && x.asset === asset;
	const inYear = (/** @type {{ at?: string, day?: string }} */ x) => !countsBy(x, since);
	const sum = (/** @type {number[]} */ n) => n.reduce((s, x) => s + x, 0);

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
			(w) =>
				w.code === 'cost-missing' && w.asset === asset && (scope === 'asset' || w.account === id)
		);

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
			scope === 'asset' ? !w.asset || w.asset === asset : !w.account || w.account === id
		) ||
		statement.lines.some(
			(l) => l.quantity !== null && !/^-?0+$/.test(l.quantity) && !contained.has(String(l.tx.id))
		);

	const openingCost = before?.[m].cost ?? 0;
	const openingValue = before ? before[m].value : 0;
	const opening = {
		cents: agrees.opening && !negative ? (openingValue ?? openingCost) : null,
		cost: openingCost,
		writeDown: openingValue === null ? 0 : openingCost - openingValue,
		unvalued: Boolean(before) && openingValue === null,
		booked: booked.opening,
		decimals: before?.decimals ?? own,
		costMissing: missingIn(previous?.warnings)
	};
	const closingValue = now ? now[m].value : 0;
	const closing = {
		cents: agrees.closing && !negative ? closingValue : null,
		cost: now?.[m].cost ?? 0,
		booked: booked.closing,
		decimals: now?.decimals ?? own
	};

	const disposals = holdings.disposals.filter((d) => mine(d) && inYear(d));
	const transfers = holdings.transfers.filter((t) => mine(t) && inYear(t));
	const sent = transfers.filter((t) => t.side === 'out');
	const received = transfers.filter((t) => t.side === 'in');
	const parts = {
		additions: sum(
			movements
				.filter(
					(x) =>
						mine(x) &&
						!x.transfer &&
						/^\d*[1-9]\d*$/.test(x.units) &&
						countsBy(x, cutoff) &&
						inYear(x)
				)
				.map((x) => Math.abs(Math.round(Number(x.costCents ?? 0))))
		),
		transfersIn: sum(received.map((t) => t.cost[m])),
		transfersOut: sum(sent.map((t) => t.cost[m])),
		disposals: sum(disposals.map((d) => d.cost[m])),
		released:
			sum(disposals.map((d) => d.released[m])) +
			sum(sent.map((t) => t.writeDown[m])) -
			sum(received.map((t) => t.writeDown[m])),
		change: now ? now[m].change : 0
	};

	const adds =
		opening.cents !== null &&
		closing.cents !== null &&
		parts.change !== null &&
		opening.cents +
			parts.additions +
			parts.transfersIn -
			parts.transfersOut -
			parts.disposals +
			parts.released +
			parts.change ===
			closing.cents;
	/** @type {NoReconciliation | null} */
	const reason = !agrees.opening
		? 'opening-units'
		: !agrees.closing
			? 'closing-units'
			: negative
				? 'negative'
				: leftOut
					? 'left-out'
					: opening.costMissing || missingIn(valuation.warnings)
						? 'cost-missing'
						: closing.cents === null || parts.change === null
							? 'no-rate'
							: adds
								? null
								: scope === 'asset'
									? 'shared-pool'
									: 'difference';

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
