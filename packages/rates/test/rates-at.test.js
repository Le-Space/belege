// A booking valued at its own moment (`at`): Kraken's 15-minute candle or its
// trade history within 15 minutes, the deeper USD pair through the ECB's rate
// of the day where the EUR pair is too thin, CoinGecko's points around it, the
// day's rate when none has a price near it. And the day's rate as Kraken's
// open or its VWAP. The sources are faked; nothing goes to the network. Every
// figure is made up.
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

const KRAKEN_QUARTERS = 'https://api.kraken.com/0/public/OHLC?pair=XBTEUR&interval=15';
const KRAKEN_DAYS = 'https://api.kraken.com/0/public/OHLC?pair=XBTEUR&interval=1440';
const KRAKEN_TRADES = 'https://api.kraken.com/0/public/Trades?pair=XBTEUR';
const KRAKEN_USD_TRADES = 'https://api.kraken.com/0/public/Trades?pair=XBTUSD';
const COINGECKO_RANGE = 'https://api.coingecko.com/api/v3/coins/bitcoin/market_chart/range';
const COINGECKO_DAY = 'https://api.coingecko.com/api/v3/coins/bitcoin/history';

/** Kraken's candles: [time, open, high, low, close, vwap, volume, count]. @param {[string, string, number, string?][]} rows */
const candles = (rows) => ({
	error: [],
	result: {
		XXBTZEUR: rows.map(([iso, open, count, vwap]) => [
			s(iso),
			open,
			open,
			open,
			open,
			vwap ?? open,
			'1',
			count
		]),
		last: 0
	}
});
/** Kraken's trade history: [price, volume, time, side, type, misc, id]. @param {string} price @param {string} iso @param {number} id */
const trade = (price, iso, id) => ({
	error: [],
	result: { XXBTZEUR: [[price, '0.1', s(iso), 'b', 'l', '', id]], last: '0' }
});
const noTrades = { error: [], result: { XXBTZEUR: [], last: '0' } };

/** A store holding the ECB's USD rate of some days. @param {[string, string][]} days @param {string} through */
function storeWithUsd(days, through) {
	const store = createRateStore({ now: NOW });
	store.putEcb(
		'USD',
		'2026-02-01',
		days.map(([date, perEur]) => ({ date, perEur })),
		through
	);
	return store;
}

