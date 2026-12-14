// The rate store (#1106): completed days are kept per source, asked before
// any source, and – in a file – outlive a restart. The sources are faked and
// the file lives in a temporary directory; nothing goes to the network.
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createRateService } from '../src/rates.js';
import { createRateStore } from '../src/rate-store.js';
import { createFileRateStore } from '../src/rate-store-file.js';

const NOW = () => new Date('2026-09-26T10:00:00Z');
const TODAY = '2026-09-26';
const DAY_START = Date.parse('2026-09-01T00:00:00Z') / 1000;

const dir = await mkdtemp(join(tmpdir(), 'rate-store-'));
after(() => rm(dir, { recursive: true, force: true }));
let n = 0;
const file = () => join(dir, `rates-${++n}.json`);

/**
 * A fetch that answers from a table of URL prefixes and records what was asked.
 *
 * @param {Record<string, unknown>} answers prefix → JSON body, or a number for an HTTP status
 */
function fakeFetch(answers = {}) {
	/** @type {string[]} */
	const calls = [];
	/** @type {typeof fetch} */
	const f = async (input) => {
		const url = String(input);
		calls.push(url);
		const prefix = Object.keys(answers).find((p) => url.startsWith(p));
		const body = prefix === undefined ? 404 : answers[prefix];
		if (typeof body === 'number') return new Response('{}', { status: body });
		if (typeof body === 'string') return new Response(body, { status: 200 });
		return new Response(JSON.stringify(body), { status: 200 });
	};
	return { fetch: f, calls };
}

const coingecko = (/** @type {number} */ eur, /** @type {number} */ usd) => ({
	market_data: { current_price: { eur, usd } }
});

/** An ECB answer with the given days, units per euro. @param {Record<string, number>} days */
const ecb = (days) => {
	const dates = Object.keys(days);
	return {
		dataSets: [
			{
				series: {
					'0:0:0:0:0': { observations: Object.fromEntries(dates.map((d, i) => [i, [days[d]]])) }
				}
			}
		],
		structure: { dimensions: { observation: [{ values: dates.map((id) => ({ id })) }] } }
	};
};

const service = (/** @type {object} */ options) =>
	// Kraken's daily candle read as its open; the VWAP default is tested in rates-at.test.js.
	createRateService({ now: NOW, delay: async () => {}, dayPrice: 'open', ...options });

