// A fee and its VAT line confirmed as a pair (#927) in the DATEV export: one
// gross line with the input-VAT key, or two lines apart. Without a pair the
// export is byte for byte what it was: the files in golden/ were written by
// the code of main before the pairs existed. Every amount is made up.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { defaultDatevSettings } from '../booking/settings.js';
import { tx } from '../matching/fixtures.js';
import { COLUMNS, buchungsstapel } from './datev.js';
import { invoiceBooks } from './invoice-bookings.fixtures.js';
import { overviewCsv } from './overview.js';
import { joinVatPairs, planMonth } from './plan.js';

const CREATED = new Date(Date.UTC(2026, 10, 2, 8, 30, 15, 123));
const golden = (/** @type {string} */ name) =>
	readFileSync(new URL(`./golden/${name}`, import.meta.url), 'utf8');
const AT = '2026-11-01T10:00:00.000Z';

/**
 * The made-up settlement of 31.10.: fee 12,34 and 19 % VAT 2,34, booked as `mode`.
 *
 * @param {'gross' | 'separate' | 'expense' | null} mode null: confirmed one by one, no pair
 */
function pairOf(mode) {
	const side = (/** @type {'fee' | 'tax'} */ role, account = '4970', taxKey = '') => ({
		account,
		taxKey,
		confirmedAt: AT,
		...(mode
			? {
					vatPair: { with: role === 'fee' ? 'T-BV' : 'T-BF', role, rate: 19, mode }
				}
			: {})
	});
	const key = mode === 'gross' ? '9' : '';
	return [
		tx({
			id: 'T-BF',
			accountId: 'ACC-A',
			bookedOn: '2026-10-30',
			amountCents: -1234,
			bookingType: 'Abschluss',
			purpose: 'Abschluss per 31.10.',
			booking: side('fee', '4970', key)
		}),
		tx({
			id: 'T-BV',
			accountId: 'ACC-A',
			bookedOn: '2026-10-31',
			amountCents: -234,
			bookingType: 'Abschluss',
			purpose: '19 % Umsatzsteuer auf EUR 12,34 – Abrechnung per 31.10.',
			booking: side('tax', mode === 'separate' ? '1576' : '4970', key)
		})
	];
}

/**
 * @param {string} month
 * @param {Record<string, any>[]} [extra]
 * @param {Record<string, any>} [params] more for planMonth, such as the scope (#294)
 */
function exportOf(month, extra = [], params = {}) {
	const b = invoiceBooks();
	b.transactions.push(...extra);
	const plan = planMonth({ month, ...b, ...params });
	return {
		plan,
		csv: buchungsstapel({
			settings: defaultDatevSettings(),
			month,
			created: CREATED,
			lines: plan.lines.map((l) => l.line)
		}),
		overview: overviewCsv(plan, b)
	};
}

/** The booking lines as objects of the columns asked for. */
function rows(/** @type {string} */ csv) {
	const col = (/** @type {string} */ name) => COLUMNS.indexOf(name);
	return csv
		.split('\r\n')
		.slice(2)
		.filter(Boolean)
		.map((line) => {
			const f = line.split(';');
			const unq = (/** @type {string} */ s) => s.replace(/^"|"$/g, '');
			return {
				amount: f[0],
				sh: unq(f[1]),
				konto: f[col('Konto')],
				gegen: f[col('Gegenkonto (ohne BU-Schlüssel)')],
				bu: unq(f[col('BU-Schlüssel')]),
				datum: f[col('Belegdatum')],
				beleg: unq(f[col('Belegfeld 1')]),
				text: unq(f[col('Buchungstext')])
			};
		});
}

const lineOf = (/** @type {string} */ csv) => csv.split('\r\n').slice(2).filter(Boolean);

describe('without a pair', () => {
	it('is byte for byte the export before the pairs existed', () => {
		for (const month of ['2026-09', '2026-10']) {
			const { csv, overview } = exportOf(month);
			expect(csv).toBe(golden(`off-${month}.csv`));
			expect(overview).toBe(golden(`off-${month}.overview.csv`));
		}
	});

	it('leaves the lines as they came, the very same array', () => {
		const { plan } = exportOf('2026-10');
		expect(joinVatPairs(plan.lines)).toBe(plan.lines);
	});

	it('keeps a fee and its VAT line confirmed one by one as two lines', () => {
		const { csv } = exportOf('2026-10', pairOf(null));
		const added = lineOf(csv).filter((l) => !lineOf(golden('off-2026-10.csv')).includes(l));
		expect(added).toHaveLength(2);
	});
});

