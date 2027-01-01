// New receipts that lie in another year than the one shown. Made-up records only.
import { describe, expect, it } from 'vitest';

import { newElsewhere } from './new-elsewhere.js';
import { yearIndex } from './year.js';

const SINCE = '2027-01-08T09:00:00.000Z';
const NOW = '2027-01-08T09:05:00.000Z';
/** @param {string} id @param {string} documentDate @param {Record<string, any>} [extra] */
const receipt = (id, documentDate, extra = {}) => ({ id, documentDate, createdAt: NOW, ...extra });
/** @param {Record<string, any>[]} receipts @param {number} year @param {Record<string, any>[]} [transactions] */
const elsewhere = (receipts, year, transactions = []) =>
	newElsewhere(receipts, {
		year,
		since: SINCE,
		yearsOf: yearIndex({ transactions, receipts, matches: [], questions: [] }).receiptYears
	});

describe('new receipts of another year', () => {
	it('counts those added since the app was opened, per year, newest first', () => {
		const receipts = [
			receipt('r1', '2026-12-30'),
			receipt('r2', '2026-12-31'),
			receipt('r3', '2025-06-01'),
			receipt('r4', '2027-01-02')
		];
		expect(elsewhere(receipts, 2027)).toEqual([
			{ year: 2026, count: 2 },
			{ year: 2025, count: 1 }
		]);
		expect(elsewhere(receipts, 2026)).toEqual([
			{ year: 2027, count: 1 },
			{ year: 2025, count: 1 }
		]);
	});

	it('says nothing of older or deleted ones, nor of one paid in the year shown', () => {
		const receipts = [
			receipt('r1', '2026-12-30', { createdAt: '2027-01-08T08:59:59.000Z' }),
			receipt('r2', '2026-12-30', { deleted: true }),
			receipt('r3', '2026-12-30')
		];
		const paid = [{ id: 't1', bookedOn: '2027-01-05', receiptId: 'r3' }];
		expect(elsewhere(receipts, 2027, paid)).toEqual([]);
	});
});
