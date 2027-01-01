// A swap from another chain into AKT whose arrival no listing names: the sync
// finds it, books it once, and the matching pairs both sides. Made-up
// addresses, hashes and amounts.
import { afterEach, describe, expect, it } from 'vitest';

import { createWalletService } from '@le-space/chains';
import {
	blockTime,
	consoleTx,
	fakeCosmosAddress,
	startFakeAkashConsole,
	startFakeCosmos
} from '@belege/bridge/testing/chains';
import { memoryCollection } from '../bank/test-support.js';
import { classifyTransaction } from '../matching/classify.js';
import { buildMatchingContext } from '../matching/context.js';
import { classificationLine } from '../matching/explain.js';
import { balanceGap } from './balance-check.js';
import { arrivalOutcomes, arrivalsNotFound, arrivalsToFind } from './cross-arrivals.js';
import { crossSwapOf } from './cross-swap.js';
import { bech, skipMemo } from './cross-swap.fixtures.js';
import { WALLET_CHAINS } from './chains.js';
import { addWallet, syncWallet, withoutRelayedTwice } from './wallet-sync.js';

const akt = fakeCosmosAddress('swap wallet', 'akash');
const relayer = fakeCosmosAddress('relayer', 'akash');
const SENT = 1500;

/** @param {string} seed @param {number} height @param {string} [amount] */
const relayed = (seed, height, amount = '15200000') =>
	consoleTx({
		seed,
		height,
		signers: [relayer],
		fee: 4000,
		messages: [
			{
				type: 'MsgRecvPacket',
				data: {
					packet: {
						sequence: '77',
						sourcePort: 'transfer',
						sourceChannel: 'channel-1',
						destinationChannel: 'channel-9',
						data: btoa(
							JSON.stringify({
								denom: 'transfer/channel-1/uakt',
								amount,
								sender: bech('osmo', 5),
								receiver: akt
							})
						)
					}
				}
			}
		]
	});

/** @type {(() => Promise<unknown>)[]} */ let closing = [];
afterEach(async () => {
	await Promise.all(closing.map((close) => close()));
	closing = [];
});

/** @param {ReturnType<typeof relayed>[]} txs @param {string} balance */
async function books(txs, balance) {
	const node = await startFakeCosmos({
		network: 'akashnet-2',
		earliestHeight: 2000,
		txs: [],
		balances: { [akt]: [{ denom: 'uakt', amount: balance }] }
	});
	const indexer = await startFakeAkashConsole({ txs, unlisted: txs.map((t) => t.hash) });
	closing.push(node.close, indexer.close);
	const store = {
		accounts: memoryCollection('accounts').collection,
		transactions: memoryCollection('transactions').collection,
		settings: memoryCollection('settings').collection,
		events: memoryCollection('events').collection
	};
	const nyx = await store.accounts.put({
		source: 'nyx',
		name: 'Wallet NYM',
		walletAddress: bech('n', 2),
		asset: 'NYM',
		decimals: 6
	});
	const send = await store.transactions.put({
		accountId: nyx.id,
		source: 'nyx',
		sourceId: 'send',
		bookedOn: blockTime(SENT).slice(0, 10),
		bookedAt: new Date(Date.parse(blockTime(SENT)) + 30_000).toISOString(),
		asset: 'NYM',
		quantity: '-200000000',
		decimals: 6,
		amountCents: -600,
		currency: 'EUR',
		movement: 'transfer',
		bookingType: 'IBC-Transfer',
		crossSwap: crossSwapOf(skipMemo({ receiver: akt }))
	});
	const service = createWalletService({ allowLoopback: true, sleep: async () => {} });
	/** @type {any[]} */ const asked = [];
	const client = /** @type {any} */ ({
		walletHistory: (/** @type {string} */ chain, /** @type {any} */ body) => {
			asked.push(body);
			return service.sync({
				...body,
				chain,
				endpoints: { ...node.endpoints, indexer: indexer.url }
			});
		},
		rate: async (/** @type {string} */ asset, /** @type {string} */ date) => ({
			asset,
			date,
			currency: 'EUR',
			rate: '0.4',
			usdRate: null,
			source: 'coingecko',
			at: `${date}T00:00:00Z`
		})
	});
	const wallet = await addWallet(store.settings, { chain: 'akash', address: akt });
	const sync = (o = {}) => syncWallet({ client, store, wallet, ...o });
	const view = async () => {
		const accounts = await store.accounts.list();
		const transactions = await store.transactions.list();
		const ctx = await buildMatchingContext({ accounts, transactions, settings: null });
		const account = /** @type {Record<string, any>} */ (accounts.find((a) => a.source === 'akash'));
		return {
			accounts,
			transactions,
			account,
			classify: (/** @type {any} */ t) => classifyTransaction(t, ctx)
		};
	};
	return { store, send, sync, view, asked, indexer, client, wallet };
}
const blocksRead = (/** @type {{ calls: string[] }} */ indexer) =>
	indexer.calls.filter((c) => c.startsWith('/v1/blocks/')).length;

