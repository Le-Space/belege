// SPDX-License-Identifier: AGPL-3.0-or-later
// What an amount costs in an asset (src/quote.js), and the BTC/USD rate it can be made at
// (src/btc-quote.js). Rates and amounts are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
	KRAKEN_TICKER,
	QUOTE_RETRY_SECONDS,
	QUOTE_SECONDS,
	createBtcQuote
} from '../src/btc-quote.js';
import { createQuote, quoteHolds, satsFor, unitsFor } from '../src/quote.js';

const START = new Date('2026-11-06T10:00:00Z');

test('euro cents in the smallest unit of the asset the payer chose, rounded up', () => {
	// 11.90 EUR in bitcoin at 90,000 EUR: 13,222.2 satoshis
	assert.equal(unitsFor({ cents: 1190, rate: '90000', decimals: 8 }), 13_223n);
	// … in USDC at 0.92 EUR: 12.934782… USDC
	assert.equal(unitsFor({ cents: 1190, rate: '0.92', decimals: 6 }), 12_934_783n);
	// … in USDFC, the same dollars with 18 decimals
	assert.equal(unitsFor({ cents: 1190, rate: '0.92', decimals: 18 }), 12_934782608695652174n);
	// … in DOI, a coin worth cents
	assert.equal(unitsFor({ cents: 1190, rate: '0.04', decimals: 8 }), 29_750_000_000n);
	// a whole number stays it, a hair above goes up
	assert.equal(unitsFor({ cents: 100, rate: '100000', decimals: 8 }), 1000n);
	assert.equal(unitsFor({ cents: 100, rate: '99999.99', decimals: 8 }), 1001n);
	// never nothing
	assert.equal(unitsFor({ cents: 1, rate: '90000', decimals: 0 }), 1n);
	// cents as a bigint, or a decimal of the currency: the same amount
	assert.equal(unitsFor({ cents: 1190n, rate: '0.92', decimals: 6 }), 12_934_783n);
	assert.equal(unitsFor({ amount: '11.90', rate: '0.92', decimals: 6 }), 12_934_783n);
	assert.equal(unitsFor({ amount: '11.9', rate: '0.920', decimals: 6 }), 12_934_783n);
});

test('the result is the least that covers the amount, for any amount and rate', () => {
	// a small generator of its own, so a failure can be repeated
	let seed = 20261231;
	const next = (/** @type {number} */ n) => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed % n;
	};
	for (let i = 0; i < 3000; i += 1) {
		const cents = 1 + next(5_000_000);
		const places = next(9);
		const digits = 1 + next(900_000_000);
		const s = String(digits).padStart(places + 1, '0');
		const rate = places ? `${s.slice(0, -places)}.${s.slice(-places)}` : s;
		const decimals = [6, 8, 18][next(3)];
		const units = unitsFor({ cents, rate, decimals });
		// units × rate ≥ amount > (units − 1) × rate, in integers
		const owed = BigInt(cents) * 10n ** BigInt(places + decimals);
		const price = BigInt(digits) * 100n;
		assert.ok(units * price >= owed, `${cents} at ${rate}`);
		assert.ok((units - 1n) * price < owed, `${cents} at ${rate}`);
	}
});

test('what is no amount and no rate is refused, never guessed', () => {
	const ok = { cents: 100, rate: '1', decimals: 6 };
	for (const bad of [
		{ cents: 1.5 },
		{ cents: 0 },
		{ cents: -1 },
		{ cents: Number.NaN },
		{ cents: 2 ** 53 },
		{ cents: '100' },
		{ cents: undefined },
		{ amount: '1' },
		{ cents: undefined, amount: '1,50' },
		{ cents: undefined, amount: '-1' },
		{ cents: undefined, amount: '0.00' },
		{ cents: undefined, amount: 1.5 },
		{ rate: '0' },
		{ rate: '9e4' },
		{ rate: ' 1' },
		{ rate: '' },
		{ rate: 90000 },
		{ decimals: 1.5 },
		{ decimals: -1 },
		{ decimals: undefined }
	])
		assert.throws(
			() => unitsFor(/** @type {any} */ ({ ...ok, ...bad })),
			/cents|amount|rate|decimals/,
			JSON.stringify(bad)
		);
});

