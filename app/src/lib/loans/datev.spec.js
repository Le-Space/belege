// The year's interest as DATEV lines of the closing export (#1258). Made-up
// figures, as in interest.spec.js: 32,00 € of interest for 2026.
import { describe, expect, it } from 'vitest';
import { yearPeriod } from '../export/statement.js';
import { bookingLine } from '../export/datev.js';
import { loanDocumentPath, loanYearEndLines } from './datev.js';

const transactions = [
	{ id: 'a', bookedOn: '2026-03-10', amountCents: 150000 },
	{ id: 'b', bookedOn: '2026-05-02', amountCents: 60000 },
	{ id: 'c', bookedOn: '2026-07-15', amountCents: -100000 },
	{ id: 'm', bookedOn: '2026-04-01', amountCents: 50000 }
];
/** @type {any} */
const classifications = {
	a: { kind: 'loan', lenderId: 'L1' },
	b: { kind: 'loan', lenderId: 'L1' },
	c: { kind: 'loan', lenderId: 'L1' },
	m: { kind: 'loan', lenderId: 'L2' }
};
/** @type {import('./lenders.js').Lender} */
const erika = {
	id: 'L1',
	number: 1,
	name: 'Erika Mustermann',
	ibans: [],
	addresses: [],
	rates: [{ from: '2026-07-01', percent: '3.5' }],
	dayCount: 'act/act'
};
/** @type {import('./lenders.js').Lender} */
const max = { ...erika, id: 'L2', number: 2, name: 'Max Mustermann', rates: [] };
const accounts = { loan: '0730', interest: '2114', accrued: '1665' };
const period = yearPeriod(2026, 1);
const base = { transactions, classifications, accounts, period };

describe('loanYearEndLines', () => {
	it('one line per lender at the balance-sheet date: expense against accrued interest', () => {
		const r = loanYearEndLines({ ...base, settings: { lenders: [erika], defaultPercent: '2' } });
		expect(r.lines).toEqual([
			{
				key: 'loan:L1:2026',
				line: {
					amountCents: 3200,
					account: '2114',
					contra: '1665',
					taxKey: '',
					date: '2026-12-31',
					receiptNumber: 'DK-2026-1',
					text: 'Zinsen Darlehen Erika Mustermann 2026'
				}
			}
		]);
		// Soll on the expense account, with the loan account's number in Belegfeld 1.
		const csv = bookingLine(r.lines[0].line);
		expect(csv).toContain('32,00;"S"');
		expect(csv).toContain('"DK-2026-1"');
		expect(r.held).toEqual([]);
		expect(r.documents).toHaveLength(1);
		expect(r.documents[0]).toMatchObject({ number: 'DK-2026-1', lender: erika });
		expect(r.documents[0].interest.interestCents).toBe(3200);
		expect(r.documents[0].timeline.closingCents).toBe(110000);
		expect(loanDocumentPath('DK-2026-1')).toBe('Darlehen/Darlehenskonto_DK-2026-1.pdf');
	});

	it('held back with the reason: no rate, no euro value, accounts not saved', () => {
		const noRate = loanYearEndLines({
			...base,
			settings: { lenders: [erika, max], defaultPercent: null }
		});
		expect(noRate.lines).toEqual([]);
		expect(noRate.held.map((h) => [h.lender.id, h.reason])).toEqual([
			['L1', 'no-rate'],
			['L2', 'no-rate']
		]);

		const unpriced = loanYearEndLines({
			...base,
			transactions: [
				...transactions,
				{ id: 'd', bookedOn: '2026-08-01', amountCents: 0, rateMissing: true }
			],
			classifications: { ...classifications, d: { kind: 'loan', lenderId: 'L1' } },
			settings: { lenders: [erika], defaultPercent: '2' }
		});
		expect(unpriced.held.map((h) => h.reason)).toEqual(['unpriced']);

		for (const saved of [null, { loan: '0730', interest: '', accrued: '' }]) {
			const r = loanYearEndLines({
				...base,
				accounts: saved,
				settings: { lenders: [erika], defaultPercent: '2' }
			});
			expect(r.lines).toEqual([]);
			expect(r.held.map((h) => h.reason)).toEqual(['accounts']);
		}
	});

	it('no line without interest: interest-free, no loan, a loan that starts later', () => {
		const free = loanYearEndLines({
			...base,
			settings: { lenders: [{ ...erika, rates: [] }], defaultPercent: '0' }
		});
		expect(free).toEqual({ lines: [], held: [], documents: [] });
		const nobody = { ...erika, id: 'L9', number: 9 };
		expect(
			loanYearEndLines({ ...base, settings: { lenders: [nobody], defaultPercent: null } })
		).toEqual({ lines: [], held: [], documents: [] });
		expect(
			loanYearEndLines({
				...base,
				period: yearPeriod(2025, 1),
				settings: { lenders: [erika], defaultPercent: null }
			})
		).toEqual({ lines: [], held: [], documents: [] });
	});

	it('a split fiscal year has its own key and number', () => {
		const r = loanYearEndLines({
			...base,
			period: yearPeriod(2025, 7),
			settings: { lenders: [erika], defaultPercent: '2' }
		});
		expect(r.lines[0].key).toBe('loan:L1:2025-26');
		expect(r.lines[0].line).toMatchObject({ date: '2026-06-30', receiptNumber: 'DK-2025-26-1' });
	});
});
