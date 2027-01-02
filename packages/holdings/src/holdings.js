// SPDX-License-Identifier: AGPL-3.0-or-later
// What is held at the balance-sheet date, and what it cost: from the
// movements as the books record them, never from a chain or an exchange.
//
// Each movement is one booking on one account in one asset: a signed
// quantity in the asset's smallest unit and, on what comes in, its euro
// value on its day – the acquisition cost as the books have it (a purchase,
// the incoming side of a swap valued by the outgoing one, a reward at its
// market value). What goes out (a payment, a swap's outgoing side, a network
// fee) is a disposal and takes cost away by the method.
//
// An own transfer moves cost, it does not create it: what one account sends
// to another is taken off the sender's lots and put on the receiver's, at the
// cost it had. Its two sides are paired by asset, in time order; a side
// without its counterpart is reported. Every side of a transfer is listed
// with the cost that moved (`transfers`): the books book a transfer at that
// cost, not at the day's value, so it realises nothing and both sides carry
// the same amount.
//
// Both methods are computed side by side, which one counts is the tax
// adviser's choice (value.js takes it):
//
// - `fifo`: first in, first out – lots in the order they were acquired;
// - `average`: the moving weighted average – each disposal at the pool's
//   cost per unit at that moment.
//
// The pool a method runs in is the asset across all accounts (`scope:
// 'asset'`, one item of the balance sheet; an account's share of the cost is
// in proportion to its quantity) or each account on its own (`scope:
// 'wallet'`).
//
// A write-down made at the earlier balance-sheet date (`previous`, value.js
// `carry`) stays with the units it was made on: it is put on the lots held
// then, moves with them through an own transfer, and is released when they go
// out (`released` on the disposal) – otherwise the loss would be counted
// twice, once as the write-down and once in the disposal's result against
// cost. What is still on the lots at the cut-off is `carried`.
//
// What is one asset is the movement's `coin`, its `asset` (the symbol) where
// it names none: two tokens of one symbol are two (coin.js).
//
// Integers only: quantities as BigInt of the smallest unit, cost in cents.
//
// An exchange and a wallet keep the same asset with different numbers of
// decimals. Everything is computed on one scale per asset, the largest number
// of decimals among all its movements (scale.js): exact, and no movement is
// left out for its decimals. What belongs to one account – a row, a disposal
// – is given in that account's own decimals, what spans accounts – a pool, a
// transfer – in the asset's; each says which in `decimals`.

import { coinOf, sameCoin } from './coin.js';
import { countsBy } from './cutoff.js';
import { isDecimals, scaleUnits } from './scale.js';

/**
 * @typedef {object} Movement
 * @property {string} id
 * @property {string} account
 * @property {string} asset
 * @property {string} [coin] what the asset is, where its symbol does not say it: movements share a
 *   pool, a rate and a write-down only when they are of one coin. The `asset` by default
 * @property {number} decimals
 * @property {string} units signed integer of the smallest unit of `decimals`; two accounts may
 *   keep one asset with different decimals
 * @property {number} [costCents] on what comes in: its euro value, in cents (the sign is ignored)
 * @property {string} [at] ISO 8601 with time, where the booking has one
 * @property {string} [day] YYYY-MM-DD, the booking's day, where it has no time
 * @property {boolean} [transfer] an own transfer between two accounts of the books
 * @property {boolean} [costMissing] the booking has no euro value in the books (a rate not found):
 *   what came in comes in at nothing, and is reported; what went out has no known proceeds
 */

/**
 * @typedef {object} Warning
 * @property {'invalid' | 'negative' | 'unpaired-out' | 'unpaired-in' | 'cost-missing'} code
 *   `invalid`: a movement that cannot be counted (no whole number of units, no date, no value):
 *   the only one that is left out, named by its `id`;
 *   `negative`: more went out than came in (a booking missing or wrong);
 *   `unpaired-out`: an own transfer sent but not received by the date;
 *   `unpaired-in`: received without a send, booked as an acquisition at its value;
 *   `cost-missing`: an acquisition without a euro value, at nothing
 * @property {string} [asset]
 * @property {string} [coin] the movement's, where it is not the asset (coin.js)
 * @property {string} [account]
 * @property {string} [id]
 * @property {string} [units]
 * @property {number} [decimals] of `units`
 */

