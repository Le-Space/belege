// A loan that began before the books did: the lender's opening balance.
// Made-up figures: Erika Mustermann was owed 1.000,00 € at the end of
// 31.12.2025 (books kept elsewhere), lends 500,00 € more on 10.03.2026 and
// gets 200,00 € back on 20.09.2026; 3 % per year, act/act.
import { describe, expect, it } from 'vitest';
import { pdfaStructure } from '@le-space/pdf/testing/pdfa-structure';
import { compareWithRecord, recordLines } from '../export/record.js';
import { yearPeriod } from '../export/statement.js';
import { loanAccountPdf } from './account-pdf.js';
import { loanYearEndLines } from './datev.js';
import { loanInterest } from './interest.js';
import {
	cleanLoanSettings,
	cleanOpening,
	keepUnknown,
	loanOpeningsShape,
	updateLender,
	withDefaultRate
} from './lenders.js';
import { loanMovements, loanTimeline } from './timeline.js';

const transactions = [
	{ id: 'a', accountId: 'bank', bookedOn: '2026-03-10', amountCents: 50000, purpose: 'Darlehen' },
	{ id: 'b', accountId: 'bank', bookedOn: '2026-09-20', amountCents: -20000, purpose: 'Tilgung' }
];
/** @type {any} */
const classifications = {
	a: { kind: 'loan', lenderId: 'L1' },
	b: { kind: 'loan', lenderId: 'L1' },
	old: { kind: 'loan', lenderId: 'L1' },
	paid: { kind: 'loan', lenderId: 'L1', part: 'interest' }
};
const opening = {
	cents: 100000,
	date: '2025-12-31',
	source: 'Saldo laut Jahresabschluss des Vorjahrs'
};
/** @type {import('./lenders.js').Lender} */
const erika = {
	id: 'L1',
	number: 1,
	name: 'Erika Mustermann',
	ibans: [],
	addresses: [],
	rates: [],
	dayCount: 'act/act',
	opening
};
const y2026 = yearPeriod(2026, 1);
const range = { from: y2026.from, to: y2026.to };
const accounts = { loan: '0730', interest: '2114', accrued: '1665' };

/** @param {import('./lenders.js').Lender} lender @param {any[]} [txs] @param {{ from: string, to: string }} [r] */
const account = (lender, txs = transactions, r = range) => ({
	timeline: loanTimeline({
		transactions: txs,
		classifications,
		lenderId: lender.id,
		opening: lender.opening,
		...r
	}),
	interest: loanInterest({
		transactions: txs,
		classifications,
		lender,
		defaultPercent: '3',
		...r
	})
});

describe('the opening balance in the settings', () => {
	it('whole cents above zero, a day that exists, the source trimmed; else none', () => {
		expect(
			cleanOpening({ cents: 100000, date: '2025-12-31', source: '  Saldo  laut  JA ' })
		).toEqual({ cents: 100000, date: '2025-12-31', source: 'Saldo laut JA' });
		for (const bad of [
			null,
			{},
			{ cents: 0, date: '2025-12-31' },
			{ cents: -5, date: '2025-12-31' },
			{ cents: 10.5, date: '2025-12-31' },
			{ cents: 100, date: '2025-02-30' },
			{ cents: 100, date: '' }
		])
			expect(cleanOpening(bad)).toBeNull();
	});

	it('is kept with the lender, changed and taken away; untouched when not handed in', () => {
		const stored = { lenders: [{ ...erika, opening: null }], defaultPercent: '3' };
		const fields = { name: erika.name, ibans: [], addresses: [] };
		const set = updateLender(stored, 'L1', { ...fields, opening });
		expect(set?.lenders[0].opening).toEqual(opening);
		expect(updateLender(set, 'L1', fields)?.lenders[0].opening).toEqual(opening);
		expect(
			updateLender(set, 'L1', { ...fields, opening: null })?.lenders[0].opening
		).toBeUndefined();
		expect(cleanLoanSettings(stored).lenders[0]).not.toHaveProperty('opening');
	});

	it('a write keeps what another version of the app stored', () => {
		const stored = {
			lenders: [{ ...erika, later: 'kept' }],
			defaultPercent: '2',
			futureField: { a: 1 }
		};
		const next = /** @type {import('./lenders.js').LoanSettings} */ (withDefaultRate(stored, '3'));
		const written = keepUnknown(stored, next);
		expect(written.futureField).toEqual({ a: 1 });
		expect(written.defaultPercent).toBe('3');
		expect(written.lenders[0]).toMatchObject({ later: 'kept', opening, name: 'Erika Mustermann' });
		// Taken away is taken away: null is written over the stored one.
		const without = /** @type {import('./lenders.js').LoanSettings} */ (
			updateLender(stored, 'L1', { name: erika.name, ibans: [], addresses: [], opening: null })
		);
		expect(keepUnknown(stored, without).lenders[0].opening).toBeNull();
		expect(keepUnknown(null, next).lenders).toHaveLength(1);
	});
});

