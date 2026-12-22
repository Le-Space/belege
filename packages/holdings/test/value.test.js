// SPDX-License-Identifier: AGPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cutoffAt, holdingsAt, marketCents, valuationSeries, valueHoldings } from '../src/index.js';
import { mv, units } from './support.js';

const END = cutoffAt({ date: '2026-12-31' });
const rate = (/** @type {string} */ r) => ({
	rate: r,
	source: 'kraken',
	at: '2026-12-31T22:59:00Z'
});

const bought = [
	mv('Wallet A', 'FIL', '10', 4000, '2026-02-01T10:00:00Z'),
	mv('Wallet A', 'FIL', '10', 6000, '2026-03-01T10:00:00Z'),
	mv('Wallet A', 'FIL', '-5', -3000, '2026-04-01T10:00:00Z')
];

test('market value: quantity × rate in cents, half away from zero', () => {
	assert.equal(marketCents(BigInt(units('12.5', 18)), 18, '3.21'), 4013);
	assert.equal(marketCents(BigInt(units('1000', 6)), 6, '0.9234'), 92340);
	assert.equal(marketCents(1n, 18, '1'), 0);
});

test('lower of cost or market: a write-down when the market is below cost', () => {
	const v = valueHoldings({
		holdings: holdingsAt({ cutoff: END, movements: bought }),
		rates: { FIL: rate('5') },
		method: 'fifo'
	});
	const p = v.pools[0];
	assert.equal(p.fifo.market, 7500);
	assert.deepEqual(
		[p.fifo.cost, p.fifo.value, p.fifo.writeDown, p.fifo.change],
		[8000, 7500, 500, -500]
	);
	// the average costs 7.500: no write-down
	assert.deepEqual(
		[p.average.cost, p.average.value, p.average.writeDown, p.average.change],
		[7500, 7500, 0, 0]
	);
	assert.equal(v.total.writeDownNow, 500);
	assert.equal(v.byMethod.average.writeDownNow, 0);
	assert.equal(v.method, 'fifo');
});

test('a market above cost leaves the cost: no gain shown', () => {
	const v = valueHoldings({
		holdings: holdingsAt({ cutoff: END, movements: bought }),
		rates: { FIL: rate('9.99') }
	});
	assert.equal(v.method, 'average');
	assert.equal(v.total.value, 7500);
	assert.equal(v.total.market, 14985);
	assert.equal(v.total.writeDown, 0);
});

test('a write-up when the rate rose again, at most back to cost', () => {
	const movements = [
		mv('Wallet A', 'FIL', '10', 10000, '2025-03-01'),
		mv('Wallet B', 'USDC', '1000', 92000, '2025-03-01')
	];
	const [y1, y2, y3] = valuationSeries({
		movements,
		dates: [
			{ cutoff: cutoffAt({ date: '2025-12-31' }), rates: { FIL: rate('4'), USDC: rate('0.95') } },
			{ cutoff: cutoffAt({ date: '2026-12-31' }), rates: { FIL: rate('7'), USDC: rate('0.9') } },
			{ cutoff: cutoffAt({ date: '2027-12-31' }), rates: { FIL: rate('15'), USDC: rate('0.9') } }
		]
	});
	const fil = (/** @type {any} */ v) => v.pools.find((p) => p.asset === 'FIL').average;
	assert.deepEqual([fil(y1).value, fil(y1).writeDown, fil(y1).change], [4000, 6000, -6000]);
	assert.deepEqual([fil(y2).value, fil(y2).carried, fil(y2).change], [7000, 6000, 3000]);
	// back to cost and no further
	assert.deepEqual([fil(y3).value, fil(y3).carried, fil(y3).change], [10000, 3000, 3000]);
	// USDC: cost 920, market 950 → 900 → 900
	const usdc = (/** @type {any} */ v) => v.pools.find((p) => p.asset === 'USDC').average;
	assert.deepEqual([usdc(y1).value, usdc(y1).change], [92000, 0]);
	assert.deepEqual([usdc(y2).value, usdc(y2).change], [90000, -2000]);
	assert.deepEqual([usdc(y3).value, usdc(y3).change], [90000, 0]);
	assert.equal(y2.total.writeUp, 3000);
	assert.equal(y2.total.writeDownNow, 2000);
});

test('the write-down carried goes with what is still held from the earlier date', () => {
	const [, y2] = valuationSeries({
		movements: [
			mv('Wallet A', 'FIL', '10', 10000, '2025-03-01'),
			mv('Wallet A', 'FIL', '-5', 0, '2026-02-01'),
			mv('Wallet A', 'FIL', '5', 2500, '2026-06-01')
		],
		method: 'fifo',
		dates: [
			{ cutoff: cutoffAt({ date: '2025-12-31' }), rates: { FIL: rate('4') } },
			{ cutoff: cutoffAt({ date: '2026-12-31' }), rates: { FIL: rate('6') } }
		]
	});
	const p = y2.pools[0].fifo;
	// 5 from 2025 left (cost 5.000, written down by 3.000 then) + 5 bought at 2.500
	assert.equal(p.cost, 7500);
	assert.equal(p.carried, 3000);
	// market 6.000: book value before 4.500 → write-up of 1.500
	assert.deepEqual([p.value, p.change], [6000, 1500]);
});

test('rows share the pool value in proportion; totals per asset and overall', () => {
	const v = valueHoldings({
		holdings: holdingsAt({
			cutoff: END,
			movements: [
				mv('Wallet A', 'FIL', '10', 3000, '2026-01-10'),
				mv('Wallet A', 'FIL', '-5', 0, '2026-08-01T12:00:00Z', { transfer: true }),
				mv('Wallet B', 'FIL', '5', 0, '2026-08-01T12:01:00Z', { transfer: true }),
				mv('Wallet B', 'USDC', '1000', 92000, '2026-09-01')
			]
		}),
		rates: { FIL: rate('0.25'), USDC: rate('0.9') }
	});
	assert.deepEqual(
		v.rows.map((r) => [r.account, r.asset, r.average.cost, r.average.market, r.average.value]),
		[
			['Wallet A', 'FIL', 1500, 125, 125],
			['Wallet B', 'FIL', 1500, 125, 125],
			['Wallet B', 'USDC', 92000, 90000, 90000]
		]
	);
	assert.equal(v.assets.FIL.value, 250);
	assert.equal(v.assets.FIL.units, units('10', 18));
	assert.equal(v.total.value, 90250);
	assert.equal(v.total.writeDownNow, 2750 + 2000);
	assert.equal(v.total.complete, true);
});

test('without a rate there is no value, and the total says it is incomplete', () => {
	const v = valueHoldings({
		holdings: holdingsAt({ cutoff: END, movements: bought }),
		rates: {}
	});
	assert.equal(v.pools[0].average.value, null);
	assert.equal(v.total.complete, false);
	assert.deepEqual(
		v.warnings.map((w) => w.code),
		['no-rate']
	);
	const bad = valueHoldings({
		holdings: holdingsAt({ cutoff: END, movements: bought }),
		rates: { FIL: { rate: '-1', source: 'manual', at: '2026-12-31T22:59:59Z' } }
	});
	assert.deepEqual(
		bad.warnings.map((w) => w.code),
		['bad-rate']
	);
});

test('a rate set by hand is carried with its reason', () => {
	const r = {
		rate: '3',
		source: 'manual',
		at: '2026-12-31T22:59:59Z',
		reason: 'no market that day'
	};
	const v = valueHoldings({
		holdings: holdingsAt({ cutoff: END, movements: bought }),
		rates: { FIL: r }
	});
	assert.deepEqual(v.rows[0].rate, r);
});
