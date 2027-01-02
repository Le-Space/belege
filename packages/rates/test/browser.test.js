// SPDX-License-Identifier: AGPL-3.0-or-later
// The day's rate runs the same in Chromium as in Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sameInChromium } from '@le-space/browser-test';

test('rates from every kind of source are the same in Chromium and in Node', async (t) => {
	const r = await sameInChromium(t, new URL('./browser/scenario.js', import.meta.url));
	if (!r) return;
	assert.deepEqual(
		[r.akt.rate, r.akt.source, r.btc.rate, r.btc.source, r.usd.rate, r.rub.rate, r.rub.source],
		['3.5', 'coingecko', '51400.7', 'kraken', '0.8', '0.01', 'cbr']
	);
	assert.deepEqual(
		[r.btcQuarter.rate, r.btcQuarter.at, r.btcQuarter.precision, r.btcQuarter.ref],
		['52000.5', '2026-09-25T20:00:00.000Z', 'time', 'kraken-ohlc:15m']
	);
	assert.deepEqual(
		[Number(r.ethUsd.rate), r.ethUsd.pair, r.ethUsd.via?.fxDay, r.ethUsd.via?.perEur],
		[2000, 'ETHUSD', '2026-08-31', '1.1']
	);
	assert.deepEqual(
		[r.btcTrade.rate, r.btcTrade.at, r.btcTrade.precision, r.btcTrade.ref],
		['31000.5', '2026-03-10T20:05:12.000Z', 'time', 'kraken-trade:77']
	);
	assert.deepEqual(r.usdPerEuro, {
		currency: 'USD',
		perEur: '1.25',
		source: 'ecb',
		at: '2026-08-28T00:00:00Z'
	});
	assert.deepEqual(
		[
			r.closing.BTC.rate,
			r.closing.BTC.basis,
			r.closing.BTC.askedAt,
			r.closing.USDC.rate,
			r.closing.USDC.basis,
			r.closing.USDC.via?.perEur
		],
		['52000.5', 'market', '2026-09-25T20:05:59Z', '0.909090909091', 'peg', '1.1']
	);
	assert.deepEqual(
		[
			r.closingPool.rate,
			r.closingPool.source,
			r.closingPool.at,
			r.closingPool.pool?.quoteRate.rate
		],
		['0.02', 'dex', '2026-12-31T22:59:59Z', '2000']
	);
	assert.deepEqual(r.keys, ['demo-key-for-tests']);
	assert.equal(r.alephEur, '0');
	assert.match(r.pool, /^0x[0-9a-f]{64}$/);
});
