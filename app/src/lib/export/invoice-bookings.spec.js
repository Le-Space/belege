// An invoice before its payment as two bookings in the DATEV export (#934,
// step 3). Off – the default – the export is byte for byte what it was before
// the setting existed: the files in golden/ were written by the code of main
// before this change, from the books in invoice-bookings.fixtures.js.
// Every name, number and amount is made up.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { cleanDatevSettings, defaultDatevSettings } from '../booking/settings.js';
import { ownInvoiceTest } from '../vat/own-invoice.js';
import { COLUMNS, buchungsstapel } from './datev.js';
import { invoiceBooks } from './invoice-bookings.fixtures.js';
import { invoiceBookingsOf, invoiceField, isInvoiceFirst } from './invoice-bookings.js';
import { overviewCsv } from './overview.js';
import { planMonth } from './plan.js';

const CREATED = new Date(Date.UTC(2026, 10, 2, 8, 30, 15, 123));
// Ours by the person's word (`ownInvoice: true` on R-OWN).
const isOwn = ownInvoiceTest({});
const golden = (/** @type {string} */ name) =>
	readFileSync(new URL(`./golden/${name}`, import.meta.url), 'utf8');

/** @param {string} month @param {import('../booking/settings.js').DatevSettings} settings */
function exportOf(month, settings) {
	const b = invoiceBooks();
	const plan = planMonth({ month, ...b, invoiceBookings: invoiceBookingsOf(settings, isOwn) });
	return {
		plan,
		csv: buchungsstapel({
			settings,
			month,
			created: CREATED,
			lines: plan.lines.map((l) => l.line)
		}),
		overview: overviewCsv(plan, b)
	};
}

/** The booking lines as objects of the columns asked for. */
function rows(/** @type {string} */ csv) {
	const col = (/** @type {string} */ name) => COLUMNS.indexOf(name);
	return csv
		.split('\r\n')
		.slice(2)
		.filter(Boolean)
		.map((line) => {
			const f = line.split(';');
			const unq = (/** @type {string} */ s) => s.replace(/^"|"$/g, '');
			return {
				amount: f[0],
				sh: unq(f[1]),
				konto: f[col('Konto')],
				gegen: f[col('Gegenkonto (ohne BU-Schlüssel)')],
				bu: unq(f[col('BU-Schlüssel')]),
				datum: f[col('Belegdatum')],
				beleg: unq(f[col('Belegfeld 1')]),
				info: unq(f[col('Beleginfo – Inhalt 1')]),
				leistung: f[col('Leistungsdatum')],
				versteuerung: unq(f[col('Abw. Versteuerungsart')])
			};
		});
}

/** Sum of an account in cents, S positive, H negative, over Konto and Gegenkonto. */
function balance(/** @type {ReturnType<typeof rows>} */ lines, /** @type {string} */ account) {
	let n = 0;
	for (const l of lines) {
		const cents = Number(l.amount.replace(',', ''));
		const s = l.sh === 'S' ? 1 : -1;
		if (l.konto === account) n += s * cents;
		if (l.gegen === account) n -= s * cents;
	}
	return n;
}

describe('the setting', () => {
	it('is off by default, with the collective personal accounts 70000 and 10000', () => {
		const d = cleanDatevSettings(null);
		expect(d.invoiceBookings).toBe(false);
		expect(d.creditorAccount).toBe('70000');
		expect(d.debtorAccount).toBe('10000');
		expect(defaultDatevSettings().invoiceBookings).toBe(false);
		expect(cleanDatevSettings({ invoiceBookings: 'yes' }).invoiceBookings).toBe(false);
		expect(cleanDatevSettings({ creditorAccount: '7x' }).creditorAccount).toBe('70000');
		expect(cleanDatevSettings({ debtorAccount: '12000' }).debtorAccount).toBe('12000');
		expect(invoiceBookingsOf(d, isOwn)).toBeNull();
	});
});

