// A documents database on @orbitdb/core's `Database`, first ported from
// orbitdb/orbitdb @orbitdb/core 4.0.0 (src/databases/documents.js), MIT.
// Changed: keeps an index of the newest version of every key, leaves out what
// a member taken out wrote (#614), and tells what the log takes (`stats`).
//
// Why not the stock `Documents`: it seals as this does since @orbitdb/core
// 4.0.3 (orbitdb/orbitdb#1257 forwards `encryption`; 4.0.0–4.0.2 wrote every
// document in plaintext), but it has no index. `store.spec.js` reads the raw
// blocks back to prove both seal; this copy stays for the index.
//
// The index (docs/performance.md): upstream's `get` walks the log back from
// the heads until the key turns up, and `all` walks the whole log, every
// superseded version included – each entry an IndexedDB read, a decrypt and
// a CBOR decode. Here the log is walked once, on the first read, into a Map
// of key → newest { hash, key, value }; the database's own writes update the
// Map as they happen. An entry that arrives from elsewhere (replication) makes
// the next read walk the log again. Reads hand out copies, so no caller can
// change the index by changing a record.
//
// Building the index (#1110): not by following the log from its heads, one
// entry after the other – each an IndexedDB read that waits for the one
// before, about 1 ms an entry, minutes on large books – but from the log's own
// set of entry hashes (OrbitDB's `indexStorage`, kept on disk beside the
// heads), read and opened `READ_AHEAD` at a time, then ordered as the walk
// orders them: by clock, newest first (OrbitDB's LastWriteWins). Two entries
// with the same clock – two own devices write as the same identity – are
// ordered by hash, the greater first, as OrbitDB's walk orders them since
// 4.0.3, so every device keeps the same version. When the set does not hold
// every head (storage that keeps no such set), the log is walked as before.
// With `readBlocks` (store/block-reader.js) the sealed blocks come from this
// browser's blockstore many in one IndexedDB transaction, instead of two
// transactions each through Helia.
//
// With `forksSince`, the same pass also keeps the records with versions written
// apart on two devices (store/concurrent.js): `forks()` hands them out.

import { forkedRecords, withOwnVersion } from './concurrent.js';
import { ComposedStorage, Database, Entry, LevelStorage, LRUStorage } from '@orbitdb/core';

const type = 'documents';

/**
 * A deep copy of plain data: objects, arrays, bytes and primitives – what a
 * record holds. Unlike structuredClone it takes a Svelte `$state` proxy (the
 * pages pass those in), reading it as the plain object it stands for.
 *
 * @param {any} v
 * @returns {any}
 */
function plain(v) {
	if (v === null || typeof v !== 'object') return v;
	if (v instanceof Uint8Array) return v.slice();
	if (v instanceof Date) return new Date(v.getTime());
	if (Array.isArray(v)) return v.map(plain);
	/** @type {Record<string, any>} */
	const out = {};
	for (const [k, x] of Object.entries(v)) if (x !== undefined) out[k] = plain(x);
	return out;
}

/** How many entries are read and opened at a time when the index is built. */
export const READ_AHEAD = 64;

/** How many blocks one batched read (`readBlocks`) asks for. */
export const READ_BATCH = 500;

/** OrbitDB's own path join (`@orbitdb/core` src/utils/path-join.js), so the hash set is found where it is. */
const pathJoin = (/** @type {string[]} */ ...paths) =>
	paths.join('/').replace(/((?<=\/)\/+)|(^\.\/)|((?<=\/)\.\/)/g, '') || '.';

/**
 * The storage of a log's entry hashes, as `Database` makes it when none is
 * given (`@orbitdb/core` src/database.js): made here, so the index can read it.
 *
 * @param {{ directory?: string, address: string }} options
 */
async function hashSetStorage({ directory, address }) {
	const path = pathJoin(pathJoin(directory || './orbitdb', `./${address}/`), '/log/_index/');
	return ComposedStorage(await LRUStorage({ size: 1000 }), await LevelStorage({ path }));
}

/**
 * Newest first, as the log's walk yields them (`@orbitdb/core`
 * LastWriteWins): the later clock, then the greater clock id, then – the same
 * clock, written as the same identity on two devices – the greater hash.
 *
 * @param {{ hash: string, clock: { id: string, time: number } }} a
 * @param {{ hash: string, clock: { id: string, time: number } }} b
 */
export function newestFirst(a, b) {
	const time = b.clock.time - a.clock.time;
	if (time) return time;
	if (a.clock.id !== b.clock.id) return a.clock.id < b.clock.id ? 1 : -1;
	return a.hash < b.hash ? 1 : a.hash > b.hash ? -1 : 0;
}

