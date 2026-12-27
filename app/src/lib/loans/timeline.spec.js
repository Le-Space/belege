// A lender's loan account (#1258): payouts and repayments in date order with
// the running balance, across bank and wallet accounts. Made-up figures: Erika
// Mustermann lends Beispiel UG 1.500,00 € on 10.03., 2 XMR worth 600,00 € on
// 02.05., gets 1.000,00 € back on 15.07. and 1 XMR worth 300,00 € on 20.09.
import { describe, expect, it } from 'vitest';
import { loanBookings, loanMovements, loanTimeline, loansWithoutLender } from './timeline.js';

const txs = [
	{
		id: 'd',
		accountId: 'wallet',
		bookedOn: '2026-09-20',
		amountCents: -30000,
		asset: 'XMR',
		quantity: '-1000000000000',
		loan: { lenderId: 'L1' }
	},
	{
		id: 'a',
		accountId: 'bank',
		bookedOn: '2026-03-10',
		amountCents: 150000,
		purpose: 'wie besprochen',
		loan: { lenderId: 'L1' }
	},
	{
		id: 'c',
		accountId: 'bank',
		bookedOn: '2026-07-15',
		amountCents: -100000,
		purpose: 'Rückzahlung Teil 1',
		counterparty: 'Mustermann, Erika'
	},
	{
		id: 'b',
		accountId: 'wallet',
		bookedOn: '2026-05-02',
		amountCents: 60000,
		asset: 'XMR',
		quantity: '2000000000000',
		loan: { lenderId: 'L1' }
	},
	{
		id: 'x',
		accountId: 'bank',
		bookedOn: '2026-06-01',
		amountCents: 50000,
		purpose: 'Darlehen',
		counterparty: 'Max Mustermann'
	},
	{ id: 'y', accountId: 'bank', bookedOn: '2026-06-02', amountCents: -1200, purpose: 'Hosting' },
	{
		id: 'z',
		accountId: 'bank',
		bookedOn: '2026-04-01',
		amountCents: 9900,
		loan: { lenderId: 'L1' },
		deleted: true
	}
];
/** @type {any} */
const classifications = {
	a: { kind: 'loan', via: 'manual', lenderId: 'L1' },
	b: { kind: 'loan', via: 'manual', lenderId: 'L1' },
	c: { kind: 'loan', via: 'lender', lenderId: 'L1' },
	d: { kind: 'loan', via: 'manual', lenderId: 'L1' },
	x: { kind: 'loan' },
	z: { kind: 'loan', via: 'manual', lenderId: 'L1' }
};

