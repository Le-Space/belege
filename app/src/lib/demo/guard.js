// What a demo page may not do. The demo (session.js) is books made of sample
// data with random keys, in memory only, for somebody without a passkey. Its
// store keeps nothing by construction; this file holds the rest of the page to
// the same, in one place instead of in every component that could ask a host,
// remember a choice or take a file:
//
// - Network: a second Content-Security-Policy, added to the page. Policies only
//   ever add up, so the browser itself refuses every other host from here on,
//   the bridge on this machine included – for fetch, WebSocket, EventSource and
//   beacons alike. WebRTC is not covered by a policy in every browser: taken away.
// - Browser storage: localStorage and sessionStorage answer from memory, and
//   neither show nor touch what is really there. IndexedDB opens nothing, so a
//   store that forgot its memory storage fails instead of writing.
// - Files: none come in. Somebody could take the demo for their books and lose
//   what they put there.
//
// There is no way back but a reload: whoever leaves gets a fresh page that never
// held a key of the demo, and no vault can be written through these stand-ins.

import { CONSENT_STORAGE_KEY } from '../consent.js';
import { LOCALE_KEY } from '../i18n/index.js';

/** The policy the demo adds: this app's own files, and nothing else. */
export const DEMO_POLICY = "connect-src 'self' blob: data:; frame-src 'none'";

/** Kept for real: choices about the page, the same with and without the demo. */
export const KEPT_KEYS = Object.freeze([CONSENT_STORAGE_KEY, LOCALE_KEY, 'belege.theme']);

/**
 * localStorage and sessionStorage from memory, but for `KEPT_KEYS`.
 *
 * @param {{ prototype: Storage }} StorageClass
 */
export function keepStorageInMemory(StorageClass) {
	const real = StorageClass.prototype;
	const { getItem, setItem, removeItem } = real;
	/** @type {WeakMap<Storage, Map<string, string>>} */
	const memory = new WeakMap();
	/** @param {Storage} area */
	const of = (area) => {
		let held = memory.get(area);
		if (!held) memory.set(area, (held = new Map()));
		return held;
	};
	const kept = (/** @type {string} */ key) => KEPT_KEYS.includes(key);
	Object.assign(real, {
		/** @this {Storage} @param {string} key */
		getItem(key) {
			return kept(key) ? getItem.call(this, key) : (of(this).get(String(key)) ?? null);
		},
		/** @this {Storage} @param {string} key @param {string} value */
		setItem(key, value) {
			if (kept(key)) setItem.call(this, key, value);
			else of(this).set(String(key), String(value));
		},
		/** @this {Storage} @param {string} key */
		removeItem(key) {
			if (kept(key)) removeItem.call(this, key);
			else of(this).delete(String(key));
		},
		/** @this {Storage} */
		clear() {
			of(this).clear();
		}
	});
}

/**
 * No file comes in: not by a file field, not dropped on the page, not pasted.
 *
 * @param {Pick<Window, 'addEventListener'>} target
 * @param {() => void} onRefused
 */
export function refuseFiles(target, onRefused) {
	/** @param {any} event */
	const refuse = (event) => {
		event.preventDefault();
		event.stopImmediatePropagation();
		onRefused();
	};
	/** @param {any} data */
	const hasFiles = (data) => Boolean(data?.types?.includes('Files'));
	/** @param {any} el */
	const fileField = (el) => el?.tagName === 'INPUT' && el.type === 'file';

	// A label's click reaches its field as a click of its own, `input.click()` too.
	target.addEventListener('click', (e) => fileField(e.target) && refuse(e), true);
	target.addEventListener('change', (e) => fileField(e.target) && refuse(e), true);
	for (const type of /** @type {const} */ (['dragenter', 'dragover'])) {
		target.addEventListener(
			type,
			(e) => {
				if (!hasFiles(e.dataTransfer)) return;
				// Not left to the browser, which would open the file in place of the page.
				e.preventDefault();
				e.stopImmediatePropagation();
			},
			true
		);
	}
	target.addEventListener('drop', (e) => hasFiles(e.dataTransfer) && refuse(e), true);
	target.addEventListener('paste', (e) => hasFiles(e.clipboardData) && refuse(e), true);
}

/**
 * Hold this page to the demo's rules, until it is reloaded.
 *
 * @param {{ onRefused: () => void }} options `onRefused`: a file was offered and not taken
 * @param {any} [env] the page's globals
 */
export function guardDemoPage({ onRefused }, env = globalThis) {
	const { document } = env;
	const policy = document.createElement('meta');
	policy.httpEquiv = 'Content-Security-Policy';
	policy.content = DEMO_POLICY;
	document.head.append(policy);
	delete env.RTCPeerConnection;
	delete env.webkitRTCPeerConnection;

	keepStorageInMemory(env.Storage);
	const refuse = () => {
		throw new Error('The demo keeps nothing in this browser.');
	};
	Object.assign(env.IDBFactory.prototype, { open: refuse, deleteDatabase: refuse });
	// No folder of receipts either; without the function the pages offer none.
	delete env.showDirectoryPicker;
	delete env.showOpenFilePicker;

	refuseFiles(env, onRefused);
	// Left by a link and come back with "Back": the browser may show the page as
	// it was. The demo ended when it was left.
	env.addEventListener('pageshow', (/** @type {any} */ e) => {
		if (e.persisted) env.location.reload();
	});
}
