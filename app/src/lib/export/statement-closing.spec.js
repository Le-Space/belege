import { describe, expect, it } from 'vitest';

import { pdfaStructure } from '@le-space/pdf/testing/pdfa-structure';
import * as made from './year-closing.fixtures.js';
import { holdingsReport } from '../holdings/report.js';
import { holdingsSettings } from '../holdings/settings.js';
import { transferCosts } from '../holdings/transfers.js';
import { closingPart } from './statement-closing.js';
import { planMonth } from './plan.js';
import { statementPdf } from './statement-pdf.js';
import { statementsOfYear } from './year-statements.js';
import { unvaluedStatements, withClosingValuations } from './year-valuation.js';

// The closing part's sums, added up from the figures as they are printed. All
// books are made up (year-closing.fixtures.js).

/** @typedef {import('./statement-closing.js').Line} Line */

/** `16.428,57 EUR` → an integer at `places` decimals. @param {string} figure @param {number} places */
function printed(figure, places) {
	const m = /^(-?)([\d.]+)(?:,(\d+))?/.exec(figure);
	if (!m) throw new Error(`not a figure: ${figure}`);
	const n = BigInt(m[2].replaceAll('.', '') + (m[3] ?? '').padEnd(places, '0'));
	return m[1] ? -n : n;
}

/** Every sum of a statement's closing part, from the printed lines alone. @param {any} statement */
function addsUp(statement) {
	const { blocks } = closingPart(statement);
	let sums = 0;
	for (const b of blocks) {
		if (b.kind === 'value') {
			const [held, times] = b.lines;
			const results = b.lines.filter((l) => l.result);
			if (!results.length) continue;
			const market = printed(results[0].figure, 2);
			const product =
				times.sign === '×' ? printed(held.figure, 12) * printed(times.figure, 12) : 0n;
			// Half a cent away from zero, as every value in the books.
			expect(market).toBe((product + 5n * 10n ** 21n) / 10n ** 22n);
			if (results[1]) {
				const book = /** @type {Line} */ (b.lines.find((l) => l.sign === '−'));
				expect(printed(results[1].figure, 2)).toBe(market - printed(book.figure, 2));
			}
			sums++;
			continue;
		}
		const result = b.lines.find((l) => l.result);
		if (!result) continue;
		let sum = 0n;
		for (const l of b.lines) {
			if (l.after || l.result) continue;
			const n = printed(l.figure, 18);
			sum += l.sign === '−' ? -n : n;
		}
		expect({ block: b.title, sum }).toEqual({ block: b.title, sum: printed(result.figure, 18) });
		sums++;
	}
	return sums;
}

/** @param {{ method?: 'fifo' | 'average', scope?: 'asset' | 'wallet', rates?: any, books?: any }} [o] */
async function year({ method = 'fifo', scope = 'asset', rates = made.fetchRates, books } = {}) {
	const b = books ?? made.books;
	const all = { ...b, transfers: transferCosts(b, { method, scope }) };
	const settings = holdingsSettings({ method, scope });
	const statements = await withClosingValuations(statementsOfYear({ year: 2026, ...all }), {
		books: all,
		settings,
		fetchRates: rates
	});
	const of = (/** @type {string} */ id) =>
		/** @type {any} */ (statements.find((s) => s.account.id === id));
	return { statements, of, settings, books: all };
}
/** @param {any} statement @param {string} kind */
const block = (statement, kind) =>
	/** @type {any} */ (closingPart(statement).blocks.find((b) => b.kind === kind));

describe('every printed sum adds up from its printed lines', () => {
	for (const method of /** @type {const} */ (['fifo', 'average']))
		for (const scope of /** @type {const} */ (['asset', 'wallet']))
			for (const [name, rates] of /** @type {const} */ ([
				['with closing rates', made.fetchRates],
				['without', made.noRates]
			]))
				it(`${method}, cost per ${scope}, ${name}`, async () => {
					const { statements } = await year({ method, scope, rates });
					expect(statements).toHaveLength(5);
					const sums = statements.map((s) => [s.account.id, addsUp(s)]);
					const value = rates === made.fetchRates ? 1 : 0;
					// Quantity, book value, realised result, value; a euro account its balance.
					expect(Object.fromEntries(sums)).toEqual({
						wallet: 3 + value,
						exchange: 3 + value,
						usd: 2 + value,
						bank: 1,
						'exchange-eur': 1
					});
				});

	it('a month’s statement too', () => {
		for (const s of planMonth({ month: '2026-04', ...made.books }).statements)
			expect(addsUp(s)).toBe(1);
	});
});

