// What Zahlungen shows, kept while the books are open. Made-up values only.
import { afterEach, describe, expect, it } from 'vitest';

import { defaultView, forgetView, keepView, startView } from './view.js';

afterEach(forgetView);

const params = (/** @type {string} */ q) => new URLSearchParams(q);

describe('the kept view of Zahlungen', () => {
	it('starts with "Nur ohne Beleg" and nothing else chosen', () => {
		expect(startView({}, params(''))).toEqual({
			receiptFilter: 'ohne',
			accountId: '',
			chosenMonth: null,
			query: ''
		});
	});

	it('comes back for the same books', () => {
		const books = {};
		keepView(books, {
			receiptFilter: 'alle',
			accountId: 'acc-1',
			chosenMonth: '2026-03',
			query: 'strom'
		});
		expect(startView(books, params(''))).toEqual({
			receiptFilter: 'alle',
			accountId: 'acc-1',
			chosenMonth: '2026-03',
			query: 'strom'
		});
	});

	it('is kept even when that filter shows nothing', () => {
		const books = {};
		keepView(books, { ...defaultView(), receiptFilter: 'geaendert' });
		expect(startView(books).receiptFilter).toBe('geaendert');
	});

	it('starts again for other books or after an unlock (a new store)', () => {
		const books = {};
		keepView(books, { ...defaultView(), receiptFilter: 'konto' });
		expect(startView({}, params('')).receiptFilter).toBe('ohne');
		expect(startView(null, params('')).receiptFilter).toBe('ohne');
	});

	it('is forgotten when the books are locked', () => {
		const books = {};
		keepView(books, { ...defaultView(), receiptFilter: 'alle' });
		keepView(null, { ...defaultView(), receiptFilter: 'alle' });
		expect(startView(books).receiptFilter).toBe('ohne');
	});

	it('gives way to a link that says what to show', () => {
		const books = {};
		keepView(books, {
			receiptFilter: 'konto',
			accountId: 'acc-1',
			chosenMonth: '2026-03',
			query: 'x'
		});
		expect(startView(books, params('fluss=income'))).toEqual(defaultView());
		expect(startView(books, params('tx=tx-1'))).toEqual(defaultView());
		// startView itself does not forget it.
		expect(startView(books, params('')).receiptFilter).toBe('konto');
	});

	it('keeps only what it knows', () => {
		const books = {};
		keepView(
			books,
			/** @type {any} */ ({ receiptFilter: 'irgendwas', chosenMonth: 'März', query: 3 })
		);
		expect(startView(books)).toEqual(defaultView());
	});

	it('hands out a copy', () => {
		const books = {};
		keepView(books, { ...defaultView(), query: 'a' });
		startView(books).query = 'b';
		expect(startView(books).query).toBe('a');
	});
});
