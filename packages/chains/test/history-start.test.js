// SPDX-License-Identifier: AGPL-3.0-or-later
// When an asset first appeared on an address, and what a read proves of it.
// Made-up entries.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FROM_THE_START, firstAppearances, startUnknown } from '../src/history-start.js';

const chain = { native: { symbol: 'ETH' } };
const entries = [
	{ asset: 'USDC', time: '2026-05-04T10:00:00.000Z' },
	{ asset: 'ETH', time: '2026-03-02T08:00:00.000Z' },
	{ asset: 'ETH', time: '2026-02-01T09:30:00.000Z' },
	{ asset: 'USDC', time: '2026-04-01T00:00:00.000Z' }
];

test('a read from the start proves the earliest entry of every asset', () => {
	assert.deepEqual(firstAppearances(chain, { entries, history: { start: FROM_THE_START } }), [
		{ asset: 'ETH', at: '2026-02-01T09:30:00.000Z' },
		{ asset: 'USDC', at: '2026-04-01T00:00:00.000Z' }
	]);
});

test('a read that says nothing about its start, or cannot see back, proves nothing', () => {
	assert.deepEqual(firstAppearances(chain, { entries }), []);
	assert.deepEqual(firstAppearances(chain, { entries, history: { pruned: false } }), []);
	assert.deepEqual(
		firstAppearances(chain, { entries, history: { start: startUnknown('limit') } }),
		[]
	);
	// A pruned node, whatever it says of its start.
	assert.deepEqual(
		firstAppearances(chain, { entries, history: { pruned: true, start: FROM_THE_START } }),
		[]
	);
});

test('a pruned node an indexer completed proves the start again', () => {
	const r = { entries, history: { pruned: true, completedBy: 'indexer', start: FROM_THE_START } };
	assert.equal(firstAppearances(chain, r).length, 2);
});

test('the coin and the tokens are proven apart', () => {
	const start = { native: false, tokens: true, reason: 'inner-receipts' };
	assert.deepEqual(firstAppearances(chain, { entries, history: { start } }), [
		{ asset: 'USDC', at: '2026-04-01T00:00:00.000Z' }
	]);
});

test("the account's creation, where it is earlier, is the coin's first appearance", () => {
	const start = { ...FROM_THE_START, created: '2026-01-15T00:00:00.000Z' };
	assert.deepEqual(firstAppearances(chain, { entries, history: { start } }), [
		{ asset: 'ETH', at: '2026-01-15T00:00:00.000Z' },
		{ asset: 'USDC', at: '2026-04-01T00:00:00.000Z' }
	]);
});

test('an asset without an entry, or with an entry without a time, gets none', () => {
	const r = {
		entries: [{ asset: 'ETH', time: '2026-02-01T09:30:00.000Z' }, { asset: 'ETH' }],
		history: { start: FROM_THE_START }
	};
	assert.deepEqual(firstAppearances(chain, r), []);
});
