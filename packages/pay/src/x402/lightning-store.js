// SPDX-License-Identifier: AGPL-3.0-or-later
// The replay store of payments over Lightning (lightning.js): which payment hash was seen, for which
// request, and whether that was delivered. In memory for tests, on disk for a server that takes money.

import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * @typedef {object} LightningRecord
 * @property {1} v
 * @property {string} network CAIP-2
 * @property {string} paymentHash 64 hex
 * @property {string} request the request hash the invoice commits to
 * @property {string} msat the invoice's amount
 * @property {{ amount: string, rate: string, source: string, date: string } | null} eur its value in EUR at the day's rate, where there was one
 * @property {string} seenAt ISO instant the proof was first seen
 * @property {string | null} deliveredAt ISO instant of the delivery
 *
 * @typedef {object} LightningStore the replay store: survives a restart, and its `claim` is atomic
 * @property {(key: string) => Promise<LightningRecord | null>} get
 * @property {(key: string, record: LightningRecord) => Promise<boolean>} claim stores a new record; false where the key is taken
 * @property {(key: string, record: LightningRecord) => Promise<void>} put
 */

/** For tests: gone with the process, so not for a server that takes money. @returns {LightningStore} */
export function memoryLightningStore() {
	/** @type {Map<string, LightningRecord>} */
	const records = new Map();
	return {
		get: async (key) => records.get(key) ?? null,
		claim: async (key, record) => (records.has(key) ? false : (records.set(key, record), true)),
		put: async (key, record) => void records.set(key, record)
	};
}

const KEY = /^lnbtc:([0-9a-f]{32}):([0-9a-f]{64})$/;

/**
 * One file per payment, `<network reference>-<payment hash>.json`. Nothing in it is secret or personal.
 *
 * @param {{ dir: string }} o
 * @returns {LightningStore}
 */
export function createLightningStore({ dir }) {
	const file = (/** @type {string} */ key) => {
		const m = KEY.exec(key);
		if (!m) throw new Error('not a Lightning payment');
		return join(dir, `${m[1]}-${m[2]}.json`);
	};
	return {
		async get(key) {
			try {
				return JSON.parse(await readFile(file(key), 'utf8'));
			} catch (e) {
				if (/** @type {any} */ (e)?.code === 'ENOENT') return null;
				throw e;
			}
		},
		async claim(key, record) {
			await mkdir(dir, { recursive: true });
			try {
				// `wx`: fails where the file exists, so of two requests with one proof only one records it.
				await writeFile(file(key), JSON.stringify(record), { mode: 0o600, flag: 'wx' });
				return true;
			} catch (e) {
				if (/** @type {any} */ (e)?.code === 'EEXIST') return false;
				throw e;
			}
		},
		async put(key, record) {
			await mkdir(dir, { recursive: true });
			const tmp = `${file(key)}.${randomBytes(4).toString('hex')}.tmp`;
			await writeFile(tmp, JSON.stringify(record), { mode: 0o600 });
			await rename(tmp, file(key));
		}
	};
}
