// SPDX-License-Identifier: AGPL-3.0-or-later
// The chain readers run the same in Chromium as in Node: no Buffer, no
// node:crypto, fetch and endpoints handed in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sameInChromium } from '@le-space/browser-test';

test('addresses, transactions, a NEAR read, an Aleph, a Bitcoin and a Monero statement, a Hedera wallet, a Nyx statement, answers that are no answer are the same in Chromium and in Node', async (t) => {
	const r = await sameInChromium(t, new URL('./browser/scenario.js', import.meta.url));
	if (!r) return;
	assert.equal(r.tx.memo, 'Rechnung 2026-001 Wolkenfabrik');
	assert.equal(r.events[0].attributes[0].value, 'akash1example');
	assert.match(r.f410f, /^f410f[a-z2-7]+$/);
	assert.match(r.btc[1], /^bc1q/);
	assert.deepEqual(r.bitcoin, { closing: '0.0001', entries: 1 });
	assert.deepEqual(r.hedera, {
		entries: ['received 5 HBAR'],
		balance: { asset: 'HBAR', amount: '5', decimals: 8 },
		first: [{ asset: 'HBAR', at: '2026-09-15T00:00:00.000Z' }],
		unproven: []
	});
	assert.deepEqual(r.nyx, {
		closing: { NYM: '237.495', NYX: '2' },
		entries: [
			'received 250 NYM NYM',
			'received 2 NYX -',
			'sent -12.5 NYM NYM',
			'fee -0.005 NYM NYM'
		]
	});
	assert.deepEqual(r.akashBme, {
		entries: [
			'fee fee -0.005 AKT',
			'sent transfer -3 AKT',
			'received transfer 3 AKT',
			'received swap 8 AKT'
		],
		stats: { minted: 0, canceled: 1, pending: 0, burnt: 1, unmatched: 0 },
		refund: '4749999'
	});
	assert.deepEqual(r.monero, { closing: '2.999939', method: 'wallet', entries: 2 });
	assert.deepEqual(r.btcWallet, { closing: '0.0001', entries: 1, account: true });
	assert.ok(r.near.count > 0 && r.near.explorer);
	assert.equal(r.near.first.schema, 'le-space.ledger/1');
	assert.equal(r.aleph.statement.difference, 0);
	assert.deepEqual(r.evm.closing, { ETH: '0.49988', USDC: '0', ALEPH: '0', XYZ: '200' });
	// Base: each gas entry 0.000001 ETH more than Ethereum's, the receipt's L1 data fee.
	assert.ok(r.evm.fees.length > 0);
	assert.deepEqual(
		r.baseFees,
		r.evm.fees.map((/** @type {string} */ f) =>
			(Number(f) - 0.000001).toFixed(8).replace(/0+$/, '')
		)
	);
	assert.ok(r.aleph.entries.some((/** @type {any} */ e) => e.kind === 'usage'));
	// Answers that are no answer, told apart the same way (support/answers.js).
	assert.equal(r.answers.fetcher.html.code, 'WALLET_NOT_JSON');
	assert.equal(r.answers.fetcher.tooLarge.code, 'WALLET_TOO_LARGE');
	assert.equal(r.answers.alchemy.quota.code, 'WALLET_ALCHEMY_QUOTA');
	assert.deepEqual(r.answers.blocks, { fees: 10, most: 4 });
});
