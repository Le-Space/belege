// SPDX-License-Identifier: AGPL-3.0-or-later
// An own Solana wallet through Belege's wallet service: SOL, EURC and the fee
// as WalletEntry records, wSOL booked as SOL, a mint the wallet sent booked by
// its address's start, the Helius key used only without an own endpoint and
// never named in an error. Every address, signature, key and amount is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createWalletService, CHAINS } from '../src/index.js';
import { TOKENS, WRAPPED_SOL } from '../src/solana.js';
import { fakeAddress, fakeSolana, solanaTx } from './support/fake-solana.js';

const W = fakeAddress('wallet');
const SHOP = fakeAddress('shop');
const CUSTOMER = fakeAddress('customer');
const EURC = Object.keys(TOKENS.mainnet).find((m) => TOKENS.mainnet[m].symbol === 'EURC') ?? '';
const OTHER = fakeAddress('mint-other');
const W_EURC = fakeAddress('ata-w-eurc');
const C_EURC = fakeAddress('ata-c-eurc');
const W_WSOL = fakeAddress('ata-w-wsol');
const W_OTHER = fakeAddress('ata-w-other');
const S_OTHER = fakeAddress('ata-s-other');
const SOL = 1_000_000_000;
const KEY = '00000000-0000-4000-8000-000000000000';

function node(url = 'https://solana-rpc.example') {
	return fakeSolana({
		url,
		txs: [
			solanaTx({
				day: '2026-10-01',
				payer: CUSTOMER,
				sol: [
					[CUSTOMER, -SOL],
					[W, SOL]
				]
			}),
			solanaTx({
				day: '2026-10-02',
				payer: CUSTOMER,
				tokens: [
					{ mint: EURC, account: C_EURC, owner: CUSTOMER, pre: 50_000_000, post: 30_000_000 },
					{ mint: EURC, account: W_EURC, owner: W, pre: 0, post: 20_000_000 }
				]
			}),
			// wraps 0.2 SOL
			solanaTx({
				day: '2026-10-03',
				payer: W,
				sol: [
					[W, -0.2 * SOL],
					[W_WSOL, 0.2 * SOL]
				],
				tokens: [
					{ mint: WRAPPED_SOL, account: W_WSOL, owner: W, pre: 0, post: 0.2 * SOL, decimals: 9 }
				]
			}),
			// sends 5 units of a token outside the list
			solanaTx({
				day: '2026-10-04',
				payer: W,
				tokens: [
					{ mint: OTHER, account: W_OTHER, owner: W, pre: 100, post: 95, decimals: 0 },
					{ mint: OTHER, account: S_OTHER, owner: SHOP, pre: 0, post: 5, decimals: 0 }
				]
			})
		],
		balances: { [W]: SOL - 0.2 * SOL - 2 * 5000 },
		tokenAccounts: [
			{ owner: W, address: W_EURC, mint: EURC, amount: 20_000_000 },
			{ owner: W, address: W_WSOL, mint: WRAPPED_SOL, amount: 0.2 * SOL, decimals: 9 },
			{ owner: W, address: W_OTHER, mint: OTHER, amount: 95, decimals: 0 }
		]
	});
}

test('the registry lists Solana with EURC and USDC, read by its RPC', () => {
	const solana = /** @type {import('../src/registry.js').SolanaChain} */ (CHAINS.solana);
	assert.equal(solana.kind, 'solana');
	assert.deepEqual(
		Object.values(solana.tokens).map((t) => t.symbol),
		['EURC', 'USDC']
	);
	for (const [mint, t] of Object.entries(solana.tokens))
		assert.deepEqual(TOKENS.mainnet[mint], {
			symbol: t.symbol,
			priceAs: t.symbol,
			decimals: t.decimals
		});
	assert.equal(solana.endpoints.rpc, 'https://api.mainnet-beta.solana.com');
});

test('a sync: SOL, EURC, the fees; wSOL as SOL; a mint it sent by its start', async () => {
	const rpc = node();
	const service = createWalletService({
		fetch: rpc.fetch,
		solanaIntervalMs: 0,
		sleep: async () => {}
	});
	const r = await service.sync({ chain: 'solana', address: W, endpoints: { rpc: rpc.url } });
	assert.equal(r.chain, 'solana');
	assert.deepEqual(
		r.entries.map((e) => [e.date, e.type, e.asset, e.amount]),
		[
			['2026-10-01', 'received', 'SOL', '1'],
			['2026-10-02', 'received', 'EURC', '20'],
			// within a transaction by id: `<sig>:So11…` (wSOL), `<sig>:fee`, `<sig>:sol`
			['2026-10-03', 'received', 'SOL', '0.2'],
			['2026-10-03', 'fee', 'SOL', '-0.000005'],
			['2026-10-03', 'sent', 'SOL', '-0.2'],
			['2026-10-04', 'sent', OTHER.slice(0, 8), '-5'],
			['2026-10-04', 'fee', 'SOL', '-0.000005']
		]
	);
	const other = r.entries.find((e) => e.contract === OTHER);
	assert.equal(other?.listed, false);
	assert.ok(r.entries.every((e) => !e.id.startsWith('solana:')));
	assert.ok(r.entries.find((e) => e.type === 'fee')?.id.endsWith(':fee'));
	assert.deepEqual(
		r.balances.map((b) => [b.asset, b.amount]),
		[
			['SOL', '0.99999'],
			['EURC', '20'],
			[OTHER.slice(0, 8), '95']
		]
	);
	assert.match(r.addressUrl, /^https:\/\/solscan\.io\/account\//);
	assert.match(r.entries[0].explorerUrl, /^https:\/\/solscan\.io\/tx\//);
});

test('with a Helius key and no own endpoint, Helius is asked; its key in no error', async () => {
	const helius = node('https://mainnet.helius-rpc.com');
	const service = createWalletService({
		fetch: helius.fetch,
		heliusKey: async () => KEY,
		solanaIntervalMs: 0
	});
	assert.equal(await service.helius(), true);
	const r = await service.sync({ chain: 'solana', address: W });
	assert.equal(r.entries.length, 7);

	// An own endpoint wins over the key.
	const own = node();
	const other = createWalletService({
		fetch: own.fetch,
		heliusKey: async () => KEY,
		solanaIntervalMs: 0
	});
	await other.sync({ chain: 'solana', address: W, endpoints: { rpc: own.url } });
	assert.ok(own.calls.length > 0);

	const failing = createWalletService({
		fetch: async () => new Response('{}', { status: 401 }),
		heliusKey: async () => KEY,
		solanaIntervalMs: 0,
		sleep: async () => {}
	});
	await assert.rejects(failing.sync({ chain: 'solana', address: W }), (/** @type {any} */ e) => {
		assert.ok(!String(e.message).includes(KEY));
		assert.ok(!String(e.message).includes(W));
		return true;
	});
});

test('an address that is not Solana is refused', async () => {
	const service = createWalletService({ fetch: async () => new Response('{}') });
	await assert.rejects(service.sync({ chain: 'solana', address: '0xabc' }), {
		code: 'WALLET_ADDRESS'
	});
});
