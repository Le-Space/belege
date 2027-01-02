// Which booking is the payment an invoice's payment page names. Made-up data.
import { describe, expect, it } from 'vitest';
import { arrivalOf, chainPaymentsOf, namedPayment, paidOnPage } from './chain-payments.js';

const PAID = `0x${'ab'.repeat(32)}`;
const OTHER = `0x${'cd'.repeat(32)}`;
const receipt = { chainPayments: [{ tx: PAID, cents: 119000 }] };
const arrival = {
	source: 'base',
	movement: 'transfer',
	quantity: '1376811594',
	amountCents: 118957,
	currency: 'EUR',
	txRef: PAID
};

describe('the booking a payment page names', () => {
	it('is what came in on an own wallet in that transaction', () => {
		expect(namedPayment(receipt, arrival)).toEqual({ tx: PAID, cents: 119000 });
		expect(paidOnPage(receipt, arrival)).toBe(119000);
		// However the hash is written.
		expect(paidOnPage(receipt, { ...arrival, txRef: 'AB'.repeat(32) })).toBe(119000);
	});

	it('is not another transaction, however close its value', () => {
		expect(namedPayment(receipt, { ...arrival, txRef: OTHER })).toBeNull();
		expect(namedPayment(receipt, { ...arrival, txRef: undefined })).toBeNull();
	});

	it('is not the gas the wallet paid in the same transaction, nor what went out in it', () => {
		const gas = { ...arrival, movement: 'fee', quantity: '-850000000000', amountCents: 0 };
		expect(arrivalOf(gas)).toBe('');
		// Gas worth nothing in cents, and written without its sign.
		expect(arrivalOf({ ...gas, quantity: '850000000000' })).toBe('');
		expect(arrivalOf({ ...arrival, quantity: '-1376811594', amountCents: -118957 })).toBe('');
		expect(arrivalOf({ ...arrival, quantity: '-1376811594', amountCents: 0 })).toBe('');
		expect(arrivalOf({ ...arrival, quantity: undefined, amountCents: -118957 })).toBe('');
	});

	it('is not a booking at a bank or an exchange', () => {
		for (const source of ['hibiscus', 'kraken']) {
			expect(namedPayment(receipt, { ...arrival, source })).toBeNull();
		}
	});

	it('counts with the page’s amount up to 5 % apart, and only in the invoice’s currency', () => {
		const worth = (/** @type {number} */ amountCents) =>
			paidOnPage(receipt, { ...arrival, amountCents });
		expect([worth(113050), worth(124950)]).toEqual([119000, 119000]);
		expect([worth(113049), worth(124951), worth(0)]).toEqual([null, null, null]);
		expect(paidOnPage(receipt, arrival, 'USD')).toBeNull();
	});
});

describe('what a receipt names', () => {
	it('only entries with a transaction and an amount', () => {
		expect(chainPaymentsOf(receipt)).toHaveLength(1);
		for (const chainPayments of [
			undefined,
			'x',
			[null],
			[{ tx: 'made-up-token', cents: 5 }],
			[{ tx: PAID, cents: 0 }],
			[{ tx: PAID, cents: 1.5 }]
		]) {
			expect(chainPaymentsOf({ chainPayments })).toEqual([]);
		}
		expect(chainPaymentsOf(null)).toEqual([]);
	});
});