describe('the loan account with an opening balance', () => {
	it('the first year starts with it: opening, movements, closing', () => {
		const { timeline } = account(erika);
		expect(timeline.openingCents).toBe(100000);
		expect(timeline.carriedCents).toBe(0);
		expect(timeline.carried).toEqual(opening);
		expect(timeline.paidOutCents).toBe(50000);
		expect(timeline.repaidCents).toBe(20000);
		expect(timeline.closingCents).toBe(130000);
		expect(timeline.rows.map((r) => r.balanceCents)).toEqual([150000, 130000]);
	});

	it('interest runs on it from the first day of the year, line by line', () => {
		const { interest } = account(erika);
		expect(interest.held).toBeNull();
		expect(
			interest.lines.map((l) => [l.from, l.to, l.days, l.balanceCents, l.interestCents])
		).toEqual([
			['2026-01-01', '2026-03-10', 69, 100000, 567],
			['2026-03-11', '2026-09-20', 194, 150000, 2392],
			['2026-09-21', '2026-12-31', 102, 130000, 1090]
		]);
		expect(interest.interestCents).toBe(4049);
	});

	it('every later year carries it on', () => {
		const y2027 = yearPeriod(2027, 1);
		const { timeline, interest } = account(erika, transactions, { from: y2027.from, to: y2027.to });
		expect(timeline.openingCents).toBe(130000);
		expect(timeline.closingCents).toBe(130000);
		expect(interest.lines).toHaveLength(1);
		expect(interest.interestCents).toBe(3900);
	});

	it('without one, the account is as the bookings say', () => {
		const { timeline, interest } = account({ ...erika, opening: null });
		expect(timeline).toMatchObject({
			openingCents: 0,
			closingCents: 30000,
			carried: null,
			carriedCents: 0,
			replaced: 0
		});
		expect(interest.lines[0]).toMatchObject({ from: '2026-03-11', balanceCents: 50000 });
	});

	it('replaces the bookings up to its day – also one without a euro value – but no interest paid', () => {
		const txs = [
			...transactions,
			{ id: 'old', accountId: 'bank', bookedOn: '2025-12-31', amountCents: 0, rateMissing: true },
			{ id: 'paid', accountId: 'bank', bookedOn: '2025-12-31', amountCents: -1500 }
		];
		const y2025 = yearPeriod(2025, 1);
		const then = account(erika, txs, { from: y2025.from, to: y2025.to });
		// The day lies in the period: the account's first line, not the balance before it.
		expect(then.timeline).toMatchObject({
			openingCents: 0,
			carriedCents: 100000,
			closingCents: 100000,
			replaced: 1,
			unpriced: 0,
			interestPaidCents: 1500
		});
		expect(then.timeline.rows).toEqual([]);
		// The day itself bears no interest yet, as the day of a payout.
		expect(then.interest.interestCents).toBe(0);
		const now = account(erika, txs);
		expect(now.timeline).toMatchObject({ openingCents: 100000, closingCents: 130000, replaced: 1 });
		expect(now.interest.held).toBeNull();
		expect(now.interest.interestCents).toBe(4049);
		expect(loanMovements(txs, classifications, 'L1', opening)[0]).toEqual({
			date: '2025-12-31',
			cents: 100000
		});
	});

	it('a period that ends before its day does not know it', () => {
		const y2024 = yearPeriod(2024, 1);
		const txs = [{ id: 'old', accountId: 'bank', bookedOn: '2024-06-01', amountCents: 70000 }];
		const { timeline } = account(erika, txs, { from: y2024.from, to: y2024.to });
		expect(timeline).toMatchObject({ carried: null, closingCents: 70000, replaced: 0 });
	});

	it('more repaid than the opening balance and the payouts: the balance is below zero', () => {
		const txs = [{ id: 'b', accountId: 'bank', bookedOn: '2026-02-01', amountCents: -120000 }];
		expect(account(erika, txs).timeline.closingCents).toBe(-20000);
	});
});

