// The store against a real OrbitDB and Helia, in Node, in memory.
//
// Proves that put/get/list/softDelete work with encryption switched on, and —
// because @orbitdb/core 4.0.0–4.0.2 silently dropped `encryption` for
// documents databases — that what lands in the blockstore is ciphertext, by
// reading the raw blocks back and looking for the plaintext.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createHeliaLight } from 'helia';
import { withLibp2p } from '@helia/libp2p';
import { withBitswap } from '@helia/bitswap';
import { Documents, Identities, KeyStore, MemoryStorage, createOrbitDB } from '@orbitdb/core';
import * as dagCbor from '@ipld/dag-cbor';

import { createOfflineLibp2p } from '../network.js';
import { deriveDatabaseKey, deriveReplicationKey } from '../database-keys.js';
import { payloadEncryption } from '../entry-encryption.js';
import { openStore } from './repository.js';
import { isUlid } from './ids.js';
import SealedDocuments from './sealed-documents.js';
import { readAcknowledgment, recordAcknowledgment } from '../acknowledgments.js';

const MARKER = 'Stadtwerke-Marker-7f3a9c';

/** @type {any} */ let helia;
/** @type {any} */ let orbitdb;
/** @type {Awaited<ReturnType<typeof openStore>>} */ let store;
const prfOutput = crypto.getRandomValues(new Uint8Array(32));

/** @type {Record<string, { headsStorage: any, indexStorage: any }>} */
const storagesByCollection = {};

// Heads and index in memory; entries go through the default IPFS block
// storage, so they land in Helia's (memory) blockstore exactly as in the app.
const memoryStorages = async () => ({
	headsStorage: await MemoryStorage(),
	indexStorage: await MemoryStorage()
});

/** Every block in Helia's blockstore, decoded as text. */
async function blockstoreText() {
	const decoder = new TextDecoder('utf-8', { fatal: false });
	let text = '';
	// interface-blockstore 7: `bytes` is an iterable of chunks.
	for await (const { bytes } of helia.blockstore.getAll()) {
		for await (const chunk of bytes) text += decoder.decode(chunk);
	}
	return text;
}

beforeAll(async () => {
	helia = await withBitswap(
		withLibp2p(createHeliaLight({ codecs: [dagCbor] }), await createOfflineLibp2p())
	).start();
	const keystore = await KeyStore({ storage: await MemoryStorage() });
	const identities = await Identities({ ipfs: helia, keystore });
	// @ts-expect-error `identities` is a documented option the bundled types omit
	orbitdb = await createOrbitDB({ ipfs: helia, identities, id: 'store-spec' });
	store = await openStore({
		orbitdb,
		encryptionKey: await deriveDatabaseKey(prfOutput),
		replicationKey: await deriveReplicationKey(prfOutput),
		prfOutput,
		openOptions: async (/** @type {string} */ name) =>
			(storagesByCollection[name] = await memoryStorages())
	});
});

afterAll(async () => {
	await store?.close();
	await orbitdb?.stop();
	await helia?.stop();
});

