// SPDX-License-Identifier: AGPL-3.0-or-later
// The closing rate of a token no market prices: its Uniswap pool at the last
// block at or before the cut-off. Made-up chain, token, pool and prices.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
	NO_RATE,
	closingRate,
	closingRates,
	createDexRates,
	createRateService,
	createRateStore,
	multiplyRates
} from '../src/index.js';
import { deviationPercent } from '../src/rates.js';
import { KEY, PAIR, TOKEN, blockOf, markets, poolChain } from './browser/pool-chain.js';

const cutoff = { date: '2026-12-31', instant: '2026-12-31T22:59:59Z' };
const BLOCK = blockOf(cutoff.instant);
const token = { asset: 'XYZ', cutoff, contract: TOKEN, chain: 'ethereum', decimals: 18 };

/**
 * @param {{ chain?: ReturnType<typeof poolChain>, fetch?: typeof fetch, key?: string | null, store?: any, now?: string }} [p]
 */
function service({
	chain = poolChain(),
	fetch = markets(),
	key = KEY,
	store = null,
	now = '2027-01-02T12:00:00Z'
} = {}) {
	return createRateService({
		fetch,
		store,
		now: () => new Date(now),
		delay: async () => {},
		dex: createDexRates({ fetch: chain.fetch, alchemyKey: async () => key, delay: async () => {} })
	});
}

/** What a closing rate fails with. @param {Parameters<typeof service>[0]} p @param {any} [ask] */
const refusal = (p, ask = token) =>
	closingRate(service(p).rate, ask).then(
		(r) => assert.fail(`a rate was found: ${r.rate} from ${r.source}`),
		(/** @type {any} */ e) => ({ code: e.code, status: e.status, message: e.message })
	);

const tagsOf = (/** @type {any[]} */ asked) =>
	new Set(asked.filter((b) => b.method === 'eth_call').map((b) => Number(b.params[1])));

describe('a closing rate from a pool', () => {
	test('the last block at or before the cut-off, times ETH at the cut-off minute', async () => {
		const chain = poolChain();
		const r = await closingRate(service({ chain }).rate, token);
		assert.equal(r.rate, '0.02');
		assert.equal(r.basis, 'market');
		assert.equal(r.source, 'dex');
		assert.equal(r.precision, 'block');
		assert.equal(r.at, '2026-12-31T22:59:59Z');
		assert.equal(r.ref, `uniswap-v2:${PAIR}@${BLOCK}`);
		assert.deepEqual(r.pool, {
			chain: 'ethereum',
			contract: TOKEN,
			version: 2,
			id: PAIR,
			block: BLOCK,
			quote: 'ETH',
			price: '0.00001',
			depth: '10',
			quoteRate: {
				rate: '2000',
				source: 'kraken',
				at: '2026-12-31T22:45:00.000Z',
				ref: 'kraken-ohlc:15m',
				pair: 'ETHEUR',
				precision: 'time'
			},
			compared: [BLOCK - 300, BLOCK - 150, BLOCK + 150, BLOCK + 300],
			deviation: '0'
		});
		// What is shown is enough to compute it again.
		assert.equal(multiplyRates(r.pool.price, r.pool.quoteRate.rate), r.rate);
	});

	test('a cut-off between two blocks takes the earlier one; the block is found once', async () => {
		const chain = poolChain();
		const dex = createDexRates({ fetch: chain.fetch, alchemyKey: async () => KEY });
		assert.equal(await dex.blockAt('ethereum', '2026-12-31T22:59:58Z'), BLOCK - 1);
		const before = chain.asked.length;
		assert.ok(before < 30, `${before} requests`);
		assert.equal(await dex.blockAt('ethereum', '2026-12-31T22:59:58Z'), BLOCK - 1);
		assert.equal(chain.asked.length, before);
		assert.equal(await dex.blockAt('ethereum', '2026-11-01T00:00:00Z'), null, 'before the chain');
		assert.equal(await dex.blockAt('polygon', cutoff.instant), null, 'no pools read there');
	});

	test('a contract emptied after the cut-off: every call is at a block around it', async () => {
		const chain = poolChain({ goneFrom: BLOCK + 1000 });
		const r = await closingRate(service({ chain }).rate, token);
		assert.equal(r.rate, '0.02');
		for (const tag of tagsOf(chain.asked)) assert.ok(Math.abs(tag - BLOCK) <= 300, String(tag));
	});

	test('kept in the store with its origin: asked again, nobody is', async () => {
		const store = createRateStore({ now: () => new Date('2027-01-02T12:00:00Z') });
		const first = await closingRate(service({ store }).rate, token);
		const again = createRateStore({ data: JSON.parse(JSON.stringify(store.toJSON())) });
		assert.equal(again.damaged, false);
		const chain = poolChain();
		const r = await closingRate(
			service({ chain, store: again, fetch: markets({ '': 500 }) }).rate,
			token
		);
		assert.deepEqual(r, first);
		assert.equal(chain.asked.length, 0);
	});

	test('a rate by hand, then the market, then the pool', async () => {
		const chain = poolChain();
		const manual = { rate: '0.5', reason: 'made-up figure of the adviser' };
		assert.equal((await closingRate(service({ chain }).rate, { ...token, manual })).rate, '0.5');
		const listed = markets(
			{},
			{
				'/contract/': { id: 'made-up-coin' },
				'/coins/made-up-coin/market_chart/range': {
					prices: [[Date.parse('2026-12-31T23:00:00Z'), 0.03]]
				}
			}
		);
		const r = await closingRate(service({ chain, fetch: listed }).rate, token);
		assert.deepEqual([r.rate, r.source], ['0.03', 'coingecko']);
		assert.equal(chain.asked.length, 0);
	});
});

