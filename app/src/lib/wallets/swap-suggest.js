// Which two bookings look like one swap over a swap service (issue #1115).
//
// Asset A leaves an own wallet for a non-custodial swap service, and asset B
// arrives on another own wallet a little later: two transactions without a
// shared hash. This finds such pairs as a SUGGESTION only – a person confirms
// it ("Ja, ist ein Tausch", which links it as "Als Tausch verknüpfen" does)
// or says no (`matching.notSwaps`, never suggested again). Nothing is linked
// by itself. Pure.
//
// A pair when all hold:
//   - both on own wallets (a wallet chain), on different accounts, with
//     different assets; one goes out, the other comes in; neither is a fee;
//   - neither is paired with anything yet (own transfer, swap, migration,
//     refund – `taken`);
//   - what comes in arrives at most SWAP_WINDOW after what went out (a few
//     minutes earlier is clock skew between two chains);
//   - where both have a euro value at their own rate, they differ by at most
//     VALUE_GAP (a service's spread and fee) – unless the outgoing leg went
//     to an address a confirmed swap went to before (the service's deposit
//     address, a stronger sign than the value);
//   - and the pair is the only one both ways: two possible arrivals, or two
//     possible departures, suggest nothing – the person links by hand.

import { walletChain } from './chains.js';
import { transferPairKey } from '../matching/classify.js';

/** How long after what went out the other asset may arrive. */
export const SWAP_WINDOW_MS = 6 * 60 * 60 * 1000;
/** How much earlier it may seem to arrive: two chains' clocks. */
export const SKEW_MS = 10 * 60 * 1000;
/** How far apart the two legs' euro values at their own rates may be. */
export const VALUE_GAP = 0.15;

/** @param {Record<string, any>} tx */
const timeOf = (tx) => {
	const ms = Date.parse(String(tx.bookedAt ?? ''));
	return Number.isFinite(ms) ? ms : null;
};

/** @param {Record<string, any>} tx */
const direction = (tx) => {
	const q = String(tx.quantity ?? '');
	if (!/^-?\d+$/.test(q) || BigInt(q) === 0n) return 0;
	return BigInt(q) < 0n ? -1 : 1;
};

/** @param {Record<string, any>} tx */
const ownValue = (tx) =>
	tx.rateMissing || tx.valuation?.source === 'swap' ? 0 : Math.abs(Number(tx.amountCents ?? 0));

/**
 * The ids paired with something already, from the matching settings.
 *
 * @param {import('../matching/classify.js').MatchingSettings} settings
 * @param {Record<string, { counterBookingId?: string }>} [classifications]
 */
export function takenIds(settings, classifications = {}) {
	const taken = new Set();
	for (const key of [
		...settings.ownTransfers,
		...settings.ownSwaps,
		...settings.migrations,
		...settings.refundPairs
	]) {
		for (const id of String(key).split('|')) if (id) taken.add(id);
	}
	for (const [id, c] of Object.entries(classifications)) {
		if (c?.counterBookingId) {
			taken.add(id);
			taken.add(String(c.counterBookingId));
		}
	}
	return taken;
}

/**
 * Suggested swap pairs: booking id → its other leg, both ways.
 *
 * @param {Record<string, any>[]} transactions
 * @param {object} p
 * @param {Record<string, any>[]} p.accounts
 * @param {Set<string>} [p.taken] bookings paired already (`takenIds`)
 * @param {string[]} [p.notSwaps] pair keys a person said are no swap
 * @param {string[]} [p.ownSwaps] pair keys a person linked as a swap: their deposit addresses count
 * @returns {Map<string, Record<string, any>>}
 */
export function swapSuggestions(
	transactions,
	{ accounts, taken = new Set(), notSwaps = [], ownSwaps = [] }
) {
	const wallets = new Set(
		accounts.filter((a) => !a.deleted && walletChain(a.source)).map((a) => String(a.id))
	);
	const rejected = new Set(notSwaps);
	const legs = transactions.filter(
		(t) =>
			!t.deleted &&
			t.movement !== 'fee' &&
			wallets.has(String(t.accountId)) &&
			typeof t.asset === 'string' &&
			direction(t) !== 0 &&
			timeOf(t) !== null &&
			!taken.has(String(t.id))
	);
	// Where a swap a person linked went: the service's deposit address.
	const byId = new Map(transactions.map((t) => [String(t.id), t]));
	const deposits = new Set();
	for (const key of ownSwaps) {
		for (const id of String(key).split('|')) {
			const t = byId.get(id);
			if (t && direction(t) < 0 && t.counterpartyAddress) {
				deposits.add(String(t.counterpartyAddress).toLowerCase());
			}
		}
	}

	const outs = legs.filter((t) => direction(t) < 0);
	const ins = legs.filter((t) => direction(t) > 0);
	/** @type {Map<string, Record<string, any>[]>} */
	const fits = new Map();
	for (const out of outs) {
		const sent = /** @type {number} */ (timeOf(out));
		const known = deposits.has(String(out.counterpartyAddress ?? '').toLowerCase());
		for (const got of ins) {
			if (got.accountId === out.accountId) continue;
			if (String(got.asset).toUpperCase() === String(out.asset).toUpperCase()) continue;
			const gap = /** @type {number} */ (timeOf(got)) - sent;
			if (gap < -SKEW_MS || gap > SWAP_WINDOW_MS) continue;
			if (rejected.has(transferPairKey(String(out.id), String(got.id)))) continue;
			const a = ownValue(out);
			const b = ownValue(got);
			if (!known && a && b && Math.abs(a - b) / Math.max(a, b) > VALUE_GAP) continue;
			fits.set(String(out.id), [...(fits.get(String(out.id)) ?? []), got]);
			fits.set(String(got.id), [...(fits.get(String(got.id)) ?? []), out]);
		}
	}
	/** @type {Map<string, Record<string, any>>} */
	const pairs = new Map();
	for (const out of outs) {
		const mine = fits.get(String(out.id)) ?? [];
		if (mine.length !== 1) continue;
		const [got] = mine;
		if ((fits.get(String(got.id)) ?? []).length !== 1) continue;
		pairs.set(String(out.id), got);
		pairs.set(String(got.id), out);
	}
	return pairs;
}
