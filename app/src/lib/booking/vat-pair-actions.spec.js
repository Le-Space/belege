// Confirm, lift and dismiss a fee and its VAT line (#927). Made-up amounts.
import { beforeEach, describe, expect, it } from 'vitest';

import { memoryCollection } from '../bank/test-support.js';
import { defaultDatevSettings } from './settings.js';
import { findVatPairs, vatPairPlan } from './vat-pair.js';
import { confirmVatPair, dismissVatPair, liftVatPair } from './vat-pair-actions.js';

/** @type {any} */
let store;
/** @type {string} */
let FEE;
/** @type {string} */
let VAT;
beforeEach(async () => {
	store = Object.fromEntries(
		['transactions', 'settings', 'events'].map((name) => [
			name,
			memoryCollection(/** @type {any} */ (name)).collection
		])
	);
	const base = { accountId: 'ACC-A', bookedOn: '2026-10-31', currency: 'EUR' };
	FEE = (await store.transactions.put({ ...base, amountCents: -1234, purpose: 'Abschluss' })).id;
	VAT = (
		await store.transactions.put({
			...base,
			amountCents: -234,
			purpose: '19 % Umsatzsteuer auf EUR 12,34'
		})
	).id;
});

const pairNow = async () => findVatPairs(await store.transactions.list()).get(FEE);

describe('a fee and its VAT line', () => {
	it('confirmed with one click: both bookings, each naming the other', async () => {
		const pair = /** @type {any} */ (await pairNow());
		const [gross] = vatPairPlan(pair, { settings: defaultDatevSettings(), feeAccount: '4970' });
		await confirmVatPair(store, pair, gross, { now: () => new Date('2026-11-01T10:00:00Z') });
		const fee = await store.transactions.get(FEE);
		const vat = await store.transactions.get(VAT);
		expect(fee.booking).toMatchObject({
			account: '4970',
			taxKey: '9',
			vatPair: { with: VAT, role: 'fee', rate: 19, mode: 'gross' }
		});
		expect(vat.booking.vatPair).toMatchObject({ with: FEE, role: 'tax' });
		expect((await pairNow())?.state).toBe('confirmed');
		const events = await store.events.list();
		expect(events.map((/** @type {any} */ e) => e.action)).toContain('vat-pair-confirmed');
	});

	it('lifted: two plain bookings without an account; the rule may suggest them again', async () => {
		const pair = /** @type {any} */ (await pairNow());
		const [, separate] = vatPairPlan(pair, { settings: defaultDatevSettings() });
		await confirmVatPair(store, pair, separate);
		await liftVatPair(store, /** @type {any} */ (await pairNow()));
		expect((await store.transactions.get(FEE)).booking).toBeNull();
		expect((await store.transactions.get(VAT)).booking).toBeNull();
		expect((await pairNow())?.state).toBe('suggested');
	});

	it('dismissed: not suggested again', async () => {
		await dismissVatPair(store, /** @type {any} */ (await pairNow()));
		expect(await pairNow()).toBeUndefined();
		expect((await store.transactions.get(VAT)).vatPairDismissed).toEqual([FEE]);
	});
});