/**
 * @typedef {object} Costs
 * @property {number} fifo cents
 * @property {number} average cents
 */

/**
 * @typedef {object} Row one account and asset
 * @property {string} account
 * @property {string} asset
 * @property {string} [coin] the movements', where it is not the asset (coin.js)
 * @property {number} decimals the account's own: the largest among its movements of the asset
 * @property {string} units the quantity the bookings give at the date
 * @property {Costs} cost of that quantity
 * @property {string} pool the pool's key: the coin, or `<account>|<coin>`
 */

/**
 * @typedef {object} Pool
 * @property {string} key
 * @property {string} asset
 * @property {string} [coin] the movements', where it is not the asset (coin.js)
 * @property {number} decimals the largest among all movements of the asset
 * @property {string} units
 * @property {Costs} cost
 * @property {{ fifo: string, average: string }} fromPrevious units still held from the
 *   earlier balance-sheet date (`since`), by method; '0' without one
 * @property {Costs} [carried] with `previous`: the earlier date's write-down still on the
 *   units held, by method
 */

/**
 * @typedef {object} PreviousWriteDowns the earlier date's write-downs (value.js `carry`)
 * @property {'asset' | 'wallet'} scope
 * @property {Record<string, { units: string, decimals?: number, writeDown: Costs }>} pools
 */

/**
 * @typedef {'cost-missing' | 'negative' | 'value-missing'} Unknown why a disposal's result
 *   is not known: `cost-missing` some of the units taken came in without a euro value;
 *   `negative` more went out than was held (a booking missing or wrong); `value-missing`
 *   the disposal itself has no euro value
 */

/**
 * @typedef {object} Disposal what went out other than by an own transfer: a sale, a swap's
 *   outgoing side, a payment in crypto, a network fee
 * @property {string} id the movement's
 * @property {string} account
 * @property {string} asset
 * @property {string} [coin] the movements', where it is not the asset (coin.js)
 * @property {number} decimals
 * @property {string} units what went out, positive
 * @property {string} [at]
 * @property {string} [day]
 * @property {number} proceeds its euro value as booked, in cents
 * @property {Costs} cost the acquisition cost of the units, by method
 * @property {{ fifo: number | null, average: number | null }} result proceeds − cost: above
 *   zero a realised gain, below a loss; null when not known (never guessed)
 * @property {{ fifo: Unknown | null, average: Unknown | null }} unknown why not
 * @property {Costs} released the earlier date's write-down on the units that went out
 *   (`previous`), by method: the book value was that much below cost, so the result in the
 *   books is `result + released`; 0 without one
 */

/**
 * @typedef {object} Transfer one side of an own transfer: what it moved, at cost
 * @property {string} id the movement's
 * @property {string} account
 * @property {string} asset
 * @property {string} [coin] the movements', where it is not the asset (coin.js)
 * @property {number} decimals of `units` and `paired`: the largest among all movements of the
 *   asset, so the two sides compare
 * @property {'out' | 'in'} side sent or received
 * @property {string} units what moved, positive
 * @property {string} [at]
 * @property {string} [day]
 * @property {string} paired of the units, those whose other side is in the movements by the
 *   cut-off: sent and received since, or received from a send. The rest of a send is still on
 *   its way (`unpaired-out`); the rest of a receipt came in as an acquisition at its value
 *   (`unpaired-in`), which is then its cost here
 * @property {Costs} cost the acquisition cost of the units, by method: off the sender's lots,
 *   onto the receiver's. Two sides of the same quantity carry the same cost
 * @property {{ fifo: Unknown | null, average: Unknown | null }} unknown why that cost is not
 *   known (never guessed): `negative` more was sent than was held, `cost-missing` some of the
 *   units came in without a euro value
 * @property {Costs} writeDown the earlier date's write-down that moved with the units
 *   (`previous`), by method; 0 without one
 * @property {{ account: string, writeDown: Costs }[]} [from] on a receipt whose units carried
 *   a write-down: the accounts they were sent from, each with its part
 */

/**
 * @typedef {object} Holdings
 * @property {import('./cutoff.js').Cutoff} cutoff
 * @property {'asset' | 'wallet'} scope
 * @property {Row[]} rows by asset, then account
 * @property {Pool[]} pools
 * @property {Disposal[]} disposals up to the cut-off, in time order
 * @property {Transfer[]} transfers every side of an own transfer up to the cut-off, in time order
 * @property {Warning[]} warnings
 */