describe('nothing reads like a balance that is none', () => {
	it('sold out, the book value not known: no total over transfers at cost and sales at the day’s rate', async () => {
		const accounts = made.accounts.map((a) =>
			a.id === 'exchange'
				? {
						...a,
						monthBalances: { '2025-12': { closing: '30000000' }, '2026-12': { closing: '0' } }
					}
				: a
		);
		const sold = {
			...made.transactions.find((t) => t.id === 'x1'),
			id: 'x2',
			quantity: '-25000000'
		};
		const { of } = await year({
			books: { ...made.books, accounts, transactions: [...made.transactions, sold] }
		});
		const s = of('exchange');
		expect(s.carrying).toMatchObject({ reason: 'opening-units', sum: null });
		const lines = block(s, 'amounts').lines;
		expect(lines.map((/** @type {Line} */ l) => l.label)).toEqual([
			'Abgänge zum Tageskurs',
			'Eigene Umbuchungen, Eingang (AK)'
		]);
		expect(lines.some((/** @type {Line} */ l) => l.result)).toBe(false);
		expect(block(s, 'value').lines.find((/** @type {Line} */ l) => l.result).figure).toBe(
			'0,00 EUR'
		);
	});
});

describe('an exchange’s trade says what happened to the account’s asset', () => {
	const leg = (
		/** @type {string} */ id,
		/** @type {string} */ accountId,
		/** @type {string} */ exchangeType,
		/** @type {number} */ amountCents,
		/** @type {Record<string, any>} */ more = {}
	) => ({
		id,
		sourceId: id,
		accountId,
		source: 'kraken',
		currency: 'EUR',
		deleted: false,
		bookedOn: '2026-05-20',
		txRef: 'TMADE-UP001',
		exchangeType,
		purpose: 'Kauf · Ref. TMADE-UP001',
		amountCents,
		...more
	});
	const coin = (/** @type {string} */ quantity, asset = 'BTC') => ({
		asset,
		decimals: 8,
		quantity
	});
	/** @param {Record<string, any>[]} transactions @param {string} id */
	const textOf = (transactions, id) =>
		planMonth({ month: '2026-05', ...made.books, transactions, classifications: {} })
			.statements.flatMap((s) => s.lines)
			.find((l) => l.tx.id === id)?.text;

	it('a sale, a purchase, a swap, one side only, the fee; the stored booking stays', () => {
		const sale = [
			leg('a', 'exchange', 'spend', -5000, coin('-100000')),
			leg('b', 'exchange-eur', 'receive', 5000),
			leg('b:fee', 'exchange-eur', 'receive', -10, { purpose: 'Gebühr Kauf · Ref. TMADE-UP001' })
		];
		expect(textOf(sale, 'a')).toBe('Verkauf gegen EUR · Ref. TMADE-UP001');
		expect(textOf(sale, 'b')).toBe('Verkauf von BTC · Ref. TMADE-UP001');
		expect(textOf(sale, 'b:fee')).toBe('Gebühr Handel · Ref. TMADE-UP001');
		expect(sale[0].purpose).toBe('Kauf · Ref. TMADE-UP001');
		const purchase = [
			leg('a', 'exchange', 'receive', 5000, coin('100000')),
			leg('b', 'exchange-eur', 'spend', -5000)
		];
		expect(textOf(purchase, 'a')).toBe('Kauf gegen EUR · Ref. TMADE-UP001');
		expect(textOf(purchase, 'b')).toBe('Kauf von BTC · Ref. TMADE-UP001');
		const swap = [
			leg('a', 'exchange', 'spend', -5000, coin('-100000')),
			leg('b', 'usd', 'receive', 5000, coin('700000', 'ETH'))
		];
		expect(textOf(swap, 'a')).toBe('Tausch in ETH · Ref. TMADE-UP001');
		expect(textOf([sale[0]], 'a')).toBe('Handel, Abgang · Ref. TMADE-UP001');
	});
});

