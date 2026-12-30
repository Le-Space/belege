import { describe, expect, it } from 'vitest';
import { extractText, getDocumentProxy } from 'unpdf';

import { fetchClosingRates } from './closing-rates.js';
import { foreignCurrency, foreignList, isForeignBankAccount, yearBefore } from './foreign.js';
import { fxLinesAt, fxYearEndLines } from './foreign-datev.js';
import { holdingsReport } from './report.js';
import { holdingsList } from './list.js';
import { holdingsCsv } from './list-csv.js';
import { holdingsPdf } from './list-pdf.js';
import { DEFAULTS, holdingsSettings } from './settings.js';
import { YEAR_END_PROPOSALS } from './year-end-accounts.js';
import { statementPdf } from '../export/statement-pdf.js';
import { statementsOfYear } from '../export/year-statements.js';
import { withClosingValuations } from '../export/year-valuation.js';

// Made-up books (#1222): a USD account from a CAMT file (the currency kept as
// `asset`) with a balance the bank reported, a CHF account from Enable Banking
// (the currency only as `currency`) without one, a euro account, and a USDC
// wallet that stays a crypto account.
const usd = {
	id: 'usd',
	name: 'Konto A USD',
	source: 'camt',
	currency: 'USD',
	asset: 'USD',
	decimals: 2,
	ledgerAccount: '1210',
	balance: '1490.00',
	balanceOn: '2027-01-10'
};
const chf = {
	id: 'chf',
	name: 'Konto B CHF',
	source: 'enablebanking',
	currency: 'CHF',
	ledgerAccount: '1220'
};
const eur = { id: 'eur', name: 'Konto C', source: 'camt', currency: 'EUR', ledgerAccount: '1200' };
const usdc = {
	id: 'usdc',
	name: 'Wallet USDC',
	source: 'evm',
	kind: 'wallet',
	asset: 'USDC',
	decimals: 6,
	currency: 'EUR',
	ledgerAccount: '1341'
};
const accounts = [usd, chf, eur, usdc];

/** A booking in a foreign currency, valued at its day's rate. @param {Record<string, any>} o */
const fx = (o) => ({
	currency: 'EUR',
	deleted: false,
	counterparty: 'Wolkenfabrik Hosting GmbH',
	decimals: 2,
	valuation: { rate: '1', source: 'ecb' },
	...o
});
const transactions = [
	fx({
		id: 'u0',
		accountId: 'usd',
		source: 'camt',
		bookedOn: '2025-11-01',
		asset: 'USD',
		quantity: '100000',
		amountCents: 95000
	}),
	fx({
		id: 'u1',
		accountId: 'usd',
		source: 'camt',
		bookedOn: '2026-03-01',
		asset: 'USD',
		quantity: '80000',
		amountCents: 73600
	}),
	fx({
		id: 'u2',
		accountId: 'usd',
		source: 'camt',
		bookedOn: '2026-08-01',
		asset: 'USD',
		quantity: '-30000',
		amountCents: -27000
	}),
	// After the date: not counted.
	fx({
		id: 'u3',
		accountId: 'usd',
		source: 'camt',
		bookedOn: '2027-01-02',
		asset: 'USD',
		quantity: '-1000',
		amountCents: -900
	}),
	fx({
		id: 'c1',
		accountId: 'chf',
		source: 'enablebanking',
		bookedOn: '2026-05-01',
		asset: 'CHF',
		quantity: '200000',
		amountCents: 208000
	}),
	{
		id: 'e1',
		accountId: 'eur',
		source: 'camt',
		bookedOn: '2026-04-01',
		amountCents: -1234,
		currency: 'EUR'
	}
];
const books = { transactions, accounts, receipts: [], matches: [], classifications: {} };

/** Made-up reference rates, EUR per unit, by currency and day. */
const RATES = /** @type {Record<string, Record<string, { rate: string, at: string }>>} */ ({
	USD: {
		'2026-12-31': { rate: '0.9', at: '2026-12-31' },
		'2025-12-31': { rate: '0.96', at: '2025-12-31' }
	},
	// The 31st without a rate: the last before it.
	CHF: { '2026-12-31': { rate: '1.0625', at: '2026-12-30' } }
});

