// What is open on a day (#934, step 4). All names, numbers and amounts made up.
import { describe, expect, it } from 'vitest';

import { receipt, tx } from '../matching/fixtures.js';
import { isPayableInvoice, monthEnd, openItems, openSums } from './open-items.js';

const VENDOR = 'Wolkenfabrik Hosting GmbH';

/** @param {Record<string, any>} r @param {Record<string, any>} t */
const link = (r, t, state = 'confirmed') => ({
	id: `M-${r.id}-${t.id}`,
	receiptId: r.id,
	transactionId: t.id,
	state
});

/** The subscription of the issue: one month's invoice is paid by the next month's debit. */
function books() {
	const inv1001 = receipt({
		vendor: VENDOR,
		invoice_number: 'RE-1001',
		invoice_date: '2026-09-16',
		gross: 12.34
	});
	const advice1001 = receipt({
		document_type: 'direct_debit_notice',
		vendor: VENDOR,
		invoice_number: 'RE-1001',
		invoice_date: '2026-10-15',
		gross: 12.34
	});
	const inv1002 = receipt({
		vendor: VENDOR,
		invoice_number: 'RE-1002',
		invoice_date: '2026-10-16',
		gross: 12.84
	});
	const debitOct = tx({
		bookedOn: '2026-10-22',
		amountCents: -1234,
		counterparty: VENDOR,
		purpose: 'Rechnung RE-1001'
	});
	const debitNov = tx({
		bookedOn: '2026-11-20',
		amountCents: -1284,
		counterparty: VENDOR,
		purpose: 'Rechnung RE-1002'
	});
	return { inv1001, advice1001, inv1002, debitOct, debitNov };
}

describe('openItems', () => {
	it('the invoice is open until its own debit; the advice is no invoice', () => {
		const b = books();
		const receipts = [b.inv1001, b.advice1001, b.inv1002];
		const transactions = [b.debitOct, b.debitNov];
		const matches = [link(b.inv1001, b.debitOct), link(b.inv1002, b.debitNov)];
		const at = (/** @type {string} */ asOf) =>
			openItems({ asOf, receipts, transactions, matches, classifications: {} });

		// Before October's debit: both invoices of their day are open.
		expect(at('2026-10-20').invoices.map((i) => i.receipt.invoiceNumber)).toEqual([
			'RE-1001',
			'RE-1002'
		]);
		// End of October: RE-1001 paid, RE-1002 open; no payment without invoice.
		const oct = at('2026-10-31');
		expect(oct.invoices.map((i) => i.receipt.invoiceNumber)).toEqual(['RE-1002']);
		expect(oct.payments).toEqual([]);
		expect(oct.months.map((m) => m.month)).toEqual(['2026-10']);
		expect(openSums(oct)).toMatchObject({ payable: 1284, receivable: 0 });
		// End of November: nothing open.
		const nov = at('2026-11-30');
		expect(nov.invoices).toEqual([]);
		expect(nov.payments).toEqual([]);
		// Before the first invoice: nothing yet.
		expect(at('2026-09-01').invoices).toEqual([]);
	});

	it('a debit with only the advice linked is a payment without its invoice', () => {
		const b = books();
		const items = openItems({
			asOf: '2026-10-31',
			receipts: [b.advice1001, b.inv1002],
			transactions: [b.debitOct],
			matches: [link(b.advice1001, b.debitOct)],
			classifications: {}
		});
		expect(items.payments).toHaveLength(1);
		expect(items.payments[0]).toMatchObject({ tx: b.debitOct, advice: true, later: null });
		expect(items.invoices.map((i) => i.receipt.invoiceNumber)).toEqual(['RE-1002']);
		expect(openSums(items)).toMatchObject({ paymentsOut: 1234, paymentsIn: 0 });
	});

	it('paid before the invoice: open until the invoice is dated', () => {
		const inv = receipt({ vendor: VENDOR, invoice_number: 'RE-2001', invoice_date: '2026-03-05' });
		inv.amountCents = 5000;
		const prepaid = tx({ bookedOn: '2026-02-26', amountCents: -5000, counterparty: VENDOR });
		const params = {
			receipts: [inv],
			transactions: [prepaid],
			matches: [link(inv, prepaid, 'auto')],
			classifications: {}
		};
		const feb = openItems({ asOf: '2026-02-28', ...params });
		expect(feb.payments.map((p) => p.later?.id)).toEqual([inv.id]);
		expect(feb.invoices).toEqual([]);
		expect(openItems({ asOf: '2026-03-31', ...params }).payments).toEqual([]);
	});

	it('bookings that need no receipt, fake tokens and suggestions', () => {
		const fee = tx({ bookedOn: '2026-05-02', amountCents: -500 });
		const transfer = tx({ bookedOn: '2026-05-03', amountCents: -10000 });
		const spam = tx({ bookedOn: '2026-05-04', amountCents: 0 });
		const none = tx({ bookedOn: '2026-05-05', amountCents: -700, noReceipt: { reason: 'x' } });
		const missing = tx({ bookedOn: '2026-05-06', amountCents: 2500, counterparty: 'Kunde Test' });
		const inv = receipt({
			vendor: 'Stromwerk Test AG',
			invoice_number: 'ST-0001',
			invoice_date: '2026-05-01',
			gross: 25
		});
		const items = openItems({
			asOf: '2026-05-31',
			receipts: [inv],
			transactions: [fee, transfer, spam, none, missing],
			// A suggestion is no link.
			matches: [link(inv, missing, 'suggested')],
			classifications: {
				[fee.id]: { kind: 'bank-fee' },
				[transfer.id]: { kind: 'own-transfer' },
				[spam.id]: { kind: 'token-spam' }
			}
		});
		expect(items.payments.map((p) => p.tx.id)).toEqual([missing.id]);
		expect(items.invoices.map((i) => i.receipt.id)).toEqual([inv.id]);
	});

	it('own invoices are receivables', () => {
		const own = receipt({
			vendor: 'Beispiel UG',
			invoice_number: 'AR-0007',
			invoice_date: '2026-06-10',
			gross: 119
		});
		const items = openItems({
			asOf: '2026-06-30',
			receipts: [own],
			transactions: [],
			matches: [],
			classifications: {},
			isOwn: (r) => r.id === own.id
		});
		expect(items.invoices[0].own).toBe(true);
		expect(openSums(items)).toMatchObject({ payable: 0, receivable: 11900 });
	});

	it('a copy of an invoice counts once; deleted links count not', () => {
		const a = receipt({
			vendor: VENDOR,
			invoice_number: 'RE-3001',
			invoice_date: '2026-07-01',
			gross: 9.99
		});
		const copy = { ...a, id: 'R-COPY', source: 'upload' };
		const t = tx({ bookedOn: '2026-07-03', amountCents: -999 });
		const items = openItems({
			asOf: '2026-07-31',
			receipts: [a, copy],
			transactions: [t],
			matches: [{ ...link(a, t), deleted: true }],
			classifications: {}
		});
		expect(items.invoices).toHaveLength(1);
		expect(items.payments.map((p) => p.tx.id)).toEqual([t.id]);
	});
});