describe('off: the export as before, byte for byte', () => {
	for (const month of ['2026-09', '2026-10']) {
		it(`${month}: the Buchungsstapel and the overview equal the files written before the change`, () => {
			for (const settings of [
				defaultDatevSettings(),
				cleanDatevSettings(null),
				cleanDatevSettings({ invoiceBookings: false, creditorAccount: '71000' })
			]) {
				const { csv, overview } = exportOf(month, settings);
				expect(csv).toBe(golden(`off-${month}.csv`));
				expect(overview).toBe(golden(`off-${month}.overview.csv`));
			}
		});
	}
});

describe('on: the invoice on its date, the payment on its day', () => {
	const on = cleanDatevSettings({ invoiceBookings: true });

	it('October: an invoice paid in its own month gives both lines; the difference stays on 70000', () => {
		const { csv, plan } = exportOf('2026-10', on);
		const lines = rows(csv);
		const strom = lines.filter((l) => l.beleg === 'ST-2026/0042');
		expect(strom).toEqual([
			expect.objectContaining({
				amount: '59,50',
				sh: 'H',
				konto: '70000',
				gegen: '4240',
				bu: '9',
				datum: '0210',
				leistung: '',
				versteuerung: ''
			}),
			expect.objectContaining({
				amount: '58,31',
				sh: 'H',
				konto: '1200',
				gegen: '70000',
				bu: '',
				datum: '1210'
			})
		]);
		// The receipt's number in the ZIP stays findable beside the invoice number.
		expect(strom[0].info).toMatch(/^2026-10-\d{3}$/);
		expect(strom[1].info).toBe(strom[0].info);
		// Discount: the supplier's account shows 1,19 still credited.
		expect(balance(strom, '70000')).toBe(-119);
		// The card slip and the fee stay one line each, as before.
		expect(lines.filter((l) => l.gegen === '4930' && l.konto === '1200')).toHaveLength(1);
		expect(lines.find((l) => l.gegen === '4970')).toMatchObject({ amount: '5,00', bu: '' });
		// Payments of September's invoices: only the payment line here, and the check says so.
		expect(lines.find((l) => l.beleg === 'RE-1001')).toMatchObject({
			amount: '12,84',
			konto: '1200',
			gegen: '70000',
			bu: '',
			datum: '2210'
		});
		expect(lines.find((l) => l.beleg === 'AR-2026-007')).toMatchObject({
			amount: '119,00',
			sh: 'S',
			konto: '1200',
			gegen: '10000',
			bu: ''
		});
		expect(lines.filter((l) => l.beleg === 'TB-55')).toEqual([
			expect.objectContaining({ amount: '40,00', sh: 'H', konto: '1200', gegen: '70000', bu: '' })
		]);
		expect(plan.invoiceChecks.invoiceEarlier.map((t) => t.id).sort()).toEqual([
			'T-DEBIT',
			'T-OWN',
			'T-TEL'
		]);
		// Every line lies inside the stack's month.
		expect(lines.every((l) => l.datum.endsWith('10'))).toBe(true);
	});

	it('September: the invoices paid in October go into their own month', () => {
		const { csv, plan, overview } = exportOf('2026-09', on);
		const lines = rows(csv);
		expect(lines.find((l) => l.beleg === 'RE-1001')).toMatchObject({
			amount: '12,34',
			sh: 'H',
			konto: '70000',
			gegen: '4930',
			bu: '9',
			datum: '1609',
			leistung: '31082026'
		});
		// Our own invoice: customer against revenue, output VAT when paid (Ist).
		expect(lines.find((l) => l.beleg === 'AR-2026-007')).toMatchObject({
			amount: '119,00',
			sh: 'S',
			konto: '10000',
			gegen: '8400',
			bu: '3',
			datum: '2809',
			versteuerung: 'I'
		});
		// Partly private: the invoice in two parts, the private one without a key.
		expect(lines.filter((l) => l.beleg === 'TB-55')).toEqual([
			expect.objectContaining({ amount: '30,00', konto: '70000', gegen: '4920', bu: '9' }),
			expect.objectContaining({ amount: '10,00', konto: '70000', gegen: '1800', bu: '' })
		]);
		// The receipts are in September's ZIP, numbered there.
		expect(plan.receipts.map((r) => r.id).sort()).toEqual(['R-1001', 'R-OWN', 'R-TEL']);
		expect(overview).toContain('Rechnung vom 16.09.2026 gegen 70000, bezahlt am 22.10.2026');
		expect(lines.every((l) => l.datum.endsWith('09'))).toBe(true);
		// Over both months the supplier's account keeps the price change: 0,50 paid more.
		const both = [...lines, ...rows(exportOf('2026-10', on).csv)].filter(
			(l) => l.beleg === 'RE-1001'
		);
		expect(balance(both, '70000')).toBe(50);
		// The customer's account is even once paid.
		const own = [...lines, ...rows(exportOf('2026-10', on).csv)].filter(
			(l) => l.beleg === 'AR-2026-007'
		);
		expect(balance(own, '10000')).toBe(0);
	});

	it("Soll: our own invoice carries no 'Abw. Versteuerungsart'", () => {
		const soll = cleanDatevSettings({ invoiceBookings: true, vatBasis: 'soll' });
		const own = rows(exportOf('2026-09', soll).csv).find((l) => l.beleg === 'AR-2026-007');
		expect(own?.versteuerung).toBe('');
	});

	it('other personal accounts from the settings', () => {
		const s = cleanDatevSettings({
			invoiceBookings: true,
			creditorAccount: '70001',
			debtorAccount: '10001'
		});
		const lines = rows(exportOf('2026-09', s).csv);
		expect(lines.find((l) => l.beleg === 'RE-1001')?.konto).toBe('70001');
		expect(lines.find((l) => l.beleg === 'AR-2026-007')?.konto).toBe('10001');
	});

	it('a payment not confirmed yet: its invoice waits, and the check says so', () => {
		const b = invoiceBooks();
		/** @type {Record<string, any> | undefined} */
		const debit = b.transactions.find((t) => t.id === 'T-DEBIT');
		if (debit) delete debit.booking;
		const plan = planMonth({
			month: '2026-09',
			...b,
			invoiceBookings: invoiceBookingsOf(on, isOwn)
		});
		expect(plan.lines.some((l) => l.line.receiptNumber === 'RE-1001')).toBe(false);
		expect(plan.invoiceChecks.invoicePending.map((t) => t.id)).toEqual(['T-DEBIT']);
	});
});

