// SPDX-License-Identifier: AGPL-3.0-or-later
// The value to recognise at the balance-sheet date: the lower of cost and
// market (strict, as for current assets – § 253 Abs. 4 HGB), and what that
// means against the earlier date: a further write-down, or a write-up when
// the rate rose again, at most back to cost (§ 253 Abs. 5 HGB).
//
// Each pool (holdings.js: the asset, or one account's asset) is compared as
// one item, by both methods. What counts is the method the books' setting
// names; the other is computed beside it, so the tax adviser sees both.
//
// The write-down already made at the earlier date is carried to what is
// still held from then; what was bought since comes in at cost. So the value
// is always min(cost, market), and the change against the earlier book value
// is either a write-down or a write-up.
//
// What went out since the earlier date took its part of that write-down with
// it (holdings.js `released`, when holdingsAt was given the earlier `carry`):
// `released` lists it per disposal. The ledger account has to get it back at
// this date, or it would stay below the value by it – the disposal's result
// is booked against cost. With it: earlier value + what came in at cost − cost
// of what went out + released + change = value.
//
// An own transfer moves the units at cost, and the write-down made on them
// with them (holdings.js `transfers`): `moved` lists what crossed from one
// account to another since the earlier date. Where the two accounts have
// different ledger accounts, the books move it there too at this date – the
// transfer itself is booked at cost, so the sender's ledger account would stay
// below nothing by the write-down and the receiver's above its value.
//
// This prepares the figures from the books. It is not tax advice.

import { coinOf, sameCoin } from './coin.js';
import { allocate } from './holdings.js';
import { scaleUnits } from './scale.js';

/** The two methods, in the order they are shown. */
export const METHODS = Object.freeze(/** @type {const} */ (['fifo', 'average']));

/**
 * @typedef {object} ClosingRate
 * @property {string} rate EUR per whole unit, a decimal string
 * @property {string} source where it is from: `kraken`, `ecb`, `manual`, …
 * @property {string} at the moment it is for, ISO 8601
 * @property {string} [ref] what exactly (a pair, a candle)
 * @property {string} [reason] a rate set by hand says why
 * @property {Record<string, any>} [via] a USD price turned into euros
 */

/**
 * @typedef {object} Figures one method's figures, in cents
 * @property {number} cost
 * @property {number | null} market null without a rate
 * @property {number | null} value the lower of cost and market; null without a rate
 * @property {number | null} writeDown cost − value: everything written down at this date
 * @property {number} carried the write-down of the earlier date still on what is held from it
 * @property {number | null} change value − (cost − carried): < 0 a write-down now, > 0 a write-up
 */

/**
 * @typedef {object} ValuedPool
 * @property {string} key
 * @property {string} asset
 * @property {string} [coin] the holdings', where it is not the asset (coin.js)
 * @property {number} decimals
 * @property {string} units
 * @property {ClosingRate | null} rate
 * @property {Figures} fifo
 * @property {Figures} average
 */

/**
 * @typedef {object} ValuedRow
 * @property {string} account
 * @property {string} asset
 * @property {string} [coin] the holdings', where it is not the asset (coin.js)
 * @property {number} decimals
 * @property {string} units
 * @property {string} pool
 * @property {ClosingRate | null} rate
 * @property {Figures} fifo
 * @property {Figures} average
 */

/**
 * @typedef {object} Totals sums in cents of the method that counts
 * @property {number} cost
 * @property {number} market
 * @property {number} value
 * @property {number} writeDown
 * @property {number} writeDownNow the write-downs to book at this date
 * @property {number} writeUp the write-ups to book at this date
 * @property {boolean} complete every pool has a rate
 * @property {number} released the earlier date's write-down on what went out since
 */

/**
 * @typedef {object} Released a disposal since the earlier date that took a write-down with it
 * @property {string} id the movement's
 * @property {string} account
 * @property {string} asset
 * @property {string} [coin] the holdings', where it is not the asset (coin.js)
 * @property {number} decimals
 * @property {string} units
 * @property {string} [at]
 * @property {string} [day]
 * @property {{ fifo: number, average: number }} released cents, by method
 */

/**
 * @typedef {object} Moved a write-down of the earlier date that an own transfer took from one
 *   account to another
 * @property {string} id the receiving movement's
 * @property {string} from the account it left
 * @property {string} to the account it arrived on
 * @property {string} asset
 * @property {string} [coin] the holdings', where it is not the asset (coin.js)
 * @property {number} decimals
 * @property {string} [at]
 * @property {string} [day]
 * @property {{ fifo: number, average: number }} writeDown cents, by method
 */

/**
 * @typedef {object} Carry what the next balance-sheet date needs from this one
 * @property {string} date
 * @property {'asset' | 'wallet'} scope
 * @property {Record<string, { units: string, decimals?: number, writeDown: { fifo: number, average: number } }>} pools
 */

