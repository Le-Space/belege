// SPDX-License-Identifier: AGPL-3.0-or-later
// The realised result of each disposal (belege#1224): proceeds as booked
// against the acquisition cost by FIFO and by the moving average. Made-up
// movements and amounts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cutoffAt, holdingsAt } from '../src/index.js';
import { mv, units } from './support.js';

const END = cutoffAt({ date: '2026-12-31' });

/** @param {any[]} movements @param {'asset' | 'wallet'} [scope] */
const disposals = (movements, scope) => holdingsAt({ movements, cutoff: END, scope }).disposals;

test('buy, buy, sell: the result by FIFO and by the average', () => {
	const [d] = disposals([
		mv('Wallet A', 'FIL', '10', 4000, '2026-02-01T10:00:00Z'),
		mv('Wallet A', 'FIL', '10', 6000, '2026-03-01T10:00:00Z'),
		mv('Wallet A', 'FIL', '-5', -3500, '2026-04-01T10:00:00Z')
	]);
	assert.equal(d.units, units('5', 18));
	assert.equal(d.proceeds, 3500);
	// FIFO: 5 of the first lot (4.000 for 10) → 2.000
	assert.deepEqual(d.cost, { fifo: 2000, average: 2500 });
	assert.deepEqual(d.result, { fifo: 1500, average: 1000 });
	assert.deepEqual(d.unknown, { fifo: null, average: null });
	assert.equal(d.at, '2026-04-01T10:00:00Z');
});

test('a loss is negative', () => {
	const [d] = disposals([
		mv('Wallet A', 'FIL', '10', 5000, '2026-02-01'),
		mv('Wallet A', 'FIL', '-10', -3000, '2026-03-01')
	]);
	assert.deepEqual(d.result, { fifo: -2000, average: -2000 });
});

test('a swap: the outgoing side is a disposal, the incoming side an acquisition at its value', () => {
	const ds = disposals([
		mv('Wallet A', 'FIL', '10', 2000, '2026-02-01T10:00:00Z'),
		// swap 10 FIL for 30 USDC worth 2.800
		mv('Wallet A', 'FIL', '-10', -2800, '2026-03-01T10:00:00Z'),
		mv('Wallet A', 'USDC', '30', 2800, '2026-03-01T10:00:00Z'),
		// a payment of 10 USDC worth 900
		mv('Wallet A', 'USDC', '-10', -900, '2026-04-01T10:00:00Z')
	]);
	assert.deepEqual(
		ds.map((d) => [d.asset, d.result.fifo]),
		[
			['FIL', 800],
			// 10 of 30 USDC that cost 2.800 → 933
			['USDC', -33]
		]
	);
});

test('an own transfer is no disposal and moves the cost to the receiver', () => {
	const ds = disposals(
		[
			mv('Wallet A', 'FIL', '10', 1000, '2026-02-01T10:00:00Z'),
			mv('Wallet A', 'FIL', '-10', -1500, '2026-03-01T10:00:00Z', { transfer: true }),
			mv('Wallet B', 'FIL', '10', 1500, '2026-03-01T10:00:00Z', { transfer: true }),
			mv('Wallet B', 'FIL', '-4', -800, '2026-04-01T10:00:00Z')
		],
		'wallet'
	);
	assert.equal(ds.length, 1);
	assert.equal(ds[0].account, 'Wallet B');
	// the cost travelled: 4 of 10 at 1.000 → 400
	assert.deepEqual(ds[0].cost, { fifo: 400, average: 400 });
	assert.deepEqual(ds[0].result, { fifo: 400, average: 400 });
});

test('a network fee is a disposal too, with its own small result', () => {
	const ds = disposals([
		mv('Wallet A', 'FIL', '10', 1000, '2026-02-01T10:00:00Z'),
		mv('Wallet A', 'FIL', '-1', -150, '2026-02-02T10:00:00Z')
	]);
	assert.deepEqual(ds[0].result, { fifo: 50, average: 50 });
});

test('units that came in without a euro value: the result is not known, not guessed', () => {
	const missing = { ...mv('Wallet A', 'FIL', '10', 0, '2026-02-01'), costMissing: true };
	const ds = disposals([
		missing,
		mv('Wallet A', 'FIL', '10', 1000, '2026-02-02'),
		mv('Wallet A', 'FIL', '-5', -800, '2026-03-01'),
		mv('Wallet A', 'FIL', '-10', -1600, '2026-03-02')
	]);
	// FIFO: the first 5 from the lot without value → unknown; then 5 unknown + 5 known → unknown
	assert.deepEqual(ds[0].unknown, { fifo: 'cost-missing', average: 'cost-missing' });
	assert.deepEqual(ds[0].result, { fifo: null, average: null });
	assert.equal(ds[1].unknown.fifo, 'cost-missing');
});

test('FIFO knows the result once the lots without value are gone; the average does not', () => {
	const missing = { ...mv('Wallet A', 'FIL', '10', 0, '2026-02-01'), costMissing: true };
	const ds = disposals([
		missing,
		mv('Wallet A', 'FIL', '10', 1000, '2026-02-02'),
		mv('Wallet A', 'FIL', '-10', -800, '2026-03-01'),
		mv('Wallet A', 'FIL', '-5', -800, '2026-03-02')
	]);
	assert.equal(ds[1].unknown.fifo, null);
	assert.equal(ds[1].result.fifo, 300);
	assert.equal(ds[1].unknown.average, 'cost-missing');
});

test('more out than held, or a disposal without its own value, is said so', () => {
	const noValue = { ...mv('Wallet A', 'FIL', '-1', 0, '2026-03-02'), costMissing: true };
	const ds = disposals([
		mv('Wallet A', 'FIL', '1', 100, '2026-02-01'),
		mv('Wallet A', 'FIL', '-2', -300, '2026-03-01'),
		mv('Wallet A', 'FIL', '1', 100, '2026-03-02'),
		noValue
	]);
	assert.deepEqual(ds[0].unknown, { fifo: 'negative', average: 'negative' });
	assert.deepEqual(ds[1].unknown, { fifo: 'value-missing', average: 'value-missing' });
});

test('the euro values booked plus the results leave nothing at quantity 0', () => {
	const movements = [
		mv('Wallet A', 'FIL', '10', 4000, '2026-02-01T10:00:00Z'),
		mv('Wallet A', 'FIL', '7', 6300, '2026-03-01T10:00:00Z'),
		mv('Wallet A', 'FIL', '-0.001', -1, '2026-03-05T10:00:00Z'),
		mv('Wallet A', 'FIL', '-12', -9000, '2026-04-01T10:00:00Z'),
		mv('Wallet A', 'FIL', '-4.999', -3100, '2026-05-01T10:00:00Z')
	];
	for (const method of /** @type {const} */ (['fifo', 'average'])) {
		const booked = movements.reduce((s, m) => s + m.costCents, 0);
		const results = disposals(movements).reduce((s, d) => s + Number(d.result[method]), 0);
		// what came in, minus what went out at its value, plus the gains, minus the losses
		assert.equal(booked + results, 0, method);
	}
});
