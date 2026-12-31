// Several Bitcoin wallets, each with its own account key kept in the books
// (#1203): what is refused, what a sync sends, what a removal deletes, an
// older bridge, and transfers between two of them and to an exchange. The
// bridge's own wallet service runs against an Esplora in memory; the keys are
// the published test vectors' ("abandon … about"), everything else is made up.
import { describe, expect, it } from 'vitest';

import { createWalletService, deriveAddress, parseExtendedKey } from '@le-space/chains';
import { GAP_LIMIT, MAX_LOOK_AHEAD } from '@le-space/chains/bitcoin';
import { btcTx, fakeBitcoinAddress, fakeEsplora } from '@le-space/chains/testing/bitcoin';
import { memoryCollection } from '../bank/test-support.js';
import { buildMatchingContext } from '../matching/context.js';
import { classifyTransaction } from '../matching/classify.js';
import { getSetting } from '../store/settings.js';
import { BITCOIN_KEYS, LOOK_AHEAD, lookAheadOf } from './bitcoin-keys.js';
import { addWallet, loadWallets, removeWallet, setLookAhead, syncWallet } from './wallet-sync.js';

const ZPUB =
	'zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs';
const YPUB =
	'ypub6Ww3ibxVfGzLrAH1PNcjyAWenMTbbAosGNB6VvmSEgytSER9azLDWCxoJwW7Ke7icmizBMXrzBx9979FfaHxHcrArf3zbeJJJUZPf663zsP';
const XPUB =
	'xpub6BosfCnifzxcFwrSzQiqu2DBVTshkCXacvNsWGYJVVhhawA7d4R5WSWGFNbi8Aw6ZRc1brxMyWMzG3DSSSSoekkudhUd9yLb6qx39T9nMdj';
const Z = 'btc-e06675e6';
const Y = 'btc-e1fd37d2';
const X = 'btc-af4e1205';
const at = (
	/** @type {string} */ key,
	/** @type {any} */ type,
	/** @type {number} */ i,
	chain = 0
) => {
	const k = parseExtendedKey(key, type);
	return deriveAddress(k.account, k.type, /** @type {0 | 1} */ (chain), i);
};

const customer = fakeBitcoinAddress('a customer');
const exchange = fakeBitcoinAddress('an exchange deposit');
const TXS = [
	btcTx('customer pays', 300, [[customer, 2_100_000]], [[at(ZPUB, undefined, 0), 2_000_000]]),
	// From the first own wallet to the second, change back.
	btcTx(
		'between own wallets',
		400,
		[[at(ZPUB, undefined, 0), 2_000_000]],
		[
			[at(XPUB, 'p2pkh', 0), 500_000],
			[at(ZPUB, undefined, 0, 1), 1_490_000]
		]
	),
	// From the second to the exchange.
	btcTx(
		'to the exchange',
		500,
		[[at(XPUB, 'p2pkh', 0), 500_000]],
		[
			[exchange, 300_000],
			[at(XPUB, 'p2pkh', 0, 1), 195_000]
		]
	)
];

function store() {
	return {
		accounts: memoryCollection('accounts').collection,
		transactions: memoryCollection('transactions').collection,
		settings: memoryCollection('settings').collection,
		events: memoryCollection('events').collection
	};
}

/**
 * The bridge: its wallet service with a keychain holding `inKeychain`.
 *
 * @param {{ inKeychain?: string | null, before1203?: boolean }} [o] `before1203`: a bridge that
 *   does not know the parameter – it reads with its keychain's key and does not say so
 */
function bridge({ inKeychain = null, before1203 = false } = {}) {
	const esplora = fakeEsplora({ txs: TXS });
	const service = createWalletService({
		fetch: esplora.fetch,
		bitcoinPauseMs: 0,
		sleep: async () => {},
		getZpub: async () => inKeychain
	});
	/** @type {any[]} */ const sent = [];
	const client = /** @type {any} */ ({
		walletHistory: async (/** @type {string} */ chain, /** @type {any} */ body) => {
			sent.push(structuredClone(body));
			const { accountKey, ...known } = body;
			const { keyFrom, ...answer } = /** @type {any} */ (
				await service.sync({
					chain,
					...known,
					endpoints: { api: esplora.url },
					...(accountKey && !before1203 ? { accountKey } : {})
				})
			);
			return before1203 ? answer : { ...answer, keyFrom };
		},
		rate: async (/** @type {string} */ asset, /** @type {string} */ date) => ({
			asset,
			date,
			currency: 'EUR',
			rate: '50000',
			usdRate: null,
			source: 'coingecko',
			at: `${date}T00:00:00Z`
		})
	});
	return { client, sent, esplora };
}

/** @param {ReturnType<typeof store>} s */
const both = async (s) => [
	await addWallet(s.settings, { chain: 'bitcoin', accountKey: { key: ZPUB }, name: 'Kasse' }),
	await addWallet(s.settings, {
		chain: 'bitcoin',
		accountKey: { key: XPUB, type: 'p2pkh', lookAhead: '40' },
		name: 'Shop'
	})
];

