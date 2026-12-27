// SPDX-License-Identifier: AGPL-3.0-or-later
// Interest runs the same in Chromium as in Node (no Buffer, no node:).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sameInChromium } from '@le-space/browser-test';

test('a year’s interest is the same in Chromium and in Node', async (t) => {
	const r = await sameInChromium(t, new URL('./browser/scenario.js', import.meta.url));
	if (!r) return;
	assert.equal(r['act/act'].closing, 80000);
	// 653 + 1.277 + 606 + (80.000 × 3 % × 10 / 365 = 65,75 → 66) + (80.000 × 3,5 % × 92 / 365 = 705,75 → 706)
	assert.equal(r['act/act'].sum, 653 + 1277 + 606 + 66 + 706);
	assert.equal(r['act/act'].lines.length, 6);
	assert.equal(
		r['30/360'].lines.reduce((/** @type {number} */ n, /** @type {any[]} */ l) => n + l[2], 0),
		360
	);
});
