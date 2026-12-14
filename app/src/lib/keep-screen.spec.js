// "Bildschirm wach halten" by hand: one more holder of the screen's lock.
// On holds it until off; off releases only the switch's own hold, a run's
// stays; it is taken again when the tab comes back; it is offered on a touch
// screen whose browser can.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { awakeHolders, keepAwake } from './wake-lock.js';
import { keepScreen, offerKeepScreen, setKeepScreenOn } from './keep-screen.svelte.js';

function fakeWakeLock() {
	/** @type {{ release: () => Promise<void>, released: boolean }[]} */
	const sentinels = [];
	const request = vi.fn(async () => {
		/** @type {(() => void)[]} */
		const listeners = [];
		const sentinel = {
			released: false,
			addEventListener: (/** @type {string} */ _e, /** @type {() => void} */ l) =>
				listeners.push(l),
			release: async () => {
				sentinel.released = true;
				for (const l of listeners) l();
			}
		};
		sentinels.push(sentinel);
		return sentinel;
	});
	return { request, sentinels };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

/** @type {ReturnType<typeof fakeWakeLock>} */
let lock;
/** @type {Record<string, () => void>} */
let listeners;
/** @type {{ visibilityState: string, addEventListener: Function, removeEventListener: Function }} */
let doc;

beforeEach(() => {
	lock = fakeWakeLock();
	listeners = {};
	doc = {
		visibilityState: 'visible',
		addEventListener: (/** @type {string} */ e, /** @type {() => void} */ l) => (listeners[e] = l),
		removeEventListener: (/** @type {string} */ e) => delete listeners[e]
	};
	vi.stubGlobal('navigator', { wakeLock: lock });
	vi.stubGlobal('document', doc);
});

afterEach(() => {
	setKeepScreenOn(false);
	vi.unstubAllGlobals();
});

describe('keep the screen awake by hand', () => {
	it('holds the lock while on and lets it go when off', async () => {
		setKeepScreenOn(true);
		await tick();
		expect(keepScreen.manual).toBe(true);
		expect(keepScreen.held).toBe(true);
		expect(lock.request).toHaveBeenCalledTimes(1);
		// A second "on" is no second holder.
		setKeepScreenOn(true);
		expect(awakeHolders()).toBe(1);
		setKeepScreenOn(false);
		await tick();
		expect(keepScreen.manual).toBe(false);
		expect(keepScreen.held).toBe(false);
		expect(lock.sentinels[0].released).toBe(true);
		expect(awakeHolders()).toBe(0);
	});

	it('takes the lock again when the tab comes back', async () => {
		setKeepScreenOn(true);
		await tick();
		// The browser drops it as the tab goes to the background …
		doc.visibilityState = 'hidden';
		await lock.sentinels[0].release();
		listeners.visibilitychange?.();
		await tick();
		expect(keepScreen.held).toBe(false);
		expect(lock.request).toHaveBeenCalledTimes(1);
		// … and the switch, still on, has it again in front.
		doc.visibilityState = 'visible';
		listeners.visibilitychange?.();
		await tick();
		expect(lock.request).toHaveBeenCalledTimes(2);
		expect(keepScreen.held).toBe(true);
		expect(keepScreen.manual).toBe(true);
	});

	it('off leaves a backup’s own hold, and the backup’s end leaves the switch', async () => {
		const backup = keepAwake();
		await tick();
		expect(keepScreen.automatic).toBe(1);
		expect(keepScreen.manual).toBe(false);
		setKeepScreenOn(true);
		await tick();
		expect(keepScreen.automatic).toBe(1);
		expect(lock.request).toHaveBeenCalledTimes(1);
		setKeepScreenOn(false);
		await tick();
		// The backup still runs: the screen stays on.
		expect(lock.sentinels[0].released).toBe(false);
		expect(keepScreen.held).toBe(true);
		setKeepScreenOn(true);
		backup();
		await tick();
		// The backup is done: the switch still holds it.
		expect(keepScreen.automatic).toBe(0);
		expect(lock.sentinels[0].released).toBe(false);
		expect(keepScreen.held).toBe(true);
		setKeepScreenOn(false);
		await tick();
		expect(lock.sentinels[0].released).toBe(true);
	});

	it('is offered on a touch screen whose browser can hold the screen', () => {
		const media = (/** @type {boolean} */ coarse) =>
			vi.stubGlobal('window', { matchMedia: () => ({ matches: coarse }) });
		media(true);
		expect(offerKeepScreen()).toBe(true);
		media(false);
		expect(offerKeepScreen()).toBe(false);
		media(true);
		vi.stubGlobal('navigator', {});
		expect(offerKeepScreen()).toBe(false);
	});
});