describe('rate store', () => {
	test('a kept day is answered without any request', async () => {
		const store = createRateStore({ now: NOW });
		store.put('coingecko', 'BTC', 'EUR', '2026-09-01', {
			rate: '50000.5',
			usdRate: '55000.5',
			source: 'coingecko',
			at: '2026-09-01T00:00:00Z'
		});
		const { fetch, calls } = fakeFetch();
		const rate = await service({ fetch, store }).rate('BTC', '2026-09-01');
		assert.equal(rate.rate, '50000.5');
		assert.equal(rate.usdRate, '55000.5');
		assert.equal(rate.source, 'coingecko');
		assert.deepEqual(calls, []);
	});

	test('what a source answered is kept under that source, and survives a restart', async () => {
		const path = file();
		const first = createFileRateStore(path, { now: NOW });
		const { fetch } = fakeFetch({
			'https://api.coingecko.com/': 429,
			'https://api.kraken.com/0/public/OHLC': {
				error: [],
				result: { XXBTZEUR: [[DAY_START, '51000.1', '0', '0', '0', '0', '0', 0]], last: DAY_START }
			}
		});
		const rate = await service({ fetch, store: first }).rate('BTC', '2026-09-01');
		assert.equal(rate.source, 'kraken');
		await first.flush();
		const saved = JSON.parse(await readFile(path, 'utf8'));
		assert.deepEqual(saved.rates['kraken|BTC|EUR|2026-09-01'], {
			rate: '51000.1',
			usdRate: null,
			source: 'kraken',
			at: '2026-09-01T00:00:00Z'
		});

		// A new service on the same file: no request, the same answer.
		const again = fakeFetch();
		const second = createFileRateStore(path, { now: NOW });
		const kept = await service({ fetch: again.fetch, store: second }).rate('BTC', '2026-09-01');
		assert.deepEqual(kept, rate);
		assert.deepEqual(again.calls, []);
	});

	test('a kept rate is reported as the cache, with its source; a rate not found never names the cache', async () => {
		const path = file();
		const store = createFileRateStore(path, { now: NOW });
		const { fetch } = fakeFetch({
			'https://api.coingecko.com/': 429,
			'https://api.kraken.com/0/public/OHLC': {
				error: [],
				result: { XXBTZEUR: [[DAY_START, '51000.1', '0', '0', '0', '0', '0', 0]], last: DAY_START }
			}
		});
		await service({ fetch, store }).rate('BTC', '2026-09-01');
		/** @type {unknown[]} */
		const told = [];
		const later = service({ fetch: fakeFetch().fetch, store, report: (a) => void told.push(a) });
		await later.rate('BTC', '2026-09-01');
		assert.deepEqual(told, [{ asset: 'BTC', date: '2026-09-01', source: 'cache', from: 'kraken' }]);
		// Another day, not kept, no source has it: the cache is not among the sources asked.
		await assert.rejects(later.rate('BTC', '2026-08-31'), (e) => {
			assert.ok(e.tried.length > 0);
			assert.ok(
				e.tried.every((/** @type {string} */ t) => !/^cache/.test(t)),
				e.message
			);
			return true;
		});
	});

	test('any source kept for the day is taken; with several, the usual order', async () => {
		const store = createRateStore({ now: NOW });
		const value = (/** @type {string} */ source, /** @type {string} */ rate) => ({
			rate,
			usdRate: null,
			source,
			at: '2026-09-01T00:00:00Z'
		});
		store.put('kraken', 'ETH', 'EUR', '2026-09-01', value('kraken', '2000'));
		const { fetch, calls } = fakeFetch();
		const rates = service({ fetch, store });
		assert.equal((await rates.rate('ETH', '2026-09-01')).source, 'kraken');
		store.put('coingecko', 'ETH', 'EUR', '2026-09-02', value('coingecko', '2100'));
		store.put('kraken', 'ETH', 'EUR', '2026-09-02', value('kraken', '2101'));
		assert.equal((await rates.rate('ETH', '2026-09-02')).source, 'coingecko');
		assert.equal((await rates.rate('ETH', '2026-09-02', { prefer: 'kraken' })).source, 'kraken');
		assert.deepEqual(calls, []);
	});

	test('a failure is not kept', async () => {
		const path = file();
		const store = createFileRateStore(path, { now: NOW, writeDelayMs: 0 });
		const { fetch } = fakeFetch({
			'https://api.coingecko.com/': 503,
			'https://api.kraken.com/': 503
		});
		await assert.rejects(service({ fetch, store }).rate('BTC', '2026-09-01'), { status: 503 });
		const none = fakeFetch({ 'https://api.coingecko.com/': 404, 'https://api.kraken.com/': 404 });
		await assert.rejects(service({ fetch: none.fetch, store }).rate('BTC', '2026-09-02'), {
			status: 502
		});
		await store.flush();
		assert.deepEqual(store.size().rates, {});
		await assert.rejects(readFile(path), { code: 'ENOENT' });
	});

	test('today is not kept', async () => {
		const store = createRateStore({ now: NOW });
		const { fetch, calls } = fakeFetch({
			'https://api.coingecko.com/api/v3/coins/bitcoin/history': coingecko(1, 1)
		});
		const rates = service({ fetch, store });
		await rates.rate('BTC', TODAY);
		assert.deepEqual(store.size().rates, {});
		// Nor by the store itself, whoever asks.
		assert.equal(
			store.put('coingecko', 'BTC', 'EUR', TODAY, {
				rate: '1',
				usdRate: null,
				source: 'coingecko',
				at: `${TODAY}T00:00:00Z`
			}),
			false
		);
		assert.equal(calls.length, 1);
	});

	test('a damaged file is ignored and written anew', async () => {
		const path = file();
		await writeFile(path, '{"version":1,"rates":{"coin');
		/** @type {string[]} */
		const logged = [];
		const store = createFileRateStore(path, { now: NOW, log: (m) => logged.push(m) });
		assert.equal(logged.length, 1);
		const { fetch } = fakeFetch({
			'https://api.coingecko.com/api/v3/coins/bitcoin/history': coingecko(40000, 44000)
		});
		await service({ fetch, store }).rate('BTC', '2026-09-01');
		await store.flush();
		const saved = JSON.parse(await readFile(path, 'utf8'));
		assert.equal(saved.version, 1);
		assert.equal(saved.rates['coingecko|BTC|EUR|2026-09-01'].rate, '40000');
	});

	test('two processes on one file keep each other’s days (the seed beside a running bridge)', async () => {
		const path = file();
		const bridge = createFileRateStore(path, { now: NOW });
		const seed = createFileRateStore(path, { now: NOW });
		const value = (/** @type {string} */ day) => ({
			rate: '1',
			usdRate: null,
			source: 'kraken',
			at: `${day}T00:00:00Z`
		});
		seed.putEcb('USD', '2026-08-01', [{ date: '2026-08-20', perEur: '1.2' }]);
		await seed.flush();
		bridge.put('kraken', 'BTC', 'EUR', '2026-09-01', value('2026-09-01'));
		await bridge.flush();
		const both = createFileRateStore(path, { now: NOW });
		assert.equal(both.get('kraken', 'BTC', 'EUR', '2026-09-01')?.source, 'kraken');
		assert.deepEqual(both.ecbDay('USD', '2026-08-20', 7), { date: '2026-08-20', perEur: '1.2' });
	});

	test('a wrong entry in a file is left out, the rest is read', () => {
		const store = createRateStore({
			now: NOW,
			data: {
				version: 1,
				rates: {
					'coingecko|BTC|EUR|2026-09-01': {
						rate: '1.5',
						usdRate: null,
						source: 'coingecko',
						at: '2026-09-01T00:00:00Z'
					},
					'coingecko|BTC|EUR|2026-09-02': { rate: '-1', source: 'coingecko', at: 'x' }
				},
				ecb: {}
			}
		});
		assert.equal(store.damaged, true);
		assert.deepEqual(store.size().rates, { coingecko: 1 });
	});

	test('a period reads the store, and fills it', async () => {
		const store = createRateStore({ now: NOW });
		const point = (/** @type {string} */ day, /** @type {number} */ v) => [
			Date.parse(`${day}T00:00:00Z`),
			v
		];
		const { fetch, calls } = fakeFetch({
			'https://api.coingecko.com/api/v3/coins/bitcoin/market_chart/range?vs_currency=eur': {
				prices: [point('2026-09-02', 101), point('2026-09-03', 102)]
			},
			'https://api.coingecko.com/api/v3/coins/bitcoin/market_chart/range?vs_currency=usd': {
				prices: [point('2026-09-02', 111), point('2026-09-03', 112)]
			}
		});
		store.put('coingecko', 'BTC', 'EUR', '2026-09-01', {
			rate: '100',
			usdRate: '110',
			source: 'coingecko',
			at: '2026-09-01T00:00:00Z'
		});
		const period = await service({ fetch, store }).rates('BTC', '2026-09-01', '2026-09-03');
		assert.deepEqual(
			period.rates.map((r) => r.rate),
			['100', '101', '102']
		);
		// The kept first day is not asked again.
		assert.match(calls[0], new RegExp(`from=${Date.parse('2026-09-02T00:00:00Z') / 1000}&`));
		assert.deepEqual(store.size().rates, { coingecko: 3 });

		const again = fakeFetch();
		const all = await service({ fetch: again.fetch, store }).rates(
			'BTC',
			'2026-09-01',
			'2026-09-03'
		);
		assert.equal(all.rates.length, 3);
		assert.deepEqual(again.calls, []);
	});

	test('the ECB: a window read is kept, and answers its days and their fx leg later', async () => {
		const store = createRateStore({ now: NOW });
		const { fetch } = fakeFetch({
			'https://data-api.ecb.europa.eu/': ecb({
				'2026-08-20': 1.2,
				'2026-08-21': 1.25,
				'2026-08-24': 1.3,
				'2026-08-25': 1.1
			})
		});
		await service({ fetch, store }).rate('USD', '2026-08-23');
		const quiet = fakeFetch({
			'https://api.coingecko.com/api/v3/coins/bitcoin/history': coingecko(50000, 1)
		});
		const rates = service({ fetch: quiet.fetch, store });
		// A Sunday: the Friday rate.
		const usd = await rates.rate('USD', '2026-08-23');
		assert.equal(usd.rate, '0.8');
		assert.equal(usd.at, '2026-08-21T00:00:00Z');
		const btc = await rates.rate('BTC', '2026-08-24', { currency: 'USD' });
		assert.equal(btc.fx?.perEur, '1.3');
		assert.equal(btc.rate, '65000');
		// Only CoinGecko was asked, for the euro rate.
		assert.deepEqual(
			quiet.calls.map((u) => new URL(u).host),
			['api.coingecko.com']
		);
	});

	test('the newest ECB days stay live: a day after the last rate read is asked again', async () => {
		const store = createRateStore({ now: NOW });
		store.putEcb('USD', '2026-08-01', [{ date: '2026-09-24', perEur: '1.2' }]);
		const { fetch, calls } = fakeFetch({
			'https://data-api.ecb.europa.eu/': ecb({ '2026-09-24': 1.2, '2026-09-25': 1.25 })
		});
		const rate = await service({ fetch, store }).rate('USD', '2026-09-25');
		assert.equal(rate.rate, '0.8');
		assert.equal(calls.length, 1);
	});

	test('RUB: the Bank of Russia rate and the fx leg are kept', async () => {
		const store = createRateStore({ now: NOW });
		const xml =
			'<?xml version="1.0"?><ValCurs Date="29.08.2026" name="Foreign Currency Market">' +
			'<Valute ID="R01239"><NumCode>978</NumCode><CharCode>EUR</CharCode><Nominal>1</Nominal><Name>Euro</Name><Value>100,0000</Value></Valute>' +
			'</ValCurs>';
		const { fetch } = fakeFetch({
			'https://www.cbr.ru/': xml,
			'https://api.coingecko.com/api/v3/coins/bitcoin/history': coingecko(50000, 1)
		});
		const rates = service({ fetch, store });
		assert.equal((await rates.rate('RUB', '2026-08-31')).rate, '0.01');
		await rates.rate('BTC', '2026-08-31', { currency: 'RUB' });
		const quiet = fakeFetch();
		const later = service({ fetch: quiet.fetch, store });
		assert.equal((await later.rate('RUB', '2026-08-31')).source, 'cbr');
		assert.equal((await later.perEuro('RUB', '2026-08-31')).perEur, '100.0000');
		assert.equal((await later.rate('BTC', '2026-08-31', { currency: 'RUB' })).rate, '5000000');
		assert.deepEqual(quiet.calls, []);
	});

	test('a token by its contract: a kept day needs neither its CoinGecko id nor its pool', async () => {
		const store = createRateStore({ now: NOW });
		const contract = '0x' + 'ab'.repeat(20);
		store.put('dex', `ethereum:${contract}@123`, 'EUR', '2026-09-01', {
			rate: '0.5',
			usdRate: null,
			source: 'dex',
			at: '2026-09-01T00:00:00Z',
			ref: 'uniswap-v2:0x0000000000000000000000000000000000000001@123'
		});
		const { fetch, calls } = fakeFetch();
		const dex = /** @type {any} */ ({ poolPrice: async () => null });
		const rate = await service({ fetch, store, dex }).rate('TOKEN', '2026-09-01', {
			contract,
			chain: 'ethereum',
			block: 123,
			decimals: 18
		});
		assert.equal(rate.source, 'dex');
		assert.equal(rate.ref, 'uniswap-v2:0x0000000000000000000000000000000000000001@123');
		assert.deepEqual(calls, []);
	});

	test('asked at a moment, the pool at the booking’s block is that moment’s price: precision block', async () => {
		const store = createRateStore({ now: NOW });
		const contract = '0x' + 'cd'.repeat(20);
		store.put('dex', `ethereum:${contract}@456`, 'EUR', '2026-09-01', {
			rate: '0.25',
			usdRate: null,
			source: 'dex',
			at: '2026-09-01T00:00:00Z',
			ref: 'uniswap-v2:0x0000000000000000000000000000000000000002@456'
		});
		const { fetch } = fakeFetch();
		const dex = /** @type {any} */ ({ poolPrice: async () => null });
		const rate = await service({ fetch, store, dex }).rate('TOKEN', '2026-09-01', {
			contract,
			chain: 'ethereum',
			block: 456,
			decimals: 18,
			at: '2026-09-01T20:05:00Z'
		});
		assert.equal(rate.source, 'dex');
		assert.equal(rate.precision, 'block');
	});

	/**
	 * A fake ECB: a rate on every weekday of the span asked; the whole
	 * history at once refused with 503, as the real one does. Answers one
	 * request at a time only – `most` says how many were open at once.
	 *
	 * @param {{ fail?: (url: URL, n: number) => boolean }} [options]
	 */
	function fakeEcb({ fail = () => false } = {}) {
		/** @type {URL[]} */
		const asked = [];
		let open = 0;
		let most = 0;
		/** @type {typeof fetch} */
		const fetch = async (input) => {
			const url = new URL(String(input));
			asked.push(url);
			open++;
			most = Math.max(most, open);
			await new Promise((resolve) => setTimeout(resolve, 1));
			open--;
			const from = String(url.searchParams.get('startPeriod'));
			const to = String(url.searchParams.get('endPeriod'));
			const years = Number(to.slice(0, 4)) - Number(from.slice(0, 4));
			if (years > 6 || fail(url, asked.length))
				return new Response('<html>503</html>', { status: 503 });
			/** @type {Record<string, number>} */
			const days = {};
			for (let d = from < '1999-01-04' ? '1999-01-04' : from; d <= to && d < '2026-09-26'; ) {
				const day = new Date(`${d}T00:00:00Z`).getUTCDay();
				if (day !== 0 && day !== 6) days[d] = 1.25;
				d = new Date(Date.parse(`${d}T00:00:00Z`) + 86400_000).toISOString().slice(0, 10);
			}
			return new Response(JSON.stringify(ecb(days)));
		};
		return { fetch, asked, most: () => most };
	}
	/** The spans the seed asks for, `<from>..<to>`. @param {URL[]} asked */
	const spansOf = (asked) =>
		asked.map((u) => `${u.searchParams.get('startPeriod')}..${u.searchParams.get('endPeriod')}`);

	test('the ECB seed reads each currency in spans of five years, one request at a time', async () => {
		const path = file();
		const store = createFileRateStore(path, { now: NOW });
		const ecbFake = fakeEcb();
		/** @type {string[]} */
		const seen = [];
		const read = await service({ fetch: ecbFake.fetch, store }).seedEcb({
			currencies: ['USD'],
			progress: (c, days, error, spans) =>
				seen.push(`${c}:${days}:${error ?? ''}:${spans?.missing.length}`)
		});
		assert.deepEqual(spansOf(ecbFake.asked), [
			'1999-01-04..2003-12-31',
			'2004-01-01..2008-12-31',
			'2009-01-01..2013-12-31',
			'2014-01-01..2018-12-31',
			'2019-01-01..2023-12-31',
			'2024-01-01..2026-09-25'
		]);
		assert.equal(ecbFake.most(), 1);
		assert.ok(/** @type {number} */ (read.USD) > 7000, String(read.USD));
		assert.deepEqual(seen, [`USD:${read.USD}::0`]);
		await store.flush();

		// Read by a new bridge: no request, also on a day just after a span's end.
		const quiet = fakeFetch();
		const rates = service({ fetch: quiet.fetch, store: createFileRateStore(path, { now: NOW }) });
		assert.equal((await rates.rate('USD', '1999-01-05')).at, '1999-01-05T00:00:00Z');
		assert.equal((await rates.rate('USD', '2004-01-03')).at, '2004-01-02T00:00:00Z');
		assert.equal((await rates.rate('USD', '2026-09-25')).rate, '0.8');
		assert.deepEqual(quiet.calls, []);
		// Today's rate is never kept: asked.
		await rates.rate('USD', TODAY).catch(() => {});
		assert.equal(quiet.calls.length, 1);
	});

	test('a span refused for the moment is asked again after a wait, then read', async () => {
		const store = createFileRateStore(file(), { now: NOW });
		const ecbFake = fakeEcb({ fail: (_, n) => n === 2 });
		/** @type {number[]} */
		const waited = [];
		const read = await createRateService({
			fetch: ecbFake.fetch,
			now: NOW,
			store,
			delay: async (ms) => void waited.push(ms)
		}).seedEcb({ currencies: ['CHF'] });
		assert.deepEqual(waited, [5000]);
		assert.equal(spansOf(ecbFake.asked)[1], spansOf(ecbFake.asked)[2], 'the same span again');
		assert.ok(typeof read.CHF === 'number' && read.CHF > 7000);
	});

	test('the ECB down: the spans left are not asked; the next run goes on where it stopped', async () => {
		const path = file();
		const store = createFileRateStore(path, { now: NOW });
		// The third span of USD fails every time: the ECB counts as down.
		const down = fakeEcb({ fail: (url) => url.searchParams.get('startPeriod') === '2009-01-01' });
		/** @type {string[]} */
		const seen = [];
		const first = await service({ fetch: down.fetch, store }).seedEcb({
			currencies: ['USD', 'CHF'],
			progress: (c, days, error, spans) =>
				seen.push(`${c}:${days}:${error}:${spans?.missing.map(([a, b]) => `${a}..${b}`).join(',')}`)
		});
		assert.deepEqual(first, { USD: null, CHF: null });
		assert.equal(
			seen[0],
			'USD:null:data-api.ecb.europa.eu: HTTP 503:2009-01-01..2013-12-31,2014-01-01..2018-12-31,2019-01-01..2023-12-31,2024-01-01..2026-09-25'
		);
		assert.match(seen[1], /^CHF:null:.*:1999-01-04\.\.2003-12-31,/);
		// Two spans read, the third asked four times (three retries); CHF not at all.
		assert.equal(down.asked.length, 6);
		assert.ok(down.asked.every((u) => u.pathname.includes('D.USD.')));
		await store.flush();

		// A new run, the ECB back: only what is missing is asked.
		const back = fakeEcb();
		const again = await service({
			fetch: back.fetch,
			store: createFileRateStore(path, { now: NOW })
		}).seedEcb({ currencies: ['USD', 'CHF'] });
		assert.ok(typeof again.USD === 'number' && typeof again.CHF === 'number');
		assert.deepEqual(
			back.asked
				.filter((u) => u.pathname.includes('D.USD.'))
				.map((u) => u.searchParams.get('startPeriod')),
			['2009-01-01', '2014-01-01', '2019-01-01', '2024-01-01']
		);
		assert.equal(back.asked.filter((u) => u.pathname.includes('D.CHF.')).length, 6);
	});

	test('the seed needs a store', async () => {
		await assert.rejects(service({ fetch: fakeFetch().fetch }).seedEcb(), { status: 400 });
	});

	test('the store is bounded per source and per ECB currency', () => {
		const store = createRateStore({ now: NOW, perSource: 3, ecbPerCurrency: 2 });
		for (let d = 1; d <= 5; d++) {
			const day = `2026-09-0${d}`;
			store.put('kraken', 'BTC', 'EUR', day, {
				rate: String(d),
				usdRate: null,
				source: 'kraken',
				at: `${day}T00:00:00Z`
			});
		}
		store.put('coingecko', 'BTC', 'EUR', '2026-09-01', {
			rate: '1',
			usdRate: null,
			source: 'coingecko',
			at: '2026-09-01T00:00:00Z'
		});
		assert.deepEqual(store.size().rates, { kraken: 3, coingecko: 1 });
		assert.equal(store.get('kraken', 'BTC', 'EUR', '2026-09-02'), undefined);
		assert.equal(store.get('kraken', 'BTC', 'EUR', '2026-09-05')?.rate, '5');

		store.putEcb('USD', '2026-08-01', [
			{ date: '2026-08-03', perEur: '1.1' },
			{ date: '2026-08-04', perEur: '1.2' },
			{ date: '2026-08-05', perEur: '1.3' }
		]);
		assert.deepEqual(store.size().ecb, { USD: 2 });
		// The span now starts at the oldest day kept: the day before it is not known.
		assert.equal(store.ecbDay('USD', '2026-08-03', 0), undefined);
		assert.deepEqual(store.ecbDay('USD', '2026-08-05', 0), { date: '2026-08-05', perEur: '1.3' });
	});
});