describe('an account key typed in the app', () => {
	it('knows the same look-ahead as the reader', () => {
		expect(LOOK_AHEAD).toEqual({ usual: GAP_LIMIT, most: MAX_LOOK_AHEAD });
	});

	it('is kept apart from the wallet list, one per wallet', async () => {
		const s = store();
		await both(s);
		const wallets = await loadWallets(s.settings);
		expect(wallets.map((w) => [w.address, w.keyIn])).toEqual([
			[Z, 'books'],
			[X, 'books']
		]);
		expect(JSON.stringify(wallets)).not.toMatch(/[xyz]pub/);
		expect(await getSetting(s.settings, BITCOIN_KEYS)).toEqual({
			[Z]: { key: ZPUB, type: 'p2wpkh' },
			[X]: { key: XPUB, type: 'p2pkh', lookAhead: 40 }
		});
	});

	it('refuses a seed phrase, a private key and a mistyped one, and keeps nothing of them', async () => {
		const s = store();
		const cases = /** @type {[any, string][]} */ ([
			[{ key: 'abandon '.repeat(11) + 'about' }, 'WALLET_KEY_SEED'],
			[{ key: 'zprv' + ZPUB.slice(4) }, 'WALLET_KEY_PRIVATE'],
			[{ key: 'xprv' + XPUB.slice(4), type: 'p2pkh' }, 'WALLET_KEY_PRIVATE'],
			[{ key: `${ZPUB.slice(0, -1)}t` }, 'WALLET_KEY_CHECKSUM'],
			[{ key: 'btc-0a1b2c3d' }, 'WALLET_KEY_FORMAT'],
			[{ key: XPUB }, 'WALLET_KEY_TYPE'],
			[{ key: ZPUB, lookAhead: '19' }, 'WALLET_KEY_LOOK_AHEAD'],
			[{ key: ZPUB, lookAhead: '20.5' }, 'WALLET_KEY_LOOK_AHEAD']
		]);
		for (const [accountKey, code] of cases) {
			const error = await addWallet(s.settings, { chain: 'bitcoin', accountKey }).catch((e) => e);
			expect(error.code).toBe(code);
			expect(error.message).not.toMatch(/abandon|prv[A-Za-z0-9]{5}|pub6/);
		}
		expect(await s.settings.list({ includeDeleted: true })).toEqual([]);
	});

	it('refuses the same key twice, also written with another prefix', async () => {
		const s = store();
		await both(s);
		await expect(
			addWallet(s.settings, { chain: 'bitcoin', accountKey: { key: ZPUB } })
		).rejects.toThrow(/gehört zur Wallet Kasse/);
		// The bridge offers the same account written as an xpub.
		await expect(
			addWallet(s.settings, { chain: 'bitcoin', address: 'btc-6b3ac4bc' })
		).rejects.toMatchObject({ code: 'WALLET_KEY_KNOWN' });
		expect(await loadWallets(s.settings)).toHaveLength(2);
	});

	it('says how to move a wallet of the bridge’s keychain into the books', async () => {
		const s = store();
		await addWallet(s.settings, { chain: 'bitcoin', address: Y });
		await expect(
			addWallet(s.settings, { chain: 'bitcoin', accountKey: { key: YPUB } })
		).rejects.toThrow(/Schlüsselbund der Bridge/);
		expect(await getSetting(s.settings, BITCOIN_KEYS)).toBeNull();
	});

	it('goes when its wallet is removed; the other wallet’s stays', async () => {
		const s = store();
		const [first] = await both(s);
		await removeWallet(s.settings, first.id);
		expect(Object.keys(await getSetting(s.settings, BITCOIN_KEYS))).toEqual([X]);
		// And it can be added again.
		await addWallet(s.settings, { chain: 'bitcoin', accountKey: { key: ZPUB } });
		expect(await loadWallets(s.settings)).toHaveLength(2);
	});

	it('takes another look-ahead later', async () => {
		const s = store();
		const [first] = await both(s);
		await setLookAhead(s.settings, first, '100');
		expect(await lookAheadOf(s.settings, Z)).toBe(100);
		expect(await lookAheadOf(s.settings, X)).toBe(40);
		await setLookAhead(s.settings, first, '');
		expect((await getSetting(s.settings, BITCOIN_KEYS))[Z]).toEqual({ key: ZPUB, type: 'p2wpkh' });
		await expect(setLookAhead(s.settings, first, '500')).rejects.toMatchObject({
			code: 'WALLET_KEY_LOOK_AHEAD'
		});
	});
});