/**
 * @typedef {object} Valuation
 * @property {'fifo' | 'average'} method
 * @property {'asset' | 'wallet'} scope
 * @property {import('./cutoff.js').Cutoff} cutoff
 * @property {ValuedRow[]} rows
 * @property {ValuedPool[]} pools
 * @property {Record<string, Totals & { units: string, decimals: number, asset: string }>} assets totals per coin: by its key, the
 *   asset where the movements name no other
 * @property {Totals} total
 * @property {{ fifo: Totals, average: Totals }} byMethod the totals of both methods
 * @property {Released[]} released the disposals since the earlier date whose units were
 *   written down then, in time order; empty unless holdingsAt was given the earlier `carry`
 * @property {Moved[]} moved the write-downs of the earlier date that own transfers took to
 *   another account since, in time order; empty unless holdingsAt was given the earlier `carry`
 * @property {Array<import('./holdings.js').Warning | { code: 'no-rate' | 'bad-rate' | 'carry-mismatch', asset?: string, coin?: string, pool?: string }>} warnings
 * @property {Carry} carry
 */

const RATE = /^\d+(\.\d+)?$/;

/**
 * units × rate as cents, rounded half away from zero.
 *
 * @param {bigint} units the smallest unit
 * @param {number} decimals
 * @param {string} rate EUR per whole unit
 */
export function marketCents(units, decimals, rate) {
	const [int, frac = ''] = rate.split('.');
	const r = BigInt(int + frac);
	const scale = 10n ** BigInt(decimals + frac.length);
	const neg = units < 0n;
	const p = (neg ? -units : units) * r * 100n;
	let q = p / scale;
	if ((p % scale) * 2n >= scale) q += 1n;
	return Number(neg ? -q : q);
}

/** round(a × b / c) for b ≤ c, all ≥ 0, c > 0 */
function share(/** @type {number} */ a, /** @type {bigint} */ b, /** @type {bigint} */ c) {
	if (c <= 0n || b <= 0n) return 0;
	const p = BigInt(a) * (b > c ? c : b);
	let q = p / c;
	if ((p % c) * 2n >= c) q += 1n;
	return Number(q);
}

/**
 * @param {number} cost
 * @param {number | null} market
 * @param {number} carried
 * @returns {Figures}
 */
function figures(cost, market, carried) {
	if (market === null) return { cost, market, value: null, writeDown: null, carried, change: null };
	const value = Math.max(0, Math.min(cost, market));
	return {
		cost,
		market,
		value,
		writeDown: cost - value,
		carried,
		change: value - (cost - carried)
	};
}

/** @returns {Totals} */
const zero = () => ({
	cost: 0,
	market: 0,
	value: 0,
	writeDown: 0,
	writeDownNow: 0,
	writeUp: 0,
	complete: true,
	released: 0
});

/** @param {Totals} t @param {Figures} f */
function add(t, f) {
	t.cost += f.cost;
	if (f.value === null || f.market === null || f.writeDown === null || f.change === null) {
		t.complete = false;
		return;
	}
	t.market += f.market;
	t.value += f.value;
	t.writeDown += f.writeDown;
	if (f.change < 0) t.writeDownNow -= f.change;
	else t.writeUp += f.change;
}

/**
 * The holdings valued at the closing rates.
 *
 * @param {object} p
 * @param {import('./holdings.js').Holdings} p.holdings
 * @param {Record<string, ClosingRate | null | undefined>} p.rates by coin
 * @param {'fifo' | 'average'} [p.method] the method that counts; `average` by default
 * @param {Carry} [p.previous] the earlier date's `carry`, computed with the same scope
 *   (holdingsAt's `since` must be that date, and it should have been given this `carry`
 *   as its `previous` too: then the write-down follows the units exactly)
 * @returns {Valuation}
 */
