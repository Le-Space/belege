// Own wallets: from the bridge's entries to bookings, the accounts per
// asset, the euro values, the explorer links, and which bookings need no
// receipt. The bridge side runs for real against its fake chain nodes
// (@belege/bridge/testing/chains); every address, hash and amount is made up.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CHAINS, createWalletService } from '@le-space/chains';
import {
	EVM,
	fakeHash,
	NYX,
	startFakeBlockscout,
	startFakeCosmos
} from '@belege/bridge/testing/chains';
import {
	FAKE_ALCHEMY_KEY,
	blockscoutView,
	evmChain,
	startFakeAlchemy
} from '@belege/bridge/testing/alchemy';
import { memoryCollection } from '../bank/test-support.js';
import { buildMatchingContext } from '../matching/context.js';
import { setSetting } from '../store/settings.js';
import { classifyTransaction } from '../matching/classify.js';
import { classificationLine } from '../matching/explain.js';
import { describeEvent } from '../activity/view.js';
import {
	WALLET_CHAINS,
	isWalletSource,
	looksLikeAddress,
	normalizeAddress,
	safeExplorerUrl,
	walletAccountName
} from './chains.js';
import {
	addWallet,
	assetLedgerPlan,
	cleanWalletMeta,
	noteAssetLedger,
	walletLedgers,
	exchangeWithdrawalHashes,
	loadWallets,
	readWholeHistory,
	reconcileSourceIds,
	removeWallet,
	syncWallet,
	updateWalletMeta,
	walletAccountLabel,
	walletTransactions
} from './wallet-sync.js';

/** EUR per unit, made up. */
const RATES = /** @type {Record<string, string>} */ ({
	NYM: '0.05',
	NYX: '0.02',
	AKT: '1.5',
	ETH: '2000',
	USDC: '0.9'
});
/** @param {string} asset @param {string} date */
const rate = async (asset, date) => {
	if (!RATES[asset]) throw new Error(`no rate source for ${asset}`);
	return {
		asset,
		date,
		currency: /** @type {const} */ ('EUR'),
		rate: RATES[asset],
		usdRate: null,
		source: /** @type {const} */ ('coingecko'),
		at: `${date}T00:00:00Z`
	};
};

function store() {
	return {
		accounts: memoryCollection('accounts').collection,
		transactions: memoryCollection('transactions').collection,
		settings: memoryCollection('settings').collection,
		events: memoryCollection('events').collection
	};
}

/**
 * A bridge client that is the bridge's own wallet service, pointed at fakes.
 *
 * @param {Record<string, Record<string, string>>} endpoints
 * @param {{ alchemyBaseUrl?: (network: string) => string }} [alchemy] a fake Alchemy, with its key
 */
function clientFor(endpoints, alchemy = {}) {
	const service = createWalletService({
		allowLoopback: true,
		sleep: async () => {},
		...(alchemy.alchemyBaseUrl
			? { alchemyKey: async () => FAKE_ALCHEMY_KEY, alchemyBaseUrl: alchemy.alchemyBaseUrl }
			: {})
	});
	/** @type {string[]} */ const rateCalls = [];
	const client = /** @type {any} */ ({
		walletHistory: (/** @type {string} */ chain, /** @type {any} */ body) =>
			service.sync({ chain, address: body.address, endpoints: endpoints[chain] }),
		rate: async (/** @type {string} */ asset, /** @type {string} */ date, /** @type {any} */ o) => {
			rateCalls.push(`${asset} ${date} ${o?.prefer ?? '-'}`);
			return rate(asset, date);
		}
	});
	return { client, rateCalls };
}

describe('the chain table', () => {
	it('agrees with the bridge’s', () => {
		expect(Object.keys(WALLET_CHAINS).sort()).toEqual(Object.keys(CHAINS).sort());
		for (const [id, c] of Object.entries(WALLET_CHAINS)) {
			const b = /** @type {any} */ (CHAINS)[id];
			expect([c.kind, c.name, c.shortName]).toEqual([b.kind, b.name, b.shortName]);
			const native = b.kind === 'cosmos' ? b.denoms[b.nativeDenom].symbol : b.native.symbol;
			expect(c.nativeSymbol).toBe(native);
			if (b.kind === 'cosmos') expect(c.bech32Prefix).toBe(b.bech32Prefix);
			expect(c.caip2).toBe(b.caip2);
			const tokens = Object.fromEntries(
				Object.entries(b.tokens ?? {}).map(([contract, a]) => [
					/** @type {any} */ (a).symbol,
					contract
				])
			);
			expect(c.tokens ?? {}).toEqual(tokens);
		}
	});

	it('names accounts, checks addresses roughly, keeps only https links', () => {
		expect(walletAccountName(WALLET_CHAINS.nyx, 'NYM', NYX.wallet)).toBe(
			`Wallet NYM ···${NYX.wallet.slice(-6)}`
		);
		expect(walletAccountName(WALLET_CHAINS.base, 'USDC', EVM.wallet)).toBe(
			`Wallet USDC (Base) ···${EVM.wallet.slice(-6)}`
		);
		expect(looksLikeAddress(WALLET_CHAINS.nyx, NYX.wallet)).toBe(true);
		expect(looksLikeAddress(WALLET_CHAINS.akash, NYX.wallet)).toBe(false);
		expect(looksLikeAddress(WALLET_CHAINS.ethereum, EVM.wallet)).toBe(true);
		expect(
			normalizeAddress(WALLET_CHAINS.ethereum, EVM.wallet.toUpperCase().replace('0X', '0x'))
		).toBe(EVM.wallet);
		expect(isWalletSource('nyx')).toBe(true);
		expect(isWalletSource('kraken')).toBe(false);
		expect(safeExplorerUrl('https://example.org/tx/1')).toBe('https://example.org/tx/1');
		expect(safeExplorerUrl('javascript:alert(1)')).toBe(null);
		expect(safeExplorerUrl('http://example.org/tx/1')).toBe(null);
	});
});