const INT = /^-?\d+$/;

/** round(a × b / c), half away from zero, for a, b ≥ 0 and c > 0. */
function mulDiv(/** @type {bigint} */ a, /** @type {bigint} */ b, /** @type {bigint} */ c) {
	const p = a * b;
	let q = p / c;
	if ((p % c) * 2n >= c) q += 1n;
	return q;
}

/**
 * Split a whole into parts in proportion to weights, so the parts add up to
 * the whole exactly (largest remainder; ties to the earlier).
 *
 * @param {bigint} whole
 * @param {bigint[]} weights ≥ 0
 * @returns {bigint[]}
 */
export function allocate(whole, weights) {
	const total = weights.reduce((s, w) => s + w, 0n);
	if (total === 0n) return weights.map(() => 0n);
	const neg = whole < 0n;
	const abs = neg ? -whole : whole;
	const parts = weights.map((w) => (abs * w) / total);
	let rest = abs - parts.reduce((s, p) => s + p, 0n);
	const order = weights
		.map((w, i) => ({ i, r: (abs * w) % total }))
		.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
	for (const { i } of order) {
		if (rest === 0n) break;
		parts[i] += 1n;
		rest -= 1n;
	}
	return neg ? parts.map((p) => -p) : parts;
}

/**
 * @typedef {object} Lot
 * @property {bigint} units
 * @property {bigint} cost cents
 * @property {number} seq the order of acquisition
 * @property {boolean} prev held at the earlier date
 * @property {boolean} [missing] came in without a euro value
 * @property {bigint} [wd] the earlier date's write-down on it, cents
 * @property {string} [from] on its way: the account that sent it
 */

/** A part of a lot: the lot's cost and write-down in proportion, the whole rest when it is all. */
function splitLot(/** @type {Lot} */ lot, /** @type {bigint} */ units) {
	if (units >= lot.units) return { taken: { ...lot }, left: null };
	const cost = mulDiv(lot.cost, units, lot.units);
	const wd = mulDiv(lot.wd ?? 0n, units, lot.units);
	return {
		taken: { ...lot, units, cost, wd },
		left: { ...lot, units: lot.units - units, cost: lot.cost - cost, wd: (lot.wd ?? 0n) - wd }
	};
}

/**
 * A pool's write-down put on its lots: on those that cost more than the value
 * the pool was written down to, in proportion to what they cost above it (a
 * lot below it has nothing to write down); by quantity when none does.
 *
 * @param {Lot[]} lots @param {bigint} writeDown
 */
function spread(lots, writeDown) {
	for (const l of lots) l.wd = 0n;
	const units = lots.reduce((s, l) => s + l.units, 0n);
	const cost = lots.reduce((s, l) => s + l.cost, 0n);
	if (writeDown <= 0n || units <= 0n) return;
	const value = cost > writeDown ? cost - writeDown : 0n;
	let weights = lots.map((l) => {
		const above = l.cost - mulDiv(value, l.units, units);
		return above > 0n ? above : 0n;
	});
	if (weights.every((w) => w === 0n)) weights = lots.map((l) => l.units);
	const parts = allocate(writeDown > cost ? cost : writeDown, weights);
	lots.forEach((l, i) => (l.wd = parts[i]));
}

/** First in, first out: each pool a list of lots by acquisition. */
class Fifo {
	constructor() {
		/** @type {Map<string, Lot[]>} */
		this.pools = new Map();
	}
	/** @param {string} key */
	lots(key) {
		let l = this.pools.get(key);
		if (!l) this.pools.set(key, (l = []));
		return l;
	}
	/** @param {string} key @param {Lot} lot */
	put(key, lot) {
		const lots = this.lots(key);
		let i = lots.length;
		while (i > 0 && lots[i - 1].seq > lot.seq) i--;
		lots.splice(i, 0, lot);
	}
	/**
	 * @param {string} key @param {bigint} units
	 * @returns {{ parts: Lot[], short: bigint }}
	 */
	take(key, units) {
		const lots = this.lots(key);
		/** @type {Lot[]} */
		const parts = [];
		let need = units;
		while (need > 0n && lots.length) {
			const { taken, left } = splitLot(lots[0], need);
			parts.push(taken);
			need -= taken.units;
			if (left) lots[0] = left;
			else lots.shift();
		}
		return { parts, short: need };
	}
	/** @param {(key: string) => bigint} [writeDownOf] the earlier date's write-down of a pool */
	markPrevious(writeDownOf) {
		for (const [key, lots] of this.pools) {
			for (const l of lots) l.prev = true;
			if (writeDownOf) spread(lots, writeDownOf(key));
		}
	}
	/** @param {string} key */
	state(key) {
		const lots = this.pools.get(key) ?? [];
		return {
			units: lots.reduce((s, l) => s + l.units, 0n),
			cost: lots.reduce((s, l) => s + l.cost, 0n),
			prev: lots.filter((l) => l.prev).reduce((s, l) => s + l.units, 0n),
			wd: lots.reduce((s, l) => s + (l.wd ?? 0n), 0n)
		};
	}
}