function client() {
	/** @type {any[]} */
	const asked = [];
	return {
		asked,
		/** @param {string} asset @param {string} date @param {any} [options] */
		async rate(asset, date, options) {
			asked.push([asset, date, options ?? null]);
			const r = RATES[asset]?.[date];
			if (!r) throw new Error('no rate found');
			return { ...r, source: 'ecb' };
		}
	};
}

/** @param {any} c @param {boolean} [paused] */
const fetcher = (c, paused = false) =>
	/** @type {import('./report.js').FetchRates} */ (
		(assets, cutoff, manual) =>
			fetchClosingRates({ client: c, paused, assets, cutoff, manual, accounts })
	);

const manual = { '2026-12-31': { CHF: { rate: '1.05', reason: 'made-up figure for the test' } } };

describe('which accounts are bank accounts in another currency', () => {
	it('USD from a CAMT file and CHF from Enable Banking; not the euro, not a stablecoin wallet', () => {
		expect(foreignCurrency(usd)).toBe('USD');
		expect(foreignCurrency(chf)).toBe('CHF');
		expect(isForeignBankAccount(eur)).toBe(false);
		expect(isForeignBankAccount(usdc)).toBe(false);
		expect(isForeignBankAccount({ ...usd, deleted: true })).toBe(false);
		expect(isForeignBankAccount({ ...usd, kind: 'exchange' })).toBe(false);
	});

	it('the balance-sheet date a year before, also from a leap day', () => {
		expect(yearBefore('2026-12-31')).toBe('2025-12-31');
		expect(yearBefore('2028-02-29')).toBe('2027-02-28');
	});
});

describe('the foreign-currency accounts at the balance-sheet date (§ 256a HGB)', () => {
	it('balance, ECB reference rate, value, book value, difference and what to book now', async () => {
		const c = client();
		const list = await foreignList({
			books,
			settings: holdingsSettings(null),
			date: '2026-12-31',
			fetchRates: fetcher(c)
		});
		expect(list.previousDate).toBe('2025-12-31');
		expect(list.lines.map((l) => [l.position, l.accountId])).toEqual([
			[1, 'chf'],
			[2, 'usd']
		]);
		const u = /** @type {import('./foreign.js').ForeignLine} */ (
			list.lines.find((l) => l.accountId === 'usd')
		);
		expect(u.units).toBe('150000');
		expect(u.rate).toMatchObject({
			basis: 'reference',
			source: 'ecb',
			rate: '0.9',
			fxDay: '2026-12-31'
		});
		expect(u.value).toBe(135000);
		expect(u.bookCents).toBe(141600);
		expect(u.difference).toBe(-6600);
		// A year before: 1000 USD × 0.96 = 960,00 against 950,00 booked.
		expect(u.previous).toBe(1000);
		expect(u.change).toBe(-7600);
		expect(u.check).toMatchObject({
			source: 'sync',
			reported: '149000',
			booked: '149000',
			ok: true
		});
		// The reference rate is asked by day, never at a minute.
		expect(c.asked).toContainEqual(['USD', '2026-12-31', null]);
		expect(c.asked.every(([, , o]) => o === null)).toBe(true);

		const ch = /** @type {import('./foreign.js').ForeignLine} */ (
			list.lines.find((l) => l.accountId === 'chf')
		);
		// No rate on the 31st: the last one before, said so by its day.
		expect(ch.rate).toMatchObject({ basis: 'reference', fxDay: '2026-12-30' });
		expect(ch.value).toBe(212500);
		expect(ch.difference).toBe(4500);
		expect(ch.previous).toBe(0);
		expect(ch.change).toBe(4500);
		// No balance from the bank: nothing to check against.
		expect(ch.check).toBeNull();
		expect(list.total).toEqual({
			value: 347500,
			bookCents: 349600,
			difference: -2100,
			change: -3100,
			complete: true
		});
	});

	it('a rate set by hand wins, with its reason', async () => {
		const list = await foreignList({
			books,
			settings: holdingsSettings({ manualRates: manual }),
			date: '2026-12-31',
			fetchRates: fetcher(client())
		});
		const ch = list.lines.find((l) => l.accountId === 'chf');
		expect(ch?.rate).toMatchObject({
			basis: 'manual',
			rate: '1.05',
			reason: 'made-up figure for the test'
		});
		expect(ch?.value).toBe(210000);
		expect(ch?.difference).toBe(2000);
	});

	it('a balance the bank reported that the bookings do not reach is a difference', async () => {
		const off = { ...usd, balance: '1400.00' };
		const list = await foreignList({
			books: { ...books, accounts: [off, chf, eur, usdc] },
			settings: holdingsSettings(null),
			date: '2026-12-31',
			fetchRates: fetcher(client())
		});
		const u = list.lines.find((l) => l.accountId === 'usd');
		expect(u?.check).toMatchObject({
			ok: false,
			reported: '140000',
			booked: '149000',
			difference: '-9000'
		});
	});

	it('no rate, no number: paused, the line says why', async () => {
		const list = await foreignList({
			books,
			settings: holdingsSettings(null),
			date: '2026-12-31',
			fetchRates: fetcher(client(), true)
		});
		const u = list.lines.find((l) => l.accountId === 'usd');
		expect(u).toMatchObject({
			rate: null,
			value: null,
			difference: null,
			change: null,
			missing: 'paused'
		});
		expect(list.total.complete).toBe(false);
	});

	it('a booking without a rate makes the book value incomplete', async () => {
		const missing = fx({
			id: 'u9',
			accountId: 'usd',
			source: 'camt',
			bookedOn: '2026-10-01',
			asset: 'USD',
			quantity: '1000',
			amountCents: 0,
			rateMissing: { reason: 'no rate' }
		});
		const list = await foreignList({
			books: { ...books, transactions: [...transactions, missing] },
			settings: holdingsSettings(null),
			date: '2026-12-31',
			fetchRates: fetcher(client())
		});
		expect(list.lines.find((l) => l.accountId === 'usd')?.incomplete).toBe(true);
		expect(list.total.complete).toBe(false);
	});

	it('numbered after the crypto rows of the Bestandsliste', async () => {
		const list = await foreignList({
			books,
			settings: holdingsSettings(null),
			date: '2026-12-31',
			fetchRates: fetcher(client()),
			offset: 3
		});
		expect(list.lines.map((l) => l.position)).toEqual([4, 5]);
	});
});

