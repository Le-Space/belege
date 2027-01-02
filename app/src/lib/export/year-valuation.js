// The closing balance of a year's statement valued at the balance-sheet date
// (#1220): for a crypto account, the quantity at the end of the fiscal year ×
// the closing rate = its market value in euros. The closing rate is the
// Bestandsliste's for that date – the same cut-off (time zone, cut-off time
// from the holdings settings), the same rates set by hand, asked the same
// way (holdings/report.js closingRatesAt) – so the two documents always
// agree. Where there is no closing rate (the network paused, no bridge, the
// source has none) the statement says that there is none, in one sentence,
// never a guess – and never the reason, which is the app's to tell the person
// before the file is made (`unvaluedStatements`), not a document's.
//
// Market value only (Nico's decision on #1220): the value to recognise and
// the write-down stay in the Bestandsliste. The lower of cost or market is
// taken per asset across wallets by default, so a figure per account would
// be an invented split; the statement names the list's row of its account
// instead (list.js listPositions, the list's own numbering), and the method
// of the cost the list used. A month's statement gets none.
//
// A bank account in another currency (#1222) gets the same line: its
// balance × the ECB reference rate of the date (§ 256a HGB), its euro book
// value and the exchange difference – the Bestandsliste's figures for its
// row (holdings/foreign.js), so the two agree as well.
//
// The carrying value of the opening and the closing balance and the euro
// reconciliation between them (#1255) come with it: year-carrying.js.

import { cutoffAt } from '@le-space/holdings/cutoff';
import { marketCents } from '@le-space/holdings/value';
import { closingRatesAt } from '../holdings/report.js';
import { listNumber } from '../holdings/list.js';
import { realisedResults, realisedSum } from '../holdings/realised.js';
import { foreignList, isForeignBankAccount } from '../holdings/foreign.js';
import { cryptoRowCount } from '../holdings/report.js';
import { coinsOf } from '../holdings/books.js';
import { withCarryingValues } from './year-carrying.js';

/** @typedef {Record<string, any>} Rec */
/** @typedef {import('@le-space/rates/closing-rate').ClosingRate} ClosingRate */
/** @typedef {import('@le-space/holdings/cutoff').Cutoff} Cutoff */

/**
 * @typedef {object} ClosingValuation
 * @property {Cutoff} cutoff the balance-sheet date as the Bestandsliste takes it
 * @property {string} list the Bestandsliste's number, `BL-2026-12-31`
 * @property {number | null} row the account's row in that list; null when the list has
 *   none for it (no booking leads to a holding)
 * @property {'average' | 'fifo'} method the method of the cost the list uses
 * @property {string} asset
 * @property {string} units the closing balance, smallest units
 * @property {number} decimals
 * @property {ClosingRate | null} rate
 * @property {number | null} cents units × rate; null when not valued
 * @property {string | null} missing why not valued: the rate source's error, `paused`,
 *   `no-bridge`, `not-asked`, `negative`
 * @property {{ bookCents: number, difference: number | null, incomplete: boolean, opening: { units: string, bookCents: number, incomplete: boolean } }} [fx]
 *   a bank account in another currency (#1222): its euro book value, the exchange
 *   difference (cents − book value), and what the bookings gave at the start of the year
 */

/**
 * @typedef {object} ClosingRates
 * @property {Cutoff} cutoff
 * @property {Record<string, ClosingRate | { error: string }>} rates by coin (holdings/coins.js)
 * @property {(account: string, asset: string) => number | null} [position] the list's row
 * @property {'average' | 'fifo'} [method]
 * @property {(account: string) => string | null} [coin] an account's coin; its asset by default
 */

/**
 * Whether a statement is one to value: a year's statement of a crypto account
 * with a closing quantity.
 *
 * @param {import('./statement.js').Statement} statement
 */
const valued = (statement) =>
	statement.period?.kind === 'year' &&
	!isForeignBankAccount(statement.account) &&
	typeof statement.balances?.closing.units === 'string' &&
	Boolean(statement.account.asset) &&
	Number.isInteger(statement.account.decimals);

/**
 * A year's statement of a crypto account, whether or not it knows its balance.
 *
 * @param {import('./statement.js').Statement} statement
 */
const cryptoYear = (statement) =>
	statement.period?.kind === 'year' &&
	Boolean(statement.account.asset) &&
	statement.account.asset !== 'EUR' &&
	Number.isInteger(statement.account.decimals);

