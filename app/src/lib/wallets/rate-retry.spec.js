// "Kurs abrufen" / "Fehlende Kurse holen": the day's rate asked again for
// bookings kept without one, one after the other; a rate entered by hand is
// never touched, and a booking still without a rate gets the newest reason.
// Every asset amount, date and rate is made up. Bookings are stored as the
// books keep them: their day is `bookedOn` (#1099 asked `date` and found none).
import { describe, expect, it } from 'vitest';

import { importTransactions } from '../bank/import.js';
import { memoryCollection } from '../bank/test-support.js';
import { canRetryRate, retryMissingRates } from './rate-retry.js';

/** The accounts' ids of the books in use. */
let ids = { xmr: '', kraken: '', other: '' };

/** @param {Record<string, any>} over */
const unpriced = (over = {}) => ({
	accountId: ids.xmr,
	bookedOn: '2025-05-02',
	amountCents: 0,
	currency: 'EUR',
	asset: 'XMR',
	quantity: '-700000000000',
	decimals: 12,
	valuation: null,
	rateMissing: { reason: 'Die Bridge ist nicht erreichbar.' },
	...over
});

async function books() {
	const transactions = memoryCollection('transactions').collection;
	const accounts = memoryCollection('accounts').collection;
	const xmr = await accounts.put({ source: 'monero', asset: 'XMR' });
	const kraken = await accounts.put({ source: 'kraken', asset: 'DOT' });
	const other = await accounts.put({ source: 'monero', asset: 'XMR' });
	ids = { xmr: xmr.id, kraken: kraken.id, other: other.id };
	return { transactions, accounts };
}

