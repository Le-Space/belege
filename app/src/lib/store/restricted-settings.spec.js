// Settings that are not every member's (restricted-settings.js), against a
// real OrbitDB and Helia in memory: the books write them, and a member's
// device – holding every key its bundle carries, nothing more – opens the
// same databases from the same blocks. Made-up secrets only.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createHeliaLight } from 'helia';
import { withLibp2p } from '@helia/libp2p';
import { withBitswap } from '@helia/bitswap';
import {
	IPFSAccessController,
	Identities,
	KeyStore,
	MemoryStorage,
	createOrbitDB
} from '@orbitdb/core';
import * as dagCbor from '@ipld/dag-cbor';

import { createOfflineLibp2p } from '../network.js';
import {
	deriveBackupKey,
	deriveBridgeAuthBase,
	deriveDatabaseKey,
	deriveReplicationKey,
	deriveSealedDatabaseName
} from '../database-keys.js';
import { COLLECTIONS, openStore } from './repository.js';
import { getSetting, setSetting } from './settings.js';
import { BITCOIN_KEYS, keyForSync, lookAheadOf } from '../wallets/bitcoin-keys.js';
import { addWallet, loadWallets, removeWallet } from '../wallets/wallet-sync.js';
import {
	RESTRICTED_SETTINGS,
	RestrictedSettingError,
	restrictedSettingsKeys,
	tierOf
} from './restricted-settings.js';

const MAIL_SECRET = 'Wolkenfabrik-Postfach-Geheimnis-1';
const EXCHANGE_SECRET = 'Stromwerk-Boerse-Schluessel-2';
const ALEPH_KEY = 'ab'.repeat(32);
const BRIDGE_TOKEN = 'Bruecken-Token-3c9d';
const PEER_KEY = 'Knoten-Schluessel-4e1f';
/** Stands for a Bitcoin account key (#1203); made up. */
const ACCOUNT_KEY = 'zpub-Konto-Schluessel-5a2b';

/** A wallet whose key only the owner opens. */
const BOOKS_WALLET = {
	id: 'w1',
	chain: 'bitcoin',
	address: 'btc-0a1b2c3d',
	endpoints: {},
	addedAt: '2026-01-01T00:00:00Z',
	keyIn: /** @type {const} */ ('books')
};

/** @type {any} */ let helia;
/** @type {any[]} */ const orbitdbs = [];
/** @type {any[]} */ const stores = [];
const root = crypto.getRandomValues(new Uint8Array(32));
/** @type {Awaited<ReturnType<typeof openStore>>} */ let owner;
/** @type {Record<string, string>} */ let names;

// One access list on both sides, so both open the same addresses.
const anyWriter = IPFSAccessController({ write: ['*'] });

const memoryStorages = async () => ({
	headsStorage: await MemoryStorage(),
	indexStorage: await MemoryStorage()
});

/** @param {string} id */
async function newOrbitDB(id) {
	const keystore = await KeyStore({ storage: await MemoryStorage() });
	const identities = await Identities({ ipfs: helia, keystore });
	// @ts-expect-error `identities` is a documented option the bundled types omit
	const orbitdb = await createOrbitDB({ ipfs: helia, identities, id });
	orbitdbs.push(orbitdb);
	return orbitdb;
}

/**
 * The books as a member's device opens them: another OrbitDB on the same
 * blocks, the bundle's database and replication keys and the names – and the
 * settings keys of its role. `none` is a modified client that passes no
 * settings keys at all.
 *
 * @param {'bookkeeping' | 'bookkeeping-no-bridge' | 'reader' | 'none'} role
 */
