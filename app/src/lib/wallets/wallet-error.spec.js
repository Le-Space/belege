// A wallet that could not be read says why in words a person can act on,
// and a read that brought nothing is no success when the wallet has
// bookings. Every host, address and answer is made up.
import { describe, expect, it } from 'vitest';

import { NYX, startFakeCosmos } from '@belege/bridge/testing/chains';
import { BridgeError } from '../bridge/client.js';
import { memoryCollection } from '../bank/test-support.js';
import { t } from '#lib/i18n/index.js';
import { addWallet, syncWallet } from './wallet-sync.js';
import { NothingReadError, walletErrorText } from './wallet-error.js';

/** A BridgeError as the bridge client builds it from the bridge's answer. */
function bridgeError(
	/** @type {string} */ message,
	/** @type {string} */ code,
	/** @type {{ bodyKind?: string, httpStatus?: number }} */ extra = {}
) {
	const e = new BridgeError(message, 502, code);
	if (extra.bodyKind) e.bodyKind = extra.bodyKind;
	if (extra.httpStatus) e.httpStatus = extra.httpStatus;
	return e;
}

describe('the words for a wallet that could not be read', () => {
	it('an HTML page or an empty body with 200: what came, from which host, never the body', () => {
		const html = walletErrorText(
			bridgeError(
				'rpc.example.com answered 200 with an HTML page instead of JSON',
				'WALLET_NOT_JSON',
				{
					bodyKind: 'html',
					httpStatus: 200
				}
			)
		);
		expect(html).toBe(
			t('integrationen.wallets.errors.notJsonHtml', { host: 'rpc.example.com', status: 200 })
		);
		expect(html).not.toContain('<');
		const empty = walletErrorText(
			bridgeError('rpc.example.com answered 200 with an empty body', 'WALLET_NOT_JSON', {
				bodyKind: 'empty',
				httpStatus: 200
			})
		);
		expect(empty).toBe(
			t('integrationen.wallets.errors.notJsonEmpty', { host: 'rpc.example.com', status: 200 })
		);
	});

	it('Alchemy’s month used up, its key refused, a throttle: each its own advice', () => {
		const words = (/** @type {string} */ code) =>
			walletErrorText(bridgeError('Alchemy: something', code));
		expect(words('WALLET_ALCHEMY_QUOTA')).toBe(t('integrationen.wallets.errors.alchemyQuota'));
		expect(words('WALLET_ALCHEMY_AUTH')).toBe(t('integrationen.wallets.errors.alchemyAuth'));
		expect(words('WALLET_ALCHEMY_RATE_LIMIT')).toBe(
			t('integrationen.wallets.errors.rateLimit', { host: 'Alchemy' })
		);
		expect(
			walletErrorText(
				bridgeError('api.example.com limits requests (HTTP 429)', 'WALLET_RATE_LIMIT')
			)
		).toBe(t('integrationen.wallets.errors.rateLimit', { host: 'api.example.com' }));
		expect(
			walletErrorText(bridgeError('eth-mainnet.example.com answered more', 'WALLET_TOO_LARGE'))
		).toBe(t('integrationen.wallets.errors.tooLarge', { host: 'eth-mainnet.example.com' }));
	});

	it('a JSON-RPC error without words of its own keeps the bridge’s message', () => {
		expect(
			walletErrorText(
				bridgeError('Alchemy refused eth_call (-32602: invalid params)', 'WALLET_ALCHEMY')
			)
		).toBe('Alchemy refused eth_call (-32602: invalid params)');
		expect(walletErrorText(new Error('plain'))).toBe('plain');
	});

	it('every key is in both catalogues', async () => {
		const de = (await import('#lib/i18n/de.js')).default;
		const en = (await import('#lib/i18n/en.js')).default;
		const keys = (/** @type {any} */ c) => Object.keys(c.integrationen.wallets.errors).sort();
		expect(keys(de)).toEqual(keys(en));
	});
});

describe('a read that brought nothing', () => {
	function store() {
		return {
			accounts: memoryCollection('accounts').collection,
			transactions: memoryCollection('transactions').collection,
			settings: memoryCollection('settings').collection,
			events: memoryCollection('events').collection
		};
	}
	const rate = async (/** @type {string} */ asset, /** @type {string} */ date) => ({
		asset,
		date,
		currency: 'EUR',
		rate: '0.05',
		usdRate: null,
		source: 'coingecko',
		at: `${date}T00:00:00Z`
	});

	it('is an error, not "Neu: 0", once the wallet has bookings; nothing changes', async () => {
		const node = await startFakeCosmos();
		try {
			const { createWalletService } = await import('@le-space/chains');
			const service = createWalletService({ allowLoopback: true, sleep: async () => {} });
			const s = store();
			const wallet = await addWallet(s.settings, { chain: 'nyx', address: NYX.wallet });
			const real = /** @type {any} */ ({
				walletHistory: (/** @type {string} */ chain, /** @type {any} */ body) =>
					service.sync({ chain, address: body.address, endpoints: node.endpoints }),
				rate
			});
			const first = await syncWallet({ client: real, store: s, wallet });
			expect(first.totals.new).toBeGreaterThan(0);
			const before = (await s.transactions.list()).length;

			const nothing = /** @type {any} */ ({
				walletHistory: async () => ({ entries: [], balances: [] }),
				rate
			});
			const error = await syncWallet({ client: nothing, store: s, wallet }).catch((e) => e);
			expect(error).toBeInstanceOf(NothingReadError);
			expect(error.count).toBe(before);
			expect(walletErrorText(error)).toBe(
				t('integrationen.wallets.errors.nothingRead', { count: before })
			);
			expect((await s.transactions.list()).length).toBe(before);

			// A pruned node's part of the history may be empty for a quiet wallet.
			const pruned = /** @type {any} */ ({
				walletHistory: async () => ({
					entries: [],
					balances: [],
					history: { earliestHeight: 100, earliestTime: null, pruned: true }
				}),
				rate
			});
			await expect(syncWallet({ client: pruned, store: s, wallet })).resolves.toBeTruthy();
		} finally {
			await node.close();
		}
	});

	it('a new wallet without any movement is read as empty, as before', async () => {
		const s = store();
		const wallet = await addWallet(s.settings, { chain: 'nyx', address: NYX.wallet });
		const r = await syncWallet({
			client: /** @type {any} */ ({
				walletHistory: async () => ({ entries: [], balances: [] }),
				rate
			}),
			store: s,
			wallet
		});
		expect(r.totals).toEqual({ new: 0, updated: 0, skipped: 0 });
	});
});
