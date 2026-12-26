// The booking day in the books' time zone (#1236): the export, the realised
// result and the statements cut where the Bestandsliste cuts. Made-up books:
// one exchange account and one wallet in FIL, one bank account; made-up
// amounts, rates and moments on both sides of midnight, in winter and summer.

import { describe, expect, it } from 'vitest';
import { countsBy, cutoffAt } from '@le-space/holdings/cutoff';
import { booksDay, booksZone, inBooksDays } from './books-day.js';
import { realisedResults, realisedSum } from './realised.js';
import { planMonth } from '../export/plan.js';
import { statementsOfYear } from '../export/year-statements.js';

/** `1.5` FIL → its smallest unit (18 decimals). @param {string} amount */
const fil = (amount) => {
	const neg = amount.startsWith('-');
	const [i, f = ''] = amount.replace(/^-/, '').split('.');
	const v = BigInt(i + f.padEnd(18, '0'));
	return (neg ? -v : v).toString();
};

const ACCOUNTS = [
	{
		id: 'acc-ex',
		kind: 'exchange',
		source: 'kraken',
		name: 'Konto A',
		asset: 'FIL',
		decimals: 18,
		ledgerAccount: '1340'
	},
	{
		id: 'acc-wallet',
		kind: 'wallet',
		source: 'filecoin',
		name: 'Konto B',
		asset: 'FIL',
		decimals: 18,
		ledgerAccount: '1341'
	},
	{
		id: 'acc-bank',
		kind: 'bank',
		name: 'Konto C',
		asset: 'EUR',
		decimals: 2,
		ledgerAccount: '1200'
	}
];

let n = 0;
/**
 * A confirmed crypto booking as a sync stores it: the day is the UTC day.
 *
 * @param {string} amount signed FIL
 * @param {number} cents signed euro value
 * @param {string} at ISO instant
 * @param {Record<string, any>} [more]
 */
const tx = (amount, cents, at, more = {}) => ({
	id: `tx-${++n}`,
	accountId: 'acc-ex',
	bookedAt: at,
	bookedOn: at.slice(0, 10),
	asset: 'FIL',
	decimals: 18,
	quantity: fil(amount),
	amountCents: cents,
	currency: 'EUR',
	counterparty: 'Wolkenfabrik Hosting GmbH',
	booking: { account: '4900', taxKey: '', confirmedAt: '2026-12-01T00:00:00Z' },
	...more
});

/** @param {any[]} transactions @param {any[]} [accounts] */
const booksOf = (transactions, accounts = ACCOUNTS) => ({
	transactions,
	accounts,
	classifications: {},
	receipts: [],
	matches: []
});

/** The ids the month's export books. @param {string} month @param {any} books @param {object} [more] */
const exported = (month, books, more = {}) =>
	planMonth({ month, ...books, withStatements: false, ...more }).lines.map((l) => l.tx.id);

describe('the day of a moment in the books’ time zone', () => {
	it('is the next day in the last hour of a UTC day in winter', () => {
		expect(booksDay({ bookedOn: '2026-12-31', bookedAt: '2026-12-31T22:59:59Z' })).toBe(
			'2026-12-31'
		);
		expect(booksDay({ bookedOn: '2026-12-31', bookedAt: '2026-12-31T23:00:00Z' })).toBe(
			'2027-01-01'
		);
	});

	it('is the next day in the last two hours of a UTC day in summer', () => {
		expect(booksDay({ bookedOn: '2026-06-30', bookedAt: '2026-06-30T21:59:59Z' })).toBe(
			'2026-06-30'
		);
		expect(booksDay({ bookedOn: '2026-06-30', bookedAt: '2026-06-30T22:00:00Z' })).toBe(
			'2026-07-01'
		);
	});

	it('is the stored day without a moment, and follows another zone', () => {
		expect(booksDay({ bookedOn: '2026-12-31' })).toBe('2026-12-31');
		expect(
			booksDay({ bookedOn: '2027-01-01', bookedAt: '2027-01-01T03:00:00Z' }, 'America/New_York')
		).toBe('2026-12-31');
		expect(booksZone({ timeZone: 'America/New_York' })).toBe('America/New_York');
		expect(booksZone({ timeZone: 'Nowhere/Nothing' })).toBe('Europe/Berlin');
		expect(booksZone(null)).toBe('Europe/Berlin');
	});

	it('moves only a wallet’s or an exchange’s booking, and keeps the source’s day', () => {
		const late = tx('-1', -300, '2026-12-31T23:30:00Z');
		const bank = {
			id: 'bank-1',
			accountId: 'acc-bank',
			bookedOn: '2026-12-31',
			bookedAt: '2026-12-31T23:30:00Z',
			amountCents: -1234
		};
		const early = tx('1', 200, '2026-12-31T10:00:00Z');
		const all = [late, bank, early];
		const out = inBooksDays(all, ACCOUNTS);
		expect(out[0]).toMatchObject({ bookedOn: '2027-01-01', sourceDay: '2026-12-31' });
		expect(out[1]).toBe(bank);
		expect(out[2]).toBe(early);
		// the stored record is not touched, and a second pass changes nothing
		expect(late.bookedOn).toBe('2026-12-31');
		expect(inBooksDays(out, ACCOUNTS)).toBe(out);
		expect(inBooksDays([bank, early], ACCOUNTS)[0]).toBe(bank);
	});
});