async function openAsMember(role) {
	const keys = {
		database: await deriveDatabaseKey(root),
		replication: await deriveReplicationKey(root),
		...(role === 'bookkeeping' || role === 'bookkeeping-no-bridge'
			? { backup: await deriveBackupKey(root) }
			: {}),
		...(role === 'bookkeeping' ? { bridgeAuth: await deriveBridgeAuthBase(root) } : {})
	};
	const orbitdb = await newOrbitDB(`member-${role}-${stores.length}`);
	const store = await openStore({
		orbitdb,
		encryptionKey: keys.database,
		replicationKey: keys.replication,
		names,
		accessController: anyWriter,
		...(role === 'none'
			? {}
			: {
					settingsKeys: await restrictedSettingsKeys({
						backup: keys.backup ?? null,
						bridgeAuth: keys.bridgeAuth ?? null
					})
				}),
		openOptions: async () => ({ ...(await memoryStorages()), sync: false })
	});
	stores.push(store);
	// What the owner wrote, from the shared blocks.
	const ownerDb = owner.databases().settings;
	const memberDb = store.databases().settings;
	for (const hash of (await ownerDb.log.heads()).map((/** @type {any} */ e) => e.hash)) {
		const entry = await ownerDb.log.get(hash);
		await memberDb.log.joinEntry(entry);
	}
	return store;
}

/** Every value the member's settings show, opened as far as its keys go, as text. */
async function everythingVisible(/** @type {any} */ store) {
	const records = await store.settings.list({ includeDeleted: true });
	const raw = [];
	for await (const entry of store.databases().settings.log.iterator()) raw.push(entry.payload);
	return JSON.stringify(records) + JSON.stringify(raw);
}

beforeAll(async () => {
	helia = await withBitswap(
		withLibp2p(createHeliaLight({ codecs: [dagCbor] }), await createOfflineLibp2p())
	).start();
	const orbitdb = await newOrbitDB('owner');
	owner = await openStore({
		orbitdb,
		encryptionKey: await deriveDatabaseKey(root),
		replicationKey: await deriveReplicationKey(root),
		prfOutput: root,
		accessController: anyWriter,
		settingsKeys: await restrictedSettingsKeys({ root }),
		openOptions: memoryStorages
	});
	stores.push(owner);
	names = {};
	for (const c of COLLECTIONS) names[c] = await deriveSealedDatabaseName(root, c);

	await setSetting(owner.settings, 'bridge/hosted-settings', {
		config: { mail: { host: 'imap.example.com' } },
		secrets: { imap: MAIL_SECRET, kraken: EXCHANGE_SECRET },
		files: {}
	});
	await owner.settings.put({ key: 'backup/aleph-key', value: ALEPH_KEY });
	await setSetting(owner.settings, 'bridge', { peerId: '12D3KooWBridge', token: BRIDGE_TOKEN });
	await setSetting(owner.settings, 'bridge/hosted', { instance: 'x', peerKey: PEER_KEY });
	await setSetting(owner.settings, BITCOIN_KEYS, {
		'btc-0a1b2c3d': { key: ACCOUNT_KEY, type: 'p2wpkh' }
	});
	await setSetting(owner.settings, 'wallets', [BOOKS_WALLET]);
	await setSetting(owner.settings, 'datev', { consultant: 1234 });
});

afterAll(async () => {
	for (const s of stores.reverse()) await s?.close();
	for (const o of orbitdbs) await o?.stop();
	await helia?.stop();
});

