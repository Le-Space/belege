import { describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';

import { buildStatement, periodMonths, yearPeriod, yearStatements } from './statement.js';
import {
	accountYearStatement,
	statementsOfYear,
	yearStatementFile,
	yearStatementsZip
} from './year-statements.js';

// Made-up books: a bank account, an exchange account with the source's month
// balances, one without a booking in 2026, and one set up after it.
const accounts = [
	{
		id: 'bank',
		name: 'Account A',
		source: 'camt',
		currency: 'EUR',
		ledgerAccount: '1200',
		decimals: 2,
		balance: '100.00',
		balanceOn: '2027-01-15',
		createdAt: '2025-03-01T00:00:00Z'
	},
	{
		id: 'ex',
		name: 'Exchange A FIL',
		source: 'kraken',
		kind: 'exchange',
		asset: 'FIL',
		decimals: 18,
		currency: 'EUR',
		ledgerAccount: '1210',
		createdAt: '2025-06-01T00:00:00Z',
		monthBalances: {
			'2025-11': { opening: '0', closing: '2000000000000000000' },
			'2026-02': { opening: '2000000000000000000', closing: '5000000000000000000' },
			'2026-07': { closing: '4500000000000000000' }
		}
	},
	{
		id: 'quiet',
		name: 'Exchange A ETH',
		source: 'kraken',
		kind: 'exchange',
		asset: 'ETH',
		decimals: 18,
		currency: 'EUR',
		ledgerAccount: '1211',
		createdAt: '2025-06-01T00:00:00Z',
		monthBalances: { '2025-08': { opening: '0', closing: '1500000000000000000' } }
	},
	{
		id: 'later',
		name: 'Wallet B',
		kind: 'wallet',
		asset: 'FIL',
		decimals: 18,
		currency: 'EUR',
		createdAt: '2027-02-01T00:00:00Z',
		balance: '0',
		balanceOn: '2027-03-01'
	}
];

/**
 * @param {Record<string, any>} o
 * @returns {Record<string, any>}
 */
const tx = (o) => ({
	source: 'camt',
	currency: 'EUR',
	counterparty: 'Wolkenfabrik Hosting GmbH',
	purpose: 'Rechnung 1',
	deleted: false,
	...o
});
const fil = (
	/** @type {string} */ id,
	/** @type {string} */ day,
	/** @type {string} */ q,
	cents = 0
) =>
	tx({
		id,
		accountId: 'ex',
		source: 'kraken',
		bookedOn: day,
		amountCents: cents,
		quantity: q,
		decimals: 18,
		asset: 'FIL',
		counterparty: 'Kraken'
	});

const books = {
	transactions: [
		tx({ id: 'b1', accountId: 'bank', bookedOn: '2026-01-10', amountCents: -1234 }),
		tx({ id: 'b2', accountId: 'bank', bookedOn: '2026-06-30', amountCents: 5000 }),
		tx({ id: 'b3', accountId: 'bank', bookedOn: '2027-01-05', amountCents: -766 }),
		fil('f1', '2026-02-12', '3000000000000000000', 1200),
		fil('f2', '2026-07-01', '-500000000000000000', -150),
		tx({
			id: 'spam',
			accountId: 'ex',
			bookedOn: '2026-05-01',
			amountCents: 0,
			counterparty: 'Stromwerk Test AG'
		})
	],
	accounts,
	receipts: [],
	matches: [],
	classifications: /** @type {Record<string, any>} */ ({ spam: { kind: 'token-spam' } })
};

describe('the statements of a year', () => {
	it('one per account that existed by the year’s end, also without a booking in it', () => {
		const all = statementsOfYear({ year: 2026, ...books });
		expect(all.map((s) => s.number)).toEqual(['KJ-2026-1200', 'KJ-2026-1210', 'KJ-2026-1211']);
		expect(all.every((s) => s.period.kind === 'year' && s.month === '')).toBe(true);
		expect(all[0].period).toMatchObject({ from: '2026-01-01', to: '2026-12-31' });
	});

	it('every booking of the year, none from the year after, no fake token', () => {
		const [bank, ex] = statementsOfYear({ year: 2026, ...books });
		expect(bank.lines.map((l) => l.tx.id)).toEqual(['b1', 'b2']);
		expect(bank.totals).toMatchObject({ inCents: 5000, outCents: -1234, netCents: 3766 });
		expect(ex.lines.map((l) => l.tx.id)).toEqual(['f1', 'f2']);
	});

	it('a bank account: the balance worked back from the one it reported last', () => {
		const bank = accountYearStatement({ year: 2026, accountId: 'bank', ...books });
		// 100,00 today, −7,66 booked after the year: 107,66 at its end, 70,00 at its start.
		expect(bank?.balances?.closing).toMatchObject({ cents: 10766, source: 'derived' });
		expect(bank?.balances?.opening).toMatchObject({ cents: 7000, source: 'derived' });
	});

	it('the source’s balances: the end of the last month before the year, the last month in it', () => {
		const ex = accountYearStatement({ year: 2026, accountId: 'ex', ...books });
		expect(ex?.balances?.opening).toMatchObject({ units: '2000000000000000000', source: 'kraken' });
		expect(ex?.balances?.closing).toMatchObject({ units: '4500000000000000000', source: 'kraken' });
		// 2 + 3 − 0,5 = 4,5: the year's bookings lead to the end.
		expect(ex?.balances?.check).toMatchObject({ status: 'ok', by: 'month' });
	});

	it('an account without a booking in the year confirms its balance', () => {
		const quiet = accountYearStatement({ year: 2026, accountId: 'quiet', ...books });
		expect(quiet?.lines).toEqual([]);
		expect(quiet?.balances?.opening.units).toBe('1500000000000000000');
		expect(quiet?.balances?.closing.units).toBe('1500000000000000000');
		expect(quiet?.balances?.check?.status).toBe('ok');
	});

	it('a gap in the year shows: the source’s end is not what the bookings give', () => {
		const ex = accountYearStatement({
			year: 2026,
			accountId: 'ex',
			...books,
			transactions: books.transactions.filter((t) => t.id !== 'f2')
		});
		expect(ex?.balances?.check).toMatchObject({
			status: 'open',
			difference: { units: '-500000000000000000' }
		});
	});

	it('an account set up after the year, an unknown account, a wrong year: none', () => {
		expect(accountYearStatement({ year: 2026, accountId: 'later', ...books })).toBeNull();
		expect(accountYearStatement({ year: 2026, accountId: 'nope', ...books })).toBeNull();
		expect(accountYearStatement({ year: 2026, accountId: '', ...books })).toBeNull();
		expect(statementsOfYear({ year: '26', ...books })).toEqual([]);
	});

	it('the month’s statement stays the month’s', () => {
		const month = buildStatement({
			month: '2026-02',
			account: accounts[1],
			index: 0,
			transactions: books.transactions,
			classifications: {},
			receiptNumbers: new Map()
		});
		expect(month.number).toBe('KA-2026-02-1210');
		expect(month.month).toBe('2026-02');
		expect(month.period.kind).toBe('month');
		expect(month.balances?.opening).toMatchObject({
			units: '2000000000000000000',
			source: 'kraken'
		});
		expect(month.balances?.closing).toMatchObject({
			units: '5000000000000000000',
			source: 'kraken'
		});
	});

	it('the fallback number is the account’s position, as in a month', () => {
		const [one] = yearStatements({
			year: 2026,
			accounts: [{ ...accounts[0], ledgerAccount: undefined }],
			transactions: books.transactions,
			classifications: {},
			receiptNumbers: new Map()
		});
		expect(one.number).toBe('KJ-2026-1');
	});
});

describe('a fiscal year that does not start in January', () => {
	it('runs from its start month to the month before, named by the year it starts in', () => {
		const p = yearPeriod(2025, 7);
		expect(p).toMatchObject({ key: '2025-26', from: '2025-07-01', to: '2026-06-30' });
		expect(periodMonths(p)).toHaveLength(12);
		expect(periodMonths(p)[0]).toBe('2025-07');
		expect(periodMonths(p)[11]).toBe('2026-06');
		expect(yearPeriod(2026)).toMatchObject({ key: '2026', from: '2026-01-01', to: '2026-12-31' });
		expect(yearPeriod(2024, 3).to).toBe('2025-02-28');
	});

	it('its statements take its bookings and its balances', () => {
		const bank = accountYearStatement({ year: 2025, startMonth: 7, accountId: 'bank', ...books });
		expect(bank?.number).toBe('KJ-2025-26-1200');
		expect(bank?.lines.map((l) => l.tx.id)).toEqual(['b1', 'b2']);
		// Nothing booked between 1 July 2026 and the end of 2026: 107,66 at 30 June 2026.
		expect(bank?.balances?.closing.cents).toBe(10766);
		const ex = accountYearStatement({ year: 2025, startMonth: 7, accountId: 'ex', ...books });
		// No month before the year known: the start of its first month in it.
		expect(ex?.balances?.opening.units).toBe('0');
		expect(ex?.balances?.closing.units).toBe('5000000000000000000');
		// The 2 FIL of November 2025 have no booking here: the year shows the gap.
		expect(ex?.balances?.check).toMatchObject({
			status: 'open',
			difference: { units: '2000000000000000000' }
		});
	});
});

describe('as files', () => {
	it('one account as a PDF, all accounts as a ZIP', async () => {
		const created = new Date('2027-01-20T08:00:00Z');
		const all = statementsOfYear({ year: 2026, ...books });
		const one = await yearStatementFile(all[1], { created });
		expect(new TextDecoder('latin1').decode(one.bytes.subarray(0, 5))).toBe('%PDF-');
		expect(one.fileName).toBe('Jahresauszug_KJ-2026-1210_Exchange_A_FIL.pdf');

		const { zip, fileName, paths } = await yearStatementsZip(all, 2026, { created });
		expect(fileName).toBe('Jahresauszuege_2026.zip');
		expect(paths).toHaveLength(3);
		const files = unzipSync(zip);
		expect(Object.keys(files).sort()).toEqual([...paths].sort());
		const text = new TextDecoder('latin1').decode(files[paths[2]]);
		expect(text.startsWith('%PDF-')).toBe(true);
	});
});
