import { describe, expect, it } from 'vitest';
import { extractText, getDocumentProxy } from 'unpdf';

import { holdingsReport } from '../holdings/report.js';
import { holdingsList } from '../holdings/list.js';
import { holdingsSettings } from '../holdings/settings.js';
import { statementPdf } from './statement-pdf.js';
import { statementsOfYear } from './year-statements.js';
import { withClosingValuations } from './year-valuation.js';

// Made-up books (#1255): a wallet in XMR that starts the year with 6, receives
// 4 from Wolkenfabrik Hosting GmbH, pays 9,99 and ends with 0,01. All figures
// and rates are invented.

/** `9.99` XMR → its smallest unit (12 decimals). @param {string} amount */
const xmr = (amount) => {
	const neg = amount.startsWith('-');
	const [i, f = ''] = amount.replace('-', '').split('.');
	return `${neg ? '-' : ''}${BigInt(i + f.padEnd(12, '0'))}`;
};

/** @param {string} id @param {Record<string, any>} [more] */
const wallet = (id, more = {}) => ({
	id,
	name: `Wallet ${id.toUpperCase()}`,
	kind: 'wallet',
	source: 'monero',
	asset: 'XMR',
	decimals: 12,
	currency: 'EUR',
	ledgerAccount: '1350',
	createdAt: '2025-01-01T00:00:00Z',
	...more
});

/** @param {Record<string, any>} o */
const tx = (o) => ({
	currency: 'EUR',
	deleted: false,
	source: 'monero',
	asset: 'XMR',
	decimals: 12,
	bookedOn: String(o.bookedAt).slice(0, 10),
	valuation: { rate: '100', source: 'kraken' },
	...o
});

const bought = tx({
	id: 'buy',
	accountId: 'a',
	bookedAt: '2025-05-01T10:00:00Z',
	quantity: xmr('6'),
	amountCents: 60000,
	counterparty: 'Stromwerk Test AG'
});
const received = tx({
	id: 'in',
	accountId: 'a',
	bookedAt: '2026-03-02T10:00:00Z',
	quantity: xmr('4'),
	amountCents: 40000,
	counterparty: 'Wolkenfabrik Hosting GmbH'
});
const paid = tx({
	id: 'out',
	accountId: 'a',
	bookedAt: '2026-09-03T10:00:00Z',
	quantity: xmr('-9.99'),
	amountCents: -95000,
	counterparty: 'Stromwerk Test AG'
});

/** The wallet as its source reports it: 6 at the end of 2025, 0,01 at the end of 2026. */
const walletA = wallet('a', {
	monthBalances: {
		'2025-12': { closing: xmr('6'), source: 'history' },
		'2026-12': { closing: xmr('0.01'), source: 'history' }
	}
});

/** @param {Record<string, any>[]} transactions @param {Record<string, any>[]} [accounts] */
const booksOf = (transactions, accounts = [walletA]) => ({
	transactions,
	accounts,
	receipts: [],
	matches: [],
	classifications: {}
});

/** Made-up closing rates: 90 EUR at the end of 2025 (below cost), 120 EUR at the end of 2026. */
const RATES = /** @type {Record<string, string>} */ ({ '2025-12-31': '90', '2026-12-31': '120' });
/** @type {any} */
const fetchRates = async (
	/** @type {string[]} */ assets,
	/** @type {{ date: string, instant: string }} */ cutoff
) =>
	Object.fromEntries(
		assets.map((a) => [
			a,
			RATES[cutoff.date]
				? { rate: RATES[cutoff.date], source: 'kraken', at: cutoff.instant }
				: { error: 'no rate found' }
		])
	);
/** @type {any} */
const paused = async (/** @type {string[]} */ assets) =>
	Object.fromEntries(assets.map((a) => [a, { error: 'paused' }]));

/**
 * The year's statement of one account, valued as the export values it.
 *
 * @param {ReturnType<typeof booksOf>} books
 * @param {import('../holdings/settings.js').HoldingsSettings} settings
 * @param {{ id?: string, rates?: any }} [o]
 */
async function statementOf(books, settings, { id = 'a', rates = fetchRates } = {}) {
	const all = await withClosingValuations(statementsOfYear({ year: 2026, ...books }), {
		books,
		settings,
		fetchRates: rates
	});
	return /** @type {any} */ (all.find((s) => s.account.id === id));
}