describe('a rate at the booking’s moment', () => {
	test('within Kraken’s last 7.5 days: the open of the 15-minute candle the moment falls in', async () => {
		const { fetch, calls } = fakeFetch({
			[KRAKEN_QUARTERS]: candles([
				['2026-09-25T20:00:00Z', '350.5', 3],
				// No trade in this quarter: its open is only the last price carried on.
				['2026-09-25T20:15:00Z', '350.5', 0]
			]),
			[KRAKEN_TRADES]: trade('352.25', '2026-09-25T20:24:00Z', 77)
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
			ref: 'kraken-ohlc:15m',
			pair: 'XBTEUR',
			precision: 'time',
			askedAt: '2026-09-25T20:05:00.000Z'
		});
		// A quarter without trades: the trade history, the trade's own time.
		const later = await rates.rate('BTC', '2026-09-25', { at: '2026-09-25T20:20:00Z' });
		assert.equal(later.rate, '352.25');
		assert.equal(later.at, '2026-09-25T20:24:00.000Z');
		assert.equal(later.ref, 'kraken-trade:77');
		// One call for the pair's candles, not one per booking.
		assert.equal(calls.filter((u) => u.startsWith(KRAKEN_QUARTERS)).length, 1);
	});

	test('older than the candles: Kraken’s first trade at or after the minute, with its own time', async () => {
		const { fetch, calls } = fakeFetch({
			[KRAKEN_TRADES]: trade('310.75', '2026-03-10T20:05:12Z', 4242)
		});
		const rates = createRateService({ fetch, now: NOW, delay: noWait });
		const r = await rates.rate('BTC', '2026-03-10', { at: '2026-03-10T20:05:47Z' });
		assert.equal(r.rate, '310.75');
		assert.equal(r.at, '2026-03-10T20:05:12.000Z');
		assert.equal(r.askedAt, '2026-03-10T20:05:00.000Z');
		assert.equal(r.ref, 'kraken-trade:4242');
		assert.equal(r.pair, 'XBTEUR');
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

	test('a thin EUR pair whose next trade is hours later: the USD pair at the moment, through the ECB', async () => {
		const { fetch } = fakeFetch({
			// The next XBT/EUR trade only the next morning: not the price at the moment.
			[KRAKEN_TRADES]: trade('300', '2026-03-11T04:26:00Z', 1),
			[KRAKEN_USD_TRADES]: trade('400', '2026-03-10T23:39:30Z', 9001)
		});
		const store = storeWithUsd([['2026-03-10', '1.25']], '2026-03-10');
		const rates = createRateService({ fetch, now: NOW, delay: noWait, store });
		const r = await rates.rate('BTC', '2026-03-10', { at: '2026-03-10T23:39:00Z' });
		// 400 USD at 1.25 USD per EUR: 320 EUR.
		assert.equal(Number(r.rate), 320);
		assert.equal(r.usdRate, '400');
		assert.equal(r.at, '2026-03-10T23:39:30.000Z');
		assert.equal(r.ref, 'kraken-trade:9001');
		assert.equal(r.pair, 'XBTUSD');
		assert.equal(r.precision, 'time');
		assert.deepEqual(r.via, {
			quote: 'USD',
			price: '400',
			perEur: '1.25',
			fxSource: 'ecb',
			fxDay: '2026-03-10'
		});
		// The way it took is kept in the store with the price.
		const kept = store.get('kraken', 'BTC', 'EUR', '2026-03-10T23:39');
		assert.equal(kept && 'pair' in kept ? kept.pair : null, 'XBTUSD');
		assert.deepEqual(kept && 'via' in kept ? kept.via : null, r.via);
	});

	test('both pairs traded within 15 minutes: the trade nearer to the moment counts', async () => {
		const { fetch } = fakeFetch({
			[KRAKEN_TRADES]: trade('330', '2026-03-10T14:47:10Z', 2),
			[KRAKEN_USD_TRADES]: trade('400', '2026-03-10T14:43:00Z', 3)
		});
		const store = storeWithUsd([['2026-03-10', '1.25']], '2026-03-10');
		const rates = createRateService({ fetch, now: NOW, delay: noWait, store });
		const r = await rates.rate('BTC', '2026-03-10', { at: '2026-03-10T14:40:00Z' });
		assert.equal(r.pair, 'XBTUSD');
		assert.equal(Number(r.rate), 320);
		assert.equal(r.at, '2026-03-10T14:43:00.000Z');
	});

	test('the EUR pair traded within the minute: the USD pair is not asked', async () => {
		const { fetch, calls } = fakeFetch({
			[KRAKEN_TRADES]: trade('330', '2026-03-10T14:40:20Z', 2),
			[KRAKEN_USD_TRADES]: trade('400', '2026-03-10T14:40:05Z', 3)
		});
		const rates = createRateService({ fetch, now: NOW, delay: noWait });
		const r = await rates.rate('BTC', '2026-03-10', { at: '2026-03-10T14:40:00Z' });
		assert.equal(r.pair, 'XBTEUR');
		assert.equal(r.rate, '330');
		assert.equal(
			calls.some((u) => u.startsWith(KRAKEN_USD_TRADES)),
			false
		);
	});

	test('on a weekend the ECB’s last rate before it converts the USD price', async () => {
		const { fetch } = fakeFetch({
			[KRAKEN_TRADES]: noTrades,
			[KRAKEN_USD_TRADES]: trade('400', '2026-03-08T12:00:20Z', 5)
		});
		const store = storeWithUsd([['2026-03-06', '1.25']], '2026-03-08');
		const rates = createRateService({ fetch, now: NOW, delay: noWait, store });
		const r = await rates.rate('BTC', '2026-03-08', { at: '2026-03-08T12:00:00Z' });
		assert.equal(r.via?.fxDay, '2026-03-06');
		assert.equal(Number(r.rate), 320);
	});

	test('no Kraken trade within 15 minutes on either pair: CoinGecko’s point nearest to the moment', async () => {
		const { fetch, calls } = fakeFetch({
			'https://api.kraken.com/0/public/Trades': trade('300', '2026-03-10T20:40:00Z', 1),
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
		assert.equal(r.askedAt, '2026-03-10T20:10:00.000Z');
		const asked = calls.find((u) => u.startsWith(COINGECKO_RANGE)) ?? '';
		assert.match(asked, /vs_currency=eur/);
		assert.match(
			asked,
			new RegExp(`from=${s('2026-03-10T19:10:00Z')}&to=${s('2026-03-10T21:10:00Z')}`)
		);
	});

	test('no price near the moment anywhere: the day’s rate, and it says so', async () => {
		const { fetch } = fakeFetch({
			'https://api.kraken.com/0/public/Trades': noTrades,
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
			'https://api.kraken.com/0/public/Trades': 503,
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
			ref: 'kraken-trade:4242',
			pair: 'XBTEUR'
		});
		const second = fakeFetch({});
		const b = createRateService({ fetch: second.fetch, now: NOW, store });
		const r = await b.rate('BTC', '2026-03-10', { at: '2026-03-10T20:05:00Z' });
		assert.equal(second.calls.length, 0);
		assert.equal(r.precision, 'time');
		assert.equal(r.ref, 'kraken-trade:4242');
		assert.equal(r.askedAt, '2026-03-10T20:05:00.000Z');
	});

	test('a CoinGecko point less than an hour old is not kept: it may still move', async () => {
		const store = createRateStore({ now: NOW });
		const { fetch } = fakeFetch({
			'https://api.kraken.com/0/public/': { error: ['EQuery:Unknown asset pair'] },
			[COINGECKO_RANGE]: { prices: [[Date.parse('2026-09-26T09:35:00Z'), 351]] }
		});
		const rates = createRateService({ fetch, now: NOW, delay: noWait, store });
		const r = await rates.rate('BTC', '2026-09-26', { at: '2026-09-26T09:36:00Z' });
		assert.equal(r.precision, 'time');
		assert.equal(r.source, 'coingecko');
		assert.equal(store.get('coingecko', 'BTC', 'EUR', '2026-09-26T09:36'), undefined);
	});

	test('a currency has no price at a moment: its day’s rate', async () => {
		const store = storeWithUsd([['2026-03-10', '1.25']], '2026-03-10');
		const { fetch, calls } = fakeFetch({});
		const rates = createRateService({ fetch, now: NOW, store });
		const r = await rates.rate('USD', '2026-03-10', { at: '2026-03-10T20:05:00Z' });
		assert.equal(r.source, 'ecb');
		assert.equal(r.precision, 'day');
		assert.equal(calls.length, 0);
	});

	test('into another currency: the euro price at the moment times the day’s fx', async () => {
		const store = storeWithUsd([['2026-03-10', '1.25']], '2026-03-10');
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

describe('the day’s rate: Kraken’s open or its VWAP', () => {
	const day = { [KRAKEN_DAYS]: candles([['2026-09-01T00:00:00Z', '100', 50, '105.5']]) };

	test('by default the day’s volume-weighted price; with dayPrice "open" the open, kept apart', async () => {
		const store = createRateStore({ now: NOW });
		const open = createRateService({
			fetch: fakeFetch(day).fetch,
			now: NOW,
			store,
			dayPrice: 'open'
		});
		const o = await open.rate('BTC', '2026-09-01', { prefer: 'kraken' });
		assert.equal(o.rate, '100');
		assert.equal(o.ref, undefined);

		const averaged = createRateService({ fetch: fakeFetch(day).fetch, now: NOW, store });
		const v = await averaged.rate('BTC', '2026-09-01', { prefer: 'kraken' });
		assert.equal(v.rate, '105.5');
		assert.equal(v.ref, 'kraken-ohlc:vwap');
		assert.equal(v.at, '2026-09-01T00:00:00Z');
		// Each kept under its own source: switching never mixes them.
		assert.equal(store.get('kraken', 'BTC', 'EUR', '2026-09-01')?.rate, '100');
		assert.equal(store.get('kraken-vwap', 'BTC', 'EUR', '2026-09-01')?.rate, '105.5');
		const again = createRateService({
			fetch: fakeFetch({}).fetch,
			now: NOW,
			store,
			dayPrice: 'vwap'
		});
		assert.equal((await again.rate('BTC', '2026-09-01', { prefer: 'kraken' })).rate, '105.5');
	});

	test('an unknown dayPrice is refused', () => {
		assert.throws(() => createRateService({ dayPrice: /** @type {any} */ ('close') }));
	});
});
