// SPDX-License-Identifier: AGPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allocate, cutoffAt, holdingsAt } from '../src/index.js';
import { mv, units } from './support.js';

const END = cutoffAt({ date: '2026-12-31' });

/** @param {import('../src/holdings.js').Holdings} h @param {string} key */
const pool = (h, key) => h.pools.find((p) => p.key === key);

test('FIFO and the moving average side by side', () => {
	const h = holdingsAt({
		cutoff: END,
		movements: [
			mv('Wallet A', 'FIL', '10', 4000, '2026-02-01T10:00:00Z'),
			mv('Wallet A', 'FIL', '10', 6000, '2026-03-01T10:00:00Z'),
			mv('Wallet A', 'FIL', '-5', -3000, '2026-04-01T10:00:00Z')
		]
	});
	const p = pool(h, 'FIL');
	assert.equal(p.units, units('15', 18));
	// FIFO: 5 of the first lot gone (2.000) → 2.000 + 6.000
	assert.equal(p.cost.fifo, 8000);
	// average: 10.000 × 15/20
	assert.equal(p.cost.average, 7500);
	assert.deepEqual(h.warnings, []);
});

test('the average moves: each disposal at the cost per unit of its moment', () => {
	const h = holdingsAt({
		cutoff: END,
		movements: [
			mv('Wallet A', 'FIL', '10', 1000, '2026-01-01'),
			mv('Wallet A', 'FIL', '-5', 0, '2026-02-01'), // 500 gone, 5 at 100 left
			mv('Wallet A', 'FIL', '5', 1500, '2026-03-01'), // 10 at 2.000
			mv('Wallet A', 'FIL', '-5', 0, '2026-04-01') // 1.000 gone
		]
	});
	assert.equal(pool(h, 'FIL').cost.average, 1000);
	// FIFO: the first 10 are gone, the 5 of March remain
	assert.equal(pool(h, 'FIL').cost.fifo, 1500);
});

test('network fees take quantity and cost like any disposal', () => {
	const h = holdingsAt({
		cutoff: END,
		movements: [
			mv('Wallet A', 'FIL', '12.5', 5000, '2026-05-01T08:00:00Z'),
			mv('Wallet A', 'FIL', '-0.0001', -1, '2026-05-02T08:00:00Z'),
			mv('Wallet A', 'FIL', '-0.0001', -1, '2026-05-03T08:00:00Z')
		]
	});
	const p = pool(h, 'FIL');
	assert.equal(p.units, units('12.4998', 18));
	// 5.000 × 0.0001/12.5 is 0.04 cents each: rounded, nothing of the cost goes
	assert.equal(p.cost.average, 5000);
	assert.equal(p.cost.fifo, 5000);
});

test('a swap: what goes out is disposed of, what comes in costs its booked value', () => {
	const h = holdingsAt({
		cutoff: END,
		movements: [
			mv('Wallet A', 'USDC', '1000', 92000, '2026-06-01T09:00:00Z'),
			mv('Wallet A', 'USDC', '-400', -36000, '2026-07-01T09:00:00Z'),
			mv('Wallet A', 'FIL', '80', 36000, '2026-07-01T09:00:00Z')
		]
	});
	assert.equal(pool(h, 'USDC').cost.fifo, 55200);
	assert.equal(pool(h, 'USDC').cost.average, 55200);
	assert.equal(pool(h, 'FIL').cost.fifo, 36000);
});

test('an own transfer moves cost, it does not create it', () => {
	const movements = [
		mv('Wallet A', 'FIL', '10', 3000, '2026-01-10T12:00:00Z'),
		mv('Wallet A', 'FIL', '10', 5000, '2026-02-10T12:00:00Z'),
		mv('Wallet A', 'FIL', '-12', -9000, '2026-08-01T12:00:00Z', { transfer: true }),
		// the receiving side is booked at the day's value; that is not its cost
		mv('Wallet B', 'FIL', '12', 9000, '2026-08-01T12:05:00Z', { transfer: true })
	];
	const asset = holdingsAt({ cutoff: END, movements });
	assert.equal(pool(asset, 'FIL').cost.fifo, 8000);
	assert.equal(pool(asset, 'FIL').cost.average, 8000);
	assert.deepEqual(
		asset.rows.map((r) => [r.account, r.units, r.cost.fifo]),
		[
			['Wallet A', units('8', 18), 3200],
			['Wallet B', units('12', 18), 4800]
		],
		'scope asset: the cost in proportion to the quantity'
	);

	const wallet = holdingsAt({ cutoff: END, movements, scope: 'wallet' });
	// FIFO per wallet: B got all 10 of January (3.000) and 2 of February (1.000)
	assert.equal(pool(wallet, 'Wallet B|FIL').cost.fifo, 4000);
	assert.equal(pool(wallet, 'Wallet A|FIL').cost.fifo, 4000);
	// average per wallet: 8.000 / 20 per unit
	assert.equal(pool(wallet, 'Wallet B|FIL').cost.average, 4800);
	assert.equal(pool(wallet, 'Wallet A|FIL').cost.average, 3200);
	assert.deepEqual(wallet.warnings, []);
});

