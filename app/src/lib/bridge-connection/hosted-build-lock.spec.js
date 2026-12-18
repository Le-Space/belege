// Two windows and one build of the bridge image: the second leaves the builder
// of the first alone and starts none of its own; what a closed window left is
// forgotten as before (#777). A mocked Aleph; every hash and address is made up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runBuildExclusively, browserId } from '@le-space/sealed-image/build-lock';
import { t } from '#lib/i18n/index.js';
import { setNetworkPause } from '#lib/network-pause.js';
import { BUILDER_SETTING } from '#lib/integrations/hosted-image.js';
import * as aleph from './hosted-aleph.js';

const API = 'https://api.example.com';
const OWNER = '0x' + '1'.repeat(40);
const BUILDER = 'c'.repeat(64);

/** @type {Map<string, any>} */
const settings = new Map();
const ensureBackupKey = vi.hoisted(() => vi.fn());
vi.mock('#lib/store/settings.js', () => ({
	getSetting: async (/** @type {any} */ _db, /** @type {string} */ key) =>
		settings.get(key) ?? null,
	setSetting: async (/** @type {any} */ _db, /** @type {string} */ key, /** @type {any} */ v) => {
		settings.set(key, v);
	}
}));
vi.mock('#lib/backup/keeper.js', () => ({
	alephEndpoints: () => ({ apiHost: API }),
	ensureBackupKey
}));
vi.mock('#lib/backup/aleph-signer.js', () => ({
	alephAddressOf: () => OWNER,
	alephSign: async () => '0x' + '0'.repeat(130)
}));

/** Web Locks as a browser has them: one holder per name. */
function webLocks() {
	const held = new Set();
	return {
		request: async (
			/** @type {string} */ name,
			/** @type {any} */ _options,
			/** @type {(lock: any) => Promise<any>} */ fn
		) => {
			if (held.has(name)) return fn(null);
			held.add(name);
			try {
				return await fn({ name });
			} finally {
				held.delete(name);
			}
		}
	};
}

/** @type {any[]} */
let posted;
const minutesAgo = (/** @type {number} */ m) => new Date(Date.now() - m * 60_000).toISOString();

beforeEach(() => {
	const stored = new Map();
	/** @type {any} */ (globalThis).localStorage = {
		getItem: (/** @type {string} */ k) => stored.get(k) ?? null,
		setItem: (/** @type {string} */ k, /** @type {string} */ v) => stored.set(k, String(v)),
		removeItem: (/** @type {string} */ k) => stored.delete(k)
	};
	settings.clear();
	posted = [];
	ensureBackupKey.mockReset().mockResolvedValue(new Uint8Array(32).fill(7));
	vi.stubGlobal('navigator', { locks: webLocks() });
	vi.stubGlobal(
		'fetch',
		vi.fn(async (/** @type {string} */ _url, /** @type {any} */ init = {}) => {
			if (init.method === 'POST') posted.push(JSON.parse(init.body).message);
			return new Response(JSON.stringify({ message_status: 'processed' }), {
				status: 200,
				headers: { 'content-type': 'application/json' }
			});
		})
	);
	aleph.bindSession(
		/** @type {any} */ ({
			session: {
				online: true,
				store: { settings: {} },
				imageBase: new Uint8Array(32),
				relays: [],
				peerId: 'peer'
			},
			app: { member: false },
			deviceSync: {},
			bridgeConsumer: {},
			keptHostedSettings: async () => ({})
		})
	);
	setNetworkPause(null);
});
afterEach(() => {
	vi.unstubAllGlobals();
	setNetworkPause(null);
	delete (/** @type {any} */ (globalThis).localStorage);
});

describe('a build of the bridge image in another window', () => {
	it('is left alone, and no second one starts', async () => {
		settings.set(BUILDER_SETTING, {
			vprogram: BUILDER,
			payer: OWNER,
			browser: browserId(),
			at: minutesAgo(1)
		});
		/** @type {(v?: unknown) => void} */
		let finish = () => {};
		const first = runBuildExclusively(
			{ name: OWNER, readNote: () => null, cleanUp: () => {} },
			() => new Promise((r) => (finish = r))
		);
		await vi.waitFor(async () => {
			await aleph.forgetLeftHostedBuilder();
			await expect(aleph.buildHostedImage()).rejects.toThrow(
				t('messages.hostedBridge.ownImageBuildingHere')
			);
		});
		expect(posted).toEqual([]);
		expect(settings.get(BUILDER_SETTING).vprogram).toBe(BUILDER);

		finish();
		await first;
		// That window is gone now, and its note is still there.
		await aleph.forgetLeftHostedBuilder();
		expect(posted.map((m) => m.type)).toEqual(['FORGET']);
		expect(settings.get(BUILDER_SETTING)).toBeNull();
	});

	it('on another device too, until its note is older than any build', async () => {
		settings.set(BUILDER_SETTING, { vprogram: BUILDER, payer: OWNER, startedAt: minutesAgo(20) });
		await aleph.forgetLeftHostedBuilder();
		await expect(aleph.buildHostedImage()).rejects.toThrow(
			t('messages.hostedBridge.ownImageBuildingElsewhere')
		);
		expect(posted).toEqual([]);

		settings.set(BUILDER_SETTING, { vprogram: BUILDER, payer: OWNER, startedAt: minutesAgo(120) });
		await aleph.forgetLeftHostedBuilder();
		expect(posted.map((m) => m.type)).toEqual(['FORGET']);
	});

	it('without a note the card asks nobody, and makes no Aleph key', async () => {
		await aleph.forgetLeftHostedBuilder();
		expect(ensureBackupKey).not.toHaveBeenCalled();
		expect(posted).toEqual([]);
	});
});