describe('a Bitcoin wallet', () => {
	it('is known by the fingerprint of the key in the bridge, never by an address', () => {
		const btc = WALLET_CHAINS.bitcoin;
		expect(looksLikeAddress(btc, 'btc-0a1b2c3d')).toBe(true);
		expect(looksLikeAddress(btc, 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu')).toBe(false);
		expect(looksLikeAddress(btc, 'zpub6r')).toBe(false);
		expect(walletAccountName(btc, 'BTC', 'btc-0a1b2c3d')).toBe('Wallet BTC ···1b2c3d');
	});
});

describe('walletTransactions', () => {
	/** @param {Partial<import('../bridge/client.js').WalletEntry>} e @returns {import('../bridge/client.js').WalletEntry} */
	const entry = (e) => ({
		id: 'H:0',
		hash: 'H',
		height: 1,
		time: '2026-09-02T10:00:00.000Z',
		date: '2026-09-02',
		type: 'sent',
		kind: 'transfer',
		asset: 'NYM',
		amount: '-12.5',
		decimals: 6,
		counterparty: NYX.friend,
		counterpartyLabel: '',
		memo: '',
		success: true,
		explorerUrl: 'https://explorer.example/tx/H',
		...e
	});

	it('values each entry at the day’s rate, the fee apart, with hash, address and link', async () => {
		const hash = fakeHash('spec-send');
		const { byAsset, unpriced } = await walletTransactions(
			[
				entry({
					id: `${hash}:fee`,
					hash,
					type: 'fee',
					kind: 'fee',
					amount: '-0.005',
					counterparty: ''
				}),
				entry({ id: `${hash}:0`, hash, memo: 'Rechnung Test 1' })
			],
			rate
		);
		expect(unpriced).toEqual([]);
		const [fee, sent] = /** @type {any[]} */ (byAsset.get('NYM'));
		expect(fee).toMatchObject({
			sourceId: `${hash}:fee`,
			movement: 'fee',
			amountCents: 0, // 0.005 NYM × 0.05 EUR rounds to 0 cents
			txRef: hash,
			counterpartyName: 'Netzwerkgebühr',
			crypto: { asset: 'NYM', quantity: '-5000', decimals: 6 }
		});
		expect(fee.counterpartyAddress).toBe('');
		expect(sent).toMatchObject({
			sourceId: `${hash}:0`,
			movement: 'transfer',
			amountCents: -63, // 12.5 × 0.05 = 0.625 → half away from zero
			currency: 'EUR',
			counterpartyName: NYX.friend,
			counterpartyAddress: NYX.friend,
			txRef: hash,
			explorerUrl: 'https://explorer.example/tx/H',
			bookingType: 'Gesendet',
			crypto: {
				asset: 'NYM',
				quantity: '-12500000',
				decimals: 6,
				valuation: { rate: '0.05', currency: 'EUR', source: 'coingecko' }
			}
		});
		expect(sent.purpose).toBe(
			`Gesendet · Memo: Rechnung Test 1 · Tx ${hash.slice(0, 8)}…${hash.slice(-4)}`
		);
	});

	it('rewards, staking and a failed transaction’s fee are told apart; no rate: left out and named', async () => {
		const { byAsset, unpriced } = await walletTransactions(
			[
				entry({
					id: 'A:0',
					type: 'received',
					kind: 'reward',
					amount: '1',
					counterpartyLabel: 'Staking-Belohnungen (distribution)'
				}),
				entry({ id: 'A:1', kind: 'stake', amount: '-100' }),
				entry({
					id: 'B:fee',
					type: 'fee',
					kind: 'fee',
					amount: '-0.003',
					success: false,
					counterparty: ''
				}),
				entry({ id: 'C:0', type: 'received', asset: 'ATOM', amount: '1' }),
				entry({ id: 'D:0', explorerUrl: 'javascript:alert(1)' })
			],
			rate
		);
		const list = /** @type {any[]} */ (byAsset.get('NYM'));
		expect(list.map((t) => [t.movement, t.bookingType])).toEqual([
			['reward', 'Staking-Ertrag'],
			['stake', 'Delegation (Staking)'],
			['fee', 'Netzwerkgebühr (fehlgeschlagene Transaktion)'],
			['transfer', 'Gesendet']
		]);
		expect(list[0].counterpartyName).toBe('Staking-Belohnungen (distribution)');
		expect(list[3].explorerUrl).toBe('');
		expect(unpriced).toEqual([
			{ id: 'C:0', date: '2026-09-02', asset: 'ATOM', reason: 'no rate source for ATOM' }
		]);
	});
});

describe('wallets in the settings', () => {
	it('adds once per chain and address, keeps own endpoints, removes', async () => {
		const s = store();
		const upper = EVM.wallet.toUpperCase().replace('0X', '0x');
		const a = await addWallet(s.settings, {
			chain: 'ethereum',
			address: upper,
			endpoints: { api: ' ' }
		});
		const b = await addWallet(s.settings, { chain: 'ethereum', address: EVM.wallet });
		expect(b.id).toBe(a.id);
		expect(a).toMatchObject({ chain: 'ethereum', address: EVM.wallet, endpoints: {} });
		await addWallet(s.settings, {
			chain: 'nyx',
			address: NYX.wallet,
			endpoints: { rpc: 'https://rpc.example.org' }
		});
		expect((await loadWallets(s.settings)).map((w) => [w.chain, w.endpoints])).toEqual([
			['ethereum', {}],
			['nyx', { rpc: 'https://rpc.example.org' }]
		]);
		await removeWallet(s.settings, a.id);
		expect((await loadWallets(s.settings)).map((w) => w.chain)).toEqual(['nyx']);
		await expect(addWallet(s.settings, { chain: 'dogecoin', address: 'x' })).rejects.toThrow();
	});
});

describe('a wallet’s name, ledger accounts and cost centre', () => {
	it('cleans them, and refuses a ledger account or cost centre that cannot be one', () => {
		expect(
			cleanWalletMeta({
				name: '  Projekt   Nord  ',
				ledgerAccounts: { NYM: ' 1210 ', NYX: '' },
				costCentre: 'P100'
			})
		).toEqual({
			name: 'Projekt Nord',
			ledgerAccounts: { NYM: '1210', NYX: '' },
			costCentre: 'P100'
		});
		expect(cleanWalletMeta({})).toEqual({ name: '', ledgerAccounts: {}, costCentre: '' });
		expect(() => cleanWalletMeta({ ledgerAccounts: { NYM: '12a' } })).toThrow(/Kontonummer/);
		expect(() => cleanWalletMeta({ costCentre: 'P 100' })).toThrow(/Kostenstelle/);
		expect(() => cleanWalletMeta({ costCentre: 'x'.repeat(37) })).toThrow(/Kostenstelle/);
	});

	it('names the asset accounts by the wallet’s name, with the network on EVM', () => {
		const eth = /** @type {any} */ (WALLET_CHAINS.ethereum);
		const nyx = /** @type {any} */ (WALLET_CHAINS.nyx);
		expect(walletAccountLabel(eth, 'USDC', { address: EVM.wallet, name: 'Projekt Nord' })).toBe(
			'Projekt Nord · USDC (Ethereum)'
		);
		expect(walletAccountLabel(nyx, 'NYM', { address: NYX.wallet, name: 'Projekt Nord' })).toBe(
			'Projekt Nord · NYM'
		);
		expect(walletAccountLabel(nyx, 'NYM', { address: NYX.wallet })).toBe(
			walletAccountName(nyx, 'NYM', NYX.wallet)
		);
	});

	it('plans a number per asset: the wallet’s for that asset, an old wallet’s one number to one asset only', () => {
		const near = /** @type {any} */ ({ id: 'near', nativeSymbol: 'NEAR' });
		const base = { id: 'near:x', chain: 'near', address: 'x', endpoints: {}, addedAt: '' };
		// Per asset: each its own; an account that has one keeps it.
		expect(
			assetLedgerPlan({
				wallet: { ...base, ledgerAccounts: { NEAR: '1204', USDC: '1205' } },
				chain: near,
				assets: ['NEAR', 'USDC'],
				accounts: [{ asset: 'NEAR', ledgerAccount: '1299' }]
			})
		).toEqual(new Map([['USDC', '1205']]));
		// The old one number: the native asset first, the others none.
		expect(
			assetLedgerPlan({
				wallet: { ...base, ledgerAccount: '1204' },
				chain: near,
				assets: ['USDC', 'NEAR', 'AURORA'],
				accounts: []
			})
		).toEqual(new Map([['NEAR', '1204']]));
		// …and not at all while an asset account of the wallet holds it.
		expect(
			assetLedgerPlan({
				wallet: { ...base, ledgerAccount: '1204' },
				chain: near,
				assets: ['NEAR', 'USDC'],
				accounts: [{ asset: 'NEAR', ledgerAccount: '1204' }]
			})
		).toEqual(new Map());
		// The numbers as they stand: the accounts' own first, the old number for the native asset.
		expect(
			walletLedgers(
				{ ...base, ledgerAccount: '1204', ledgerAccounts: { USDC: '1205' } },
				[{ asset: 'USDC', ledgerAccount: '1206' }],
				near
			)
		).toEqual({ USDC: '1206' });
		expect(walletLedgers({ ...base, ledgerAccount: '1204' }, [], near)).toEqual({ NEAR: '1204' });
	});

	it('added with one, a sync gives it to the native asset only; each asset keeps its own number', async () => {
		const nyxNode = await startFakeCosmos();
		try {
			const s = store();
			const { client } = clientFor({ nyx: nyxNode.endpoints });
			const wallet = await addWallet(s.settings, {
				chain: 'nyx',
				address: NYX.wallet,
				name: 'Projekt Nord',
				ledgerAccounts: { NYM: '1210' },
				costCentre: 'P100'
			});
			const now = new Date('2026-09-26T08:00:00Z');
			await syncWallet({ client, store: s, wallet, now });
			const fields = async () =>
				(await s.accounts.list())
					.map((a) => [a.name, a.ledgerAccount ?? null, a.costCentre])
					.sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1));
			expect(await fields()).toEqual([
				['Projekt Nord · NYM', '1210', 'P100'],
				['Projekt Nord · NYX', null, 'P100']
			]);

			// The dialog sets one asset's number; the other keeps its own.
			const changed = await updateWalletMeta(s, wallet.id, {
				name: 'Projekt Süd',
				ledgerAccounts: { NYX: '1211' },
				costCentre: ''
			});
			expect(changed).not.toHaveProperty('costCentre');
			expect(changed).not.toHaveProperty('ledgerAccount');
			expect(changed.ledgerAccounts).toEqual({ NYM: '1210', NYX: '1211' });
			expect(await fields()).toEqual([
				['Projekt Süd · NYM', '1210', null],
				['Projekt Süd · NYX', '1211', null]
			]);

			// A row of the DATEV table: that account, noted on the wallet; a sync keeps it.
			const nyx = (await s.accounts.list()).find((a) => a.asset === 'NYX');
			const edited = { ...nyx, ledgerAccount: '1215' };
			await s.accounts.put(edited);
			const noted = await noteAssetLedger(s, edited);
			expect(noted?.ledgerAccounts).toEqual({ NYM: '1210', NYX: '1215' });
			const [kept] = await loadWallets(s.settings);
			await syncWallet({ client, store: s, wallet: kept, now });
			expect((await fields()).map((f) => f[1])).toEqual(['1210', '1215']);

			// Without a name, the address tail again; the ledger accounts stay.
			await updateWalletMeta(s, wallet.id, { name: '', costCentre: '' });
			expect((await fields()).map((f) => f.slice(0, 2))).toEqual([
				[`Wallet NYM ···${NYX.wallet.slice(-6)}`, '1210'],
				[`Wallet NYX ···${NYX.wallet.slice(-6)}`, '1215']
			]);
			await expect(updateWalletMeta(s, wallet.id, { costCentre: 'P 1' })).rejects.toThrow();
			await expect(updateWalletMeta(s, 'nyx:unknown', {})).rejects.toThrow(/Unbekannte/);
		} finally {
			await nyxNode.close();
		}
	});

	it('an old wallet with one number: its accounts keep what they have, nothing is renumbered', async () => {
		const nyxNode = await startFakeCosmos();
		try {
			const s = store();
			const { client } = clientFor({ nyx: nyxNode.endpoints });
			const wallet = await addWallet(s.settings, { chain: 'nyx', address: NYX.wallet });
			// As an older version kept it: one number, given to every asset account.
			const old = { ...wallet, ledgerAccount: '1210' };
			await setSetting(s.settings, 'wallets', [old]);
			const now = new Date('2026-09-26T08:00:00Z');
			await syncWallet({ client, store: s, wallet: old, now });
			for (const a of await s.accounts.list())
				await s.accounts.put({ ...a, ledgerAccount: '1210' });
			await syncWallet({ client, store: s, wallet: old, now });
			const numbers = async () =>
				(await s.accounts.list())
					.sort((a, b) => (a.asset < b.asset ? -1 : 1))
					.map((a) => [a.asset, a.ledgerAccount]);
			expect(await numbers()).toEqual([
				['NYM', '1210'],
				['NYX', '1210']
			]);
			// The person gives NYX its own: the old one number goes, so that an
			// older device no longer hands it to every asset.
			const nyx = (await s.accounts.list()).find((a) => a.asset === 'NYX');
			await s.accounts.put({ ...nyx, ledgerAccount: '1211' });
			const noted = await noteAssetLedger(s, { ...nyx, ledgerAccount: '1211' });
			expect(noted).not.toHaveProperty('ledgerAccount');
			expect(noted?.ledgerAccounts).toEqual({ NYM: '1210', NYX: '1211' });
			const [kept] = await loadWallets(s.settings);
			await syncWallet({ client, store: s, wallet: kept, now });
			expect(await numbers()).toEqual([
				['NYM', '1210'],
				['NYX', '1211']
			]);
		} finally {
			await nyxNode.close();
		}
	});
});

