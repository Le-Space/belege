// The currency check of receipts read before it (currency-recheck.js), run by
// itself: a few seconds after the lists were read (at unlock, and when
// receipts come in from a sync or an import), one receipt after another, in
// the background. Only receipts whose file is whole on this device; each is
// tried once per unlock (locking reloads the page), so one that cannot be read is not read again and
// again. A member who only reads writes nothing. What it changed shows on the
// receipts page (CurrencyRecheck.svelte); matching and instalments run again.

import { SvelteSet } from 'svelte/reactivity';

import { needsCurrencyCheck, recheckCurrencies } from './currency-recheck.js';

/** Quiet this long after the lists were read, and the check runs. */
export const RECHECK_DELAY_MS = 3000;

/**
 * @typedef {object} RecheckContext what this module reads from the session, anew at each use
 * @property {() => import('../store/repository.js').Collection | null} receiptsCollection
 * @property {() => import('./blob-store.js').BlobStore | null} blobs
 * @property {() => Record<string, any>[]} receipts the receipts as last read
 * @property {() => boolean} readOnly
 * @property {() => Promise<unknown>} after run when something changed: read again, match again
 * @property {(bytes: Uint8Array) => Promise<{ text: string }>} [pdfText] tests only: a PDF's text
 */

export const currencyRecheck = $state({
	/** @type {{ done: number, count: number } | null} */
	progress: null,
	/** What the checks since unlock did. @type {{ checked: number, changed: number, failed: number }} */
	result: { checked: 0, changed: 0, failed: 0 }
});

/** @type {RecheckContext | null} */
let host = null;
/** The receipts tried since unlock. */
const tried = new SvelteSet();
let running = false;
/** Lists read again while a check ran: one more look after it. */
let again = false;
/** @type {ReturnType<typeof setTimeout> | null} */
let timer = null;

/** @param {RecheckContext} context */
export function bindCurrencyRecheck(context) {
	host = context;
}

/** After the lists were read: the check runs once they stay quiet. */
export function checkCurrenciesSoon(delay = RECHECK_DELAY_MS) {
	if (running) {
		again = true;
		return;
	}
	if (timer) return;
	timer = setTimeout(() => {
		timer = null;
		void checkCurrenciesNow();
	}, delay);
}

/** The receipts not yet tried, with their file here. */
async function waiting() {
	const blobs = host?.blobs();
	if (!host || !blobs) return [];
	const ids = [];
	for (const r of needsCurrencyCheck(host.receipts())) {
		const id = String(r.id);
		if (tried.has(id)) continue;
		if (r.fileCid && !(await blobs.has(r.fileCid))) continue;
		ids.push(id);
	}
	return ids;
}

export async function checkCurrenciesNow() {
	if (!host || running || host.readOnly()) return;
	const receipts = host.receiptsCollection();
	const blobs = host.blobs();
	if (!receipts || !blobs) return;
	running = true;
	try {
		const ids = await waiting();
		if (!ids.length) return;
		for (const id of ids) tried.add(id);
		currencyRecheck.progress = { done: 0, count: ids.length };
		const r = await recheckCurrencies({
			receipts,
			blobs,
			ids,
			pdfText: host.pdfText,
			progress: (done, count) => (currencyRecheck.progress = { done, count })
		});
		const sum = currencyRecheck.result;
		currencyRecheck.result = {
			checked: sum.checked + r.checked,
			changed: sum.changed + r.changed,
			failed: sum.failed + r.failed
		};
		if (r.changed) await host.after();
	} catch (error) {
		console.warn('currency check:', error);
	} finally {
		running = false;
		currencyRecheck.progress = null;
		if (again) {
			again = false;
			checkCurrenciesSoon();
		}
	}
}
