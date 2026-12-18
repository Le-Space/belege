// SPDX-License-Identifier: AGPL-3.0-or-later
// An answer that is no answer is told apart, and never taken for an empty
// one: an HTML page or an empty body with HTTP 200, a throttle, a plan used
// up, more than may be read at once – through the JSON fetcher and the
// Alchemy reader (support/answers.js; the same runs in Chromium,
// browser.test.js). Everything made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { answerScenarios } from './support/answers.js';

const r = await answerScenarios();
const clean = { clean: true };

test('a 200 with an HTML page or an empty body is an error of its own, asked again, never a result', () => {
	assert.deepEqual(r.fetcher.html, {
		code: 'WALLET_NOT_JSON',
		kind: 'html',
		status: 200,
		requests: 3,
		...clean
	});
	assert.deepEqual(r.fetcher.empty, {
		code: 'WALLET_NOT_JSON',
		kind: 'empty',
		status: 200,
		requests: 3,
		...clean
	});
});

test('a throttle page is a rate limit: asked again, and read when it passes', () => {
	assert.deepEqual(r.fetcher.throttleThenOk, { code: 'NO_ERROR', requests: 2 });
	assert.equal(r.fetcher.throttle.code, 'WALLET_RATE_LIMIT');
	assert.equal(r.fetcher.throttle.requests, 3);
});

test('a plan used up, as a page or as JSON with 429, is not asked again', () => {
	assert.deepEqual(r.fetcher.quotaPage, {
		code: 'WALLET_QUOTA',
		kind: null,
		status: 200,
		requests: 1,
		...clean
	});
	assert.deepEqual(r.fetcher.quotaJson, {
		code: 'WALLET_QUOTA',
		kind: null,
		status: 429,
		requests: 1,
		...clean
	});
});

test('more than the caller reads at once is said so, and not asked again', () => {
	assert.deepEqual(r.fetcher.tooLarge, {
		code: 'WALLET_TOO_LARGE',
		kind: null,
		status: 200,
		requests: 1,
		...clean
	});
	assert.deepEqual(r.alchemy.tooLarge, {
		code: 'WALLET_TOO_LARGE',
		kind: null,
		status: 200,
		requests: 1,
		...clean
	});
});

test('Alchemy: an HTML page, a used-up month, a JSON-RPC error – each in words without key, path or body', () => {
	assert.deepEqual(r.alchemy.html, {
		code: 'WALLET_NOT_JSON',
		kind: 'html',
		status: 200,
		requests: 2,
		...clean
	});
	assert.deepEqual(r.alchemy.quota, {
		code: 'WALLET_ALCHEMY_QUOTA',
		kind: null,
		status: null,
		requests: 1,
		...clean
	});
	assert.deepEqual(r.alchemy.jsonRpcError, {
		code: 'WALLET_ALCHEMY',
		kind: null,
		status: null,
		requests: 1,
		...clean
	});
	// Compute units per second used up: waited out, then the wallet is read.
	assert.equal(r.alchemy.perSecond.code, 'NO_ERROR');
});

test('Alchemy: full blocks are asked a few at a time', () => {
	assert.deepEqual(r.blocks, { fees: 10, most: 4 });
});