describe('whether a read gave the whole history (#287)', () => {
	it('not a pruned node’s part, nor a read that ended early or cannot vouch for its start', () => {
		expect(readWholeHistory(undefined)).toBe(true);
		expect(readWholeHistory({ pruned: false, start: { reason: 'inner-receipts' } })).toBe(true);
		expect(readWholeHistory({ pruned: true })).toBe(false);
		expect(readWholeHistory({ pruned: true, completedBy: 'indexer' })).toBe(true);
		for (const reason of ['limit', 'no-count', 'unverified'])
			expect(readWholeHistory({ pruned: false, start: { reason } })).toBe(false);
	});
});

describe('syncWallet against the fake chains', () => {
	/** @type {Awaited<ReturnType<typeof startFakeCosmos>>} */ let nyxNode;
	/** @type {Awaited<ReturnType<typeof startFakeBlockscout>>} */ let scout;
	beforeAll(async () => {
		nyxNode = await startFakeCosmos();
		scout = await startFakeBlockscout();
	});
	afterAll(async () => {
		await nyxNode?.close();
		await scout?.close();
	});

	it('a Nyx wallet: an account per asset, balances, bookings with links; a second sync adds nothing', async () => {
		const s = store();
		const { client, rateCalls } = clientFor({ nyx: nyxNode.endpoints });
		const wallet = await addWallet(s.settings, { chain: 'nyx', address: NYX.wallet });
		const now = new Date('2026-09-26T08:00:00Z');
		const first = await syncWallet({ client, store: s, wallet, now });

		const accounts = (await s.accounts.list()).sort((a, b) => (a.name < b.name ? -1 : 1));
		expect(
			accounts.map((a) => [a.name, a.source, a.kind, a.asset, a.balance, a.balanceOn])
		).toEqual([
			[`Wallet NYM ···${NYX.wallet.slice(-6)}`, 'nyx', 'wallet', 'NYM', '137', '2026-09-26'],
			[`Wallet NYX ···${NYX.wallet.slice(-6)}`, 'nyx', 'wallet', 'NYX', '2', '2026-09-26']
		]);
		expect(accounts.every((a) => a.walletAddress === NYX.wallet && a.ibanLast4 === '')).toBe(true);
		// The whole history was read: the statement may reconcile against it (#287).
		expect(accounts.every((a) => a.fullHistory === true)).toBe(true);
		// The node gave block 1: each asset's first transaction is its proven
		// first appearance, the day of its first booking.
		const bookings = await s.transactions.list();
		for (const a of accounts) {
			const first = bookings
				.filter((t) => t.accountId === a.id)
				.map((t) => String(t.bookedAt))
				.sort()[0];
			expect(a.firstSeen).toEqual({
				at: new Date(first).toISOString(),
				source: 'chain',
				checkedOn: '2026-09-26'
			});
		}
		// The months' balances from the history only where it sums to today's
		// balance (#287, step 3): NYX's does; NYM's comes to 138.7… against the
		// node's 137 – something the history lacks – and gives none.
		expect(accounts.map((a) => a.monthBalances?.['2026-09'] ?? null)).toEqual([
			null,
			{ opening: '0', closing: '2000000', source: 'history' }
		]);
		expect(accounts[0].addressUrl).toBe(`https://nym.explorers.guru/account/${NYX.wallet}`);
		expect(first.totals).toEqual({ new: 125, updated: 0, skipped: 0 });
		expect(first.unpriced).toEqual([]);
		expect(first.unknownAssets).toBe(1);
		// No `prefer`: a wallet is no exchange booking.
		expect(rateCalls.every((c) => c.endsWith(' -'))).toBe(true);

		const txs = await s.transactions.list();
		const withdrawal = txs.find((t) => t.sourceId === `${fakeHash('withdrawal')}:m0:e3.0:NYM`);
		expect(withdrawal).toMatchObject({
			source: 'nyx',
			bookedOn: '2026-09-01',
			amountCents: 1250, // 250 NYM × 0.05
			quantity: '250000000',
			asset: 'NYM',
			txRef: fakeHash('withdrawal'),
			counterpartyAddress: NYX.exchange,
			explorerUrl: `https://nym.explorers.guru/transaction/${fakeHash('withdrawal')}`
		});
		expect(withdrawal?.purpose).toContain('Memo: Test-Memo Auszahlung');
		const failedFee = txs.find((t) => t.sourceId === `${fakeHash('failed')}:fee`);
		expect(failedFee).toMatchObject({ movement: 'fee', quantity: '-3000' });
		expect(txs.some((t) => t.sourceId.startsWith(`${fakeHash('failed')}:m`))).toBe(false);

		const again = await syncWallet({ client, store: s, wallet, now });
		expect(again.totals).toEqual({ new: 0, updated: 0, skipped: 125 });
		const [saved] = await loadWallets(s.settings);
		expect(saved.lastSyncedAt).toBe(now.toISOString());

		const event = (await s.events.list()).find((e) => e.new === 125);
		expect(event).toMatchObject({ kind: 'bank-sync', source: 'nyx', accounts: 2 });
		expect(describeEvent(/** @type {any} */ (event)).text).toContain('Wallet (Nym/Nyx)');
	});

	it('an Ethereum wallet: ETH and listed USDC, gas as fees, no account for tokens never touched', async () => {
		const s = store();
		const { client } = clientFor({ ethereum: scout.endpoints });
		const wallet = await addWallet(s.settings, { chain: 'ethereum', address: EVM.wallet });
		const result = await syncWallet({ client, store: s, wallet });
		const accounts = (await s.accounts.list()).sort((a, b) => (a.name < b.name ? -1 : 1));
		expect(accounts.map((a) => [a.name, a.balance])).toEqual([
			[`Wallet ETH (Ethereum) ···${EVM.wallet.slice(-6)}`, '0.31'],
			[`Wallet USDC (Ethereum) ···${EVM.wallet.slice(-6)}`, '450']
		]);
		expect(result.totals.new).toBe(8);
		// ETH's months from Blockscout's own balance history (#287, step 3); USDC's has none there.
		expect(accounts[0].monthBalances?.['2026-02']).toEqual({
			opening: '0',
			closing: '500000000000000000',
			source: 'explorer'
		});
		expect(accounts[0].monthBalances?.['2026-03']).toEqual({
			opening: '500000000000000000',
			closing: '310000000000000000',
			source: 'explorer'
		});
		const txs = await s.transactions.list();
		const usdcOut = txs.find((t) => t.asset === 'USDC' && t.amountCents < 0);
		expect(usdcOut).toMatchObject({
			amountCents: -27000, // 300 USDC × 0.90
			txRef: fakeHash('usdc-out', true),
			counterpartyAddress: EVM.exchange,
			explorerUrl: `https://etherscan.io/tx/${fakeHash('usdc-out', true)}`
		});
		expect(txs.filter((t) => t.movement === 'fee').map((t) => t.sourceId)).toContain(
			`${fakeHash('usdc-out', true)}:fee`
		);
	});
});

