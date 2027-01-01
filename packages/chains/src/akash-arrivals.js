// The arrival of a swap across chains on Akash, found in the Akash Console
// indexer's blocks.
//
// A swap through Skip Go / Osmosis ends with an IBC transfer to the wallet. A
// relayer signs that transaction, and the receiver stands only inside the
// packet's data: the indexer's listing for the address leaves it out, and
// below the node's window nothing else tells of it. What is known is when the
// swap was sent and the least it had to give. So the block of that time is
// looked for (`/v1/blocks/<height>` gives a block's time and its transactions
// with their message types), the blocks of the minutes after it are read, and
// every transaction that delivers an IBC packet is read by its hash. What
// counts is what the packet says: this receiver, the chain's own coin, at
// least the least amount (and no more than twice it, as the app's matching
// has it), in a transaction that succeeded.
//
// Two relayers often deliver the same packet; both transactions succeed, only
// the first moves anything. The blocks are read in order, and a packet that
// is known already is not an arrival again (see also `oncePerPacket`,
// akash-console.js).
//
// Bounded: a few minutes and blocks per swap, a number of swaps and of
// requests per sync, a few requests at a time. What was not reached is said
// (`later`), and so is what the indexer could not answer (`unread`).

import { toUnits } from '@le-space/ledger/decimal';

/** How long after the sending an arrival is looked for, block by block. */
export const SEARCH_MINUTES = 10;
/** How long after the sending an arrival already read counts (the app's CROSS_SWAP_MINUTES). */
const MATCH_MINUTES = 30;
/** Swaps per request; the caller sends the rest next time. */
export const MAX_ARRIVALS = 20;
const MAX_BLOCKS = 120;
const MAX_PROBES = 40;
const MAX_REQUESTS = 600;
const PARALLEL = 4;
/** A block at most this long before the sending is near enough to read on from. */
const NEAR_MS = 60_000;

/**
 * @typedef {{ sentAt: number, least: bigint }} Wanted
 * @typedef {{ status: 'found', hash: string } | { status: 'none' | 'later' | 'unread' | 'invalid' }} ArrivalResult
 *   `none`: looked for, not there; `later`: not (fully) looked for in this sync; `unread`: the
 *   indexer did not answer; `invalid`: the request's entry was no swap
 * @typedef {{ height: number, ms: number, packets: string[] }} Block `packets`: hashes of the successful
 *   transactions that deliver IBC packets, in the block's order
 */

/**
 * What a request asks for, checked: `[{ sentAt: ISO 8601, minAmount: '<base units>' }]`;
 * null for an entry that is none.
 *
 * @param {unknown} value
 * @returns {(Wanted | null)[]}
 */
export function cleanArrivals(value) {
	return (Array.isArray(value) ? value : []).slice(0, MAX_ARRIVALS).map((a) => {
		const text = typeof a?.sentAt === 'string' && a.sentAt.length <= 40 ? a.sentAt : '';
		const sentAt = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text) ? Date.parse(text) : NaN;
		const amount = typeof a?.minAmount === 'string' ? a.minAmount : '';
		if (Number.isNaN(sentAt) || !/^[1-9]\d{0,29}$/.test(amount)) return null;
		return { sentAt, least: BigInt(amount) };
	});
}

/** More requests than one sync makes. */
class Enough extends Error {}

/**
 * @param {object} p
 * @param {(url: string) => Promise<any>} p.getJson
 * @param {(tx: any) => import('@le-space/ledger/wallet-entry').WalletEntry[]} p.normalize a transaction → the address's entries
 * @param {string} p.indexer base URL, checked
 * @param {import('./cosmos-chains.js').CosmosChain} p.chain
 * @param {(Wanted | null)[]} p.wanted
 * @param {import('@le-space/ledger/wallet-entry').WalletEntry[]} p.entries what is read already
 * @param {Set<string>} p.named transactions the request named: other swaps' arrivals, known to the caller
 * @param {{ height: number, ms: number } | null} p.anchor the node's lowest block: from there on
 *   the node tells of every arrival; null: it has the whole chain
 * @param {number} p.now
 * @returns {Promise<{ results: ArrivalResult[], entries: import('@le-space/ledger/wallet-entry').WalletEntry[], found: number }>}
 *   `results` in the order of `wanted`; `entries` only the new ones, `found` their transactions
 */
