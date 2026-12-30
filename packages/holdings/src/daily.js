// SPDX-License-Identifier: AGPL-3.0-or-later
// The balance of every account on every day (belege#1208): what the bookings
// give at the end of each day in the books' time zone, the change of the day,
// and the balances a source reported on that day compared with them. One walk
// over the bookings, whatever the number of days. No network, no rates: the
// value in euros is the caller's.
//
// A day before an account's first booking has no balance (null), not zero:
// the account did not exist yet, or its history was not read that far. Which
// of the two, only a proven first appearance tells (`start`: the asset's
// first transaction on the chain, the first entry of an exchange's whole
// ledger, or what a person states): before it the account did not exist;
// from it on, a day without a booking is history the books lack.

import { cutoffAt, localDay } from './cutoff.js';
import { checkBalances } from './balance-check.js';
import { isDecimals, scaleUnits } from './scale.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UNITS = /^-?\d+$/;

/** The longest period one call takes: ten years. */
export const MAX_DAYS = 3660;

/**
 * @typedef {object} DailyBalance
 * @property {string} date YYYY-MM-DD in the books' time zone
 * @property {string | null} units the balance at the end of the day; null before the first booking
 * @property {string} change what moved on the day, net
 * @property {number} count bookings on the day
 * @property {import('./balance-check.js').BalanceCheck[]} checks balances reported for an instant of this day
 */

/**
 * @typedef {object} DailySeries
 * @property {string} account
 * @property {string} asset
 * @property {number | null} decimals of every quantity of the series: the largest among the
 *   account's movements and the one it is listed with
 * @property {string | null} first the day of the first booking; null: none
 * @property {string | null} start the day the account first appeared, where that is established; null: unknown
 * @property {DailyBalance[]} days
 */

/**
 * @typedef {object} ListedAccount an account to list even without a booking
 * @property {string} account
 * @property {string} asset
 * @property {number} [decimals]
 * @property {{ at?: string, day?: string }} [start] its established first appearance: an instant, or a day
 */

/**
 * @typedef {object} DailyBalances
 * @property {string} from
 * @property {string} to
 * @property {string} timeZone
 * @property {string} time
 * @property {string[]} days
 * @property {DailySeries[]} series by account, then asset
 */

/** @param {string} day @param {number} n */
export const addDays = (day, n) =>
	new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * Every day from `from` to `to`, both included.
 *
 * @param {string} from YYYY-MM-DD
 * @param {string} to YYYY-MM-DD
 * @returns {string[]}
 */
export function daysBetween(from, to) {
	if (!DATE.test(String(from)) || !DATE.test(String(to))) throw new Error('bad period');
	if (to < from) throw new Error('the period ends before it starts');
	const out = [];
	for (let d = from; d <= to; d = addDays(d, 1)) {
		out.push(d);
		if (out.length > MAX_DAYS) throw new Error(`more than ${MAX_DAYS} days`);
	}
	return out;
}

/**
 * The first day whose end an instant or a day counts by: a booking at
 * 23:30 UTC on 31 Dec counts on 1 Jan in Berlin. A day-only booking (a bank
 * line) counts on its own day.
 *
 * @param {{ at?: string, day?: string }} m
 * @param {{ timeZone: string, time: string }} o
 * @param {(date: string) => import('./cutoff.js').Cutoff} cutoffOf
 * @returns {string | null}
 */
function firstDay(m, o, cutoffOf) {
	if (typeof m.at === 'string' && m.at.includes('T')) {
		const ms = Date.parse(m.at);
		if (Number.isFinite(ms)) {
			const day = localDay(ms, o.timeZone);
			return ms <= cutoffOf(day).ms ? day : addDays(day, 1);
		}
	}
	const day = String(m.day ?? m.at ?? '').slice(0, 10);
	return DATE.test(day) ? day : null;
}

/**
 * @param {object} p
 * @param {import('./holdings.js').Movement[]} p.movements
 * @param {string} p.from YYYY-MM-DD
 * @param {string} p.to YYYY-MM-DD
 * @param {string} [p.timeZone] IANA name; Europe/Berlin by default
 * @param {string} [p.time] the end of a day; 23:59:59 by default
 * @param {import('./balance-check.js').ReportedBalance[]} [p.balances] to check the days against
 * @param {ListedAccount[]} [p.accounts] accounts to list even without a booking
 * @returns {DailyBalances}
 */
