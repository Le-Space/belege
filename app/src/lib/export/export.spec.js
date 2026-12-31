// The monthly DATEV export: the Buchungsstapel line by line, the encoding,
// the receipt numbers, a transfer booked once, the check list, and the ZIP.
import { beforeEach, describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { extractText, getDocumentProxy } from 'unpdf';

import { memoryCollection } from '../bank/test-support.js';
import { defaultDatevSettings } from '../booking/settings.js';
import { transitAccounts } from '../booking/chart.js';
import { receipt, tx } from '../matching/fixtures.js';
import { encodeWindows1252 } from './cp1252.js';
import {
	COLUMNS,
	HEADER_FIELDS,
	amount,
	bookingLine,
	buchungsstapel,
	ddmm,
	headerLine,
	monthRange,
	text
} from './datev.js';
import { buildMonthZip, exportNotice, fileSlug, runMonthExport } from './build.js';
import { bookingText, numberReceipts, planMonth, transferCounterpart } from './plan.js';
import { overviewCsv } from './overview.js';

const SETTINGS = defaultDatevSettings();
const CREATED = new Date(Date.UTC(2026, 9, 2, 8, 30, 15, 123));
const confirmed = (/** @type {string} */ account, taxKey = '') => ({
	account,
	taxKey,
	confirmedAt: '2026-10-01T10:00:00.000Z'
});

const ACCOUNTS = [
	{ id: 'ACC-GLS', name: 'Konto A', ibanLast4: '4711', source: 'hibiscus', ledgerAccount: '1200' },
	{ id: 'ACC-REV', name: 'Konto B', ibanLast4: '0001', source: 'hibiscus', ledgerAccount: '1210' }
];

describe('DATEV fields', () => {
	it('amounts, dates, text', () => {
		expect(amount(-3999)).toBe('39,99');
		expect(amount(1234567)).toBe('12345,67');
		expect(amount(5)).toBe('0,05');
		expect(ddmm('2026-09-05')).toBe('0509');
		expect(text('Say "hi"; ok')).toBe('"Say ""hi""; ok"');
		expect(text('a\r\nb')).toBe('"a b"');
		expect(text('')).toBe('');
		expect(text('x'.repeat(80), 60)).toBe(`"${'x'.repeat(60)}"`);
	});

	it('the period and the start of the fiscal year', () => {
		expect(monthRange('2026-02')).toEqual({
			from: '2026-02-01',
			to: '2026-02-28',
			fiscalYearStart: '2026-01-01'
		});
		expect(monthRange('2026-03', 7).fiscalYearStart).toBe('2025-07-01');
		expect(monthRange('2026-09', 7).fiscalYearStart).toBe('2026-07-01');
	});

	it('the header line: 31 fields, as format version 13 has them', () => {
		const line = headerLine({
			settings: SETTINGS,
			month: '2026-09',
			created: CREATED,
			label: 'Belege 2026-09'
		});
		expect(line).toBe(
			'"EXTF";700;21;"Buchungsstapel";13;20261002083015123;;"RE";"";"";1001;1;20260101;4;20260901;20260930;"Belege 2026-09";"";1;0;0;"EUR";;"";;;"";;;"";""'
		);
		expect(line.split(';')).toHaveLength(HEADER_FIELDS);
	});

	it('the column headings: 125, the first fourteen in this order', () => {
		expect(COLUMNS).toHaveLength(125);
		expect(COLUMNS.slice(0, 14)).toEqual([
			'Umsatz (ohne Soll/Haben-Kz)',
			'Soll/Haben-Kennzeichen',
			'WKZ Umsatz',
			'Kurs',
			'Basis-Umsatz',
			'WKZ Basis-Umsatz',
			'Konto',
			'Gegenkonto (ohne BU-Schlüssel)',
			'BU-Schlüssel',
			'Belegdatum',
			'Belegfeld 1',
			'Belegfeld 2',
			'Skonto',
			'Buchungstext'
		]);
	});

	it('a booking line: money out is H, money in is S, 125 fields', () => {
		const out = bookingLine({
			amountCents: -3999,
			account: '1200',
			contra: '4925',
			taxKey: '9',
			date: '2026-09-01',
			receiptNumber: '2026-09-001',
			text: 'Kabelnetz Beispiel GmbH'
		});
		expect(out.split(';').slice(0, 14)).toEqual([
			'39,99',
			'"H"',
			'',
			'',
			'',
			'',
			'1200',
			'4925',
			'"9"',
			'0109',
			'"2026-09-001"',
			'',
			'',
			'"Kabelnetz Beispiel GmbH"'
		]);
		expect(out.split(';')).toHaveLength(125);
		const inn = bookingLine({
			amountCents: 11900,
			account: '1200',
			contra: '8400',
			taxKey: '',
			date: '2026-09-15',
			receiptNumber: '',
			text: 'Kunde AG'
		});
		expect(inn.startsWith('119,00;"S";;;;;1200;8400;;1509;;;;"Kunde AG";')).toBe(true);
		// "WKZ Umsatz" is never written: a code there would need "Kurs" and "Basis-Umsatz" too
		// (#1239). A line is in euros, whatever the caller hands in beside it.
		const foreign = bookingLine(
			/** @type {any} */ ({
				amountCents: -1111,
				currency: 'USD',
				account: '1200',
				contra: '4930',
				taxKey: '',
				date: '2026-09-10',
				receiptNumber: '',
				text: 'Wolkenfabrik Hosting GmbH'
			})
		);
		expect(foreign.split(';').slice(0, 6)).toEqual(['11,11', '"H"', '', '', '', '']);
		const withCost = bookingLine({
			amountCents: -500,
			account: '1210',
			contra: '4900',
			taxKey: '',
			date: '2026-09-15',
			receiptNumber: '',
			text: 'Beispiel',
			costCentre: 'P100'
		}).split(';');
		expect(withCost[COLUMNS.indexOf('KOST1 – Kostenstelle')]).toBe('"P100"');
		expect(withCost.filter((f) => f === '"P100"')).toHaveLength(1);
		expect(() =>
			bookingLine({
				amountCents: 1,
				account: '1200',
				contra: '4900',
				taxKey: '',
				date: '2026-09-01',
				receiptNumber: 'with space',
				text: ''
			})
		).toThrow('Belegfeld 1');
	});

	it('the whole stack: header, headings, lines, each ended by CRLF', () => {
		const csv = buchungsstapel({
			settings: SETTINGS,
			month: '2026-09',
			created: CREATED,
			lines: []
		});
		const lines = csv.split('\r\n');
		expect(lines).toHaveLength(3);
		expect(lines[2]).toBe('');
		expect(lines[1]).toBe(COLUMNS.join(';'));
		expect(csv.includes('\n\n')).toBe(false);
	});
});

describe('Buchungstext', () => {
	const crypto = {
		counterparty: 'Wolkenfabrik Hosting GmbH',
		asset: 'AKT',
		quantity: '-4200000',
		decimals: 6
	};

	it('adds what moved to a crypto booking', () => {
		expect(bookingText(crypto, null)).toBe('Wolkenfabrik Hosting GmbH -4,2 AKT');
		expect(bookingText({ ...crypto, counterparty: '' }, null)).toBe('-4,2 AKT');
		expect(bookingText({ counterparty: 'Stromwerk Test AG' }, null)).toBe('Stromwerk Test AG');
	});

	it('cuts the name, never the quantity, to stay within 60 characters', () => {
		const long = bookingText({ ...crypto, counterparty: 'A'.repeat(80) }, null);
		expect(long.length).toBeLessThanOrEqual(60);
		expect(long.endsWith('-4,2 AKT')).toBe(true);
	});
});

describe('Windows-1252', () => {
	it('umlauts, ß and € as their ANSI bytes', () => {
		expect([...encodeWindows1252('äöüÄÖÜß€')]).toEqual([
			0xe4, 0xf6, 0xfc, 0xc4, 0xd6, 0xdc, 0xdf, 0x80
		]);
		expect([...encodeWindows1252('A;"')]).toEqual([0x41, 0x3b, 0x22]);
		expect([...encodeWindows1252('–')]).toEqual([0x96]);
	});
	it('characters outside it: without accent, or "?"', () => {
		expect(new TextDecoder('windows-1252').decode(encodeWindows1252('Łódź ő 😀'))).toBe('Lódz o ?');
		// Cyrillic and Greek in Latin letters, capitals kept; Arabic stays "?" (#366).
		const decoded = (/** @type {string} */ s) =>
			new TextDecoder('windows-1252').decode(encodeWindows1252(s));
		expect(decoded('Москва Казанская · Київ · ЖД билет')).toBe(
			'Moskva Kazanskaya · Kiyiv · ZhD bilet'
		);
		expect(decoded('Αθήνα · Θεσσαλονίκη')).toBe('Athina · Thessaloniki');
		expect(decoded('İstanbul Yılmaz')).toBe('Istanbul Yilmaz');
		expect(decoded('فندق')).toBe('????');
		// A decomposed ä is one byte, too.
		expect([...encodeWindows1252('ä')]).toEqual([0xe4]);
	});
});

describe('receipt numbers', () => {
	it('YYYY-MM-NNN in order, kept once given, continuing after the highest', () => {
		const a = { id: 'A' };
		const b = { id: 'B', exportNumber: '2026-09-002' };
		const c = { id: 'C' };
		const other = { id: 'X', exportNumber: '2026-08-007' };
		const { numbers, fresh } = numberReceipts('2026-09', [a, b, c, a], [a, b, c, other]);
		expect([...numbers.entries()]).toEqual([
			['A', '2026-09-003'],
			['B', '2026-09-002'],
			['C', '2026-09-004']
		]);
		expect(fresh).toEqual([
			{ receiptId: 'A', number: '2026-09-003' },
			{ receiptId: 'C', number: '2026-09-004' }
		]);
	});
});

/**
 * A month of books: an expense with a receipt, an income, a transfer, a fee.
 *
 * @returns {any}
 */
function books() {
	const kabel = receipt(
		{
			vendor: 'Kabelnetz Beispiel GmbH',
			gross: 39.99,
			invoice_date: '2026-08-28',
			vat: [{ rate: 19, amount: 6.38 }]
		},
		{ id: 'R-KABEL', fileCid: 'cid-kabel', mime: 'application/pdf', source: 'upload' }
	);
	const second = receipt(
		{ vendor: 'Kabelnetz Beispiel GmbH', gross: 0, invoice_date: '2026-08-28' },
		{ id: 'R-KABEL-2', fileCid: 'cid-kabel-2', mime: 'application/pdf', source: 'upload' }
	);
	const loose = receipt(
		{ vendor: 'Übrig GmbH', gross: 5, invoice_date: '2026-09-10' },
		{ id: 'R-LOOSE' }
	);
	const held = receipt(
		{ vendor: 'Fremd Ltd', gross: 7, invoice_date: '2026-09-11' },
		{ id: 'R-HELD', authVerdict: 'fail', status: 'rückfrage' }
	);
	const transactions = [
		tx({
			id: 'T1',
			bookedOn: '2026-09-01',
			amountCents: -3999,
			counterparty: 'KABELNETZ',
			receiptId: 'R-KABEL',
			booking: confirmed('4925', '9')
		}),
		tx({
			id: 'T2',
			bookedOn: '2026-09-15',
			amountCents: 11900,
			counterparty: 'Kunde "Nord"; AG',
			booking: confirmed('8400')
		}),
		tx({
			id: 'T3',
			bookedOn: '2026-09-20',
			amountCents: -50000,
			counterparty: 'Muster UG',
			purpose: 'Umbuchung',
			booking: confirmed('1360')
		}),
		tx({
			id: 'T4',
			accountId: 'ACC-REV',
			bookedOn: '2026-09-21',
			amountCents: 50000,
			counterparty: 'Muster UG',
			purpose: 'Top-up',
			booking: confirmed('1360')
		}),
		tx({
			id: 'T5',
			bookedOn: '2026-09-30',
			amountCents: -990,
			bookingType: 'Abschluss',
			purpose: 'Abschluss',
			booking: confirmed('4970')
		}),
		tx({ id: 'T6', bookedOn: '2026-08-31', amountCents: -100, booking: confirmed('4900') })
	];
	const matches = [
		{
			id: 'M1',
			transactionId: 'T1',
			receiptId: 'R-KABEL',
			state: 'confirmed',
			reasons: ['manual'],
			score: 120
		},
		{ id: 'M2', transactionId: 'T1', receiptId: 'R-KABEL-2', state: 'auto', reasons: [], score: 90 }
	];
	const classifications = {
		T3: { kind: 'own-transfer', via: 'counter-booking', counterBookingId: 'T4' },
		T4: { kind: 'own-transfer', via: 'counter-booking', counterBookingId: 'T3' },
		T5: { kind: 'bank-fee', via: 'booking-type' }
	};
	return {
		transactions,
		receipts: [kabel, second, loose, held],
		matches,
		classifications,
		accounts: ACCOUNTS
	};
}

describe('planMonth', () => {
	it('an account’s cost centre goes on its lines, but not on a transfer between two banks', () => {
		const b = books();
		const accounts = b.accounts.map((/** @type {any} */ a) =>
			a.id === 'ACC-GLS' ? { ...a, costCentre: 'P100' } : a
		);
		const plan = planMonth({ month: '2026-09', ...b, accounts });
		const cost = (/** @type {any} */ l) =>
			bookingLine(l.line).split(';')[COLUMNS.indexOf('KOST1 – Kostenstelle')];
		const byId = new Map(plan.lines.map((l) => [l.tx.id, cost(l)]));
		expect(byId.get('T1')).toBe('"P100"');
		expect(byId.get('T3')).toBe('');
	});

	it('sample bookings never mix with real ones in an export (#200)', () => {
		const b = books();
		expect(planMonth({ month: '2026-09', ...b }).sample).toBe('none');
		const some = b.transactions.map((/** @type {any} */ t, /** @type {number} */ i) =>
			i === 0 ? { ...t, sample: true } : t
		);
		const mixed = planMonth({ month: '2026-09', ...b, transactions: some });
		expect([mixed.sample, mixed.blocked]).toEqual(['mixed', true]);
		const all = b.transactions.map((/** @type {any} */ t) => ({ ...t, sample: true }));
		const only = planMonth({ month: '2026-09', ...b, transactions: all });
		expect([only.sample, only.blocked]).toEqual(['all', false]);
	});

	it('test bookings stay out unless asked for, and are counted either way', () => {
		const b = books();
		const test = {
			id: 'T-TEST',
			accountId: 'ACC-GLS',
			source: 'test',
			testBooking: true,
			bookedOn: '2026-09-20',
			amountCents: -1999,
			counterparty: 'Testpartner GmbH',
			purpose: 'Testbuchung'
		};
		const withTest = [...b.transactions, test];
		const without = planMonth({ month: '2026-09', ...b, transactions: withTest });
		expect(without.bookings.map((t) => t.id)).not.toContain('T-TEST');
		expect([without.tests, without.testsIncluded]).toEqual([1, false]);
		const included = planMonth({
			month: '2026-09',
			...b,
			transactions: withTest,
			includeTests: true
		});
		expect(included.bookings.map((t) => t.id)).toContain('T-TEST');
		expect(included.testsIncluded).toBe(true);
	});

	it('a payment that is partly private use is two lines that add up to it (#935)', () => {
		const b = books();
		const transactions = b.transactions.map((/** @type {any} */ t) =>
			t.id === 'T1'
				? { ...t, booking: { ...t.booking, privateShare: { percent: 30, account: '1390' } } }
				: t
		);
		const plan = planMonth({ month: '2026-09', ...b, transactions });
		expect(plan.blocked).toBe(false);
		expect(plan.lines.map((l) => l.tx.id)).toEqual(['T1', 'T1', 'T2', 'T3', 'T5']);
		const [business, privately] = plan.lines;
		expect(business.share).toEqual({ part: 'business', percent: 70 });
		expect(privately.share).toEqual({ part: 'private', percent: 30 });
		expect(business.line.amountCents + privately.line.amountCents).toBe(-3999);
		// The business part keeps the account, the key and the receipt; the private part has no key.
		expect(bookingLine(business.line).split(';').slice(0, 14).join(';')).toBe(
			'27,99;"H";;;;;1200;4925;"9";0109;"2026-09-001";;;"Kabelnetz Beispiel GmbH 70% betriebl."'
		);
		expect(bookingLine(privately.line).split(';').slice(0, 14).join(';')).toBe(
			'12,00;"H";;;;;1200;1390;;0109;"2026-09-001";;;"Kabelnetz Beispiel GmbH 30% privat"'
		);
		// The other lines are what they were.
		const plain = planMonth({ month: '2026-09', ...b });
		expect(plan.lines.slice(2).map((l) => l.line)).toEqual(plain.lines.slice(1).map((l) => l.line));
		// The overview names the two parts.
		const overview = overviewCsv(plan, { accounts: b.accounts, classifications: {} });
		expect(overview).toContain('betrieblicher Anteil 70 % der Zahlung');
		expect(overview).toContain('Privatanteil 30 % der Zahlung, ohne Vorsteuer');
	});

	it('one line per booking; the transfer once, from the lower ledger, against the other bank', () => {
		const b = books();
		const plan = planMonth({ month: '2026-09', ...b });
		expect(plan.blocked).toBe(false);
		expect(plan.bookings.map((t) => t.id)).toEqual(['T1', 'T2', 'T3', 'T4', 'T5']);
		expect(plan.lines.map((l) => l.tx.id)).toEqual(['T1', 'T2', 'T3', 'T5']);
		expect(plan.transferSides.map((s) => s.tx.id)).toEqual(['T4']);
		const [expense, income, transfer, fee] = plan.lines.map((l) => bookingLine(l.line));
		expect(expense.split(';').slice(0, 14).join(';')).toBe(
			'39,99;"H";;;;;1200;4925;"9";0109;"2026-09-001";;;"Kabelnetz Beispiel GmbH"'
		);
		// A ";" inside a quoted text stays text.
		expect(
			income.startsWith('119,00;"S";;;;;1200;8400;;1509;"KA-2026-09-1200";;;"Kunde ""Nord""; AG";')
		).toBe(true);
		expect(transfer.split(';').slice(0, 14).join(';')).toBe(
			'500,00;"H";;;;;1200;1210;;2009;"KA-2026-09-1200";;;"Muster UG"'
		);
		expect(fee.split(';').slice(0, 14).join(';')).toBe(
			'9,90;"H";;;;;1200;4970;;3009;"KA-2026-09-1200";;;"Abschluss"'
		);
		// A booking without a receipt of its own carries its account's statement number.
		expect(plan.statements.map((st) => st.number)).toEqual(['KA-2026-09-1200', 'KA-2026-09-1210']);
		// Both receipts of T1 are numbered and go into the ZIP; Belegfeld 1 has the first.
		expect(plan.receipts.map((r) => r.id)).toEqual(['R-KABEL', 'R-KABEL-2']);
		expect(plan.numbers.get('R-KABEL-2')).toBe('2026-09-002');
	});

	it('a transfer whose sides were valued apart goes each side against 1360', () => {
		const confirmed = { account: '1360', taxKey: '', confirmedAt: '2026-09-11T00:00:00Z' };
		const exchange = { id: 'ACC-EX', name: 'Kraken NYM', ibanLast4: '', ledgerAccount: '1340' };
		const wallet = { id: 'ACC-WAL', name: 'Wallet NYM', ibanLast4: '', ledgerAccount: '1341' };
		const transactions = [
			{
				id: 'K',
				accountId: 'ACC-EX',
				bookedOn: '2026-09-10',
				amountCents: -5000,
				currency: 'EUR',
				counterparty: 'Kraken',
				booking: confirmed
			},
			{
				id: 'W',
				accountId: 'ACC-WAL',
				bookedOn: '2026-09-10',
				amountCents: 5200,
				currency: 'EUR',
				counterparty: 'Konto B',
				booking: confirmed
			}
		];
		const classifications = {
			K: { kind: 'own-transfer', via: 'reference', counterBookingId: 'W' },
			W: { kind: 'own-transfer', via: 'reference', counterBookingId: 'K' }
		};
		const plan = planMonth({
			month: '2026-09',
			transactions,
			accounts: [exchange, wallet],
			receipts: [],
			matches: [],
			classifications
		});
		expect(plan.transferSides).toEqual([]);
		expect(
			plan.lines.map((l) => [l.tx.id, l.line.account, l.line.contra, l.line.amountCents])
		).toEqual([
			['K', '1340', '1360', -5000],
			['W', '1341', '1360', 5200]
		]);
	});

	it('the lower ledger decides which side, not the month', () => {
		const b = books();
		const accounts = [
			{ ...ACCOUNTS[0], ledgerAccount: '1810' },
			{ ...ACCOUNTS[1], ledgerAccount: '1210' }
		];
		const plan = planMonth({ month: '2026-09', ...b, accounts });
		expect(plan.transferSides.map((s) => s.tx.id)).toEqual(['T3']);
		const line = plan.lines.find((l) => l.tx.id === 'T4');
		expect(line?.line).toMatchObject({ account: '1210', contra: '1810', amountCents: 50000 });
	});

	it('a transfer confirmed on another account is no transfer; one without its other side keeps 1360', () => {
		const b = books();
		const t3 = { ...b.transactions[2], booking: confirmed('1800') };
		expect(transferCounterpart(t3, b.transactions, b.classifications)).toBeNull();
		const alone = b.transactions.filter((/** @type {any} */ t) => t.id !== 'T4');
		const plan = planMonth({ month: '2026-09', ...b, transactions: alone });
		expect(plan.lines.find((l) => l.tx.id === 'T3')?.line.contra).toBe('1360');
	});

	it('a transfer across two months: each side in its own month against 1360, never twice (#29)', () => {
		const b = books();
		// Out on the 30th of September, in on the 1st of October.
		const transactions = b.transactions.map((/** @type {any} */ t) =>
			t.id === 'T3'
				? { ...t, bookedOn: '2026-09-30' }
				: t.id === 'T4'
					? { ...t, bookedOn: '2026-10-01' }
					: t
		);
		const sep = planMonth({ month: '2026-09', ...b, transactions });
		const oct = planMonth({ month: '2026-10', ...b, transactions });
		const side = (/** @type {any} */ plan, /** @type {string} */ id) =>
			plan.lines.find((/** @type {any} */ l) => l.tx.id === id)?.line;
		expect(side(sep, 'T3')).toMatchObject({
			account: '1200',
			contra: '1360',
			amountCents: -50000,
			date: '2026-09-30'
		});
		expect(side(oct, 'T4')).toMatchObject({
			account: '1210',
			contra: '1360',
			amountCents: 50000,
			date: '2026-10-01'
		});
		// Neither side is left out, neither is booked against the other bank: 1360 is even.
		expect(sep.transferSides).toEqual([]);
		expect(oct.transferSides).toEqual([]);
		expect(side(sep, 'T3').amountCents + side(oct, 'T4').amountCents).toBe(0);
		// And neither is "open": the other side is in the books, in the other month.
		expect(sep.checks.openTransit).toEqual([]);
		expect(oct.checks.openTransit).toEqual([]);
		// The same when the higher ledger's side comes first.
		const swapped = [
			{ ...ACCOUNTS[0], ledgerAccount: '1810' },
			{ ...ACCOUNTS[1], ledgerAccount: '1210' }
		];
		const sep2 = planMonth({ month: '2026-09', ...b, transactions, accounts: swapped });
		expect(side(sep2, 'T3')).toMatchObject({ account: '1810', contra: '1360' });
	});

	it('a month exported before the other side came in stays right once it comes (#29)', () => {
		const b = books();
		const transactions = b.transactions.map((/** @type {any} */ t) =>
			t.id === 'T3'
				? { ...t, bookedOn: '2026-09-30' }
				: t.id === 'T4'
					? { ...t, bookedOn: '2026-10-01' }
					: t
		);
		const classifications = {
			...b.classifications,
			T3: { kind: 'own-transfer', via: 'one-sided', counterMissing: true }
		};
		// September, exported while October's statement was not in yet.
		const before = planMonth({
			month: '2026-09',
			...b,
			classifications,
			transactions: transactions.filter((/** @type {any} */ t) => t.id !== 'T4')
		});
		const t3 = before.lines.find((l) => l.tx.id === 'T3')?.line;
		expect(t3).toMatchObject({ account: '1200', contra: '1360', amountCents: -50000 });
		expect(before.checks.openTransit.map((t) => t.id)).toEqual(['T3']);
		// October's statement came: September plans the same line again, October books its side.
		const after = planMonth({ month: '2026-09', ...b, transactions });
		expect(after.lines.find((l) => l.tx.id === 'T3')?.line).toEqual(t3);
		const oct = planMonth({ month: '2026-10', ...b, transactions });
		expect(oct.lines.find((l) => l.tx.id === 'T4')?.line).toMatchObject({
			account: '1210',
			contra: '1360',
			amountCents: 50000
		});
	});

	it('SKR 04: Geldtransit 1460 from the chart is a transfer too, booked once (#29)', () => {
		const b = books();
		const skr04 = (/** @type {any} */ t) =>
			t.id === 'T3' || t.id === 'T4' ? { ...t, booking: confirmed('1460') } : t;
		const transactions = b.transactions.map(skr04);
		const accounts = [
			{ ...ACCOUNTS[0], ledgerAccount: '1800' },
			{ ...ACCOUNTS[1], ledgerAccount: '1810' }
		];
		const plan = planMonth({
			month: '2026-09',
			...b,
			transactions,
			accounts,
			transitAccounts: transitAccounts({
				accounts: [
					{ number: '1460', name: 'Geldtransit' },
					{ number: '1800', name: 'Bank' }
				]
			})
		});
		expect(plan.transferSides.map((x) => x.tx.id)).toEqual(['T4']);
		expect(plan.lines.find((l) => l.tx.id === 'T3')?.line).toMatchObject({
			account: '1800',
			contra: '1810'
		});
		// Alone, it stays on 1460 – and the check list says Geldtransit stays open.
		const alone = planMonth({
			month: '2026-09',
			...b,
			accounts,
			transactions: transactions.filter((/** @type {any} */ t) => t.id !== 'T4'),
			transitAccounts: ['1460', '1360']
		});
		expect(alone.lines.find((l) => l.tx.id === 'T3')?.line.contra).toBe('1460');
		expect(alone.checks.openTransit.map((t) => t.id)).toEqual(['T3']);
	});

	it('transitAccounts: the chart’s Geldtransit accounts first, 1360 always', () => {
		expect(transitAccounts(null)).toEqual(['1360']);
		expect(
			transitAccounts({
				accounts: [
					{ number: '1360', name: 'Geldtransit' },
					{ number: '1200', name: 'Bank' }
				]
			})
		).toEqual(['1360']);
		expect(transitAccounts({ accounts: [{ number: '1460', name: 'Geldtransit' }] })).toEqual([
			'1460',
			'1360'
		]);
	});

	it('without statements: none in the ZIP, and a booking without a receipt names none', () => {
		const b = books();
		const plan = planMonth({ month: '2026-09', ...b, withStatements: false });
		expect(plan.statements).toEqual([]);
		// The fee (T5) would carry its statement's number; without one it carries nothing.
		const fee = plan.lines.find((l) => l.tx.id === 'T5');
		expect(fee?.line.receiptNumber).toBe('');
		const withThem = planMonth({ month: '2026-09', ...b });
		expect(withThem.statements.length).toBeGreaterThan(0);
		expect(withThem.lines.find((l) => l.tx.id === 'T5')?.line.receiptNumber).toMatch(
			/^KA-2026-09-/
		);
	});

	it('a copy of a linked receipt is no receipt without a payment', () => {
		const b = books();
		const kabel = { ...b.receipts[0], invoiceNumber: 'KN-2026-0815' };
		// The same invoice once more, from the mail: its twin is linked to T1.
		const copy = {
			...kabel,
			id: 'R-KABEL-COPY',
			source: 'mail',
			authVerdict: 'pass',
			fileCid: 'cid-copy'
		};
		const receipts = [kabel, copy, ...b.receipts.slice(1)];
		const plan = planMonth({ month: '2026-08', ...b, receipts });
		expect(plan.checks.unlinkedReceipts.map((r) => r.id)).not.toContain('R-KABEL-COPY');
		expect(plan.checks.copies.map((r) => r.id)).toEqual(['R-KABEL-COPY']);
		// Unlinked, the twin is no help: both count as without a payment.
		const loose = planMonth({ month: '2026-08', ...b, receipts, matches: [] });
		expect(loose.checks.copies).toEqual([]);
		expect(loose.checks.unlinkedReceipts.map((r) => r.id)).toEqual(
			expect.arrayContaining(['R-KABEL', 'R-KABEL-COPY'])
		);
	});

	it('the check list: a missing account or ledger blocks; the rest warns', () => {
		const b = books();
		const withOpen = [
			...b.transactions,
			tx({ id: 'T7', bookedOn: '2026-09-22', amountCents: -2200, counterparty: 'Café' })
		];
		const plan = planMonth({ month: '2026-09', ...b, transactions: withOpen });
		expect(plan.blocked).toBe(true);
		expect(plan.checks.unassigned.map((t) => t.id)).toEqual(['T7']);
		expect(plan.checks.missingReceipt.map((t) => t.id)).toEqual(['T2', 'T7']);
		expect(plan.checks.unlinkedReceipts.map((r) => r.id)).toEqual(['R-LOOSE']);
		expect(plan.checks.unverified.map((r) => r.id)).toEqual(['R-HELD']);

		const noLedger = planMonth({
			month: '2026-09',
			...b,
			accounts: [ACCOUNTS[0], { ...ACCOUNTS[1], ledgerAccount: null }]
		});
		expect(noLedger.blocked).toBe(true);
		expect(noLedger.checks.noLedger.map((a) => a.id)).toEqual(['ACC-REV']);

		const warningsOnly = planMonth({ month: '2026-09', ...b });
		expect(warningsOnly.blocked).toBe(false);
		expect(warningsOnly.checks.missingReceipt.length).toBeGreaterThan(0);
		expect(planMonth({ month: '2026-07', ...b }).blocked).toBe(true);
	});

	it('a booking without an account onto the suspense account, when asked (#323)', () => {
		const b = books();
		const open = tx({ id: 'T7', bookedOn: '2026-09-22', amountCents: -2200, counterparty: 'Café' });
		// Both sides of the transfer not confirmed either: still a transfer, nothing unclear.
		const transactions = [
			...b.transactions.map((/** @type {any} */ t) =>
				t.id === 'T3' || t.id === 'T4' ? { ...t, booking: undefined } : t
			),
			open
		];
		const plan = planMonth({ month: '2026-09', ...b, transactions, suspenseAccount: '1590' });
		expect(plan.blocked).toBe(false);
		expect(plan.checks.unassigned.map((t) => t.id)).toEqual(['T3', 'T4', 'T7']);
		expect(plan.checks.suspense.map((t) => t.id)).toEqual(['T7']);
		const line = plan.lines.find((l) => l.tx.id === 'T7');
		expect(line?.suspense).toBe(true);
		expect(line?.line).toMatchObject({ contra: '1590', taxKey: '', text: 'Ungeklärt: Café' });
		const transfer = plan.lines.find((l) => l.tx.id === 'T3');
		expect(transfer?.suspense).toBeUndefined();
		expect(transfer?.line.contra).toBe('1210');
		expect(plan.transferSides.map((x) => x.tx.id)).toEqual(['T4']);

		// Off: they block, as before; a bank account without its ledger account blocks either way.
		expect(planMonth({ month: '2026-09', ...b, transactions }).blocked).toBe(true);
		const noLedger = planMonth({
			month: '2026-09',
			...b,
			transactions,
			suspenseAccount: '1590',
			accounts: [ACCOUNTS[0], { ...ACCOUNTS[1], ledgerAccount: null }]
		});
		expect(noLedger.blocked).toBe(true);
	});
});

describe('the ZIP', () => {
	/** @type {any} */
	let store;
	beforeEach(() => {
		// The fixtures' ids are readable, not ULIDs: receipts in a plain Map.
		/** @type {Map<string, any>} */
		const docs = new Map();
		store = {
			receipts: {
				get: async (/** @type {string} */ id) => structuredClone(docs.get(id) ?? null),
				put: async (/** @type {any} */ r) => (docs.set(r.id, structuredClone(r)), r),
				list: async () => [...docs.values()].map((r) => structuredClone(r))
			},
			events: memoryCollection('events').collection
		};
	});

	it('a mail without an attachment goes in as a PDF of its text', async () => {
		const b = books();
		// The second receipt of T1 is a mail without an attachment, its text kept.
		const mail = {
			...b.receipts[1],
			fileCid: null,
			fileName: null,
			mime: 'text/plain',
			source: 'mail',
			authVerdict: 'pass',
			from: 'Kabelnetz Beispiel GmbH <rechnung@kabelnetz.example>',
			subject: 'Ihre Zahlungsbestätigung',
			receivedAt: '2026-08-28T08:00:00Z',
			excerpt: 'Vielen Dank, wir haben 39,99 EUR erhalten.'
		};
		const receipts = [b.receipts[0], mail, ...b.receipts.slice(2)];
		for (const r of receipts) await store.receipts.put(r);
		const blobs = { get: async () => new Uint8Array([37, 80, 68, 70, 1]) };
		const plan = planMonth({ month: '2026-09', ...b, receipts: await store.receipts.list() });
		expect(plan.receipts.map((r) => r.id)).toContain('R-KABEL-2');
		const { zip, paths } = await runMonthExport({
			store,
			blobs,
			plan,
			settings: SETTINGS,
			accounts: b.accounts,
			classifications: b.classifications,
			now: () => CREATED
		});
		expect(paths).toContain('Belege/2026-09-002_Kabelnetz_Beispiel_GmbH.pdf');
		const unzipped = unzipSync(zip);
		const pdf = unzipped['Belege/2026-09-002_Kabelnetz_Beispiel_GmbH.pdf'];
		expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
		const overview = strFromU8(unzipped['Uebersicht_2026-09.csv']);
		expect(overview).toContain('Beleg 2026-09-002: aus dem E-Mail-Text erzeugtes PDF');
		expect(overview).not.toContain('ohne Datei');
	});

	it('a mail kept as received goes in as .eml beside its PDF, the PDF with its whole text (#288)', async () => {
		const b = books();
		const long = 'Position Beispiel 1,00 EUR. '.repeat(120);
		const eml = new TextEncoder().encode(
			`Subject: Ihre Zahlungsbestätigung\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${long}ENDE-DER-MAIL\r\n`
		);
		const mail = {
			...b.receipts[1],
			fileCid: null,
			fileName: null,
			mime: 'text/plain',
			source: 'mail',
			authVerdict: 'pass',
			from: 'Kabelnetz Beispiel GmbH <rechnung@kabelnetz.example>',
			subject: 'Ihre Zahlungsbestätigung',
			receivedAt: '2026-08-28T08:00:00Z',
			excerpt: `${long.slice(0, 1998)}…`,
			emlCid: 'cid-eml'
		};
		const receipts = [b.receipts[0], mail, ...b.receipts.slice(2)];
		for (const r of receipts) await store.receipts.put(r);
		const blobs = {
			get: async (/** @type {string} */ cid) =>
				cid === 'cid-eml' ? eml : new Uint8Array([37, 80, 68, 70, 1])
		};
		const plan = planMonth({ month: '2026-09', ...b, receipts: await store.receipts.list() });
		const { zip } = await runMonthExport({
			store,
			blobs,
			plan,
			settings: SETTINGS,
			accounts: b.accounts,
			classifications: b.classifications,
			now: () => CREATED
		});
		const unzipped = unzipSync(zip);
		expect(unzipped['Belege/2026-09-002_Kabelnetz_Beispiel_GmbH.eml']).toEqual(eml);
		const { text } = await extractText(
			await getDocumentProxy(unzipped['Belege/2026-09-002_Kabelnetz_Beispiel_GmbH.pdf']),
			{ mergePages: true }
		);
		expect(text).toContain('ENDE-DER-MAIL');
		expect(text).not.toContain('gekürzt');
		const overview = strFromU8(unzipped['Uebersicht_2026-09.csv']);
		expect(overview).toContain('als .eml daneben');
	});

	it('a ZUGFeRD invoice goes in as its PDF and, beside it, its embedded XML (#160)', async () => {
		const b = books();
		const xml = new TextEncoder().encode('<rsm:CrossIndustryInvoice/>');
		const receipts = [{ ...b.receipts[0], xmlCid: 'cid-xml' }, ...b.receipts.slice(1)];
		for (const r of receipts) await store.receipts.put(r);
		const blobs = {
			get: async (/** @type {string} */ cid) =>
				cid === 'cid-xml' ? xml : new Uint8Array([37, 80, 68, 70, 1])
		};
		const plan = planMonth({ month: '2026-09', ...b, receipts: await store.receipts.list() });
		const { zip } = await runMonthExport({
			store,
			blobs,
			plan,
			settings: SETTINGS,
			accounts: b.accounts,
			classifications: b.classifications,
			now: () => CREATED
		});
		const unzipped = unzipSync(zip);
		expect(unzipped['Belege/2026-09-001_Kabelnetz_Beispiel_GmbH.pdf']).toBeTruthy();
		expect(unzipped['Belege/2026-09-001_Kabelnetz_Beispiel_GmbH.xml']).toEqual(xml);
		expect(strFromU8(unzipped['Uebersicht_2026-09.csv'])).toContain(
			'eingebettete XML liegt daneben'
		);
	});

	it('an invoice from the invoicing app goes in as its PDF and, beside it, its XRechnung (#515)', async () => {
		const b = books();
		const xml = new TextEncoder().encode('<rsm:CrossIndustryInvoice/>');
		const receipts = [
			{ ...b.receipts[0], source: 'invoice-app', xmlCid: 'cid-xml' },
			...b.receipts.slice(1)
		];
		for (const r of receipts) await store.receipts.put(r);
		const blobs = {
			get: async (/** @type {string} */ cid) =>
				cid === 'cid-xml' ? xml : new Uint8Array([37, 80, 68, 70, 1])
		};
		const plan = planMonth({ month: '2026-09', ...b, receipts: await store.receipts.list() });
		const { zip } = await runMonthExport({
			store,
			blobs,
			plan,
			settings: SETTINGS,
			accounts: b.accounts,
			classifications: b.classifications,
			now: () => CREATED
		});
		const unzipped = unzipSync(zip);
		expect(unzipped['Belege/2026-09-001_Kabelnetz_Beispiel_GmbH.xml']).toEqual(xml);
		const overview = strFromU8(unzipped['Uebersicht_2026-09.csv']);
		// The overview is Windows-1252: compare what reads the same in it.
		expect(overview).toContain('E-Rechnung (XRechnung)');
		expect(overview).toContain('das XML-Original liegt neben dem PDF');
		expect(overview).not.toContain('ZUGFeRD');
	});

	it('holds the stack in Windows-1252, the receipts, the overview; numbers stay', async () => {
		const b = books();
		for (const r of b.receipts) await store.receipts.put(r);
		const files = {
			'cid-kabel': new Uint8Array([37, 80, 68, 70, 1]),
			'cid-kabel-2': new Uint8Array([37, 80, 68, 70, 2])
		};
		const blobs = {
			get: async (/** @type {string} */ cid) => files[/** @type {keyof typeof files} */ (cid)]
		};
		const plan = planMonth({ month: '2026-09', ...b, receipts: await store.receipts.list() });
		const { zip, fileName, paths } = await runMonthExport({
			store,
			blobs,
			plan,
			settings: SETTINGS,
			accounts: b.accounts,
			classifications: b.classifications,
			now: () => CREATED
		});
		expect(fileName).toBe('DATEV_2026-09.zip');
		expect(paths).toEqual([
			'HINWEIS.txt',
			'DATEV/EXTF_Buchungsstapel_2026-09.csv',
			'Belege/2026-09-001_Kabelnetz_Beispiel_GmbH.pdf',
			'Belege/2026-09-002_Kabelnetz_Beispiel_GmbH.pdf',
			'Kontoauszuege/KA-2026-09-1200_Konto_A.pdf',
			'Kontoauszuege/KA-2026-09-1210_Konto_B.pdf',
			'Uebersicht_2026-09.csv'
		]);
		const unzipped = unzipSync(zip);
		expect([...unzipped['Belege/2026-09-002_Kabelnetz_Beispiel_GmbH.pdf']]).toEqual([
			37, 80, 68, 70, 2
		]);
		const csv = new TextDecoder('windows-1252').decode(
			unzipped['DATEV/EXTF_Buchungsstapel_2026-09.csv']
		);
		const lines = csv.split('\r\n');
		expect(lines[0].startsWith('"EXTF";700;21;"Buchungsstapel";13;')).toBe(true);
		expect(lines[1].includes('Gegenkonto (ohne BU-Schlüssel)')).toBe(true);
		expect(lines).toHaveLength(2 + 4 + 1);
		// The umlaut is one byte in the file.
		const raw = unzipped['DATEV/EXTF_Buchungsstapel_2026-09.csv'];
		expect(raw.includes(0xfc)).toBe(true);
		expect(raw.includes(0xc3)).toBe(false);
		const bytes = unzipped['Uebersicht_2026-09.csv'];
		expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
		const overview = strFromU8(bytes);
		expect(overview.startsWith('Datum;Betrag;')).toBe(true);
		expect(overview).toContain(
			'01.09.2026;-39,99;Kabelnetz Beispiel GmbH;Konto A ···4711;1200;4925;9;2026-09-001;2026-09-001, 2026-09-002;Von Hand;'
		);
		expect(overview).toContain('nicht im Buchungsstapel');
		expect(overview).toContain('"Kunde ""Nord""; AG"');

		// Each account's statement: a real PDF with the month's bookings and totals.
		const { extractText, getDocumentProxy } = await import('unpdf');
		const statement = unzipped['Kontoauszuege/KA-2026-09-1200_Konto_A.pdf'];
		expect(strFromU8(statement.slice(0, 5))).toBe('%PDF-');
		const { text } = await extractText(await getDocumentProxy(new Uint8Array(statement)), {
			mergePages: true
		});
		for (const part of [
			'Kontoauszug',
			'Konto A ···4711',
			'Sachkonto 1200',
			'Zeitraum 01.09.2026 – 30.09.2026',
			'Auszug-Nr. KA-2026-09-1200',
			'01.09.2026 KABELNETZ 4925 -39,99 2026-09-001',
			'Muster UG · Umbuchung 1360 -500,00 Umbuchung',
			'Abschluss 4970 -9,90 Gebühr',
			'2026-09-001',
			'Eingänge',
			'Ausgänge',
			'Veränderung im Monat -430,89',
			'Ersetzt nicht den Kontoauszug der Bank',
			'Seite 1 von 1'
		]) {
			expect(text).toContain(part);
		}

		// The numbers are kept, and the Verlauf says what went out.
		/** @type {any[]} */
		const stored = await store.receipts.list();
		expect(
			stored
				.filter((r) => r.exportNumber)
				.map((r) => r.exportNumber)
				.sort()
		).toEqual(['2026-09-001', '2026-09-002']);
		const [event] = await store.events.list();
		expect(event).toMatchObject({
			kind: 'export',
			month: '2026-09',
			bookings: 4,
			receipts: 2,
			statements: 2
		});
		// A new receipt linked to the fee later: the old numbers stay, it gets the next.
		const again = planMonth({
			month: '2026-09',
			...b,
			receipts: stored,
			matches: [
				...b.matches,
				{ id: 'M3', transactionId: 'T5', receiptId: 'R-LOOSE', state: 'confirmed', reasons: [] }
			]
		});
		expect(again.numbers.get('R-KABEL')).toBe('2026-09-001');
		expect(again.numbers.get('R-LOOSE')).toBe('2026-09-003');
	});

	it('refuses a blocked month, and names files safely', async () => {
		const b = books();
		const plan = planMonth({ month: '2026-07', ...b });
		await expect(
			runMonthExport({
				store,
				blobs: { get: async () => new Uint8Array() },
				plan,
				settings: SETTINGS,
				accounts: [],
				classifications: {}
			})
		).rejects.toThrow('nicht bereit');
		expect(fileSlug('Müller & Söhne GmbH / Straße')).toBe('Mueller_Soehne_GmbH_Strasse');
		expect(fileSlug('***')).toBe('Beleg');
	});
});

describe('the notice in the ZIP (#1053)', () => {
	it('carries the text, the month, the export time, the app and the confirmation', () => {
		const { name, text } = exportNotice({
			month: '2026-09',
			created: CREATED,
			notice: { acknowledgedAt: '2026-10-02T08:30:00.000Z', version: 'export-1', app: 'v0.64.0' }
		});
		expect(name).toBe('HINWEIS.txt');
		expect(text).toContain('noch in Entwicklung');
		expect(text).toContain('nicht von DATEV zertifiziert');
		expect(text).toContain('belege@le-space.de');
		expect(text).toMatch(/Monat:\s+2026-09/);
		expect(text).toMatch(/Exportiert am:\s+2026-10-02T08:30:15.123Z/);
		expect(text).toMatch(/App-Version:\s+v0.64.0/);
		expect(text).toMatch(/Hinweis bestätigt am:\s+2026-10-02T08:30:00.000Z/);
		expect(text).toMatch(/Hinweis-Version:\s+export-1/);
	});

	it('says what it does not know instead of leaving it out', () => {
		const { text } = exportNotice({ month: '2026-09', created: CREATED });
		expect(text).toMatch(/App-Version:\s+unbekannt/);
		expect(text).toMatch(/Hinweis bestätigt am:\s+unbekannt/);
	});
});

describe('a cancelled invoice and its Storno that were never paid (#1319)', () => {
	/** Made up: RE-1001 over 119,00 € in September, its Storno RE-1002. */
	function pair({ stornoDate = '2026-09-20' } = {}) {
		const own = (/** @type {Record<string, any>} */ over) => ({
			source: 'invoice-app',
			status: 'ausgelesen',
			confirmedByUser: true,
			ownInvoice: true,
			vendor: 'Eigene Rechnung',
			customer: 'Wolkenfabrik Hosting GmbH',
			currency: 'EUR',
			mime: 'application/pdf',
			extraction: { document_type: 'invoice' },
			...over
		});
		return [
			own({
				id: 'R-INV',
				invoiceNumber: 'RE-1001',
				documentDate: '2026-09-02',
				amountCents: 11900,
				fileCid: 'cid-inv',
				xmlCid: 'cid-inv-xml',
				cancellation: { role: 'invoice', with: 'R-STO', number: 'RE-1002' }
			}),
			own({
				id: 'R-STO',
				invoiceNumber: 'RE-1002',
				documentDate: stornoDate,
				amountCents: -11900,
				fileCid: 'cid-sto',
				cancellation: { role: 'storno', with: 'R-INV', number: 'RE-1001' }
			})
		];
	}
	const withPair = (/** @type {any[]} */ extra, /** @type {any[]} */ links = []) => {
		const b = books();
		return { ...b, receipts: [...b.receipts, ...extra], matches: [...b.matches, ...links] };
	};

	it('both go in, numbered last, as a pair in the overview – and in no line', () => {
		const plain = planMonth({ month: '2026-09', ...books() });
		const b = withPair(pair());
		const plan = planMonth({ month: '2026-09', ...b });
		// The Buchungsstapel and the numbers given before are the same as without them.
		expect(plan.lines.map((l) => l.line)).toEqual(plain.lines.map((l) => l.line));
		for (const [id, number] of plain.numbers) expect(plan.numbers.get(id)).toBe(number);
		expect(plan.cancelled.map((c) => [c.receipt.id, c.partner.id])).toEqual([
			['R-INV', 'R-STO'],
			['R-STO', 'R-INV']
		]);
		expect(plan.receipts.map((r) => r.id)).toEqual(expect.arrayContaining(['R-INV', 'R-STO']));
		expect(plan.checks.unlinkedReceipts.map((r) => r.id)).toEqual(['R-LOOSE']);
		expect(plan.checks.cancelledPaid).toEqual([]);
		const csv = overviewCsv(plan, { accounts: ACCOUNTS, classifications: b.classifications });
		const rows = csv.split('\r\n').filter((l) => l.includes('RE-1001'));
		expect(rows).toHaveLength(2);
		expect(rows[0]).toContain('119,00;Wolkenfabrik Hosting GmbH');
		expect(rows[0]).toMatch(/Rechnung RE-1001, storniert durch RE-1002 vom 20\.09\.2026/);
		expect(rows[0]).toContain('XRechnung');
		expect(rows[1]).toContain('-119,00;Wolkenfabrik Hosting GmbH');
		expect(rows[1]).toMatch(/RE-1002, Storno zu Rechnung RE-1001 vom 02\.09\.2026/);
	});

	it('across two months each goes into its own', () => {
		const b = withPair(pair({ stornoDate: '2026-10-03' }));
		const ids = (/** @type {string} */ month) =>
			planMonth({ month, ...b }).cancelled.map((c) => c.receipt.id);
		expect(ids('2026-09')).toEqual(['R-INV']);
		expect(ids('2026-10')).toEqual(['R-STO']);
		expect(ids('2026-11')).toEqual([]);
	});

	it('with a payment linked it is no such pair: the payment’s receipt, and a hint', () => {
		const paid = tx({
			id: 'T-PAID',
			bookedOn: '2026-09-10',
			amountCents: 11900,
			counterparty: 'Wolkenfabrik Hosting GmbH',
			accountId: 'ACC-GLS'
		});
		const b = withPair(pair(), [
			{ id: 'M-PAID', transactionId: 'T-PAID', receiptId: 'R-INV', state: 'confirmed' }
		]);
		const plan = planMonth({
			month: '2026-09',
			...b,
			transactions: [...b.transactions, { ...paid, booking: confirmed('8400') }]
		});
		expect(plan.cancelled).toEqual([]);
		expect(plan.checks.cancelledPaid.map((r) => r.id)).toEqual(['R-INV']);
		expect(plan.receipts.map((r) => r.id)).toContain('R-INV');
		expect(plan.checks.unlinkedReceipts.map((r) => r.id)).toContain('R-STO');
	});

	it('one set aside stays out; not in a crypto package', () => {
		const [inv, sto] = pair();
		const aside = planMonth({
			month: '2026-09',
			...withPair([{ ...inv, status: 'ignoriert', setAside: { reason: 'not-needed' } }, sto])
		});
		expect(aside.cancelled.map((c) => c.receipt.id)).toEqual(['R-STO']);
		expect(aside.receipts.map((r) => r.id)).not.toContain('R-INV');
		const crypto = planMonth({ month: '2026-09', scope: 'crypto', ...withPair(pair()) });
		expect(crypto.cancelled).toEqual([]);
	});

	it('the ZIP holds both files, the XRechnung beside its PDF', async () => {
		const b = withPair(pair());
		const plan = planMonth({ month: '2026-09', ...b });
		const { zip } = await buildMonthZip({
			plan,
			settings: SETTINGS,
			accounts: ACCOUNTS,
			classifications: b.classifications,
			blobs: { get: async (cid) => new TextEncoder().encode(cid) },
			created: CREATED
		});
		const files = unzipSync(zip);
		const inv = plan.numbers.get('R-INV');
		const sto = plan.numbers.get('R-STO');
		expect(strFromU8(files[`Belege/${inv}_Eigene_Rechnung.pdf`])).toBe('cid-inv');
		expect(strFromU8(files[`Belege/${inv}_Eigene_Rechnung.xml`])).toBe('cid-inv-xml');
		expect(strFromU8(files[`Belege/${sto}_Eigene_Rechnung.pdf`])).toBe('cid-sto');
	});
});
