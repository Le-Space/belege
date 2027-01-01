// The arrivals of swaps across chains a wallet's sync has to look for
// (issue #170 names the swap; the sending side's memo is cross-swap.js).
//
// On Akash, below the node's window, the indexer's listing leaves out a
// transaction the address only receives by IBC. So the app tells the bridge
// when each swap without a booked arrival was sent and the least it gives;
// the bridge looks through the indexer's blocks (@le-space/chains
// akash-arrivals.js) and says what came of it. That is kept on the wallet's
// account (`arrivalSearches`), by the sending booking: a search that found
// nothing is not repeated until the person asks, and a transaction found is
// asked for by its hash from then on, as the listing will not name it. Pure.

import { normalizeAddress } from './chains.js';

/** How long a swap across chains may take to arrive (issue #170). */
export const CROSS_SWAP_MINUTES = 30;
/** Searches per sync; the rest on the next (the bridge takes no more). */
const PER_SYNC = 20;

/**
 * @typedef {{ on: string, hash?: string }} ArrivalSearch the day it was looked for, and what was found
 */

/** @param {unknown} q */
const units = (q) => (/^-?\d+$/.test(String(q ?? '')) ? BigInt(String(q)) : 0n);

/**
 * Whether an incoming booking can be the arrival of a swap: what came is at
 * least the least amount and no more than twice it, within CROSS_SWAP_MINUTES.
 *
 * @param {{ sentAt: number | null, least: bigint }} swap
 * @param {{ at: number | null, quantity: unknown }} arrival
 */
export function arrivalFits({ sentAt, least }, { at, quantity }) {
	const q = units(quantity);
	if (q < least || (least > 0n && q > least * 2n)) return false;
	if (sentAt === null || at === null) return false;
	return at >= sentAt && at - sentAt <= CROSS_SWAP_MINUTES * 60_000;
}

/** @param {Record<string, any>} t a booking with its time, not only its day */
const momentOf = (t) => {
	const at = Date.parse(String(t.bookedAt ?? ''));
	return Number.isFinite(at) ? at : null;
};

/**
 * What to ask the bridge for.
 *
 * @param {object} p
 * @param {Record<string, any>[]} p.transactions all bookings
 * @param {import('./chains.js').WalletChain} p.chain the receiving wallet's
 * @param {string} p.address
 * @param {Record<string, any> | null | undefined} p.account its account for the chain's own asset
 * @param {string[]} [p.linked] pairs a person linked as a swap (`<id>|<id>`)
 * @param {boolean} [p.again] the person asks: look again for what was not found
 * @returns {{ wanted: { id: string, sentAt: string, minAmount: string }[], hashes: string[] }}
 */
export function arrivalsToFind({
	transactions,
	chain,
	address,
	account,
	linked = [],
	again = false
}) {
	/** @type {Record<string, ArrivalSearch>} */
	const searched = account?.arrivalSearches ?? {};
	const hashes = [
		...new Set(
			Object.values(searched)
				.map((s) => String(s?.hash ?? '').toUpperCase())
				.filter((h) => /^[0-9A-F]{64}$/.test(h))
		)
	];
	const byHand = new Set(linked.flatMap((key) => String(key).split('|')));
	const open = transactions
		.filter(
			(t) =>
				!t.deleted &&
				/^[1-9]\d{0,29}$/.test(String(t.crossSwap?.minAmount ?? '')) &&
				typeof t.crossSwap.receiver === 'string' &&
				normalizeAddress(chain, t.crossSwap.receiver) === address &&
				momentOf(t) !== null &&
				!byHand.has(String(t.id))
		)
		.sort((a, b) => Number(momentOf(b)) - Number(momentOf(a)));
	// Each arrival belongs to one swap, the last one sent before it: two swaps
	// shortly after one another with one arrival booked leave one to look for.
	const arrivals = transactions
		.filter(
			(t) =>
				account &&
				!t.deleted &&
				t.accountId === account.id &&
				t.movement !== 'fee' &&
				t.movement !== 'reward' &&
				units(t.quantity) > 0n &&
				!byHand.has(String(t.id))
		)
		.sort((a, b) => Number(momentOf(a)) - Number(momentOf(b)));
	/** @type {Set<unknown>} */
	const arrived = new Set();
	for (const a of arrivals) {
		const swap = open.find(
			(t) =>
				!arrived.has(t.id) &&
				arrivalFits(
					{ sentAt: momentOf(t), least: BigInt(t.crossSwap.minAmount) },
					{ at: momentOf(a), quantity: a.quantity }
				)
		);
		if (swap) arrived.add(swap.id);
	}
	const wanted = open
		.filter((t) => !arrived.has(t.id))
		.filter((t) => {
			const s = searched[String(t.id)];
			return !s || (again && !s.hash);
		})
		.reverse()
		.slice(0, PER_SYNC)
		.map((t) => ({
			id: String(t.id),
			sentAt: new Date(Number(momentOf(t))).toISOString(),
			minAmount: String(t.crossSwap.minAmount)
		}));
	return { wanted, hashes };
}

/**
 * The searches to keep after a sync: a found one with its hash, one without
 * result with its day. What the bridge could not finish – or an older bridge
 * that knows nothing of it – leaves no trace, and is asked for again.
 *
 * @param {{ id: string }[]} wanted as asked
 * @param {unknown} results the bridge's `history.arrivals`, in the same order
 * @param {string} today
 * @returns {Record<string, ArrivalSearch>}
 */
export function arrivalOutcomes(wanted, results, today) {
	/** @type {Record<string, ArrivalSearch>} */
	const out = {};
	if (!Array.isArray(results) || results.length !== wanted.length) return out;
	wanted.forEach(({ id }, i) => {
		const r = results[i];
		if (r?.status === 'none') out[id] = { on: today };
		else if (r?.status === 'found' && /^[0-9A-F]{64}$/.test(String(r.hash))) {
			out[id] = { on: today, hash: r.hash };
		}
	});
	return out;
}

/**
 * The swaps whose arrival was looked for and not found, still without one.
 *
 * @param {Parameters<typeof arrivalsToFind>[0]} p
 */
export function arrivalsNotFound(p) {
	const searched = p.account?.arrivalSearches ?? {};
	return arrivalsToFind({ ...p, again: true }).wanted.filter((w) => searched[w.id]).length;
}
