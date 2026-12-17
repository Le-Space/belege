// SPDX-License-Identifier: AGPL-3.0-or-later
// An own Hedera account through Belege's wallet service: HBAR received and
// paid, the fee as an entry of its own, a staking reward, USDC by Circle's
// mainnet token, a token outside the list counted and left out, the account
// named by its EVM address, errors that name no account. Every account,
// token and amount is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createWalletService, CHAINS, publicChains } from '../src/index.js';
import { NETWORKS, TOKENS } from '../src/hedera.js';
import { fakeMirror, hederaTx } from './support/fake-hedera.js';

const OURS = '0.0.1234567';
const OURS_EVM = '0x000000000000000000000000000000000012d687';
const CUSTOMER = '0.0.1234568';
const SHOP = '0.0.1234569';
const USDC = '0.0.456858';
const OTHER_TOKEN = '0.0.1234599';
const HBAR = 100_000_000;

function mirror() {
	return fakeMirror({
		txs: [
			hederaTx({
				day: '2026-10-01',
				payer: CUSTOMER,
				transfers: [
					[CUSTOMER, -50 * HBAR],
					[OURS, 50 * HBAR]
				]
			}),
			hederaTx({
				day: '2026-10-02',
				payer: OURS,
				memo: 'Rechnung 42',
				transfers: [
					[OURS, -12.5 * HBAR],
					[SHOP, 12.5 * HBAR]
				]
			}),
			hederaTx({
				day: '2026-10-03',
				payer: CUSTOMER,
				tokens: [
					[USDC, CUSTOMER, -12_340_000],
					[USDC, OURS, 12_340_000]
				]
			}),
			hederaTx({
				day: '2026-10-04',
				payer: OURS,
				rewards: [[OURS, 0.25 * HBAR]]
			}),
			hederaTx({
				day: '2026-10-05',
				payer: CUSTOMER,
				tokens: [
					[OTHER_TOKEN, CUSTOMER, -1000],
					[OTHER_TOKEN, OURS, 1000]
				]
			})
		],
		accounts: {
			[OURS]: {
				hbar: 37.75 * HBAR - 2 * 100_000,
				evm: OURS_EVM,
				tokens: { [USDC]: [12_340_000, 6], [OTHER_TOKEN]: [1000, 2] }
			}
		}
	});
}

test('the registry lists Hedera with HBAR and USDC, read by the public Mirror Node', () => {
	const hedera = /** @type {import('../src/registry.js').HederaChain} */ (CHAINS.hedera);
	assert.equal(hedera.kind, 'hedera');
	assert.equal(hedera.endpoints.api, NETWORKS.mainnet.api);
	for (const [id, t] of Object.entries(hedera.tokens))
		assert.deepEqual(TOKENS.mainnet[id], {
			symbol: t.symbol,
			priceAs: t.symbol,
			decimals: t.decimals
		});
	const listed = publicChains().find((c) => c.id === 'hedera');
	assert.deepEqual(listed?.assets, ['HBAR', 'USDC']);
	assert.equal(listed?.nativeSymbol, 'HBAR');
	assert.equal(hedera.explorer.name, 'HashScan');
});

test('a sync: HBAR in and out, the fees, a reward, USDC; another token left out', async () => {
	const api = mirror();
	const service = createWalletService({ fetch: api.fetch, sleep: async () => {} });
	const r = await service.sync({ chain: 'hedera', address: OURS, endpoints: { api: api.url } });
	assert.equal(r.chain, 'hedera');
	assert.deepEqual(
		r.entries.map((e) => [e.date, e.type, e.kind, e.asset, e.amount]),
		[
			['2026-10-01', 'received', 'transfer', 'HBAR', '50'],
			['2026-10-02', 'fee', 'fee', 'HBAR', '-0.001'],
			['2026-10-02', 'sent', 'transfer', 'HBAR', '-12.5'],
			['2026-10-03', 'received', 'transfer', 'USDC', '12.34'],
			['2026-10-04', 'fee', 'fee', 'HBAR', '-0.001'],
			['2026-10-04', 'received', 'reward', 'HBAR', '0.25']
		]
	);
	const paid = r.entries.find((e) => e.type === 'sent');
	assert.equal(paid?.counterparty, SHOP);
	assert.equal(paid?.memo, 'Rechnung 42');
	assert.match(paid?.hash ?? '', /^0\.0\.1234567@\d+\.\d{9}$/);
	assert.match(
		paid?.explorerUrl ?? '',
		/^https:\/\/hashscan\.io\/mainnet\/transaction\/\d+\.\d{9}$/
	);
	const fee = r.entries.find((e) => e.type === 'fee');
	assert.equal(fee?.counterparty, '');
	assert.ok(fee?.id.endsWith(':fee'));
	assert.ok(r.entries.every((e) => !e.id.startsWith('hedera:')));
	assert.equal(r.unknownAssets, 1);
	assert.deepEqual(
		r.balances.map((b) => [b.asset, b.amount]),
		[
			['HBAR', '37.748'],
			['USDC', '12.34']
		]
	);
	assert.equal(r.addressUrl, `https://hashscan.io/mainnet/account/${OURS}`);
	// Only the Mirror Node was asked.
	assert.ok(api.calls.every((c) => c.startsWith(`${api.url}/api/v1/`)));
});

