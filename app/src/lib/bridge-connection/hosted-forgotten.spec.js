// A hosted VM Aleph has forgotten while the books still record it as running
// (#1036): stopping it sends no second FORGET, a refused one ends the same
// way, and the card's check on load records it as stopped at the FORGET's
// time. A mocked Aleph; every hash and address is made up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setNetworkPause } from '$lib/network-pause.js';
import { VM_SETTING, usage } from '$lib/integrations/hosted-vm.js';
import * as aleph from './hosted-aleph.js';

const API = 'https://api.example.com';
const OWNER = '0x' + '1'.repeat(40);
const VM = 'a'.repeat(64);
const OTHER_VM = 'b'.repeat(64);
const FORGET = 'f'.repeat(64);
const CRN = 'e'.repeat(64);
/** The FORGET from another device, a day after the start. */
const FORGOTTEN_AT = Date.parse('2026-01-02T10:00:00.000Z') / 1000;
const STARTED = '2026-01-01T10:00:00.000Z';

/** @type {Map<string, any>} */
const settings = new Map();
vi.mock('$lib/store/settings.js', () => ({
	getSetting: async (/** @type {any} */ _db, /** @type {string} */ key) =>
		settings.get(key) ?? null,
	setSetting: async (/** @type {any} */ _db, /** @type {string} */ key, /** @type {any} */ v) => {
		settings.set(key, v);
	}
}));
vi.mock('$lib/backup/keeper.js', () => ({
	alephEndpoints: () => ({ apiHost: API }),
	ensureBackupKey: async () => new Uint8Array(32).fill(7)
}));
vi.mock('$lib/backup/aleph-signer.js', () => ({
	alephAddressOf: () => OWNER,
	alephSign: async () => '0x' + '0'.repeat(130)
}));

/** What the mocked Aleph says of each message, and what it does with a POST. */
/** @type {Record<string, any>} */
let said;
/** @type {(message: any) => Response} */
let onPost;
/** @type {Array<{ method: string, url: string, body?: any }>} */
let asked;
const removeDevice = vi.fn(async () => {});

const context = /** @type {any} */ ({
	session: { online: true, store: { settings: {} }, relays: [], peerId: 'peer' },
	app: { member: false },
	deviceSync: { removeDevice },
	bridgeConsumer: {},
	keptHostedSettings: async () => ({})
});

const json = (/** @type {number} */ status, /** @type {any} */ body) =>
	new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** @type {Map<string, string>} */
let stored;

beforeEach(() => {
	// The network pause is kept in localStorage (network-pause.js).
	stored = new Map();
	/** @type {any} */ (globalThis).localStorage = {
		getItem: (/** @type {string} */ k) => stored.get(k) ?? null,
		setItem: (/** @type {string} */ k, /** @type {string} */ v) => stored.set(k, String(v)),
		removeItem: (/** @type {string} */ k) => stored.delete(k)
	};
	settings.clear();
	settings.set(VM_SETTING, {
		instance: VM,
		crn: CRN,
		nodeUrl: 'https://node.example.com',
		payer: OWNER,
		paidBy: 'books',
		startedAt: STARTED,
		creditsPerHour: 100
	});
	settings.set('bridge/hosted', {
		instance: VM,
		host: 'vm.example.com',
		peerId: 'bridge-peer',
		measurement: '11'.repeat(48),
		attestedAt: STARTED
	});
	said = {};
	onPost = () => json(200, { message_status: 'processed' });
	asked = [];
	removeDevice.mockClear();
	vi.stubGlobal(
		'fetch',
		vi.fn(async (/** @type {string} */ url, /** @type {any} */ init = {}) => {
			const method = init.method ?? 'GET';
			const body = init.body ? JSON.parse(init.body) : undefined;
			asked.push({ method, url, body });
			if (method === 'POST' && url === `${API}/api/v0/messages`) {
				return onPost(body.message);
			}
			const hash = /\/api\/v0\/messages\/([0-9a-f]{64})$/.exec(url)?.[1];
			if (method === 'GET' && hash) {
				const s = typeof said[hash] === 'function' ? said[hash]() : said[hash];
				return s ? json(200, s) : json(404, { error: 'not found' });
			}
			return json(404, {});
		})
	);
	aleph.bindSession(context);
	setNetworkPause(null);
});
afterEach(() => {
	vi.unstubAllGlobals();
	setNetworkPause(null);
	delete (/** @type {any} */ (globalThis).localStorage);
});

