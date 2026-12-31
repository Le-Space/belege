// A member's device whose write right arrives late in one collection (#612):
// two devices with identities of their own, the member's copy of one access
// list held back. Names and amounts are made up.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createLibp2p } from 'libp2p';
import { memory } from '@libp2p/memory';
import { noise } from '@chainsafe/libp2p-noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { identify } from '@libp2p/identify';
import { gossipsub } from '@libp2p/gossipsub';
import { createHeliaLight } from 'helia';
import { withLibp2p } from '@helia/libp2p';
import { withBitswap } from '@helia/bitswap';
import { Identities, KeyStore, MemoryStorage, createOrbitDB } from '@orbitdb/core';
import * as dagCbor from '@ipld/dag-cbor';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { importCamtStatements } from '../bank/import.js';
import { sealedEncryption } from '../entry-encryption.js';
import { booksAccessController, sealAccessLists } from './books-access.js';
import { COLLECTIONS, openStore } from './repository.js';
import { WriteAccessPendingError, holdWrites, watchWriteAccess } from './write-access.js';

/** @param {string} name */
async function device(name) {
	const libp2p = await createLibp2p({
		addresses: { listen: [`/memory/${name}-${Math.random().toString(36).slice(2)}`] },
		transports: [memory()],
		connectionEncrypters: [noise()],
		streamMuxers: [yamux()],
		services: {
			identify: identify(),
			pubsub: gossipsub({ emitSelf: false, allowPublishToZeroTopicPeers: true })
		}
	});
	const helia = await withBitswap(
		withLibp2p(createHeliaLight({ codecs: [dagCbor] }), libp2p)
	).start();
	const keystore = await KeyStore({ storage: await MemoryStorage() });
	const identities = await Identities({ ipfs: helia, keystore });
	const directory = await mkdtemp(join(tmpdir(), `belege-two-devices-${name}-`));
	const orbitdb = await createOrbitDB({
		ipfs: helia,
		// @ts-expect-error `identities` is a documented option the bundled types omit
		identities,
		id: name,
		directory
	});
	return {
		libp2p,
		orbitdb,
		async stop() {
			await orbitdb.stop();
			await helia.stop();
			await rm(directory, { recursive: true, force: true });
		}
	};
}

/** @param {() => boolean | Promise<boolean>} ok @param {string} what */
async function until(ok, what, ms = 15_000) {
	const end = Date.now() + ms;
	while (!(await ok())) {
		if (Date.now() > end) throw new Error(`timed out: ${what}`);
		await new Promise((r) => setTimeout(r, 50));
	}
}

const statements = /** @type {any} */ ([
	{
		account: { iban: 'DE00000000000000002222', currency: 'EUR', name: 'Konto B' },
		skipped: 0,
		transactions: [
			{
				sourceId: 'T-1',
				date: '2026-10-03',
				amountCents: -5678,
				counterpartyName: 'Stromwerk Test AG',
				purpose: 'Strom Oktober'
			}
		]
	}
]);

/** @type {(() => Promise<void>)[]} */
let cleanups = [];
afterEach(async () => {
	for (const c of cleanups.reverse()) await c();
	cleanups = [];
	sealAccessLists(null);
	vi.restoreAllMocks();
});

/**
 * The owner's books with one payment and the member admitted, open on both
 * devices and connected.
 *
 * @param {string} late the collection whose access list is held back on the member's device
 * @param {{ grant?: boolean, breakOnce?: string }} [options] `breakOnce`: the first exchange of this
 *   collection's access list is lost on the member's device
 */
async function books(late, { grant = true, breakOnce = '' } = {}) {
	const encryptionKey = crypto.getRandomValues(new Uint8Array(32));
	const replicationKey = crypto.getRandomValues(new Uint8Array(32));
	sealAccessLists(await sealedEncryption(encryptionKey, replicationKey));
	const o = await device('owner');
	cleanups.push(o.stop);
	const m = await device('member');
	cleanups.push(m.stop);
	const writer = m.orbitdb.identity.id;
	const shared = {
		encryptionKey,
		replicationKey,
		names: Object.fromEntries(COLLECTIONS.map((c) => [c, `write-access-${c}`])),
		accessController: booksAccessController(o.orbitdb.identity.id)
	};
	const owner = await openStore({ orbitdb: o.orbitdb, ...shared });
	cleanups.push(owner.close);
	if (grant) {
		for (const db of Object.values(owner.databases())) await db.access.grant('write', writer);
	}
	await owner.transactions.put({ counterparty: 'Wolkenfabrik Hosting GmbH', amountCents: -1234 });

	let release = () => {};
	const gate = new Promise((open) => (release = () => open(undefined)));
	let lost = 0;
	const member = await openStore({
		orbitdb: m.orbitdb,
		...shared,
		onOpened(name, db) {
			const { log } = db.access.listDatabase();
			const join = log.joinEntry;
			if (name === late) {
				log.joinEntry = async (/** @type {any} */ entry) => {
					await gate;
					return join(entry);
				};
			}
			if (name === breakOnce) {
				log.joinEntry = async (/** @type {any} */ entry) => {
					if (!lost++) throw new Error('the stream was reset');
					return join(entry);
				};
			}
		}
	});
	cleanups.push(member.close);
	cleanups.push(async () => release());
	const access = await watchWriteAccess(member.databases(), writer);
	await m.libp2p.dial(o.libp2p.getMultiaddrs()[0]);
	await until(async () => (await member.transactions.list()).length === 1, 'the owner’s payment');
	return { owner, member, access, writer, release };
}

