// A booking valued at its own moment: the wallet sync, Kraken's sync and
// "Fehlende Kurse holen" send the booking's time; "Kurse neu bewerten (zur
// Uhrzeit)" values a wallet's day-rate bookings anew; a new sync leaves an old
// day rate alone; the rate line says which it is. Every amount, address, date
// and rate is made up.
import { describe, expect, it } from 'vitest';

import { bookingMoment, valuationText, valuedFields } from '../assets/valuation.js';
import { createBridgeClient } from '../bridge/client.js';
import { importTransactions, keepsDayRate } from '../bank/import.js';
import { memoryCollection } from '../bank/test-support.js';
import { krakenTransactions } from '../exchanges/kraken-sync.js';
import { canRevalueAtTime, retryMissingRates } from './rate-retry.js';
import { walletTransactions } from './wallet-sync.js';

/** A rate service that answers the price at a moment when asked for one. */
function fakeRates() {
	/** @type {{ asset: string, date: string, at: string | null }[]} */
	const asked = [];
	/** @param {string} asset @param {string} date @param {string | null | undefined} at */
	const answer = (asset, date, at) => {
		asked.push({ asset, date, at: at ?? null });
		return at
			? {
					asset,
					date,
					currency: /** @type {const} */ ('EUR'),
					rate: '350',
					usdRate: null,
					source: /** @type {const} */ ('kraken'),
					at: '2026-09-02T20:05:12.000Z',
					ref: 'kraken-trade:4242',
					precision: /** @type {const} */ ('time')
				}
			: {
					asset,
					date,
					currency: /** @type {const} */ ('EUR'),
					rate: '310',
					usdRate: null,
					source: /** @type {const} */ ('coingecko'),
					at: `${date}T00:00:00Z`
				};
	};
	return { asked, answer };
}

/** @returns {any} a wallet entry as the chain readers give it */
const walletEntry = (/** @type {Record<string, any>} */ e) => ({
	id: 'H:0',
	hash: 'H',
	height: 1,
	time: '2026-09-02T20:05:47.000Z',
	date: '2026-09-02',
	type: 'received',
	kind: 'transfer',
	asset: 'XMR',
	amount: '1',
	decimals: 12,
	counterparty: 'addr-test-1',
	counterpartyLabel: '',
	memo: '',
	success: true,
	explorerUrl: 'https://explorer.example/tx/H',
	...e
});

describe('the booking’s moment goes with the rate', () => {
	it('a real time is a moment; a day’s midnight standing in for one is not', () => {
		expect(bookingMoment('2026-09-02T20:05:47.000Z')).toBe('2026-09-02T20:05:47.000Z');
		expect(bookingMoment('2026-09-02T22:05:47+02:00')).toBe('2026-09-02T22:05:47+02:00');
		expect(bookingMoment('2026-09-02T00:00:00Z')).toBeNull();
		expect(bookingMoment('2026-09-02')).toBeNull();
		expect(bookingMoment(undefined)).toBeNull();
	});

	it('the wallet sync asks at the block’s time and keeps the precision in the valuation', async () => {
		const { asked, answer } = fakeRates();
		const { byAsset } = await walletTransactions(
			[
				walletEntry({}),
				// Midnight: no moment of its own, the day's rate.
				walletEntry({ id: 'J:0', hash: 'J', time: '2026-09-03T00:00:00.000Z', date: '2026-09-03' })
			],
			(asset, date, _contract, _pool, moment) => Promise.resolve(answer(asset, date, moment))
		);
		expect(asked).toEqual([
			{ asset: 'XMR', date: '2026-09-02', at: '2026-09-02T20:05:47.000Z' },
			{ asset: 'XMR', date: '2026-09-03', at: null }
		]);
		const [atTime, atDay] = /** @type {any[]} */ (byAsset.get('XMR'));
		expect(atTime.amountCents).toBe(350_00);
		expect(atTime.crypto.valuation).toEqual({
			rate: '350',
			currency: 'EUR',
			source: 'kraken',
			at: '2026-09-02T20:05:12.000Z',
			ref: 'kraken-trade:4242',
			precision: 'time'
		});
		expect(atDay.amountCents).toBe(310_00);
		expect(atDay.crypto.valuation.precision).toBeUndefined();
	});

	it('Kraken’s sync asks at the entry’s time at Kraken', async () => {
		const { asked, answer } = fakeRates();
		await krakenTransactions(
			[
				{
					id: 'L-RW',
					refid: 'R-RW',
					time: '2026-09-02T20:05:47.000Z',
					date: '2026-09-02',
					type: 'staking',
					subtype: '',
					wallet: 'spot',
					fee: '0',
					asset: 'DOT',
					amount: '1.0000000000',
					decimals: 10
				}
			],
			(asset, date, moment) => Promise.resolve(answer(asset, date, moment))
		);
		expect(asked).toEqual([{ asset: 'DOT', date: '2026-09-02', at: '2026-09-02T20:05:47.000Z' }]);
	});

	it('the bridge client sends `at`, and asks again without it of a bridge that does not know it', async () => {
		/** @type {string[]} */
		const urls = [];
		const client = createBridgeClient({
			url: 'http://bridge.test',
			token: 'token',
			fetch: /** @type {typeof fetch} */ (
				async (url) => {
					urls.push(String(url));
					return new Response(JSON.stringify({ rate: '1' }), {
						headers: { 'content-type': 'application/json' }
					});
				}
			)
		});
		await client.rate('BTC', '2026-09-02', { at: '2026-09-02T20:05:47.000Z' });
		expect(urls.at(-1)).toBe(
			'http://bridge.test/rates?asset=BTC&date=2026-09-02&at=2026-09-02T20%3A05%3A47.000Z'
		);
		await client.rate('BTC', '2026-09-02', { at: 'not a time' });
		expect(urls.at(-1)).toBe('http://bridge.test/rates?asset=BTC&date=2026-09-02');

		/** @type {string[]} */
		const old = [];
		const outdated = createBridgeClient({
			url: 'http://bridge.test',
			token: 'token',
			fetch: /** @type {typeof fetch} */ (
				async (url) => {
					old.push(String(url));
					return String(url).includes('at=')
						? new Response(JSON.stringify({ error: 'at: not expected' }), {
								status: 400,
								headers: { 'content-type': 'application/json' }
							})
						: new Response(JSON.stringify({ rate: '310' }), {
								headers: { 'content-type': 'application/json' }
							});
				}
			)
		});
		const r = await outdated.rate('BTC', '2026-09-02', { at: '2026-09-02T20:05:47.000Z' });
		expect(r).toEqual({ rate: '310' });
		expect(old).toHaveLength(2);
	});
});

