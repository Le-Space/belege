// Changed on two devices at the same time: two OrbitDBs of one identity write
// apart and are joined, the real store over them – sealed, in Node. What a
// person decided is told when it was replaced, nothing else is. Made-up data.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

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
import { sealedEncryption } from '../entry-encryption.js';
import { applyFeeRule } from '../booking/fee-rule.js';
import { confirmBooking } from '../booking/actions.js';
import { runMatching } from '../matching/engine.js';
import { setNoReceipt } from '../matching/actions.js';
import { createCollection } from '../store/repository.js';
import SealedDocuments from '../store/sealed-documents.js';
import { openConflicts, settleConflict } from './settle.js';

/** @type {any} */ let helia;
/** @type {any} */ let identities;
/** @type {any} */ let encryption;
const SINCE = '2026-09-01T00:00:00.000Z';
const NAMES = /** @type {const} */ ([
	'transactions',
	'receipts',
	'matches',
	'questions',
	'settings',
	'accounts',
	'partners',
	'events'
]);
/** The made-up time of day, the same for every device; a test may turn it back. */
let clock = 0;
const now = () => new Date(Date.parse('2026-09-10T08:00:00Z') + clock++ * 1000);

beforeAll(async () => {
	helia = await withBitswap(
		withLibp2p(createHeliaLight({ codecs: [dagCbor] }), await createOfflineLibp2p())
	).start();
	identities = await Identities({
		ipfs: helia,
		keystore: await KeyStore({ storage: await MemoryStorage() })
	});
	const key = () => crypto.getRandomValues(new Uint8Array(32));
	encryption = await sealedEncryption(key(), key());
});
afterAll(async () => {
	await helia?.stop();
});

/** @type {string[]} writers whose entries do not count: members taken out */
let removed = [];

/** One device: a store over its own copy of the logs. @param {string} [id] its identity */
async function device(id = 'owner') {
	// @ts-expect-error `identities` is a documented option the bundled types omit
	const orbitdb = await createOrbitDB({ ipfs: helia, identities, id });
	/** @type {Record<string, any>} */
	const store = {};
	/** @type {Record<string, any>} */
	const dbs = {};
	for (const name of NAMES) {
		const db = await orbitdb.open(`conflicts-${run}-${name}`, {
			type: SealedDocuments.type,
			Database: SealedDocuments({ indexBy: 'id', forksSince: SINCE }),
			encryption,
			AccessController: IPFSAccessController({ write: ['*'] }),
			sync: false,
			headsStorage: await MemoryStorage(),
			indexStorage: await MemoryStorage()
		});
		// As books-access.js says it of a member taken out.
		db.access.admits = async (/** @type {any} */ entry) =>
			!removed.includes(String((await identities.getIdentity(entry.identity))?.id));
		dbs[name] = db;
		store[name] = createCollection(db, name, { author: orbitdb.identity.id, now });
	}
	return { store: /** @type {any} */ (store), dbs, did: String(orbitdb.identity.id) };
}

let run = 0;
/** @type {Awaited<ReturnType<typeof device>>} */ let mac;
/** @type {Awaited<ReturnType<typeof device>>} */ let phone;

/** What `from` has goes to `to`, as an exchange of heads brings it. */
async function send(/** @type {any} */ from, /** @type {any} */ to) {
	for (const name of NAMES) {
		for (const head of await from.dbs[name].log.heads()) {
			if (await to.dbs[name].log.joinEntry(head)) to.dbs[name].events.emit('update', head);
		}
	}
}
const meet = async (/** @type {any} */ a = mac, /** @type {any} */ b = phone) => {
	await send(a, b);
	await send(b, a);
	await send(a, b);
};
const entries = async (/** @type {any} */ d) => {
	let n = 0;
	for (const name of NAMES) n += (await d.dbs[name].log.values()).length;
	return n;
};
const conflicts = (/** @type {any} */ d, since = SINCE) => openConflicts(d.store, { since });
const settle = (/** @type {any} */ d, /** @type {any} */ c, /** @type {string} */ keep) =>
	settleConflict(d.store, c, keep, { since: SINCE, now });

const payment = {
	bookedOn: '2026-09-02',
	amountCents: -1234,
	currency: 'EUR',
	counterparty: 'Wolkenfabrik Hosting GmbH',
	purpose: 'Hosting'
};
/** @type {string} */ let id;

beforeEach(async () => {
	run++;
	clock = 0;
	removed = [];
	mac = await device();
	phone = await device();
	id = (await mac.store.transactions.put(payment)).id;
	await meet();
});

const book = (/** @type {any} */ d, /** @type {string} */ account) =>
	confirmBooking(d.store, id, { account }, { now });
const account = async (/** @type {any} */ d) =>
	(await d.store.transactions.get(id)).booking?.account ?? null;