describe('settings not every member gets', () => {
	it('the owner reads back what they wrote', async () => {
		expect((await getSetting(owner.settings, 'bridge/hosted-settings')).secrets.imap).toBe(
			MAIL_SECRET
		);
		expect(await getSetting(owner.settings, 'backup/aleph-key')).toBe(ALEPH_KEY);
		expect((await getSetting(owner.settings, 'bridge')).token).toBe(BRIDGE_TOKEN);
		expect((await getSetting(owner.settings, 'bridge/hosted')).peerKey).toBe(PEER_KEY);
	});

	it('a member’s device without settings keys – a modified client – opens none of them', async () => {
		const store = await openAsMember('none');
		const seen = await everythingVisible(store);
		for (const secret of [
			MAIL_SECRET,
			EXCHANGE_SECRET,
			ALEPH_KEY,
			BRIDGE_TOKEN,
			PEER_KEY,
			ACCOUNT_KEY
		]) {
			expect(seen).not.toContain(secret);
		}
		// What is every member's still is.
		expect(await getSetting(store.settings, 'datev')).toEqual({ consultant: 1234 });
	});

	it('a member who only reads opens no owner setting, no backup key, no bridge token', async () => {
		const store = await openAsMember('reader');
		const seen = await everythingVisible(store);
		for (const secret of [
			MAIL_SECRET,
			EXCHANGE_SECRET,
			ALEPH_KEY,
			BRIDGE_TOKEN,
			PEER_KEY,
			ACCOUNT_KEY
		]) {
			expect(seen).not.toContain(secret);
		}
		expect((await getSetting(store.settings, 'bridge/hosted-settings')).secrets).toEqual({});
		expect(await getSetting(store.settings, 'backup/aleph-key')).toBeNull();
		expect(await getSetting(store.settings, 'datev')).toEqual({ consultant: 1234 });
	});

	it('the bookkeeping opens the backup key it backs up with, and the bridge it may use – never the owner’s accounts', async () => {
		const store = await openAsMember('bookkeeping');
		const seen = await everythingVisible(store);
		for (const secret of [MAIL_SECRET, EXCHANGE_SECRET, PEER_KEY, ACCOUNT_KEY]) {
			expect(seen).not.toContain(secret);
		}
		expect((await getSetting(store.settings, 'bridge/hosted-settings')).secrets).toEqual({});
		expect(await getSetting(store.settings, 'backup/aleph-key')).toBe(ALEPH_KEY);
		expect((await getSetting(store.settings, 'bridge')).peerId).toBe('12D3KooWBridge');
	});

	it('the bookkeeping without the bridge tick opens the backup key, not the bridge’s token', async () => {
		const store = await openAsMember('bookkeeping-no-bridge');
		const seen = await everythingVisible(store);
		for (const secret of [MAIL_SECRET, EXCHANGE_SECRET, PEER_KEY, BRIDGE_TOKEN, ACCOUNT_KEY]) {
			expect(seen).not.toContain(secret);
		}
		expect(await getSetting(store.settings, 'backup/aleph-key')).toBe(ALEPH_KEY);
	});

	it('a member sees a Bitcoin wallet, not its key, and is told whose device reads it (#1203)', async () => {
		expect((await keyForSync(owner.settings, BOOKS_WALLET))?.key).toBe(ACCOUNT_KEY);
		const store = await openAsMember('bookkeeping');
		expect(await loadWallets(store.settings)).toEqual([BOOKS_WALLET]);
		await expect(keyForSync(store.settings, BOOKS_WALLET)).rejects.toMatchObject({
			code: 'WALLET_KEY_OWNER',
			message: expect.stringContaining('Gerät des Inhabers')
		});
		expect(await lookAheadOf(store.settings, BOOKS_WALLET.address)).toBeNull();
		// It writes no key, and takes neither the wallet nor its key away.
		const zpub =
			'zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs';
		await expect(
			addWallet(store.settings, { chain: 'bitcoin', accountKey: { key: zpub } })
		).rejects.toMatchObject({ code: 'WALLET_KEY_OWNER' });
		await expect(removeWallet(store.settings, 'w1')).rejects.toMatchObject({
			code: 'WALLET_KEY_OWNER'
		});
		expect(await loadWallets(store.settings)).toEqual([BOOKS_WALLET]);
	});

	it('names a tier for every setting that holds a secret', () => {
		expect(tierOf('bridge/hosted-settings')).toBe('owner');
		expect(tierOf('bridge/hosted')).toBe('owner');
		expect(tierOf('bridge/hosted-near')).toBe('owner');
		expect(tierOf('backup/aleph-key')).toBe('backup');
		expect(tierOf('bridge')).toBe('bridge');
		expect(tierOf('bridge/near-key')).toBe('owner');
		expect(tierOf(BITCOIN_KEYS)).toBe('owner');
		expect(tierOf('datev')).toBeNull();
		expect(tierOf('matching')).toBeNull();
		expect([...RESTRICTED_SETTINGS.keys()].sort()).toEqual([
			'backup/aleph-key',
			'bridge',
			'bridge/hosted',
			'bridge/hosted-near',
			'bridge/hosted-settings',
			'bridge/near-key',
			'wallets/bitcoin-keys'
		]);
	});

	it('a member still sees what is no secret of them: the bridge’s peer, the hosted VM, the integrations’ settings', async () => {
		const store = await openAsMember('reader');
		expect(await getSetting(store.settings, 'bridge')).toEqual({ peerId: '12D3KooWBridge' });
		expect(await getSetting(store.settings, 'bridge/hosted')).toEqual({ instance: 'x' });
		expect(await getSetting(store.settings, 'bridge/hosted-settings')).toEqual({
			config: { mail: { host: 'imap.example.com' } },
			secrets: {},
			files: {}
		});
	});

	it('a member’s device does not write a setting it cannot open, and a soft delete keeps the seal', async () => {
		const store = await openAsMember('bookkeeping');
		await expect(
			setSetting(store.settings, 'bridge/hosted-settings', { config: {}, secrets: {}, files: {} })
		).rejects.toBeInstanceOf(RestrictedSettingError);
		await expect(
			store.settings.put({ key: 'bridge/near-key', value: 'cd'.repeat(32) })
		).rejects.toBeInstanceOf(RestrictedSettingError);
		const [kept] = await store.settings.list({ where: (r) => r.key === 'bridge/hosted' });
		const gone = await store.settings.softDelete(kept.id);
		expect(gone.deleted).toBe(true);
		expect(JSON.stringify(gone)).not.toContain(PEER_KEY);
		// The bookkeeping writes the tiers it holds.
		await setSetting(store.settings, 'bridge', { peerId: '12D3KooWOther', token: 'neu' });
		expect((await getSetting(store.settings, 'bridge')).token).toBe('neu');
	});

	it('a sealed value cannot pose as another setting', async () => {
		const [aleph] = await owner.settings.list({ where: (r) => r.key === 'backup/aleph-key' });
		const raw = await owner.databases().settings.get(aleph.id);
		const store = await openAsMember('bookkeeping');
		// The backup tier's seal, restored under another key: it does not open there.
		const moved = await store.settings.restore(
			/** @type {any} */ ({
				id: '01KAAAAAAAAAAAAAAAAAAAAAAZ',
				key: 'bridge',
				value: null,
				sealed: raw.value.sealed
			})
		);
		expect(moved.value).toBeNull();
		expect(moved.locked).toBe('bridge');
	});
});

