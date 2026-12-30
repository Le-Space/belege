// A swap over two transactions, valued from one side (issue #1115). Made-up wallets and amounts.
import { beforeEach, describe, expect, it } from 'vitest';

import { memoryCollection } from '../bank/test-support.js';
import { importTransactions } from '../bank/import.js';
import { setSetting, getSetting } from '../store/settings.js';
import { linkSwap, setSwapValueFrom, unlinkSwap } from '../matching/actions.js';
import { runMatching } from '../matching/engine.js';
import { canRetryRate } from './rate-retry.js';
import { setManualRate } from '../booking/actions.js';
import { valuationText } from '../assets/valuation.js';
import {
	UNLINKED_REASON,
	marketOf,
	swapValuations,
	undoneFields,
	valuingLeg
} from './swap-value.js';

/** Where the made-up rates by hand come from. */
const FROM = { from: 'other', note: 'made up for the test' };

/** 0.5 XMR out, at 150 EUR/XMR from the market: 75,00 EUR. */
const xmrOut = {
	id: 'xmr-out',
	accountId: 'acc-xmr',
	source: 'monero',
	bookedOn: '2026-03-04',
	asset: 'XMR',
	quantity: '-500000000000',
	decimals: 12,
	amountCents: -7500,
	valuation: { rate: '150', currency: 'EUR', source: 'coingecko', at: '2026-03-04T00:00:00Z' }
};
/** 0.0012 BTC in, at 60.000 EUR/BTC: 72,00 EUR. */
const btcIn = {
	id: 'btc-in',
	accountId: 'acc-btc',
	source: 'bitcoin',
	bookedOn: '2026-03-04',
	asset: 'BTC',
	quantity: '120000',
	decimals: 8,
	amountCents: 7200,
	valuation: { rate: '60000', currency: 'EUR', source: 'coingecko', at: '2026-03-04T10:20:00Z' }
};
const PAIR = 'btc-in|xmr-out';

describe('which side values a swap', () => {
	it('the more liquid asset with a market rate; a chosen side; never one without a rate', () => {
		expect(valuingLeg(xmrOut, btcIn)?.id).toBe('btc-in');
		expect(valuingLeg(xmrOut, btcIn, 'xmr-out')?.id).toBe('xmr-out');
		const unpriced = { ...btcIn, amountCents: 0, valuation: null, rateMissing: { reason: 'x' } };
		expect(valuingLeg(xmrOut, unpriced)?.id).toBe('xmr-out');
		expect(valuingLeg(xmrOut, unpriced, 'btc-in')?.id).toBe('xmr-out');
		// Two assets outside the list: what was received.
		const a = { ...xmrOut, asset: 'AAA' };
		const b = { ...btcIn, asset: 'BBB' };
		expect(valuingLeg(a, b)?.id).toBe('btc-in');
	});
});

describe('swapValuations', () => {
	it('gives the other leg the value of the valuing one, its rate derived, its market rate kept', () => {
		const writes = swapValuations([xmrOut, btcIn], [PAIR]);
		expect(writes).toEqual([
			{
				id: 'xmr-out',
				fields: {
					amountCents: -7200,
					valuation: {
						rate: '144',
						currency: 'EUR',
						source: 'swap',
						at: '2026-03-04T10:20:00Z',
						ref: 'btc-in',
						market: xmrOut.valuation
					},
					rateMissing: null
				}
			}
		]);
		const derived = { ...xmrOut, ...writes[0].fields };
		expect(marketOf(derived)?.cents).toBe(-7500);
		// Written once: the next run has nothing to do.
		expect(swapValuations([derived, btcIn], [PAIR])).toEqual([]);
		expect(valuationText(derived)).toContain('aus dem Tausch abgeleitet');
	});

	it('prices a leg that had no rate ("Kurs fehlt")', () => {
		const open = { ...xmrOut, amountCents: 0, valuation: null, rateMissing: { reason: 'no rate' } };
		const [w] = swapValuations([open, btcIn], [PAIR]);
		expect(w.fields).toMatchObject({ amountCents: -7200, rateMissing: null });
		expect(w.fields.valuation.market).toBeUndefined();
		expect(canRetryRate({ ...open, ...w.fields })).toBe(false);
		// Undone, it has no rate again and can be asked for one.
		const back = undoneFields({ ...open, ...w.fields });
		expect(back).toEqual({
			amountCents: 0,
			valuation: null,
			rateMissing: { reason: UNLINKED_REASON }
		});
		expect(canRetryRate({ ...open, ...back })).toBe(true);
	});

	it('leaves a rate by hand, the same asset, the same direction, and fees alone', () => {
		const manual = {
			...xmrOut,
			valuation: { rate: '140', currency: 'EUR', source: 'manual', at: 'x' },
			amountCents: -7000
		};
		expect(swapValuations([manual, btcIn], [PAIR])).toEqual([]);
		expect(swapValuations([{ ...xmrOut, asset: 'BTC' }, btcIn], [PAIR])).toEqual([]);
		expect(swapValuations([{ ...xmrOut, quantity: '500000000000' }, btcIn], [PAIR])).toEqual([]);
	});

	it('undoes a swap valuation whose pair is gone', () => {
		const [w] = swapValuations([xmrOut, btcIn], [PAIR]);
		const derived = { ...xmrOut, ...w.fields };
		expect(swapValuations([derived, btcIn], [])).toEqual([
			{
				id: 'xmr-out',
				fields: { amountCents: -7500, valuation: xmrOut.valuation, rateMissing: null }
			}
		]);
	});

	it('switches the side a person chose', () => {
		const [w] = swapValuations([xmrOut, btcIn], [PAIR]);
		const derived = { ...xmrOut, ...w.fields };
		const writes = swapValuations([derived, btcIn], [PAIR], { [PAIR]: 'xmr-out' });
		expect(writes.map((x) => x.id).sort()).toEqual(['btc-in', 'xmr-out']);
		const btc = writes.find((x) => x.id === 'btc-in')?.fields;
		expect(btc).toMatchObject({
			amountCents: 7500,
			valuation: { source: 'swap', rate: '62500', ref: 'xmr-out', market: btcIn.valuation }
		});
		expect(writes.find((x) => x.id === 'xmr-out')?.fields).toEqual({
			amountCents: -7500,
			valuation: xmrOut.valuation,
			rateMissing: null
		});
	});
});