test('a transfer received back keeps its place in the FIFO order', () => {
	const h = holdingsAt({
		cutoff: END,
		movements: [
			mv('Wallet A', 'FIL', '1', 100, '2026-01-01T00:00:00Z'),
			mv('Wallet A', 'FIL', '-1', 0, '2026-02-01T00:00:00Z', { transfer: true }),
			mv('Wallet A', 'FIL', '1', 900, '2026-03-01T00:00:00Z'),
			mv('Wallet B', 'FIL', '1', 0, '2026-04-01T00:00:00Z', { transfer: true }),
			mv('Wallet B', 'FIL', '-1', 0, '2026-05-01T00:00:00Z')
		]
	});
	// the January lot (100) is older than March's and goes first
	assert.equal(pool(h, 'FIL').cost.fifo, 900);
});

test('what counts is up to the cut-off instant in the books time zone', () => {
	const movements = [
		mv('Wallet A', 'FIL', '1', 100, '2026-12-31T22:30:00Z'), // 23:30 Berlin
		mv('Wallet A', 'FIL', '1', 100, '2026-12-31T23:30:00Z'), // 00:30 on 1 Jan in Berlin
		mv('Wallet A', 'FIL', '1', 100, '2027-01-01')
	];
	assert.equal(pool(holdingsAt({ cutoff: END, movements }), 'FIL').units, units('1', 18));
	const utc = cutoffAt({ date: '2026-12-31', timeZone: 'UTC' });
	assert.equal(pool(holdingsAt({ cutoff: utc, movements }), 'FIL').units, units('2', 18));
});

test('what does not add up is reported', () => {
	const h = holdingsAt({
		cutoff: END,
		movements: [
			mv('Wallet A', 'FIL', '1', 100, '2026-01-01'),
			mv('Wallet A', 'FIL', '-3', 0, '2026-02-01'),
			mv('Wallet A', 'USDC', '-5', 0, '2026-03-01T00:00:00Z', { transfer: true }),
			mv('Wallet B', 'USDC', '7', 700, '2026-03-01T00:01:00Z', { transfer: true }),
			{
				id: 'broken',
				account: 'Wallet A',
				asset: 'FIL',
				decimals: 18,
				units: '1.5',
				day: '2026-01-01'
			}
		]
	});
	const codes = h.warnings.map((w) => `${w.code}:${w.asset ?? ''}:${w.account ?? ''}`).sort();
	assert.deepEqual(codes, [
		'invalid:FIL:Wallet A',
		'negative:FIL:Wallet A',
		'negative:USDC:Wallet A',
		'unpaired-in:USDC:Wallet B'
	]);
	// FIL went below zero: no cost is left, none made up
	assert.equal(pool(h, 'FIL').cost.fifo, 0);
	// the 5 sent arrive without cost (nothing was there); the 2 beyond them cost their share
	assert.equal(pool(h, 'USDC').cost.fifo, 200);
	assert.equal(pool(h, 'USDC').cost.average, 200);
});

test('a send not received by the date is on its way, out of every pool', () => {
	const h = holdingsAt({
		cutoff: END,
		movements: [
			mv('Wallet A', 'FIL', '4', 400, '2026-01-01'),
			mv('Wallet A', 'FIL', '-1', 0, '2026-12-31T22:00:00Z', { transfer: true }),
			mv('Wallet B', 'FIL', '1', 0, '2027-01-01T01:00:00Z', { transfer: true })
		]
	});
	assert.equal(pool(h, 'FIL').cost.fifo, 300);
	assert.deepEqual(
		h.warnings.map((w) => w.code),
		['unpaired-out']
	);
});

test('what is still held from the earlier date, by method', () => {
	const since = cutoffAt({ date: '2025-12-31' });
	const h = holdingsAt({
		cutoff: END,
		since,
		movements: [
			mv('Wallet A', 'FIL', '10', 1000, '2025-06-01'),
			mv('Wallet A', 'FIL', '10', 2000, '2026-02-01'),
			mv('Wallet A', 'FIL', '-5', 0, '2026-03-01')
		]
	});
	const p = pool(h, 'FIL');
	assert.equal(p.fromPrevious.fifo, units('5', 18));
	// average: 10 of 20 were from before, 5 of 20 sold → 7.5
	assert.equal(p.fromPrevious.average, units('7.5', 18));
});

test('allocate splits exactly', () => {
	assert.deepEqual(allocate(100n, [1n, 1n, 1n]), [34n, 33n, 33n]);
	assert.deepEqual(allocate(-7n, [2n, 1n]), [-5n, -2n]);
	assert.deepEqual(allocate(5n, [0n, 0n]), [0n, 0n]);
});