/**
 * @typedef {object} Share what moves out of an average pool
 * @property {bigint} units
 * @property {bigint} cost
 * @property {bigint} prev
 * @property {bigint} [missing] of the units, those that came in without a euro value
 * @property {bigint} [wd] the earlier date's write-down on them, cents
 * @property {string} [from] on its way: the account that sent them
 */

/** The moving weighted average: each pool its quantity and its cost. */
class Average {
	constructor() {
		/** @type {Map<string, Share>} */
		this.pools = new Map();
	}
	/** @param {string} key */
	pool(key) {
		let p = this.pools.get(key);
		if (!p) this.pools.set(key, (p = { units: 0n, cost: 0n, prev: 0n, missing: 0n, wd: 0n }));
		return p;
	}
	/** @param {string} key @param {Share} s */
	put(key, s) {
		const p = this.pool(key);
		p.units += s.units;
		p.cost += s.cost;
		p.prev += s.prev;
		p.missing = (p.missing ?? 0n) + (s.missing ?? 0n);
		p.wd = (p.wd ?? 0n) + (s.wd ?? 0n);
	}
	/**
	 * @param {string} key @param {bigint} units
	 * @returns {{ part: Share, short: bigint }}
	 */
	take(key, units) {
		const p = this.pool(key);
		if (p.units <= 0n)
			return { part: { units: 0n, cost: 0n, prev: 0n, missing: 0n, wd: 0n }, short: units };
		if (units >= p.units) {
			const part = { ...p };
			p.units = p.cost = p.prev = p.missing = p.wd = 0n;
			return { part, short: units - part.units };
		}
		// Units without a euro value leave in proportion, rounded up: what is
		// unknown is not made smaller than it is.
		const missing = p.missing ?? 0n;
		const part = {
			units,
			cost: mulDiv(p.cost, units, p.units),
			prev: (p.prev * units) / p.units,
			missing: missing === 0n ? 0n : (missing * units + p.units - 1n) / p.units,
			wd: mulDiv(p.wd ?? 0n, units, p.units)
		};
		p.units -= part.units;
		p.cost -= part.cost;
		p.prev -= part.prev;
		p.missing = missing - part.missing;
		p.wd = (p.wd ?? 0n) - part.wd;
		return { part, short: 0n };
	}
	/** @param {(key: string) => bigint} [writeDownOf] the earlier date's write-down of a pool */
	markPrevious(writeDownOf) {
		for (const [key, p] of this.pools) {
			p.prev = p.units;
			if (!writeDownOf) continue;
			const wd = p.units > 0n ? writeDownOf(key) : 0n;
			p.wd = wd > p.cost ? p.cost : wd;
		}
	}
	/** @param {string} key */
	state(key) {
		const p = this.pools.get(key) ?? { units: 0n, cost: 0n, prev: 0n, missing: 0n, wd: 0n };
		return { ...p, wd: p.wd ?? 0n };
	}
}

/** @param {any} m @returns {m is Movement} */
function valid(m) {
	return (
		m &&
		typeof m.id === 'string' &&
		typeof m.account === 'string' &&
		m.account !== '' &&
		typeof m.asset === 'string' &&
		m.asset !== '' &&
		(m.coin === undefined || (typeof m.coin === 'string' && m.coin !== '')) &&
		isDecimals(m.decimals) &&
		typeof m.units === 'string' &&
		INT.test(m.units) &&
		(m.costCents === undefined || Number.isFinite(Number(m.costCents))) &&
		Number.isFinite(momentOf(m))
	);
}