describe('no closing rate from a pool', () => {
	test('no pool, or none deep enough', async () => {
		const none = await refusal({ chain: poolChain({ pair: () => null }) });
		assert.deepEqual([none.code, none.status], [NO_RATE.atBlock, 502]);
		// 1 ETH = 2,000 EUR on the quote side.
		const thin = await refusal({ chain: poolChain({ pair: () => ({ eth: 1, tokens: 1e5 }) }) });
		assert.equal(thin.code, NO_RATE.atBlock);
	});

	test('a price that did not hold: bent at the block, or a pool only there for a moment', async () => {
		const bent = await refusal({
			chain: poolChain({ pair: (n) => ({ eth: n === BLOCK ? 20 : 10, tokens: 1_000_000 }) })
		});
		assert.deepEqual([bent.code, bent.status], [NO_RATE.poolUnsteady, 502]);
		assert.match(bent.message, /up to 50 %/);
		const lent = await refusal({
			chain: poolChain({
				pair: (n) => (n === BLOCK ? { eth: 10, tokens: 1e6 } : { eth: 0.1, tokens: 1e4 })
			})
		});
		assert.equal(lent.code, NO_RATE.poolUnsteady);
		const fresh = await refusal({
			chain: poolChain({ pair: (n) => (n > BLOCK - 200 ? { eth: 10, tokens: 1e6 } : null) })
		});
		assert.equal(fresh.code, NO_RATE.poolUnsteady);
		// A few percent are a market's own.
		const calm = await closingRate(
			service({
				chain: poolChain({ pair: (n) => ({ eth: n > BLOCK ? 10.5 : 10, tokens: 1e6 }) })
			}).rate,
			token
		);
		assert.equal(calm.pool?.deviation, '5');
	});

	test('the distance is the farthest one, rounded up', () => {
		assert.equal(deviationPercent('1', ['1.02', '0.95']), 5);
		assert.equal(deviationPercent('3', ['3.1']), 3.34);
		assert.equal(deviationPercent('1', ['1', null]), null);
	});

	test('a source not reached, or refusing, is never replaced by the pool', async () => {
		for (const [status, expected] of /** @type {const} */ ([
			[500, 503],
			[429, 503],
			[401, 502]
		])) {
			const chain = poolChain();
			const r = await refusal({ chain, fetch: markets({ '/contract/': status }) });
			assert.deepEqual([r.code ?? null, r.status], [null, expected], `contract ${status}`);
			assert.equal(chain.asked.length, 0);
			// CoinGecko knows the token, and its price is what it does not give.
			const known = markets(
				{ '/coins/made-up-coin': status },
				{ '/contract/': { id: 'made-up-coin' } }
			);
			const p = await refusal({ chain, fetch: known });
			assert.deepEqual([p.code ?? null, p.status], [null, expected], `price ${status}`);
			assert.equal(chain.asked.length, 0);
		}
	});

	test('the node not reached, blocks not final yet, no euro rate for ETH: ask again', async () => {
		const down = await refusal({
			chain: poolChain({ fail: () => new Response('{}', { status: 500 }) })
		});
		assert.deepEqual([down.code ?? null, down.status], [null, 503]);
		assert.doesNotMatch(down.message, new RegExp(KEY));
		const early = await refusal({ chain: poolChain({ now: '2026-12-31T23:30:00Z' }) });
		assert.equal(early.status, 503);
		assert.match(early.message, /not final yet/);
		const unweighed = await refusal({ fetch: markets({ kraken: 500, '/coins/ethereum/': 500 }) });
		assert.deepEqual([unweighed.code ?? null, unweighed.status], [null, 503]);
	});

	test('"too many requests" is asked again', async () => {
		let refused = 0;
		const chain = poolChain({
			fail: () => (refused++ < 2 ? new Response('{}', { status: 429 }) : null)
		});
		assert.equal((await closingRate(service({ chain }).rate, token)).rate, '0.02');
	});

	test('without a key it says that a pool price would need one; other chains have none', async () => {
		const r = await closingRates(service({ key: null }).rate, {
			assets: ['XYZ'],
			cutoff,
			tokens: { XYZ: token }
		});
		assert.equal(/** @type {any} */ (r.XYZ).code, NO_RATE.poolKey);
		assert.match(/** @type {any} */ (r.XYZ).error, /Alchemy key/);
		const polygon = await refusal({}, { ...token, chain: 'polygon' });
		assert.equal(polygon.code, NO_RATE.source);
	});

	test('a booking is asked by its block, and never gets the pool of its moment', async () => {
		const chain = poolChain();
		const at = { at: cutoff.instant, contract: TOKEN, chain: 'ethereum' };
		await assert.rejects(service({ chain }).rate('XYZ', cutoff.date, at));
		assert.equal(chain.asked.length, 0);
		// Its quote is the day's rate, as before.
		const day = { '/coins/ethereum/history': { market_data: { current_price: { eur: 2100 } } } };
		const r = await service({ chain, fetch: markets({}, day) }).rate('XYZ', cutoff.date, {
			...at,
			block: BLOCK - 5,
			decimals: 18
		});
		assert.equal(r.ref, `uniswap-v2:${PAIR}@${BLOCK - 5}`);
		assert.equal(r.pool, undefined);
	});
});
