// The rate of a loan (#1258): a default in the settings, a lender's own rate
// valid from a day for the whole balance; none is never a rate.
import { describe, expect, it } from 'vitest';
import { cleanDayCount, cleanPercent, cleanRates, rateOn, ratesFor } from './rates.js';

describe('cleanPercent', () => {
	it('takes a rate as typed, with comma, point or percent sign', () => {
		expect(cleanPercent('3')).toBe('3');
		expect(cleanPercent(' 2,5 % ')).toBe('2.5');
		expect(cleanPercent('2.50')).toBe('2.5');
		expect(cleanPercent('03.0')).toBe('3');
		expect(cleanPercent(0)).toBe('0');
		expect(cleanPercent('100')).toBe('100');
	});

	it('nothing, a negative, more than 100 or too many decimals is no rate', () => {
		for (const v of ['', null, undefined, '-1', '100.5', '101', '1.23456', 'drei', '1e2'])
			expect(cleanPercent(v)).toBeNull();
	});
});

describe('cleanRates', () => {
	it('keeps a day and a rate each, one per day, oldest first', () => {
		expect(
			cleanRates([
				{ from: '2026-07-01', percent: '3,5' },
				{ from: '2026-03-10', percent: '2' },
				{ from: '2026-07-01', percent: '4' },
				{ from: '2026-02-30', percent: '1' },
				{ from: '2026-05-01', percent: '' },
				null
			])
		).toEqual([
			{ from: '2026-03-10', percent: '2' },
			{ from: '2026-07-01', percent: '4' }
		]);
		expect(cleanRates('x')).toEqual([]);
	});
});

describe('ratesFor and rateOn', () => {
	const lender = { rates: [{ from: '2026-07-01', percent: '3.5' }] };

	it('the default holds until the lender’s own rate does, then that one for the whole balance', () => {
		expect(rateOn(lender, '2', '2026-06-30')).toEqual({ percent: '2', own: false, from: null });
		expect(rateOn(lender, '2', '2026-07-01')).toEqual({
			percent: '3.5',
			own: true,
			from: '2026-07-01'
		});
		expect(ratesFor(lender, '2').map((r) => r.percent)).toEqual(['2', '3.5']);
	});

	it('without a default there is no rate before the lender’s own', () => {
		expect(rateOn(lender, null, '2026-06-30')).toBeNull();
		expect(rateOn({ rates: [] }, null, '2026-06-30')).toBeNull();
		expect(rateOn(null, '', '2026-06-30')).toBeNull();
	});

	it('interest-free is a rate', () => {
		expect(rateOn({ rates: [] }, '0', '2026-06-30')?.percent).toBe('0');
	});
});

describe('cleanDayCount', () => {
	it('act/act unless another known one is chosen', () => {
		expect(cleanDayCount('30/360')).toBe('30/360');
		expect(cleanDayCount('act/365')).toBe('act/365');
		expect(cleanDayCount('x')).toBe('act/act');
		expect(cleanDayCount(undefined)).toBe('act/act');
	});
});