describe('the cost kept per asset across accounts', () => {
	it('the shift stands on both accounts, comes out at nothing, and the end is the Bestandsliste’s', async () => {
		const { of, settings, books } = await year();
		const shifts = ['wallet', 'exchange'].map((id) => of(id).carrying.parts.shift);
		expect(shifts[0]).not.toBe(0);
		expect(shifts[0] + shifts[1]).toBe(0);
		const { valuation } = await holdingsReport({
			books,
			settings,
			date: '2026-12-31',
			fetchRates: made.fetchRates
		});
		for (const id of ['wallet', 'exchange'])
			expect(of(id).carrying.sum).toEqual({
				to: 'value',
				cents: valuation.rows.find((r) => r.account === id)?.fifo.value,
				booked: false
			});
	});

	it('per wallet there is no shift', async () => {
		const { of } = await year({ scope: 'wallet' });
		expect(of('wallet').carrying.parts).toMatchObject({ shift: 0, shiftCost: 0 });
	});
});

describe('what is not known', () => {
	it('no closing rate: the way to the closing balance at cost, one neutral sentence, no advice', async () => {
		const { statements, of } = await year({ rates: made.noRates });
		const s = of('wallet');
		expect(s.carrying.sum).toMatchObject({ to: 'cost', cents: s.carrying.closing.cost });
		expect(block(s, 'book').lines.find((/** @type {Line} */ l) => l.result).label).toBe(
			'Endbestand zu Anschaffungskosten'
		);
		const { notes } = closingPart(s);
		expect(notes).toContain('Zum 31.12.2026 liegt kein Schlusskurs vor.');
		for (const x of statements) {
			const text = JSON.stringify(closingPart(x), (_, v) => (typeof v === 'bigint' ? `${v}` : v));
			expect(text).not.toMatch(/Bridge|Netzwerk|Menü/);
			expect(text).not.toContain('..');
		}
		// The person is told, with the reason, before the file is made.
		expect(unvaluedStatements(statements).map((u) => [u.accountId, u.why])).toEqual(
			[
				['exchange', made.ADVICE],
				['wallet', made.ADVICE],
				['usd', made.ADVICE]
			].sort((a, b) => order(statements, a[0]) - order(statements, b[0]))
		);
	});

	it('a holding whose cost is not known never reads 0', async () => {
		const transactions = made.transactions.map((t) =>
			t.id === 'w25' ? { ...t, amountCents: 0, rateMissing: true, valuation: null } : t
		);
		const { of } = await year({ books: { ...made.books, transactions }, scope: 'wallet' });
		const c = of('wallet').carrying;
		expect(c.reason).toBe('cost-missing');
		expect(c.opening.cents).toBeNull();
		expect(c.closing.cents).toBeNull();
		expect(c.sum).toBeNull();
		expect(block(of('wallet'), 'book').lines).toHaveLength(1);
	});

	it('nothing held at the end: 0,00 without a rate, and nobody is asked to try again', async () => {
		const accounts = made.accounts.map((a) => (a.id === 'usd' ? { ...a, balance: '0.00' } : a));
		const transactions = [
			...made.transactions,
			{
				...made.transactions.find((t) => t.id === 'd2'),
				id: 'd3',
				bookedOn: '2026-11-02',
				quantity: '-750000',
				amountCents: -660000
			}
		];
		const { statements, of } = await year({
			books: { ...made.books, accounts, transactions },
			rates: made.noRates
		});
		expect(of('usd').closingValuation).toMatchObject({ cents: 0, missing: null });
		expect(unvaluedStatements(statements).map((u) => u.accountId)).not.toContain('usd');
		expect(block(of('usd'), 'value').lines.find((/** @type {Line} */ l) => l.result).figure).toBe(
			'0,00 EUR'
		);
		addsUp(of('usd'));
	});
});

/** @param {any[]} statements @param {string} id */
const order = (statements, id) => statements.findIndex((s) => s.account.id === id);

describe('the file', () => {
	it('every statement is PDF/A-2b in its structure, and the same file each time', async () => {
		const created = new Date('2027-01-20T08:00:00Z');
		const { statements } = await year();
		for (const s of statements) {
			const bytes = await statementPdf(s, { created });
			const a = pdfaStructure(bytes);
			expect(a.pdfaid).toEqual({ part: '2', conformance: 'B' });
			expect(a.outputIntent).toBe(true);
			expect(a.embeddedFonts).toBeGreaterThan(0);
			expect(a.standardFonts).toEqual([]);
			expect(a.xmp.title).toBe(a.info.Title);
		}
		// Compared as buffers: a deep comparison goes through the bytes one by one.
		const [one, again] = [
			await statementPdf(statements[0], { created }),
			await statementPdf(statements[0], { created })
		];
		expect(Buffer.compare(one, again)).toBe(0);
	});
});
