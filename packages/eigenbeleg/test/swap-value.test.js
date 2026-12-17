// SPDX-License-Identifier: AGPL-3.0-or-later
// A swap is valued from one side (#1115 in Belege): its own ratio is the exact rate. Made-up
// addresses and amounts.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
	LIQUID_FIRST,
	SWAP_SOURCE,
	fixedRates,
	localizeSource,
	valueEntries
} from '../src/index.js';
import { XYZ, swapEntries } from './support/token-entries.js';

const byId = async (/** @type {Record<string, string>} */ table) =>
	Object.fromEntries(
		(await valueEntries(swapEntries(), fixedRates(table))).map((v) => [
			v.id.split(':').pop(),
			v.eur
		])
	);

test('the token got for ETH takes the ETH’s value, not its own market rate', async () => {
	// XYZ's own rate (a pool's, say) would make the 2000 XYZ worth 40; the swap says 1500.
	const v = await byId({ ETH: '3000', USDC: '0.92', [XYZ]: '0.02' });
	assert.equal(v['11']?.value, '-1500', 'the ETH side keeps its market value');
	assert.equal(v['12']?.value, '1500');
	assert.equal(v['12']?.rate, '0.75');
	assert.equal(v['12']?.source, `${SWAP_SOURCE} gegen ETH zu fester Testkurs (ETH)`);
	assert.equal(v['12']?.swapFrom, swapEntries()[0].id);
	assert.deepEqual(v['12']?.market, {
		value: '40',
		rate: '0.02',
		source: `fester Testkurs (Token-Vertrag ${XYZ})`
	});
	assert.equal(v['13']?.value, '-3', 'the gas is a booking of its own, at its own rate');
});

test('a token without any rate of its own is valued by the swap', async () => {
	const v = await byId({ ETH: '3000', USDC: '0.92' });
	assert.equal(v['12']?.value, '1500');
	assert.ok(!('market' in (v['12'] ?? {})));
	// Sold for USDC: the USDC side values it; 100 XYZ at 27.6 EUR.
	assert.equal(v['21']?.value, '-27.6');
	assert.equal(v['21']?.rate, '0.276');
	assert.equal(v['22']?.value, '27.6');
});

test('the more liquid side values the swap; neither priced, both stay without value', async () => {
	assert.deepEqual(LIQUID_FIRST.slice(0, 3), ['BTC', 'ETH', 'USDC']);
	const v = await byId({});
	assert.equal(v['11'], null);
	assert.equal(v['12'], null);
});

test('a swap with more than one leg in (a refund) keeps its market values', async () => {
	const v = await byId({ ETH: '3000', [XYZ]: '0.02' });
	assert.equal(v['31']?.value, '-3000');
	assert.equal(v['32']?.value, '60');
	assert.equal(v['32']?.source, `fester Testkurs (Token-Vertrag ${XYZ})`);
	assert.equal(v['33']?.value, '300');
});

test('named in English on an English document', () => {
	assert.equal(
		localizeSource(`${SWAP_SOURCE} gegen ETH zu CoinGecko, Kurs 2026-10-05 00:00 UTC`, 'en'),
		'derived from the swap (no market rate) against ETH at CoinGecko, rate of 2026-10-05 00:00 UTC'
	);
});
