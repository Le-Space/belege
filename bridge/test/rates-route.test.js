// The bridge's /rates route: the token, the checks of asset and day, the
// answer. The rate itself is @le-space/rates (its own tests are there); the
// source is faked, nothing goes to the network.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { NO_RATE, RateError, createRateService } from '@le-space/rates';
import { createBridgeServer } from '../src/server.js';
import { createPairing, hashToken } from '../src/pairing.js';
import { defaultConfig } from '../src/config.js';
import { request } from './support/http.js';

const NOW = () => new Date('2026-09-26T10:00:00Z');

/** @param {Record<string, unknown>} answers prefix → JSON body, or a number for an HTTP status */
function fakeFetch(answers) {
	/** @type {typeof fetch} */
	const f = async (input) => {
		const url = String(input);
		const prefix = Object.keys(answers).find((p) => url.startsWith(p));
		const body = prefix === undefined ? 404 : answers[prefix];
		if (typeof body === 'number') return new Response('{}', { status: body });
		return new Response(JSON.stringify(body), { status: 200 });
	};
	return { fetch: f };
}

const coingecko = (/** @type {number} */ eur, /** @type {number} */ usd) => ({
	market_data: { current_price: { eur, usd } }
});

describe('GET /rates', () => {
	test('needs the token, checks the asset, answers with the rate', async () => {
		const token = 'paired-token-for-the-rates-test';
		const { fetch } = fakeFetch({ 'https://api.coingecko.com/': coingecko(3.5, 4) });
		const bridge = createBridgeServer({
			legacyRoutes: true,
			config: { ...defaultConfig(), appOrigins: [] },
			pairing: createPairing({
				getHashes: () => [{ hash: hashToken(token), createdAt: '2026-09-01T00:00:00Z' }],
				saveHashes: async () => {}
			}),
			hibiscus: null,
			rates: createRateService({ fetch, now: NOW })
		});
		const { port } = await bridge.listen({ port: 0 });
		try {
			const auth = { authorization: `Bearer ${token}` };
			assert.equal((await request(port, '/rates?asset=AKT&date=2026-09-01')).status, 401);
			assert.equal(
				(await request(port, '/rates?asset=akt;rm&date=2026-09-01', { headers: auth })).status,
				400
			);
			const ok = await request(port, '/rates?asset=AKT&date=2026-09-01', { headers: auth });
			assert.equal(ok.status, 200);
			assert.equal(ok.json.rate, '3.5');
			assert.equal(ok.json.source, 'coingecko');
			const bad = await request(port, '/rates?asset=AKT&date=2026-09-01&prefer=binance', {
				headers: auth
			});
			assert.equal(bad.status, 400);
			const future = await request(port, '/rates?asset=AKT&date=2027-01-01', { headers: auth });
			assert.equal(future.status, 400);
		} finally {
			await new Promise((resolve) => bridge.server.close(resolve));
		}
	});

	test('a booking’s moment (`at`) goes through: the price at that minute, with its precision', async () => {
		const token = 'paired-token-for-the-rates-test';
		/** @type {string[]} */
		const asked = [];
		/** @type {typeof fetch} */
		const fetch = async (input) => {
			const url = String(input);
			asked.push(url);
			if (url.startsWith('https://api.kraken.com/0/public/Trades?pair=XBTEUR')) {
				const time = Date.parse('2026-03-10T20:05:12Z') / 1000;
				return new Response(
					JSON.stringify({
						error: [],
						result: { XXBTZEUR: [['310.75', '0.1', time, 'b', 'l', '', 4242]], last: '0' }
					}),
					{ status: 200 }
				);
			}
			return new Response('{}', { status: 404 });
		};
		const bridge = createBridgeServer({
			legacyRoutes: true,
			config: { ...defaultConfig(), appOrigins: [] },
			pairing: createPairing({
				getHashes: () => [{ hash: hashToken(token), createdAt: '2026-09-01T00:00:00Z' }],
				saveHashes: async () => {}
			}),
			hibiscus: null,
			rates: createRateService({ fetch, now: NOW, delay: async () => {} })
		});
		const { port } = await bridge.listen({ port: 0 });
		try {
			const auth = { authorization: `Bearer ${token}` };
			for (const bad of [
				'yesterday',
				'2026-03-10',
				'2026-03-10T20:05:00',
				'2026-03-14T20:05:00Z'
			]) {
				const res = await request(
					port,
					`/rates?asset=BTC&date=2026-03-10&at=${encodeURIComponent(bad)}`,
					{ headers: auth }
				);
				assert.equal(res.status, 400, bad);
			}
			assert.equal(asked.length, 0);
			const ok = await request(
				port,
				`/rates?asset=BTC&date=2026-03-10&at=${encodeURIComponent('2026-03-10T21:05:30+01:00')}`,
				{ headers: auth }
			);
			assert.equal(ok.status, 200);
			assert.deepEqual(
				[ok.json.rate, ok.json.source, ok.json.at, ok.json.ref, ok.json.precision],
				['310.75', 'kraken', '2026-03-10T20:05:12.000Z', 'kraken-trade:4242', 'time']
			);
		} finally {
			await new Promise((resolve) => bridge.server.close(resolve));
		}
	});

	test('a closing rate: a token’s decimals go through without a block, beside the moment', async () => {
		const token = 'paired-token-for-the-rates-test';
		/** @type {any[]} */
		const asked = [];
		const bridge = createBridgeServer({
			legacyRoutes: true,
			config: { ...defaultConfig(), appOrigins: [] },
			pairing: createPairing({
				getHashes: () => [{ hash: hashToken(token), createdAt: '2026-09-01T00:00:00Z' }],
				saveHashes: async () => {}
			}),
			hibiscus: null,
			rates: /** @type {any} */ ({
				rate: async (/** @type {any[]} */ ...args) => {
					asked.push(args);
					throw new RateError('its price did not hold', 502, NO_RATE.poolUnsteady);
				}
			})
		});
		const { port } = await bridge.listen({ port: 0 });
		try {
			const contract = `0x${'5e'.repeat(20)}`;
			const at = '2026-08-31T21:59:59Z';
			const res = await request(
				port,
				`/rates?asset=XYZ&date=2026-08-31&at=${at}&prefer=kraken&contract=${contract}&chain=ethereum&decimals=18`,
				{ headers: { authorization: `Bearer ${token}` } }
			);
			assert.deepEqual(asked, [
				[
					'XYZ',
					'2026-08-31',
					{ prefer: 'kraken', contract, chain: 'ethereum', block: null, decimals: 18, at }
				]
			]);
			assert.deepEqual([res.status, res.json.code], [502, NO_RATE.poolUnsteady]);
		} finally {
			await new Promise((resolve) => bridge.server.close(resolve));
		}
	});

	test('a period of days: the token, the checks, one answer for all days', async () => {
		const token = 'paired-token-for-the-rates-test';
		const at = (/** @type {string} */ d) => Date.parse(`${d}T00:00:00Z`);
		/** @type {string[]} */
		const asked = [];
		/** @type {typeof fetch} */
		const fetch = async (input) => {
			const url = String(input);
			asked.push(url);
			if (!url.includes('/coins/akash-network/market_chart/range')) {
				return new Response('{}', { status: 404 });
			}
			const usd = url.includes('vs_currency=usd');
			return new Response(
				JSON.stringify({
					prices: [
						[at('2026-09-01'), usd ? 4 : 3.5],
						[at('2026-09-03'), usd ? 4.1 : 3.6]
					]
				}),
				{ status: 200 }
			);
		};
		const bridge = createBridgeServer({
			legacyRoutes: true,
			config: { ...defaultConfig(), appOrigins: [] },
			pairing: createPairing({
				getHashes: () => [{ hash: hashToken(token), createdAt: '2026-09-01T00:00:00Z' }],
				saveHashes: async () => {}
			}),
			hibiscus: null,
			rates: createRateService({ fetch, now: NOW })
		});
		const { port } = await bridge.listen({ port: 0 });
		try {
			const auth = { authorization: `Bearer ${token}` };
			const path = '/rates/range?asset=AKT&from=2026-09-01&to=2026-09-03';
			assert.equal((await request(port, path)).status, 401);
			for (const bad of [
				'/rates/range?asset=akt;rm&from=2026-09-01&to=2026-09-03',
				'/rates/range?asset=AKT&from=2026-09-01',
				'/rates/range?asset=AKT&from=2026-09-31&to=2026-10-02',
				'/rates/range?asset=AKT&from=2026-09-03&to=2026-09-01',
				'/rates/range?asset=AKT&from=2026-06-17&to=2026-09-25',
				'/rates/range?asset=AKT&from=2026-09-01&to=2027-01-01',
				'/rates/range?asset=DOGE&from=2026-09-01&to=2026-09-03'
			]) {
				assert.equal((await request(port, bad, { headers: auth })).status, 400, bad);
			}
			assert.equal(asked.length, 0);
			const ok = await request(port, path, { headers: auth });
			assert.equal(ok.status, 200);
			// The 2nd has no rate: left out, not carried.
			assert.deepEqual(
				ok.json.rates.map((/** @type {any} */ r) => [r.date, r.rate, r.usdRate, r.source]),
				[
					['2026-09-01', '3.5', '4', 'coingecko'],
					['2026-09-03', '3.6', '4.1', 'coingecko']
				]
			);
			// CoinGecko twice (EUR, USD), and Kraken's candles once for the day without a point.
			assert.equal(asked.filter((u) => u.includes('api.coingecko.com')).length, 2);
			assert.equal(asked.length, 3);
		} finally {
			await new Promise((resolve) => bridge.server.close(resolve));
		}
	});
});

