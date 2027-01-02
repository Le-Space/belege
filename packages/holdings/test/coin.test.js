// SPDX-License-Identifier: AGPL-3.0-or-later
// Two tokens of one symbol are two coins; one coin under one symbol stays one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coinOf, cutoffAt, holdingsAt, valuationSeries, valueHoldings } from '../src/index.js';
import { mv, sameSymbol, units } from './support.js';

const END = cutoffAt({ date: '2025-12-31' });
const rate = (/** @type {string} */ r) => ({ rate: r, source: 'manual', at: 'x' });

test('each coin has its own pool, by both methods', () => {
	const h = holdingsAt({ movements: sameSymbol(), cutoff: END });
	assert.deepEqual(
		h.pools.map((p) => [p.key, coinOf(p), p.asset, p.units, p.cost]),
		[
			['FIL', 'FIL', 'FIL', units('10', 18), { fifo: 10000, average: 10000 }],
			['FIL@x:a', 'FIL@x:a', 'FIL', units('10', 18), { fifo: 2000, average: 2000 }],
			['FIL@x:b', 'FIL@x:b', 'FIL', units('9', 18), { fifo: 100, average: 96 }]
		]
	);
	// A movement that names no coin is of its asset, and nothing computed from it names one.
	assert.equal('coin' in h.pools[0], false);
	assert.deepEqual(
		h.rows.map((r) => [r.account, r.pool]),
		[
			['Exchange C', 'FIL'],
			['Wallet D', 'FIL'],
			['Wallet A', 'FIL@x:a'],
			['Wallet B', 'FIL@x:b']
		]
	);
});

test('a disposal takes the cost of its own coin', () => {
	const [d] = holdingsAt({ movements: sameSymbol(), cutoff: END }).disposals;
	assert.deepEqual(
		[d.coin, d.cost, d.result],
		['FIL@x:b', { fifo: 50, average: 54 }, { fifo: 250, average: 246 }]
	);
});

test('a transfer carries cost within its coin only', () => {
	const h = holdingsAt({ movements: sameSymbol(), cutoff: END });
	// Wallet B received another token a minute after the listed one left: not its other side.
	assert.deepEqual(
		h.transfers.map((t) => [t.account, t.side, t.paired, t.cost.fifo]),
		[
			['Exchange C', 'out', units('4', 18), 4000],
			['Wallet B', 'in', '0', 50],
			['Wallet D', 'in', units('4', 18), 4000]
		]
	);
	assert.deepEqual(
		h.warnings.map((w) => [w.code, w.asset, w.coin]),
		[['unpaired-in', 'FIL', 'FIL@x:b']]
	);
});

test('each coin is valued at its own rate; one without a rate takes none from another', () => {
	const holdings = holdingsAt({ movements: sameSymbol(), cutoff: END });
	const v = valueHoldings({
		holdings,
		method: 'fifo',
		rates: { FIL: rate('4'), 'FIL@x:a': rate('1') }
	});
	assert.deepEqual(
		Object.entries(v.assets).map(([coin, a]) => [coin, a.asset, a.value, a.writeDown, a.complete]),
		[
			['FIL', 'FIL', 4000, 6000, true],
			['FIL@x:a', 'FIL', 1000, 1000, true],
			['FIL@x:b', 'FIL', 0, 0, false]
		]
	);
	assert.deepEqual(v.warnings.at(-1), { code: 'no-rate', asset: 'FIL', coin: 'FIL@x:b' });
});

test('a write-down is carried and released within its coin', () => {
	const [, v] = valuationSeries({
		movements: [
			...sameSymbol(),
			{ ...mv('Wallet A', 'FIL', '-5', 700, '2026-03-01T10:00:00Z'), coin: 'FIL@x:a' }
		],
		method: 'fifo',
		dates: ['2025-12-31', '2026-12-31'].map((date) => ({
			cutoff: cutoffAt({ date }),
			rates: { FIL: rate('4'), 'FIL@x:a': rate('1'), 'FIL@x:b': rate('9') }
		}))
	});
	assert.deepEqual(
		v.released.map((r) => [r.coin, r.released.fifo]),
		[['FIL@x:a', 500]]
	);
	assert.deepEqual(
		v.pools.map((p) => [p.key, p.fifo.carried, p.fifo.change]),
		[
			['FIL', 6000, 0],
			['FIL@x:a', 500, 0],
			['FIL@x:b', 0, 0]
		]
	);
});

test('per wallet, two coins on one account are two pools', () => {
	const h = holdingsAt({
		scope: 'wallet',
		cutoff: END,
		movements: [
			mv('Wallet A', 'FIL', '1', 100, '2025-01-01'),
			{ ...mv('Wallet A', 'FIL', '1', 700, '2025-01-02'), coin: 'FIL@x:a' }
		]
	});
	assert.deepEqual(
		h.pools.map((p) => [p.key, p.cost.fifo]),
		[
			['Wallet A|FIL', 100],
			['Wallet A|FIL@x:a', 700]
		]
	);
});