describe('a sync', () => {
	it('sends the key of that wallet only; a wallet of the keychain sends none', async () => {
		const s = store();
		const [first, second] = await both(s);
		const old = await addWallet(s.settings, { chain: 'bitcoin', address: Y });
		const { client, sent, esplora } = bridge({ inKeychain: YPUB });
		for (const wallet of [first, second, old]) await syncWallet({ client, store: s, wallet });
		expect(sent.map((b) => [b.address, b.accountKey?.key])).toEqual([
			[Z, ZPUB],
			[X, XPUB],
			[Y, undefined]
		]);
		expect(sent[2]).not.toHaveProperty('accountKey');
		expect(esplora.calls.join()).not.toMatch(/[xyz]pub/);
		const books = JSON.stringify([
			await s.accounts.list(),
			await s.transactions.list(),
			await s.events.list()
		]);
		expect(books).not.toMatch(/[xyz]pub6/);
	});

	it('with an older bridge books nothing and asks to update it, whatever its keychain holds', async () => {
		for (const inKeychain of [null, YPUB, ZPUB]) {
			const s = store();
			const [first] = await both(s);
			const { client } = bridge({ inKeychain, before1203: true });
			await expect(syncWallet({ client, store: s, wallet: first })).rejects.toMatchObject({
				code: 'WALLET_BRIDGE_OUTDATED',
				message: expect.stringContaining('Aktualisiere')
			});
			expect(await s.transactions.list()).toEqual([]);
		}
	});

	it('without its key in the books does not fall back to the keychain’s', async () => {
		const s = store();
		const [first] = await both(s);
		await s.settings.put({
			.../** @type {any} */ (await s.settings.list()).find(
				(/** @type {any} */ r) => r.key === BITCOIN_KEYS
			),
			value: null
		});
		const { client, sent } = bridge({ inKeychain: ZPUB });
		await expect(syncWallet({ client, store: s, wallet: first })).rejects.toMatchObject({
			code: 'WALLET_KEY_MISSING'
		});
		expect(sent).toEqual([]);
	});
});

describe('transfers of one’s own', () => {
	const FEE = { between: -500, exchange: -250 }; // 10,000 and 5,000 sats at 50,000 €
	/** Both wallets synced, and the exchange's deposit of the second one's payment. */
	async function books() {
		const s = store();
		const { client } = bridge();
		for (const wallet of await both(s)) await syncWallet({ client, store: s, wallet });
		// Again: nothing is booked twice.
		for (const wallet of await loadWallets(s.settings))
			await syncWallet({ client, store: s, wallet });
		const kraken = await s.accounts.put({ source: 'kraken', name: 'Kraken BTC', asset: 'BTC' });
		const deposit = await s.transactions.put({
			accountId: kraken.id,
			source: 'kraken',
			bookedOn: new Date(Number(TXS[2].status.block_time) * 1000).toISOString().slice(0, 10),
			amountCents: 15_000,
			currency: 'EUR',
			movement: 'transfer',
			asset: 'BTC',
			decimals: 8,
			quantity: '300000',
			txRef: 'R-DEP',
			chainTxRef: TXS[2].txid,
			chainMethod: 'Bitcoin'
		});
		const transactions = /** @type {any[]} */ (await s.transactions.list());
		const ctx = await buildMatchingContext({
			accounts: await s.accounts.list(),
			transactions,
			settings: null
		});
		const of = (/** @type {number} */ i) => transactions.filter((t) => t.txRef === TXS[i].txid);
		return { transactions, ctx, deposit, of };
	}

	it('between two Bitcoin wallets: both legs pair by the transaction, one fee', async () => {
		const { ctx, of } = await books();
		const legs = of(1);
		expect(legs).toHaveLength(3);
		const [fee, ...otherFees] = legs.filter((t) => t.movement === 'fee');
		expect(otherFees).toEqual([]);
		expect(fee.amountCents).toBe(FEE.between);
		const out = legs.find((t) => t.movement !== 'fee' && t.amountCents < 0);
		const into = legs.find((t) => t.amountCents > 0);
		expect([out.quantity, into.quantity]).toEqual(['-500000', '500000']);
		expect(fee.accountId).toBe(out.accountId);
		expect(into.accountId).not.toBe(out.accountId);
		expect(classifyTransaction(out, ctx)).toMatchObject({
			kind: 'own-transfer',
			via: 'reference',
			counterBookingId: into.id
		});
		expect(classifyTransaction(into, ctx)).toMatchObject({
			kind: 'own-transfer',
			via: 'reference',
			counterBookingId: out.id
		});
		expect(classifyTransaction(fee, ctx)?.kind).not.toBe('own-transfer');
	});

	it('from a Bitcoin wallet to the exchange: pairs with its deposit, one fee', async () => {
		const { ctx, of, deposit } = await books();
		const legs = of(2);
		expect(legs).toHaveLength(2);
		const fees = legs.filter((t) => t.movement === 'fee');
		expect(fees.map((t) => t.amountCents)).toEqual([FEE.exchange]);
		const out = legs.find((t) => t.movement !== 'fee');
		expect(classifyTransaction(out, ctx)).toMatchObject({
			kind: 'own-transfer',
			via: 'reference',
			counterBookingId: deposit.id
		});
		expect(classifyTransaction(/** @type {any} */ (deposit), ctx)).toMatchObject({
			kind: 'own-transfer',
			via: 'reference',
			counterBookingId: out.id
		});
	});
});