describe('store (real OrbitDB + Helia, sealed)', () => {
	it('puts a transaction and fills the common fields', async () => {
		const tx = await store.transactions.put({
			bookedOn: '2026-08-22',
			counterparty: MARKER,
			purpose: 'Abschlag August',
			amountCents: -5259
		});

		expect(isUlid(tx.id)).toBe(true);
		expect(tx.author).toBe(orbitdb.identity.id);
		expect(tx.deleted).toBe(false);
		expect(tx.createdAt).toBe(tx.updatedAt);
		expect(await store.transactions.get(tx.id)).toEqual(tx);
	});

	it('updates a record in place, keeping createdAt', async () => {
		const tx = await store.transactions.put({ bookedOn: '2026-08-01', amountCents: 100 });
		await new Promise((resolve) => setTimeout(resolve, 5));
		const updated = await store.transactions.put({ ...tx, amountCents: 250 });

		expect(updated.id).toBe(tx.id);
		expect(updated.createdAt).toBe(tx.createdAt);
		expect(updated.updatedAt > tx.updatedAt).toBe(true);
		expect((await store.transactions.list()).filter((r) => r.id === tx.id)).toHaveLength(1);
	});

	it('refuses money that is not integer cents', async () => {
		await expect(store.transactions.put({ amountCents: 52.59 })).rejects.toThrow(/cents/);
	});

	it('lists with a filter, newest first, and hides soft-deleted records', async () => {
		const a = await store.partners.put({ name: 'A GmbH' });
		const b = await store.partners.put({ name: 'B AG' });

		expect((await store.partners.list()).map((p) => p.id)).toEqual([b.id, a.id]);
		expect(await store.partners.list({ where: (p) => p.name === 'B AG' })).toHaveLength(1);

		const gone = await store.partners.softDelete(a.id);
		expect(gone.deleted).toBe(true);
		expect((await store.partners.list()).map((p) => p.id)).toEqual([b.id]);
		expect(await store.partners.list({ includeDeleted: true })).toHaveLength(2);
		expect((await store.partners.get(a.id))?.deleted).toBe(true);
	});

	it('tells subscribers about a write, and stops when unsubscribed', async () => {
		/** @type {string[]} */
		const seen = [];
		const off = store.receipts.onChange(({ collection }) => seen.push(collection));

		await store.receipts.put({ fileName: 'rechnung.pdf', amountCents: 1999 });
		await new Promise((resolve) => setTimeout(resolve, 50));
		off();
		await store.receipts.put({ fileName: 'noch-eine.pdf' });
		await new Promise((resolve) => setTimeout(resolve, 50));

		expect(seen).toEqual(['receipts']);
	});

	it('names the databases without the DID in them', () => {
		for (const collection of [store.transactions, store.receipts, store.partners]) {
			expect(collection.address).toMatch(/^\/orbitdb\//);
		}
		expect(store.transactions.address).not.toBe(store.receipts.address);
	});

	it('writes ciphertext to the blockstore, never the counterparty', async () => {
		// The marker went in with the first test. If it is readable in any block,
		// the entries are not sealed — which is what stock `Documents` does.
		const text = await blockstoreText();

		expect(text.length).toBeGreaterThan(0);
		expect(text).not.toContain(MARKER);
		expect(text).not.toContain('Abschlag August');
	});

	it('seals matches and questions like every other collection', async () => {
		const reason = 'Match-Marker-8d21';
		const m = await store.matches.put({
			transactionId: 'T',
			receiptId: 'R',
			score: 120,
			reasons: [reason],
			state: 'auto'
		});
		const q = await store.questions.put({
			kind: 'unsure-match',
			receiptId: 'R',
			candidates: [{ transactionId: 'Question-Marker-4a7e', score: 70, reasons: [] }],
			state: 'open',
			answer: null
		});
		expect((await store.matches.get(m.id))?.reasons).toEqual([reason]);
		expect((await store.questions.list()).map((x) => x.id)).toContain(q.id);
		expect(store.matches.address).not.toBe(store.questions.address);
		const text = await blockstoreText();
		expect(text).not.toContain(reason);
		expect(text).not.toContain('Question-Marker-4a7e');
	});

	it('seals an acknowledgment in the settings like every other record (#1053)', async () => {
		const { entry } = await recordAcknowledgment(store.settings, 'export', {
			month: '2026-10',
			app: 'v9.8.7-Ack-Marker'
		});
		expect((await readAcknowledgment(store.settings, 'export')).entries[0]).toEqual(entry);
		const text = await blockstoreText();
		expect(text).not.toContain('Ack-Marker');
		expect(text).not.toContain('ack/export');
	});

	it('the index: newest version per id, copies out, and a rebuild for what came from elsewhere', async () => {
		const db = await orbitdb.open('sealed-index-check', {
			type: SealedDocuments.type,
			Database: SealedDocuments({ indexBy: 'id' }),
			encryption: await payloadEncryption(await deriveDatabaseKey(prfOutput)),
			...(await memoryStorages())
		});
		// Written before the first read, then read: the index is built from the log.
		await db.put({ id: 'a', n: 1 });
		await db.put({ id: 'b', n: 1 });
		await db.put({ id: 'a', n: 2 });
		expect((await db.get('a'))?.value).toEqual({ id: 'a', n: 2 });
		expect((await db.all()).map((/** @type {any} */ d) => d.value)).toEqual([
			{ id: 'b', n: 1 },
			{ id: 'a', n: 2 }
		]);

		// Written after: kept up to date without walking the log again.
		await db.put({ id: 'b', n: 3 });
		await db.put({ id: 'c', n: 1 });
		expect((await db.all()).map((/** @type {any} */ d) => [d.key, d.value.n])).toEqual([
			['a', 2],
			['b', 3],
			['c', 1]
		]);
		const newestFirst = [];
		for await (const d of db.iterator({ amount: 2 })) newestFirst.push(d.key);
		expect(newestFirst).toEqual(['c', 'b']);
		expect(await db.query((/** @type {any} */ v) => v.n === 1)).toEqual([{ id: 'c', n: 1 }]);

		// Copies: changing what came out changes nothing inside.
		const got = await db.get('a');
		got.value.n = 99;
		(await db.all())[0].value.n = 98;
		expect((await db.get('a'))?.value.n).toBe(2);

		// A page's $state object is a Proxy: taken as the plain record it stands for.
		const proxied = new Proxy({ id: 'p', list: [1, 2], nested: { ok: true } }, {});
		await db.put(proxied);
		expect((await db.get('p'))?.value).toEqual({ id: 'p', list: [1, 2], nested: { ok: true } });
		await db.del('p');

		await db.del('c');
		expect(await db.get('c')).toBeUndefined();

		// An entry that did not come through put (as replication delivers it):
		// the next read walks the log again and sees it.
		const entry = await db.log.append({ op: 'PUT', key: 'd', value: { id: 'd', n: 1 } });
		db.events.emit('update', entry);
		expect((await db.get('d'))?.value).toEqual({ id: 'd', n: 1 });
		expect((await db.all()).map((/** @type {any} */ d) => d.key)).toEqual(['a', 'b', 'd']);
		await db.close();
	});

	it('stock Documents seals too (@orbitdb/core 4.0.3, orbitdb/orbitdb#1257)', async () => {
		// 4.0.0–4.0.2 dropped `encryption` for documents and wrote this marker in
		// plaintext. If it shows up again, an upgrade brought the bug back.
		const db = await orbitdb.open('upstream-documents-check', {
			type: 'documents',
			Database: Documents({ indexBy: 'id' }),
			encryption: await payloadEncryption(await deriveDatabaseKey(prfOutput)),
			...(await memoryStorages())
		});
		const marker = 'Upstream-Plaintext-Check-51c2';
		await db.put({ id: 'x', counterparty: marker });

		expect((await db.get('x'))?.value.counterparty).toBe(marker);
		expect(await blockstoreText()).not.toContain(marker);
		await db.close();
	});

	it('cannot be read with another passkey’s key', async () => {
		const tx = await store.transactions.put({ bookedOn: '2026-09-01', amountCents: 1 });
		// A second OrbitDB on the same blocks and the same heads — everything a
		// device holding a copy of the data has — but another passkey's key.
		const otherPrf = crypto.getRandomValues(new Uint8Array(32));
		const intruderOrbit = await createOrbitDB({
			ipfs: helia,
			// @ts-expect-error `identities` is a documented option the bundled types omit
			identities: await Identities({
				ipfs: helia,
				keystore: await KeyStore({ storage: await MemoryStorage() })
			}),
			id: 'intruder'
		});
		const intruder = await intruderOrbit.open(store.transactions.address, {
			Database: SealedDocuments({ indexBy: 'id' }),
			encryption: await payloadEncryption(await deriveDatabaseKey(otherPrf)),
			headsStorage: storagesByCollection.transactions.headsStorage,
			indexStorage: await MemoryStorage(),
			// Same libp2p node as the real store, which already serves this
			// address's heads protocol.
			sync: false
		});

		await expect(intruder.all()).rejects.toThrow(/decrypt/i);
		await intruder.close();

		// The right content key without the replication key opens nothing either:
		// the entry itself is sealed.
		const halfway = await intruderOrbit.open(store.transactions.address, {
			Database: SealedDocuments({ indexBy: 'id' }),
			encryption: await payloadEncryption(await deriveDatabaseKey(prfOutput)),
			headsStorage: storagesByCollection.transactions.headsStorage,
			indexStorage: await MemoryStorage(),
			sync: false
		});
		await expect(halfway.all()).rejects.toThrow();
		await intruderOrbit.stop();
		expect((await store.transactions.get(tx.id))?.amountCents).toBe(1);
	});
});