describe('prices at a moment in the store', () => {
	const value = {
		rate: '310.75',
		usdRate: null,
		source: 'kraken',
		at: '2026-09-25T20:05:12.000Z',
		ref: 'kraken-trade:4242'
	};

	test('kept under the minute once it is over, and read back from JSON', () => {
		const store = createRateStore({ now: NOW });
		assert.equal(store.put('kraken', 'BTC', 'EUR', '2026-09-25T20:05', value), true);
		assert.deepEqual(store.get('kraken', 'BTC', 'EUR', '2026-09-25T20:05'), value);
		const again = createRateStore({ data: store.toJSON(), now: NOW });
		assert.equal(again.damaged, false);
		assert.deepEqual(again.get('kraken', 'BTC', 'EUR', '2026-09-25T20:05'), value);
	});

	test('a minute not over yet, or not a minute, is not kept', () => {
		const store = createRateStore({ now: NOW });
		assert.equal(store.put('kraken', 'BTC', 'EUR', '2026-09-26T10:00', value), false);
		assert.equal(store.put('kraken', 'BTC', 'EUR', '2026-09-26T10:01', value), false);
		assert.equal(store.put('kraken', 'BTC', 'EUR', '2026-09-25T20:05:30', value), false);
		// Today's minutes already over are kept: a trade there no longer changes.
		assert.equal(store.put('kraken', 'BTC', 'EUR', '2026-09-26T09:59', value), true);
	});
});
