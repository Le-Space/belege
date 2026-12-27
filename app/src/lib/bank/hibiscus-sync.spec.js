import { describe, expect, it } from 'vitest';

import { notInEuros } from '../assets/valuation.js';
import { syncHibiscus } from './hibiscus-sync.js';
import { memoryCollection } from './test-support.js';

const NOW = new Date('2026-09-24T12:00:00Z');
/** @type {import('../bridge/client.js').BridgeAccount} */
const ACCOUNT = {
	id: '2',
	ibanMasked: 'DE00 **** 1400',
	ibanLast4: '1400',
	name: 'Kontokorrent',
	currency: 'EUR',
	balanceCents: 0,
	balanceDate: '2026-09-24'
};

function fakeClient() {
	/** @type {string[]} */ const asked = [];
	return {
		asked,
		client: /** @type {any} */ ({
			transactions: async (/** @type {string} */ _id, /** @type {string} */ since) => {
				asked.push(since);
				return [];
			}
		})
	};
}

function store() {
	return {
		accounts: memoryCollection('accounts').collection,
		transactions: memoryCollection('transactions').collection
	};
}

describe('syncHibiscus: where it starts', () => {
	it('90 days back the first time, a week before the last sync after that', async () => {
		const s = store();
		const { client, asked } = fakeClient();
		await syncHibiscus({ client, store: s, accounts: [ACCOUNT], now: NOW });
		await syncHibiscus({ client, store: s, accounts: [ACCOUNT], now: NOW });
		expect(asked).toEqual(['2026-06-26', '2026-09-17']);
	});

	it('a chosen date wins over both', async () => {
		const s = store();
		const { client, asked } = fakeClient();
		await syncHibiscus({ client, store: s, accounts: [ACCOUNT], now: NOW });
		await syncHibiscus({ client, store: s, accounts: [ACCOUNT], now: NOW, from: '2026-01-01' });
		expect(asked).toEqual(['2026-06-26', '2026-01-01']);
	});

	it('refuses something that is not a date, before asking the bridge', async () => {
		const { client, asked } = fakeClient();
		await expect(
			syncHibiscus({ client, store: store(), accounts: [ACCOUNT], now: NOW, from: '1.1.2026' })
		).rejects.toThrow('Kein Datum');
		expect(asked).toEqual([]);
	});
});