const forgottenVm = () => ({ status: 'forgotten', item_hash: VM, forgotten_by: [FORGET] });
const forgetMessage = {
	status: 'processed',
	item_hash: FORGET,
	message: { type: 'FORGET', item_hash: FORGET, time: FORGOTTEN_AT }
};
const posts = () => asked.filter((a) => a.method === 'POST');

describe('stopping a VM Aleph has forgotten already', () => {
	it('sends no FORGET and records the stop at the FORGET’s time', async () => {
		said[VM] = forgottenVm();
		said[FORGET] = forgetMessage;
		const done = await aleph.stopHostedBridge();
		expect(done).toEqual({ stoppedAt: new Date(FORGOTTEN_AT * 1000).toISOString(), already: true });
		expect(posts()).toEqual([]);
		expect(settings.get(VM_SETTING).stoppedAt).toBe(done.stoppedAt);
		expect(removeDevice).toHaveBeenCalledWith('bridge-peer');
		// A second "Stoppen" has nothing to stop.
		await expect(aleph.stopHostedBridge()).rejects.toThrow();
	});

	it('also for a VM of the list that these books did not record', async () => {
		said[OTHER_VM] = { ...forgottenVm(), item_hash: OTHER_VM };
		said[FORGET] = forgetMessage;
		const done = await aleph.stopHostedInstance(OTHER_VM);
		expect(done.already).toBe(true);
		expect(posts()).toEqual([]);
	});

	it('sends the FORGET for one Aleph still holds', async () => {
		said[VM] = { status: 'processed', item_hash: VM, message: { type: 'INSTANCE' } };
		const done = await aleph.stopHostedBridge();
		expect(done.already).toBe(false);
		expect(posts()).toHaveLength(1);
		expect(posts()[0].body.message.type).toBe('FORGET');
		expect(settings.get(VM_SETTING).stoppedAt).toBe(done.stoppedAt);
	});
});

describe('a FORGET Aleph refuses', () => {
	it('because the VM is forgotten meanwhile: stopped all the same, at the FORGET’s time', async () => {
		let forgotten = false;
		said[VM] = () =>
			forgotten ? forgottenVm() : { status: 'processed', item_hash: VM, message: {} };
		said[FORGET] = forgetMessage;
		onPost = () => {
			// Another device's FORGET got there first.
			forgotten = true;
			return json(200, { message_status: 'rejected' });
		};
		const done = await aleph.stopHostedBridge();
		expect(posts()).toHaveLength(1);
		expect(done).toEqual({ stoppedAt: new Date(FORGOTTEN_AT * 1000).toISOString(), already: true });
		expect(settings.get(VM_SETTING).stoppedAt).toBe(done.stoppedAt);
	});

	it('for another reason: the error stands and the VM stays recorded as running', async () => {
		said[VM] = { status: 'processed', item_hash: VM, message: {} };
		onPost = () => json(200, { message_status: 'rejected' });
		await expect(aleph.stopHostedBridge()).rejects.toThrow(/refused the FORGET/);
		expect(settings.get(VM_SETTING).stoppedAt).toBeUndefined();
	});
});