describe('the setting and the DATEV lines of the exchange difference', () => {
	it('shown only by default; the accounts are empty until set, with SKR03/SKR04 proposals', () => {
		expect(DEFAULTS.fx).toEqual({ difference: 'show', gainAccount: '', lossAccount: '' });
		expect(
			holdingsSettings({ fx: { difference: 'datev', gainAccount: '2660', lossAccount: 'x' } }).fx
		).toEqual({
			difference: 'datev',
			gainAccount: '2660',
			lossAccount: ''
		});
		expect(YEAR_END_PROPOSALS.skr03.fx).toEqual({ gain: '2660', loss: '2150' });
		expect(YEAR_END_PROPOSALS.skr04.fx).toEqual({ gain: '4840', loss: '6880' });
	});

	it('a gain on the bank ledger account against income, a loss against expense; keyed by the list row', async () => {
		const settings = holdingsSettings({ fx: { difference: 'datev' } });
		// The accounts never saved (#1230): held back, nothing asked.
		expect(
			await fxLinesAt({
				books,
				settings,
				accounts: null,
				date: '2026-12-31',
				fetchRates: fetcher(client())
			})
		).toEqual({ lines: [], skipped: [], held: true });
		const { lines, skipped, held } = await fxLinesAt({
			books,
			settings,
			accounts: { gain: '2660', loss: '2150' },
			date: '2026-12-31',
			fetchRates: fetcher(client())
		});
		expect(held).toBe(false);
		expect(skipped).toEqual([]);
		expect(lines).toEqual([
			{
				key: 'fx:BL-2026-12-31/1',
				line: {
					amountCents: 4500,
					account: '1220',
					contra: '2660',
					taxKey: '',
					date: '2026-12-31',
					receiptNumber: 'BL-2026-12-31/1',
					text: 'Kursdifferenz CHF §256a BL-2026-12-31 Z.1'
				}
			},
			{
				key: 'fx:BL-2026-12-31/2',
				line: {
					amountCents: -7600,
					account: '1210',
					contra: '2150',
					taxKey: '',
					date: '2026-12-31',
					receiptNumber: 'BL-2026-12-31/2',
					text: 'Kursdifferenz USD §256a BL-2026-12-31 Z.2'
				}
			}
		]);
		for (const l of lines) expect(l.line.text.length).toBeLessThanOrEqual(60);
	});

	it('nothing when only shown; without an account or a ledger account the reason, no line', async () => {
		const list = await foreignList({
			books: { ...books, accounts: [usd, { ...chf, ledgerAccount: '' }, eur, usdc] },
			settings: holdingsSettings({ manualRates: manual }),
			date: '2026-12-31',
			fetchRates: fetcher(client())
		});
		expect(fxYearEndLines(list, DEFAULTS.fx)).toEqual({ lines: [], skipped: [] });
		const { lines, skipped } = fxYearEndLines(list, {
			difference: 'datev',
			gainAccount: '4840',
			lossAccount: ''
		});
		expect(lines).toEqual([]);
		expect(skipped).toEqual([
			{ position: 1, accountId: 'chf', reason: 'no-ledger' },
			{ position: 2, accountId: 'usd', reason: 'no-account' }
		]);
		// A rate by hand says so in the posting text.
		const byHand = fxYearEndLines(
			{ ...list, lines: list.lines.map((l) => ({ ...l, ledger: '1220' })) },
			{ difference: 'datev', gainAccount: '4840', lossAccount: '6880' }
		);
		expect(byHand.lines[0].line.text).toBe(
			'Kursdifferenz CHF §256a BL-2026-12-31 Z.1 Kurs v. Hand'
		);
	});
});

