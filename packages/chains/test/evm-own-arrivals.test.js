// SPDX-License-Identifier: AGPL-3.0-or-later
// Tokens that came in by a transaction this address sent itself: a payment its
// payer only signed (EIP-3009, `transferWithAuthorization`), handed in by the
// one who is paid. The transfer names the payer as its sender, so only the nonce
// shows that the gas was ours. Read through the fake Alchemy on 127.0.0.1; every
// address, hash and amount is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { evmReader } from '../src/evm.js';
import { CHAINS } from '../src/registry.js';
import { EVM } from './support/fake-blockscout.js';
import { FAKE_ALCHEMY_KEY, fakeTx, startFakeAlchemy } from './support/fake-alchemy.js';

const base = /** @type {import('../src/registry.js').EvmChain} */ (CHAINS.base);
const USDC = /** @type {string} */ (
	Object.keys(base.tokens).find((c) => base.tokens[c].symbol === 'USDC')
);
const p = {
	account: EVM.wallet,
	from: '2020-01-01',
	to: '2030-12-31',
	alchemyKey: FAKE_ALCHEMY_KEY
};
const funded = fakeTx({
	seed: 'own-eth-in',
	block: 50,
	from: EVM.friend,
	to: EVM.wallet,
	value: 2n * 10n ** 18n
});
/** One payment of 1 USDC. @param {number} i @param {string} submitter */
const payment = (i, submitter) =>
	fakeTx({
		seed: `own-${submitter}-${i}`,
		block: 100 + i * 7,
		from: submitter,
		to: USDC,
		gasUsed: 85000n,
		gasPrice: 10_000_000n,
		logs: [{ logIndex: 2, contract: USDC, from: EVM.friend, to: EVM.wallet, value: 1_000_000n }]
	});

/** @param {import('./support/fake-alchemy.js').FakeTx[]} txs */
async function readAll(txs) {
	const alchemy = await startFakeAlchemy({ txs });
	try {
		const entries = await evmReader(base, { baseUrl: alchemy.baseUrl }).read(p);
		const asked = (/** @type {string} */ method) =>
			alchemy.calls.filter((c) => c.method === method).length;
		return { entries, asked };
	} finally {
		await alchemy.close();
	}
}

test('more payments handed in by the wallet itself than the nonce search may look for', async () => {
	const count = 320;
	const { entries, asked } = await readAll([
		funded,
		...Array.from({ length: count }, (_, i) => payment(i, EVM.wallet))
	]);
	const fees = entries.filter((e) => e.type === 'fee');
	assert.equal(fees.length, count);
	assert.ok(fees.every((e) => e.amount === '-0.00000085'));
	assert.equal(entries.filter((e) => e.amount === '1').length, count);
	// Asked for by their hash: no block was fetched, no range searched.
	assert.equal(asked('eth_getBlockByNumber'), 0);
	assert.equal(asked('eth_getTransactionCount'), 1);
});

test('a transaction no transfer names is still found beside them', async () => {
	const approval = fakeTx({
		seed: 'own-approval',
		block: 103,
		from: EVM.wallet,
		to: USDC,
		gasUsed: 46000n,
		gasPrice: 10_000_000n
	});
	const { entries } = await readAll([
		funded,
		payment(0, EVM.wallet),
		approval,
		payment(1, EVM.friend),
		payment(2, EVM.wallet)
	]);
	// The one the payer sent costs the wallet nothing.
	assert.deepEqual(
		entries
			.filter((e) => e.type === 'fee')
			.map((e) => e.amount)
			.sort(),
		['-0.00000046', '-0.00000085', '-0.00000085']
	);
	assert.equal(entries.filter((e) => e.amount === '1').length, 3);
});

test('a wallet that only receives asks for no transaction', async () => {
	const { entries, asked } = await readAll([
		funded,
		...Array.from({ length: 5 }, (_, i) => payment(i, EVM.friend))
	]);
	assert.equal(entries.filter((e) => e.type === 'fee').length, 0);
	assert.equal(asked('eth_getTransactionByHash'), 0);
});