export async function findArrivals({
	getJson,
	normalize,
	indexer,
	chain,
	wanted,
	entries,
	named,
	anchor,
	now
}) {
	const native = chain.denoms[chain.nativeDenom];
	let requests = 0;
	/** @param {string} path */
	const ask = (path) => {
		if (++requests > MAX_REQUESTS) throw new Enough();
		return getJson(`${indexer}/v1/${path}`);
	};

	/** @type {Map<number, Block>} */
	const blocks = new Map();
	/** @param {number} height @returns {Promise<Block>} */
	const blockAt = async (height) => {
		const known = blocks.get(height);
		if (known) return known;
		const raw = await ask(`blocks/${height}`);
		const ms = Date.parse(String(raw?.datetime ?? ''));
		if (Number.isNaN(ms) || !Array.isArray(raw?.transactions)) {
			throw new Error(`block ${height} without its time or transactions`);
		}
		const packets = raw.transactions
			.filter(
				(/** @type {any} */ t) =>
					t?.isSuccess !== false &&
					(Array.isArray(t?.messages) ? t.messages : []).some((/** @type {any} */ m) =>
						String(m?.type ?? '').endsWith('.MsgRecvPacket')
					)
			)
			.map((/** @type {any} */ t) => String(t.hash ?? '').toUpperCase())
			.filter((/** @type {string} */ h) => /^[0-9A-F]{64}$/.test(h));
		const block = { height, ms, packets };
		blocks.set(height, block);
		return block;
	};

	/** @type {Map<string, import('@le-space/ledger/wallet-entry').WalletEntry[]>} */
	const txs = new Map();
	/** @param {string} hash */
	const entriesOf = async (hash) => {
		const known = txs.get(hash);
		if (known) return known;
		const read = normalize(await ask(`transactions/${hash}`));
		txs.set(hash, read);
		return read;
	};

	/**
	 * The last block known at or before `at`, near enough to read on from: by
	 * interpolation between blocks whose times are known, by halving where
	 * that hardly narrows it (the chain stood still). Null: the chain began later.
	 *
	 * @param {number} at
	 * @param {{ height: number, ms: number }} end a block after `at`
	 */
	const blockBefore = async (at, end) => {
		/** @type {{ height: number, ms: number } | null} */
		let lo = null;
		let hi = end;
		for (const b of blocks.values()) {
			if (b.ms <= at && b.height > (lo?.height ?? 0)) lo = b;
			if (b.ms > at && b.height < hi.height) hi = b;
		}
		let perBlock = 6000;
		let halve = false;
		for (let probe = 1; ; probe++) {
			if (lo && (at - lo.ms <= NEAR_MS || hi.height - lo.height <= 1)) return lo;
			if (!lo && hi.height <= 1) return null;
			if (probe > MAX_PROBES) throw new Error('the block of that time was not found');
			let height;
			if (!lo) {
				height = hi.height - Math.ceil((hi.ms - at) / perBlock) - 2 ** probe;
			} else if (halve) {
				height = Math.floor((lo.height + hi.height) / 2);
			} else {
				// Aimed a little before the time: a block at or before it is what is wanted.
				const share = (at - NEAR_MS / 3 - lo.ms) / (hi.ms - lo.ms);
				height = lo.height + Math.floor(share * (hi.height - lo.height));
			}
			height = Math.min(Math.max(height, (lo?.height ?? 0) + 1), hi.height - 1);
			const b = await blockAt(height);
			const width = hi.height - (lo?.height ?? 0);
			if (hi.ms > b.ms) perBlock = Math.max((hi.ms - b.ms) / (hi.height - height), 1);
			if (b.ms <= at) lo = b;
			else hi = b;
			halve = lo !== null && hi.height - lo.height > width / 2;
		}
	};

	/** @type {import('@le-space/ledger/wallet-entry').WalletEntry[]} */
	const added = [];
	/** @type {Set<string>} packets that are a swap's arrival already */
	const claimed = new Set();
	/** @param {import('@le-space/ledger/wallet-entry').WalletEntry} e @param {Wanted} w */
	const fits = (e, w) => {
		if (e.type !== 'received' || e.asset !== native.symbol || !e.packet) return false;
		if (claimed.has(e.packet)) return false;
		const late = Date.parse(e.time) - w.sentAt;
		if (!(late >= 0 && late <= MATCH_MINUTES * 60_000)) return false;
		const units = toUnits(e.amount, native.decimals);
		return units >= w.least && units <= w.least * 2n;
	};

	/** @param {Wanted} w @returns {Promise<ArrivalResult>} */
	const search = async (w) => {
		const read = [...entries, ...added].find((e) => !named.has(e.hash) && fits(e, w));
		if (read) {
			claimed.add(String(read.packet));
			return { status: 'found', hash: read.hash };
		}
		/** @type {ArrivalResult} */
		const nothing = { status: now - w.sentAt > MATCH_MINUTES * 60_000 ? 'none' : 'later' };
		if (!anchor || w.sentAt >= anchor.ms) return nothing;
		const start = await blockBefore(w.sentAt, anchor);
		if (!start) return nothing;
		const until = w.sentAt + SEARCH_MINUTES * 60_000;
		const last = Math.min(start.height + MAX_BLOCKS, anchor.height - 1);
		for (let from = start.height; from <= last; from += PARALLEL) {
			const batch = await Promise.all(
				Array.from({ length: Math.min(PARALLEL, last - from + 1) }, (_, i) => blockAt(from + i))
			);
			for (const block of batch) {
				if (block.ms < w.sentAt) continue;
				if (block.ms > until) return nothing;
				for (const hash of block.packets) {
					const all = await entriesOf(hash);
					const known = new Set([...entries, ...added].map((e) => e.packet).filter(Boolean));
					const fresh = all.filter((e) => !e.packet || !known.has(e.packet));
					const arrival = fresh.find((e) => fits(e, w));
					if (!arrival) continue;
					claimed.add(String(arrival.packet));
					added.push(...fresh);
					return { status: 'found', hash };
				}
			}
		}
		return nothing;
	};

	/** @type {ArrivalResult[]} */
	const results = wanted.map(() => ({ status: 'invalid' }));
	const order = wanted
		.flatMap((w, index) => (w ? [{ w, index }] : []))
		.sort((a, b) => a.w.sentAt - b.w.sentAt);
	let failures = 0;
	let enough = false;
	for (const { w, index } of order) {
		if (enough || failures > 1) {
			results[index] = { status: enough ? 'later' : 'unread' };
			continue;
		}
		try {
			results[index] = await search(w);
		} catch (error) {
			if (error instanceof Enough) enough = true;
			else failures++;
			results[index] = { status: enough ? 'later' : 'unread' };
		}
	}
	return { results, entries: added, found: new Set(added.map((e) => e.hash)).size };
}