describe('the arrival of a swap from another chain', () => {
	it('is found, booked once though relayed twice, paired, and the balance agrees', async () => {
		const first = relayed('first', SENT + 1);
		const b = await books([first, relayed('second', SENT + 1)], '15200000');
		const result = await b.sync();
		expect(result.totals.new).toBe(1);
		const { transactions, account, classify, accounts } = await b.view();
		const arrival = /** @type {any} */ (transactions.find((t) => t.source === 'akash'));
		expect(arrival).toMatchObject({
			txRef: first.hash,
			quantity: '15200000',
			ibcPacket: 'channel-9/77'
		});
		expect(classify(b.send)).toMatchObject({
			kind: 'crypto-swap',
			role: 'send',
			counterBookingId: arrival.id
		});
		expect(classify(arrival)).toMatchObject({ role: 'arrival', counterBookingId: b.send.id });
		expect(classificationLine(/** @type {any} */ (classify(b.send)), { accounts })).not.toContain(
			'nicht gebucht'
		);
		expect(balanceGap(account, transactions)?.gap).toBe(0n);
		// Only time and least amount leave the app.
		expect(b.asked[0].arrivals).toEqual([{ sentAt: b.send.bookedAt, minAmount: '15000000' }]);

		// Again: read by its hash, nothing searched, nothing written.
		const searched = blocksRead(b.indexer);
		const again = await b.sync();
		expect(again.totals).toEqual({ new: 0, updated: 0, skipped: 1 });
		expect(b.asked[1].arrivals).toBeUndefined();
		expect(b.asked[1].hashes).toEqual([first.hash]);
		expect(blocksRead(b.indexer)).toBe(searched);
		expect((await b.view()).transactions).toEqual(transactions);
	});

	it('not found: said so, and not searched again until the person asks', async () => {
		const b = await books([relayed('too little', SENT + 1, '14999999')], '15200000');
		await b.sync();
		const { classify, accounts, transactions, account } = await b.view();
		const c = /** @type {any} */ (classify(b.send));
		expect(c).toMatchObject({ kind: 'crypto-swap', candidates: 0 });
		expect(c.searchedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		const line = classificationLine(c, { accounts });
		expect(line).toContain('nicht gefunden');
		expect(line).not.toContain('Synchronisiere');
		const p = { transactions, chain: WALLET_CHAINS.akash, address: akt, account };
		expect(arrivalsNotFound(p)).toBe(1);
		// Linked by hand: nothing left to look for.
		expect(arrivalsNotFound({ ...p, linked: [`${b.send.id}|x`] })).toBe(0);

		await b.sync();
		expect(b.asked[1].arrivals).toBeUndefined();
		await b.sync({ searchAgain: true });
		expect(b.asked[2].arrivals).toHaveLength(1);
	});

	it('an older bridge that knows nothing of it: the sync works, and it is asked again', async () => {
		const b = await books([relayed('first', SENT + 1)], '15200000');
		const now = b.client.walletHistory;
		b.client.walletHistory = (/** @type {string} */ chain, /** @type {any} */ body) =>
			now(chain, { ...body, arrivals: undefined });
		await b.sync();
		const { classify, account } = await b.view();
		expect(account.arrivalSearches).toBeUndefined();
		expect(/** @type {any} */ (classify(b.send)).searchedOn).toBeUndefined();
		b.client.walletHistory = now;
		expect((await b.sync()).totals.new).toBe(1);
	});

	it('two swaps with one arrival booked: the other is still looked for', () => {
		const at = (/** @type {number} */ s) =>
			new Date(Date.parse('2026-05-02T10:00:00Z') + s * 1000).toISOString();
		const crossSwap = crossSwapOf(skipMemo({ receiver: akt }));
		const swaps = [0, 120].map((s, i) => ({ id: `s${i}`, bookedAt: at(s), crossSwap }));
		const into = { id: 'in', accountId: 'a', bookedAt: at(160), quantity: '15200000' };
		const p = { chain: WALLET_CHAINS.akash, address: akt, account: { id: 'a' } };
		const ids = (/** @type {any[]} */ transactions) =>
			arrivalsToFind({ ...p, transactions }).wanted.map((w) => w.id);
		expect(ids(swaps)).toEqual(['s0', 's1']);
		expect(ids([...swaps, into])).toEqual(['s0']);
		expect(ids([...swaps, into, { ...into, id: 'in2', bookedAt: at(40) }])).toEqual([]);
		// Another receiver is not this wallet's.
		const foreign = { ...swaps[0], crossSwap: crossSwapOf(skipMemo()) };
		expect(ids([foreign])).toEqual([]);
	});

	it('keeps only what was settled, and a packet once whoever relayed it', () => {
		const wanted = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
		const hash = 'AB'.repeat(32);
		const results = [{ status: 'found', hash }, { status: 'none' }, { status: 'later' }];
		expect(arrivalOutcomes(wanted, results, '2026-05-02')).toEqual({
			a: { on: '2026-05-02', hash },
			b: { on: '2026-05-02' }
		});
		expect(arrivalOutcomes(wanted, undefined, '2026-05-02')).toEqual({});
		const tx = /** @type {any} */ ({ txRef: 'CD', ibcPacket: 'channel-9/77' });
		expect(withoutRelayedTwice([{ txRef: 'AB', ibcPacket: 'channel-9/77' }], [tx])).toEqual([]);
		expect(withoutRelayedTwice([{ txRef: 'CD', ibcPacket: 'channel-9/77' }], [tx])).toEqual([tx]);
	});
});
