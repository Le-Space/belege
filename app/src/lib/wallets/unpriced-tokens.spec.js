// A token nobody prices is asked for once, not on every sync – and a source
// that was not reached is asked again. Made-up tokens, addresses, amounts.
import { describe, expect, it } from 'vitest';

import { memoryCollection } from '../bank/test-support.js';
import { markFakeToken, unmarkFakeToken } from '../matching/actions.js';
import { getSetting } from '../store/settings.js';
import { retryMissingRates } from './rate-retry.js';
import { UNPRICED } from './unpriced-tokens.js';
import { bookWalletHistory } from './wallet-sync.js';

const OWN = `0x${'1'.repeat(40)}`;
const SENDER = `0x${'7'.repeat(40)}`;
const FAKE = `0x${'fa'.repeat(20)}`;
const JAN = new Date('2027-01-01T12:00:00Z');

function books() {
	return /** @type {any} */ (
		Object.fromEntries(
			['accounts', 'transactions', 'settings', 'events', 'matches', 'questions', 'receipts'].map(
				(n) => [n, memoryCollection(/** @type {any} */ (n)).collection]
			)
		)
	);
}

/** An incoming transfer of a token. @param {number} n @param {Record<string, any>} [over] */
const entry = (n, over = {}) => ({
	id: `0x${String(n).padStart(64, '0')}:log:1`,
	hash: `0x${String(n).padStart(64, '0')}`,
	height: 1000 + n,
	time: `2026-12-${String(n).padStart(2, '0')}T10:00:00Z`,
	date: `2026-12-${String(n).padStart(2, '0')}`,
	type: 'received',
	kind: 'transfer',
	asset: 'FAKE',
	amount: '500',
	decimals: 18,
	counterparty: SENDER,
	counterpartyLabel: '',
	memo: '',
	success: true,
	explorerUrl: '',
	contract: FAKE,
	listed: false,
	...over
});

/** A bridge that refuses with `code`, or answers once `code` is null. */
function bridge(/** @type {string | null | undefined} */ code) {
	const state = {
		code,
		/** @type {any[]} */ asked: [],
		rate: async (/** @type {string} */ asset, /** @type {string} */ date, /** @type {any} */ o) => {
			state.asked.push({ asset, date, ...o });
			if (state.code === null) {
				return { asset, date, currency: 'EUR', rate: '2', usdRate: null, source: 'dex', at: '' };
			}
			throw Object.assign(new Error(`no rate source for ${asset}`), { code: state.code ?? null });
		}
	};
	return state;
}

/** @param {any} store @param {any} client @param {any[]} entries @param {Date} [now] */
const sync = (store, client, entries, now = JAN) =>
	bookWalletHistory({
		client,
		store,
		wallet: {
			id: `base:${OWN}`,
			chain: 'base',
			address: OWN,
			endpoints: {},
			addedAt: '2026-01-01T00:00:00Z'
		},
		result: /** @type {any} */ ({ entries, balances: [] }),
		now
	});

describe('a token no source knows', () => {
	it('is asked for once in a sync, and not again on the next ones; its bookings are kept', async () => {
		const store = books();
		const client = bridge('NO_RATE_SOURCE');
		const first = await sync(store, client, [entry(1), entry(2), entry(3)]);
		expect(client.asked).toHaveLength(1);
		expect(first.totals.new).toBe(3);
		expect(first.unpriced).toHaveLength(3);

		const second = await sync(store, client, [entry(1), entry(2), entry(3), entry(4)]);
		expect(client.asked).toHaveLength(1);
		expect(second.totals).toMatchObject({ new: 1, updated: 0 });
		const stored = await store.transactions.list();
		expect(stored).toHaveLength(4);
		expect(stored.every((/** @type {any} */ t) => t.rateMissing && t.amountCents === 0)).toBe(true);
		expect(
			stored.find((/** @type {any} */ t) => t.bookedOn === '2026-12-01').unlistedToken
		).toEqual({ contract: FAKE, block: 1001 });
	});

	it('is asked for again after a month', async () => {
		const store = books();
		const client = bridge('NO_RATE_SOURCE');
		await sync(store, client, [entry(1)]);
		await sync(store, client, [entry(1)], new Date('2027-01-30T12:00:00Z'));
		expect(client.asked).toHaveLength(1);
		await sync(store, client, [entry(1)], new Date('2027-01-31T12:00:00Z'));
		expect(client.asked).toHaveLength(2);
	});

	it('another contract of the same symbol is a token of its own', async () => {
		const store = books();
		const client = bridge('NO_RATE_SOURCE');
		await sync(store, client, [entry(1)]);
		await sync(store, client, [entry(1), entry(2, { contract: `0x${'ab'.repeat(20)}` })]);
		expect(client.asked.map((a) => a.contract)).toEqual([FAKE, `0x${'ab'.repeat(20)}`]);
	});

	it('without a pool at one block: that block is not asked again, a later booking is', async () => {
		const store = books();
		const client = bridge('NO_RATE_AT_BLOCK');
		await sync(store, client, [entry(1), entry(2)]);
		expect(client.asked.map((a) => a.block)).toEqual([1001, 1002]);
		client.code = null;
		await sync(store, client, [entry(1), entry(2), entry(3)]);
		expect(client.asked.map((a) => a.block)).toEqual([1001, 1002, 1003]);
		const priced = (await store.transactions.list()).filter((/** @type {any} */ t) => t.valuation);
		expect(priced.map((/** @type {any} */ t) => t.bookedOn)).toEqual(['2026-12-03']);
	});

	it('moved out by someone else is no reason not to ask', async () => {
		const client = bridge(null);
		const store = books();
		await sync(store, client, [entry(1, { type: 'sent', amount: '-500', byOther: true })]);
		expect(client.asked).toHaveLength(1);
		expect((await store.transactions.list())[0].amountCents).toBe(-1000_00);
	});
});

