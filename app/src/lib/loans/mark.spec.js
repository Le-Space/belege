// Marking a booking as a lender's loan (#1258): on any account, kept on the
// booking, the lender in the sealed `loans` setting. Names and amounts are
// made up.
import { beforeEach, describe, expect, it } from 'vitest';

import { memoryCollection } from '../bank/test-support.js';
import { classifyTransaction } from '../matching/classify.js';
import { buildMatchingContext } from '../matching/context.js';
import { getSetting } from '../store/settings.js';
import { cleanLoanSettings } from './lenders.js';
import { markLoan, markLoanOfNewLender, mayMarkLoan, unmarkLoan } from './mark.js';

/** @type {any} */
let store;
beforeEach(() => {
	store = Object.fromEntries(
		['accounts', 'transactions', 'events', 'settings'].map((name) => [
			name,
			memoryCollection(/** @type {any} */ (name)).collection
		])
	);
});

/** @param {Record<string, any>} fields */
const booking = (fields) =>
	store.transactions.put({
		accountId: 'bank',
		bookedOn: '2026-03-10',
		currency: 'EUR',
		counterparty: 'Erika Mustermann',
		purpose: '',
		...fields
	});

/** @param {Record<string, any>} tx */
async function classified(tx) {
	const ctx = await buildMatchingContext({
		accounts: [],
		transactions: [tx],
		settings: null,
		loans: await getSetting(store.settings, 'loans')
	});
	return classifyTransaction(tx, ctx);
}

describe('markLoan', () => {
	it('a new lender by name, then the booking is a loan of theirs', async () => {
		const tx = await booking({ amountCents: 150000, noReceipt: { reason: 'x' } });
		expect(await classified(tx)).toBeNull();
		const lenderId = await markLoanOfNewLender(store, tx.id, 'Erika Mustermann');
		const { lenders } = cleanLoanSettings(await getSetting(store.settings, 'loans'));
		expect(lenders).toEqual([
			{
				id: lenderId,
				number: 1,
				name: 'Erika Mustermann',
				ibans: [],
				addresses: [],
				rates: [],
				dayCount: 'act/act'
			}
		]);
		const marked = await store.transactions.get(tx.id);
		expect(marked.loan.lenderId).toBe(lenderId);
		expect(marked.noReceipt).toBeNull();
		expect(await classified(marked)).toEqual({
			kind: 'loan',
			via: 'manual',
			lenderId,
			lender: 'Erika Mustermann'
		});
		const events = await store.events.list();
		expect(events.map((/** @type {any} */ e) => e.action)).toContain('loan-mark');
	});

	it('a wallet booking in crypto and a repayment are marked the same way', async () => {
		const first = await booking({ amountCents: 150000 });
		const lenderId = await markLoanOfNewLender(store, first.id, 'Erika Mustermann');
		const xmr = await booking({
			accountId: 'wallet',
			source: 'monero',
			asset: 'XMR',
			quantity: '2000000000000',
			decimals: 12,
			amountCents: 60000,
			movement: 'transfer',
			counterparty: ''
		});
		await markLoan(store, xmr.id, lenderId);
		expect((await classified(await store.transactions.get(xmr.id)))?.kind).toBe('loan');
		const { lenders } = cleanLoanSettings(await getSetting(store.settings, 'loans'));
		expect(lenders).toHaveLength(1);
	});

	it('money out marked as a payment of interest; money in stays a payout', async () => {
		const first = await booking({ amountCents: 150000 });
		const lenderId = await markLoanOfNewLender(store, first.id, 'Erika Mustermann');
		const paid = await booking({ amountCents: -2406, purpose: 'wie besprochen' });
		await markLoan(store, paid.id, lenderId, { interest: true });
		expect((await store.transactions.get(paid.id)).loan.part).toBe('interest');
		expect(await classified(await store.transactions.get(paid.id))).toMatchObject({
			kind: 'loan',
			via: 'manual',
			lenderId,
			part: 'interest'
		});
		// Money in cannot pay interest to the lender.
		await markLoan(store, first.id, lenderId, { interest: true });
		expect((await store.transactions.get(first.id)).loan.part).toBeUndefined();
	});

	it('a payment marked with its interest part; a part that cannot be is refused', async () => {
		const first = await booking({ amountCents: 150000 });
		const lenderId = await markLoanOfNewLender(store, first.id, 'Erika Mustermann');
		const paid = await booking({ amountCents: -102406, purpose: 'wie besprochen' });
		await markLoan(store, paid.id, lenderId, { interestCents: 2406 });
		expect((await store.transactions.get(paid.id)).loan).toMatchObject({
			lenderId,
			interestCents: 2406
		});
		expect(await classified(await store.transactions.get(paid.id))).toMatchObject({
			kind: 'loan',
			via: 'manual',
			interestCents: 2406
		});
		await expect(markLoan(store, paid.id, lenderId, { interestCents: 102406 })).rejects.toThrow();
		await expect(markLoan(store, first.id, lenderId, { interestCents: 100 })).rejects.toThrow();
	});

	it('refuses an unknown lender, a fee and a private payment', async () => {
		const tx = await booking({ amountCents: -100000 });
		await expect(markLoan(store, tx.id, 'nobody')).rejects.toThrow();
		expect(mayMarkLoan({ amountCents: -12, movement: 'fee' })).toBe(false);
		expect(mayMarkLoan({ amountCents: -1200, privateMistake: { note: 'x' } })).toBe(false);
		expect(mayMarkLoan({ amountCents: 0 })).toBe(false);
		expect(mayMarkLoan({ amountCents: 0, quantity: '5' })).toBe(true);
	});

	it('"Kein Darlehen" lets the booking go; the lender stays', async () => {
		const tx = await booking({ amountCents: -100000 });
		await markLoanOfNewLender(store, tx.id, 'Erika Mustermann');
		await unmarkLoan(store, tx.id);
		const back = await store.transactions.get(tx.id);
		expect(back.loan).toBeNull();
		expect(await classified(back)).toBeNull();
		expect(cleanLoanSettings(await getSetting(store.settings, 'loans')).lenders).toHaveLength(1);
	});
});