test('a quote keeps its rate, source and time, and holds until its end', () => {
	const clock = { now: START };
	const now = () => clock.now;
	const quote = createQuote({
		cents: 1190,
		rate: '0.92',
		decimals: 6,
		validSeconds: 900,
		source: 'made up',
		now
	});
	assert.deepEqual(quote, {
		units: 12_934_783n,
		rate: '0.92',
		source: 'made up',
		at: '2026-11-06T10:00:00.000Z',
		validUntil: '2026-11-06T10:15:00.000Z'
	});
	const later = (/** @type {number} */ s) => (clock.now = new Date(START.getTime() + s * 1000));
	assert.equal(quoteHolds(quote, { now }), true);
	later(900);
	assert.equal(quoteHolds(quote, { now }), true, 'up to and at its end');
	later(901);
	assert.equal(quoteHolds(quote, { now }), false);
	assert.equal(quoteHolds(quote, { now, graceSeconds: 60 }), true);
	later(961);
	assert.equal(quoteHolds(quote, { now, graceSeconds: 60 }), false);
	// stored and read back; a record without a time holds nothing
	const { units, ...rest } = quote;
	const back = JSON.parse(JSON.stringify({ ...rest, units: units.toString() }));
	assert.equal(quoteHolds(back, { now: () => START }), true);
	assert.equal(quoteHolds(/** @type {any} */ ({}), { now }), false);
	assert.throws(
		() => createQuote({ cents: 1, rate: '1', decimals: 6, validSeconds: 0 }),
		/whole number of seconds/
	);
});

test('a USD price in satoshis: exact, rounded up, never below one', () => {
	assert.equal(satsFor('$0.005', '90000'), 6n);
	assert.equal(satsFor('$0.10', '90000'), 112n);
	assert.equal(satsFor('$0.105', '90000'), 117n);
	assert.equal(satsFor('$1.20', '90000'), 1334n);
	assert.equal(satsFor('$1', '100000'), 1000n);
	assert.equal(satsFor('$1', '99999.99'), 1001n);
	assert.equal(satsFor('$0.000001', '9000000'), 1n);
	assert.equal(satsFor('$0.005', '90000.12345678'), 6n);
	for (const [price, rate] of [
		['0.005', '90000'],
		['$0.005', '0'],
		['$0.005', '-1'],
		['$0.005', '9e4'],
		['$0', '90000'],
		['$0.0000001', '90000']
	])
		assert.throws(() => satsFor(price, rate), /price|rate/, `${price} ${rate}`);
});

test("the live rate: Kraken's last trade, kept 60 seconds at most, and none rather than a guess", async () => {
	const clock = { now: START };
	const later = (/** @type {number} */ s) => (clock.now = new Date(clock.now.getTime() + s * 1000));
	const last = (/** @type {unknown} */ price) =>
		Response.json({ error: [], result: { XXBTZUSD: { c: [price, '0.01'] } } });
	let answer = () => last('90000.50000');
	/** @type {string[]} */
	const urls = [];
	/** @type {string[]} */
	const lines = [];
	const quote = createBtcQuote({
		now: () => clock.now,
		log: (l) => lines.push(l),
		fetch: /** @type {any} */ (async (/** @type {string} */ url) => (urls.push(url), answer()))
	});
	const rate = {
		usdPerBtc: '90000.5',
		at: START.toISOString(),
		source: 'Kraken, XBT/USD, last trade'
	};
	assert.deepEqual(await quote.rate(), rate);
	// asked together or again within the minute: one read
	await Promise.all([quote.rate(), quote.rate()]);
	later(QUOTE_SECONDS - 1);
	assert.deepEqual(await quote.rate(), rate);
	assert.deepEqual(urls, [KRAKEN_TICKER]);
	// after a minute it is read anew; an old rate is never used past it, and a failure is not hammered on
	later(1);
	answer = () => new Response('busy', { status: 503 });
	assert.equal(await quote.rate(), null);
	assert.equal(await quote.rate(), null);
	assert.equal(urls.length, 2);
	assert.match(lines[0], /^2026-11-06T10:01:00\.000Z BTC\/USD rate not read: HTTP 503$/);
	// what is no rate is none: an error from Kraken, a rate out of this world, a number, a page
	for (const bad of [
		() => Response.json({ error: ['EGeneral:Internal error'], result: {} }),
		() => last('3.5'),
		() => last(90000),
		() => new Response('<html>')
	]) {
		later(QUOTE_RETRY_SECONDS);
		answer = bad;
		assert.equal(await quote.rate(), null);
	}
	later(QUOTE_RETRY_SECONDS);
	answer = () => last('91000');
	assert.equal((await quote.rate())?.usdPerBtc, '91000');
	// another address that answers like it
	const own = createBtcQuote({
		url: 'https://rates.example.org/ticker',
		fetch: /** @type {any} */ (async (/** @type {string} */ url) => (urls.push(url), last('90000')))
	});
	assert.equal((await own.rate())?.usdPerBtc, '90000');
	assert.equal(urls.at(-1), 'https://rates.example.org/ticker');
});
