// An invoice that comes before its payment, its advice, and the number the
// payment's purpose names (#934). All names, numbers and amounts made up.
import { describe, expect, it } from 'vitest';

import { receipt, tx } from './fixtures.js';
import {
	adviceInvoice,
	advicesOf,
	isAdvice,
	namesInvoice,
	purposeFindings,
	purposeInvoiceRefs
} from './invoice-refs.js';
import { txAlias } from './partners.js';
import { assign, receiptFacts, scorePair, txFacts } from './score.js';

const VENDOR = 'Wolkenfabrik Hosting GmbH';

/**
 * The monthly subscription of the issue: the invoice of one month is paid by
 * the direct debit of the next, and an advice comes between.
 */
function month() {
	const inv1001 = receipt({
		vendor: VENDOR,
		invoice_number: 'RE-1001',
		invoice_date: '2026-09-16',
		due_or_debit_date: '2026-10-15',
		gross: 12.34,
		payment: 'direct_debit'
	});
	const advice1001 = receipt({
		document_type: 'direct_debit_notice',
		vendor: VENDOR,
		invoice_number: 'RE-1001',
		invoice_date: '2026-10-15',
		due_or_debit_date: '2026-10-15',
		gross: 12.34
	});
	const inv1002 = receipt({
		vendor: VENDOR,
		invoice_number: 'RE-1002',
		invoice_date: '2026-10-16',
		due_or_debit_date: '2026-11-15',
		gross: 12.84,
		payment: 'direct_debit'
	});
	const advice1002 = receipt({
		document_type: 'direct_debit_notice',
		vendor: VENDOR,
		invoice_number: 'RE-1002',
		invoice_date: '2026-11-12',
		due_or_debit_date: '2026-11-15',
		gross: 12.84
	});
	const debitOct = tx({
		bookedOn: '2026-10-22',
		amountCents: -1234,
		counterparty: VENDOR,
		purpose: 'Mandat M-0001 Rechnung RE-1001 Betrag 12,34'
	});
	const debitNov = tx({
		bookedOn: '2026-11-20',
		amountCents: -1284,
		counterparty: VENDOR,
		purpose: 'Mandat M-0001 Rechnung RE-1002 Betrag 12,84'
	});
	return { inv1001, advice1001, inv1002, advice1002, debitOct, debitNov };
}

/**
 * @param {any[]} receipts
 * @param {any[]} txs
 * @param {Map<string, string[]>} [learnedVendors]
 */
const run = (receipts, txs, learnedVendors) =>
	assign({
		receipts: receipts.map((r) => /** @type {any} */ (receiptFacts(r))),
		transactions: txs.map((t) => txFacts(t, { learnedVendors }))
	});

describe('purposeInvoiceRefs', () => {
	it('reads the invoice numbers a purpose names, as banks and vendors write them', () => {
		expect(purposeInvoiceRefs('Mandat M-0001 Rechnung Nr. RE-2026-1001 Betrag 12,34')).toEqual([
			're20261001'
		]);
		expect(purposeInvoiceRefs('Invoice no. INV-0042')).toEqual(['inv0042']);
		expect(purposeInvoiceRefs('RG-Nr: 4711 und Re.Nr. 4712')).toEqual(['4711', '4712']);
		expect(purposeInvoiceRefs('SVWZ+RE 4711/26 Kunde 99')).toEqual(['471126']);
	});

	it('names nothing where there is no number: a date, a word, a reference of another kind', () => {
		expect(purposeInvoiceRefs('Ihre Rechnung vom 01.10.2026')).toEqual([]);
		expect(purposeInvoiceRefs('Rechnungsdatum 2026 Ref.2026 Store 1234')).toEqual([]);
		expect(purposeInvoiceRefs('Miete Oktober')).toEqual([]);
		expect(purposeInvoiceRefs('Rechnung 12')).toEqual([]);
		expect(purposeInvoiceRefs(null)).toEqual([]);
	});

	it('takes a number the bank shortened to its end as the same', () => {
		expect(namesInvoice('re20261001', ['20261001'])).toBe(true);
		expect(namesInvoice('20261001', ['re20261001'])).toBe(true);
		expect(namesInvoice('re1002', ['re1001'])).toBe(false);
		expect(namesInvoice('12', ['12'])).toBe(false);
	});
});