/**
 * The coins the statements hold at their end, to be asked for besides those
 * the bookings give (a balance the source reports that no booking explains).
 *
 * @param {import('./statement.js').Statement[]} statements
 * @param {ClosingRates['coin']} [coin]
 * @returns {string[]}
 */
export function closingAssets(statements, coin = () => null) {
	const out = new Set();
	for (const s of statements)
		if (valued(s) && BigInt(/** @type {string} */ (s.balances?.closing.units)) > 0n)
			out.add(coin(String(s.account.id)) ?? String(s.account.asset));
	return [...out];
}

/**
 * Whether a statement is a year's statement of a bank account in another currency (#1222).
 *
 * @param {import('./statement.js').Statement} statement
 */
const foreignYear = (statement) =>
	statement.period?.kind === 'year' && isForeignBankAccount(statement.account);

/**
 * A bank account's valuation in another currency, from its Bestandsliste row.
 *
 * @param {import('../holdings/foreign.js').ForeignList} list
 * @param {import('./statement.js').Statement} statement
 * @param {'average' | 'fifo'} method
 * @returns {ClosingValuation | null}
 */
export function foreignValuation(list, statement, method) {
	const l = list.lines.find((x) => x.accountId === String(statement.account.id));
	if (!l) return null;
	return {
		cutoff: list.cutoff,
		list: listNumber(list.cutoff.date),
		row: l.position,
		method,
		asset: l.currency,
		units: l.units,
		decimals: l.decimals,
		rate: l.rate,
		cents: l.value,
		missing: l.missing,
		fx: {
			bookCents: l.bookCents,
			difference: l.difference,
			incomplete: l.incomplete,
			opening: l.before
		}
	};
}

/**
 * One statement's valuation, or null for a statement that gets none.
 *
 * @param {import('./statement.js').Statement} statement
 * @param {ClosingRates} closing
 * @returns {ClosingValuation | null}
 */
export function closingValuation(
	statement,
	{ cutoff, rates, position, method = 'average', coin = () => null }
) {
	if (!valued(statement)) return null;
	const asset = String(statement.account.asset);
	const decimals = Number(statement.account.decimals);
	const units = /** @type {string} */ (statement.balances?.closing.units);
	const row = position ? position(String(statement.account.id), asset) : null;
	const base = { cutoff, list: listNumber(cutoff.date), row, method, asset, units, decimals };
	const r = rates[coin(String(statement.account.id)) ?? asset];
	const none = (/** @type {string} */ missing) => ({ ...base, rate: null, cents: null, missing });
	// Nothing held: worth nothing, whatever the rate.
	if (BigInt(units) === 0n)
		return { ...base, rate: r && !('error' in r) ? r : null, cents: 0, missing: null };
	if (!r) return none('not-asked');
	if ('error' in r) return none(String(r.error || 'not-asked'));
	if (BigInt(units) < 0n) return { ...base, rate: r, cents: null, missing: 'negative' };
	return { ...base, rate: r, cents: marketCents(BigInt(units), decimals, r.rate), missing: null };
}

/**
 * @typedef {object} RealisedOfYear the realised results of the year's disposals on one account (#1224)
 * @property {'average' | 'fifo'} method
 * @property {number} gains cents
 * @property {number} losses cents, negative
 * @property {number} sum cents
 * @property {number} proceeds the euro value of the disposals whose result is known, cents
 * @property {number} cost what they had cost, cents: proceeds − cost = sum
 * @property {number} count disposals
 * @property {number} unknown of them, those whose result is not known
 */

/**
 * The year's statements of crypto accounts with the realised results of the
 * year's disposals (#1224), by the books' cost method, as the export books
 * them: one source for both. Other statements are returned as they are.
 *
 * @param {import('./statement.js').Statement[]} statements
 * @param {object} p
 * @param {{ transactions: Rec[], accounts: Rec[], classifications: Record<string, any> }} p.books
 * @param {Pick<import('../holdings/settings.js').HoldingsSettings, 'method' | 'scope'> & { timeZone?: string }} p.settings
 * @returns {import('./statement.js').Statement[]}
 */
export function withRealisedResults(statements, { books, settings }) {
	if (!statements.some(cryptoYear)) return statements;
	const results = realisedResults(books, {
		method: settings.method,
		scope: settings.scope,
		timeZone: settings.timeZone
	});
	return statements.map((s) => {
		if (!cryptoYear(s)) return s;
		const sum = realisedSum(results, {
			from: s.period.from,
			to: s.period.to,
			accountId: String(s.account.id)
		});
		return { ...s, realised: { method: settings.method, ...sum } };
	});
}