describe('loanTimeline', () => {
	it('every movement in date order with the running balance, bank and wallet alike', () => {
		const t = loanTimeline({ transactions: txs, classifications, lenderId: 'L1' });
		expect(t.rows.map((r) => [r.id, r.date, r.direction, r.cents, r.balanceCents])).toEqual([
			['a', '2026-03-10', 'payout', 150000, 150000],
			['b', '2026-05-02', 'payout', 60000, 210000],
			['c', '2026-07-15', 'repayment', -100000, 110000],
			['d', '2026-09-20', 'repayment', -30000, 80000]
		]);
		expect(t).toMatchObject({
			openingCents: 0,
			closingCents: 80000,
			paidOutCents: 210000,
			repaidCents: 130000,
			unpriced: 0
		});
		expect(t.rows[0]).toMatchObject({ accountId: 'bank', text: 'wie besprochen', marked: true });
		expect(t.rows[2]).toMatchObject({ text: 'Rückzahlung Teil 1', marked: false });
	});

	it('a period: what was before is the opening balance, what comes after is left out', () => {
		const t = loanTimeline({
			transactions: txs,
			classifications,
			lenderId: 'L1',
			from: '2026-05-01',
			to: '2026-07-31'
		});
		expect(t.rows.map((r) => r.id)).toEqual(['b', 'c']);
		expect(t).toMatchObject({
			openingCents: 150000,
			closingCents: 110000,
			paidOutCents: 60000,
			repaidCents: 100000
		});
	});

	it('a booking without a rate stands in the list, not in the balance', () => {
		const unpriced = txs.map((tx) =>
			tx.id === 'b' ? { ...tx, amountCents: 0, rateMissing: true } : tx
		);
		const t = loanTimeline({ transactions: unpriced, classifications, lenderId: 'L1' });
		expect(t.rows[1]).toMatchObject({
			id: 'b',
			unpriced: true,
			cents: 0,
			direction: 'payout',
			balanceCents: 150000
		});
		expect(t.closingCents).toBe(20000);
		expect(t.unpriced).toBe(1);
		expect(loanMovements(unpriced, classifications, 'L1').map((m) => m.cents)).toEqual([
			150000, -100000, -30000
		]);
	});

	it('another lender has an account of their own; nobody’s loan is listed apart', () => {
		expect(loanTimeline({ transactions: txs, classifications, lenderId: 'L2' }).rows).toEqual([]);
		expect(loansWithoutLender(txs, classifications).map((tx) => tx.id)).toEqual(['x']);
		expect(loansWithoutLender(txs, classifications, { from: '2026-07-01' })).toEqual([]);
	});

	it('interest paid pays off no loan: listed apart, not in the balance or the movements', () => {
		const paid = [
			...txs,
			{
				id: 'i',
				accountId: 'bank',
				bookedOn: '2026-12-20',
				amountCents: -2400,
				purpose: 'Zinsen 2026'
			}
		];
		const c = {
			...classifications,
			i: { kind: 'loan', via: 'lender', lenderId: 'L1', part: 'interest' }
		};
		const t = loanTimeline({ transactions: paid, classifications: c, lenderId: 'L1' });
		expect(t.rows.map((r) => r.id)).toEqual(['a', 'b', 'c', 'd']);
		expect(t).toMatchObject({ closingCents: 80000, repaidCents: 130000, interestPaidCents: 2400 });
		expect(t.interestPayments).toMatchObject([
			{ id: 'i', date: '2026-12-20', cents: 2400, text: 'Zinsen 2026', unpriced: false }
		]);
		expect(loanMovements(paid, c, 'L1')).toHaveLength(4);
		// Another year: not this year's.
		expect(
			loanTimeline({ transactions: paid, classifications: c, lenderId: 'L1', to: '2026-11-30' })
				.interestPayments
		).toEqual([]);
	});

	it('a payment with an interest part: the rest in the balance, the interest apart', () => {
		const both = [
			...txs,
			{
				id: 's',
				accountId: 'bank',
				bookedOn: '2026-12-20',
				amountCents: -32406,
				purpose: 'wie besprochen'
			}
		];
		const c = {
			...classifications,
			s: { kind: 'loan', via: 'manual', lenderId: 'L1', interestCents: 2406 }
		};
		const t = loanTimeline({ transactions: both, classifications: c, lenderId: 'L1' });
		expect(t.rows.at(-1)).toMatchObject({
			id: 's',
			cents: -30000,
			balanceCents: 50000,
			interestCents: 2406
		});
		expect(t).toMatchObject({ closingCents: 50000, repaidCents: 160000, interestPaidCents: 2406 });
		expect(t.interestPayments).toMatchObject([{ id: 's', cents: 2406, part: true }]);
		expect(loanMovements(both, c, 'L1').at(-1)).toEqual({ date: '2026-12-20', cents: -30000 });
	});

	it('of two bookings on one day the payout comes first', () => {
		const sameDay = [
			{ id: 'r', bookedOn: '2026-03-10', amountCents: -50000 },
			{ id: 'p', bookedOn: '2026-03-10', amountCents: 150000 }
		];
		/** @type {any} */
		const c = { r: { kind: 'loan', lenderId: 'L1' }, p: { kind: 'loan', lenderId: 'L1' } };
		expect(loanBookings(sameDay, c, 'L1').map((tx) => tx.id)).toEqual(['p', 'r']);
	});

	it('the movements for the interest calculation: a day and signed cents', () => {
		expect(loanMovements(txs, classifications, 'L1')).toEqual([
			{ date: '2026-03-10', cents: 150000 },
			{ date: '2026-05-02', cents: 60000 },
			{ date: '2026-07-15', cents: -100000 },
			{ date: '2026-09-20', cents: -30000 }
		]);
	});
});
