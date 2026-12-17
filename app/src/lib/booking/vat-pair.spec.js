// A fee and its VAT line, booked by the bank as two (#927). Every amount,
// purpose and account is made up.
import { describe, expect, it } from 'vitest';

import { tx } from '../matching/fixtures.js';
import { defaultDatevSettings } from './settings.js';
import {
	feeAccountOf,
	findVatPairs,
	inputVatAccount,
	readVatLine,
	vatPairOf,
	vatPairPlan
} from './vat-pair.js';

const fee = (/** @type {Record<string, any>} */ x = {}) =>
	tx({
		id: 'T-FEE',
		accountId: 'ACC-A',
		bookedOn: '2026-10-31',
		amountCents: -1234,
		bookingType: 'Abschluss',
		purpose: 'Abschluss per 31.10.',
		...x
	});
const vat = (/** @type {Record<string, any>} */ x = {}) =>
	tx({
		id: 'T-VAT',
		accountId: 'ACC-A',
		bookedOn: '2026-10-31',
		amountCents: -234,
		bookingType: 'Abschluss',
		purpose: '19 % Umsatzsteuer auf EUR 12,34 – Abrechnung per 31.10.',
		...x
	});

describe('readVatLine', () => {
	it('reads the rate and the net amount, not the date', () => {
		expect(readVatLine('19 % Umsatzsteuer auf EUR 12,34 – Abrechnung per 31.10.')).toEqual({
			rate: 19,
			amounts: [1234]
		});
		expect(readVatLine('USt 7% auf 1.234,56 EUR')).toEqual({ rate: 7, amounts: [123456] });
		expect(readVatLine('VAT 19% on EUR 12.34')).toEqual({ rate: 19, amounts: [1234] });
		expect(readVatLine('MwSt. aus Entgelt 12,34 €')).toEqual({ rate: null, amounts: [1234] });
	});

	it('needs a tax word and an amount', () => {
		expect(readVatLine('Abschluss per 31.10.')).toBeNull();
		expect(readVatLine('19 % auf EUR 12,34')).toBeNull();
		expect(readVatLine('Umsatzsteuer Abrechnung per 31.10.')).toBeNull();
		expect(readVatLine('Umsatzsteuer-Vorauszahlung 19 %')).toBeNull();
	});
});