describe('the Bestandsliste and the yearly statement name the same figures', () => {
	it('the list PDF and CSV carry the section; the statement its row and the difference', async () => {
		const settings = holdingsSettings(null);
		const report = await holdingsReport({
			books,
			settings,
			date: '2026-12-31',
			fetchRates: fetcher(client())
		});
		const crypto = holdingsList(report);
		const foreign = await foreignList({
			books,
			settings,
			date: '2026-12-31',
			fetchRates: fetcher(client()),
			offset: crypto.lines.length
		});
		const list = { ...crypto, foreign };
		const csv = holdingsCsv(list);
		const usdRow = csv
			.split('\r\n')
			.find((r) => r.includes('fremdwaehrung') && r.includes(';USD;'));
		expect(usdRow).toContain(';1500;0,9;reference;ecb;2026-12-31;');
		expect(usdRow).toContain(';fremdwaehrung;1416,00;-66,00;-76,00');

		const { bytes } = await holdingsPdf(list, { created: new Date('2027-01-05T10:00:00Z') });
		const { text } = await extractText(await getDocumentProxy(bytes), { mergePages: true });
		expect(text).toContain('Bankkonten in Fremdwährung (§ 256a HGB)');
		expect(text).toContain('Devisenkassamittelkurs');
		expect(text).toContain('Referenzkurs vom 30.12.2026 (letzter vor dem Stichtag)');

		const statements = await withClosingValuations(statementsOfYear({ year: 2026, ...books }), {
			books,
			settings,
			fetchRates: fetcher(client())
		});
		const s = /** @type {any} */ (statements.find((x) => x.account.id === 'usd'));
		const line = foreign.lines.find((l) => l.accountId === 'usd');
		expect(s.closingValuation).toMatchObject({
			row: line?.position,
			list: 'BL-2026-12-31',
			units: '150000',
			cents: line?.value,
			fx: { bookCents: 141600, difference: -6600, incomplete: false }
		});
		// A euro account's statement gets none.
		expect(statements.find((x) => x.account.id === 'eur')?.closingValuation).toBeUndefined();
		const pdf = await statementPdf(s, { created: new Date('2027-01-05T10:00:00Z') });
		const st = (await extractText(await getDocumentProxy(pdf), { mergePages: true })).text;
		const flat = st.replace(/\s+/g, ' ');
		expect(flat).toContain('= Wert in Euro 1.350,00 EUR − Endbestand zum Buchwert 1.416,00 EUR');
		expect(flat).toContain('= Kursverlust, nicht realisiert -66,00 EUR');
		expect(flat).toContain('Devisenkassamittelkurs nach § 256a HGB');
		expect(st).toContain('BL-2026-12-31, Zeile 2');
	});
});
