// SPDX-License-Identifier: AGPL-3.0-or-later
// A write-down made at one balance-sheet date and the units sold after it
// (#1232): the write-down is released with the units, so the loss is counted
// once and the ledger account ends at the value of what is still held.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countsBy, cutoffAt, holdingsAt, valuationSeries } from '../src/index.js';
import { mv } from './support.js';

const rate = (/** @type {string} */ r) => ({
	rate: r,
	source: 'kraken',
	at: '2026-12-31T22:59:00Z'
});
const Y1 = cutoffAt({ date: '2025-12-31' });
const Y2 = cutoffAt({ date: '2026-12-31' });
const Y3 = cutoffAt({ date: '2027-12-31' });

/**
 * The ledger account as the books book it, per method: every movement at its
 * euro value, each disposal's result against cost, and at each date the
 * change and what the disposals released. It must equal the value.
 *
 * @param {ReturnType<typeof mv>[]} movements
 * @param {import('../src/value.js').Valuation[]} series
 * @param {'fifo' | 'average'} m
 */
function ledgerAt(movements, series, m) {
	const last = series[series.length - 1];
	const all = holdingsAt({ movements, cutoff: last.cutoff, scope: last.scope });
	let ledger = 0;
	for (const x of movements) {
		if (x.transfer || !countsBy(x, last.cutoff)) continue;
		ledger += BigInt(x.units) > 0n ? Math.abs(x.costCents) : -Math.abs(x.costCents);
	}
	for (const d of all.disposals) ledger += /** @type {number} */ (d.result[m]);
	for (const v of series) {
		ledger += v.byMethod[m].writeUp - v.byMethod[m].writeDownNow + v.byMethod[m].released;
	}
	return ledger;
}

for (const method of /** @type {const} */ (['fifo', 'average'])) {
	test(`${method}: written down, then sold altogether – the write-down is released, the ledger is empty`, () => {
		const movements = [
			mv('Wallet A', 'FIL', '1', 10000, '2025-03-01'),
			mv('Wallet A', 'FIL', '-1', -7000, '2026-05-01')
		];
		const series = valuationSeries({
			movements,
			method,
			dates: [
				{ cutoff: Y1, rates: { FIL: rate('60') } },
				{ cutoff: Y2, rates: {} }
			]
		});
		assert.equal(series[0].total.writeDownNow, 4000);
		const [y2] = series.slice(-1);
		assert.equal(y2.pools.length, 0);
		assert.deepEqual(
			y2.released.map((r) => [r.account, r.asset, r.released[method]]),
			[['Wallet A', 'FIL', 4000]]
		);
		assert.equal(y2.total.released, 4000);
		assert.equal(y2.assets.FIL.released, 4000);
		// result against cost −3.000, released +4.000: 1.000 above the book value of 6.000
		assert.equal(ledgerAt(movements, series, method), 0);
	});

	test(`${method}: written down, half sold – ledger = value at both dates, the loss once`, () => {
		const movements = [
			mv('Wallet A', 'FIL', '10', 10000, '2025-03-01'),
			mv('Wallet A', 'FIL', '-5', -3000, '2026-05-01')
		];
		const series = valuationSeries({
			movements,
			method,
			dates: [
				{ cutoff: Y1, rates: { FIL: rate('4') } },
				{ cutoff: Y2, rates: { FIL: rate('6') } }
			]
		});
		const [y1, y2] = series;
		assert.equal(y1.total.writeDownNow, 6000);
		const p = y2.pools[0][method];
		// 5 left: cost 5.000, 3.000 of the write-down still on them (book value 2.000), 3.000
		// released; the market is 3.000 now: a write-up of 1.000
		assert.deepEqual([p.cost, p.carried, p.value, p.change], [5000, 3000, 3000, 1000]);
		assert.equal(y2.total.released, 3000);
		assert.equal(ledgerAt(movements, [y1], method), y1.total.value);
		assert.equal(ledgerAt(movements, series, method), 3000);
	});

	test(`${method}: bought again after the date – what is new carries no write-down`, () => {
		const movements = [
			mv('Wallet A', 'FIL', '10', 10000, '2025-03-01'),
			mv('Wallet A', 'FIL', '10', 9000, '2026-02-01'),
			mv('Wallet A', 'FIL', '-12', -8400, '2026-05-01'),
			mv('Wallet A', 'FIL', '-3', -1500, '2027-03-01')
		];
		const series = valuationSeries({
			movements,
			method,
			dates: [
				{ cutoff: Y1, rates: { FIL: rate('4') } },
				{ cutoff: Y2, rates: { FIL: rate('5') } },
				{ cutoff: Y3, rates: { FIL: rate('20') } }
			]
		});
		for (const [i, v] of series.entries()) {
			assert.equal(v.total.complete, true);
			assert.equal(ledgerAt(movements, series.slice(0, i + 1), method), v.total.value, `date ${i}`);
		}
		const sold = series[1].total.released + series[1].pools[0][method].carried;
		assert.equal(sold, 6000, 'released + carried = the write-down of the date before');
	});
}

