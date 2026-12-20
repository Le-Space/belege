import { describe, expect, it } from 'vitest';
import { memoryCollection } from '../bank/test-support.js';
import {
	incomingToCheck,
	isIncoming,
	paidVia,
	rememberInvoiceRequest,
	setIncomeKind
} from './invoice-afterwards.js';
import { INCOME_KINDS, eigenbelegReason } from './self-receipt.js';

/** A made-up incoming payment of 4.2 AKT, valued at 12,34 €. */
const akt = {
	id: 'tx-1',
	source: 'akash',
	bookedOn: '2026-10-18',
	amountCents: 1234,
	asset: 'AKT',
	quantity: '4200000',
	decimals: 6
};
const bank = { id: 'tx-2', source: 'hibiscus', bookedOn: '2026-10-18', amountCents: 11900 };

describe('the kinds of income', () => {
	it('offer a service of ours first; it has no Eigenbeleg reason of its own', () => {
		expect(INCOME_KINDS).toEqual(['service', 'prize', 'grant', 'donation', 'other']);
		expect(eigenbelegReason(akt, 'service')).toBe(eigenbelegReason(akt, 'other'));
	});
});

describe('incoming payments that may lack our invoice', () => {
	const receipts = new Map([
		['r-eb', { id: 'r-eb', source: 'eigenbeleg' }],
		['r-up', { id: 'r-up', source: 'upload' }]
	]);
	const books = {
		covered: (/** @type {any} */ tx) => Boolean(tx.receiptId || tx.noReceipt),
		receiptOf: (/** @type {string} */ id) => receipts.get(id)
	};

	it('without a receipt, or with an Eigenbeleg in its place', () => {
		expect(incomingToCheck(bank, books)).toBe('none');
		expect(incomingToCheck({ ...akt, receiptId: 'r-eb' }, books)).toBe('eigenbeleg');
	});

	it('not money going out, a real receipt, or a booking explained otherwise', () => {
		expect(isIncoming({ ...bank, amountCents: -11900 })).toBe(false);
		expect(incomingToCheck({ ...bank, amountCents: -11900 }, books)).toBeNull();
		expect(incomingToCheck({ ...bank, receiptId: 'r-up' }, books)).toBeNull();
		expect(incomingToCheck({ ...bank, noReceipt: { reason: 'x' } }, books)).toBeNull();
	});
});

describe('the invoice asked for afterwards', () => {
	it('says how it was paid: the coin and its chain, or a bank transfer', () => {
		expect(paidVia(akt)).toMatch(/^AKT \(.+\)$/);
		expect(paidVia(bank)).toBe('Überweisung');
	});

	it('keeps the kind of income and the draft on the booking', async () => {
		const transactions = /** @type {any} */ (memoryCollection('transactions').collection);
		const store = { transactions };
		const tx = await transactions.put({ ...bank, id: undefined });
		await setIncomeKind(store, tx.id, 'grant');
		expect((await transactions.get(tx.id)).incomeKind).toBe('grant');
		await expect(setIncomeKind(store, tx.id, /** @type {any} */ ('salary'))).rejects.toThrow();

		const first = new Date('2026-11-02T09:00:00Z');
		await rememberInvoiceRequest(store, tx.id, { documentId: 'doc-9' }, first);
		expect(await transactions.get(tx.id)).toMatchObject({
			incomeKind: 'service',
			invoiceRequest: { documentId: 'doc-9', requestedAt: first.toISOString() }
		});
		// Asked again (the same draft): the first moment stays.
		await rememberInvoiceRequest(store, tx.id, { documentId: 'doc-9' }, new Date());
		expect((await transactions.get(tx.id)).invoiceRequest.requestedAt).toBe(first.toISOString());
		await expect(rememberInvoiceRequest(store, tx.id, /** @type {any} */ ({}))).rejects.toThrow();
	});
});
