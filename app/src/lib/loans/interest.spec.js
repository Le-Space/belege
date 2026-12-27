// The interest of a lender's loan (#1258), line by line. Made-up figures:
// Erika Mustermann lends 1.500,00 € on 10.03.2026 and 600,00 € on 02.05.,
// gets 1.000,00 € back on 15.07.; the default rate is 2 %, hers 3,5 % from
// 01.07. Each line: balance × rate × days / 365.
import { describe, expect, it } from 'vitest';
import { loanInterest } from './interest.js';

const transactions = [
	{ id: 'a', bookedOn: '2026-03-10', amountCents: 150000 },
	{ id: 'b', bookedOn: '2026-05-02', amountCents: 60000 },
	{ id: 'c', bookedOn: '2026-07-15', amountCents: -100000 }
];
/** @type {any} */
const classifications = Object.fromEntries(
	transactions.map((tx) => [tx.id, { kind: 'loan', lenderId: 'L1' }])
);
const year = { from: '2026-01-01', to: '2026-12-31' };
const erika = { id: 'L1', rates: [{ from: '2026-07-01', percent: '3.5' }], dayCount: 'act/act' };

describe('loanInterest', () => {
	it('a line per span between two changes of the balance or the rate, and their sum', () => {
		const r = loanInterest({
			transactions,
			classifications,
			lender: erika,
			defaultPercent: '2',
			...year
		});
		expect(
			r.lines.map((l) => [l.from, l.to, l.days, l.balanceCents, l.percent, l.interestCents])
		).toEqual([
			// The payout day bears no interest: from 11.03.
			['2026-03-11', '2026-05-02', 53, 150000, '2', 436],
			['2026-05-03', '2026-06-30', 59, 210000, '2', 679],
			// Her own rate, for the whole balance; the repayment day still bears interest.
			['2026-07-01', '2026-07-15', 15, 210000, '3.5', 302],
			['2026-07-16', '2026-12-31', 169, 110000, '3.5', 1783]
		]);
		expect(r.interestCents).toBe(436 + 679 + 302 + 1783);
		expect(r).toMatchObject({ held: null, interestFree: false, dayCount: 'act/act' });
	});

	it('the next year starts with the balance carried over', () => {
		const r = loanInterest({
			transactions,
			classifications,
			lender: erika,
			defaultPercent: '2',
			from: '2027-01-01',
			to: '2027-12-31'
		});
		expect(r.lines).toHaveLength(1);
		expect(r.lines[0]).toMatchObject({ days: 365, balanceCents: 110000, interestCents: 3850 });
	});

	it('no rate: nothing is computed, and it says why', () => {
		const r = loanInterest({
			transactions,
			classifications,
			lender: erika,
			defaultPercent: null,
			...year
		});
		expect(r).toMatchObject({ held: 'no-rate', interestCents: 0 });
		expect(r.lines[0]).toMatchObject({ percent: null, interestCents: null });
	});

	it('interest-free is said, not assumed', () => {
		const r = loanInterest({
			transactions,
			classifications,
			lender: { id: 'L1' },
			defaultPercent: '0',
			...year
		});
		expect(r).toMatchObject({ held: null, interestCents: 0, interestFree: true });
	});

	it('a booking without a euro value holds the interest back', () => {
		const unpriced = [
			...transactions,
			{ id: 'd', bookedOn: '2026-08-01', amountCents: 0, rateMissing: true }
		];
		const r = loanInterest({
			transactions: unpriced,
			classifications: { ...classifications, d: { kind: 'loan', lenderId: 'L1' } },
			lender: erika,
			defaultPercent: '2',
			...year
		});
		expect(r).toMatchObject({ held: 'unpriced', interestCents: 0 });
	});

	it('interest paid changes neither the balance nor the interest', () => {
		const paid = [...transactions, { id: 'i', bookedOn: '2026-08-01', amountCents: -1000 }];
		const c = { ...classifications, i: { kind: 'loan', lenderId: 'L1', part: 'interest' } };
		const r = loanInterest({
			transactions: paid,
			classifications: c,
			lender: erika,
			defaultPercent: '2',
			...year
		});
		expect(r.interestCents).toBe(436 + 679 + 302 + 1783);
		// Paid in crypto without a rate: the balance is still known.
		const unpriced = paid.map((tx) =>
			tx.id === 'i' ? { ...tx, amountCents: 0, rateMissing: true } : tx
		);
		expect(
			loanInterest({
				transactions: unpriced,
				classifications: c,
				lender: erika,
				defaultPercent: '2',
				...year
			}).held
		).toBeNull();
	});

	it('the lender’s day count: 30/360', () => {
		const r = loanInterest({
			transactions: [transactions[0]],
			classifications,
			lender: { id: 'L1', dayCount: '30/360' },
			defaultPercent: '3',
			...year
		});
		// 11.03.–31.12.: 20 + 9 × 30 = 290 days; 1.500,00 × 3 % × 290 / 360
		expect(r.lines[0]).toMatchObject({ days: 290, basis: 360, interestCents: 3625 });
	});

	it('a lender without a loan has no lines', () => {
		const r = loanInterest({
			transactions,
			classifications,
			lender: { id: 'L2' },
			defaultPercent: null,
			...year
		});
		expect(r).toMatchObject({ lines: [], held: null, interestCents: 0 });
	});
});