describe('the card’s check on load', () => {
	it('records a VM Aleph has forgotten as stopped, and its bridge leaves the devices', async () => {
		said[VM] = forgottenVm();
		said[FORGET] = forgetMessage;
		const r = await aleph.reconcileHostedVm();
		expect(r.state).toBe('forgotten');
		const at = new Date(FORGOTTEN_AT * 1000).toISOString();
		expect(r.record.stoppedAt).toBe(at);
		expect(settings.get(VM_SETTING).stoppedAt).toBe(at);
		expect(removeDevice).toHaveBeenCalledWith('bridge-peer');
		expect(posts()).toEqual([]);
		// Runtime and credits from the start to the FORGET, not to now: a day.
		const used = usage(r.record, Date.parse(r.record.stoppedAt));
		expect(used).toEqual({ hours: 24, credits: 2400 });
	});

	it('the VM’s own FORGET (#1059): stopped by itself, when Aleph received it, not when it was signed', async () => {
		said[VM] = forgottenVm();
		const received = '2026-01-03T08:15:00.000Z';
		said[FORGET] = {
			status: 'processed',
			item_hash: FORGET,
			reception_time: received,
			message: {
				type: 'FORGET',
				item_hash: FORGET,
				sender: OWNER,
				// Signed at the unlock, a day before it was sent.
				time: FORGOTTEN_AT,
				content: { hashes: [VM], reason: 'belege: hosted bridge stopped itself' }
			}
		};
		const r = await aleph.reconcileHostedVm();
		expect(r.state).toBe('forgotten');
		expect(r.record.stoppedAt).toBe(received);
		expect(r.record.stoppedItself).toBe(true);
		expect(settings.get(VM_SETTING)).toMatchObject({ stoppedAt: received, stoppedItself: true });
		expect(removeDevice).toHaveBeenCalledWith('bridge-peer');
		expect(posts()).toEqual([]);
	});

	it('leaves a VM Aleph holds as it is: one question', async () => {
		said[VM] = { status: 'processed', item_hash: VM, message: {} };
		const r = await aleph.reconcileHostedVm();
		expect(r.state).toBe('running');
		expect(settings.get(VM_SETTING).stoppedAt).toBeUndefined();
		expect(asked).toHaveLength(1);
	});

	it('says when Aleph does not answer, and changes nothing', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => {
				throw new TypeError('fetch failed');
			})
		);
		const r = await aleph.reconcileHostedVm();
		expect(r.state).toBe('unreachable');
		expect(settings.get(VM_SETTING).stoppedAt).toBeUndefined();
	});

	it('asks nobody while the network is paused', async () => {
		setNetworkPause({ ucep: false });
		const r = await aleph.reconcileHostedVm();
		expect(r.state).toBe('unasked');
		expect(asked).toEqual([]);
	});

	it('asks nothing for a VM recorded as stopped', async () => {
		settings.set(VM_SETTING, { ...settings.get(VM_SETTING), stoppedAt: STARTED });
		expect((await aleph.reconcileHostedVm()).state).toBe('stopped');
		expect(asked).toEqual([]);
	});
});

describe('a start Aleph never confirmed to the books (#1071)', () => {
	const requestedAt = '2026-01-01T09:59:00.000Z';
	beforeEach(() => {
		const record = { ...settings.get(VM_SETTING), requestedAt };
		delete record.startedAt;
		settings.set(VM_SETTING, record);
		settings.delete('bridge/hosted');
	});

	it('Aleph processed it meanwhile: recorded as running, one question', async () => {
		said[VM] = { status: 'processed', item_hash: VM, message: {} };
		const r = await aleph.reconcileHostedVm();
		expect(r.state).toBe('running');
		expect(settings.get(VM_SETTING)).toMatchObject({ startedAt: requestedAt });
		expect(settings.get(VM_SETTING).stoppedAt).toBeUndefined();
		expect(asked).toHaveLength(1);
	});

	it('Aleph refused it: recorded as not started, no hours counted', async () => {
		said[VM] = { status: 'rejected', item_hash: VM };
		const r = await aleph.reconcileHostedVm();
		expect(r.state).toBe('not-started');
		expect(settings.get(VM_SETTING)).toMatchObject({ notStarted: 'refused' });
		expect(usage(r.record, Date.parse(r.record.stoppedAt))).toBeNull();
		expect(posts()).toEqual([]);
	});

	it('Aleph does not know it yet: still requested; long after: not started', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		try {
			vi.setSystemTime(Date.parse(requestedAt) + 60_000);
			expect((await aleph.reconcileHostedVm()).state).toBe('requested');
			expect(settings.get(VM_SETTING).stoppedAt).toBeUndefined();
			vi.setSystemTime(Date.parse(requestedAt) + 60 * 60_000);
			const r = await aleph.reconcileHostedVm();
			expect(r.state).toBe('not-started');
			expect(settings.get(VM_SETTING)).toMatchObject({ notStarted: 'unknown' });
		} finally {
			vi.useRealTimers();
		}
	});

	it('Aleph does not answer: nothing is decided', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => json(500, {}))
		);
		expect((await aleph.reconcileHostedVm()).state).toBe('unreachable');
		expect(settings.get(VM_SETTING)).toMatchObject({ requestedAt });
		expect(settings.get(VM_SETTING).stoppedAt).toBeUndefined();
	});

	it('"Stoppen" discards a request Aleph does not know, without a FORGET', async () => {
		const done = await aleph.stopHostedBridge();
		expect(done).toMatchObject({ already: false, notStarted: true });
		expect(posts()).toEqual([]);
		expect(settings.get(VM_SETTING)).toMatchObject({ notStarted: 'discarded' });
	});

	it('"Stoppen" forgets one Aleph processed meanwhile', async () => {
		said[VM] = { status: 'processed', item_hash: VM, message: {} };
		const done = await aleph.stopHostedBridge();
		expect(done.notStarted).toBeUndefined();
		expect(posts()).toHaveLength(1);
		expect(posts()[0].body.message.type).toBe('FORGET');
		expect(settings.get(VM_SETTING).stoppedAt).toBe(done.stoppedAt);
	});

	it('"Stoppen" decides nothing while Aleph does not answer', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => json(500, {}))
		);
		await expect(aleph.stopHostedBridge()).rejects.toThrow();
		expect(settings.get(VM_SETTING).stoppedAt).toBeUndefined();
	});
});

