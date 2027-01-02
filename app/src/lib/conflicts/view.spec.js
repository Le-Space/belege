// What a notice says: every decision has a name and words for its values in
// both languages, and an exported month is named. Made-up data.
import { afterAll, describe, expect, it } from 'vitest';

import { locale } from '../i18n/locale.svelte.js';
import { t } from '../i18n/index.js';
import { DECISIONS, keysFor } from './testing.js';
import { exportedMonths, monthsOf, subjectText, transactionOf, valueText } from './view.js';

const before = locale.current;
afterAll(() => (locale.current = before));

const books = {
	transactions: [
		{
			id: 't1',
			bookedOn: '2026-09-02',
			counterparty: 'Wolkenfabrik Hosting GmbH',
			amountCents: -1234
		}
	],
	receipts: [{ id: 'r1', vendor: 'Stromwerk Test AG' }],
	matches: [{ id: 'm1', transactionId: 't1', receiptId: 'r1', state: 'auto' }],
	events: [{ id: 'e1', kind: 'export', month: '2026-09', at: '2026-10-01T08:00:00Z' }],
	travel: [{ id: 'trip1', kind: 'trip', destination: 'Musterstadt' }],
	loanSettings: { lenders: [{ id: 'l1', name: 'Gesellschafterin A' }] }
};
/** @param {string} collection @param {Record<string, any>} record */
const conflict = (collection, record) =>
	/** @type {any} */ ({ collection, id: record.id, current: { record }, others: [] });

describe('the notice', () => {
	for (const language of /** @type {const} */ (['de', 'en'])) {
		it(`${language}: a name and a value for every decision, made or not`, () => {
			locale.current = language;
			for (const [collection, decisions] of Object.entries(DECISIONS)) {
				expect(t(`conflict.what.${collection}`)).not.toContain('conflict.');
				for (const d of decisions) {
					expect(t(`conflict.field.${d.id}`)).not.toContain('conflict.');
					for (const record of [{}, ...keysFor(d.id)]) {
						const text = valueText(d.id, record, books);
						expect(text).toBeTruthy();
						expect(text).not.toContain('conflict.');
					}
				}
			}
		});
	}

	it('names the payment, also for a link and a deleted one', () => {
		locale.current = 'de';
		expect(subjectText(conflict('transactions', { ...books.transactions[0], deleted: true }))).toBe(
			'02.09.2026 · Wolkenfabrik Hosting GmbH'
		);
		const link = conflict('matches', books.matches[0]);
		expect(subjectText(link, books)).toContain('↔ Stromwerk Test AG');
		expect(transactionOf(link)).toBe('t1');
		expect(transactionOf(conflict('receipts', books.receipts[0]))).toBeNull();
	});

	it('says which of its months were exported', () => {
		const receipt = conflict('receipts', books.receipts[0]);
		expect(monthsOf(receipt, books)).toEqual(['2026-09']);
		expect(exportedMonths(receipt, books)).toEqual(['2026-09']);
		expect(exportedMonths(receipt, { ...books, events: [] })).toEqual([]);
	});
});
