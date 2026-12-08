// SPDX-License-Identifier: AGPL-3.0-or-later
// The rate store (rate-store.js) kept in a JSON file, for Node (the bridge):
// read once at the start, written a moment after a change – to a temporary
// file next to it, then renamed over it, so a crash never leaves half a file.
// A file that cannot be read (damaged, another version) is ignored and
// written anew at the next change. Before each write the file is read again
// and what another process kept meanwhile (the seed beside a running bridge)
// is taken in, so neither overwrites the other's days. Rates are public market data, no secret.

import { readFileSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

import { createRateStore } from './rate-store.js';

/** How long after a change the file is written, in ms: changes in a burst are one write. */
const WRITE_DELAY_MS = 2000;

/**
 * @param {string} file the JSON file
 * @param {object} [options]
 * @param {() => Date} [options.now]
 * @param {number} [options.perSource]
 * @param {number} [options.ecbPerCurrency]
 * @param {number} [options.writeDelayMs]
 * @param {(message: string) => void} [options.log]
 */
export function createFileRateStore(
	file,
	{ writeDelayMs = WRITE_DELAY_MS, log = () => {}, ...limits } = {}
) {
	/** @type {unknown} */
	let data = null;
	let unreadable = false;
	try {
		data = JSON.parse(readFileSync(file, 'utf8'));
	} catch (/** @type {any} */ error) {
		if (error?.code !== 'ENOENT') unreadable = true;
	}
	/** @type {ReturnType<typeof setTimeout> | null} */
	let timer = null;
	/** @type {Promise<void>} */
	let writing = Promise.resolve();

	const store = createRateStore({ ...limits, data, changed: () => schedule() });
	if (unreadable || store.damaged) {
		log(`rate cache ${file}: could not be read as a whole; it is written anew`);
		schedule();
	}

	function schedule() {
		if (timer) return;
		timer = setTimeout(() => {
			timer = null;
			void write();
		}, writeDelayMs);
		timer.unref?.();
	}

	/** Write now, after a write still under way. */
	function write() {
		writing = writing.then(async () => {
			const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
			try {
				await mkdir(dirname(file), { recursive: true });
				// What another process (the seed while the bridge runs) wrote meanwhile stays.
				const there = await readFile(file, 'utf8')
					.then((text) => JSON.parse(text))
					.catch(() => null);
				if (there) store.absorb(there);
				await writeFile(tmp, JSON.stringify(store.toJSON()), { mode: 0o600 });
				await rename(tmp, file);
			} catch (/** @type {any} */ error) {
				log(`rate cache ${file}: not written (${error?.code ?? error?.message})`);
				await rm(tmp, { force: true }).catch(() => {});
			}
		});
		return writing;
	}

	return Object.assign(store, {
		file,
		/** Write what is pending now (at the end of a seed, before the process ends). */
		async flush() {
			if (timer) {
				clearTimeout(timer);
				timer = null;
				await write();
			}
			await writing;
		}
	});
}
