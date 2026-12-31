// SPDX-License-Identifier: AGPL-3.0-or-later
// Keys out of text (src/redact.js). Every "key" here is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { REDACTED, keepSecret, redact, redactError } from '../src/redact.js';

/** Shaped like an Alchemy key. */
const KEY = 'Zx9TestKeyNotReal0123456789abcd';

test('keys go out of URLs in the path, the query and the user info, and configured values anywhere', () => {
	assert.equal(
		redact(`URL: https://base-mainnet.g.alchemy.com/v2/${KEY}`),
		`URL: https://base-mainnet.g.alchemy.com/v2/${REDACTED}`
	);
	assert.equal(
		redact(`https://mainnet.infura.io/v3/${KEY}.`),
		`https://mainnet.infura.io/v3/${REDACTED}.`
	);
	assert.equal(
		redact(`(https://example.quiknode.pro/${KEY}/)`),
		`(https://example.quiknode.pro/${REDACTED}/)`
	);
	assert.equal(
		redact('https://api.example.org/rpc?chain=8453&apikey=abc&api_key=def&token=t1'),
		`https://api.example.org/rpc?chain=8453&apikey=${REDACTED}&api_key=${REDACTED}&token=${REDACTED}`
	);
	assert.equal(
		redact('smtps://mailer:hunter2@mail.example.org:465'),
		`smtps://${REDACTED}@mail.example.org:465`
	);
	// what is no key stays readable: hosts, short paths, transaction hashes
	const tx = `0x${'ab'.repeat(32)}`;
	for (const plain of [
		`https://basescan.org/tx/${tx}`,
		'https://rpc.mainnet.near.org/status',
		'plain text, no URL'
	])
		assert.equal(redact(plain), plain);
	keepSecret('short', 'another-configured-value-77', undefined, null);
	assert.equal(
		redact('the value another-configured-value-77 and short'),
		`the value ${REDACTED} and short`
	);
	// a configured URL: its key parts go wherever they stand, its host stays
	keepSecret('https://rpc.example.net/eth/k3y-short-shape?x=secretvalue9');
	assert.equal(
		redact('failed: rpc.example.net/eth/k3y-short-shape (secretvalue9)'),
		`failed: rpc.example.net/eth/${REDACTED} (${REDACTED})`
	);
});

test('an error for a log line: its stack without keys, cut', () => {
	const e = new Error(`HTTP request failed.\n\nURL: https://eth-mainnet.g.alchemy.com/v2/${KEY}`);
	assert.ok(!redactError(e).includes(KEY) && redactError(e).includes('HTTP request failed'));
	assert.ok(redactError(e, 20).length <= 20);
	assert.equal(redact(undefined), '');
});