export function dailyBalances({
	movements,
	from,
	to,
	timeZone = 'Europe/Berlin',
	time = '23:59:59',
	balances = [],
	accounts = []
}) {
	const days = daysBetween(from, to);
	/** @type {Map<string, import('./cutoff.js').Cutoff>} */
	const cutoffs = new Map();
	const cutoffOf = (/** @type {string} */ date) => {
		let c = cutoffs.get(date);
		if (!c) {
			c = cutoffAt({ date, time, timeZone });
			cutoffs.set(date, c);
		}
		return c;
	};
	const index = new Map(days.map((d, i) => [d, i]));
	const o = { timeZone, time };

	/** @type {Map<string, { account: string, asset: string, decimals: number | null, first: string | null, start: string | null, opening: bigint, change: bigint[], count: number[], checks: import('./balance-check.js').BalanceCheck[][] }>} */
	const per = new Map();
	const entry = (
		/** @type {string} */ account,
		/** @type {string} */ asset,
		/** @type {number | undefined} */ decimals
	) => {
		const key = `${account}\u0000${asset}`;
		let e = per.get(key);
		if (!e) {
			e = {
				account,
				asset,
				decimals: isDecimals(decimals) ? decimals : null,
				first: null,
				start: null,
				opening: 0n,
				change: days.map(() => 0n),
				count: days.map(() => 0),
				checks: days.map(() => [])
			};
			per.set(key, e);
		} else if (isDecimals(decimals) && (e.decimals === null || decimals > e.decimals))
			e.decimals = decimals;
		return e;
	};
	/** A movement counts when it has a whole number of units and a day. */
	const dayOf = (/** @type {import('./holdings.js').Movement} */ m) =>
		UNITS.test(String(m.units)) ? firstDay(m, o, cutoffOf) : null;

	for (const a of accounts) {
		const e = entry(String(a.account), String(a.asset), a.decimals);
		if (a.start) e.start = firstDay(a.start, o, cutoffOf);
	}

	// The scale of each series first, then the sums on it.
	/** @type {[import('./holdings.js').Movement, string][]} */
	const counted = [];
	for (const m of movements) {
		const day = dayOf(m);
		if (!day) continue;
		counted.push([m, day]);
		entry(String(m.account), String(m.asset), m.decimals);
	}
	for (const [m, day] of counted) {
		const e = entry(String(m.account), String(m.asset), m.decimals);
		if (e.first === null || day < e.first) e.first = day;
		if (day > to) continue;
		const units =
			e.decimals !== null && isDecimals(m.decimals)
				? scaleUnits(m.units, m.decimals, e.decimals)
				: BigInt(m.units);
		if (day < from) {
			e.opening += units;
			continue;
		}
		const i = /** @type {number} */ (index.get(day));
		e.change[i] += units;
		e.count[i]++;
	}

	for (const check of checkBalances({ movements, balances })) {
		const day = firstDay({ at: check.at }, o, cutoffOf);
		const i = day === null ? undefined : index.get(day);
		if (i === undefined) continue;
		const e = entry(check.account, check.asset, undefined);
		e.checks[i].push(check);
	}

	const series = [...per.values()]
		.sort((a, b) =>
			a.account === b.account
				? a.asset < b.asset
					? -1
					: a.asset > b.asset
						? 1
						: 0
				: a.account < b.account
					? -1
					: 1
		)
		.map((e) => {
			let running = e.opening;
			return {
				account: e.account,
				asset: e.asset,
				decimals: e.decimals,
				first: e.first,
				start: e.start,
				days: days.map((date, i) => {
					running += e.change[i];
					const held = e.first !== null && date >= e.first;
					return {
						date,
						units: held ? running.toString() : null,
						change: e.change[i].toString(),
						count: e.count[i],
						checks: e.checks[i]
					};
				})
			};
		});
	return { from, to, timeZone, time, days, series };
}

/**
 * @typedef {object} BalanceOn
 * @property {string} account
 * @property {string} asset
 * @property {number | null} decimals
 * @property {string | null} first
 * @property {string | null} start
 * @property {string} units
 * @property {string} change
 * @property {import('./balance-check.js').BalanceCheck[]} checks
 */

/**
 * @typedef {object} NoBalanceOn
 * @property {string} account
 * @property {string} asset
 * @property {number | null} decimals
 * @property {string | null} first the day of the first booking, after the date; null: none at all
 * @property {string | null} start the day it first appeared, where established
 * @property {NoBalanceReason} reason
 */

/**
 * Why an account has no balance on a day.
 *
 * - `not-yet`: it is established that the account first appeared after the day – nothing is missing
 * - `history-missing`: it had appeared by the day, and the books have no booking that early
 * - `before-first`: the day is before its first booking, and when it first appeared is not known
 * - `no-bookings`: no booking at all, and no known first appearance
 *
 * @typedef {'not-yet' | 'history-missing' | 'before-first' | 'no-bookings'} NoBalanceReason
 */

/**
 * @param {string} date
 * @param {string | null} first the day of the first booking
 * @param {string | null} start the established first appearance
 * @returns {NoBalanceReason}
 */
export function noBalanceReason(date, first, start) {
	if (start !== null) return date < start ? 'not-yet' : 'history-missing';
	return first === null ? 'no-bookings' : 'before-first';
}

/**
 * Every account's balance at the end of one day, and the accounts that have
 * none on it, with the reason.
 *
 * @param {object} p
 * @param {import('./holdings.js').Movement[]} p.movements
 * @param {string} p.date YYYY-MM-DD
 * @param {string} [p.timeZone]
 * @param {string} [p.time]
 * @param {import('./balance-check.js').ReportedBalance[]} [p.balances]
 * @param {ListedAccount[]} [p.accounts]
 * @returns {{ date: string, cutoff: import('./cutoff.js').Cutoff, rows: BalanceOn[], without: NoBalanceOn[] }}
 */
export function balancesOn({
	movements,
	date,
	timeZone = 'Europe/Berlin',
	time = '23:59:59',
	balances = [],
	accounts = []
}) {
	const all = dailyBalances({
		movements,
		from: date,
		to: date,
		timeZone,
		time,
		balances,
		accounts
	});
	/** @type {BalanceOn[]} */
	const rows = [];
	/** @type {NoBalanceOn[]} */
	const without = [];
	for (const s of all.series) {
		const d = s.days[0];
		const base = {
			account: s.account,
			asset: s.asset,
			decimals: s.decimals,
			first: s.first,
			start: s.start
		};
		if (d.units === null) {
			without.push({ ...base, reason: noBalanceReason(date, s.first, s.start) });
		} else rows.push({ ...base, units: d.units, change: d.change, checks: d.checks });
	}
	return { date, cutoff: cutoffAt({ date, time, timeZone }), rows, without };
}