describe('advices', () => {
	it('a direct debit advice, a reminder, an order confirmation and a pro-forma are advices', () => {
		for (const kind of [
			'direct_debit_notice',
			'payment_reminder',
			'order_confirmation',
			'pro_forma'
		]) {
			expect(isAdvice(receipt({ document_type: kind }))).toBe(true);
		}
		expect(isAdvice(receipt({ document_type: 'invoice' }))).toBe(false);
		expect(isAdvice(receipt({ document_type: 'receipt' }))).toBe(false);
	});

	it('an advice hangs on the invoice it names, of the same vendor', () => {
		const { inv1001, advice1001, inv1002, advice1002 } = month();
		const all = [inv1001, advice1001, inv1002, advice1002];
		expect(adviceInvoice(advice1001, all)?.id).toBe(inv1001.id);
		expect(adviceInvoice(advice1002, all)?.id).toBe(inv1002.id);
		expect(advicesOf(inv1001, all).map((r) => r.id)).toEqual([advice1001.id]);
		expect(adviceInvoice(inv1001, all)).toBeNull();
		// Another vendor's invoice with the same number is not it.
		const other = receipt({ vendor: 'Stromwerk Test AG', invoice_number: 'RE-1001', gross: 1 });
		expect(adviceInvoice(advice1001, [other, advice1001])).toBeNull();
	});
});

describe('the invoice before its payment (#934)', () => {
	it('the debit links to the invoice its purpose names; the advice takes nothing; the next invoice stays open', () => {
		const { inv1001, advice1001, inv1002, advice1002, debitOct } = month();
		const result = run([inv1001, advice1001, inv1002, advice1002], [debitOct]);
		expect(result.sure).toEqual([
			expect.objectContaining({ receiptId: inv1001.id, transactionId: debitOct.id })
		]);
		// No question about the next invoice and the October debit: it names another.
		expect(result.unsure.map((u) => u.receiptId)).not.toContain(inv1002.id);
		expect(result.none).toContain(inv1002.id);
	});

	it('…and the next invoice takes its own debit a month later', () => {
		const { inv1001, advice1001, inv1002, advice1002, debitOct, debitNov } = month();
		const result = run([inv1001, advice1001, inv1002, advice1002], [debitOct, debitNov]);
		expect(result.sure).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ receiptId: inv1001.id, transactionId: debitOct.id }),
				expect.objectContaining({ receiptId: inv1002.id, transactionId: debitNov.id })
			])
		);
		expect(result.sure).toHaveLength(2);
	});

	it('the number outweighs a vendor learned from earlier links', () => {
		const { inv1002, debitOct } = month();
		// The bank names a payment service, which a person linked to the vendor before.
		const debit = { ...debitOct, counterparty: 'Zahldienst Test SE' };
		const learned = new Map([[txAlias(debit), [VENDOR]]]);
		const facts = /** @type {any} */ (receiptFacts(inv1002));
		const s = scorePair(facts, txFacts(debit, { learnedVendors: learned }));
		expect(s.reasons).toEqual(['other-invoice', 'vendor-learned', 'date']);
		expect(s.score).toBeLessThan(50);
	});

	it('without the invoice the purpose names, neither the advice nor the next invoice takes the debit, and the payment says what is missing', () => {
		const { advice1001, inv1002, advice1002, debitOct } = month();
		const books = [advice1001, inv1002, advice1002];
		const result = run(books, [debitOct]);
		expect(result.sure).toEqual([]);
		expect(result.unmatched.map((u) => u.transactionId)).toEqual([debitOct.id]);
		expect(purposeFindings(debitOct, books)).toEqual({
			named: ['RE-1001'],
			missing: ['RE-1001'],
			other: false,
			advice: false
		});
	});

	it('a payment linked to an advice, or to another invoice than its purpose names, is a finding', () => {
		const { inv1001, advice1001, inv1002, debitOct } = month();
		const books = [inv1001, advice1001, inv1002];
		expect(purposeFindings(debitOct, books, advice1001)).toMatchObject({
			advice: true,
			other: false
		});
		expect(purposeFindings(debitOct, books, inv1002)).toMatchObject({ advice: false, other: true });
		expect(purposeFindings(debitOct, books, inv1001)).toEqual({
			named: ['RE-1001'],
			missing: [],
			other: false,
			advice: false
		});
	});

	it('the number named with another amount: counted, and the difference shown', () => {
		const { inv1002 } = month();
		const debit = tx({
			bookedOn: '2026-11-20',
			amountCents: -1234,
			counterparty: VENDOR,
			purpose: 'Rechnung RE-1002'
		});
		const s = scorePair(/** @type {any} */ (receiptFacts(inv1002)), txFacts(debit));
		expect(s.reasons).toEqual(['invoice-number', 'amount-differs', 'vendor', 'date']);
		expect(s.score).toBe(80);
	});
});
