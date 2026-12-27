// The loan account as PDF/A (#1258). Made-up figures, as in interest.spec.js.
import { describe, expect, it } from 'vitest';
import { pdfaStructure } from '@le-space/pdf/testing/pdfa-structure';
import { yearPeriod } from '../export/statement.js';
import { loanAccountPdf } from './account-pdf.js';
import { loanAccountNumber } from './document.js';
import { loanInterest } from './interest.js';
import { loanTimeline } from './timeline.js';

const transactions = [
	{
		id: 'a',
		accountId: 'bank',
		bookedOn: '2026-03-10',
		amountCents: 150000,
		purpose: 'wie besprochen'
	},
	{ id: 'b', accountId: 'wallet', bookedOn: '2026-05-02', amountCents: 60000, purpose: '' },
	{
		id: 'c',
		accountId: 'bank',
		bookedOn: '2026-07-15',
		amountCents: -100000,
		purpose: 'Rückzahlung Teil 1'
	}
];
/** @type {any} */
const classifications = Object.fromEntries(
	transactions.map((tx) => [tx.id, { kind: 'loan', lenderId: 'L1' }])
);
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

/** @param {string | null} defaultPercent @param {any[]} [txs] */
function parts(defaultPercent, txs = transactions) {
	const period = yearPeriod(2026, 1);
	const range = { from: period.from, to: period.to };
	return {
		lender: erika,
		period,
		defaultPercent,
		timeline: loanTimeline({ transactions: txs, classifications, lenderId: 'L1', ...range }),
		interest: loanInterest({
			transactions: txs,
			classifications,
			lender: erika,
			defaultPercent,
			...range
		}),
		accountName: (/** @type {string} */ id) => (id === 'bank' ? 'Konto A' : 'Wallet B')
	};
}

describe('loanAccountNumber', () => {
	it('the fiscal year and the lender’s number, fit for Belegfeld 1', () => {
		expect(loanAccountNumber(yearPeriod(2026, 1), erika)).toBe('DK-2026-1');
		const split = loanAccountNumber(yearPeriod(2025, 7), { number: 12 });
		expect(split).toBe('DK-2025-26-12');
		expect(split).toMatch(/^[A-Za-z0-9$&%*+\-/]{0,36}$/);
	});
});

describe('the loan account as PDF/A', () => {
	it('draws the account with its number, as PDF/A-2b', async () => {
		const { bytes, fileName, number } = await loanAccountPdf(parts('2'), {
			created: new Date('2027-01-10T09:00:00Z'),
			company: 'Beispiel UG'
		});
		expect(number).toBe('DK-2026-1');
		expect(fileName).toBe('Darlehenskonto_DK-2026-1.pdf');
		const s = pdfaStructure(bytes);
		expect(s.pdfaid).toEqual({ part: '2', conformance: 'B' });
		expect(s.xmp.title).toBe('Darlehenskonto DK-2026-1');
		expect(s.outputIntent).toBe(true);
		expect(s.standardFonts).toEqual([]);
		if (process.env.LOAN_PDF_OUT)
			(await import('node:fs')).writeFileSync(process.env.LOAN_PDF_OUT, bytes);
	});

	it('the same account drawn at the same moment is the same file', async () => {
		const o = { created: new Date('2027-01-10T09:00:00Z') };
		const [x, y] = [await loanAccountPdf(parts('2'), o), await loanAccountPdf(parts('2'), o)];
		expect(x.bytes).toEqual(y.bytes);
	});

	it('is drawn without a rate, and over several pages', async () => {
		const many = Array.from({ length: 150 }, (_, i) => ({
			id: `m${i}`,
			accountId: 'bank',
			bookedOn: `2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`,
			amountCents: i % 3 ? 10000 : -5000,
			purpose: `Darlehen ${i}`
		}));
		for (const tx of many) classifications[tx.id] = { kind: 'loan', lenderId: 'L1' };
		const p = parts(null, many);
		p.lender = { ...erika, rates: [] };
		p.interest = loanInterest({
			transactions: many,
			classifications,
			lender: p.lender,
			defaultPercent: null,
			from: p.period.from,
			to: p.period.to
		});
		expect(p.interest.held).toBe('no-rate');
		const { bytes } = await loanAccountPdf(p, { created: new Date('2027-01-10T09:00:00Z') });
		expect(pdfaStructure(bytes).pdfaid).toEqual({ part: '2', conformance: 'B' });
	});
});
