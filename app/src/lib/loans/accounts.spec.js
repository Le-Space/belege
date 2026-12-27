// The ledger accounts of a loan to the company (#1258): proposed from DATEV's
// SKR 03 / SKR 04 or the imported chart, booked only once saved.
import { describe, expect, it } from 'vitest';
import { cleanDatevSettings, defaultDatevSettings } from '../booking/settings.js';
import { suggestBooking } from '../booking/suggest.js';
import {
	LOAN_ACCOUNT_PROPOSALS,
	chartNamedLoanAccounts,
	cleanLoanAccounts,
	loanAccounts,
	loanAccountsValid,
	missingForInterest,
	proposedLoanAccounts
} from './accounts.js';

const skr04 = {
	accounts: [
		{ number: '1460', name: 'Geldtransit' },
		{ number: '3510', name: 'Verbindlichkeiten gegenüber Gesellschaftern' },
		{
			number: '3519',
			name: 'Verbindlichkeiten gegenüber Gesellschaftern für offene Ausschüttungen'
		},
		{ number: '3520', name: 'Verbindlichkeiten gegenüber typisch stillen Gesellschaftern' },
		{ number: '7316', name: 'Zinsen für Gesellschafterdarlehen' }
	]
};

describe('the proposals', () => {
	it('SKR 03 without a chart, as DATEV names the accounts', () => {
		expect(proposedLoanAccounts(null)).toEqual({
			loan: '0730',
			interest: '2114',
			accrued: '1665'
		});
		expect(LOAN_ACCOUNT_PROPOSALS.skr04).toEqual({
			loan: '3510',
			interest: '7316',
			accrued: '3640'
		});
	});

	it('the imported chart’s own accounts by name – the general one, not its neighbours', () => {
		expect(chartNamedLoanAccounts(skr04)).toEqual({ loan: '3510', interest: '7316', accrued: '' });
		// What the chart does not name comes from SKR 04, which this chart is.
		expect(proposedLoanAccounts(skr04).accrued).toBe('3640');
		const own = {
			accounts: [{ number: '0735', name: 'Verbindlichkeiten gegenüber Gesellschaftern' }]
		};
		expect(proposedLoanAccounts(own).loan).toBe('0735');
	});
});

describe('booked only once saved', () => {
	it('nothing saved: every field shows a proposal, nothing may be booked', () => {
		const state = loanAccounts(defaultDatevSettings());
		expect(state.saved).toBeNull();
		expect(state.draft).toEqual({ loan: '0730', interest: '2114', accrued: '1665' });
		expect(state.proposed).toEqual({ loan: true, interest: true, accrued: true });
		expect(missingForInterest(state.saved)).toEqual(['loan', 'interest', 'accrued']);
	});

	it('the loan account alone can be saved; interest is held back until the other two are', () => {
		const saved = cleanLoanAccounts({ loan: '0730', interest: '', accrued: 'x' });
		expect(saved).toEqual({ loan: '0730', interest: '', accrued: '' });
		expect(missingForInterest(saved)).toEqual(['interest', 'accrued']);
		const state = loanAccounts({ loanAccounts: saved });
		expect(state.proposed).toEqual({ loan: false, interest: true, accrued: true });
		expect(state.draft.interest).toBe('2114');
		const all = cleanLoanAccounts({ loan: '0730', interest: '2114', accrued: '1665' });
		expect(missingForInterest(all)).toEqual([]);
	});

	it('no loan account, nothing saved', () => {
		expect(cleanLoanAccounts({ loan: '', interest: '2114', accrued: '1665' })).toBeNull();
		expect(cleanLoanAccounts(null)).toBeNull();
	});

	it('what is typed: a loan account, the others an account or empty', () => {
		expect(loanAccountsValid({ loan: '0730', interest: '', accrued: '' })).toBe(true);
		expect(loanAccountsValid({ loan: '0730', interest: '21', accrued: '' })).toBe(false);
		expect(loanAccountsValid({ loan: '', interest: '2114', accrued: '1665' })).toBe(false);
	});

	it('the DATEV settings keep the group through a clean', () => {
		const value = cleanDatevSettings({
			loanAccounts: { loan: '3510', interest: '7316', accrued: '3640' }
		});
		expect(value.loanAccounts).toEqual({ loan: '3510', interest: '7316', accrued: '3640' });
		expect(cleanDatevSettings({}).loanAccounts).toBeNull();
	});
});

describe('a loan booking’s account', () => {
	const tx = {
		id: 't1',
		amountCents: 150000,
		purpose: 'Darlehen',
		counterparty: 'Erika Mustermann'
	};
	const classification = /** @type {any} */ ({ kind: 'loan' });

	it('none while no loan account is saved', () => {
		expect(suggestBooking(tx, { classification }).account).toBeNull();
	});

	it('the saved loan account, without a tax key – for a payout and a repayment', () => {
		const s = suggestBooking(tx, { classification, loanAccount: '0730' });
		expect(s).toMatchObject({ account: '0730', taxKey: '', source: 'loan' });
		const back = suggestBooking(
			{ ...tx, amountCents: -100000 },
			{ classification, loanAccount: '0730' }
		);
		expect(back.account).toBe('0730');
	});

	it('a payment with an interest part is proposed against the loan account: the export splits it', () => {
		const both = /** @type {any} */ ({ kind: 'loan', interestCents: 2406 });
		const s = suggestBooking(
			{ ...tx, amountCents: -102406 },
			{ classification: both, loanAccount: '0730', loanInterestAccount: '1665' }
		);
		expect(s).toMatchObject({ account: '0730', source: 'loan' });
	});

	it('interest paid goes against the accrued interest, never against the loan account', () => {
		const paid = { ...tx, amountCents: -2406, purpose: 'Zinsen 2026' };
		const interest = /** @type {any} */ ({ kind: 'loan', part: 'interest' });
		const s = suggestBooking(paid, {
			classification: interest,
			loanAccount: '0730',
			loanInterestAccount: '1665'
		});
		expect(s).toMatchObject({ account: '1665', taxKey: '', source: 'loan-interest' });
		// The account of accrued interest is not saved: no proposal, not the loan account.
		expect(
			suggestBooking(paid, { classification: interest, loanAccount: '0730' }).account
		).toBeNull();
	});

	it('a booking the person confirmed keeps its account', () => {
		const confirmed = {
			...tx,
			booking: { account: '1590', taxKey: '', confirmedAt: '2026-03-11T00:00:00Z' }
		};
		const s = suggestBooking(confirmed, { classification, loanAccount: '0730' });
		expect(s.account).toBe('1590');
	});
});