describe('a rate refused, in the log', () => {
	test('a token nobody prices is not logged per question; an unreachable source is', async () => {
		const token = 'paired-token-for-the-rates-test';
		let down = false;
		/** @type {string[]} */
		const lines = [];
		const bridge = createBridgeServer({
			legacyRoutes: true,
			config: { ...defaultConfig(), appOrigins: [] },
			pairing: createPairing({
				getHashes: () => [{ hash: hashToken(token), createdAt: '2026-09-01T00:00:00Z' }],
				saveHashes: async () => {}
			}),
			hibiscus: null,
			rates: createRateService({
				fetch: async () => new Response('{}', { status: down ? 503 : 404 }),
				now: NOW,
				delay: async () => {}
			}),
			log: (/** @type {string} */ line) => void lines.push(line)
		});
		const { port } = await bridge.listen({ port: 0 });
		try {
			const ask = (/** @type {string} */ digit, /** @type {string} */ date) =>
				request(
					port,
					`/rates?asset=FAKE&date=${date}&chain=polygon&contract=0x${digit.repeat(40)}`,
					{ headers: { authorization: `Bearer ${token}` } }
				);
			for (const date of ['2026-08-01', '2026-08-02']) {
				const none = await ask('1', date);
				assert.equal(none.status, 502);
				assert.equal(none.json.code, 'NO_RATE_SOURCE');
			}
			assert.deepEqual(
				lines.filter((l) => l.includes('/rates')),
				[]
			);
			down = true;
			const out = await ask('2', '2026-08-01');
			assert.equal(out.status, 503);
			assert.equal(out.json.code, null);
			assert.equal(lines.filter((l) => l.includes('source unreachable')).length, 1);
		} finally {
			await new Promise((resolve) => bridge.server.close(resolve));
		}
	});
});
