// The lenders of the company's loans and the mark on a booking (#1258).
import { describe, expect, it } from 'vitest';
import {
	addLender,
	cleanLoanSettings,
	isInterestPayment,
	lenderOf,
	loanDirection,
	loanMark,
	loanParts,
	splitInterestCents,
	updateLender,
	withDefaultRate
} from './lenders.js';

/** @type {import('./lenders.js').Lender} */
const erika = {
	id: 'L1',
	number: 1,
	name: 'Erika Mustermann',
	ibans: ['DE00000000000000000001'],
	addresses: ['4AdUndXHHZexampleAddress'],
	rates: [],
	dayCount: 'act/act'
};
/** @type {import('./lenders.js').Lender} */
const max = {
	id: 'L2',
	number: 2,
	name: 'Max Mustermann',
	ibans: [],
	addresses: [],
	rates: [],
	dayCount: 'act/act'
};

describe('cleanLoanSettings', () => {
	it('keeps lenders with an id, a name and a number of their own', () => {
		expect(cleanLoanSettings(null)).toEqual({ lenders: [], defaultPercent: null });
		const { lenders } = cleanLoanSettings({
			lenders: [
				{ ...erika, ibans: ['de00 0000 0000 0000 0000 01', 'DE00000000000000000001'] },
				{ id: 'L1', number: 3, name: 'Twice' },
				{ id: 'L3', number: 1, name: 'Number taken' },
				{ id: 'L4', number: 4, name: ' ' },
				max
			]
		});
		expect(lenders).toEqual([erika, max]);
	});
});

describe('addLender', () => {
	it('numbers from 1 and never reuses a number', () => {
		const first = addLender(null, ' Erika  Mustermann ', () => 'A');
		expect(first.lender).toEqual({
			id: 'A',
			number: 1,
			name: 'Erika Mustermann',
			ibans: [],
			addresses: [],
			rates: [],
			dayCount: 'act/act'
		});
		const gap = addLender({ lenders: [{ ...max, number: 7 }] }, 'Erika Mustermann', () => 'B');
		expect(gap.lender?.number).toBe(8);
	});

	it('does not add the same name twice, or an empty one', () => {
		const again = addLender({ lenders: [erika] }, 'erika mustermann', () => 'X');
		expect(again.lender).toEqual(erika);
		expect(again.settings.lenders).toHaveLength(1);
		expect(addLender(null, '  ').lender).toBeNull();
	});
});

describe('updateLender', () => {
	it('changes the name, IBANs and addresses; the id and the number stay', () => {
		const next = updateLender({ lenders: [erika, max] }, 'L2', {
			name: ' Max  Beispiel ',
			ibans: ['de00 0000 0000 0000 0000 02', ''],
			addresses: ['8exampleAddress', '8exampleAddress']
		});
		expect(next?.lenders[1]).toEqual({
			id: 'L2',
			number: 2,
			name: 'Max Beispiel',
			ibans: ['DE00000000000000000002'],
			addresses: ['8exampleAddress'],
			rates: [],
			dayCount: 'act/act'
		});
		expect(next?.lenders[0]).toEqual(erika);
	});

	it('refuses an empty name, another lender’s name and an unknown lender', () => {
		const fields = { ibans: [], addresses: [] };
		expect(updateLender({ lenders: [erika, max] }, 'L2', { ...fields, name: ' ' })).toBeNull();
		expect(
			updateLender({ lenders: [erika, max] }, 'L2', { ...fields, name: 'erika mustermann' })
		).toBeNull();
		expect(updateLender({ lenders: [erika] }, 'L9', { ...fields, name: 'Wer' })).toBeNull();
	});
});

describe('rates', () => {
	it('a lender’s own rates and day count are kept, cleaned; without them they stay', () => {
		const fields = { name: 'Max Mustermann', ibans: [], addresses: [] };
		const next = updateLender({ lenders: [erika, max], defaultPercent: '2' }, 'L2', {
			...fields,
			rates: [
				{ from: '2026-07-01', percent: '3,5' },
				{ from: 'x', percent: '1' }
			],
			dayCount: '30/360'
		});
		expect(next?.lenders[1]).toMatchObject({
			rates: [{ from: '2026-07-01', percent: '3.5' }],
			dayCount: '30/360'
		});
		expect(next?.defaultPercent).toBe('2');
		expect(updateLender(next, 'L2', fields)?.lenders[1].rates).toHaveLength(1);
	});

	it('the default rate: set, interest-free, taken away; what is no rate is refused', () => {
		expect(withDefaultRate({ lenders: [erika] }, '2,5 %')).toEqual({
			lenders: [erika],
			defaultPercent: '2.5'
		});
		expect(withDefaultRate(null, '0')?.defaultPercent).toBe('0');
		expect(withDefaultRate({ defaultPercent: '2' }, ' ')?.defaultPercent).toBeNull();
		expect(withDefaultRate(null, 'viel')).toBeNull();
		// A new lender keeps the default.
		expect(
			addLender({ defaultPercent: '2' }, 'Erika Mustermann', () => 'A').settings.defaultPercent
		).toBe('2');
	});
});