describe('the export cuts the year where the Bestandsliste cuts', () => {
	const buy = tx('10', 2000, '2026-03-01T10:00:00Z');
	const before = tx('-1', -300, '2026-12-31T22:30:00Z'); // 23:30 in Berlin
	const after = tx('-2', -700, '2026-12-31T23:30:00Z'); // 00:30 on 01.01. in Berlin
	const books = booksOf([buy, before, after]);
	const cutoff = cutoffAt({ date: '2026-12-31' });

	it('a disposal after midnight in Berlin is January’s, with 01.01. as its day', () => {
		expect(exported('2026-12', books)).toEqual([before.id]);
		expect(exported('2027-01', books)).toEqual([after.id]);
		const line = planMonth({ month: '2027-01', ...books }).lines[0];
		expect(line.line.date).toBe('2027-01-01');
		// the same two sides as the list's cut-off
		expect(countsBy({ at: before.bookedAt }, cutoff)).toBe(true);
		expect(countsBy({ at: after.bookedAt }, cutoff)).toBe(false);
	});

	it('every booking is in exactly one month', () => {
		const months = ['2026-03', '2026-12', '2027-01'].flatMap((m) => exported(m, books));
		expect(months.sort()).toEqual([buy.id, before.id, after.id].sort());
	});

	it('the realised result is in the year of the booking’s day in Berlin', () => {
		const results = realisedResults(books, { method: 'fifo' });
		expect(results.get(after.id)?.day).toBe('2027-01-01');
		expect(results.get(before.id)?.day).toBe('2026-12-31');
		// 1 FIL cost 2.00: sold for 3.00 in 2026; 2 FIL cost 4.00: sold for 7.00 in 2027
		expect(realisedSum(results, { from: '2026-01-01', to: '2026-12-31' }).sum).toBe(100);
		expect(realisedSum(results, { from: '2027-01-01', to: '2027-12-31' }).sum).toBe(300);
	});

	it('a fiscal year ending in June cuts two hours before the UTC day ends', () => {
		const june = tx('-1', -300, '2026-06-30T21:30:00Z'); // 23:30 CEST
		const july = tx('-1', -300, '2026-06-30T22:30:00Z'); // 00:30 CEST on 01.07.
		const b = booksOf([buy, june, july]);
		expect(exported('2026-06', b)).toEqual([june.id]);
		expect(exported('2026-07', b)).toEqual([july.id]);
		const summer = cutoffAt({ date: '2026-06-30' });
		expect(countsBy({ at: june.bookedAt }, summer)).toBe(true);
		expect(countsBy({ at: july.bookedAt }, summer)).toBe(false);
	});

	it('follows the books’ time zone when it is another', () => {
		expect(exported('2026-12', books, { timeZone: 'UTC' })).toEqual([before.id, after.id]);
	});
});

describe('the statements with the source’s balances', () => {
	// The exchange's own balances at the UTC ends: 10 at the start of December,
	// 7 at its end (both disposals), 7 through January.
	const account = {
		...ACCOUNTS[0],
		monthBalances: {
			'2026-12': { opening: fil('10'), closing: fil('7') },
			'2027-01': { opening: fil('7'), closing: fil('7') }
		}
	};
	const accounts = [account, ACCOUNTS[1], ACCOUNTS[2]];
	const buy = tx('10', 2000, '2026-03-01T10:00:00Z');
	const before = tx('-1', -300, '2026-12-31T22:30:00Z');
	const after = tx('-2', -700, '2026-12-31T23:30:00Z');
	const books = booksOf([buy, before, after], accounts);

	it('December ends with what the books count by then, January starts with it', () => {
		const december = planMonth({ month: '2026-12', ...books }).statements[0];
		expect(december.lines.map((l) => l.tx.id)).toEqual([before.id]);
		expect(december.balances?.opening.units).toBe(fil('10'));
		expect(december.balances?.closing.units).toBe(fil('9'));
		expect(december.balances?.check?.status).toBe('ok');
		const january = planMonth({ month: '2027-01', ...books }).statements[0];
		expect(january.lines.map((l) => l.tx.id)).toEqual([after.id]);
		expect(january.balances?.opening.units).toBe(fil('9'));
		expect(january.balances?.closing.units).toBe(fil('7'));
		expect(january.balances?.check?.status).toBe('ok');
	});

	it('a movement missing in the books still shows as a gap', () => {
		// the one after midnight is not booked: the source's December still ends with 7
		const december = planMonth({ month: '2026-12', ...booksOf([buy, before], accounts) })
			.statements[0];
		expect(december.balances?.closing.units).toBe(fil('7'));
		expect(december.balances?.check).toMatchObject({ status: 'open', by: 'month' });
	});

	it('the year’s statement ends with the same balance', () => {
		const [year] = statementsOfYear({ year: 2026, ...books });
		expect(year.lines.map((l) => l.tx.id)).toEqual([buy.id, before.id]);
		expect(year.balances?.closing.units).toBe(fil('9'));
	});
});