test('an account named by its EVM address is read under it, linked by its id', async () => {
	const api = mirror();
	const service = createWalletService({ fetch: api.fetch, sleep: async () => {} });
	const r = await service.sync({
		chain: 'hedera',
		address: OURS_EVM.toUpperCase().replace('0X', '0x'),
		endpoints: { api: api.url }
	});
	assert.equal(r.entries.length, 6);
	assert.ok(r.entries.every((e) => !e.id.startsWith('hedera:')));
	assert.equal(r.addressUrl, `https://hashscan.io/mainnet/account/${OURS}`);
});

test('a young account is read from its creation, not through years of empty windows', async () => {
	const api = fakeMirror({
		txs: [
			hederaTx({
				day: '2026-10-01',
				payer: CUSTOMER,
				transfers: [
					[CUSTOMER, -5 * HBAR],
					[OURS, 5 * HBAR]
				]
			})
		],
		accounts: { [OURS]: { hbar: 5 * HBAR, created: '2026-09-30' } },
		now: '2026-12-31'
	});
	const service = createWalletService({ fetch: api.fetch, sleep: async () => {} });
	const r = await service.sync({ chain: 'hedera', address: OURS, endpoints: { api: api.url } });
	assert.deepEqual(
		r.entries.map((e) => `${e.type} ${e.amount}`),
		['received 5']
	);
	const listings = api.calls.filter((c) => c.includes('/api/v1/transactions?'));
	// 2026-09-30 to 2026-12-31: two windows of 60 days, not 44 since 2019.
	assert.ok(listings.length <= 2, `${listings.length} listings`);
	assert.match(listings[0], /timestamp=gte:1790726400\.000000000/);

	// Without a creation date it reads from 2019 on, as before.
	const old = mirror();
	await createWalletService({ fetch: old.fetch, sleep: async () => {} }).sync({
		chain: 'hedera',
		address: OURS,
		endpoints: { api: old.url }
	});
	assert.ok(old.calls.filter((c) => c.includes('/api/v1/transactions?')).length > 40);
});

test('an address that is not Hedera is refused before anything is asked', async () => {
	/** @type {string[]} */
	const asked = [];
	const service = createWalletService({
		fetch: async (url) => {
			asked.push(String(url));
			return new Response('{}');
		}
	});
	for (const address of ['0.0.0', '1.2.3', 'wolkenfabrik.near', '0xabc'])
		await assert.rejects(service.sync({ chain: 'hedera', address }), { code: 'WALLET_ADDRESS' });
	assert.deepEqual(asked, []);
});

test('errors name the host, never the account', async () => {
	const unknown = createWalletService({ fetch: mirror().fetch, sleep: async () => {} });
	await assert.rejects(
		unknown.sync({ chain: 'hedera', address: '0.0.7654321', endpoints: { api: mirror().url } }),
		(/** @type {any} */ e) => {
			assert.equal(e.code, 'WALLET_ADDRESS');
			assert.ok(!String(e.message).includes('7654321'));
			return true;
		}
	);
	const down = fakeMirror({ txs: [], down: true });
	const service = createWalletService({ fetch: down.fetch, sleep: async () => {} });
	await assert.rejects(
		service.sync({ chain: 'hedera', address: OURS, endpoints: { api: down.url } }),
		(/** @type {any} */ e) => {
			assert.equal(e.code, 'WALLET_UNREACHABLE');
			assert.match(e.message, /mirror\.example\.com/);
			assert.ok(!String(e.message).includes(OURS));
			return true;
		}
	);
});
