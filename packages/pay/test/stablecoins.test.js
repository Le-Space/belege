// SPDX-License-Identifier: AGPL-3.0-or-later
// The dollar tokens per network (src/stablecoins.js), held against x402's own schemes: a price set as units
// is the offer a dollar price gives.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ExactEvmScheme } from '@x402/evm/exact/server';
import { ExactNearScheme } from '@x402/near/exact/server';

import {
	NETWORKS,
	TEST_NETWORKS,
	TOKENS,
	USDFC,
	assetAmount,
	toUnits,
	tokenOf
} from '../src/stablecoins.js';

test('every network has a token, and the token x402 itself takes a dollar price in', async () => {
	assert.deepEqual(
		Object.keys(TOKENS).sort(),
		[...Object.keys(NETWORKS), ...Object.keys(TEST_NETWORKS)].sort()
	);
	for (const [network, { family, token }] of Object.entries(NETWORKS)) {
		// Hedera's library is not installed here: its tokens are held against it in Eigenbeleg's API.
		if (family === 'hedera' || token) continue;
		const scheme = family === 'evm' ? new ExactEvmScheme() : new ExactNearScheme();
		const theirs = await scheme.parsePrice('$12.934783', /** @type {any} */ (network));
		const ours = assetAmount(network, 12_934_783n);
		assert.deepEqual([ours.amount, ours.asset], [theirs.amount, theirs.asset], network);
		assert.deepEqual(ours.extra ?? {}, theirs.extra ?? {}, network);
	}
	assert.deepEqual(assetAmount('eip155:314', 5n), {
		amount: '5',
		asset: USDFC.address,
		extra: { name: 'USD for Filecoin Community', version: '1' }
	});
	for (const network of ['hedera:mainnet', 'hedera:testnet'])
		assert.ok({ ...NETWORKS, ...TEST_NETWORKS }[network].asset.includes(tokenOf(network).asset));
});

test('a dollar price in units, exactly; an amount of nothing or on no known network is refused', () => {
	assert.equal(toUnits('0.005', 18), '5000000000000000');
	assert.equal(toUnits('0.005', 6), '5000');
	assert.equal(toUnits('12', 6), '12000000');
	assert.throws(() => toUnits('0.0000001', 6), /more than 6 decimals/);
	assert.throws(() => toUnits('1e3', 6), /not a decimal/);
	assert.throws(() => assetAmount('eip155:8453', 0n), /above zero/);
	assert.throws(() => assetAmount('eip155:8453', /** @type {any} */ (5)), /bigint/);
	assert.throws(() => assetAmount('eip155:137', 1n), /no dollar token on eip155:137/);
	assert.throws(() => tokenOf('constructor'), /no dollar token/);
	// what is handed out can be changed without changing the list
	const price = assetAmount('eip155:8453', 1n);
	/** @type {any} */ (price.extra).name = 'changed';
	assert.equal(tokenOf('eip155:8453').extra?.name, 'USD Coin');
});