describe('a source that was not reached', () => {
	it.each([undefined, 'NO_RATE_POOLS_UNASKED'])(
		'is never remembered as "no rate" (%s): asked again, then priced',
		async (code) => {
			const store = books();
			const client = bridge(code);
			await sync(store, client, [entry(1), entry(2)]);
			expect(client.asked).toHaveLength(2);
			expect(await getSetting(store.settings, UNPRICED)).toBeNull();
			client.code = null;
			const again = await sync(store, client, [entry(1), entry(2)]);
			expect(client.asked).toHaveLength(4);
			expect(again.unpriced).toEqual([]);
			expect((await store.transactions.list())[0]).toMatchObject({
				amountCents: 1000_00,
				rateMissing: null
			});
		}
	);
});

describe('"Kurs abrufen"', () => {
	it('asks all the same, by contract and block; a rate found stays and is asked for again', async () => {
		const store = books();
		const client = bridge('NO_RATE_SOURCE');
		await sync(store, client, [entry(1), entry(2)]);
		client.code = null;
		const tx = (await store.transactions.list()).find(
			(/** @type {any} */ t) => t.bookedOn === '2026-12-01'
		);
		const { priced } = await retryMissingRates({
			client: /** @type {any} */ (client),
			store,
			ids: [tx.id]
		});
		expect(priced).toBe(1);
		expect(client.asked.at(-1)).toMatchObject({
			contract: FAKE,
			chain: 'base',
			block: 1001,
			decimals: 18
		});
		expect(await getSetting(store.settings, UNPRICED)).toEqual({});
		await sync(store, client, [entry(1), entry(2)]);
		expect((await store.transactions.list()).map((/** @type {any} */ t) => t.amountCents)).toEqual([
			1000_00, 1000_00
		]);
	});

	it.each([undefined, 'NO_RATE_SOURCE'])(
		'a booking that has a rate keeps it when a later sync finds none (%s)',
		async (code) => {
			const store = books();
			const client = bridge(null);
			await sync(store, client, [entry(1)]);
			client.code = code;
			for (let i = 0; i < 2; i++) {
				const again = await sync(store, client, [entry(1)]);
				expect(again.totals).toMatchObject({ new: 0, updated: 0 });
			}
			expect((await store.transactions.list())[0]).toMatchObject({
				amountCents: 1000_00,
				rateMissing: null
			});
		}
	);

	it('but not for another quantity: that amount would be wrong', async () => {
		const store = books();
		const client = bridge(null);
		await sync(store, client, [entry(1)]);
		client.code = undefined;
		await sync(store, client, [entry(1, { amount: '900' })]);
		const [tx] = await store.transactions.list();
		expect(tx.amountCents).toBe(0);
		expect(tx.rateMissing).toBeTruthy();
	});
});

describe('a token marked as fake', () => {
	it('is asked for neither by a sync nor by "Kurse abrufen"; taken back, it is', async () => {
		const store = books();
		const client = bridge('NO_RATE_SOURCE');
		await sync(store, client, [entry(1)]);
		const [tx] = await store.transactions.list();
		await markFakeToken(store, `base:${FAKE}`, tx.id);

		const marked = await sync(store, client, [entry(1)], new Date('2027-03-01T12:00:00Z'));
		expect(marked.unpriced).toEqual([]);
		await retryMissingRates({
			client: /** @type {any} */ (client),
			store,
			accountIds: [tx.accountId]
		});
		expect(client.asked).toHaveLength(1);

		await unmarkFakeToken(store, `base:${FAKE}`, tx);
		await sync(store, client, [entry(1)]);
		expect(client.asked).toHaveLength(2);
	});
});