/** The Bestandsliste's line of an account at a date. */
async function listLine(
	/** @type {ReturnType<typeof booksOf>} */ books,
	/** @type {import('../holdings/settings.js').HoldingsSettings} */ settings,
	/** @type {string} */ date,
	id = 'a'
) {
	const list = holdingsList(await holdingsReport({ books, settings, date, fetchRates }));
	return list.lines.find((l) => l.accountId === id);
}

const text = async (/** @type {any} */ statement) => {
	const bytes = await statementPdf(statement, { created: new Date('2027-01-20T08:00:00Z') });
	const { text } = await extractText(await getDocumentProxy(bytes), { mergePages: true });
	return text.replace(/\s+/g, ' ');
};

describe('the carrying value of a crypto account’s year (#1255)', () => {
	const books = booksOf([bought, received, paid]);

	for (const method of /** @type {const} */ (['fifo', 'average'])) {
		it(`opening and closing are the Bestandsliste’s values, and the year leads from one to the other (${method})`, async () => {
			const settings = holdingsSettings({ method, scope: 'wallet' });
			const s = await statementOf(books, settings);
			const c = s.carrying;
			// The opening balance: the value the list of the date before carries, written down.
			const before = await listLine(books, settings, '2025-12-31');
			expect(before).toMatchObject({ cost: 60000, value: 54000, writeDown: 6000 });
			expect(c.opening).toMatchObject({ cents: before?.value, cost: 60000, writeDown: 6000 });
			expect(c.previousList).toBe('BL-2025-12-31');
			// The closing balance: the value the list of the date carries, in its row.
			const now = await listLine(books, settings, '2026-12-31');
			expect(now?.value).not.toBeNull();
			expect(c.closing.cents).toBe(now?.value);
			expect(c).toMatchObject({ list: 'BL-2026-12-31', row: now?.position, reason: null, method });
			// Opening + additions − disposals at cost + the released write-down ± this date's = closing.
			const p = c.parts;
			expect(p).toMatchObject({ additions: 40000, transfersIn: 0, transfersOut: 0 });
			// By FIFO the units held at the start all left, and their write-down with them.
			if (method === 'fifo') expect(p).toMatchObject({ disposals: 99900, released: 6000 });
			expect(
				c.opening.cents + p.additions - p.disposals + p.released + /** @type {number} */ (p.change)
			).toBe(c.closing.cents);
			// The disposals at cost are what the realised result is measured against.
			expect(s.realised).toMatchObject({ count: 1, unknown: 0, sum: 95000 - p.disposals });
		});
	}

	it('on the PDF: the change of the year, opening + change = closing, the book values and the reconciliation', async () => {
		const flat = await text(
			await statementOf(books, holdingsSettings({ method: 'fifo', scope: 'wallet' }))
		);
		for (const part of [
			'Anfangsbestand (laut Wallet) 6 Buchwert 540,00',
			'Endbestand (laut Wallet, abgestimmt) 0,01 Buchwert 1,00',
			'Veränderung im Jahr -5,99 -550,00',
			'Veränderung im Jahr: Zugänge abzüglich Abgänge, kein Bestand',
			'Anfangsbestand 6 XMR + Veränderung -5,99 XMR = Endbestand 0,01 XMR.',
			'Überleitung Buchwert (FIFO)',
			'Anfangsbestand zum Buchwert 540,00',
			'+ Zugänge zu Anschaffungskosten 400,00',
			'− Abgänge zu Anschaffungskosten 999,00',
			'+ Aufgelöste Abschreibung des Vorjahres 60,00',
			'= Endbestand zum Buchwert 1,00',
			'Anschaffungskosten der am 31.12.2025 gehaltenen Einheiten nach FIFO (600,00 EUR) abzüglich der bis dahin gebuchten Abschreibung (60,00 EUR), wie die Bestandsliste BL-2025-12-31 sie führt.',
			'Kein Marktkurs: ein Anfangsbestand wird nicht neu bewertet.',
			'Endbestand zum Buchwert = anzusetzender Wert der Bestandsliste BL-2026-12-31, Zeile 1.'
		])
			expect(flat).toContain(part);
		// Nothing reads like a balance below nothing.
		expect(flat).not.toContain('Saldo');
		// The euro amounts are no realised result here: the year started with a holding.
		expect(flat).not.toContain('Rest der Euro-Beträge');
	});

	it('a holding older than the bookings: the opening says its cost is not known, and no cost is assumed', async () => {
		const settings = holdingsSettings({ method: 'fifo', scope: 'wallet' });
		const s = await statementOf(booksOf([received, paid]), settings);
		expect(s.carrying.opening).toMatchObject({ cents: null, cost: 0, booked: '0' });
		expect(s.carrying.reason).toBe('opening-units');
		// The disposal takes what the bookings brought in; beyond that its result is not known.
		expect(s.realised).toMatchObject({ count: 1, unknown: 1, sum: 0 });
		const flat = await text(s);
		for (const part of [
			'Anfangsbestand (laut Wallet) 6 nicht bekannt',
			'Anfangsbestand: Anschaffungskosten nicht bekannt. Die Quelle meldet 6 XMR, die Buchungen ergeben zum 31.12.2025 0 XMR',
			'kein Wert angesetzt, weder 0 noch ein Tageskurs',
			'Keine Überleitung in Euro: die Anschaffungskosten des Anfangsbestands sind nicht bekannt.'
		])
			expect(flat).toContain(part);
		expect(flat).not.toContain('Überleitung Buchwert');
	});

	it('without rates: the opening at cost, said so, and no reconciliation', async () => {
		const settings = holdingsSettings({ method: 'fifo', scope: 'wallet' });
		const s = await statementOf(books, settings, { rates: paused });
		expect(s.carrying.opening).toMatchObject({ cents: 60000, unvalued: true, writeDown: 0 });
		expect(s.carrying).toMatchObject({ reason: 'no-rate', closing: { cents: null, cost: 100 } });
		const flat = await text(s);
		expect(flat).toContain('Anfangsbestand (laut Wallet) 6 Buchwert 600,00');
		expect(flat).toContain('dort ohne Schlusskurs nicht bewertet, daher die Anschaffungskosten');
		expect(flat).toContain('Keine Überleitung in Euro: ohne Schlusskurs zum Stichtag');
		// A source that cannot be asked at all leaves the same.
		const failing = await statementOf(books, settings, {
			rates: async () => {
				throw new Error('bridge gone');
			}
		});
		expect(failing.carrying).toMatchObject({ reason: 'no-rate', opening: { cents: 60000 } });
	});

	it('cost kept per asset across accounts: the account’s share is the list’s, and no reconciliation is invented', async () => {
		// Wallet A bought first and cheaper; wallet B sells – by FIFO across both, A's lot goes.
		const b = wallet('b', {
			monthBalances: {
				'2025-12': { closing: xmr('1'), source: 'history' },
				'2026-12': { closing: xmr('0'), source: 'history' }
			}
		});
		const a = wallet('a', {
			monthBalances: {
				'2025-12': { closing: xmr('1'), source: 'history' },
				'2026-12': { closing: xmr('1'), source: 'history' }
			}
		});
		const shared = booksOf(
			[
				tx({
					id: 'a1',
					accountId: 'a',
					bookedAt: '2025-02-01T10:00:00Z',
					quantity: xmr('1'),
					amountCents: 5000
				}),
				tx({
					id: 'b1',
					accountId: 'b',
					bookedAt: '2025-03-01T10:00:00Z',
					quantity: xmr('1'),
					amountCents: 8000
				}),
				tx({
					id: 'b2',
					accountId: 'b',
					bookedAt: '2026-04-01T10:00:00Z',
					quantity: xmr('-1'),
					amountCents: -11000
				})
			],
			[a, b]
		);
		const settings = holdingsSettings({ method: 'fifo', scope: 'asset' });
		const s = await statementOf(shared, settings, { id: 'b' });
		const before = await listLine(shared, settings, '2025-12-31', 'b');
		expect(s.carrying.opening.cents).toBe(before?.value);
		expect(s.carrying.reason).toBe('shared-pool');
		expect(await text(s)).toContain(
			'Keine Überleitung in Euro: die Anschaffungskosten werden je Asset über alle Konten geführt'
		);
	});

	it('a month’s statement of a crypto account names the change too, and gets no book value', async () => {
		const { monthStatements } = await import('./statement.js');
		const [month] = monthStatements({
			month: '2026-09',
			accounts: [walletA],
			transactions: [paid],
			classifications: {},
			receiptNumbers: new Map()
		});
		const flat = await text(month);
		expect(flat).toContain('Veränderung im Monat -9,99 -950,00');
		expect(flat).not.toContain('Buchwert');
	});
});