describe('changed on two devices at the same time', () => {
	it('the same field: both devices tell the same conflict, with both versions', async () => {
		await book(mac, '4980');
		await book(phone, '4964');
		await meet();
		const [[here], [there]] = [await conflicts(mac), await conflicts(phone)];
		expect(here.key).toBe(there.key);
		expect(here.fields).toEqual(['booking']);
		expect(here.both).toBe(false);
		const shown = [here.current, ...here.others].map((s) => s.record.booking.account);
		expect(shown.sort()).toEqual(['4964', '4980']);
		expect(here.current.record.booking.account).toBe(await account(mac));
		expect(here.current.decided).toEqual(['booking']);
		expect(here.others[0].decided).toEqual(['booking']);
	});

	it('tells it also when the older change wins, by a device that wrote more', async () => {
		for (let i = 0; i < 4; i++) await phone.store.transactions.put({ ...payment, purpose: `${i}` });
		await book(phone, '4964');
		await book(mac, '4980'); // later by the time of day
		await meet();
		const [c] = await conflicts(mac);
		expect(c.current.record.booking.account).toBe('4964');
		expect(c.others[0].record.booking.account).toBe('4980');
		expect(c.others[0].at > c.current.at).toBe(true);
	});

	it('different fields: asked too, and both can be kept', async () => {
		await book(mac, '4980');
		await setNoReceipt(phone.store, id, 'Dauerauftrag');
		await meet();
		const [c] = await conflicts(mac);
		expect(c.fields).toEqual(['booking', 'noReceipt']);
		expect(c.both).toBe(true);
		await settle(mac, c, 'both');
		await meet();
		for (const d of [mac, phone]) {
			const tx = await d.store.transactions.get(id);
			expect(tx.booking.account).toBe('4980');
			expect(tx.noReceipt.reason).toBe('Dauerauftrag');
			expect(await conflicts(d)).toEqual([]);
		}
	});

	it('does not offer both where they contradict each other', async () => {
		await setNoReceipt(mac.store, id, 'Dauerauftrag');
		await phone.store.transactions.put({ id, loan: { lenderId: 'l1' } });
		await meet();
		const [c] = await conflicts(mac);
		expect(c.fields).toEqual(['noReceipt', 'loan']);
		expect(c.both).toBe(false);
		await expect(settle(mac, c, 'both')).rejects.toThrow();
	});

	it('one after the other, or the same on both: nothing to say', async () => {
		await book(mac, '4980');
		await meet();
		await book(phone, '4964');
		await meet();
		expect(await conflicts(mac)).toEqual([]);
		await book(mac, '4980');
		await book(phone, '4980');
		await meet();
		expect(await conflicts(mac)).toEqual([]);
		expect(await conflicts(phone)).toEqual([]);
	});

	it('another record written at the same time is no conflict', async () => {
		await book(mac, '4980');
		await phone.store.transactions.put({ ...payment, purpose: 'Domain' });
		await meet();
		expect(await conflicts(mac)).toEqual([]);
	});

	it('a booking deleted on one device and decided on the other', async () => {
		await book(mac, '4980');
		await phone.store.transactions.softDelete(id);
		await meet();
		const [c] = await conflicts(mac);
		expect(c.fields).toEqual(['booking', 'deleted']);
		expect(c.both).toBe(false);
		const alive = [c.current, ...c.others].find((s) => !s.record.deleted);
		await settle(mac, c, alive === c.current ? 'current' : String(alive?.hash));
		expect((await mac.store.transactions.get(id)).deleted).toBe(false);
		expect(await account(mac)).toBe('4980');
	});
});

describe('automatic writes', () => {
	const rate = { rate: '1.1', currency: 'USD' };

	it('that replaced a person’s decision are told', async () => {
		await book(mac, '4980');
		for (let i = 0; i < 3; i++) await phone.store.transactions.put({ id, fx: { ...rate, i } });
		await meet();
		const [c] = await conflicts(mac);
		expect(c.current.decided).toEqual([]);
		expect(c.both).toBe(false);
		expect(await account(mac)).toBe(null);
		await settle(mac, c, c.others[0].hash);
		const tx = await mac.store.transactions.get(id);
		expect(tx.booking.account).toBe('4980');
		// What the run wrote stays.
		expect(tx.fx.i).toBe(2);
		expect(await conflicts(mac)).toEqual([]);
	});

	it('that a person’s decision replaced are not', async () => {
		for (let i = 0; i < 3; i++) await mac.store.transactions.put({ ...payment, purpose: `${i}` });
		await book(mac, '4980');
		await phone.store.transactions.put({ id, fx: rate });
		await meet();
		expect(await account(phone)).toBe('4980');
		expect(await conflicts(phone)).toEqual([]);
	});

	it('on both devices are not', async () => {
		await mac.store.transactions.put({ id, receiptId: 'r1' });
		await phone.store.transactions.put({
			id,
			booking: { account: '4970', taxKey: '', confirmedAt: now().toISOString(), via: 'rule' }
		});
		await meet();
		expect(await conflicts(mac)).toEqual([]);
	});

	it('after the two met settle nothing', async () => {
		await book(mac, '4980');
		await book(phone, '4964');
		await meet();
		await mac.store.transactions.put({ id, fx: rate });
		await meet();
		const [c] = await conflicts(phone);
		expect(c.fields).toEqual(['booking']);
		// Who and when are of the decision, not of the run after it.
		expect(c.current.decided).toEqual(['booking']);
	});
});

