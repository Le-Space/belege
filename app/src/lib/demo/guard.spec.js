import { describe, expect, it, vi } from 'vitest';
import { DEMO_POLICY, KEPT_KEYS, guardDemoPage, keepStorageInMemory } from './guard.js';
import { shutInDemo } from './pages.js';

/** A Storage of its own, so the test patches no real one. */
function storageClass() {
	class FakeStorage {
		/** @type {Record<string, string>} */
		disk = {};
		/** @param {string} k */
		getItem(k) {
			return this.disk[k] ?? null;
		}
		/** @param {string} k @param {string} v */
		setItem(k, v) {
			this.disk[k] = String(v);
		}
		/** @param {string} k */
		removeItem(k) {
			delete this.disk[k];
		}
		clear() {
			this.disk = {};
		}
	}
	return FakeStorage;
}

function page() {
	const Storage = storageClass();
	/** @type {Record<string, ((e: any) => void)[]>} */
	const listeners = {};
	/** @type {any[]} */
	const head = [];
	class IDBFactory {
		open() {
			return 'opened';
		}
		deleteDatabase() {
			return 'deleted';
		}
	}
	const env = {
		Storage,
		IDBFactory,
		RTCPeerConnection: class {},
		showDirectoryPicker: () => {},
		location: { reload: vi.fn() },
		document: {
			createElement: (/** @type {string} */ tag) => ({ tag }),
			head: { append: (/** @type {any} */ el) => head.push(el) }
		},
		addEventListener: (/** @type {string} */ type, /** @type {any} */ fn) =>
			(listeners[type] ??= []).push(fn)
	};
	const send = (/** @type {string} */ type, /** @type {any} */ e = {}) => {
		const event = { preventDefault: vi.fn(), stopImmediatePropagation: vi.fn(), ...e };
		for (const fn of listeners[type] ?? []) fn(event);
		return event;
	};
	return { env, head, send };
}

describe('browser storage in the demo', () => {
	it('is written and read in memory, the disk neither shown nor touched', () => {
		const Storage = storageClass();
		const local = new Storage();
		const session = new Storage();
		local.setItem('belege.device-sync', 'on');
		keepStorageInMemory(/** @type {any} */ (Storage));

		expect(local.getItem('belege.device-sync')).toBeNull();
		local.setItem('belege.year', '2031');
		expect(local.getItem('belege.year')).toBe('2031');
		expect(session.getItem('belege.year')).toBeNull();
		local.removeItem('belege.device-sync');
		local.clear();
		expect(local.getItem('belege.year')).toBeNull();
		expect(local.disk).toEqual({ 'belege.device-sync': 'on' });
		expect(session.disk).toEqual({});
	});

	it('keeps only the choices about the page', () => {
		expect([...KEPT_KEYS].sort()).toEqual(['belege.consent', 'belege.locale', 'belege.theme']);
		const Storage = storageClass();
		const local = new Storage();
		keepStorageInMemory(/** @type {any} */ (Storage));
		for (const key of KEPT_KEYS) local.setItem(key, 'x');
		expect(Object.keys(local.disk).sort()).toEqual([...KEPT_KEYS].sort());
	});
});

describe('the demo page', () => {
	it('gets a policy that lets it ask no other host, and no WebRTC', () => {
		const { env, head } = page();
		guardDemoPage({ onRefused: () => {} }, env);
		expect(head).toEqual([
			{ tag: 'meta', httpEquiv: 'Content-Security-Policy', content: DEMO_POLICY }
		]);
		expect(DEMO_POLICY).toMatch(/^connect-src 'self' blob: data:;/);
		expect(env.RTCPeerConnection).toBeUndefined();
	});

	it('opens no IndexedDB and no folder', () => {
		const { env } = page();
		guardDemoPage({ onRefused: () => {} }, env);
		expect(() => new env.IDBFactory().open()).toThrow();
		expect(() => new env.IDBFactory().deleteDatabase()).toThrow();
		expect('showDirectoryPicker' in env).toBe(false);
	});

	it('takes no file: chosen, dropped or pasted', () => {
		const { env, send } = page();
		const onRefused = vi.fn();
		guardDemoPage({ onRefused }, env);
		const field = { tagName: 'INPUT', type: 'file' };
		const files = { types: ['Files'] };
		for (const [type, e] of /** @type {const} */ ([
			['click', { target: field }],
			['change', { target: field }],
			['drop', { dataTransfer: files }],
			['paste', { clipboardData: files }]
		])) {
			const event = send(type, e);
			expect(event.preventDefault, type).toHaveBeenCalled();
			expect(event.stopImmediatePropagation, type).toHaveBeenCalled();
		}
		expect(onRefused).toHaveBeenCalledTimes(4);

		// Everything else goes on: a button, text dragged or pasted.
		for (const [type, e] of /** @type {const} */ ([
			['click', { target: { tagName: 'BUTTON' } }],
			['change', { target: { tagName: 'INPUT', type: 'checkbox' } }],
			['drop', { dataTransfer: { types: ['text/plain'] } }],
			['paste', { clipboardData: { types: ['text/plain'] } }]
		])) {
			expect(send(type, e).preventDefault, type).not.toHaveBeenCalled();
		}
		expect(onRefused).toHaveBeenCalledTimes(4);
	});

	it('starts anew when the browser brings it back as it was', () => {
		const { env, send } = page();
		guardDemoPage({ onRefused: () => {} }, env);
		send('pageshow', { persisted: false });
		expect(env.location.reload).not.toHaveBeenCalled();
		send('pageshow', { persisted: true });
		expect(env.location.reload).toHaveBeenCalledOnce();
	});

	it('keeps the pages shut that set up real books', () => {
		expect(['/integrationen', '/integrationen/bank', '/einstellungen'].every(shutInDemo)).toBe(
			true
		);
		expect(['/', '/zahlungen', '/belege', '/export', '/reisen'].some(shutInDemo)).toBe(false);
	});
});