describe('a VM Aleph does not hold, without a FORGET (#1070)', () => {
	it('unknown to Aleph, rejected or removed is not "running": said as gone, nothing recorded', async () => {
		for (const status of [null, 'rejected', 'removing', 'removed']) {
			said[VM] = status ? { status, item_hash: VM } : undefined;
			const r = await aleph.reconcileHostedVm();
			expect(r.state).toBe('gone');
			expect(settings.get(VM_SETTING).stoppedAt).toBeUndefined();
			expect(removeDevice).not.toHaveBeenCalled();
		}
	});

	it('"Stoppen" records it as ended without a FORGET, and says so', async () => {
		const done = await aleph.stopHostedBridge();
		expect(done).toMatchObject({ already: true, gone: true });
		expect(posts()).toEqual([]);
		expect(settings.get(VM_SETTING).stoppedAt).toBe(done.stoppedAt);
		expect(removeDevice).toHaveBeenCalledWith('bridge-peer');
	});
});

/** An INSTANCE as Aleph holds it, paid by the books' key. @param {string} hash */
const heldInstance = (hash) => ({
	status: 'processed',
	item_hash: hash,
	message: {
		type: 'INSTANCE',
		content: { address: OWNER, requirements: { node: { node_hash: CRN } }, resources: { vcpus: 2 } }
	}
});

