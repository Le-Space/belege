// SPDX-License-Identifier: AGPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkBalances, cutoffAt, holdingsAt } from '../src/index.js';
import { mv, units } from './support.js';

const movements = [
	mv('Wallet A', 'FIL', '12.5', 4000, '2026-11-02T10:00:00Z'),
	mv('Wallet A', 'FIL', '-0.5', -150, '2026-12-31T23:20:00Z'), // 00:20 on 1 Jan in Berlin
	mv('Wallet B', 'USDC', '1000', 92000, '2026-12-01T09:00:00Z')
];

test('a balance is compared at its own instant', () => {
	const checks = checkBalances({
		movements,
		balances: [
			// the explorer's balance at the end of the UTC month: after the 0.5 went out
			{
				account: 'Wallet A',
				asset: 'FIL',
				units: units('12', 18),
				at: '2026-12-31T23:59:59.999Z',
				source: 'explorer'
			},
			// the chain's balance at a block on the evening of 31 Dec: one booking missing
			{
				account: 'Wallet B',
				asset: 'USDC',
				units: units('1250', 6),
				at: '2026-12-31T22:59:30Z',
				source: 'chain',
				ref: 'block 123'
			}
		]
	});
	assert.deepEqual(
		checks.map((c) => [c.account, c.ok, c.difference, c.ref ?? '']),
		[
			['Wallet A', true, '0', ''],
			['Wallet B', false, units('250', 6), 'block 123']
		]
	);
	// the holdings at the date are not the balance a month end reports
	const h = holdingsAt({ movements, cutoff: cutoffAt({ date: '2026-12-31' }) });
	assert.equal(h.rows[0].units, units('12.5', 18));
});

test('a balance without a valid figure or instant is left out', () => {
	assert.deepEqual(
		checkBalances({
			movements,
			balances: [
				{
					account: 'Wallet A',
					asset: 'FIL',
					units: '1.5',
					at: '2026-12-31T00:00:00Z',
					source: 'x'
				},
				{ account: 'Wallet A', asset: 'FIL', units: '1', at: 'soon', source: 'x' }
			]
		}),
		[]
	);
});

test('an acquisition without a euro value comes in at nothing, and is reported', () => {
	const h = holdingsAt({
		cutoff: cutoffAt({ date: '2026-12-31' }),
		movements: [{ ...mv('Wallet A', 'FIL', '1', 0, '2026-03-01'), costMissing: true }]
	});
	assert.deepEqual(
		h.warnings.map((w) => w.code),
		['cost-missing']
	);
	assert.equal(h.pools[0].cost.fifo, 0);
});