describe('isPayableInvoice', () => {
	it('leaves out advices, statements, set-aside, unconfirmed and no-payment documents', () => {
		const base = { vendor: VENDOR, invoice_date: '2026-01-10', gross: 10 };
		expect(isPayableInvoice(receipt(base))).toBe(true);
		expect(isPayableInvoice(receipt({ ...base, document_type: 'payment_reminder' }))).toBe(false);
		expect(isPayableInvoice(receipt({ ...base, document_type: 'none' }))).toBe(false);
		expect(isPayableInvoice(receipt({ ...base, no_payment_request: true }))).toBe(false);
		expect(isPayableInvoice(receipt(base, { status: 'ignoriert' }))).toBe(false);
		expect(isPayableInvoice(receipt(base, { authVerdict: 'none' }))).toBe(false);
		expect(isPayableInvoice(receipt(base, { selfReceipt: { kind: 'x' } }))).toBe(false);
		expect(isPayableInvoice(receipt({ ...base, gross: null }))).toBe(false);
	});
});

describe('monthEnd', () => {
	it('knows the length of a month', () => {
		expect(monthEnd('2026-02')).toBe('2026-02-28');
		expect(monthEnd('2028-02')).toBe('2028-02-29');
		expect(monthEnd('2026-12')).toBe('2026-12-31');
	});
});

describe('a cancelled invoice and its Storno (#1319)', () => {
	const own = (/** @type {Record<string, any>} */ over) => ({
		status: 'ausgelesen',
		confirmedByUser: true,
		ownInvoice: true,
		currency: 'EUR',
		extraction: { document_type: 'invoice' },
		...over
	});
	const receipts = [
		own({
			id: 'R-INV',
			documentDate: '2026-01-10',
			amountCents: 11900,
			cancellation: { role: 'invoice', with: 'R-STO', number: 'RE-1002' }
		}),
		own({
			id: 'R-STO',
			documentDate: '2026-02-05',
			amountCents: -11900,
			cancellation: { role: 'storno', with: 'R-INV', number: 'RE-1001' }
		})
	];
	const open = (/** @type {string} */ asOf) =>
		openItems({ asOf, receipts, transactions: [], matches: [], classifications: {} }).invoices.map(
			(i) => i.receipt.id
		);

	it('open until its Storno, neither from then on', () => {
		expect(open('2026-01-31')).toEqual(['R-INV']);
		expect(open('2026-02-05')).toEqual([]);
	});
});
