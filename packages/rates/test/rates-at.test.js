// A booking valued at its own moment (`at`): Kraken's hourly candle or its
// trade history, CoinGecko's points around it, the day's rate when neither
// has a price near it. The sources are faked; nothing goes to the network.
// Every figure is made up.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { createRateService, RateError } from '../src/rates.js';
import { createRateStore } from '../src/rate-store.js';

const NOW = () => new Date('2026-09-26T10:00:00Z');
const s = (/** @type {string} */ iso) => Date.parse(iso) / 1000;
const noWait = async () => {};

/**
 * A fetch that answers from a table of URL prefixes and records what was asked.
 *
 * @param {Record<string, unknown>} answers prefix → JSON body, or a number for an HTTP status
 */
function fakeFetch(answers) {
	/** @type {string[]} */
	const calls = [];
	/** @type {typeof fetch} */
	const f = async (input) => {
		const url = String(input);
		calls.push(url);
		const prefix = Object.keys(answers).find((p) => url.startsWith(p));
		const body = prefix === undefined ? 404 : answers[prefix];
		if (typeof body === 'number') return new Response('{}', { status: body });
		return new Response(JSON.stringify(body), { status: 200 });
	};
	return { fetch: f, calls };
}

const KRAKEN_HOURS = 'https://api.kraken.com/0/public/OHLC?pair=XBTEUR&interval=60';
const KRAKEN_TRADES = 'https://api.kraken.com/0/public/Trades?pair=XBTEUR';
const COINGECKO_RANGE = 'https://api.coingecko.com/api/v3/coins/bitcoin/market_chart/range';
const COINGECKO_DAY = 'https://api.coingecko.com/api/v3/coins/bitcoin/history';

/** Kraken's hourly candles: [time, open, high, low, close, vwap, volume, count]. @param {[string, string][]} opens */
const hours = (opens) => ({
	error: [],
	result: {
		XXBTZEUR: opens.map(([iso, open]) => [s(iso), open, open, open, open, open, '1', 1]),
		last: 0
	}
});
/** Kraken's trade history: [price, volume, time, side, type, misc, id]. @param {string} price @param {string} iso @param {number} id */
const trade = (price, iso, id) => ({
	error: [],
	result: { XXBTZEUR: [[price, '0.1', s(iso), 'b', 'l', '', id]], last: '0' }
});

