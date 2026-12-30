// SPDX-License-Identifier: AGPL-3.0-or-later
// One asset kept with different numbers of decimals: an exchange with 10, a
// wallet with the chain's 8 (or 18). Every booking counts, exactly, whatever
// the order of the list. Made-up amounts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	checkBalances,
	cutoffAt,
	dailyBalances,
	holdingsAt,
	scaleUnits,
	valuationSeries
} from '../src/index.js';
import { units } from './support.js';

const END = cutoffAt({ date: '2026-12-31' });

let n = 0;
/** @param {string} account @param {number} decimals @param {string} amount @param {number} costCents @param {string} at @param {Record<string, any>} [more] */
const btc = (account, decimals, amount, costCents, at, more = {}) => ({
	id: `s${++n}`,
	account,
	asset: 'BTC',
	decimals,
	units: units(amount, decimals),
	costCents,
	at,
	...more
});

/** Bought in the wallet (8), moved to the exchange (10), sold there in part. */
const books = () => [
	btc('Wallet A', 8, '1', 100000, '2026-01-10T10:00:00Z'),
	btc('Wallet A', 8, '1', 300000, '2026-02-10T10:00:00Z'),
	btc('Wallet A', 8, '-1.5', -500000, '2026-03-10T10:00:00Z', { id: 'out', transfer: true }),
	btc('Exchange B', 10, '1.5', 510000, '2026-03-10T10:30:00Z', { id: 'in', transfer: true }),
	btc('Exchange B', 10, '-0.5', -200000, '2026-04-10T10:00:00Z', { id: 'sale' })
];

const ORDERS = /** @type {[string, (m: any[]) => any[]][]} */ ([
	['the wallet first', (m) => m],
	['the exchange first', (m) => [...m].reverse()]
]);

for (const [name, order] of ORDERS) {
	for (const scope of /** @type {const} */ (['asset', 'wallet'])) {
		test(`8 and 10 decimals: transfer at cost, then a sale – ${name}, per ${scope}`, () => {
			const h = holdingsAt({ movements: order(books()), cutoff: END, scope });
			assert.deepEqual(h.warnings, []);
			// What moved: 1 from the first lot and 0,5 of the second; the average 1,5 × 2.000.
			assert.deepEqual(
				h.transfers.map((t) => [t.id, t.cost.fifo, t.cost.average, t.paired === t.units]),
				[
					['out', 250000, 300000, true],
					['in', 250000, 300000, true]
				]
			);
			// The sale: under FIFO half of the first lot, wherever it lies.
			assert.equal(h.disposals.length, 1);
			const [sale] = h.disposals;
			assert.deepEqual([sale.id, sale.units, sale.decimals], ['sale', units('0.5', 10), 10]);
			assert.deepEqual(sale.cost, { fifo: 50000, average: 100000 });
			assert.deepEqual(sale.result, { fifo: 150000, average: 100000 });
			// Each row in its own account's decimals, the pools in the largest.
			assert.deepEqual(
				h.rows.map((r) => [r.account, r.units, r.decimals]),
				[
					['Exchange B', units('1', 10), 10],
					['Wallet A', units('0.5', 8), 8]
				]
			);
			assert.ok(h.pools.every((p) => p.decimals === 10));
			assert.equal(
				h.pools.reduce((s, p) => s + BigInt(p.units), 0n),
				BigInt(units('1.5', 10))
			);
			for (const m of /** @type {const} */ (['fifo', 'average'])) {
				assert.equal(
					h.rows.reduce((s, r) => s + r.cost[m], 0),
					400000 - sale.cost[m]
				);
			}
		});
	}
}

test('the rows of a pool share its value by quantity, not by their number of units', () => {
	const rates = { BTC: { rate: '1000', source: 'manual', at: 'x' } };
	const dates = [{ cutoff: END, rates }];
	for (const [, order] of ORDERS) {
		const [v] = valuationSeries({ movements: order(books()), dates, method: 'fifo' });
		assert.deepEqual(
			v.rows.map((r) => [r.account, r.fifo.cost, r.fifo.market, r.fifo.value]),
			[
				['Exchange B', 233333, 100000, 100000],
				['Wallet A', 116667, 50000, 50000]
			]
		);
		assert.equal(v.assets.BTC.units, units('1.5', 10));
		assert.equal(v.assets.BTC.decimals, 10);
	}
});