describe('a pair confirmed gross', () => {
	it('is one line: gross, the fee account with BU 9, the later day, a text that names both', () => {
		const { csv, plan } = exportOf('2026-10', pairOf('gross'));
		const before = lineOf(golden('off-2026-10.csv'));
		const now = lineOf(csv);
		// Every line of before is still there, byte for byte; one line more.
		for (const l of before) expect(now).toContain(l);
		expect(now).toHaveLength(before.length + 1);
		const joined = rows(csv).filter((r) => r.text.includes('USt'));
		expect(joined).toEqual([
			{
				amount: '14,68',
				sh: 'H',
				konto: '1200',
				gegen: '4970',
				bu: '9',
				datum: '3110',
				beleg: 'KA-2026-10-1200',
				text: 'Abschluss per 31.10. inkl. 19% USt'
			}
		]);
		const line = plan.lines.find((l) => l.vatPairTax);
		expect(line?.tx.id).toBe('T-BF');
		expect(line?.vatPairTax?.id).toBe('T-BV');
	});

	it('changes no account balance: the bank goes down by both lines', () => {
		const sum = (/** @type {string} */ csv, /** @type {string} */ account) =>
			rows(csv).reduce((n, r) => {
				const cents = Number(r.amount.replace(',', ''));
				const s = r.sh === 'S' ? 1 : -1;
				return n + (r.konto === account ? s * cents : 0) - (r.gegen === account ? s * cents : 0);
			}, 0);
		const apart = exportOf('2026-10', pairOf(null)).csv;
		const joined = exportOf('2026-10', pairOf('gross')).csv;
		expect(sum(joined, '1200')).toBe(sum(apart, '1200'));
		expect(sum(joined, '1200') - sum(golden('off-2026-10.csv'), '1200')).toBe(-1468);
	});

	it('notes both in the overview', () => {
		const { overview } = exportOf('2026-10', pairOf('gross'));
		const row = overview.split('\r\n').find((l) => l.includes('USt'));
		expect(row).toContain('-14,68');
		expect(row).toMatch(/-12,34.*-2,34/);
	});

	it('stays two lines when the VAT line is no longer part of it', () => {
		const pair = pairOf('gross');
		/** @type {Record<string, any>} */ (pair[1]).booking = {
			account: '4970',
			taxKey: '9',
			confirmedAt: AT
		};
		const { plan } = exportOf('2026-10', pair);
		expect(plan.lines.some((l) => l.vatPairTax)).toBe(false);
		expect(plan.lines.filter((l) => ['T-BF', 'T-BV'].includes(l.tx.id))).toHaveLength(2);
	});
});

describe('a pair booked apart', () => {
	it('separate: the fee on 4970, the tax on 1576, both without a key', () => {
		const got = rows(exportOf('2026-10', pairOf('separate')).csv).filter((r) =>
			['1234', '234'].includes(r.amount.replace(',', ''))
		);
		expect(got.map((r) => [r.amount, r.gegen, r.bu])).toEqual([
			['12,34', '4970', ''],
			['2,34', '1576', '']
		]);
	});

	it('expense (no input tax deduction): two lines on 4970 without a key', () => {
		const got = rows(exportOf('2026-10', pairOf('expense')).csv).filter((r) =>
			['1234', '234'].includes(r.amount.replace(',', ''))
		);
		expect(got.map((r) => [r.amount, r.gegen, r.bu])).toEqual([
			['12,34', '4970', ''],
			['2,34', '4970', '']
		]);
	});
});

describe('a pair in a package of one scope (#294)', () => {
	it('follows the scope of its account: joined in the bank package, absent from the crypto one', () => {
		const bank = exportOf('2026-10', pairOf('gross'), { scope: 'bank' });
		const joined = bank.plan.lines.filter((l) => l.vatPairTax);
		expect(joined).toHaveLength(1);
		expect(Math.abs(joined[0].line.amountCents)).toBe(1468);
		const crypto = exportOf('2026-10', pairOf('gross'), { scope: 'crypto' });
		const ids = crypto.plan.lines.flatMap((l) => [l.tx?.id, l.vatPairTax?.id]);
		expect(ids).not.toContain('T-BF');
		expect(ids).not.toContain('T-BV');
	});
});
