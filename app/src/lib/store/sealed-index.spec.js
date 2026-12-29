// The index of SealedDocuments built from the log's hash set (#1110): the same
// records as the walk from the heads gave, on logs that forked and joined, on
// two own devices that wrote as the same identity, and on storage that keeps
// no hash set – against a real OrbitDB and Helia, in Node.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createHeliaLight } from 'helia';
import { withLibp2p } from '@helia/libp2p';
import { withBitswap } from '@helia/bitswap';
import {
	IPFSAccessController,
	Identities,
	KeyStore,
	LevelStorage,
	MemoryStorage,
	createOrbitDB
} from '@orbitdb/core';
import * as dagCbor from '@ipld/dag-cbor';

import { createOfflineLibp2p } from '../network.js';
import { sealedEncryption } from '../entry-encryption.js';
import SealedDocuments, { newestFirst } from './sealed-documents.js';

/** @type {any} */ let helia;
const key = () => crypto.getRandomValues(new Uint8Array(32));
const dataKey = key();
const replicationKey = key();

/** A small deterministic PRNG, so a failing history can be run again. @param {number} seed */
function prng(seed) {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

beforeAll(async () => {
	helia = await withBitswap(
		withLibp2p(createHeliaLight({ codecs: [dagCbor] }), await createOfflineLibp2p())
	).start();
});

afterAll(async () => {
	await helia?.stop();
});

/** An OrbitDB on the shared Helia, with an identity of its own or the one given. */
/**
 * @param {string} id
 * @param {any} [identities]
 */
async function node(id, identities) {
	const ids =
		identities ??
		(await Identities({
			ipfs: helia,
			keystore: await KeyStore({ storage: await MemoryStorage() })
		}));
	// @ts-expect-error `identities` is a documented option the bundled types omit
	const orbitdb = await createOrbitDB({ ipfs: helia, identities: ids, id });
	return { orbitdb, identities: ids };
}

/** Storage that survives closing: a device's disk. */
async function disk() {
	return { headsStorage: await MemoryStorage(), indexStorage: await MemoryStorage() };
}

/**
 * @param {any} orbitdb
 * @param {string} address
 * @param {{ headsStorage: any, indexStorage: any }} storages
 * @param {any[]} [how] collects `onIndex` reports
 * @param {any} [readBlocks] a batched reader (store/block-reader.js)
 */
async function open(orbitdb, address, storages, how = [], readBlocks = undefined) {
	return orbitdb.open(address, {
		type: SealedDocuments.type,
		Database: SealedDocuments({ indexBy: 'id', readBlocks, onIndex: (h) => how.push(h) }),
		encryption: await sealedEncryption(dataKey, replicationKey),
		AccessController: IPFSAccessController({ write: ['*'] }),
		// Two OrbitDBs on one Helia: the devices meet by `log.join` here, not by sync.
		sync: false,
		...storages
	});
}

/** The records as the walk from the heads finds them: first sight of a key wins. */
async function byWalk(/** @type {any} */ db) {
	/** @type {Map<string, any>} */
	const seen = new Map();
	for await (const entry of db.log.iterator()) {
		const { op, key, value } = entry.payload;
		if (!seen.has(key)) seen.set(key, op === 'PUT' ? value : null);
	}
	return Object.fromEntries(
		[...seen].filter(([, v]) => v !== null).sort(([a], [b]) => (a < b ? -1 : 1))
	);
}

/** The records as the index has them. */
async function byIndex(/** @type {any} */ db) {
	const all = await db.all();
	return Object.fromEntries(
		all
			.map((/** @type {any} */ d) => [d.key, d.value])
			.sort((/** @type {any[]} */ [a], /** @type {any[]} */ [b]) => (a < b ? -1 : 1))
	);
}

/**
 * Helia's blockstore read in batches, as store/block-reader.js reads the
 * browser's – and one block left out, to be read the usual way.
 *
 * @param {Set<string>} calls collects every hash asked for
 * @param {string} [skip] a hash answered `undefined`
 */
const batchedReader = (calls, skip) => async (/** @type {string[]} */ hashes) =>
	Promise.all(
		hashes.map(async (hash) => {
			calls.add(hash);
			if (hash === skip) return undefined;
			const { CID } = await import('multiformats/cid');
			const { base58btc } = await import('multiformats/bases/base58');
			const parts = [];
			for await (const part of helia.blockstore.get(CID.parse(hash, base58btc))) parts.push(part);
			return parts.length === 1 ? parts[0] : new Uint8Array(parts.flatMap((p) => [...p]));
		})
	);

describe('SealedDocuments index from the hash set', () => {
	it('builds the same index from blocks read in batches', async () => {
		const a = await node('batched');
		const storages = await disk();
		const db = await open(a.orbitdb, 'batched-reads', storages);
		for (let i = 0; i < 600; i++) await db.put({ id: `k${i % 150}`, i });
		await db.del('k7');
		const address = db.address.toString();
		const expected = await byWalk(db);
		const [head] = await db.log.heads();
		await db.close();
		/** @type {Set<string>} */
		const calls = new Set();
		/** @type {any[]} */
		const how = [];
		const again = await open(a.orbitdb, address, storages, how, batchedReader(calls, head.hash));
		expect(await byIndex(again)).toEqual(expected);
		expect(how).toEqual([expect.objectContaining({ from: 'hashes', entries: 601 })]);
		expect(calls.size).toBe(601);
		await again.close();
		await a.orbitdb.stop();
	}, 60_000);

	it('gives what the walk gives, on histories that fork and join', async () => {
		const a = await node('fork-a');
		const b = await node('fork-b');
		for (const seed of [1, 2, 3]) {
			const rnd = prng(seed);
			const diskA = await disk();
			const diskB = await disk();
			let dbA = await open(a.orbitdb, `fork-${seed}`, diskA);
			let dbB = await open(b.orbitdb, dbA.address.toString(), diskB);
			const keys = Array.from({ length: 12 }, (_, i) => `k${i}`);
			for (let step = 0; step < 100; step++) {
				const db = rnd() < 0.5 ? dbA : dbB;
				const k = keys[Math.floor(rnd() * keys.length)];
				const r = rnd();
				if (r < 0.15 && (await db.get(k))) await db.del(k);
				else await db.put({ id: k, n: step, by: db === dbA ? 'a' : 'b' });
				// Now and then the devices meet, one way or both.
				if (r > 0.9) await dbB.log.join(dbA.log);
				if (r > 0.95) await dbA.log.join(dbB.log);
			}
			await dbA.log.join(dbB.log);
			for (const [orbitdb, storages, which] of /** @type {const} */ ([
				[a.orbitdb, diskA, 'a'],
				[b.orbitdb, diskB, 'b']
			])) {
				const db = which === 'a' ? dbA : dbB;
				const address = db.address.toString();
				await db.close();
				/** @type {any[]} */
				const how = [];
				const again = await open(orbitdb, address, storages, how);
				expect(await byIndex(again)).toEqual(await byWalk(again));
				expect(how.map((h) => h.from)).toEqual(['hashes']);
				if (which === 'a') dbA = again;
				else dbB = again;
			}
			await dbA.close();
			await dbB.close();
		}
		await a.orbitdb.stop();
		await b.orbitdb.stop();
	}, 60_000);

	it('two own devices that wrote one key at the same clock keep the same version', async () => {
		// Every device writes as the books' identity (#496): same clock id.
		const a = await node('same-books');
		const b = await node('same-books', a.identities);
		const diskA = await disk();
		const diskB = await disk();
		const dbA = await open(a.orbitdb, 'same-identity', diskA);
		const dbB = await open(b.orbitdb, dbA.address.toString(), diskB);
		await dbA.put({ id: 'r1', v: 'first' });
		await dbB.log.join(dbA.log);
		// Both offline, both change it: two entries with the same clock.
		await dbA.put({ id: 'r1', v: 'on device A' });
		await dbB.put({ id: 'r1', v: 'on device B' });
		const [headA] = await dbA.log.heads();
		const [headB] = await dbB.log.heads();
		expect(headA.clock).toEqual(headB.clock);
		await dbA.log.join(dbB.log);
		await dbB.log.join(dbA.log);
		const address = dbA.address.toString();
		await dbA.close();
		await dbB.close();
		const againA = await open(a.orbitdb, address, diskA);
		const againB = await open(b.orbitdb, address, diskB);
		const winner = [headA, headB].sort(newestFirst)[0].payload.value.v;
		expect((await againA.get('r1')).value.v).toBe(winner);
		expect((await againB.get('r1')).value.v).toBe(winner);
		await againA.close();
		await againB.close();
		await a.orbitdb.stop();
		await b.orbitdb.stop();
	});

	it('walks the log when the storage keeps no hash set', async () => {
		const a = await node('no-set');
		const storages = await disk();
		const db = await open(a.orbitdb, 'no-hash-set', storages);
		for (let i = 0; i < 20; i++) await db.put({ id: `k${i % 7}`, i });
		const address = db.address.toString();
		await db.close();
		// A storage whose iterator yields nothing: the heads are not in it.
		const empty = { ...storages.indexStorage, iterator: async function* () {} };
		/** @type {any[]} */
		const how = [];
		const again = await open(a.orbitdb, address, { ...storages, indexStorage: empty }, how);
		expect(await byIndex(again)).toEqual(await byWalk(again));
		expect(how.map((h) => h.from)).toEqual(['walk']);
		await again.close();
		await a.orbitdb.stop();
	});

	it('finds the hash set where OrbitDB keeps it on disk', async () => {
		const directory = await mkdtemp(join(tmpdir(), 'belege-index-'));
		try {
			const ids = await Identities({
				ipfs: helia,
				keystore: await KeyStore({ storage: await MemoryStorage() })
			});
			// @ts-expect-error `identities` is a documented option the bundled types omit
			const orbitdb = await createOrbitDB({ ipfs: helia, identities: ids, id: 'disk', directory });
			const options = {
				type: SealedDocuments.type,
				encryption: await sealedEncryption(dataKey, replicationKey)
			};
			/** @type {any[]} */
			const how = [];
			const db = await orbitdb.open('on-disk', {
				...options,
				Database: SealedDocuments({ indexBy: 'id' })
			});
			for (let i = 0; i < 10; i++) await db.put({ id: `k${i}`, i });
			const address = db.address.toString();
			await db.close();
			const again = await orbitdb.open(address, {
				...options,
				Database: SealedDocuments({ indexBy: 'id', onIndex: (h) => how.push(h) })
			});
			expect((await again.all()).length).toBe(10);
			expect(how).toEqual([expect.objectContaining({ from: 'hashes', entries: 10 })]);
			await again.close();
			await orbitdb.stop();
			// One hash set, the one OrbitDB's own Database makes (`<directory>/<address>/log/_index/`).
			const found = await readdir(join(directory, address, 'log'));
			expect(found.sort()).toEqual(['_heads', '_index']);
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});

	it('a failed open closes the hash set it made', async () => {
		const directory = await mkdtemp(join(tmpdir(), 'belege-index-'));
		try {
			// No identity: the log refuses, after the hash set was opened on disk.
			await expect(
				SealedDocuments({ indexBy: 'id' })({ ipfs: helia, address: 'failed-open', directory })
			).rejects.toThrow(/identity/i);
			// Still open, LevelDB would refuse a second handle on the same path
			// (its lock goes by the path as written, so as OrbitDB writes it).
			const again = await LevelStorage({ path: `${directory}/failed-open/log/_index/` });
			await again.close();
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});
});