describe('the day’s rate asked again', () => {
	it('which bookings: a crypto one without a rate, never one entered by hand', () => {
		expect(canRetryRate(unpriced())).toBe(true);
		expect(canRetryRate(unpriced({ rateMissing: null }))).toBe(false);
		expect(canRetryRate(unpriced({ valuation: { rate: '1', source: 'manual' } }))).toBe(false);
		expect(canRetryRate(unpriced({ quantity: '0' }))).toBe(false);
		expect(canRetryRate(unpriced({ asset: undefined }))).toBe(false);
		expect(canRetryRate(unpriced({ deleted: true }))).toBe(false);
	});

	it('one booking: priced with the day’s rate, the reason gone', async () => {
		const store = await books();
		const tx = await store.transactions.put(unpriced());
		/** @type {string[]} */
		const asked = [];
		const client = {
			rate: async (/** @type {string} */ asset, /** @type {string} */ date) => {
				asked.push(`${asset}@${date}`);
				return { rate: '200', source: 'kraken', at: `${date}T00:00:00Z` };
			}
		};
		const out = await retryMissingRates({
			client: /** @type {any} */ (client),
			store,
			ids: [tx.id]
		});
		expect(out).toEqual({ priced: 1, atTime: 0, kept: 0, missing: [] });
		expect(asked).toEqual(['XMR@2025-05-02']);
		const now = await store.transactions.get(tx.id);
		// 0.7 XMR out at 200 EUR: -140 EUR.
		expect(now).toMatchObject({ amountCents: -140_00, rateMissing: null });
		expect(now?.valuation).toMatchObject({ rate: '200', source: 'kraken' });
	});

	it('a wallet’s bookings, one call after the other, one per day; a Kraken booking with prefer', async () => {
		const store = await books();
		await store.transactions.put(unpriced({ bookedOn: '2025-05-02' }));
		await store.transactions.put(unpriced({ bookedOn: '2025-05-02', quantity: '-61000000' }));
		await store.transactions.put(unpriced({ bookedOn: '2025-06-01', quantity: '600000000000' }));
		await store.transactions.put(
			unpriced({ accountId: ids.kraken, asset: 'DOT', quantity: '50000000000', decimals: 10 })
		);
		// Another wallet's: not asked.
		await store.transactions.put(unpriced({ accountId: ids.other }));
		let running = 0;
		let most = 0;
		/** @type {any[]} */
		const asked = [];
		const client = {
			rate: async (
				/** @type {string} */ asset,
				/** @type {string} */ date,
				/** @type {any} */ options
			) => {
				running++;
				most = Math.max(most, running);
				asked.push([asset, date, options]);
				await new Promise((r) => setTimeout(r, 5));
				running--;
				return { rate: '10', source: 'kraken', at: `${date}T00:00:00Z` };
			}
		};
		/** @type {number[]} */
		const progress = [];
		const out = await retryMissingRates({
			client: /** @type {any} */ (client),
			store,
			accountIds: [ids.xmr, ids.kraken],
			onProgress: (done) => progress.push(done)
		});
		expect(out.priced).toBe(4);
		expect(most).toBe(1);
		// Oldest day first; on one day, in any order.
		expect(asked).toHaveLength(3);
		expect(asked.slice(0, 2)).toEqual(
			expect.arrayContaining([
				['XMR', '2025-05-02', {}],
				['DOT', '2025-05-02', { prefer: 'kraken' }]
			])
		);
		expect(asked[2]).toEqual(['XMR', '2025-06-01', {}]);
		expect(progress).toEqual([0, 1, 2, 3, 4]);
		const other = (await store.transactions.list()).find((r) => r.accountId === ids.other);
		expect(other?.rateMissing).toBeTruthy();
	});

	it('still no rate: the quantity kept, the newest reason said', async () => {
		const store = await books();
		const tx = await store.transactions.put(unpriced());
		const client = {
			rate: async () => {
				throw new Error('no rate found for XMR on 2025-05-02');
			}
		};
		const out = await retryMissingRates({
			client: /** @type {any} */ (client),
			store,
			ids: [tx.id]
		});
		expect(out.priced).toBe(0);
		expect(out.missing).toEqual([
			{ id: tx.id, date: '2025-05-02', asset: 'XMR', reason: 'no rate found for XMR on 2025-05-02' }
		]);
		const now = await store.transactions.get(tx.id);
		expect(now).toMatchObject({
			amountCents: 0,
			quantity: '-700000000000',
			rateMissing: { reason: 'no rate found for XMR on 2025-05-02' }
		});
	});

	it('a rate entered by hand while asking stays', async () => {
		const store = await books();
		const tx = await store.transactions.put(unpriced());
		const client = {
			rate: async () => {
				const now = await store.transactions.get(tx.id);
				await store.transactions.put({
					...now,
					amountCents: -150_00,
					valuation: {
						rate: '214.29',
						currency: 'EUR',
						source: 'manual',
						at: '2025-07-01T00:00:00Z'
					},
					rateMissing: null
				});
				return { rate: '200', source: 'kraken', at: '2025-05-02T00:00:00Z' };
			}
		};
		await retryMissingRates({ client: /** @type {any} */ (client), store, ids: [tx.id] });
		const now = await store.transactions.get(tx.id);
		expect(now).toMatchObject({ amountCents: -150_00, valuation: { source: 'manual' } });
	});

	it('a booking as a wallet import stores it (its day in bookedOn): found and priced', async () => {
		const store = await books();
		const account = await store.accounts.put({
			source: 'monero',
			asset: 'XMR',
			walletAddress: '4FAKEADDRESS',
			fingerprintAccount: 'monero:fake'
		});
		await importTransactions({
			transactions: store.transactions,
			account: /** @type {any} */ (account),
			incoming: [
				{
					sourceId: 'fake-send-1',
					date: '2025-03-04',
					amountCents: 0,
					currency: 'EUR',
					counterpartyName: '',
					purpose: 'Gesendet',
					movement: 'transfer',
					txRef: 'fakehash',
					rateMissing: { reason: 'Die Bridge ist nicht erreichbar.' },
					crypto: { asset: 'XMR', quantity: '-2500000000000', decimals: 12, valuation: null }
				}
			]
		});
		const [stored] = await store.transactions.list();
		expect(stored.date).toBeUndefined();
		expect(stored.bookedOn).toBe('2025-03-04');
		expect(canRetryRate(stored)).toBe(true);
		const client = {
			rate: async () => ({ rate: '200', source: 'kraken', at: '2025-03-04T00:00:00Z' })
		};
		const result = await retryMissingRates({
			client: /** @type {any} */ (client),
			store,
			accountIds: [account.id]
		});
		expect(result).toEqual({ priced: 1, atTime: 0, kept: 0, missing: [] });
		expect(await store.transactions.get(stored.id)).toMatchObject({
			amountCents: -500_00,
			rateMissing: null
		});
	});
});