/** A movement's moment for ordering: its instant, else noon UTC of its day. */
function momentOf(/** @type {Movement} */ m) {
	if (typeof m.at === 'string' && m.at.includes('T')) {
		const ms = Date.parse(m.at);
		if (Number.isFinite(ms)) return ms;
	}
	return Date.parse(`${String(m.day ?? m.at).slice(0, 10)}T12:00:00Z`);
}

/**
 * The order of the rows: by asset, the coins of one symbol apart, then account.
 *
 * @param {{ account: string, asset: string, coin?: string }} a
 * @param {{ account: string, asset: string, coin?: string }} b
 */
function byCoinAndAccount(a, b) {
	if (a.asset !== b.asset) return a.asset < b.asset ? -1 : 1;
	if (coinOf(a) !== coinOf(b)) return coinOf(a) < coinOf(b) ? -1 : 1;
	return a.account < b.account ? -1 : 1;
}

/**
 * Within one moment: what comes in before what goes out, a transfer's
 * sending side before its receiving side.
 *
 * @param {Movement} m
 */
function rankOf(m) {
	const inflow = BigInt(m.units) > 0n;
	if (m.transfer) return inflow ? 2 : 1;
	return inflow ? 0 : 3;
}

/**
 * What is held at the cut-off, and its cost by both methods.
 *
 * @param {object} p
 * @param {Movement[]} p.movements every booking with a quantity, in any order
 * @param {import('./cutoff.js').Cutoff} p.cutoff
 * @param {import('./cutoff.js').Cutoff} [p.since] the earlier balance-sheet date, for
 *   what is still held from it (value.js needs it for a write-up)
 * @param {'asset' | 'wallet'} [p.scope] the pool a method runs in; `asset` by default
 * @param {PreviousWriteDowns} [p.previous] the write-downs made at `since` (value.js
 *   `carry`, computed with the same scope): put on the units held then, released as they
 *   go out. Left out, or of another scope, nothing is released.
 * @returns {Holdings}
 */
