// Two bookings that look like one swap over a swap service (issue #1115). Made-up wallets and amounts.
import { describe, expect, it } from 'vitest';

import { cleanMatchingSettings } from '../matching/classify.js';
import { SWAP_WINDOW_MS, swapSuggestions, takenIds } from './swap-suggest.js';

const accounts = [
	{ id: 'acc-xmr', source: 'monero', asset: 'XMR' },
	{ id: 'acc-btc', source: 'bitcoin', asset: 'BTC' },
	{ id: 'acc-eth', source: 'ethereum', asset: 'ETH' },
	{ id: 'acc-bank', source: 'camt' }
];
const DEPOSIT = '8BeispielTauschdienstDepositAdresse';

/** 0.5 XMR to the service, 75,00 EUR at its own rate. */
const out = {
	id: 'xmr-out',
	accountId: 'acc-xmr',
	bookedAt: '2026-03-04T10:00:00Z',
	movement: 'transfer',
	asset: 'XMR',
	quantity: '-500000000000',
	amountCents: -7500,
	counterpartyAddress: DEPOSIT
};
/** 0.0012 BTC 20 minutes later, 72,00 EUR. */
const got = {
	id: 'btc-in',
	accountId: 'acc-btc',
	bookedAt: '2026-03-04T10:20:00Z',
	movement: 'transfer',
	asset: 'BTC',
	quantity: '120000',
	amountCents: 7200
};

/** @param {Record<string, any>[]} txs @param {Record<string, any>} [opts] */
const suggest = (txs, opts = {}) => swapSuggestions(txs, { accounts, ...opts });

describe('swapSuggestions', () => {
	it('pairs an outgoing and an incoming leg of two assets on two own wallets, both ways', () => {
		const pairs = suggest([out, got]);
		expect(pairs.get('xmr-out')?.id).toBe('btc-in');
		expect(pairs.get('btc-in')?.id).toBe('xmr-out');
	});

	it('a leg without a rate is no obstacle; a few minutes of clock skew neither', () => {
		const open = { ...out, amountCents: 0, rateMissing: { reason: 'x' } };
		expect(suggest([open, got]).size).toBe(2);
		expect(suggest([out, { ...got, bookedAt: '2026-03-04T09:55:00Z' }]).size).toBe(2);
	});

	it('suggests nothing outside the window, for the same asset, account or direction, or a fee', () => {
		const late = new Date(Date.parse(out.bookedAt) + SWAP_WINDOW_MS + 60_000).toISOString();
		expect(suggest([out, { ...got, bookedAt: late }]).size).toBe(0);
		expect(suggest([out, { ...got, bookedAt: '2026-03-04T09:00:00Z' }]).size).toBe(0);
		expect(suggest([out, { ...got, asset: 'XMR' }]).size).toBe(0);
		expect(suggest([out, { ...got, accountId: 'acc-xmr' }]).size).toBe(0);
		expect(suggest([out, { ...got, quantity: '-120000' }]).size).toBe(0);
		expect(suggest([out, { ...got, movement: 'fee' }]).size).toBe(0);
		// A bank account is no wallet.
		expect(suggest([out, { ...got, accountId: 'acc-bank' }]).size).toBe(0);
		// No time of day: too vague.
		expect(suggest([out, { ...got, bookedAt: undefined }]).size).toBe(0);
	});

	it('values far apart suggest nothing – unless the deposit address was a swap before', () => {
		const far = { ...got, amountCents: 3000 };
		expect(suggest([out, far]).size).toBe(0);
		const before = { ...out, id: 'old-out', bookedAt: '2026-02-01T10:00:00Z' };
		const beforeIn = { ...got, id: 'old-in', bookedAt: '2026-02-01T10:10:00Z' };
		expect(
			suggest([before, beforeIn, out, far], {
				ownSwaps: ['old-in|old-out'],
				taken: new Set(['old-in', 'old-out'])
			}).get('xmr-out')?.id
		).toBe('btc-in');
	});

	it('two possible arrivals, or a pair said to be none, or a leg paired already: nothing', () => {
		const eth = {
			...got,
			id: 'eth-in',
			accountId: 'acc-eth',
			asset: 'ETH',
			quantity: '30000000000000000',
			amountCents: 7400
		};
		expect(suggest([out, got, eth]).size).toBe(0);
		expect(suggest([out, got], { notSwaps: ['btc-in|xmr-out'] }).size).toBe(0);
		expect(suggest([out, got], { taken: new Set(['btc-in']) }).size).toBe(0);
	});
});

describe('takenIds', () => {
	it('every booking in a linked pair, and every booking with a counter-booking', () => {
		const settings = cleanMatchingSettings({
			ownTransfers: ['a|b'],
			ownSwaps: ['c|d'],
			migrations: ['e|f'],
			refundPairs: ['g|h']
		});
		expect([...takenIds(settings, { x: { counterBookingId: 'y' }, z: {} })].sort()).toEqual([
			'a',
			'b',
			'c',
			'd',
			'e',
			'f',
			'g',
			'h',
			'x',
			'y'
		]);
	});
});