export function valueHoldings({ holdings, rates, method = 'average', previous }) {
	if (!METHODS.includes(method)) throw new Error(`unknown method ${method}`);
	/** @type {Valuation['warnings']} */
	const warnings = [...holdings.warnings];
	if (previous && previous.scope !== holdings.scope) {
		warnings.push({ code: 'carry-mismatch' });
		previous = undefined;
	}
	/** @type {Map<string, ClosingRate | null>} */
	const rateOf = new Map();
	for (const p of holdings.pools) {
		const coin = coinOf(p);
		if (rateOf.has(coin)) continue;
		const r = Object.hasOwn(rates, coin) ? rates[coin] : null;
		if (!r) {
			warnings.push({ code: 'no-rate', asset: p.asset, ...sameCoin(p) });
			rateOf.set(coin, null);
		} else if (typeof r.rate !== 'string' || !RATE.test(r.rate)) {
			warnings.push({ code: 'bad-rate', asset: p.asset, ...sameCoin(p) });
			rateOf.set(coin, null);
		} else rateOf.set(coin, r);
	}

	/** @type {ValuedPool[]} */
	const pools = [];
	/** @type {ValuedRow[]} */
	const rows = [];
	/** @type {Carry['pools']} */
	const carry = {};
	for (const p of holdings.pools) {
		const rate = rateOf.get(coinOf(p)) ?? null;
		const units = BigInt(p.units);
		const market = rate && units >= 0n ? marketCents(units, p.decimals, rate.rate) : null;
		const before = previous?.pools[p.key];
		// The earlier date's units may have been on another scale (movements read since).
		const scaleBefore = before?.decimals ?? p.decimals;
		const carriedOf = (/** @type {'fifo' | 'average'} */ m) =>
			previous && p.carried
				? p.carried[m]
				: before && /^\d+$/.test(before.units)
					? Math.min(
							p.cost[m],
							share(
								before.writeDown[m],
								BigInt(p.fromPrevious[m]) * 10n ** BigInt(Math.max(scaleBefore - p.decimals, 0)),
								scaleUnits(before.units, scaleBefore, Math.max(scaleBefore, p.decimals))
							)
						)
					: 0;
		const fifo = figures(p.cost.fifo, market, carriedOf('fifo'));
		const average = figures(p.cost.average, market, carriedOf('average'));
		pools.push({
			key: p.key,
			asset: p.asset,
			...sameCoin(p),
			decimals: p.decimals,
			units: p.units,
			rate,
			fifo,
			average
		});
		carry[p.key] = {
			units: units > 0n ? p.units : '0',
			decimals: p.decimals,
			writeDown: { fifo: fifo.writeDown ?? 0, average: average.writeDown ?? 0 }
		};

		const members = holdings.rows.filter((r) => r.pool === p.key);
		// Rows are in their accounts' own decimals: weighed on the pool's.
		const weights = members.map((r) => {
			const u = scaleUnits(r.units, r.decimals, p.decimals);
			return u > 0n ? u : 0n;
		});
		/** @param {Figures} f @param {'fifo' | 'average'} m */
		const split = (f, m) => {
			const part = (/** @type {number | null} */ n) =>
				n === null ? members.map(() => null) : allocate(BigInt(n), weights).map(Number);
			const market = part(f.market);
			const value = part(f.value);
			const carried = part(f.carried);
			return members.map((r, i) => {
				const cost = r.cost[m];
				const v = value[i];
				return {
					cost,
					market: market[i],
					value: v,
					writeDown: v === null ? null : cost - v,
					carried: /** @type {number} */ (carried[i]),
					change: v === null ? null : v - (cost - /** @type {number} */ (carried[i]))
				};
			});
		};
		const rf = split(fifo, 'fifo');
		const ra = split(average, 'average');
		members.forEach((r, i) =>
			rows.push({
				account: r.account,
				asset: r.asset,
				...sameCoin(r),
				decimals: r.decimals,
				units: r.units,
				pool: r.pool,
				rate,
				fifo: rf[i],
				average: ra[i]
			})
		);
	}

	/** @type {Record<string, Totals & { units: string, decimals: number, asset: string }>} */
	const assets = {};
	const byMethod = { fifo: zero(), average: zero() };
	for (const p of pools) {
		const a = (assets[coinOf(p)] ??= {
			...zero(),
			asset: p.asset,
			units: '0',
			decimals: p.decimals
		});
		a.units = (BigInt(a.units) + BigInt(p.units)).toString();
		add(a, p[method]);
		add(byMethod.fifo, p.fifo);
		add(byMethod.average, p.average);
	}
	/** @type {Released[]} */
	const released = [];
	if (previous) {
		for (const d of holdings.disposals) {
			if (!d.released || (d.released.fifo === 0 && d.released.average === 0)) continue;
			released.push({
				id: d.id,
				account: d.account,
				asset: d.asset,
				...sameCoin(d),
				decimals: d.decimals,
				units: d.units,
				...(d.at !== undefined ? { at: d.at } : {}),
				...(d.day !== undefined ? { day: d.day } : {}),
				released: { ...d.released }
			});
			// An asset sold altogether has no pool left, but its release still counts.
			const a = (assets[coinOf(d)] ??= {
				...zero(),
				asset: d.asset,
				units: '0',
				decimals: d.decimals
			});
			a.released += d.released[method];
			byMethod.fifo.released += d.released.fifo;
			byMethod.average.released += d.released.average;
		}
	}
	/** @type {Moved[]} */
	const moved = [];
	if (previous) {
		for (const t of holdings.transfers ?? []) {
			for (const f of t.from ?? []) {
				moved.push({
					id: t.id,
					from: f.account,
					to: t.account,
					asset: t.asset,
					...sameCoin(t),
					decimals: t.decimals,
					...(t.at !== undefined ? { at: t.at } : {}),
					...(t.day !== undefined ? { day: t.day } : {}),
					writeDown: { ...f.writeDown }
				});
			}
		}
	}
	return {
		method,
		scope: holdings.scope,
		cutoff: holdings.cutoff,
		rows,
		pools,
		assets,
		total: byMethod[method],
		byMethod,
		released,
		moved,
		warnings,
		carry: { date: holdings.cutoff.date, scope: holdings.scope, pools: carry }
	};
}