describe('findVatPairs', () => {
	it('pairs a fee and its VAT line of the same day', () => {
		const pairs = findVatPairs([fee(), vat()]);
		const pair = pairs.get('T-FEE');
		expect(pair).toMatchObject({
			rate: 19,
			netCents: 1234,
			taxCents: 234,
			grossCents: 1468,
			state: 'suggested'
		});
		expect(pair?.fee.id).toBe('T-FEE');
		expect(pair?.tax.id).toBe('T-VAT');
		expect(pairs.get('T-VAT')).toBe(pair);
	});

	it('pairs a day apart, and takes the rate from the ratio when the purpose names none', () => {
		const pairs = findVatPairs([
			fee({ bookedOn: '2026-10-30' }),
			vat({ purpose: 'Umsatzsteuer auf EUR 12,34' })
		]);
		expect(pairs.get('T-FEE')?.rate).toBe(19);
		const seven = findVatPairs([
			fee({ amountCents: -1000 }),
			vat({ amountCents: -70, purpose: 'USt auf EUR 10,00' })
		]);
		expect(seven.get('T-FEE')?.rate).toBe(7);
	});

	it('takes no near miss: a cent too many, two days apart, another month or another account', () => {
		// 19 % of 12,34 is 2,34 (2,3446); 2,36 is two cents off.
		expect(findVatPairs([fee(), vat({ amountCents: -236 })]).size).toBe(0);
		// One cent off is still the bank's rounding.
		expect(findVatPairs([fee(), vat({ amountCents: -235 })]).size).toBe(2);
		expect(findVatPairs([fee({ bookedOn: '2026-10-29' }), vat()]).size).toBe(0);
		expect(
			findVatPairs([fee({ bookedOn: '2026-11-01' }), vat({ bookedOn: '2026-10-31' })]).size
		).toBe(0);
		expect(findVatPairs([fee({ accountId: 'ACC-B' }), vat()]).size).toBe(0);
		// A fee of another amount than the purpose names.
		expect(findVatPairs([fee({ amountCents: -1235 }), vat()]).size).toBe(0);
	});

	it('takes neither of two candidates', () => {
		const two = [fee(), fee({ id: 'T-FEE-2', bookedOn: '2026-10-30' }), vat()];
		expect(findVatPairs(two).size).toBe(0);
		// Two VAT lines for one fee: neither.
		const twice = [fee(), vat(), vat({ id: 'T-VAT-2' })];
		expect(findVatPairs(twice).size).toBe(0);
	});

	it('takes no wrong rate: the tax must be the rate the purpose names', () => {
		// 7 % of 12,34 is 0,86, the purpose says 19 %.
		expect(findVatPairs([fee(), vat({ amountCents: -86 })]).size).toBe(0);
		// 16 % fits the amounts, but the books have no key for it.
		expect(
			findVatPairs([fee(), vat({ amountCents: -197, purpose: '16 % USt auf EUR 12,34' })]).size
		).toBe(0);
	});

	it('takes no tax line without its fee, no refund and nothing by words alone', () => {
		expect(findVatPairs([vat()]).size).toBe(0);
		expect(findVatPairs([fee({ amountCents: 1234 }), vat({ amountCents: 234 })]).size).toBe(0);
		expect(findVatPairs([fee(), vat({ purpose: 'Umsatzsteuer Abschluss' })]).size).toBe(0);
	});

	it('does not suggest a pair the person said is none', () => {
		expect(findVatPairs([fee({ vatPairDismissed: ['T-VAT'] }), vat()]).size).toBe(0);
		expect(findVatPairs([fee(), vat({ vatPairDismissed: ['T-FEE'] })]).size).toBe(0);
	});

	it('keeps a pair the person confirmed, whatever the rule would say', () => {
		const at = '2026-11-01T10:00:00.000Z';
		const pairs = findVatPairs([
			// The purpose names nothing the rule could read.
			fee({
				booking: {
					account: '4970',
					taxKey: '9',
					confirmedAt: at,
					vatPair: { with: 'T-VAT', role: 'fee', rate: 19, mode: 'gross' }
				}
			}),
			vat({
				purpose: 'Steuer',
				booking: {
					account: '4970',
					taxKey: '9',
					confirmedAt: at,
					vatPair: { with: 'T-FEE', role: 'tax', rate: 19, mode: 'gross' }
				}
			})
		]);
		expect(pairs.get('T-VAT')).toMatchObject({ state: 'confirmed', mode: 'gross', rate: 19 });
		// One side confirmed otherwise since: no longer a confirmed pair, the rule decides again.
		const half = findVatPairs([
			fee({ booking: { account: '4970', taxKey: '', confirmedAt: at } }),
			vat({
				booking: {
					account: '4970',
					taxKey: '9',
					confirmedAt: at,
					vatPair: { with: 'T-FEE', role: 'tax', rate: 19, mode: 'gross' }
				}
			})
		]);
		expect(half.get('T-FEE')?.state).toBe('suggested');
	});

	it('vatPairOf gives the pair of one booking', () => {
		const all = [fee(), vat(), tx({ id: 'T-OTHER', amountCents: -500, bookedOn: '2026-10-31' })];
		expect(vatPairOf(all[1], all)?.fee.id).toBe('T-FEE');
		expect(vatPairOf(all[2], all)).toBeNull();
	});
});

describe('vatPairPlan', () => {
	const pair = /** @type {any} */ (findVatPairs([fee(), vat()]).get('T-FEE'));

	it('suggests one gross booking with the input-VAT key, and the two lines apart', () => {
		const [gross, separate] = vatPairPlan(pair, {
			settings: defaultDatevSettings(),
			feeAccount: '4970'
		});
		expect(gross).toEqual({
			mode: 'gross',
			fee: { account: '4970', taxKey: '9' },
			tax: { account: '4970', taxKey: '9' }
		});
		expect(separate).toEqual({
			mode: 'separate',
			fee: { account: '4970', taxKey: '' },
			tax: { account: '1576', taxKey: '' }
		});
	});

	it('takes the books keys, the chart accounts and 7 %', () => {
		const settings = defaultDatevSettings();
		settings.taxKeys.input7 = '18';
		const chart = {
			accounts: [
				{ number: '1401', name: 'Abziehbare Vorsteuer 7 %' },
				{ number: '1406', name: 'Abziehbare Vorsteuer 19 %' },
				{ number: '6855', name: 'Nebenkosten des Geldverkehrs' }
			]
		};
		const seven = { ...pair, rate: 7 };
		const [gross, separate] = vatPairPlan(seven, { settings, chart });
		expect(gross.fee).toEqual({ account: '6855', taxKey: '18' });
		expect(separate.tax).toEqual({ account: '1401', taxKey: '' });
		expect(inputVatAccount(19, chart)).toBe('1406');
		expect(inputVatAccount(19, null)).toBe('1576');
		expect(inputVatAccount(7, null)).toBe('1571');
		expect(feeAccountOf('4971', chart)).toBe('4971');
		expect(feeAccountOf(null, null)).toBe('4970');
	});

	it('books both as expense without a key when the books deduct no input tax', () => {
		const settings = { ...defaultDatevSettings(), smallBusiness: true };
		expect(vatPairPlan(pair, { settings })).toEqual([
			{
				mode: 'expense',
				fee: { account: '4970', taxKey: '' },
				tax: { account: '4970', taxKey: '' }
			}
		]);
	});
});
