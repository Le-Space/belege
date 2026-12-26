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
});