export function holdingsAt({ movements, cutoff, since, scope = 'asset', previous }) {
	const before = since && previous && previous.scope === scope ? previous : undefined;
	/** @param {'fifo' | 'average'} m */
	const writeDownOf = (m) =>
		before
			? (/** @type {string} */ key) => {
					const n = Number(before.pools[key]?.writeDown?.[m] ?? 0);
					return Number.isFinite(n) && n > 0 ? BigInt(Math.round(n)) : 0n;
				}
			: undefined;
	const mark = () => {
		fifo.markPrevious(writeDownOf('fifo'));
		avg.markPrevious(writeDownOf('average'));
	};
	/** @type {Warning[]} */
	const warnings = [];
	/** @type {Map<string, number>} the largest number of decimals, by coin */
	const decimalsOf = new Map();
	/** @type {Map<string, number>} the same per account and coin */
	const ownDecimals = new Map();
	/** @param {Map<string, number>} map @param {string} key @param {number} d */
	const atLeast = (map, key, d) => map.set(key, Math.max(map.get(key) ?? 0, d));
	const list = [];
	// Every movement sets the scale, also one after the cut-off: two dates of the
	// same books are on one scale, whatever came in between.
	for (const [i, m] of movements.entries()) {
		if (!valid(m)) {
			const x = /** @type {any} */ (m);
			warnings.push({
				code: 'invalid',
				id: typeof x?.id === 'string' ? x.id : String(i),
				...(typeof x?.account === 'string' && x.account ? { account: x.account } : {}),
				...(typeof x?.asset === 'string' && x.asset ? { asset: x.asset } : {}),
				...(typeof x?.coin === 'string' && x.coin ? { coin: x.coin } : {})
			});
			continue;
		}
		atLeast(decimalsOf, coinOf(m), m.decimals);
		atLeast(ownDecimals, `${m.account}|${coinOf(m)}`, m.decimals);
		if (!countsBy(m, cutoff)) continue;
		if (BigInt(m.units) === 0n) continue;
		list.push({ m, i, t: momentOf(m), r: rankOf(m) });
	}
	list.sort((a, b) => a.t - b.t || a.r - b.r || a.i - b.i);
	const scaleOf = (/** @type {Movement} */ m) => /** @type {number} */ (decimalsOf.get(coinOf(m)));
	/** A movement's units on its coin's scale. @param {Movement} m */
	const unitsOf = (m) => scaleUnits(m.units, m.decimals, scaleOf(m));

	const fifo = new Fifo();
	const avg = new Average();
	/** @type {Map<string, Lot[]>} lots on their way, by coin */
	const fifoTransit = new Map();
	/** @type {Map<string, Share[]>} */
	const avgTransit = new Map();
	/** @type {Map<string, { m: Movement, units: bigint, t: Transfer }[]>} which sends the transit holds */
	const sends = new Map();
	/** @type {Transfer[]} */
	const transfers = [];
	/** @type {Map<Transfer, bigint>} units of a side whose other side is there */
	const pairedOf = new Map();
	/** @param {Movement} m @param {'out' | 'in'} side @param {bigint} n */
	const transferOf = (m, side, n) => ({
		id: m.id,
		account: m.account,
		asset: m.asset,
		...sameCoin(m),
		decimals: scaleOf(m),
		side,
		units: n.toString(),
		...(m.at !== undefined ? { at: m.at } : {}),
		...(m.day !== undefined ? { day: m.day } : {})
	});
	/** @type {Map<string, { m: Movement, units: bigint }>} */
	const quantities = new Map();
	/** @type {Disposal[]} */
	const disposals = [];
	let seq = 0;
	let marked = !since;

	const keyOf = (/** @type {Movement} */ m) =>
		scope === 'wallet' ? `${m.account}|${coinOf(m)}` : coinOf(m);

	for (const { m } of list) {
		if (!marked && since && !countsBy(m, since)) {
			mark();
			for (const lots of fifoTransit.values()) for (const l of lots) l.prev = true;
			for (const s of avgTransit.values()) for (const x of s) x.prev = x.units;
			marked = true;
		}
		const units = unitsOf(m);
		const q = `${m.account}|${coinOf(m)}`;
		const held = quantities.get(q) ?? { m, units: 0n };
		held.units += units;
		quantities.set(q, held);
		const key = keyOf(m);

		if (units > 0n) {
			const cost = BigInt(Math.abs(Math.round(Number(m.costCents ?? 0))));
			if (m.costMissing && !m.transfer)
				warnings.push({
					code: 'cost-missing',
					asset: m.asset,
					...sameCoin(m),
					account: m.account,
					id: m.id
				});
			if (m.transfer) {
				const { lots, shares, short } = receive(coinOf(m), units);
				const part = short > 0n ? mulDiv(cost, short, units) : 0n;
				const noValue = short > 0n && Boolean(m.costMissing);
				/** @type {Map<string, { fifo: bigint, average: bigint }>} write-downs by sender */
				const carried = new Map();
				/** @param {string | undefined} from @param {'fifo' | 'average'} k @param {bigint} wd */
				const carry = (from, k, wd) => {
					if (wd <= 0n || from === undefined || from === m.account) return;
					const c = carried.get(from) ?? { fifo: 0n, average: 0n };
					c[k] += wd;
					carried.set(from, c);
				};
				for (const l of lots) carry(l.from, 'fifo', l.wd ?? 0n);
				for (const s of shares) carry(s.from, 'average', s.wd ?? 0n);
				/** @type {Transfer} */
				const t = {
					...transferOf(m, 'in', units),
					paired: (units - short).toString(),
					cost: {
						fifo: Number(lots.reduce((s, l) => s + l.cost, part)),
						average: Number(shares.reduce((s, x) => s + x.cost, part))
					},
					unknown: {
						fifo: noValue || lots.some((l) => l.missing) ? 'cost-missing' : null,
						average: noValue || shares.some((x) => (x.missing ?? 0n) > 0n) ? 'cost-missing' : null
					},
					writeDown: {
						fifo: Number(lots.reduce((s, l) => s + (l.wd ?? 0n), 0n)),
						average: Number(shares.reduce((s, x) => s + (x.wd ?? 0n), 0n))
					},
					...(carried.size
						? {
								from: [...carried].map(([account, c]) => ({
									account,
									writeDown: { fifo: Number(c.fifo), average: Number(c.average) }
								}))
							}
						: {})
				};
				transfers.push(t);
				for (const l of lots) {
					delete l.from;
					fifo.put(key, l);
				}
				for (const s of shares) {
					delete s.from;
					avg.put(key, s);
				}
				if (short > 0n) {
					warnings.push({
						code: 'unpaired-in',
						asset: m.asset,
						...sameCoin(m),
						account: m.account,
						id: m.id,
						units: short.toString(),
						decimals: scaleOf(m)
					});
					const missing = Boolean(m.costMissing);
					fifo.put(key, { units: short, cost: part, seq: seq++, prev: false, missing });
					avg.put(key, { units: short, cost: part, prev: 0n, missing: missing ? short : 0n });
				}
			} else {
				const missing = Boolean(m.costMissing);
				fifo.put(key, { units, cost, seq: seq++, prev: false, missing });
				avg.put(key, { units, cost, prev: 0n, missing: missing ? units : 0n });
			}
			continue;
		}

		const out = -units;
		const f = fifo.take(key, out);
		const a = avg.take(key, out);
		if (m.transfer) {
			/** @returns {Unknown | null} */
			const why = (/** @type {bigint} */ short, /** @type {boolean} */ missing) =>
				short > 0n ? 'negative' : missing ? 'cost-missing' : null;
			/** @type {Transfer} */
			const t = {
				...transferOf(m, 'out', out),
				paired: '0',
				cost: {
					fifo: Number(f.parts.reduce((s, l) => s + l.cost, 0n)),
					average: Number(a.part.cost)
				},
				unknown: {
					fifo: why(
						f.short,
						f.parts.some((l) => l.missing)
					),
					average: why(a.short, (a.part.missing ?? 0n) > 0n)
				},
				writeDown: {
					fifo: Number(f.parts.reduce((s, l) => s + (l.wd ?? 0n), 0n)),
					average: Number(a.part.wd ?? 0n)
				}
			};
			transfers.push(t);
			for (const l of f.parts) l.from = m.account;
			a.part.from = m.account;
			const coin = coinOf(m);
			fifoTransit.set(coin, [...(fifoTransit.get(coin) ?? []), ...f.parts]);
			avgTransit.set(coin, [...(avgTransit.get(coin) ?? []), a.part]);
			sends.set(coin, [...(sends.get(coin) ?? []), { m, units: out, t }]);
		} else {
			const proceeds = Math.abs(Math.round(Number(m.costCents ?? 0)));
			const fifoCost = f.parts.reduce((s, l) => s + l.cost, 0n);
			/** @returns {Unknown | null} */
			const why = (/** @type {bigint} */ short, /** @type {boolean} */ missing) =>
				m.costMissing ? 'value-missing' : short > 0n ? 'negative' : missing ? 'cost-missing' : null;
			const unknown = {
				fifo: why(
					f.short,
					f.parts.some((l) => l.missing)
				),
				average: why(a.short, (a.part.missing ?? 0n) > 0n)
			};
			const cost = { fifo: Number(fifoCost), average: Number(a.part.cost) };
			const released = {
				fifo: Number(f.parts.reduce((s, l) => s + (l.wd ?? 0n), 0n)),
				average: Number(a.part.wd ?? 0n)
			};
			disposals.push({
				id: m.id,
				account: m.account,
				asset: m.asset,
				...sameCoin(m),
				decimals: m.decimals,
				units: (-BigInt(m.units)).toString(),
				...(m.at !== undefined ? { at: m.at } : {}),
				...(m.day !== undefined ? { day: m.day } : {}),
				proceeds,
				cost,
				result: {
					fifo: unknown.fifo ? null : proceeds - cost.fifo,
					average: unknown.average ? null : proceeds - cost.average
				},
				unknown,
				released
			});
		}
	}

	/**
	 * What an own transfer received takes from what was sent, oldest send first.
	 *
	 * @param {string} coin @param {bigint} units
	 */
	function receive(coin, units) {
		const lots = [];
		const shares = [];
		const ft = fifoTransit.get(coin) ?? [];
		let need = units;
		while (need > 0n && ft.length) {
			const { taken, left } = splitLot(ft[0], need);
			lots.push(taken);
			need -= taken.units;
			if (left) ft[0] = left;
			else ft.shift();
		}
		const at = avgTransit.get(coin) ?? [];
		let needA = units;
		while (needA > 0n && at.length) {
			const s = at[0];
			if (s.units <= needA) {
				shares.push(s);
				needA -= s.units;
				at.shift();
			} else {
				const sm = s.missing ?? 0n;
				const part = {
					units: needA,
					cost: mulDiv(s.cost, needA, s.units),
					prev: (s.prev * needA) / s.units,
					missing: sm === 0n ? 0n : (sm * needA + s.units - 1n) / s.units,
					wd: mulDiv(s.wd ?? 0n, needA, s.units),
					from: s.from
				};
				shares.push(part);
				at[0] = {
					units: s.units - part.units,
					cost: s.cost - part.cost,
					prev: s.prev - part.prev,
					missing: sm - part.missing,
					wd: (s.wd ?? 0n) - part.wd,
					from: s.from
				};
				needA = 0n;
			}
		}
		const sent = sends.get(coin) ?? [];
		let needS = units;
		while (needS > 0n && sent.length) {
			const took = sent[0].units <= needS ? sent[0].units : needS;
			pairedOf.set(sent[0].t, (pairedOf.get(sent[0].t) ?? 0n) + took);
			needS -= took;
			if (took === sent[0].units) sent.shift();
			else sent[0].units -= took;
		}
		// A send of more than its account held carried fewer lots than units:
		// what it sent beyond them arrives without cost.
		const covered = units - needS;
		if (covered > units - need)
			lots.push({
				units: covered - (units - need),
				cost: 0n,
				seq: seq++,
				prev: false,
				missing: true
			});
		if (covered > units - needA) {
			const u = covered - (units - needA);
			shares.push({ units: u, cost: 0n, prev: 0n, missing: u });
		}
		return { lots, shares, short: needS };
	}

	if (!marked) mark();
	for (const [t, n] of pairedOf) t.paired = n.toString();
	// What is still on its way stays out of every pool (reported below).

	for (const sent of sends.values()) {
		for (const s of sent) {
			if (s.units > 0n)
				warnings.push({
					code: 'unpaired-out',
					asset: s.m.asset,
					...sameCoin(s.m),
					account: s.m.account,
					id: s.m.id,
					units: s.units.toString(),
					decimals: scaleOf(s.m)
				});
		}
	}

	const held = [...quantities.values()]
		.filter((h) => h.units !== 0n)
		.sort((a, b) => byCoinAndAccount(a.m, b.m));
	for (const h of held) {
		if (h.units < 0n)
			warnings.push({
				code: 'negative',
				asset: h.m.asset,
				...sameCoin(h.m),
				account: h.m.account,
				units: h.units.toString(),
				decimals: scaleOf(h.m)
			});
	}

	/** @type {Map<string, typeof held>} */
	const byPool = new Map();
	for (const h of held) {
		const key = keyOf(h.m);
		byPool.set(key, [...(byPool.get(key) ?? []), h]);
	}

	/** @type {Row[]} */
	const rows = [];
	/** @type {Pool[]} */
	const pools = [];
	for (const [key, members] of byPool) {
		const { m } = members[0];
		const decimals = scaleOf(m);
		const fs = fifo.state(key);
		const as = avg.state(key);
		const weights = members.map((h) => (h.units > 0n ? h.units : 0n));
		const fifoParts = allocate(fs.cost, weights);
		const avgParts = allocate(as.cost, weights);
		members.forEach((h, i) => {
			// The sum of an account's own movements is exact in its own decimals.
			const own = /** @type {number} */ (ownDecimals.get(`${h.m.account}|${coinOf(m)}`));
			rows.push({
				account: h.m.account,
				asset: h.m.asset,
				...sameCoin(h.m),
				decimals: own,
				units: scaleUnits(h.units, decimals, own).toString(),
				cost: { fifo: Number(fifoParts[i]), average: Number(avgParts[i]) },
				pool: key
			});
		});
		pools.push({
			key,
			asset: m.asset,
			...sameCoin(m),
			decimals,
			units: members.reduce((s, h) => s + h.units, 0n).toString(),
			cost: { fifo: Number(fs.cost), average: Number(as.cost) },
			fromPrevious: {
				fifo: since ? fs.prev.toString() : '0',
				average: since ? as.prev.toString() : '0'
			},
			...(before ? { carried: { fifo: Number(fs.wd), average: Number(as.wd) } } : {})
		});
	}
	rows.sort(byCoinAndAccount);
	pools.sort((a, b) => (a.key < b.key ? -1 : 1));
	return { cutoff, scope, rows, pools, disposals, transfers, warnings };
}
