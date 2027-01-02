// Who had seen what in a log (concurrent.js): the numbers say the same as
// following every link, on made-up logs of devices that write apart and meet –
// and cost little on a large one.
import { describe, expect, it } from 'vitest';

import { ancestry, forkedRecords } from './concurrent.js';

/** @param {number} seed */
const random = (seed) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

/**
 * @param {number} count
 * @param {number} devices
 * @param {number} every how many writes lie between two meetings
 * @param {() => number} rnd
 */
function madeUpLog(count, devices, every, rnd) {
	/** @type {any[]} */
	const all = [];
	const time = new Map();
	const wrote = Array.from({ length: devices }, () => new Array(devices).fill(0));
	/** @type {Map<string, { device: number, n: number, seen: number[] }>[]} */
	const heads = Array.from({ length: devices }, () => new Map());
	for (let i = 0; i < count; i++) {
		const d = Math.floor(rnd() * devices);
		if (devices > 1 && rnd() < 1 / every) {
			const other = (d + 1 + Math.floor(rnd() * (devices - 1))) % devices;
			const both = new Map([...heads[d], ...heads[other]]);
			for (const [h, x] of [...both])
				for (const [g, y] of both) if (g !== h && y.seen[x.device] >= x.n) both.delete(h);
			heads[d] = both;
			wrote[d] = wrote[d].map((n, k) => Math.max(n, wrote[other][k]));
		}
		wrote[d][d]++;
		const next = [...heads[d].keys()];
		const at = 1 + Math.max(0, ...next.map((h) => time.get(h)));
		const hash = `h${i}`;
		const key = `k${Math.floor(rnd() * (count / 3))}`;
		all.push({
			hash,
			next,
			clock: { time: at },
			payload: { op: 'PUT', key, value: { id: key, updatedAt: '2026-09-02' } }
		});
		time.set(hash, at);
		heads[d] = new Map([[hash, { device: d, n: wrote[d][d], seen: [...wrote[d]] }]]);
	}
	return all;
}

describe('ancestry', () => {
	it('says what following every link says', () => {
		const rnd = random(7);
		let wrong = 0;
		let apart = 0;
		for (let round = 0; round < 40; round++) {
			const log = madeUpLog(100, 2 + (round % 3), 6, rnd);
			const { knew } = /** @type {NonNullable<ReturnType<typeof ancestry>>} */ (ancestry(log));
			/** @type {Map<string, Set<string>>} */
			const reached = new Map();
			for (const e of log) {
				reached.set(
					e.hash,
					new Set(e.next.flatMap((/** @type {string} */ h) => [h, ...(reached.get(h) ?? [])]))
				);
			}
			for (const a of log)
				for (const b of log) {
					const truth = reached.get(a.hash)?.has(b.hash) ?? false;
					if (knew(a.hash, b.hash) !== truth) wrong++;
					if (!truth) apart++;
				}
		}
		expect(wrong).toBe(0);
		expect(apart).toBeGreaterThan(1000);
	});

	it('says nothing about a log with a gap', () => {
		expect(ancestry([{ hash: 'b', next: ['a'], clock: { time: 2 } }])).toBeNull();
	});
});

describe('forkedRecords', () => {
	it('finds none in a log written by one device', () => {
		const log = madeUpLog(300, 1, 5, random(3));
		expect(forkedRecords(log, [...log].reverse(), '').size).toBe(0);
	});

	it('goes through a large log in a moment', () => {
		const log = madeUpLog(50_000, 3, 25, random(5));
		const newest = [...log].reverse();
		const start = performance.now();
		const found = forkedRecords(log, newest, '');
		const ms = performance.now() - start;
		expect(found.size).toBeGreaterThan(0);
		// Far above what it takes, so a busy machine does not fail it.
		expect(ms).toBeLessThan(5000);
	});
});