describe('which wallet bookings need no receipt', () => {
	const A = NYX.wallet;
	const B = NYX.friend;
	const hash = fakeHash('between own wallets');
	/** @param {Record<string, any>} t */
	const booking = (t) => ({
		id: t.id,
		accountId: t.accountId,
		source: 'nyx',
		bookedOn: '2026-09-05',
		currency: 'EUR',
		movement: 'transfer',
		asset: 'NYM',
		decimals: 6,
		purpose: 'Gesendet · Tx …',
		...t
	});
	const accounts = [
		{
			id: 'acc-a',
			source: 'nyx',
			name: `Wallet NYM ···${A.slice(-6)}`,
			walletAddress: A,
			asset: 'NYM'
		},
		{
			id: 'acc-b',
			source: 'nyx',
			name: `Wallet NYM ···${B.slice(-6)}`,
			walletAddress: B,
			asset: 'NYM'
		},
		{ id: 'acc-k', source: 'kraken', name: 'Kraken NYM', asset: 'NYM' }
	];
	const out = booking({
		id: 't-out',
		accountId: 'acc-a',
		amountCents: -500,
		quantity: '-100000000',
		counterparty: B,
		counterpartyAddress: B,
		txRef: hash
	});
	const into = booking({
		id: 't-in',
		accountId: 'acc-b',
		amountCents: 500,
		quantity: '100000000',
		counterparty: A,
		counterpartyAddress: A,
		txRef: hash
	});

	/** @param {Record<string, any>[]} transactions @param {Record<string, any>[]} [accs] */
	const context = (transactions, accs = accounts) =>
		buildMatchingContext({ accounts: accs, transactions, settings: null });

	it('between two own wallets: both legs, by the shared hash', async () => {
		const ctx = await context([out, into]);
		expect(classifyTransaction(out, ctx)).toMatchObject({
			kind: 'own-transfer',
			account: '1360',
			via: 'reference',
			counterBookingId: 't-in'
		});
		expect(classifyTransaction(into, ctx)).toMatchObject({
			via: 'reference',
			counterBookingId: 't-out'
		});
	});

	it('to an own wallet whose side is not synced yet: by the address', async () => {
		const ctx = await context([out]);
		const c = classifyTransaction(out, ctx);
		expect(c).toMatchObject({
			kind: 'own-transfer',
			via: 'own-address',
			address: B,
			counterAccountId: 'acc-b'
		});
		expect(classificationLine(c, { accounts })).toBe(
			`Eigene Übertragung: Die Gegenadresse ${B.slice(0, 8)}…${B.slice(-6)} ist deine Wallet Wallet NYM ···${B.slice(-6)}. Kein Beleg nötig (Konto 1360).`
		);
	});

	it('to a foreign address, or to an exchange: a receipt is needed (the exchange pairs by hash later)', async () => {
		const foreign = booking({
			id: 't-f',
			accountId: 'acc-a',
			amountCents: -500,
			quantity: '-100000000',
			counterpartyAddress: NYX.exchange,
			txRef: fakeHash('x')
		});
		// A Kraken withdrawal of the same quantity on the same day is not paired here.
		const kraken = {
			id: 'k1',
			accountId: 'acc-k',
			source: 'kraken',
			bookedOn: '2026-09-05',
			amountCents: 510,
			currency: 'EUR',
			movement: 'transfer',
			asset: 'NYM',
			quantity: '10000000000',
			txRef: 'R-WD'
		};
		const ctx = await context([foreign, kraken]);
		expect(classifyTransaction(foreign, ctx)).toBe(null);
		// Another chain's address that looks like ours does not count: only our own list.
		const ctxOther = await context([out], [accounts[0]]);
		expect(classifyTransaction(out, ctxOther)).toBe(null);
	});

	it('a Kraken withdrawal naming the hash pairs with the wallet that received it (#56)', async () => {
		const received = booking({
			id: 't-rx',
			accountId: 'acc-a',
			amountCents: 510,
			quantity: '100000000',
			counterpartyAddress: NYX.exchange,
			txRef: hash
		});
		const withdrawal = {
			id: 'k-wd',
			accountId: 'acc-k',
			source: 'kraken',
			bookedOn: '2026-09-04',
			amountCents: -495,
			currency: 'EUR',
			movement: 'transfer',
			asset: 'NYM',
			quantity: '-1000000000000',
			txRef: 'R-WD',
			chainTxRef: hash.toLowerCase()
		};
		const ctx = await context([received, withdrawal]);
		expect(classifyTransaction(received, ctx)).toMatchObject({
			via: 'reference',
			counterBookingId: 'k-wd'
		});
		expect(classifyTransaction(withdrawal, ctx)).toMatchObject({
			via: 'reference',
			counterBookingId: 't-rx'
		});
	});

	it('a Filecoin withdrawal pairs with the Kraken deposit of the same message CID', async () => {
		const cid = `bafy2bzace${'c'.repeat(52)}`;
		const sent = booking({
			id: 'f-out',
			accountId: 'acc-fil',
			source: 'filecoin',
			asset: 'FIL',
			decimals: 18,
			amountCents: -2352,
			quantity: '-20000000000000000000',
			counterpartyAddress: 'f1' + 'k'.repeat(39),
			txRef: cid
		});
		const deposit = {
			id: 'k-dep',
			accountId: 'acc-k',
			source: 'kraken',
			bookedOn: '2026-09-05',
			amountCents: 2352,
			currency: 'EUR',
			movement: 'transfer',
			asset: 'FIL',
			quantity: '20000000000',
			txRef: 'R-DEP',
			chainTxRef: cid,
			chainMethod: 'Filecoin'
		};
		const fil = [
			...accounts,
			{
				id: 'acc-fil',
				source: 'filecoin',
				name: 'Wallet FIL ···wallet',
				walletAddress: 'f1' + 'w'.repeat(39),
				asset: 'FIL'
			}
		];
		const ctx = await context([sent, deposit], fil);
		expect(classifyTransaction(sent, ctx)).toMatchObject({
			kind: 'own-transfer',
			via: 'reference',
			counterBookingId: 'k-dep'
		});
		expect(classifyTransaction(deposit, ctx)).toMatchObject({
			via: 'reference',
			counterBookingId: 'f-out'
		});
	});

	it('an address that is ours on one EVM chain is not ours on another', async () => {
		const addr = '0x' + 'ab'.repeat(20);
		const evmAccounts = [
			{
				id: 'acc-base',
				source: 'base',
				name: 'Wallet USDC (Base)',
				walletAddress: addr,
				asset: 'USDC'
			},
			{
				id: 'acc-eth',
				source: 'ethereum',
				name: 'Wallet USDC (Ethereum)',
				walletAddress: '0x' + 'cd'.repeat(20),
				asset: 'USDC'
			}
		];
		const onEthereum = {
			id: 'e1',
			accountId: 'acc-eth',
			source: 'ethereum',
			bookedOn: '2026-09-05',
			currency: 'EUR',
			movement: 'transfer',
			asset: 'USDC',
			amountCents: -900,
			counterpartyAddress: addr.toUpperCase().replace('0X', '0x'),
			txRef: fakeHash('evm send', true)
		};
		const ctx = await context([onEthereum], evmAccounts);
		expect(classifyTransaction(onEthereum, ctx)).toBe(null);
		const onBase = { ...onEthereum, id: 'b1', source: 'base', accountId: 'acc-other' };
		expect(classifyTransaction(onBase, ctx)).toMatchObject({
			via: 'own-address',
			counterAccountId: 'acc-base'
		});
	});

	it('to an own wallet: the counter account is the one of the same asset', async () => {
		const addr = '0x' + 'ef'.repeat(20);
		const evmAccounts = [
			{
				id: 'acc-own-eth',
				source: 'ethereum',
				name: 'Wallet ETH',
				walletAddress: addr,
				asset: 'ETH'
			},
			{
				id: 'acc-own-usdc',
				source: 'ethereum',
				name: 'Wallet USDC',
				walletAddress: addr,
				asset: 'USDC'
			},
			{
				id: 'acc-mine',
				source: 'ethereum',
				name: 'Wallet USDC (other)',
				walletAddress: '0x' + '12'.repeat(20),
				asset: 'USDC'
			}
		];
		const send = {
			id: 'u1',
			accountId: 'acc-mine',
			source: 'ethereum',
			bookedOn: '2026-09-05',
			currency: 'EUR',
			movement: 'transfer',
			asset: 'USDC',
			amountCents: -900,
			counterpartyAddress: addr,
			txRef: fakeHash('usdc to own', true)
		};
		const ctx = await context([send], evmAccounts);
		expect(classifyTransaction(send, ctx)).toMatchObject({
			via: 'own-address',
			counterAccountId: 'acc-own-usdc'
		});
		// An asset the other wallet has no account of yet: its first account.
		const dai = { ...send, id: 'd1', asset: 'DAI' };
		expect(classifyTransaction(dai, ctx)).toMatchObject({ counterAccountId: 'acc-own-eth' });
	});

	it('network fees, staking rewards and delegations', async () => {
		const ctx = await context([]);
		const fee = booking({ id: 'f', accountId: 'acc-a', movement: 'fee', amountCents: -1 });
		expect(classifyTransaction(fee, ctx)).toEqual({ kind: 'bank-fee', via: 'network-fee' });
		expect(classificationLine({ kind: 'bank-fee', via: 'network-fee' })).toContain(
			'Block-Explorer'
		);
		expect(
			classifyTransaction(
				booking({ id: 'r', accountId: 'acc-a', movement: 'reward', amountCents: 5 }),
				ctx
			)
		).toEqual({ kind: 'crypto-reward' });
		const stake = classifyTransaction(
			booking({ id: 's', accountId: 'acc-a', movement: 'stake', amountCents: -500 }),
			ctx
		);
		// Not on 1360: the tokens come back without a transaction, a transit account never balances.
		expect(stake).toEqual({ kind: 'crypto-stake' });
		expect(classificationLine(stake)).toContain('Nicht auf 1360');
		// A Kraken fee stays an exchange fee.
		expect(classifyTransaction({ ...fee, source: 'kraken' }, ctx)).toEqual({
			kind: 'bank-fee',
			via: 'exchange-fee'
		});
	});
});

