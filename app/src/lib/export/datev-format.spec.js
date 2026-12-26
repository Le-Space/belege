// The Buchungsstapel against DATEV's own format description (#1241): the
// whole header, the order of the 125 columns, and every field a booking line
// carries, checked with the expressions of DATEV's developer portal
// (datev-format.fixtures.js). Made-up bookings, no real data.

import { describe, expect, it } from 'vitest';
import {
	COLUMNS,
	HEADER_FIELDS,
	LOCKED,
	bookingLine,
	buchungsstapel,
	headerLine
} from './datev.js';
import {
	DATEV_COLUMNS,
	DATEV_HEADER,
	DATEV_HEADER_EXAMPLE,
	HEADING_IN_FILE
} from './datev-format.fixtures.js';
import {
	DEFAULT_CREDITOR_ACCOUNT,
	DEFAULT_DEBTOR_ACCOUNT,
	cleanDatevSettings,
	personalAccount
} from '../booking/settings.js';
import { invoicePlannedLines } from './invoice-bookings.js';

/** DATEV's example: consultant 29098, client 55003, four-digit accounts, SKR 03. */
const SETTINGS = cleanDatevSettings({
	consultantNumber: '29098',
	clientNumber: '55003',
	accountLength: 4,
	accountChart: '03'
});
const CREATED = new Date(Date.UTC(2024, 0, 30, 14, 4, 40, 439));

/** A header line's fields; none of them holds a ";" here. @param {string} line */
const fieldsOf = (line) => line.split(';');

/** @param {Partial<import('./datev.js').BookingLine>} [more] */
const booking = (more = {}) => ({
	amountCents: -1234,
	account: '1200',
	contra: '4930',
	taxKey: '9',
	date: '2024-08-05',
	receiptNumber: '2024-08-001',
	text: 'Wolkenfabrik Hosting GmbH',
	...more
});

describe('the header against DATEV’s description', () => {
	const ours = fieldsOf(
		headerLine({ settings: SETTINGS, month: '2024-08', created: CREATED, label: 'Buchungsstapel' })
	);
	const theirs = fieldsOf(DATEV_HEADER_EXAMPLE);

	it('31 fields, each as its expression asks', () => {
		expect(DATEV_HEADER).toHaveLength(31);
		expect(ours).toHaveLength(HEADER_FIELDS);
		expect(theirs).toHaveLength(31);
		DATEV_HEADER.forEach(([name, expression], i) => {
			expect(ours[i], `header field ${i + 1} ${name}`).toMatch(new RegExp(expression));
			// the fixture itself: DATEV's example fits DATEV's expressions
			expect(theirs[i], `DATEV's example, field ${i + 1} ${name}`).toMatch(new RegExp(expression));
		});
	});

	it('is DATEV’s example field for field, but for the period’s start and the Diktatkürzel', () => {
		const differ = ours.flatMap((v, i) => (v === theirs[i] ? [] : [i + 1]));
		// 15: the example's stack runs from January, ours is one month; 18: no Diktatkürzel
		expect(differ).toEqual([15, 18]);
		expect(ours[14]).toBe('20240801');
		expect(ours[17]).toBe('""');
	});

	it('1. Herkunft (field 8) is "RE"', () => {
		expect(ours[7]).toBe('"RE"');
	});

	it('2. Sachkontenrahmen (field 27): "03", "04", or empty where the books name none', () => {
		const chart = (/** @type {string | undefined} */ accountChart) =>
			fieldsOf(
				headerLine({
					settings: cleanDatevSettings({ accountChart }),
					month: '2024-08',
					created: CREATED,
					label: 'Belege 2024-08'
				})
			)[26];
		expect(chart('03')).toBe('"03"');
		expect(chart('04')).toBe('"04"');
		expect(chart(undefined)).toBe('""');
		expect(chart('07')).toBe('""');
		expect(cleanDatevSettings({}).accountChart).toBe('');
	});

	it('the empty text fields are "" as in DATEV’s example (10, 24, 30, 31)', () => {
		for (const n of [10, 24, 30, 31]) expect(ours[n - 1], `field ${n}`).toBe('""');
	});
});

