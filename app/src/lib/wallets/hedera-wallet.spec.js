// A Hedera account as an own wallet: the account id (or its EVM address) as
// its address, its name, a sync through the bridge's wallet service against a
// made-up Mirror Node (@le-space/chains/testing/hedera), the transaction id an
// exchange names for a withdrawal, and the export's CAIP-19. Every account,
// token and amount is made up.
import { describe, expect, it } from 'vitest';

import { createWalletService } from '@le-space/chains';
import { fakeMirror, hederaTx } from '@le-space/chains/testing/hedera';
import { memoryCollection } from '../bank/test-support.js';
import { chainOfHash, hashUrl, HASH_CHAINS } from '../assets/hash-chain.js';
import { assetOf } from '../assets/registry.js';
import { normalizeTxRef } from '../matching/context.js';
import {
	WALLET_CHAINS,
	addressExplorerUrl,
	looksLikeAddress,
	normalizeAddress,
	walletAccountName
} from './chains.js';
import { addWallet, syncWallet } from './wallet-sync.js';

const OURS = '0.0.1234567';
const OURS_EVM = '0x000000000000000000000000000000000012d687';
const CUSTOMER = '0.0.1234568';
const SHOP = '0.0.1234569';
const USDC = '0.0.456858';
const HBAR = 100_000_000;

/** EUR per unit, made up. */
const RATES = /** @type {Record<string, string>} */ ({ HBAR: '0.2', USDC: '0.9' });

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
			})
		],
		accounts: {
			[OURS]: { hbar: 37.5 * HBAR - 100_000, evm: OURS_EVM, tokens: { [USDC]: [12_340_000, 6] } }
		}
	});
}

function store() {
	return {
		accounts: memoryCollection('accounts').collection,
		transactions: memoryCollection('transactions').collection,
		settings: memoryCollection('settings').collection,
		events: memoryCollection('events').collection
	};
}

/** @param {ReturnType<typeof mirror>} api the same node for every sync: hederaTx counts the time up */
function client(api) {
	const service = createWalletService({ fetch: api.fetch, sleep: async () => {} });
	return /** @type {any} */ ({
		walletHistory: (/** @type {string} */ chain, /** @type {any} */ body) =>
			service.sync({ chain, address: body.address, endpoints: { api: api.url } }),
		rate: async (/** @type {string} */ asset, /** @type {string} */ date) => ({
			asset,
			date,
			currency: 'EUR',
			rate: RATES[asset],
			usdRate: null,
			source: 'coingecko',
			at: `${date}T00:00:00Z`
		})
	});
}

describe('a Hedera account as a wallet', () => {
	const hedera = WALLET_CHAINS.hedera;

	it('takes an account id or its EVM address, the latter in lower case', () => {
		expect(looksLikeAddress(hedera, OURS)).toBe(true);
		expect(looksLikeAddress(hedera, OURS_EVM.toUpperCase().replace('0X', '0x'))).toBe(true);
		expect(normalizeAddress(hedera, ` ${OURS} `)).toBe(OURS);
		expect(normalizeAddress(hedera, OURS_EVM.toUpperCase().replace('0X', '0x'))).toBe(OURS_EVM);
		for (const no of ['0.0.0', '0.0.', '1.2.3', '0.0.12a', 'wolkenfabrik.near', '0xabc'])
			expect(looksLikeAddress(hedera, no)).toBe(false);
	});

	it('names its accounts by the account id, an EVM address by its tail', () => {
		expect(walletAccountName(hedera, 'HBAR', OURS)).toBe(`Wallet HBAR ${OURS}`);
		expect(walletAccountName(hedera, 'USDC', OURS_EVM)).toBe('Wallet USDC ···12d687');
		expect(assetOf('HBAR')).toMatchObject({
			decimals: 8,
			chain: 'hedera:mainnet',
			caip19: 'hedera:mainnet/slip44:3030'
		});
	});

	it('links the account on HashScan from a booking’s link', () => {
		expect(
			addressExplorerUrl(
				'https://hashscan.io/mainnet/transaction/1790000000.000000001',
				`${CUSTOMER}@1789999995.000000000`,
				OURS
			)
		).toBe(`https://hashscan.io/mainnet/account/${OURS}`);
	});

	it('a transaction id names Hedera, in either form, and pairs as one', () => {
		const explorers = `${OURS}@1790000000.000123456`;
		const mirrorForm = `${OURS}-1790000000-123456`;
		expect(chainOfHash({ hash: explorers })).toEqual({
			chains: [HASH_CHAINS.hedera],
			via: 'hash-form'
		});
		expect(chainOfHash({ hash: mirrorForm, method: 'Hedera (HBAR)' }).via).toBe('method');
		expect(normalizeTxRef(mirrorForm)).toBe(normalizeTxRef(explorers));
		expect(hashUrl(HASH_CHAINS.hedera, explorers)).toBe(
			`https://hashscan.io/mainnet/transaction/${OURS}-1790000000-000123456`
		);
	});

	it('a sync books HBAR in and out with the fee, and USDC; links HashScan', async () => {
		const s = store();
		const wallet = await addWallet(s.settings, { chain: 'hedera', address: OURS });
		const now = new Date('2026-11-17T08:00:00Z');
		const api = mirror();
		const first = await syncWallet({ client: client(api), store: s, wallet, now });
		// received, sent, its fee, USDC received
		expect(first.totals).toEqual({ new: 4, updated: 0, skipped: 0 });
		expect(first.unpriced).toEqual([]);

		const accounts = (await s.accounts.list()).sort((a, b) => (a.name < b.name ? -1 : 1));
		expect(accounts.map((a) => [a.name, a.source, a.kind, a.asset, a.balance])).toEqual([
			[`Wallet HBAR ${OURS}`, 'hedera', 'wallet', 'HBAR', '37.499'],
			[`Wallet USDC ${OURS}`, 'hedera', 'wallet', 'USDC', '12.34']
		]);
		expect(accounts[0].addressUrl).toBe(`https://hashscan.io/mainnet/account/${OURS}`);

		const again = await syncWallet({ client: client(api), store: s, wallet, now });
		expect(again.totals.new).toBe(0);
	});
});