describe('exchange withdrawals asked for by hash (#303)', () => {
	const H = (/** @type {string} */ c) => c.repeat(64);
	const kraken = (/** @type {Record<string, any>} */ t) => ({
		source: 'kraken',
		asset: 'AKT',
		amountCents: -5000,
		movement: 'transfer',
		...t
	});
	it('Kraken withdrawals of the chain’s native asset that no wallet booking has yet', () => {
		const akash = WALLET_CHAINS.akash;
		const hashes = exchangeWithdrawalHashes(
			[
				kraken({ id: 'k1', chainTxRef: H('a') }),
				kraken({ id: 'k2', chainTxRef: H('B') }),
				// booked already on an Akash wallet
				{ id: 'w', source: 'akash', txRef: H('B') },
				// a deposit, another asset, no hash, deleted, not a Cosmos hash
				kraken({ id: 'k3', chainTxRef: H('c'), amountCents: 5000 }),
				kraken({ id: 'k4', chainTxRef: H('d'), asset: 'NYM' }),
				kraken({ id: 'k5' }),
				kraken({ id: 'k6', chainTxRef: H('e'), deleted: true }),
				kraken({ id: 'k7', chainTxRef: `bafy2bzace${'f'.repeat(52)}` }),
				kraken({ id: 'k8', chainTxRef: H('a') })
			],
			akash
		);
		expect(hashes).toEqual([H('A')]);
	});
});