describe('a VM unlocked by its hash, not the one the books started (#1070)', () => {
	beforeEach(() => {
		// A was started here and stopped; B was unlocked by its hash.
		settings.set(VM_SETTING, { ...settings.get(VM_SETTING), stoppedAt: STARTED });
		settings.set('bridge/hosted', {
			...settings.get('bridge/hosted'),
			instance: OTHER_VM,
			peerKey: 'made-up-key'
		});
	});

	it('stopped from the list: its unlock is recorded as ended, and its bridge leaves the devices', async () => {
		said[OTHER_VM] = heldInstance(OTHER_VM);
		const done = await aleph.stopHostedInstance(OTHER_VM);
		expect(posts()).toHaveLength(1);
		expect(removeDevice).toHaveBeenCalledWith('bridge-peer');
		expect(settings.get('bridge/hosted')).toMatchObject({
			instance: OTHER_VM,
			stoppedAt: done.stoppedAt
		});
		// The peer key of a VM that is gone is not kept.
		expect(settings.get('bridge/hosted').peerKey).toBeUndefined();
		expect((await aleph.hostedBridgeRecord())?.stoppedAt).toBe(done.stoppedAt);
		// Nothing left to ask Aleph about.
		asked.length = 0;
		expect((await aleph.reconcileHostedVm()).unlocked).toBeNull();
		expect(asked).toEqual([]);
	});

	it('another VM stopped from the list leaves the unlock as it is', async () => {
		said[VM] = heldInstance(VM);
		settings.set(VM_SETTING, null);
		await aleph.stopHostedInstance(VM);
		expect(settings.get('bridge/hosted').stoppedAt).toBeUndefined();
		expect(removeDevice).not.toHaveBeenCalled();
	});

	it('the check looks at it too: forgotten at Aleph, its unlock ends at the FORGET', async () => {
		said[OTHER_VM] = { ...forgottenVm(), item_hash: OTHER_VM };
		said[FORGET] = forgetMessage;
		const r = await aleph.reconcileHostedVm();
		expect(r.state).toBe('stopped');
		expect(r.unlocked).toEqual({ instance: OTHER_VM, state: 'forgotten' });
		expect(settings.get('bridge/hosted').stoppedAt).toBe(
			new Date(FORGOTTEN_AT * 1000).toISOString()
		);
		expect(removeDevice).toHaveBeenCalledWith('bridge-peer');
		expect(posts()).toEqual([]);
	});

	it('held by Aleph: running; unknown to Aleph: said, not recorded; no answer: said', async () => {
		said[OTHER_VM] = { status: 'processed', item_hash: OTHER_VM, message: {} };
		expect((await aleph.reconcileHostedVm()).unlocked).toEqual({
			instance: OTHER_VM,
			state: 'running'
		});
		delete said[OTHER_VM];
		expect((await aleph.reconcileHostedVm()).unlocked?.state).toBe('gone');
		expect(settings.get('bridge/hosted').stoppedAt).toBeUndefined();
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => json(500, {}))
		);
		expect((await aleph.reconcileHostedVm()).unlocked?.state).toBe('unreachable');
	});

	it('asks nobody about it while the network is paused', async () => {
		setNetworkPause({ ucep: false });
		expect((await aleph.reconcileHostedVm()).unlocked).toBeNull();
		expect(asked).toEqual([]);
	});
});

describe('the ended VM’s bridge leaves the devices, also later', () => {
	afterEach(() => {
		context.deviceSync = { removeDevice };
	});

	it('device sync not up at the check: stopped all the same, removed once it runs', async () => {
		said[VM] = forgottenVm();
		said[FORGET] = forgetMessage;
		context.deviceSync = null;
		expect((await aleph.reconcileHostedVm()).state).toBe('forgotten');
		expect(removeDevice).not.toHaveBeenCalled();
		expect(await aleph.removeEndedHostedBridge()).toBe('pending');
		// Device sync has started.
		context.deviceSync = { removeDevice };
		asked.length = 0;
		expect(await aleph.removeEndedHostedBridge()).toBe('removed');
		expect(removeDevice).toHaveBeenCalledWith('bridge-peer');
		expect(typeof settings.get('bridge/hosted').deviceRemovedAt).toBe('string');
		expect(asked).toEqual([]);
		// Done once.
		expect(await aleph.removeEndedHostedBridge()).toBe('none');
		expect(removeDevice).toHaveBeenCalledTimes(1);
	});

	it('a removal that failed at "Stoppen" is made up for at the next check', async () => {
		said[VM] = forgottenVm();
		said[FORGET] = forgetMessage;
		removeDevice.mockRejectedValueOnce(new Error('made up'));
		await aleph.stopHostedBridge();
		expect(settings.get('bridge/hosted').deviceRemovedAt).toBeUndefined();
		expect((await aleph.reconcileHostedVm()).state).toBe('stopped');
		expect(removeDevice).toHaveBeenCalledTimes(2);
		expect(typeof settings.get('bridge/hosted').deviceRemovedAt).toBe('string');
	});

	it('leaves the bridge of a running VM among the devices', async () => {
		expect(await aleph.removeEndedHostedBridge()).toBe('none');
		expect(removeDevice).not.toHaveBeenCalled();
	});
});
