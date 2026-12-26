// SPDX-License-Identifier: AGPL-3.0-or-later
// An own transfer moves units at cost: each side is listed with the cost
// that moved, by both methods, so the books can book it at that cost and not
// at the day's value. Made-up movements.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cutoffAt, holdingsAt, valuationSeries } from '../src/index.js';
import { mv } from './support.js';

const END = cutoffAt({ date: '2026-12-31' });
const T = { transfer: true };
/** @param {ReturnType<typeof mv>[]} movements @param {'asset' | 'wallet'} [scope] */
const at = (movements, scope = 'asset') => holdingsAt({ movements, cutoff: END, scope });

test('bought at two prices, a part sent: FIFO takes the oldest lot, the average the mean', () => {
	const out = mv('Wallet A', 'FIL', '-5', -9000, '2026-04-01T10:00:00Z', T);
	const inn = mv('Wallet B', 'FIL', '5', 9100, '2026-04-01T10:02:00Z', T);
	const h = at([
		mv('Wallet A', 'FIL', '10', 4000, '2026-02-01T10:00:00Z'),
		mv('Wallet A', 'FIL', '10', 6000, '2026-03-01T10:00:00Z'),
		out,
		inn
	]);
	assert.deepEqual(
		h.transfers.map((t) => [t.id, t.side, t.paired, t.cost.fifo, t.cost.average]),
		[
			[out.id, 'out', out.units.slice(1), 2000, 2500],
			[inn.id, 'in', inn.units, 2000, 2500]
		]
	);
	// neither the day's value of the send (9.000) nor of the receipt (9.100) is anywhere
	for (const t of h.transfers) assert.deepEqual(t.unknown, { fifo: null, average: null });
	assert.equal(h.disposals.length, 0);
	// the pool's cost is untouched
	assert.deepEqual(h.pools[0].cost, { fifo: 10000, average: 10000 });
});

test('per wallet: the cost leaves one pool and arrives on the other, both sides the same', () => {
	const h = at(
		[
			mv('Wallet A', 'FIL', '10', 4000, '2026-02-01T10:00:00Z'),
			mv('Wallet A', 'FIL', '10', 6000, '2026-03-01T10:00:00Z'),
			mv('Wallet A', 'FIL', '-5', -9000, '2026-04-01T10:00:00Z', T),
			mv('Wallet B', 'FIL', '5', 9100, '2026-04-03T10:00:00Z', T)
		],
		'wallet'
	);
	const [o, i] = h.transfers;
	assert.deepEqual(o.cost, i.cost);
	assert.deepEqual(
		h.rows.map((r) => [r.account, r.cost.fifo, r.cost.average]),
		[
			['Wallet A', 8000, 7500],
			['Wallet B', 2000, 2500]
		]
	);
});

test('a send whose receipt is not in the movements: at cost, nothing paired, reported', () => {
	const h = at([
		mv('Wallet A', 'FIL', '10', 4000, '2026-02-01T10:00:00Z'),
		mv('Wallet A', 'FIL', '-4', -8000, '2026-04-01T10:00:00Z', T)
	]);
	assert.equal(h.transfers[0].paired, '0');
	assert.deepEqual(h.transfers[0].cost, { fifo: 1600, average: 1600 });
	assert.equal(h.warnings[0].code, 'unpaired-out');
});

test('a receipt without a send came in as an acquisition: its value is its cost', () => {
	const h = at([mv('Wallet B', 'FIL', '4', 8000, '2026-04-01T10:00:00Z', T)]);
	assert.equal(h.transfers[0].paired, '0');
	assert.deepEqual(h.transfers[0].cost, { fifo: 8000, average: 8000 });
	assert.deepEqual(h.transfers[0].unknown, { fifo: null, average: null });
});

test('fewer units arrive than were sent: the receipt carries their part of the cost', () => {
	const h = at([
		mv('Wallet A', 'USDC', '100', 9000, '2026-02-01T10:00:00Z'),
		mv('Wallet A', 'USDC', '-100', -9500, '2026-04-01T10:00:00Z', T),
		mv('Wallet B', 'USDC', '99', 9400, '2026-04-01T10:05:00Z', T)
	]);
	const [o, i] = h.transfers;
	assert.equal(o.paired, '99000000');
	assert.deepEqual(o.cost, { fifo: 9000, average: 9000 });
	assert.deepEqual(i.cost, { fifo: 8910, average: 8910 });
	assert.equal(h.warnings.find((w) => w.code === 'unpaired-out')?.units, '1000000');
});

test('cost not known: units that came in without a value, or more sent than held', () => {
	const noValue = at([
		{ ...mv('Wallet A', 'FIL', '10', 0, '2026-02-01T10:00:00Z'), costMissing: true },
		mv('Wallet A', 'FIL', '-4', -8000, '2026-04-01T10:00:00Z', T),
		mv('Wallet B', 'FIL', '4', 8000, '2026-04-01T10:05:00Z', T)
	]);
	for (const t of noValue.transfers)
		assert.deepEqual(t.unknown, { fifo: 'cost-missing', average: 'cost-missing' });
	const short = at([
		mv('Wallet A', 'FIL', '1', 1000, '2026-02-01T10:00:00Z'),
		mv('Wallet A', 'FIL', '-4', -8000, '2026-04-01T10:00:00Z', T),
		mv('Wallet B', 'FIL', '4', 8000, '2026-04-01T10:05:00Z', T)
	]);
	assert.deepEqual(short.transfers[0].unknown, { fifo: 'negative', average: 'negative' });
	assert.deepEqual(short.transfers[1].unknown, { fifo: 'cost-missing', average: 'cost-missing' });
});

for (const method of /** @type {const} */ (['fifo', 'average'])) {
	test(`${method}: a written-down position sent on – at cost, the write-down with it`, () => {
		const rate = (/** @type {string} */ r) => ({ rate: r, source: 'kraken', at: 'x' });
		const series = valuationSeries({
			movements: [
				mv('Wallet A', 'FIL', '1', 10000, '2025-03-01'),
				mv('Wallet A', 'FIL', '-1', -6500, '2026-05-01T10:00:00Z', T),
				mv('Wallet B', 'FIL', '1', 6500, '2026-05-01T10:05:00Z', T)
			],
			method,
			scope: 'wallet',
			dates: [
				{ cutoff: cutoffAt({ date: '2025-12-31' }), rates: { FIL: rate('60') } },
				{ cutoff: END, rates: { FIL: rate('60') } }
			]
		});
		const y2 = series[1];
		assert.deepEqual(
			y2.moved.map((x) => [x.from, x.to, x.asset, x.writeDown[method]]),
			[['Wallet A', 'Wallet B', 'FIL', 4000]]
		);
		// Wallet B: cost 100,00, the carried write-down 40,00, value 60,00 – nothing to book now
		const row = y2.rows.find((r) => r.account === 'Wallet B');
		assert.deepEqual(
			[row?.[method].cost, row?.[method].carried, row?.[method].value, row?.[method].change],
			[10000, 4000, 6000, 0]
		);
		assert.equal(series[0].moved.length, 0);
	});
}