test('per account, opening at cost and the year’s movements lead to the closing cost (per wallet)', () => {
	const movements = [
		...books(),
		btc('Exchange B', 10, '0.25', 90000, '2027-02-01T10:00:00Z'),
		btc('Exchange B', 10, '-0.3333333333', -1, '2027-03-01T10:00:00Z', { transfer: true }),
		btc('Wallet A', 8, '0.33333333', 1, '2027-03-01T11:00:00Z', { transfer: true }),
		btc('Wallet A', 8, '-0.7', -90000, '2027-04-01T10:00:00Z')
	];
	const y2 = cutoffAt({ date: '2027-12-31' });
	const inYear = (/** @type {any} */ x) => x.at > '2027';
	for (const [, order] of ORDERS)
		for (const m of /** @type {const} */ (['fifo', 'average'])) {
			const list = order(movements);
			const before = holdingsAt({ movements: list, cutoff: END, scope: 'wallet' });
			const after = holdingsAt({ movements: list, cutoff: y2, scope: 'wallet' });
			for (const account of ['Wallet A', 'Exchange B']) {
				const mine = (/** @type {any} */ x) => x.account === account;
				const costOf = (/** @type {any} */ h) => h.rows.find(mine)?.cost[m] ?? 0;
				const sum = (/** @type {any[]} */ l) => l.reduce((s, x) => s + x.cost[m], 0);
				const bought = list
					.filter((x) => mine(x) && inYear(x) && !x.transfer && !x.units.startsWith('-'))
					.reduce((s, x) => s + x.costCents, 0);
				const moved = after.transfers.filter((x) => mine(x) && inYear(x));
				assert.equal(
					costOf(before) +
						bought +
						sum(moved.filter((t) => t.side === 'in')) -
						sum(moved.filter((t) => t.side === 'out')) -
						sum(after.disposals.filter((x) => mine(x) && inYear(x))),
					costOf(after),
					`${account} ${m}`
				);
			}
		}
});

test('an exchange that books fewer digits than were sent: the rest is named, nothing is rounded', () => {
	const sent = '1.123456789012345678';
	const h = holdingsAt({
		cutoff: END,
		movements: [
			{ ...btc('Wallet A', 18, '2', 200000, '2026-01-10T10:00:00Z') },
			btc('Wallet A', 18, `-${sent}`, -1, '2026-02-10T10:00:00Z', { transfer: true }),
			btc('Exchange B', 10, '1.1234567890', 1, '2026-02-10T11:00:00Z', { transfer: true })
		]
	});
	const [w] = h.warnings;
	assert.equal(h.warnings.length, 1);
	assert.deepEqual([w.code, w.units, w.decimals], ['unpaired-out', '12345678', 18]);
	// Not a cent hangs on it: both sides carry the same cost.
	assert.deepEqual(h.transfers[0].cost, h.transfers[1].cost);
});

test('two numbers of decimals within one account count too, and against a reported balance', () => {
	const movements = [
		btc('Exchange B', 8, '1', 1000, '2026-01-10T10:00:00Z'),
		btc('Exchange B', 10, '0.0000000001', 0, '2026-01-11T10:00:00Z')
	];
	const h = holdingsAt({ movements, cutoff: END });
	assert.deepEqual([h.rows[0].units, h.rows[0].decimals], ['10000000001', 10]);
	const balance = {
		account: 'Exchange B',
		asset: 'BTC',
		units: units('1', 8),
		decimals: 8,
		at: '2026-12-31T22:59:59Z',
		source: 'kraken'
	};
	const [c] = checkBalances({ movements, balances: [balance] });
	assert.deepEqual(
		[c.reported, c.booked, c.difference, c.decimals, c.ok],
		['10000000000', '10000000001', '-1', 10, false]
	);
	const d = dailyBalances({ movements, from: '2026-01-10', to: '2026-01-11' }).series[0];
	assert.equal(d.decimals, 10);
	assert.deepEqual(
		d.days.map((x) => x.units),
		['10000000000', '10000000001']
	);
});

test('a movement left out is always named: with its account and asset where it has them', () => {
	const bad = { ...btc('Wallet A', 8, '1', 1, '2026-01-10T10:00:00Z'), id: 'bad', units: '1.5' };
	const h = holdingsAt({ movements: [bad, ...books()], cutoff: END });
	assert.deepEqual(h.warnings, [{ code: 'invalid', id: 'bad', account: 'Wallet A', asset: 'BTC' }]);
	assert.equal(h.disposals.length, 1);
});

test('scaling is exact, and refuses to lose a digit', () => {
	assert.equal(scaleUnits('-15', 1, 4), -15000n);
	assert.equal(scaleUnits(15000n, 4, 1), 15n);
	assert.throws(() => scaleUnits(15001n, 4, 1), /exact/);
});