describe('a linked swap in the books', () => {
	/** @type {any} */
	let store;
	/** @type {Record<string, string>} */
	let acc;
	beforeEach(async () => {
		store = Object.fromEntries(
			['transactions', 'receipts', 'matches', 'questions', 'settings', 'accounts', 'events'].map(
				(n) => [n, memoryCollection(/** @type {any} */ (n)).collection]
			)
		);
		acc = {
			XMR: (await store.accounts.put({ source: 'monero', name: 'Wallet XMR', asset: 'XMR' })).id,
			BTC: (await store.accounts.put({ source: 'bitcoin', name: 'Wallet BTC', asset: 'BTC' })).id
		};
		await setSetting(store.settings, 'matching', {});
	});

	/** @param {Record<string, any>} tx */
	const incoming = (tx) => ({
		sourceId: tx.id,
		date: tx.bookedOn,
		amountCents: tx.amountCents,
		currency: 'EUR',
		counterpartyName: 'example',
		purpose: tx.asset === 'BTC' ? 'Empfangen' : 'Gesendet',
		movement: /** @type {const} */ ('transfer'),
		txRef: `${tx.id}-hash`,
		crypto: {
			asset: tx.asset,
			quantity: tx.quantity,
			decimals: tx.decimals,
			valuation: tx.valuation
		}
	});
	/** @param {Record<string, any>} tx */
	const load = (tx) => {
		const id = acc[tx.asset];
		return importTransactions({
			transactions: store.transactions,
			account: { id, source: tx.source, fingerprintAccount: `${tx.source}:${id}` },
			incoming: [incoming(tx)],
			events: store.events
		});
	};
	const byAsset = async (/** @type {string} */ asset) =>
		(await store.transactions.list()).find((/** @type {any} */ t) => t.asset === asset);

	it('is valued on the matching run, survives a sync, switches side, and goes with the link', async () => {
		await load(xmrOut);
		await load(btcIn);
		const xmr = await byAsset('XMR');
		const btc = await byAsset('BTC');
		await linkSwap(store, xmr.id, btc.id);
		await runMatching({ store });
		expect(await store.transactions.get(xmr.id)).toMatchObject({
			amountCents: -7200,
			valuation: { source: 'swap', rate: '144', ref: btc.id }
		});
		expect(await store.transactions.get(btc.id)).toMatchObject({ amountCents: 7200 });

		// The next sync brings a new market rate: the swap value stays, the market rate is kept inside.
		await load({ ...xmrOut, amountCents: -8000, valuation: { ...xmrOut.valuation, rate: '160' } });
		const synced = await store.transactions.get(xmr.id);
		expect(synced).toMatchObject({
			amountCents: -7200,
			valuation: { source: 'swap', market: { rate: '160' } }
		});

		await setSwapValueFrom(store, xmr.id, btc.id);
		expect((await getSetting(store.settings, 'matching')).swapValueFrom).toEqual({
			[[xmr.id, btc.id].sort().join('|')]: xmr.id
		});
		await runMatching({ store });
		expect(await store.transactions.get(xmr.id)).toMatchObject({
			amountCents: -8000,
			valuation: { source: 'coingecko', rate: '160' }
		});
		expect(await store.transactions.get(btc.id)).toMatchObject({
			amountCents: 8000,
			valuation: { source: 'swap', ref: xmr.id }
		});

		await unlinkSwap(store, xmr.id, btc.id);
		expect((await getSetting(store.settings, 'matching')).swapValueFrom).toEqual({});
		await runMatching({ store });
		expect(await store.transactions.get(btc.id)).toMatchObject({
			amountCents: 7200,
			valuation: { source: 'coingecko', rate: '60000' }
		});
	});

	it('a rate by hand on the derived leg wins', async () => {
		await load(xmrOut);
		await load(btcIn);
		const xmr = await byAsset('XMR');
		const btc = await byAsset('BTC');
		await linkSwap(store, xmr.id, btc.id);
		await runMatching({ store });
		await setManualRate(store, xmr.id, '145', FROM);
		await runMatching({ store });
		expect(await store.transactions.get(xmr.id)).toMatchObject({
			amountCents: -7250,
			valuation: { source: 'manual' }
		});
	});
});
