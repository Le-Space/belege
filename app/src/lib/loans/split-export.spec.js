// A loan payment that pays both the loan back and interest (#1258) in the
// DATEV export: two lines that add up to it. Made-up figures: 1.024,06 € go
// back to Erika Mustermann, of which 24,06 € are interest.
import { describe, expect, it } from 'vitest';
import { planMonth } from '../export/plan.js';
import { recordLines } from '../export/record.js';
import { lineHint } from '../export/statement.js';

const accounts = [
	{
		id: 'bank',
		kind: 'bank',
		source: 'hibiscus',
		name: 'Konto A',
		currency: 'EUR',
		ledgerAccount: '1200'
	}
];
const paid = {
	id: 'p',
	accountId: 'bank',
	source: 'hibiscus',
	currency: 'EUR',
	bookedOn: '2026-12-20',
	amountCents: -102406,
	counterparty: 'Erika Mustermann',
	purpose: 'wie besprochen',
	booking: { account: '0730', taxKey: '', confirmedAt: '2026-12-21T10:00:00.000Z' },
	loan: { lenderId: 'L1', at: '2026-12-21T10:00:00.000Z', interestCents: 2406 }
};
/** @param {any} tx @param {string} [loanInterestAccount] */
const plan = (tx, loanInterestAccount = '1665') =>
	planMonth({
		month: '2026-12',
		transactions: [tx],
		accounts,
		receipts: [],
		matches: [],
		classifications: { p: { kind: 'loan', via: 'manual', lenderId: 'L1', interestCents: 2406 } },
		withStatements: false,
		loanInterestAccount
	});

describe('a loan payment with an interest part in the export', () => {
	it('two lines that add up to the payment: the loan, and the accrued interest', () => {
		const p = plan(paid);
		expect(
			p.lines.map((l) => [l.loanPart, l.line.amountCents, l.line.account, l.line.contra])
		).toEqual([
			['principal', -100000, '1200', '0730'],
			['interest', -2406, '1200', '1665']
		]);
		expect(p.lines[0].line.text).toMatch(/ Tilgung$/);
		expect(p.lines[1].line.text).toMatch(/ Zinsen$/);
		expect(p.checks.loanSplitHeld).toEqual([]);
		// Each line has an id of its own in the export's record.
		expect(recordLines(p.lines).map((l) => l.id)).toEqual(['tx:p', 'tx:p/loan-interest']);
	});

	it('without the account of accrued interest: one line, and the plan says so', () => {
		const p = plan(paid, '');
		expect(p.lines.map((l) => [l.line.amountCents, l.line.contra])).toEqual([[-102406, '0730']]);
		expect(p.checks.loanSplitHeld.map((tx) => tx.id)).toEqual(['p']);
	});

	it('one line for a plain repayment, and for a part that cannot be', () => {
		for (const loan of [{ lenderId: 'L1' }, { lenderId: 'L1', interestCents: 102406 }]) {
			const p = plan({ ...paid, loan });
			expect(p.lines).toHaveLength(1);
			expect(p.lines[0].loanPart).toBeUndefined();
			expect(p.checks.loanSplitHeld).toEqual([]);
		}
	});

	it('the statement names both parts and their accounts under the booking', () => {
		const p = planMonth({
			month: '2026-12',
			transactions: [paid],
			accounts,
			receipts: [],
			matches: [],
			classifications: { p: { kind: 'loan', via: 'manual', lenderId: 'L1', interestCents: 2406 } },
			loanInterestAccount: '1665'
		});
		expect(p.lineInfo.get('p')?.loan).toEqual({
			principalCents: -100000,
			interestCents: -2406,
			account: '1665'
		});
		const [line] = p.statements[0].lines.filter((l) => l.hint);
		expect(line.hint).toBe('davon Tilgung 1000,00 € auf Konto 0730, Zinsen 24,06 € auf Konto 1665');
		expect(lineHint({ out: true, info: p.lineInfo.get('p') ?? null, costUnknown: false })).toBe(
			line.hint
		);
	});

	it('the statement says nothing where the export writes one line', () => {
		expect(plan(paid, '').lineInfo.get('p')?.loan).toBeUndefined();
		expect(plan({ ...paid, loan: { lenderId: 'L1' } }).lineInfo.get('p')?.loan).toBeUndefined();
	});
});
