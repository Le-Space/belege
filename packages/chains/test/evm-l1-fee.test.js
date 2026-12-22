// SPDX-License-Identifier: AGPL-3.0-or-later
// Base's L1 data fee (#93 in eigenbeleg-agent): an OP Stack receipt names
// `l1Fee`, paid on top of gasUsed × gasPrice. Read through Alchemy it is in
// the gas entry, so a statement derived from today's balance opens where it
// should. Against the fake Alchemy on 127.0.0.1; every address and amount is
// made up.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';

import { evmReader } from '../src/evm.js';
import { CHAINS } from '../src/registry.js';
import { EVM } from './support/fake-blockscout.js';
import { FAKE_ALCHEMY_KEY, fakeTx, startFakeAlchemy } from './support/fake-alchemy.js';

const base = /** @type {import('../src/registry.js').EvmChain} */ (CHAINS.base);
const ethereum = /** @type {import('../src/registry.js').EvmChain} */ (CHAINS.ethereum);

// 1 ETH in; 0.2 ETH out at 21 000 gas × 0.01 gwei (0.00000021 ETH) plus an
// L1 data fee of 0.0000015 ETH; and a failed call, whose L1 fee is paid too.
const txs = [
	fakeTx({ seed: 'l1-in', block: 100, from: EVM.friend, to: EVM.wallet, value: 10n ** 18n }),
	fakeTx({
		seed: 'l1-out',
		block: 200,
		from: EVM.wallet,
		to: EVM.friend,
		value: 2n * 10n ** 17n,
		gasPrice: 10_000_000n,
		l1Fee: 1_500_000_000_000n
	}),
	fakeTx({
		seed: 'l1-failed',
		block: 300,
		from: EVM.wallet,
		to: EVM.contract,
		gasUsed: 30000n,
		gasPrice: 10_000_000n,
		ok: false,
		l1Fee: 2_000_000_000_000n
	})
];
// Today: 1 − 0.2 − 0.00000171 − 0.0000023 ETH.
const now = 10n ** 18n - 2n * 10n ** 17n - 1_710_000_000_000n - 2_300_000_000_000n;
const p = {
	account: EVM.wallet,
	from: '2020-01-01',
	to: '2030-12-31',
	alchemyKey: FAKE_ALCHEMY_KEY
};

/** @type {Awaited<ReturnType<typeof startFakeAlchemy>>} */ let alchemy;
before(async () => {
	alchemy = await startFakeAlchemy({ txs, balances: { native: now } });
});
after(() => alchemy?.close());

test('Base: the gas entry holds the L1 data fee, also a failed transaction’s', async () => {
	const entries = await evmReader(base, { baseUrl: alchemy.baseUrl }).read(p);
	const fees = entries.filter((e) => e.type === 'fee').map((e) => e.amount);
	assert.deepEqual(fees, ['-0.00000171', '-0.0000023']);
	assert.ok(entries.every((e) => e.chain === 'base'));
});

test('Base: a statement derived from today’s balance opens at nothing and reconciles', async () => {
	const st = await evmReader(base, { baseUrl: alchemy.baseUrl }).statement(p);
	assert.equal(st.method, 'derived');
	assert.deepEqual([st.opening.ETH, st.closing.ETH], ['0', '0.79999599']);
});

test('a receipt without l1Fee (Ethereum) costs gasUsed × gasPrice, as before', async () => {
	const plain = await startFakeAlchemy({
		txs: txs.map(({ l1Fee: _, ...t }) => t),
		balances: { native: now }
	});
	try {
		const entries = await evmReader(ethereum, { baseUrl: plain.baseUrl }).read(p);
		assert.deepEqual(
			entries.filter((e) => e.type === 'fee').map((e) => e.amount),
			['-0.00000021', '-0.0000003']
		);
	} finally {
		await plain.close();
	}
});