describe('a rate at the booking’s moment', () => {
	test('within Kraken’s last 720 hours: the open of the nearest hourly candle', async () => {
		const { fetch, calls } = fakeFetch({
			[KRAKEN_HOURS]: hours([
				['2026-09-25T20:00:00Z', '350.5'],
				['2026-09-25T21:00:00Z', '352.25']
			])
		});
		const rates = createRateService({ fetch, now: NOW, delay: noWait });
		const evening = await rates.rate('BTC', '2026-09-25', { at: '2026-09-25T20:05:00Z' });
		assert.deepEqual(evening, {
			asset: 'BTC',
			date: '2026-09-25',
			currency: 'EUR',
			rate: '350.5',
			usdRate: null,
			source: 'kraken',
			at: '2026-09-25T20:00:00.000Z',
			ref: 'kraken-ohlc:1h',
			precision: 'time'
		});
		// 20:40 is nearer to 21:00: that hour's open.
		const later = await rates.rate('BTC', '2026-09-25', { at: '2026-09-25T20:40:00Z' });
		assert.equal(later.rate, '352.25');
		assert.equal(later.at, '2026-09-25T21:00:00.000Z');
		// One call for the pair's hours, not one per booking.
		assert.equal(calls.filter((u) => u.startsWith(KRAKEN_HOURS)).length, 1);
	});

	test('older than the hourly candles: Kraken’s first trade at or after the minute, with its own time', async () => {
		const { fetch, calls } = fakeFetch({
			[KRAKEN_TRADES]: trade('310.75', '2026-03-10T20:05:12Z', 4242)
		});
		const rates = createRateService({ fetch, now: NOW, delay: noWait });
		const r = await rates.rate('BTC', '2026-03-10', { at: '2026-03-10T20:05:47Z' });
		assert.equal(r.rate, '310.75');
		assert.equal(r.at, '2026-03-10T20:05:12.000Z');
		assert.equal(r.ref, 'kraken-trade:4242');
		assert.equal(r.precision, 'time');
		// Asked from the start of the minute: one answer per minute.
		assert.ok(calls.includes(`${KRAKEN_TRADES}&since=${s('2026-03-10T20:05:00Z')}&count=1`));
	});

	test('a booking’s time with an offset is the same moment in UTC', async () => {
		const { fetch } = fakeFetch({ [KRAKEN_TRADES]: trade('311', '2026-03-10T20:06:00Z', 7) });
		const rates = createRateService({ fetch, now: NOW, delay: noWait });
		const r = await rates.rate('BTC', '2026-03-10', { at: '2026-03-10T21:05:00+01:00' });
		assert.equal(r.precision, 'time');
		assert.equal(r.rate, '311');
	});

	test('no Kraken trade within the hour: CoinGecko’s point nearest to the moment', async () => {
		const { fetch, calls } = fakeFetch({
			[KRAKEN_TRADES]: trade('300', '2026-03-10T23:30:00Z', 1),
			[COINGECKO_RANGE]: {
				prices: [
					[Date.parse('2026-03-10T19:00:00Z'), 305.5],
					[Date.parse('2026-03-10T20:00:00Z'), 308.25],
					[Date.parse('2026-03-10T21:00:00Z'), 309]
				]
			}
		});
		const rates = createRateService({ fetch, now: NOW, delay: noWait });
		const r = await rates.rate('BTC', '2026-03-10', { at: '2026-03-10T20:10:00Z' });
		assert.deepEqual(
			{ rate: r.rate, source: r.source, at: r.at, precision: r.precision },
			{ rate: '308.25', source: 'coingecko', at: '2026-03-10T20:00:00.000Z', precision: 'time' }
		);
		const asked = calls.find((u) => u.startsWith(COINGECKO_RANGE)) ?? '';
		assert.match(asked, /vs_currency=eur/);
		assert.match(
			asked,
			new RegExp(`from=${s('2026-03-10T19:10:00Z')}&to=${s('2026-03-10T21:10:00Z')}`)
		);
	});

	test('no price near the moment anywhere: the day’s rate, and it says so', async () => {
		const { fetch } = fakeFetch({
			[KRAKEN_TRADES]: { error: [], result: { XXBTZEUR: [], last: '0' } },
			[COINGECKO_RANGE]: { prices: [] },
			[COINGECKO_DAY]: { market_data: { current_price: { eur: 290.5, usd: 320 } } }
		});
		const rates = createRateService({ fetch, now: NOW, delay: noWait });
		const r = await rates.rate('BTC', '2026-03-10', { at: '2026-03-10T20:05:00Z' });
		assert.deepEqual(r, {
			asset: 'BTC',
			date: '2026-03-10',
			currency: 'EUR',
			rate: '290.5',
			usdRate: '320',
			source: 'coingecko',
			at: '2026-03-10T00:00:00Z',
			precision: 'day'
		});
	});

	test('a source not reached for the moment: the day’s rate, not an error', async () => {
		const { fetch } = fakeFetch({
			[KRAKEN_TRADES]: 503,
			[COINGECKO_RANGE]: 503,
			[COINGECKO_DAY]: { market_data: { current_price: { eur: 290.5 } } }
		});
		const rates = createRateService({ fetch, now: NOW, delay: noWait });
		const r = await rates.rate('BTC', '2026-03-10', { at: '2026-03-10T20:05:00Z' });
		assert.equal(r.precision, 'day');
		assert.equal(r.rate, '290.5');
	});

	test('without `at` nothing changes: the day’s rate, no precision field', async () => {
		const { fetch } = fakeFetch({
			[COINGECKO_DAY]: { market_data: { current_price: { eur: 290.5, usd: 320 } } }
		});
		const rates = createRateService({ fetch, now: NOW });
		const r = await rates.rate('BTC', '2026-03-10');
		assert.equal(r.precision, undefined);
		assert.equal(r.at, '2026-03-10T00:00:00Z');
	});

	test('a price at a moment is kept under its minute, and a new service reads it from the store', async () => {
		const store = createRateStore({ now: NOW });
		const first = fakeFetch({ [KRAKEN_TRADES]: trade('310.75', '2026-03-10T20:05:12Z', 4242) });
		const a = createRateService({ fetch: first.fetch, now: NOW, delay: noWait, store });
		await a.rate('BTC', '2026-03-10', { at: '2026-03-10T20:05:47Z' });
		await a.rate('BTC', '2026-03-10', { at: '2026-03-10T20:05:59Z' });
		assert.equal(first.calls.length, 1, 'the same minute again: from the cache');
		assert.deepEqual(store.get('kraken', 'BTC', 'EUR', '2026-03-10T20:05'), {
			rate: '310.75',
			usdRate: null,
			source: 'kraken',
			at: '2026-03-10T20:05:12.000Z',
			ref: 'kraken-trade:4242'
		});
		const second = fakeFetch({});
		const b = createRateService({ fetch: second.fetch, now: NOW, store });
		const r = await b.rate('BTC', '2026-03-10', { at: '2026-03-10T20:05:00Z' });
		assert.equal(second.calls.length, 0);
		assert.equal(r.precision, 'time');
		assert.equal(r.ref, 'kraken-trade:4242');
	});

	test('a CoinGecko point less than an hour old is not kept: it may still move', async () => {
		const store = createRateStore({ now: NOW });
		const { fetch } = fakeFetch({
			'https://api.kraken.com/0/public/OHLC': { error: ['EQuery:Unknown asset pair'] },
			[KRAKEN_TRADES]: { error: ['EQuery:Unknown asset pair'] },
			[COINGECKO_RANGE]: { prices: [[Date.parse('2026-09-26T09:35:00Z'), 351]] }
		});
		const rates = createRateService({ fetch, now: NOW, delay: noWait, store });
		const r = await rates.rate('BTC', '2026-09-26', { at: '2026-09-26T09:36:00Z' });
		assert.equal(r.precision, 'time');
		assert.equal(r.source, 'coingecko');
		assert.equal(store.get('coingecko', 'BTC', 'EUR', '2026-09-26T09:36'), undefined);
	});

	test('a currency has no price at a moment: its day’s rate', async () => {
		const store = createRateStore({ now: NOW });
		store.putEcb('USD', '2026-02-01', [{ date: '2026-03-10', perEur: '1.25' }], '2026-03-10');
		const { fetch, calls } = fakeFetch({});
		const rates = createRateService({ fetch, now: NOW, store });
		const r = await rates.rate('USD', '2026-03-10', { at: '2026-03-10T20:05:00Z' });
		assert.equal(r.source, 'ecb');
		assert.equal(r.precision, 'day');
		assert.equal(calls.length, 0);
	});

	test('into another currency: the euro price at the moment times the day’s fx', async () => {
		const store = createRateStore({ now: NOW });
		store.putEcb('USD', '2026-02-01', [{ date: '2026-03-10', perEur: '1.25' }], '2026-03-10');
		const { fetch } = fakeFetch({ [KRAKEN_TRADES]: trade('300', '2026-03-10T20:05:12Z', 9) });
		const rates = createRateService({ fetch, now: NOW, delay: noWait, store });
		const r = await rates.rate('BTC', '2026-03-10', {
			at: '2026-03-10T20:05:00Z',
			currency: 'USD'
		});
		assert.equal(r.currency, 'USD');
		assert.equal(r.eurRate, '300');
		assert.equal(r.rate, '375');
		assert.equal(r.precision, 'time');
	});

	test('`at` is checked: a time, not in the future, on the date or next to it', async () => {
		const rates = createRateService({ fetch: fakeFetch({}).fetch, now: NOW });
		await assert.rejects(rates.rate('BTC', '2026-03-10', { at: 'yesterday' }), RateError);
		await assert.rejects(rates.rate('BTC', '2026-03-10', { at: '2026-03-10' }), RateError);
		await assert.rejects(rates.rate('BTC', '2026-09-26', { at: '2026-09-26T11:00:00Z' }), /future/);
		await assert.rejects(
			rates.rate('BTC', '2026-03-10', { at: '2026-03-14T20:05:00Z' }),
			/next to it/
		);
	});

	test('the log is told the precision', async () => {
		/** @type {any[]} */
		const told = [];
		const { fetch } = fakeFetch({ [KRAKEN_TRADES]: trade('300', '2026-03-10T20:05:12Z', 9) });
		const rates = createRateService({
			fetch,
			now: NOW,
			delay: noWait,
			report: (a) => told.push(a)
		});
		await rates.rate('BTC', '2026-03-10', { at: '2026-03-10T20:05:00Z' });
		assert.deepEqual(told, [
			{ asset: 'BTC', date: '2026-03-10', source: 'kraken', precision: 'time' }
		]);
	});
});