describe('syncHibiscus: an account in another currency (#1239)', () => {
	/** @type {import('../bridge/client.js').BridgeAccount} */
	const DOLLARS = { ...ACCOUNT, id: '7', ibanLast4: '0007', name: 'Konto B', currency: 'USD' };
	/** A movement as the bridge sends it: the amount in the account's currency. */
	const movement = (/** @type {Record<string, any>} */ over = {}) => ({
		sourceId: '501',
		date: '2026-09-10',
		valueDate: '2026-09-10',
		amountCents: -1234,
		currency: 'USD',
		counterpartyName: 'Wolkenfabrik Hosting GmbH',
		counterpartyIban: '',
		purpose: 'Rechnung 1',
		endToEndId: '',
		bookingType: '',
		fingerprint: 'fp1:501',
		...over
	});
	/** @param {any[]} list */
	function bridge(list) {
		/** @type {string[]} */ const asked = [];
		return {
			asked,
			client: /** @type {any} */ ({
				transactions: async (/** @type {string} */ _id, /** @type {string} */ since) => {
					asked.push(since);
					return list.filter((t) => t.date >= since);
				}
			})
		};
	}
	/** 0.90 EUR for a dollar, on every day. */
	function rates() {
		/** @type {string[]} */ const asked = [];
		return {
			asked,
			getRate: async (/** @type {string} */ asset, /** @type {string} */ date) => {
				asked.push(`${asset} ${date}`);
				return { rate: '0.9', source: 'ecb', at: `${date}T00:00:00Z` };
			}
		};
	}

	it('values each movement in euros at its day’s rate and keeps the dollars as the quantity', async () => {
		const s = store();
		const { client } = bridge([movement()]);
		const { getRate, asked } = rates();
		const { totals } = await syncHibiscus({
			client,
			store: s,
			accounts: [DOLLARS],
			now: NOW,
			getRate
		});
		expect(totals).toEqual({ new: 1, updated: 0, skipped: 0 });
		const [account] = await s.accounts.list();
		// Marked like a CAMT account in dollars, so the lists of the balance-sheet date find it.
		expect(account).toMatchObject({ currency: 'USD', asset: 'USD', decimals: 2 });
		const [tx] = await s.transactions.list();
		// −12,34 USD at 0,90: −11,11 EUR.
		expect(tx).toMatchObject({
			amountCents: -1111,
			currency: 'EUR',
			asset: 'USD',
			quantity: '-1234',
			decimals: 2,
			rateMissing: null,
			counterparty: 'Wolkenfabrik Hosting GmbH'
		});
		expect(tx.valuation).toMatchObject({ rate: '0.9', source: 'ecb', currency: 'EUR' });
		expect(notInEuros(tx)).toBe(false);
		expect(asked).toEqual(['USD 2026-09-10']);
	});

	it('a euro account asks for no rate and stays as it was', async () => {
		const s = store();
		const { client } = bridge([movement({ currency: 'EUR' })]);
		const { getRate, asked } = rates();
		await syncHibiscus({ client, store: s, accounts: [ACCOUNT], now: NOW, getRate });
		const [tx] = await s.transactions.list();
		expect(tx).toMatchObject({ amountCents: -1234, currency: 'EUR' });
		expect(tx.quantity).toBeUndefined();
		expect((await s.accounts.list())[0].asset).toBeUndefined();
		expect(asked).toEqual([]);
	});

	it('a rate source that is not reached is said so: no euro amount, never 1:1; the next sync fills it in', async () => {
		const s = store();
		const { client } = bridge([movement()]);
		await syncHibiscus({
			client,
			store: s,
			accounts: [DOLLARS],
			now: NOW,
			getRate: async () => {
				throw new Error('rate source not reached');
			}
		});
		const [open] = await s.transactions.list();
		expect(open).toMatchObject({
			amountCents: 0,
			currency: 'EUR',
			asset: 'USD',
			quantity: '-1234'
		});
		expect(open.valuation).toBeNull();
		expect(open.rateMissing?.reason).toBe('rate source not reached');

		// Without a way to ask at all, the same.
		const other = store();
		await syncHibiscus({ client, store: other, accounts: [DOLLARS], now: NOW });
		const [unasked] = await other.transactions.list();
		expect(unasked).toMatchObject({ amountCents: 0, quantity: '-1234' });
		expect(unasked.rateMissing?.reason).toMatch(/USD/);

		const { totals } = await syncHibiscus({
			client,
			store: s,
			accounts: [DOLLARS],
			now: NOW,
			getRate: rates().getRate
		});
		expect(totals).toEqual({ new: 0, updated: 1, skipped: 0 });
		const [priced] = await s.transactions.list();
		expect(priced).toMatchObject({ id: open.id, amountCents: -1111, rateMissing: null });
	});

	it('movements kept in dollars from before are fetched again from their first day and valued, as a change', async () => {
		const s = store();
		// As stored before: the dollars as if they were euros, no quantity; confirmed by a person.
		const account = await s.accounts.put({
			source: 'hibiscus',
			sourceAccountId: '7',
			ibanLast4: '0007',
			name: 'Konto B',
			currency: 'USD',
			lastSyncedOn: '2026-09-20'
		});
		const old = await s.transactions.put({
			accountId: account.id,
			source: 'hibiscus',
			sourceId: '77',
			fingerprint: 'fp1:77',
			fingerprintSeq: 0,
			bookedOn: '2026-03-02',
			valueDate: '2026-03-02',
			amountCents: -1234,
			currency: 'USD',
			counterparty: 'Wolkenfabrik Hosting GmbH',
			counterpartyIban: '',
			purpose: 'Rechnung 1',
			endToEndId: '',
			bookingType: '',
			bankCode: '',
			booking: { account: '4930', taxKey: '', confirmedAt: '2026-03-05T09:00:00.000Z' }
		});
		expect(notInEuros(old)).toBe(true);

		const { client, asked } = bridge([
			movement({
				sourceId: '77',
				fingerprint: 'fp1:77',
				date: '2026-03-02',
				valueDate: '2026-03-02'
			}),
			movement()
		]);
		const { totals } = await syncHibiscus({
			client,
			store: s,
			accounts: [DOLLARS],
			now: NOW,
			getRate: rates().getRate
		});
		// Not a week before the last sync: from the first movement that has no euro value.
		expect(asked).toEqual(['2026-03-02']);
		expect(totals).toEqual({ new: 1, updated: 1, skipped: 0 });
		const after = await s.transactions.get(old.id);
		expect(after).toMatchObject({
			amountCents: -1111,
			currency: 'EUR',
			asset: 'USD',
			quantity: '-1234'
		});
		// Not silently: the change is on the booking, and it waits for a person again.
		expect(after?.importChange).toMatchObject({ fromCents: -1234, toCents: -1111 });
		expect(after?.booking).toMatchObject({ account: '4930', confirmedAt: null });
		expect((await s.accounts.get(account.id))?.asset).toBe('USD');

		// Nothing left to value: the next sync starts where it always does.
		await syncHibiscus({
			client,
			store: s,
			accounts: [DOLLARS],
			now: NOW,
			getRate: rates().getRate
		});
		expect(asked).toEqual(['2026-03-02', '2026-09-17']);
	});
});