/**
 * The year's statements with their closing balances valued: asks the closing
 * rates once for every crypto asset among them, as the Bestandsliste does.
 * The year's realised results come with them (withRealisedResults). A
 * failed ask leaves each one "nicht bewertet" with the reason. Statements
 * without a crypto closing balance are returned as they are, and nothing is
 * asked when there is none.
 *
 * @param {import('./statement.js').Statement[]} statements
 * @param {object} p
 * @param {{ transactions: Rec[], accounts: Rec[], classifications: Record<string, any> }} p.books
 * @param {import('../holdings/settings.js').HoldingsSettings} p.settings
 * @param {import('../holdings/report.js').FetchRates} p.fetchRates
 * @returns {Promise<import('./statement.js').Statement[]>}
 */
export async function withClosingValuations(statements, { books, settings, fetchRates: ask }) {
	const fetchRates = onceEach(ask);
	statements = withRealisedResults(statements, { books, settings });
	const valued = await cryptoValuations(statements, { books, settings, fetchRates });
	const withCrypto = await withCarryingValues(valued, { books, settings, fetchRates });
	const fx = statements.find(foreignYear);
	if (!fx) return withCrypto;
	const date = fx.period.to;
	const list = await foreignList({
		books,
		settings,
		date,
		fetchRates,
		offset: cryptoRowCount({ books, settings, date })
	});
	return withCrypto.map((s) => {
		const v = foreignYear(s) ? foreignValuation(list, s, settings.method) : null;
		return v ? { ...s, closingValuation: v } : s;
	});
}

/**
 * A way of asking that asks each asset's rate at each cut-off once: the
 * closing date's rates are needed for the valuation line and again for the
 * carrying values, and an answer – also a failed one – stands for both.
 *
 * @param {import('../holdings/report.js').FetchRates} fetchRates
 * @returns {import('../holdings/report.js').FetchRates}
 */
function onceEach(fetchRates) {
	/** @type {Map<string, ClosingRate | { error: string }>} */
	const known = new Map();
	return async (assets, cutoff, manual) => {
		const key = (/** @type {string} */ a) => `${cutoff.instant} ${a}`;
		const open = assets.filter((a) => !known.has(key(a)));
		if (open.length) {
			const answer = await fetchRates(open, cutoff, manual);
			for (const a of open) if (answer[a]) known.set(key(a), answer[a]);
		}
		/** @type {Record<string, ClosingRate | { error: string }>} */
		const out = {};
		for (const a of assets) {
			const r = known.get(key(a));
			if (r) out[a] = r;
		}
		return out;
	};
}

/**
 * @param {import('./statement.js').Statement[]} statements
 * @param {Parameters<typeof withClosingValuations>[1]} p
 * @returns {Promise<import('./statement.js').Statement[]>}
 */
async function cryptoValuations(statements, { books, settings, fetchRates }) {
	const first = statements.find(valued);
	if (!first) return statements;
	const date = first.period.to;
	const { of: coin } = coinsOf(books);
	const also = closingAssets(statements, coin);
	/** @type {ClosingRates} */
	let closing;
	try {
		closing = {
			...(await closingRatesAt({ books, settings, date, fetchRates, also })),
			coin
		};
	} catch (error) {
		const why = error instanceof Error ? error.message : String(error);
		const cutoff = cutoffAt({ date, time: settings.cutoffTime, timeZone: settings.timeZone });
		closing = {
			cutoff,
			method: settings.method,
			coin,
			rates: Object.fromEntries(also.map((a) => [a, { error: why }]))
		};
	}
	return statements.map((s) => {
		const v = closingValuation(s, closing);
		return v ? { ...s, closingValuation: v } : s;
	});
}

/**
 * @typedef {object} Unvalued a statement whose closing balance has no value for want of a rate
 * @property {string} accountId
 * @property {string} label
 * @property {string} asset
 * @property {string} why the source's error, or `paused`, `no-bridge`, `not-asked`
 */

/**
 * The statements that would be made without a value at the balance-sheet date
 * because no closing rate was found, for the person to decide before the
 * files are made. A closing balance of 0 needs no rate and is not among them,
 * nor is one no rate would help (`negative`).
 *
 * @param {import('./statement.js').Statement[]} statements
 * @returns {Unvalued[]}
 */
export const unvaluedStatements = (statements) =>
	statements.flatMap((s) => {
		const v = s.closingValuation;
		return v && v.cents === null && !v.rate
			? [
					{
						accountId: String(s.account.id),
						label: s.label,
						asset: v.asset,
						why: v.missing ?? 'not-asked'
					}
				]
			: [];
	});
