// SPDX-License-Identifier: AGPL-3.0-or-later
// The classification runs the same in Chromium as in Node (no Buffer, no node:).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sameInChromium } from '@le-space/browser-test';

test('the heuristic, the known contracts and the lookups are the same in Chromium and in Node', async (t) => {
	const r = await sameInChromium(t, new URL('./browser/scenario.js', import.meta.url));
	if (!r) return;
	assert.deepEqual(r.steps, [
		['own', false],
		['known', false],
		['contract', true],
		['no-contract', false],
		['kind', false]
	]);
	assert.deepEqual(r.toCheck, [
		'0x00000000000000000000000000000000000000c1',
		'0x00000000000000000000000000000000000000b1'
	]);
	assert.deepEqual(r.found, {
		'0x00000000000000000000000000000000000000c1': true,
		'0x00000000000000000000000000000000000000b1': false
	});
	assert.match(r.reason, /^Verbrauch vermutet/);
});