describe('which receipts', () => {
	const t = { bookedOn: '2026-10-22', amountCents: -1000, currency: 'EUR' };
	const r = (
		/** @type {Record<string, any>} */ x = {},
		/** @type {Record<string, any>} */ e = {}
	) => ({
		id: 'R',
		amountCents: 1000,
		currency: 'EUR',
		documentDate: '2026-10-01',
		extraction: { document_type: 'invoice', ...e },
		...x
	});
	it('an invoice dated before its payment, not paid at once', () => {
		expect(isInvoiceFirst(r(), t)).toBe(true);
		expect(isInvoiceFirst(r({ documentDate: '2026-10-22' }), t)).toBe(false);
		expect(isInvoiceFirst(r({}, { payment: 'card' }), t)).toBe(false);
		expect(isInvoiceFirst(r({}, { payment: 'paid' }), t)).toBe(false);
		expect(isInvoiceFirst(r({}, { document_type: 'direct_debit_notice' }), t)).toBe(false);
		expect(isInvoiceFirst(r({}, { document_type: 'receipt' }), t)).toBe(false);
		expect(isInvoiceFirst(r({ currency: 'USD' }), t)).toBe(false);
		expect(isInvoiceFirst(r({ amountCents: null }), t)).toBe(false);
	});
	it('Belegfeld 1: the invoice number as DATEV takes it, else the ZIP number', () => {
		expect(invoiceField({ invoiceNumber: 'RE-1001' }, '2026-10-001')).toEqual({
			field: 'RE-1001',
			info: '2026-10-001'
		});
		expect(invoiceField({ invoiceNumber: 'ST 2026/0042' }, 'x').field).toBe('ST-2026/0042');
		expect(invoiceField({ invoiceNumber: '#.' }, '2026-10-001')).toEqual({
			field: '2026-10-001',
			info: undefined
		});
		expect(invoiceField({ invoiceNumber: 'A'.repeat(50) }, 'x').field).toHaveLength(36);
	});
});
