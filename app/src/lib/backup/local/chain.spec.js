import { describe, expect, it } from 'vitest';
import { backupRoot } from '../archive.js';
import {
	allLocalRecords,
	deviceId,
	loadLocal,
	localKey,
	nextLocalFile,
	saveLocal
} from './chain.js';

/** A settings collection in memory, as repository.js gives it. */
function memorySettings() {
	/** @type {any[]} */
	const records = [];
	return {
		/** @param {{ where?: (r: any) => boolean }} [q] */
		list: async (q = {}) => records.filter((r) => !q.where || q.where(r)),
		/** @param {any} r */
		put: async (r) => {
			const i = records.findIndex((x) => x.key === r.key);
			if (i >= 0) records[i] = r;
			else records.push(r);
			return r;
		}
	};
}

const manifest = /** @type {any} */ ({
	kind: 'belege-backup',
	v: 2,
	createdAt: '2026-12-23T08:00:00.000Z',
	appVersion: 'test',
	metadata: {
		databases: [{ address: '/orbitdb/zdpuTest', heads: ['h1'], collection: 'receipts' }]
	},
	files: ['f1'],
	fileBlocks: 1,
	missing: 0
});

/** A builder that makes made-up files, and counts what it was asked. */
function builder({ fits = true, nothingNew = false } = {}) {
	const asked = { full: 0, increment: 0 };
	return {
		asked,
		makeBackup: async () => {
			asked.full++;
			return { sealed: new Uint8Array(100).fill(1), manifest };
		},
		makeIncrement: async (/** @type {any} */ { chain }) => {
			asked.increment++;
			if (nothingNew) return null;
			return {
				sealed: new Uint8Array(10).fill(chain.sequence + 2),
				manifest: { kind: 'increment', base: chain.base, sequence: chain.sequence + 1 },
				heads: { '/orbitdb/zdpuTest': [`h${chain.sequence + 2}`] },
				files: [`f${chain.sequence + 2}`]
			};
		},
		chainFits: () => fits
	};
}

describe('local backup chains (#1198)', () => {
	const at = new Date('2026-12-23T08:00:00Z');

	it('starts with a full backup named by its root, then increments of that chain', async () => {
		const build = builder();
		const first = /** @type {any} */ (
			await nextLocalFile({
				state: { chain: null, last: null },
				build,
				appVersion: 't',
				now: () => at
			})
		);
		const root = await backupRoot(manifest);
		expect(first.record).toMatchObject({ kind: 'full', sequence: 0, root, size: 100 });
		expect(first.name).toBe(`Belege-Backup_2026-12-23_${root.slice(-8)}.belege`);
		expect(first.next.chain.base).toBe(root);
		expect(first.next.started).toBe(at.toISOString());

		const second = /** @type {any} */ (
			await nextLocalFile({ state: first.next, build, appVersion: 't', now: () => at })
		);
		expect(second.record).toMatchObject({ kind: 'increment', sequence: 1, root });
		expect(second.name).toBe(`Belege-Backup_2026-12-23_${root.slice(-8)}_1.belege`);
		expect(second.next.chain.sequence).toBe(1);
		expect(second.next.chain.files).toEqual(['f1', 'f2']);
		expect(second.next.started).toBe(at.toISOString());
		expect(build.asked).toEqual({ full: 1, increment: 1 });
	});

	it('nothing new: no file; a chain that does not fit, or `full`: a new full backup', async () => {
		const build = builder({ nothingNew: true });
		const first = /** @type {any} */ (
			await nextLocalFile({ state: { chain: null, last: null }, build, appVersion: 't' })
		);
		expect(await nextLocalFile({ state: first.next, build, appVersion: 't' })).toBeNull();
		const again = await nextLocalFile({ state: first.next, build, appVersion: 't', full: true });
		expect(again?.record.kind).toBe('full');
		const moved = builder({ fits: false });
		expect(
			(await nextLocalFile({ state: first.next, build: moved, appVersion: 't' }))?.record.kind
		).toBe('full');
	});

	it('keeps each device’s way apart in the sealed settings, and lists every last file', async () => {
		const settings = /** @type {any} */ (memorySettings());
		const build = builder();
		const file = /** @type {any} */ (
			await nextLocalFile({
				state: { chain: null, last: null },
				build,
				appVersion: 't',
				now: () => at
			})
		);
		await saveLocal(settings, 'aaaaaaaaaaaa', 'folder', file.next);
		expect((await loadLocal(settings, 'aaaaaaaaaaaa', 'folder')).chain?.base).toBe(
			file.record.root
		);
		expect((await loadLocal(settings, 'aaaaaaaaaaaa', 'download')).chain).toBeNull();
		expect((await loadLocal(settings, 'bbbbbbbbbbbb', 'folder')).chain).toBeNull();
		expect(localKey('aaaaaaaaaaaa', 'folder')).toBe('backup/local/aaaaaaaaaaaa/folder');
		expect(await allLocalRecords(settings)).toEqual([
			{ ...file.record, device: 'aaaaaaaaaaaa', target: 'folder' }
		]);
	});

	it('names this device once, at random, and keeps the name', () => {
		/** @type {Record<string, string>} */
		const kept = {};
		const storage = /** @type {any} */ ({
			getItem: (/** @type {string} */ k) => kept[k] ?? null,
			setItem: (/** @type {string} */ k, /** @type {string} */ v) => (kept[k] = v)
		});
		const id = deviceId(storage);
		expect(id).toMatch(/^[0-9a-f]{12}$/);
		expect(deviceId(storage)).toBe(id);
	});
});