/** What the member's books hold. @param {any} store */
const held = async (store) => ({
	accounts: (await store.accounts.list()).length,
	payments: (await store.transactions.list()).length,
	history: (await store.events.list()).length
});

describe('a write right that arrives collection by collection', () => {
	// What the lists alone do: why nothing may be written before all are here.
	it.each([
		['accounts', { accounts: 0, payments: 1, history: 0 }],
		['transactions', { accounts: 1, payments: 1, history: 0 }],
		['events', { accounts: 1, payments: 2, history: 0 }]
	])(
		'without waiting, an import before the one for %s leaves the books in part',
		async (late, left) => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			const { member, access, release } = await books(late);
			await until(() => access.missing().join() === late, 'every other list');

			const first = importCamtStatements(member, statements);
			// Without the history the import says it went well: its entry is only logged.
			if (late === 'events') await first;
			else await expect(first).rejects.toThrow('not allowed to write');
			expect(await held(member)).toEqual(left);

			release();
			await until(() => access.arrived(), 'the last list');
			await importCamtStatements(member, statements);
			expect(await held(member)).toEqual({ accounts: 1, payments: 2, history: 1 });
		},
		60_000
	);

	it.each(['accounts', 'transactions', 'events'])(
		'held until all are here: nothing written while %s is missing, everything after',
		async (late) => {
			const { owner, member, access, release } = await books(late);
			holdWrites(member, COLLECTIONS, access, () => 'Write access is still arriving.');
			await until(() => access.missing().join() === late, 'every other list');
			let arrived = 0;
			access.onArrived(() => arrived++);

			// Reading works, and shows the owner's payment.
			expect(await held(member)).toEqual({ accounts: 0, payments: 1, history: 0 });
			const refused = await importCamtStatements(member, statements).catch((e) => e);
			expect(refused).toBeInstanceOf(WriteAccessPendingError);
			expect(refused.message).toBe('Write access is still arriving.');
			const [payment] = await member.transactions.list();
			await expect(member.transactions.softDelete(payment.id)).rejects.toThrow('arriving');
			expect(await held(member)).toEqual({ accounts: 0, payments: 1, history: 0 });
			expect(arrived).toBe(0);

			// By itself, once the last list is here – and only what is asked for then.
			release();
			await until(() => arrived === 1, 'told that it may write');
			expect(await held(member)).toEqual({ accounts: 0, payments: 1, history: 0 });
			await importCamtStatements(member, statements);
			expect(await held(member)).toEqual({ accounts: 1, payments: 2, history: 1 });
			await until(async () => (await held(owner)).payments === 2, 'the owner has it');
		},
		60_000
	);

	it('a member taken out gets the lists’ own refusal, not the word that it is on its way', async () => {
		const { owner, member, access, writer } = await books('');
		holdWrites(member, COLLECTIONS, access);
		await until(() => access.arrived(), 'every list');
		for (const db of Object.values(owner.databases())) await db.access.removeWriter(writer, []);
		await until(
			async () => (await member.databases().accounts.access.removedWriters()).includes(writer),
			'the removal'
		);
		await expect(member.accounts.put({ name: 'Konto B' })).rejects.toThrow('not allowed to write');
		// Opened again: nothing is waited for.
		expect((await watchWriteAccess(member.databases(), writer)).arrived()).toBe(true);
	}, 60_000);

	it('someone no list names never may', async () => {
		const { member, access } = await books('', { grant: false });
		holdWrites(member, COLLECTIONS, access);
		expect(await access.check()).toBe(false);
		expect(access.missing()).toEqual([...COLLECTIONS]);
		await expect(member.accounts.put({ name: 'Konto B' })).rejects.toThrow(WriteAccessPendingError);
	}, 60_000);

	it('an access list whose exchange was lost is asked for again', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { access } = await books('', { breakOnce: 'accounts' });
		await until(() => access.arrived(), 'the list, after a second exchange');
	}, 60_000);

	it('a resync covers the access lists, unless told not to', async () => {
		const { member } = await books('');
		const list = member.databases().accounts.access.listDatabase();
		const start = vi.spyOn(list.sync, 'start');
		await member.resync({ lists: false });
		expect(start).not.toHaveBeenCalled();
		await member.resync();
		expect(start).toHaveBeenCalledOnce();
	}, 60_000);
});