describe('settings written in the clear before', () => {
	it('are sealed when the owner’s device opens the books, and a member no longer finds them', async () => {
		const other = crypto.getRandomValues(new Uint8Array(32));
		/** @type {Record<string, any>} */
		const kept = {};
		const storagesOf = async (/** @type {string} */ name) =>
			(kept[name] ??= await memoryStorages());
		const open = async (/** @type {boolean} */ sealing) => {
			const store = await openStore({
				orbitdb: await newOrbitDB(`before-${sealing}`),
				encryptionKey: await deriveDatabaseKey(other),
				replicationKey: await deriveReplicationKey(other),
				prfOutput: other,
				accessController: anyWriter,
				...(sealing ? { settingsKeys: await restrictedSettingsKeys({ root: other }) } : {}),
				openOptions: async (/** @type {string} */ name) => ({
					...(await storagesOf(name)),
					sync: false
				})
			});
			stores.push(store);
			return store;
		};
		// As a build before the seal wrote them: plain records, through the collection alone.
		const before = await open(false);
		const plain = before.settings;
		const inner = /** @type {any} */ (before.databases().settings);
		await inner.put({
			id: '01KAAAAAAAAAAAAAAAAAAAAAAA',
			key: 'bridge/hosted-settings',
			value: { config: {}, secrets: { imap: MAIL_SECRET }, files: {} },
			deleted: false
		});
		await inner.put({
			id: '01KAAAAAAAAAAAAAAAAAAAAAAB',
			key: 'backup/aleph-key',
			value: ALEPH_KEY,
			deleted: true
		});
		expect(plain).toBeTruthy();
		await before.close();

		const after = await open(true);
		expect((await getSetting(after.settings, 'bridge/hosted-settings')).secrets.imap).toBe(
			MAIL_SECRET
		);
		/** @type {any[]} */
		const newest = (await after.databases().settings.all()).map((/** @type {any} */ e) => e.value);
		const text = JSON.stringify(newest);
		expect(text).not.toContain(MAIL_SECRET);
		expect(text).not.toContain(ALEPH_KEY);
		expect(newest.find((r) => r.key === 'bridge/hosted-settings').sealed.tier).toBe('owner');
	});
});