/**
 * `fn` over `items`, at most `limit` at a time; results in the items' order.
 *
 * @template T, R
 * @param {T[]} items
 * @param {number} limit
 * @param {(item: T) => Promise<R>} fn
 * @returns {Promise<R[]>}
 */
async function mapLimit(items, limit, fn) {
	/** @type {R[]} */
	const out = new Array(items.length);
	let next = 0;
	const worker = async () => {
		while (next < items.length) {
			const i = next++;
			out[i] = await fn(items[i]);
		}
	};
	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
	return out;
}

/** About what an entry takes beside its sealed payload: an estimate for the identity hash, the key, the clock, the links and the signature. */
export const ENVELOPE_BYTES = 350;

/**
 * A documents database with an index of the newest version of every key.
 *
 * @param {{ indexBy?: string, readAhead?: number, readBlocks?: import('./block-reader.js').ReadBlocks, forksSince?: string, onIndex?: (how: { from: 'hashes' | 'walk', entries: number, ms: number }) => void }} [options]
 *   `readBlocks`: read many sealed blocks of this device at once (store/block-reader.js);
 *   `forksSince`: keep the records with two versions written apart since then (ISO 8601); none when absent;
 *   `onIndex`: told how each index was built (tests, the startup benchmark)
 */
const SealedDocuments =
	({ indexBy = '_id', readAhead = READ_AHEAD, readBlocks, forksSince, onIndex } = {}) =>
	async (/** @type {any} */ options) => {
		// The log's entry hashes: the storage given (tests pass memory), or OrbitDB's default.
		const hashSet = options.indexStorage ?? (await hashSetStorage(options));
		/** @type {any} */
		let database;
		try {
			database = await Database({ ...options, indexStorage: hashSet });
		} catch (err) {
			// Made here, so `Database` leaves it open (since 4.0.4 it closes only
			// storages of its own, and only when its sync fails to start).
			if (!options.indexStorage) await hashSet.close().catch(() => {});
			throw err;
		}

		const { addOperation, log, events } = database;

		/** @type {Map<string, { hash: string, key: string, value: any }> | null} key → newest PUT; null: to build */
		let index = null;
		/** @type {Promise<Map<string, { hash: string, key: string, value: any }>> | null} */
		let building = null;
		/** @type {Map<string, import('./concurrent.js').ForkedRecord>} records with versions written apart, as the index was built */
		let forked = new Map();
		/** Hashes the database reported that no own write has claimed yet: from elsewhere. */
		const unclaimed = new Set();
		events.on('update', (/** @type {any} */ entry) => unclaimed.add(entry.hash));
		// The access list changed – a member taken out, say: walk the log again.
		database.access?.events?.on?.('update', () => (index = null));

		/**
		 * Every entry of the log, newest first, read from its hash set; null when
		 * that set lacks a head – then only a walk from the heads finds them all.
		 */
		async function entriesFromHashSet() {
			/** @type {string[]} */
			const hashes = [];
			for await (const [hash] of hashSet.iterator()) hashes.push(String(hash));
			const known = new Set(hashes);
			for (const head of await log.heads()) if (!known.has(head.hash)) return null;
			const entries = readBlocks
				? await readInBatches(hashes)
				: await mapLimit(hashes, readAhead, (hash) => log.get(hash));
			return entries.filter(Boolean).sort(newestFirst);
		}

		/**
		 * The entries of these hashes: their sealed blocks read many at a time,
		 * opened as OrbitDB opens them (`Entry.decode`, both seals); a block not
		 * on this device is read the usual way.
		 *
		 * @param {string[]} hashes
		 */
		async function readInBatches(hashes) {
			const { replication, data } = log.encryption ?? {};
			const out = [];
			for (let i = 0; i < hashes.length; i += READ_BATCH) {
				const batch = hashes.slice(i, i + READ_BATCH);
				const blocks = await /** @type {import('./block-reader.js').ReadBlocks} */ (readBlocks)(
					batch
				);
				out.push(
					...(await mapLimit(
						batch.map((hash, j) => /** @type {const} */ ([hash, blocks[j]])),
						readAhead,
						([hash, bytes]) =>
							bytes ? Entry.decode(bytes, replication?.decrypt, data?.decrypt) : log.get(hash)
					))
				);
			}
			return out;
		}

		/** Every entry of the log, newest first, by following it from its heads. */
		async function entriesByWalk() {
			const entries = [];
			for await (const entry of log.iterator()) entries.push(entry);
			return entries;
		}

		/** Read the log once: newest first, the first sight of a key wins. */
		async function build() {
			const start = performance.now();
			/** @type {{ hash: string, key: string, value: any }[]} */
			const docs = [];
			/** @type {Set<string>} */
			const seen = new Set();
			const fromHashes = await entriesFromHashSet();
			const entries = fromHashes ?? (await entriesByWalk());
			const counted = [];
			for (const entry of entries) {
				// A member taken out (#614): what they wrote after does not count,
				// even if it came in before the access list said so.
				if (database.access?.admits && !(await database.access.admits(entry))) continue;
				counted.push(entry);
				const { op, key, value } = entry.payload;
				if (seen.has(key)) continue;
				seen.add(key);
				if (op === 'PUT') docs.push({ hash: entry.hash, key, value });
			}
			forked = forksSince ? forkedRecords(entries, counted, forksSince) : new Map();
			onIndex?.({
				from: fromHashes ? 'hashes' : 'walk',
				entries: entries.length,
				ms: performance.now() - start
			});
			// Oldest write first, as upstream's `all` returns them.
			return new Map(docs.reverse().map((doc) => [doc.key, doc]));
		}

		/** The index, walked again when something arrived from elsewhere. */
		async function current() {
			if (unclaimed.size) {
				unclaimed.clear();
				index = null;
			}
			if (index) return index;
			building ??= build().finally(() => {
				building = null;
			});
			index = await building;
			return index;
		}

		/** @param {{ hash: string, key: string, value: any }} doc */
		const copy = (doc) => ({ hash: doc.hash, key: doc.key, value: plain(doc.value) });

		/** @param {Record<string, any>} doc */
		const put = async (doc) => {
			const key = doc[indexBy];
			if (!key) throw new Error(`The provided document doesn't contain field '${indexBy}'`);
			const value = plain(doc);
			const hash = await addOperation({ op: 'PUT', key, value });
			// While the index is being built, the walk may or may not have seen
			// this entry: left unclaimed, the next read builds it again.
			if (!building) unclaimed.delete(hash);
			if (index) {
				// Moved to the end: the newest write last, as a rebuild would order it.
				index.delete(key);
				index.set(key, { hash, key, value });
				const fork = forked.get(key);
				if (fork) forked.set(key, withOwnVersion(fork, { hash, value }));
			}
			return hash;
		};

		/** @param {string} key */
		const del = async (key) => {
			if (!(await get(key))) throw new Error(`No document with key '${key}' in the database`);
			const hash = await addOperation({ op: 'DEL', key, value: null });
			if (!building) unclaimed.delete(hash);
			index?.delete(key);
			forked.delete(key);
			return hash;
		};

		/** @param {string} key */
		const get = async (key) => {
			const doc = (await current()).get(key);
			return doc ? copy(doc) : undefined;
		};

		/** @param {(doc: any) => boolean} findFn */
		const query = async (findFn) => {
			const results = [];
			for (const doc of (await current()).values()) {
				if (findFn(doc.value)) results.push(plain(doc.value));
			}
			return results;
		};

		/** Newest write first, as upstream's iterator. @param {{ amount?: number }} [filters] */
		const iterator = async function* ({ amount = -1 } = {}) {
			const docs = [...(await current()).values()].reverse();
			const end = amount > -1 ? amount : docs.length;
			for (const doc of docs.slice(0, end)) yield copy(doc);
		};

		/** The records with versions written apart since `forksSince`: read with the index, never by a walk of its own. */
		const forks = async () => {
			await current();
			return [...forked.values()].map((record) => ({
				...record,
				versions: record.versions.map((v) => ({ hash: v.hash, value: plain(v.value) }))
			}));
		};

		const all = async () => [...(await current()).values()].map(copy);

		/**
		 * What the log takes (issue #212): every entry ever written – an
		 * append-only log keeps each version of a record – and the bytes of their
		 * sealed payloads, plus about ENVELOPE_BYTES per entry for what wraps it
		 * (identity, key, clock, links, signature). A walk over the whole log.
		 */
		const stats = async () => {
			let entries = 0;
			let bytes = 0;
			for await (const entry of log.iterator()) {
				entries++;
				bytes += (entry._payload?.byteLength ?? 0) + ENVELOPE_BYTES;
			}
			return { entries, bytes };
		};

		return { ...database, type, put, del, get, iterator, query, indexBy, all, forks, stats };
	};

SealedDocuments.type = type;

export default SealedDocuments;
