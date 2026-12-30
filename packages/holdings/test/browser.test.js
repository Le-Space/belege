// SPDX-License-Identifier: AGPL-3.0-or-later
// Holdings run the same in Chromium as in Node (no Buffer, no node:).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sameInChromium } from '@le-space/browser-test';

test('holdings, both methods and a write-up are the same in Chromium and in Node', async (t) => {
	const r = await sameInChromium(t, new URL('./browser/scenario.js', import.meta.url));
	if (!r) return;
	assert.deepEqual(r.instants, ['2025-12-31T22:59:59Z', '2026-12-31T22:59:59Z']);
	assert.equal(r.units[0], '20000000000000000000');
	assert.equal(r.units[1], '22500000000000000000');
	assert.equal(r.utcFil, '22500000000000000000');
	assert.deepEqual(r.rows, [
		['Wallet A', 'FIL', 7500, 6000],
		['Wallet B', 'FIL', 2500, 2000],
		['Wallet B', 'USDC', 92000, 92000]
	]);
	assert.deepEqual(r.totals, [
		[100000, 2000, 0],
		[96000, 7000, 2000]
	]);
	assert.deepEqual(r.average, [100000, 96000]);
	// 5 FIL of the first lot (2.000) sold for 3.500; the average 5 × 10.000/20 less the 5 sent
	assert.deepEqual(r.realised, [[1500, 1000]]);
	// the own transfer of 5 FIL at cost on both sides: the first lot's 2.000, the average's 2.500
	assert.deepEqual(r.transfers, [
		['out', true, 2000, 2500],
		['in', true, 2000, 2500]
	]);
	// one asset with 18 and with 10 decimals, in either order of the list: nothing left out
	const both = [
		0,
		[
			['Exchange C', '30000000000', 10, 1533],
			['Wallet A', '15000000000000000000', 18, 7667]
		],
		[['20000000000', 700, 500]]
	];
	assert.deepEqual(r.mixed, [both, both]);
	// 23:30 UTC on 31 Dec counts on 1 Jan in Berlin
	assert.deepEqual(r.daily, [
		['Wallet A', 'FIL', Array(3).fill('15000000000000000000')],
		['Wallet B', 'FIL', ['5000000000000000000', '5000000000000000000', '7500000000000000000']],
		['Wallet B', 'USDC', Array(3).fill('1000000000')]
	]);
	assert.deepEqual(r.without, [['Wallet B', 'USDC', 'before-first']]);
	// 22:30 UTC on 1 May is 2 May in Berlin: Wallet B did not exist yet on the 1st.
	assert.deepEqual(r.known, [
		['Wallet B', 'USDC', 'not-yet', '2025-05-02'],
		['Wallet C', 'FIL', 'history-missing', '2025-01-01']
	]);
});