describe('stored bookings', () => {
	/** @param {Record<string, any>} over */
	const dayRated = (over = {}) => ({
		accountId: 'acc-1',
		bookedOn: '2026-09-02',
		bookedAt: '2026-09-02T20:05:47.000Z',
		amountCents: 310_00,
		currency: 'EUR',
		asset: 'XMR',
		quantity: '1000000000000',
		decimals: 12,
		valuation: { rate: '310', currency: 'EUR', source: 'coingecko', at: '2026-09-02T00:00:00Z' },
		rateMissing: null,
		...over
	});

	it('which can be valued anew: a day’s market rate with a moment – asked before or not – never one by hand', () => {
		expect(canRevalueAtTime(dayRated())).toBe(true);
		expect(canRevalueAtTime(dayRated({ bookedAt: undefined }))).toBe(false);
		expect(
			canRevalueAtTime(dayRated({ valuation: { rate: '300', source: 'manual', at: '' } }))
		).toBe(false);
		expect(
			canRevalueAtTime(dayRated({ valuation: { rate: '300', source: 'trade', at: '' } }))
		).toBe(false);
		expect(
			canRevalueAtTime(dayRated({ valuation: { ...dayRated().valuation, precision: 'time' } }))
		).toBe(false);
		expect(
			canRevalueAtTime(dayRated({ valuation: { ...dayRated().valuation, precision: 'day' } }))
		).toBe(true);
		expect(canRevalueAtTime(dayRated({ valuation: { rate: '1', source: 'dex', at: '' } }))).toBe(
			false
		);
	});

	it('"Kurse neu bewerten (zur Uhrzeit)": at the booking’s moment; one by hand stays', async () => {
		const transactions = memoryCollection('transactions').collection;
		const valued = await transactions.put(dayRated());
		const byHand = await transactions.put(
			dayRated({
				valuation: { rate: '333', currency: 'EUR', source: 'manual', at: '2026-09-02T00:00:00Z' },
				amountCents: 333_00
			})
		);
		const { asked, answer } = fakeRates();
		const client = {
			rate: async (/** @type {string} */ asset, /** @type {string} */ date, /** @type {any} */ o) =>
				answer(asset, date, o?.at)
		};
		const out = await retryMissingRates({
			client: /** @type {any} */ (client),
			store: { transactions },
			accountIds: ['acc-1'],
			revalue: true
		});
		expect(out).toEqual({ priced: 1, atTime: 1, kept: 0, missing: [] });
		expect(asked).toEqual([{ asset: 'XMR', date: '2026-09-02', at: '2026-09-02T20:05:47.000Z' }]);
		expect(await transactions.get(valued.id)).toMatchObject({
			amountCents: 350_00,
			valuation: { rate: '350', source: 'kraken', precision: 'time', ref: 'kraken-trade:4242' }
		});
		expect(await transactions.get(byHand.id)).toMatchObject({
			amountCents: 333_00,
			valuation: { source: 'manual' }
		});
	});

	it('no price near the moment: the day’s rate stays as it was, marked as asked', async () => {
		const transactions = memoryCollection('transactions').collection;
		const tx = await transactions.put(dayRated());
		const client = {
			rate: async (/** @type {string} */ asset, /** @type {string} */ date) => ({
				asset,
				date,
				rate: '305',
				source: 'kraken',
				at: `${date}T00:00:00Z`,
				precision: 'day'
			})
		};
		const out = await retryMissingRates({
			client: /** @type {any} */ (client),
			store: { transactions },
			accountIds: ['acc-1'],
			revalue: true
		});
		expect(out).toMatchObject({ atTime: 0, kept: 1 });
		expect(await transactions.get(tx.id)).toMatchObject({
			amountCents: 310_00,
			valuation: { rate: '310', source: 'coingecko', precision: 'day' }
		});
		// Pressed again later: asked again, and a source that has the moment by now answers.
		const { answer } = fakeRates();
		const again = await retryMissingRates({
			client: /** @type {any} */ ({
				rate: async (/** @type {string} */ a, /** @type {string} */ d, /** @type {any} */ o) =>
					answer(a, d, o?.at)
			}),
			store: { transactions },
			accountIds: ['acc-1'],
			revalue: true
		});
		expect(again).toMatchObject({ atTime: 1, kept: 0 });
		expect(await transactions.get(tx.id)).toMatchObject({
			valuation: { source: 'kraken', precision: 'time' }
		});
	});

	it('valuing anew takes the bookings still without a rate along, any asset, at their moment', async () => {
		const transactions = memoryCollection('transactions').collection;
		const open = await transactions.put(
			dayRated({
				asset: 'SOL',
				decimals: 9,
				quantity: '1000000000',
				valuation: null,
				amountCents: 0,
				rateMissing: { reason: 'x' }
			})
		);
		const asked = /** @type {any[]} */ ([]);
		const client = {
			rate: async (
				/** @type {string} */ asset,
				/** @type {string} */ date,
				/** @type {any} */ o
			) => {
				asked.push({ asset, at: o?.at });
				return {
					asset,
					date,
					rate: '120',
					source: 'kraken',
					at: o.at,
					precision: 'time',
					ref: 'kraken-trade:9'
				};
			}
		};
		const out = await retryMissingRates({
			client: /** @type {any} */ (client),
			store: { transactions },
			accountIds: ['acc-1'],
			revalue: true
		});
		expect(out).toEqual({ priced: 1, atTime: 1, kept: 0, missing: [] });
		expect(asked).toEqual([{ asset: 'SOL', at: '2026-09-02T20:05:47.000Z' }]);
		expect(await transactions.get(open.id)).toMatchObject({
			amountCents: 120_00,
			rateMissing: null,
			valuation: { rate: '120', precision: 'time' }
		});
	});

	it('"Fehlende Kurse holen" asks at the booking’s moment too', async () => {
		const transactions = memoryCollection('transactions').collection;
		await transactions.put(
			dayRated({ valuation: null, amountCents: 0, rateMissing: { reason: 'x' } })
		);
		const { asked, answer } = fakeRates();
		const client = {
			rate: async (/** @type {string} */ asset, /** @type {string} */ date, /** @type {any} */ o) =>
				answer(asset, date, o?.at)
		};
		const out = await retryMissingRates({
			client: /** @type {any} */ (client),
			store: { transactions }
		});
		expect(out).toEqual({ priced: 1, atTime: 1, kept: 0, missing: [] });
		expect(asked[0].at).toBe('2026-09-02T20:05:47.000Z');
	});

	it('a new sync leaves an old day rate alone; one valued at its moment is updated as usual', async () => {
		expect(
			keepsDayRate(dayRated(), { valuation: { rate: '350', source: 'kraken', precision: 'time' } })
		).toBe(true);
		expect(keepsDayRate(dayRated(), { valuation: { rate: '310', source: 'coingecko' } })).toBe(
			false
		);
		expect(
			keepsDayRate(dayRated({ valuation: { ...dayRated().valuation, precision: 'time' } }), {
				valuation: { rate: '351', source: 'kraken', precision: 'time' }
			})
		).toBe(false);

		const transactions = memoryCollection('transactions').collection;
		const events = memoryCollection('events').collection;
		const account = { id: 'acc-1', source: 'monero', fingerprintAccount: 'monero:addr:XMR' };
		const incoming = (/** @type {any} */ valuation, /** @type {number} */ cents) => [
			{
				sourceId: 'H:0',
				date: '2026-09-02',
				bookedAt: '2026-09-02T20:05:47.000Z',
				amountCents: cents,
				currency: 'EUR',
				purpose: 'Test',
				counterpartyName: '',
				crypto: { asset: 'XMR', quantity: '1000000000000', decimals: 12, valuation }
			}
		];
		await importTransactions({
			transactions,
			events,
			account,
			incoming: /** @type {any} */ (
				incoming(
					{ rate: '310', currency: 'EUR', source: 'coingecko', at: '2026-09-02T00:00:00Z' },
					310_00
				)
			)
		});
		await importTransactions({
			transactions,
			events,
			account,
			incoming: /** @type {any} */ (
				incoming(
					valuedFields({
						asset: 'XMR',
						units: '1000000000000',
						decimals: 12,
						rate: {
							rate: '350',
							source: 'kraken',
							at: '2026-09-02T20:05:12.000Z',
							precision: 'time'
						}
					}).valuation,
					350_00
				)
			)
		});
		const [kept] = await transactions.list();
		expect(kept).toMatchObject({
			amountCents: 310_00,
			valuation: { rate: '310', source: 'coingecko' }
		});
	});
});

