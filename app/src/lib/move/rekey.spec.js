// The successor of the books (#627) counts only as the books themselves wrote
// it: a member, who may write to the settings, cannot name one. Made-up log
// entries; the newest comes first, as OrbitDB's iterator gives them.
import { describe, expect, it } from 'vitest';

import { SUCCESSOR_SETTING, handOverSuccessor, successorWrittenBy } from './rekey.js';

const BOOKS = 'did:key:z6MkBooks';
const MEMBER = 'did:key:z6MkMember';

/** @param {{ writer: string, key: string, value?: any, deleted?: boolean }[]} entries newest first */
const settings = (entries) => ({
	log: {
		async *iterator() {
			for (const e of entries) {
				yield {
					writer: e.writer,
					payload: { op: 'PUT', value: { key: e.key, value: e.value, deleted: e.deleted } }
				};
			}
		}
	},
	access: { writerOf: async (/** @type {any} */ entry) => entry.writer }
});

describe('the successor of the books', () => {
	it('is the books’ own entry; a member’s newer one is passed over', async () => {
		const db = settings([
			{ writer: MEMBER, key: SUCCESSOR_SETTING, value: { vault: {} } },
			{ writer: BOOKS, key: 'other', value: 1 },
			{ writer: BOOKS, key: SUCCESSOR_SETTING, value: { vault: { slots: [] }, peers: ['p'] } }
		]);
		expect(await successorWrittenBy(db, SUCCESSOR_SETTING, BOOKS)).toEqual({
			vault: { slots: [] },
			peers: ['p']
		});
	});

	it('is none when only a member wrote one', async () => {
		const db = settings([{ writer: MEMBER, key: SUCCESSOR_SETTING, value: { vault: {} } }]);
		expect(await successorWrittenBy(db, SUCCESSOR_SETTING, BOOKS)).toBeNull();
	});

	it('is none when the books took it back', async () => {
		const db = settings([
			{ writer: BOOKS, key: SUCCESSOR_SETTING, value: { vault: {} }, deleted: true },
			{ writer: BOOKS, key: SUCCESSOR_SETTING, value: { vault: { slots: [] } } }
		]);
		expect(await successorWrittenBy(db, SUCCESSOR_SETTING, BOOKS)).toBeNull();
	});
});

describe('the successor to the devices connected now (#916)', () => {
	/** A settings database whose sync says `join` for these peers once synced again. */
	const db = (/** @type {string[]} */ joins) => {
		/** @type {Set<(peer: unknown) => void>} */
		const listeners = new Set();
		return {
			listeners,
			events: {
				on: (/** @type {string} */ _e, /** @type {(peer: unknown) => void} */ f) =>
					listeners.add(f),
				off: (/** @type {string} */ _e, /** @type {(peer: unknown) => void} */ f) =>
					listeners.delete(f)
			},
			resync: async () => {
				setTimeout(() => joins.forEach((p) => listeners.forEach((f) => f(p))), 20);
			}
		};
	};

	it('waits for each connected device’s heads exchange, not a fixed pause', async () => {
		const d = db(['12D3KooWPhone', '12D3KooWOther', '12D3KooWTablet']);
		const started = Date.now();
		const handed = await handOverSuccessor(
			d,
			d.resync,
			['12D3KooWPhone', '12D3KooWTablet'],
			20_000
		);
		expect(handed.sort()).toEqual(['12D3KooWPhone', '12D3KooWTablet']);
		expect(Date.now() - started).toBeLessThan(5_000);
		expect(d.listeners.size).toBe(0);
	});

	it('a device that never exchanges heads: given up after the limit, and said so', async () => {
		const d = db(['12D3KooWPhone']);
		const handed = await handOverSuccessor(d, d.resync, ['12D3KooWPhone', '12D3KooWGone'], 200);
		expect(handed).toEqual(['12D3KooWPhone']);
		expect(d.listeners.size).toBe(0);
	});

	it('a resync that never ends: still given up after the limit', async () => {
		const d = db([]);
		const handed = await handOverSuccessor(d, () => new Promise(() => {}), ['12D3KooWPhone'], 200);
		expect(handed).toEqual([]);
	});

	it('no device connected: nothing to wait for', async () => {
		const d = db([]);
		let synced = false;
		expect(await handOverSuccessor(d, async () => void (synced = true), [])).toEqual([]);
		expect(synced).toBe(false);
	});
});