describe('changing the source of an EVM wallet books nothing twice', () => {
	const hash = `0x${'ab'.repeat(32)}`;
	/** @param {string} sourceId @param {string} quantity @param {string} [counterpartyAddress] */
	const incoming = (sourceId, quantity, counterpartyAddress = EVM.contract) =>
		/** @type {any} */ ({
			sourceId,
			txRef: hash,
			counterpartyAddress,
			crypto: { asset: 'ETH', quantity, decimals: 18 }
		});

	it('an internal transfer takes the id it was booked under, each stored one once', () => {
		const stored = [
			{
				sourceId: `${hash}:internal:1`,
				txRef: hash,
				quantity: '5',
				counterpartyAddress: EVM.contract
			},
			{
				sourceId: `${hash}:internal:4`,
				txRef: hash,
				quantity: '5',
				counterpartyAddress: EVM.contract
			},
			{ sourceId: `${hash}:value`, txRef: hash, quantity: '5', counterpartyAddress: EVM.contract }
		];
		const out = reconcileSourceIds(stored, [
			incoming(`${hash}:internal:trace:3_0`, '5'),
			incoming(`${hash}:internal:trace:0_3_0`, '5'),
			incoming(`${hash}:internal:trace:2`, '5')
		]);
		expect(out.map((t) => t.sourceId)).toEqual([
			`${hash}:internal:1`,
			`${hash}:internal:4`,
			// A third one is new: nothing stored is left for it (the value is another kind).
			`${hash}:internal:trace:2`
		]);
	});

	it('pairs nothing that differs in quantity, other address or kind, nor an id the incoming list names', () => {
		const stored = [
			{
				sourceId: `${hash}:internal:1`,
				txRef: hash,
				quantity: '5',
				counterpartyAddress: EVM.contract
			},
			{
				sourceId: `${hash}:internal:2`,
				txRef: hash,
				quantity: '7',
				counterpartyAddress: EVM.friend
			}
		];
		const out = reconcileSourceIds(stored, [
			incoming(`${hash}:internal:trace:0`, '6'),
			incoming(`${hash}:internal:trace:1`, '7'),
			incoming(`${hash}:log:3`, '5'),
			incoming(`${hash}:internal:1`, '5')
		]);
		expect(out.map((t) => t.sourceId)).toEqual([
			`${hash}:internal:trace:0`,
			`${hash}:internal:trace:1`,
			`${hash}:log:3`,
			`${hash}:internal:1`
		]);
	});

	it('an Akash movement read by the node and later by the indexer keeps its id (issue #105)', () => {
		const h = 'AB'.repeat(32);
		const cosmos = (
			/** @type {string} */ sourceId,
			/** @type {string} */ quantity,
			other = 'akash1escrow'
		) =>
			/** @type {any} */ ({
				sourceId,
				txRef: h,
				counterpartyAddress: other,
				crypto: { asset: 'AKT', quantity, decimals: 6 }
			});
		const stored = [
			{
				sourceId: `${h}:m0:e7.0:AKT`,
				txRef: h,
				quantity: '-2',
				counterpartyAddress: 'akash1escrow'
			},
			{ sourceId: `${h}:m1:e9.0:AKT`, txRef: h, quantity: '0.5', counterpartyAddress: 'akash1pool' }
		];
		const out = reconcileSourceIds(stored, [
			// the indexer names the other side differently: the kind and quantity decide
			cosmos(`${h}:c0.0:AKT`, '-2', 'osmo1receiver'),
			// a quantity nothing stored has: new
			cosmos(`${h}:c1.0:AKT`, '-3')
		]);
		expect(out.map((t) => t.sourceId)).toEqual([`${h}:m0:e7.0:AKT`, `${h}:c1.0:AKT`]);
	});

	/** @type {Awaited<ReturnType<typeof startFakeAlchemy>>} */ let alchemy;
	/** @type {Awaited<ReturnType<typeof startFakeBlockscout>>} */ let scout;
	beforeAll(async () => {
		const txs = evmChain();
		alchemy = await startFakeAlchemy({ txs });
		scout = await startFakeBlockscout({ history: blockscoutView(txs) });
	});
	afterAll(async () => {
		await alchemy?.close();
		await scout?.close();
	});

	for (const order of [
		['blockscout', 'alchemy'],
		['alchemy', 'blockscout']
	]) {
		it(`${order[0]} first, then ${order[1]}: the second sync adds nothing`, async () => {
			const s = store();
			const wallet = await addWallet(s.settings, { chain: 'ethereum', address: EVM.wallet });
			const via = (/** @type {string} */ source) =>
				source === 'alchemy'
					? clientFor({ ethereum: {} }, { alchemyBaseUrl: alchemy.baseUrl }).client
					: clientFor({ ethereum: scout.endpoints }).client;
			const first = await syncWallet({ client: via(order[0]), store: s, wallet });
			expect(first.source).toBe(order[0]);
			expect(first.totals.new).toBeGreaterThan(10);
			const second = await syncWallet({ client: via(order[1]), store: s, wallet });
			expect(second.source).toBe(order[1]);
			// Blockscout does not know who sent a transaction that moved a token out
			// (a spender's transferFrom); Alchemy does, and adds it once (#162).
			// The other way round, what is known stays.
			const enriched = order[0] === 'blockscout' ? 1 : 0;
			expect(second.totals).toEqual({
				new: 0,
				updated: enriched,
				skipped: first.totals.new - enriched
			});
			const ids = (await s.transactions.list()).map((t) => t.sourceId);
			expect(new Set(ids).size).toBe(ids.length);
		});
	}
});
