// Akash: a top-up the chain cancelled and paid back (@le-space/chains
// akash-bme.js). An earlier sync booked it as a swap of AKT for ACT; the
// next one, with the burn-mint ledger read, turns it into a transfer out and
// books the AKT that came back – in place, nothing twice. The bridge's
// answers are written out here; every address, hash and amount is made up.
import { describe, expect, it } from 'vitest';

import { memoryCollection } from '../bank/test-support.js';
import { balanceGap } from './balance-check.js';
import { addWallet, syncWallet } from './wallet-sync.js';

const W = 'akash1wolkenfabrikwallet00000000000000000000';
const H = 'B'.repeat(64);
const BME = 'akash1bmemodule';
const VIA = 'Akash BME (AKT ↔ ACT)';
const CANCELED = 'Akash BME (Aufladung storniert)';

/**
 * @param {Record<string, any>} e
 * @returns {Record<string, any>}
 */
const entry = (e) => ({
	hash: H,
	height: 900,
	time: '2026-09-01T03:20:00.000Z',
	date: '2026-09-01',
	asset: 'AKT',
	decimals: 6,
	counterparty: BME,
	counterpartyLabel: '',
	memo: '',
	success: true,
	explorerUrl: `https://www.mintscan.io/akash/transactions/${H}`,
	...e
});

const swap = {
	gave: [{ asset: 'AKT', amount: '3', listed: true }],
	got: [{ asset: 'ACT', amount: '', listed: false }],
	via: VIA,
	fee: { asset: 'AKT', amount: '0.005' }
};
const funding = entry({
	id: `${'C'.repeat(64)}:c0.0:AKT`,
	hash: 'C'.repeat(64),
	height: 800,
	date: '2026-08-30',
	time: '2026-08-30T10:00:00.000Z',
	type: 'received',
	kind: 'transfer',
	amount: '10',
	counterparty: 'akash1example'
});
const fee = entry({ id: `${H}:fee`, type: 'fee', kind: 'fee', amount: '-0.005', counterparty: '' });
/** As the indexer read it: AKT spent on a swap whose ACT has no amount. */
const asSwap = entry({ id: `${H}:c0.0:AKT`, type: 'sent', kind: 'swap', amount: '-3', swap });
/** With the ledger read: handed to the module and paid back. */
const asTransfer = entry({
	id: `${H}:c0.0:AKT`,
	type: 'sent',
	kind: 'transfer',
	amount: '-3',
	counterpartyLabel: CANCELED
});
const paidBack = entry({
	id: 'bme:900.1:refund:AKT',
	type: 'received',
	kind: 'transfer',
	amount: '3',
	counterpartyLabel: CANCELED
});

/** @param {any[]} entries @param {Record<string, unknown>} history */
const answer = (entries, history) => ({
	chain: 'akash',
	endpoints: {},
	entries,
	balances: [{ asset: 'AKT', amount: '9.995', decimals: 6 }],
	transactions: 2,
	unknownAssets: 0,
	history: {
		earliestHeight: 5000,
		earliestTime: '2026-09-04T00:00:00.000Z',
		pruned: true,
		completedBy: 'indexer',
		...history
	},
	addressUrl: ''
});

function setUp() {
	const store = {
		accounts: memoryCollection('accounts').collection,
		transactions: memoryCollection('transactions').collection,
		settings: memoryCollection('settings').collection,
		events: memoryCollection('events').collection
	};
	/** @type {any} */ let next;
	const client = /** @type {any} */ ({
		walletHistory: async () => next,
		rate: async (/** @type {string} */ asset, /** @type {string} */ date) => ({
			asset,
			date,
			currency: 'EUR',
			rate: '2',
			usdRate: null,
			source: 'coingecko',
			at: `${date}T00:00:00Z`
		})
	});
	return { store, client, answer: (/** @type {any} */ a) => (next = a) };
}

describe('an Akash top-up the chain cancelled', () => {
	it('was a swap and a gap; with the ledger it is a transfer out and back, and the gap is gone', async () => {
		const s = setUp();
		const wallet = await addWallet(s.store.settings, { chain: 'akash', address: W });
		const rows = async () =>
			(await s.store.transactions.list()).filter((/** @type {any} */ r) => !r.deleted);
		const gap = async () => {
			const [account] = await s.store.accounts.list();
			return balanceGap(account, await s.store.transactions.list())?.gap;
		};

		s.answer(answer([funding, { ...fee, swap }, asSwap], {}));
		await syncWallet({ client: s.client, store: s.store, wallet });
		const before = /** @type {any} */ (
			(await rows()).find((/** @type {any} */ r) => r.sourceId === asSwap.id)
		);
		expect(before.movement).toBe('trade');
		expect(before.swap.via).toBe(VIA);
		// 10 in, 3 and the fee out; the chain holds 9.995: 3 AKT are missing.
		expect(await gap()).toBe(3000000n);

		s.answer(
			answer([funding, fee, asTransfer, paidBack], {
				unknownAmounts: 0,
				unknownKinds: {},
				bme: { minted: 0, canceled: 1, pending: 0, burnt: 0, unmatched: 0, unread: 0 }
			})
		);
		const second = await syncWallet({ client: s.client, store: s.store, wallet });
		expect(second.totals.new).toBe(1);

		const after = await rows();
		expect(after).toHaveLength(4);
		const of = (/** @type {string} */ id) =>
			/** @type {any} */ (after.find((/** @type {any} */ r) => r.sourceId === id));
		// The same booking, now a transfer: no swap left on it or on its fee.
		expect(of(asSwap.id).id).toBe(before.id);
		expect(of(asSwap.id).movement).toBe('transfer');
		expect(of(asSwap.id).swap ?? null).toBeNull();
		expect(of(fee.id).swap ?? null).toBeNull();
		expect(of(fee.id).movement).toBe('fee');
		// What came back, at the same rate as what went.
		expect(of(paidBack.id).movement).toBe('transfer');
		expect(of(paidBack.id).quantity).toBe('3000000');
		expect(of(paidBack.id).amountCents).toBe(-of(asSwap.id).amountCents);
		expect(of(paidBack.id).txRef).toBe(H);
		expect(await gap()).toBe(0n);

		// A third sync changes nothing.
		const third = await syncWallet({ client: s.client, store: s.store, wallet });
		expect([third.totals.new, third.totals.updated]).toEqual([0, 0]);
	});
});