test('fifo: the write-down sits on the lots above the value, not on a cheap one', () => {
	const movements = [
		mv('Wallet A', 'FIL', '1', 20000, '2025-02-01'),
		mv('Wallet A', 'FIL', '1', 1000, '2025-03-01'),
		mv('Wallet A', 'FIL', '-1', -9000, '2026-05-01')
	];
	const series = valuationSeries({
		movements,
		method: 'fifo',
		dates: [
			{ cutoff: Y1, rates: { FIL: rate('90') } },
			{ cutoff: Y2, rates: { FIL: rate('90') } }
		]
	});
	// cost 21.000, market 18.000: 3.000 written down, all of it on the lot bought at 20.000
	assert.equal(series[0].total.writeDown, 3000);
	assert.equal(series[1].total.released, 3000);
	const p = series[1].pools[0].fifo;
	assert.deepEqual([p.cost, p.carried, p.value, p.change], [1000, 0, 1000, 0]);
	assert.equal(ledgerAt(movements, series, 'fifo'), 1000);
});

test('per wallet: the write-down moves with an own transfer and is released where the units go out', () => {
	const movements = [
		mv('Wallet A', 'FIL', '10', 10000, '2025-03-01'),
		mv('Wallet A', 'FIL', '-10', 0, '2026-02-01T10:00:00Z', { transfer: true }),
		mv('Wallet B', 'FIL', '10', 0, '2026-02-01T10:01:00Z', { transfer: true }),
		mv('Wallet B', 'FIL', '-4', -2000, '2026-05-01')
	];
	for (const method of /** @type {const} */ (['fifo', 'average'])) {
		const series = valuationSeries({
			movements,
			method,
			scope: 'wallet',
			dates: [
				{ cutoff: Y1, rates: { FIL: rate('4') } },
				{ cutoff: Y2, rates: { FIL: rate('4') } }
			]
		});
		const [, y2] = series;
		assert.deepEqual(
			y2.released.map((r) => [r.account, r.released[method]]),
			[['Wallet B', 2400]]
		);
		const p = y2.pools.find((x) => x.key === 'Wallet B|FIL');
		assert.deepEqual([p?.[method].cost, p?.[method].carried, p?.[method].change], [6000, 3600, 0]);
		assert.equal(ledgerAt(movements, series, method), 2400);
	}
});

test('without the earlier write-downs nothing is released', () => {
	const { disposals, pools } = holdingsAt({
		movements: [
			mv('Wallet A', 'FIL', '2', 2000, '2025-03-01'),
			mv('Wallet A', 'FIL', '-1', -500, '2026-05-01')
		],
		cutoff: Y2,
		since: Y1
	});
	assert.deepEqual(disposals[0].released, { fifo: 0, average: 0 });
	assert.equal(pools[0].carried, undefined);
});