describe('settling', () => {
	const collide = async () => {
		await book(mac, '4980');
		await book(phone, '4964');
		await meet();
		return (await conflicts(mac))[0];
	};

	for (const keep of ['current', 'other']) {
		it(`keeps the ${keep} version on every device, as a version of its own`, async () => {
			const c = await collide();
			const side = keep === 'current' ? c.current : c.others[0];
			const before = (await mac.dbs.transactions.log.values()).length;
			await settle(mac, c, keep === 'current' ? 'current' : side.hash);
			expect((await mac.dbs.transactions.log.values()).length).toBe(before + 1);
			await meet();
			for (const d of [mac, phone]) {
				expect(await account(d)).toBe(side.record.booking.account);
				expect(await conflicts(d)).toEqual([]);
				// The replaced versions are still in the log.
				expect(await d.dbs.transactions.log.get(c.others[0].hash)).toBeTruthy();
			}
			const events = await mac.store.events.list();
			expect(events.filter((/** @type {any} */ e) => e.action === 'conflict-settled')).toHaveLength(
				1
			);
			// A later change goes on as ever, and carries nothing back.
			await book(phone, '4970');
			await meet();
			expect(await conflicts(mac)).toEqual([]);
		});
	}

	it('on both devices at once: the same choice is settled, another is asked again', async () => {
		const c = await collide();
		const [theirs] = await conflicts(phone);
		await settle(mac, c, c.others[0].hash);
		await settle(phone, theirs, theirs.others[0].hash);
		await meet();
		expect(await conflicts(mac)).toEqual([]);
		expect(await conflicts(phone)).toEqual([]);

		await book(mac, '4970');
		await book(phone, '4960');
		await meet();
		const [again] = await conflicts(mac);
		const [same] = await conflicts(phone);
		await settle(mac, again, 'current');
		await settle(phone, same, same.others[0].hash);
		await meet();
		const [open] = await conflicts(mac);
		expect(open.fields).toEqual(['booking']);
		await settle(mac, open, 'current');
		await meet();
		expect(await conflicts(phone)).toEqual([]);
	});

	it('refuses what is no longer what was shown', async () => {
		const c = await collide();
		const tablet = await device();
		await send(mac, tablet);
		await book(phone, '4970');
		await meet();
		await expect(settle(mac, c, 'current')).rejects.toThrow();
	});
});

describe('who and since when', () => {
	it('leaves a member taken out out of it, though their entries link the log', async () => {
		const member = await device('member');
		await send(mac, member);
		await book(mac, '4980');
		await book(member, '4964');
		await meet(mac, member);
		const [c] = await conflicts(mac);
		expect([c.current, ...c.others].map((s) => s.author)).toContain(member.did);
		removed = [member.did];
		const fresh = await device();
		await send(mac, fresh);
		expect(await conflicts(fresh)).toEqual([]);
		expect(await account(fresh)).toBe('4980');
	});

	it('asks nobody about versions from before the cut-off', async () => {
		await book(mac, '4980');
		await book(phone, '4964');
		await meet();
		expect(await conflicts(mac, '2026-10-01T00:00:00.000Z')).toEqual([]);
	});
});

describe('two online devices come to rest', () => {
	it('with an open conflict, telling it and running the matching writes nothing', async () => {
		await book(mac, '4980');
		await book(phone, '4964');
		await meet();
		for (const d of [mac, phone]) {
			await runMatching({ store: d.store, now: now() });
			await applyFeeRule(d.store);
		}
		await meet();
		const before = [await entries(mac), await entries(phone)];
		expect(before[0]).toBe(before[1]);
		for (let round = 0; round < 3; round++) {
			for (const d of [mac, phone]) {
				expect(await conflicts(d)).toHaveLength(1);
				await runMatching({ store: d.store, now: now() });
				await applyFeeRule(d.store);
			}
			await meet();
		}
		expect([await entries(mac), await entries(phone)]).toEqual(before);
	});
});