describe('the columns against DATEV’s description', () => {
	it('125 columns in DATEV’s order', () => {
		expect(DATEV_COLUMNS).toHaveLength(125);
		expect(COLUMNS).toHaveLength(125);
		const norm = (/** @type {string} */ s) => s.replace(/\s*[–-]\s*(?=Art|Inhalt)/, ' ');
		DATEV_COLUMNS.forEach(([name], i) => {
			const inFile = /** @type {Record<string, string>} */ (HEADING_IN_FILE)[name] ?? name;
			expect(norm(COLUMNS[i]), `column ${i + 1}`).toBe(inFile);
		});
		// the numbers the description names
		expect(COLUMNS[113]).toBe('Festschreibung');
		expect(COLUMNS[114]).toBe('Leistungsdatum');
		expect(COLUMNS[115]).toBe('Datum Zuord. Steuerperiode');
	});

	/**
	 * Every field written, against its expression. Two differences to the
	 * portal's print are left as they were, since no import was tried yet and
	 * nobody reported one failing (docs/export.md lists them as unverified): a
	 * field without content is completely empty where the expression would
	 * take `""`, and a BU key has one to four digits where the expression
	 * prints exactly four.
	 *
	 * @param {string} line
	 */
	function expectDocumented(line) {
		// no ";" inside a text field in these lines
		const fields = line.split(';');
		expect(fields).toHaveLength(125);
		fields.forEach((value, i) => {
			if (value === '') return;
			const [name, expression] = DATEV_COLUMNS[i];
			const source = name === 'BU-Schlüssel' ? '^(["]\\d{1,4}["])$' : expression;
			expect(value, `column ${i + 1} ${name}`).toMatch(new RegExp(source));
		});
		return fields;
	}

	it('a plain booking, one with a cost centre and Beleginfo, one without a BU key', () => {
		expectDocumented(bookingLine(booking()));
		expectDocumented(
			bookingLine(
				booking({
					amountCents: 250000,
					taxKey: '',
					costCentre: 'WALLET A',
					receiptInfo: '2024-08-002',
					info: [{ kind: 'Kurs', text: '1 FIL = 4,00 EUR' }]
				})
			)
		);
	});

	it('3. Festschreibung: 0 in the header and in column 114 of every booking', () => {
		const csv = buchungsstapel({
			settings: SETTINGS,
			month: '2024-08',
			created: CREATED,
			lines: [booking(), booking({ amountCents: 990, taxKey: '' })]
		});
		const [header, , ...lines] = csv.trimEnd().split('\r\n');
		expect(LOCKED).toBe('0');
		expect(fieldsOf(header)[20]).toBe('0');
		expect(lines).toHaveLength(2);
		for (const line of lines) expect(expectDocumented(line)[113]).toBe('0');
	});

	it('5. a Leistungsdatum (115) never without Datum Zuord. Steuerperiode (116)', () => {
		const alone = expectDocumented(bookingLine(booking({ serviceDate: '2024-07-31' })));
		expect(alone[114]).toBe('31072024');
		expect(alone[115]).toBe('31072024');
		const both = expectDocumented(
			bookingLine(booking({ serviceDate: '2024-07-31', taxPeriodDate: '2024-08-05' }))
		);
		expect(both[114]).toBe('31072024');
		expect(both[115]).toBe('05082024');
		// neither without a Leistungsdatum
		const none = expectDocumented(bookingLine(booking({ taxPeriodDate: '2024-08-05' })));
		expect(none[114]).toBe('');
		expect(none[115]).toBe('');
	});

	it('5. an invoice booking: the supply’s day for an own invoice, the later day for a supplier’s', () => {
		const planned = {
			tx: { id: 'tx-1', bookedOn: '2024-08-20', amountCents: -11900, currency: 'EUR' },
			line: booking({ amountCents: -11900, date: '2024-08-20' }),
			receipts: []
		};
		const receipt = {
			id: 'r-1',
			documentDate: '2024-08-05',
			amountCents: 11900,
			currency: 'EUR',
			extraction: {
				invoice_date: '2024-08-05',
				gross_amount: 119,
				service_period: { from: '2024-07-01', to: '2024-07-31' }
			}
		};
		const lineOf = (/** @type {boolean} */ own) =>
			/** @type {any} */ (
				invoicePlannedLines({
					planned: /** @type {any} */ (planned),
					receipt,
					share: null,
					settings: { creditor: '70000', debtor: '10000', vatBasis: 'soll', isOwn: () => own },
					zipNumber: '2024-08-001',
					withInvoice: true,
					withPayment: false
				})[0].line
			);
		expect(lineOf(false)).toMatchObject({ serviceDate: '2024-07-31', taxPeriodDate: '2024-08-05' });
		expect(lineOf(true)).toMatchObject({ serviceDate: '2024-07-31', taxPeriodDate: '2024-07-31' });
		expectDocumented(bookingLine(lineOf(false)));
	});
});

describe('4. personal accounts: one digit more than the ledger accounts', () => {
	it('the defaults follow the Sachkontenlänge', () => {
		const of = (/** @type {number} */ accountLength) => {
			const s = cleanDatevSettings({ accountLength });
			return [s.debtorAccount, s.creditorAccount];
		};
		expect(of(4)).toEqual(['10000', '70000']);
		expect(of(5)).toEqual(['100000', '700000']);
		expect(of(6)).toEqual(['1000000', '7000000']);
		expect(of(8)).toEqual(['100000000', '700000000']);
		for (const n of [4, 5, 6, 7, 8])
			for (const account of of(n)) {
				expect(account).toHaveLength(n + 1);
				// Konto / Gegenkonto take it
				expect(account).toMatch(new RegExp(DATEV_COLUMNS[6][1]));
			}
	});

	it('the default stored from before is lengthened, an own account kept', () => {
		// stored with four digits, the Sachkontenlänge raised to five since
		expect(
			cleanDatevSettings({ accountLength: 5, creditorAccount: '70000', debtorAccount: '10000' })
		).toMatchObject({ creditorAccount: '700000', debtorAccount: '100000' });
		// an own personal account of the right length
		expect(personalAccount('712345', 5, DEFAULT_CREDITOR_ACCOUNT)).toBe('712345');
		expect(personalAccount('71234', 4, DEFAULT_CREDITOR_ACCOUNT)).toBe('71234');
		// a ledger account the books put there stays as typed
		expect(personalAccount('1600', 4, DEFAULT_CREDITOR_ACCOUNT)).toBe('1600');
		expect(personalAccount('16000', 5, DEFAULT_CREDITOR_ACCOUNT)).toBe('16000');
		// too long for a personal account, none, or no number: the default
		expect(personalAccount('1234567', 4, DEFAULT_DEBTOR_ACCOUNT)).toBe('10000');
		expect(personalAccount('', 5, DEFAULT_DEBTOR_ACCOUNT)).toBe('100000');
		expect(personalAccount('abc', 4, DEFAULT_DEBTOR_ACCOUNT)).toBe('10000');
	});
});