describe('the rate line', () => {
	const tx = (/** @type {Record<string, any>} */ valuation) => ({
		asset: 'BTC',
		quantity: '100000000',
		decimals: 8,
		amountCents: 350_00,
		valuation: { currency: 'EUR', ...valuation }
	});

	it('a price at the moment: when, from whom, which trade or hour', () => {
		expect(
			valuationText(
				tx({
					rate: '350.5',
					source: 'kraken',
					at: '2026-09-02T20:05:12.000Z',
					ref: 'kraken-trade:4242',
					precision: 'time'
				})
			)
		).toBe('350,50 EUR je BTC · Kurs um 20:05 UTC, 02.09.2026 (Kraken, Handel 4242)');
		expect(
			valuationText(
				tx({
					rate: '350.5',
					source: 'kraken',
					at: '2026-09-02T20:00:00.000Z',
					ref: 'kraken-ohlc:15m',
					precision: 'time'
				})
			)
		).toBe('350,50 EUR je BTC · Kurs um 20:00 UTC, 02.09.2026 (Kraken, 15-Minuten-Kerze)');
		expect(
			valuationText(
				tx({
					rate: '350.5',
					source: 'coingecko',
					at: '2026-09-02T20:00:00.000Z',
					precision: 'time'
				})
			)
		).toBe('350,50 EUR je BTC · Kurs um 20:00 UTC, 02.09.2026 (CoinGecko)');
	});

	it('through the USD pair: which pair, which ECB day, and the booking’s time when it differs', () => {
		const fields = valuedFields({
			asset: 'BTC',
			units: '100000000',
			rate: {
				rate: '320',
				source: 'kraken',
				at: '2026-03-08T23:41:30.000Z',
				ref: 'kraken-trade:9001',
				precision: 'time',
				askedAt: '2026-03-08T23:39:00.000Z',
				pair: 'XBTUSD',
				via: { quote: 'USD', price: '400', perEur: '1.25', fxSource: 'ecb', fxDay: '2026-03-06' }
			}
		});
		// The record keeps the way it took.
		expect(fields.valuation).toMatchObject({
			askedAt: '2026-03-08T23:39:00.000Z',
			pair: 'XBTUSD',
			via: { price: '400', perEur: '1.25', fxDay: '2026-03-06' }
		});
		expect(valuationText(fields)).toBe(
			'320,00 EUR je BTC · Kurs um 23:41 UTC, 08.03.2026 (Kraken XBT/USD, Handel 9001, umgerechnet mit dem EZB-Referenzkurs vom 06.03.2026; Zahlung um 23:39 UTC)'
		);
	});

	it('the day’s rate as Kraken’s VWAP says so', () => {
		expect(
			valuationText(
				tx({ rate: '310', source: 'kraken', at: '2026-09-02T00:00:00Z', ref: 'kraken-ohlc:vwap' })
			)
		).toBe('310,00 EUR je BTC · Tageskurs (Durchschnitt) · Kraken, 02.09.2026');
	});

	it('the day’s rate: the opening price of the day', () => {
		expect(
			valuationText(tx({ rate: '310', source: 'coingecko', at: '2026-09-02T00:00:00Z' }))
		).toBe('310,00 EUR je BTC · Tageskurs (Eröffnung) · CoinGecko, 02.09.2026');
		expect(
			valuationText(
				tx({ rate: '310', source: 'kraken', at: '2026-09-02T00:00:00Z', precision: 'day' })
			)
		).toBe('310,00 EUR je BTC · Tageskurs (Eröffnung) · Kraken, 02.09.2026');
	});
});