describe('the opening balance in the export', () => {
	const settings = { lenders: [erika], defaultPercent: '3' };
	const base = { transactions, classifications, accounts, period: y2026 };

	it('is no line: only the year’s interest is booked', () => {
		const r = loanYearEndLines({ ...base, settings });
		expect(r.lines).toHaveLength(1);
		expect(r.lines[0]).toMatchObject({
			key: 'loan:L1:2026',
			line: { amountCents: 4049, account: '2114', contra: '1665', date: '2026-12-31' }
		});
		expect(r.lines.some((l) => l.line.amountCents === 100000)).toBe(false);
		expect(r.documents[0].timeline.openingCents).toBe(100000);
	});

	it('a lender with nothing but an opening balance has interest', () => {
		const r = loanYearEndLines({ ...base, transactions: [], settings });
		expect(r.lines[0].line.amountCents).toBe(3000);
	});

	it('changed after an export, the comparison names the interest line and the setting', () => {
		const shapeOf = (/** @type {import('./lenders.js').Lender[]} */ lenders) => ({
			loans: `2114/1665/3${loanOpeningsShape(lenders)}`
		});
		const before = { lenders: [{ ...erika, opening: null }], defaultPercent: '3' };
		expect(loanOpeningsShape(before.lenders)).toBe('');
		const exported = recordLines([], loanYearEndLines({ ...base, settings: before }).lines);
		const comparison = compareWithRecord({
			record: /** @type {any} */ ({ v: 1, lines: exported, shape: shapeOf(before.lenders) }),
			at: '2027-01-10T09:00:00.000Z',
			lines: recordLines([], loanYearEndLines({ ...base, settings }).lines),
			shape: shapeOf(settings.lenders),
			yearEnd: true
		});
		expect(comparison.same).toBe(false);
		expect(comparison.settings).toEqual(['loans']);
		expect(comparison.differences).toHaveLength(1);
		expect(comparison.differences[0]).toMatchObject({
			what: 'changed',
			fields: ['amountCents'],
			reason: 'loan'
		});
		expect(comparison.differences[0].now?.amountCents).toBe(4049);
	});
});

describe('the loan account as PDF/A with an opening balance', () => {
	it('is drawn, before the year and with its day in the year', async () => {
		const y2025 = yearPeriod(2025, 1);
		for (const period of [y2026, y2025]) {
			const { bytes, number } = await loanAccountPdf(
				{
					lender: erika,
					period,
					defaultPercent: '3',
					...account(erika, transactions, { from: period.from, to: period.to })
				},
				{ created: new Date('2027-01-10T09:00:00Z'), company: 'Beispiel UG' }
			);
			expect(number).toBe(`DK-${period.key}-1`);
			expect(pdfaStructure(bytes).pdfaid).toEqual({ part: '2', conformance: 'B' });
			if (process.env.LOAN_PDF_OUT && period === y2026)
				(await import('node:fs')).writeFileSync(process.env.LOAN_PDF_OUT, bytes);
		}
	});
});