describe('lenderOf', () => {
	const lenders = [erika, max];
	it('by IBAN, by wallet address, by every word of the name', () => {
		expect(lenderOf({ counterpartyIban: 'DE00 0000 0000 0000 0000 01' }, lenders)).toBe(erika);
		expect(lenderOf({ counterpartyAddress: '4adundxhhzexampleaddress' }, lenders)).toBe(erika);
		expect(lenderOf({ counterparty: 'MUSTERMANN, ERIKA' }, lenders)).toBe(erika);
		expect(lenderOf({ counterparty: 'Max Mustermann' }, lenders)).toBe(max);
	});

	it('none when nothing fits or two fit', () => {
		expect(lenderOf({ counterparty: 'Mustermann' }, lenders)).toBeNull();
		expect(lenderOf({ counterparty: 'Erika und Max Mustermann' }, lenders)).toBeNull();
		expect(lenderOf({ counterparty: 'Wolkenfabrik Hosting GmbH' }, lenders)).toBeNull();
		expect(lenderOf({ counterparty: 'Erika Mustermann' }, [])).toBeNull();
	});
});

describe('the mark on a booking', () => {
	it('names the lender; money in is a payout, money out a repayment', () => {
		expect(loanMark({ loan: { lenderId: 'L1', at: '2026-03-10T00:00:00Z' } })).toEqual({
			lenderId: 'L1',
			interest: false,
			interestCents: 0
		});
		expect(loanMark({ loan: null })).toBeNull();
		expect(loanMark({})).toBeNull();
		expect(loanDirection({ amountCents: 150000 })).toBe('payout');
		expect(loanDirection({ amountCents: -100000 })).toBe('repayment');
	});

	it('money out can be marked as a payment of interest; money in never is one', () => {
		const loan = { lenderId: 'L1', part: 'interest' };
		expect(loanMark({ amountCents: -2400, loan })?.interest).toBe(true);
		expect(loanMark({ amountCents: 150000, loan })?.interest).toBe(false);
		expect(isInterestPayment({ kind: 'loan', part: 'interest' })).toBe(true);
		expect(isInterestPayment({ kind: 'loan' })).toBe(false);
		expect(isInterestPayment(null)).toBe(false);
	});

	it('a payment that pays both: its interest part, more than nothing and less than the payment', () => {
		const loan = (/** @type {unknown} */ interestCents) => ({ lenderId: 'L1', interestCents });
		expect(loanMark({ amountCents: -102406, loan: loan(2406) })?.interestCents).toBe(2406);
		for (const part of [0, -5, 102406, 200000, 12.5, 'x'])
			expect(loanMark({ amountCents: -102406, loan: loan(part) })?.interestCents).toBe(0);
		// Money in has no interest part; a whole payment of interest has no split.
		expect(loanMark({ amountCents: 102406, loan: loan(2406) })?.interestCents).toBe(0);
		expect(
			loanMark({
				amountCents: -2406,
				loan: { lenderId: 'L1', part: 'interest', interestCents: 100 }
			})
		).toEqual({ lenderId: 'L1', interest: true, interestCents: 0 });
		expect(splitInterestCents(-102406, 2406)).toBe(2406);
		// The two parts add up to the payment.
		expect(loanParts({ amountCents: -102406 }, { kind: 'loan', interestCents: 2406 })).toEqual({
			principal: -100000,
			interest: -2406
		});
		expect(loanParts({ amountCents: -2406 }, { kind: 'loan', part: 'interest' })).toEqual({
			principal: 0,
			interest: -2406
		});
		expect(loanParts({ amountCents: 150000 }, { kind: 'loan' })).toEqual({
			principal: 150000,
			interest: -0
		});
	});

	it('a crypto booking without a rate goes by its units', () => {
		expect(loanDirection({ amountCents: 0, quantity: '2000000000000' })).toBe('payout');
		expect(loanDirection({ amountCents: 0, quantity: '-1000000000000' })).toBe('repayment');
	});
});
