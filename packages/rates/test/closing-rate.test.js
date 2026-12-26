// SPDX-License-Identifier: AGPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closingRate, closingRates } from '../src/index.js';

const cutoff = { date: '2026-12-31', instant: '2026-12-31T22:59:59Z', timeZone: 'Europe/Berlin' };

/** A made-up rate service that records what it was asked. */
function fake() {
	/** @type {any[]} */
	const asked = [];
	/** @type {import('../src/closing-rate.js').RateFn} */
	const rate = async (asset, date, options = {}) => {
		asked.push([asset, date, options]);
		if (asset === 'USD')
			return { asset, date, rate: '0.85', source: 'ecb', at: '2026-12-31T00:00:00Z' };
		if (asset === 'FIL')
			return {
				asset,
				date,
				rate: '3.21',
				source: 'kraken',
				at: '2026-12-31T22:45:00Z',
				ref: 'kraken-ohlc:15m',
				precision: 'time',
				pair: 'FILEUR'
			};
		throw new Error(`no rate found for ${asset}`);
	};
	return { rate, asked };
}

test('the market rate at the cut-off minute, Kraken first', async () => {
	const { rate, asked } = fake();
	const r = await closingRate(rate, { asset: 'FIL', cutoff });
	assert.deepEqual(asked, [
		['FIL', '2026-12-31', { at: '2026-12-31T22:59:00.000Z', prefer: 'kraken' }]
	]);
	assert.deepEqual(r, {
		asset: 'FIL',
		rate: '3.21',
		basis: 'market',
		source: 'kraken',
		at: '2026-12-31T22:45:00Z',
		askedAt: '2026-12-31T22:59:59Z',
		ref: 'kraken-ohlc:15m',
		pair: 'FILEUR',
		precision: 'time'
	});
});

test('a stablecoin: 1 USD by the ECB rate of the date', async () => {
	const { rate, asked } = fake();
	const r = await closingRate(rate, { asset: 'USDC', cutoff });
	assert.deepEqual(asked, [['USD', '2026-12-31', {}]]);
	assert.equal(r.rate, '0.85');
	assert.equal(r.basis, 'peg');
	assert.equal(r.source, 'ecb');
	assert.deepEqual(r.via, {
		quote: 'USD',
		price: '1',
		perEur: '1.176470588235',
		fxSource: 'ecb',
		fxDay: '2026-12-31'
	});
	// valued at the market instead, when the books say so
	const m = await closingRate(rate, { asset: 'FIL', cutoff, pegged: [] });
	assert.equal(m.basis, 'market');
});

test('a rate set by hand needs a reason, and asks nobody', async () => {
	const { rate, asked } = fake();
	const r = await closingRate(rate, {
		asset: 'FIL',
		cutoff,
		manual: { rate: '3', reason: 'made-up figure of the adviser' }
	});
	assert.deepEqual(asked, []);
	assert.deepEqual(
		[r.rate, r.basis, r.source, r.at, r.reason],
		['3', 'manual', 'manual', '2026-12-31T22:59:59Z', 'made-up figure of the adviser']
	);
	await assert.rejects(
		closingRate(rate, { asset: 'FIL', cutoff, manual: { rate: '3', reason: ' ' } }),
		/reason/
	);
	await assert.rejects(
		closingRate(rate, { asset: 'FIL', cutoff, manual: { rate: '3,5', reason: 'x' } }),
		/decimal/
	);
});

test('several assets: one missing rate does not hide the others', async () => {
	const { rate } = fake();
	const r = await closingRates(rate, {
		assets: ['FIL', 'USDC', 'XYZ', 'FIL'],
		cutoff,
		manual: {}
	});
	assert.deepEqual(Object.keys(r), ['FIL', 'USDC', 'XYZ']);
	assert.equal(/** @type {any} */ (r.FIL).rate, '3.21');
	assert.match(/** @type {any} */ (r.XYZ).error, /no rate found/);
});

test('a token by its contract is asked by its contract', async () => {
	const { rate, asked } = fake();
	await closingRates(rate, {
		assets: ['FIL'],
		cutoff,
		tokens: { FIL: { contract: '0x0000000000000000000000000000000000000001', chain: 'base' } }
	});
	assert.equal(asked[0][2].contract, '0x0000000000000000000000000000000000000001');
	assert.equal(asked[0][2].chain, 'base');
});

test('a cut-off without an instant is refused', async () => {
	const { rate } = fake();
	await assert.rejects(
		closingRate(rate, { asset: 'FIL', cutoff: { date: '2026-12-31', instant: 'x' } }),
		/instant/
	);
});

test('a currency of a bank account: the ECB reference rate of the date (§ 256a HGB)', async () => {
	const asked = /** @type {any[]} */ ([]);
	/** @type {import('../src/closing-rate.js').RateFn} */
	const rate = async (asset, date, options = {}) => {
		asked.push([asset, date, options]);
		// 31.12. a holiday: the last rate before it.
		return { asset, date, rate: '1.0625', source: 'ecb', at: '2026-12-30' };
	};
	const r = await closingRate(rate, { asset: 'CHF', cutoff, reference: true });
	assert.deepEqual(asked, [['CHF', '2026-12-31', {}]]);
	assert.deepEqual(r, {
		asset: 'CHF',
		rate: '1.0625',
		basis: 'reference',
		source: 'ecb',
		at: '2026-12-30',
		askedAt: '2026-12-31T22:59:59Z',
		fxDay: '2026-12-30',
		perEur: '0.941176470588'
	});
});

test('a reference rate after the date is refused, a rate by hand wins', async () => {
	const rate = async () => ({ rate: '0.9', source: 'ecb', at: '2027-01-04' });
	await assert.rejects(
		closingRate(rate, { asset: 'USD', cutoff, reference: true }),
		/after the date/
	);
	const out = await closingRates(rate, {
		assets: ['USD', 'CHF'],
		cutoff,
		reference: ['USD', 'CHF'],
		manual: { CHF: { rate: '1.05', reason: 'Kurs des Steuerberaters' } }
	});
	assert.equal(/** @type {any} */ (out.CHF).basis, 'manual');
	assert.match(/** @type {any} */ (out.USD).error, /after the date/);
});
