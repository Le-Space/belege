import { describe, expect, it } from 'vitest';
import { extractText, getDocumentProxy } from 'unpdf';

import { formatRateRounded } from '../assets/valuation.js';
import { fetchClosingRates } from '../holdings/closing-rates.js';
import { holdingsReport } from '../holdings/report.js';
import { holdingsList } from '../holdings/list.js';
import { holdingsSettings } from '../holdings/settings.js';
import { statementPdf } from './statement-pdf.js';
import { statementsOfYear } from './year-statements.js';
import { closingAssets, closingValuation, withClosingValuations } from './year-valuation.js';

// Made-up books: a bank account, an exchange account in FIL (market rate), a
// wallet in USDC (pegged to 1 USD) and one in ETH (a rate set by hand).
const exchange = (
	/** @type {string} */ id,
	/** @type {string} */ asset,
	/** @type {number} */ decimals,
	/** @type {string} */ closing,
	ledgerAccount = '1340'
) => ({
	id,
	name: `Konto ${asset}`,
	source: 'kraken',
	kind: 'exchange',
	asset,
	decimals,
	currency: 'EUR',
	ledgerAccount,
	createdAt: '2026-01-01T00:00:00Z',
	monthBalances: { '2026-12': { opening: closing, closing } }
});

const accounts = [
	{
		id: 'bank',
		name: 'Konto A',
		source: 'camt',
		currency: 'EUR',
		ledgerAccount: '1200',
		decimals: 2,
		balance: '100.00',
		balanceOn: '2027-01-15',
		createdAt: '2026-01-01T00:00:00Z'
	},
	exchange('fil', 'FIL', 18, '4500000000000000000', '1340'),
	exchange('usdc', 'USDC', 6, '250000000', '1341'),
	exchange('eth', 'ETH', 18, '1500000000000000000', '1342'),
	exchange('empty', 'XYZ', 8, '0', '1343')
];

/** @param {Record<string, any>} o */
const tx = (o) => ({ currency: 'EUR', deleted: false, counterparty: 'Kraken', ...o });
const books = {
	transactions: [
		tx({ id: 'b1', accountId: 'bank', source: 'camt', bookedOn: '2026-03-10', amountCents: -1234 }),
		...[
			['f1', 'fil', 'FIL', 18, '4500000000000000000', 1800],
			['u1', 'usdc', 'USDC', 6, '250000000', 23000],
			['e1', 'eth', 'ETH', 18, '1500000000000000000', 300000]
		].map(([id, accountId, asset, decimals, quantity, amountCents]) =>
			tx({
				id,
				accountId,
				source: 'kraken',
				bookedOn: '2026-06-01',
				bookedAt: '2026-06-01T10:00:00Z',
				quantity,
				decimals,
				asset,
				amountCents,
				valuation: { rate: '4.00', source: 'kraken' }
			})
		)
	],
	accounts,
	receipts: [],
	matches: [],
	classifications: {}
};

const settings = holdingsSettings({
	method: 'average',
	manualRates: { '2026-12-31': { ETH: { rate: '2000.5', reason: 'made-up figure for the test' } } }
});

/** A bridge client that answers as the rate service would; it records what it was asked. */
function client() {
	/** @type {any[]} */
	const asked = [];
	return {
		asked,
		/** @param {string} asset @param {string} date @param {any} [options] */
		async rate(asset, date, options) {
			asked.push([asset, date, options ?? null]);
			if (asset === 'USD') return { rate: '0.9', source: 'ecb', at: '2026-12-31T00:00:00Z' };
			if (asset === 'FIL')
				return {
					rate: '4.1234567891',
					source: 'kraken',
					at: '2026-12-31T22:45:00Z',
					pair: 'FILEUR',
					precision: 'time'
				};
			throw new Error('no rate found');
		}
	};
}

/** @param {{ client: any, paused?: boolean }} p */
const fetcher =
	({ client: c, paused = false }) =>
	(
		/** @type {string[]} */ assets,
		/** @type {any} */ cutoff,
		/** @type {Record<string, any>} */ manual
	) =>
		fetchClosingRates({
			client: c,
			paused,
			assets,
			cutoff,
			manual,
			pegged: settings.pegged,
			accounts
		});

const yearOf = () => statementsOfYear({ year: 2026, ...books });
const byId = (/** @type {any[]} */ all, /** @type {string} */ id) =>
	all.find((s) => s.account.id === id);

describe('a rate for the rate column (#1220)', () => {
	it('six significant digits, rounded half up, at least two decimals, never "…"', () => {
		expect(formatRateRounded('60123.4012', 'de-DE')).toBe('60.123,40');
		expect(formatRateRounded('1.1138044488773364', 'de-DE')).toBe('1,1138');
		expect(formatRateRounded('4.1234567891', 'de-DE')).toBe('4,12346');
		expect(formatRateRounded('0.0000123456789', 'de-DE')).toBe('0,0000123457');
		expect(formatRateRounded('0.99999995', 'de-DE')).toBe('1,00');
		expect(formatRateRounded('9.9999995', 'de-DE')).toBe('10,00');
		expect(formatRateRounded('2', 'de-DE')).toBe('2,00');
		expect(formatRateRounded('1234567.1', 'de-DE')).toBe('1.234.567,10');
		expect(formatRateRounded('0.85', 'en-US')).toBe('0.85');
	});
});

describe('the closing balance valued at the balance-sheet date (#1220)', () => {
	it('market, peg and by hand – the Bestandsliste’s rates and values, one ask', async () => {
		const c = client();
		const statements = yearOf();
		expect(closingAssets(statements).sort()).toEqual(['ETH', 'FIL', 'USDC']);
		const valued = await withClosingValuations(statements, {
			books,
			settings,
			fetchRates: fetcher({ client: c })
		});
		// One ask, at the cut-off of the holdings settings: 23:59:59 Europe/Berlin.
		expect(c.asked).toEqual([
			['FIL', '2026-12-31', { at: '2026-12-31T22:59:00.000Z', prefer: 'kraken' }],
			['USD', '2026-12-31', null]
		]);

		const fil = byId(valued, 'fil').closingValuation;
		expect(fil).toMatchObject({
			list: 'BL-2026-12-31',
			row: 2, // ETH, FIL, USDC
			method: 'average',
			asset: 'FIL',
			units: '4500000000000000000',
			cents: 1856, // 4,5 × 4,1234567891 = 18,5555…
			missing: null,
			rate: { basis: 'market', source: 'kraken', rate: '4.1234567891' }
		});
		expect(fil.cutoff).toMatchObject({
			date: '2026-12-31',
			time: '23:59:59',
			timeZone: 'Europe/Berlin',
			instant: '2026-12-31T22:59:59Z'
		});
		expect(byId(valued, 'usdc').closingValuation).toMatchObject({
			cents: 22500, // 250 × 0,90
			rate: { basis: 'peg', source: 'ecb' }
		});
		expect(byId(valued, 'eth').closingValuation).toMatchObject({
			cents: 300075, // 1,5 × 2000,50
			rate: { basis: 'manual', reason: 'made-up figure for the test' }
		});
		// Nothing held: worth nothing, and no row in the list. A bank account gets no line.
		expect(byId(valued, 'empty').closingValuation).toMatchObject({
			cents: 0,
			missing: null,
			row: null
		});
		expect(byId(valued, 'bank').closingValuation).toBeUndefined();

		// The Bestandsliste of the same date: the same rates and the same market values.
		const list = holdingsList(
			await holdingsReport({
				books,
				settings,
				date: '2026-12-31',
				fetchRates: fetcher({ client: client() })
			})
		);
		for (const line of list.lines) {
			const v = byId(valued, line.accountId).closingValuation;
			expect(v.rate).toEqual(line.rate);
			expect(v.cents).toBe(line.market);
			expect(v.row).toBe(line.position);
		}
	});

	it('per wallet and by FIFO: the row is still the list’s, the method the setting’s', async () => {
		const perWallet = holdingsSettings({ ...settings, scope: 'wallet', method: 'fifo' });
		const valued = await withClosingValuations(yearOf(), {
			books,
			settings: perWallet,
			fetchRates: fetcher({ client: client() })
		});
		const list = holdingsList(
			await holdingsReport({
				books,
				settings: perWallet,
				date: '2026-12-31',
				fetchRates: fetcher({ client: client() })
			})
		);
		expect(list.lines.length).toBe(3);
		for (const line of list.lines) {
			const v = byId(valued, line.accountId).closingValuation;
			expect(v).toMatchObject({ row: line.position, method: 'fifo', cents: line.market });
		}
	});

	it('the statement’s totals stay as they were', async () => {
		const before = yearOf();
		const after = await withClosingValuations(before, {
			books,
			settings,
			fetchRates: fetcher({ client: client() })
		});
		expect(after.map((s) => [s.number, s.totals, s.balances])).toEqual(
			before.map((s) => [s.number, s.totals, s.balances])
		);
	});

	it('no closing rate: not valued, with the reason – never a guess', async () => {
		const paused = await withClosingValuations(yearOf(), {
			books,
			settings,
			fetchRates: fetcher({ client: client(), paused: true })
		});
		expect(byId(paused, 'fil').closingValuation).toMatchObject({
			rate: null,
			cents: null,
			missing: 'paused'
		});
		// A rate set by hand asks nobody, so it still stands.
		expect(byId(paused, 'eth').closingValuation).toMatchObject({ cents: 300075 });

		const failing = await withClosingValuations(yearOf(), {
			books,
			settings,
			fetchRates: async () => {
				throw new Error('bridge gone');
			}
		});
		expect(byId(failing, 'fil').closingValuation).toMatchObject({
			cents: null,
			missing: 'bridge gone'
		});
		// An asset not asked for at all.
		const s = byId(yearOf(), 'fil');
		expect(
			closingValuation(s, {
				cutoff: /** @type {any} */ ({ date: '2026-12-31', instant: '2026-12-31T22:59:59Z' }),
				rates: {}
			})
		).toMatchObject({ cents: null, missing: 'not-asked' });
	});

	it('a month’s statement and a statement without crypto get none, and nothing is asked', async () => {
		const c = client();
		const bankOnly = yearOf().filter((s) => s.account.id === 'bank');
		const out = await withClosingValuations(bankOnly, {
			books,
			settings,
			fetchRates: fetcher({ client: c })
		});
		expect(out).toBe(bankOnly);
		expect(c.asked).toEqual([]);
		const month = { ...byId(yearOf(), 'fil'), period: { kind: 'month' } };
		expect(closingValuation(month, { cutoff: /** @type {any} */ ({}), rates: {} })).toBeNull();
	});
});

describe('on the PDF (#1220)', () => {
	const text = async (/** @type {any} */ statement) => {
		const bytes = await statementPdf(statement, { created: new Date('2027-01-20T08:00:00Z') });
		const { text } = await extractText(await getDocumentProxy(bytes), { mergePages: true });
		return text.replace(/\s+/g, ' ');
	};

	it('the value under the closing balance, with the rate, its source and the moment', async () => {
		const valued = await withClosingValuations(yearOf(), {
			books,
			settings,
			fetchRates: fetcher({ client: client() })
		});
		const fil = await text(byId(valued, 'fil'));
		for (const part of [
			'Wert zum Stichtag 31.12.2026 4,5 4,12346 18,56',
			'Bewertung zum Stichtag 31.12.2026, 23:59:59 (Europe/Berlin) = 2026-12-31 22:59:59 UTC',
			'4,5 FIL × 4,1234567891 EUR = 18,56 EUR (Marktwert)',
			'Marktkurs · Quelle Kraken',
			'Paar FILEUR',
			'Anzusetzender Wert und Abschreibung: Bestandsliste BL-2026-12-31, Zeile 2.',
			'Anschaffungskosten der Bestandsliste: gleitender Durchschnitt.',
			// The euro sum is no value at the date, and says so.
			// The totals line is the year's change, no balance (#1255) …
			'Veränderung im Jahr 4,5 18,00',
			// … and its euro sum is no value at the date, and says so.
			'Betrag EUR der Veränderung: Summe der Euro-Beträge der Buchungen zu ihren Tageskursen (kein Stichtagswert).',
			'Keine Bewertung des Bestands: den Wert zum Stichtag nennt die Zeile „Wert zum Stichtag“ oben'
		])
			expect(fil).toContain(part);
		// No write-down or value to recognise on the statement: those are the list's.
		expect(fil).not.toContain('Niederstwert');
		expect(fil).not.toContain('Summe des Jahres');
		// The totals are below it, unchanged; the value is no part of them.
		expect(fil).not.toContain('Saldo');
		expect(fil.indexOf('Wert zum Stichtag')).toBeLessThan(fil.indexOf('Veränderung im Jahr'));

		const eth = await text(byId(valued, 'eth'));
		expect(eth).toContain('von Hand');
		expect(eth).toContain('Begründung: made-up figure for the test');
		const usdc = await text(byId(valued, 'usdc'));
		expect(usdc).toContain('1 USD (EZB) · Quelle EZB');

		expect(await text(byId(valued, 'bank'))).not.toContain('Wert zum Stichtag');
	});

	it('without a closing rate: "nicht bewertet – siehe Bestandsliste" and why', async () => {
		const paused = await withClosingValuations(yearOf(), {
			books,
			settings,
			fetchRates: fetcher({ client: client(), paused: true })
		});
		const fil = await text(byId(paused, 'fil'));
		expect(fil).toContain('Wert zum Stichtag 31.12.2026 4,5 nicht bewertet');
		expect(fil).toContain(
			'nicht bewertet – siehe Bestandsliste BL-2026-12-31, Zeile 2. Kein Schlusskurs: Netzwerk pausiert.'
		);
	});

	it('quantity 0 with a euro remainder: the realised result, see the Bestandsliste', async () => {
		const s = byId(yearOf(), 'fil');
		const sold = {
			...s,
			// From nothing to nothing: only then is the rest of the euro amounts the realised result (#1255).
			balances: {
				...s.balances,
				opening: { ...s.balances.opening, units: '0' },
				closing: { ...s.balances.closing, units: '0' }
			},
			totals: { ...s.totals, netCents: -150 }
		};
		expect(await text(sold)).toContain(
			'Rest der Euro-Beträge bei Menge 0 = realisiertes Ergebnis aus Abgängen (Kursgewinn/-verlust), siehe Bestandsliste.'
		);
		const even = { ...sold, totals: { ...sold.totals, netCents: 0 } };
		expect(await text(even)).not.toContain('Rest der Euro-Beträge');
		// With a holding at the start the euro amounts also hold what it cost: no such claim.
		const held = { ...sold, balances: { ...sold.balances, opening: s.balances.opening } };
		expect(await text(held)).not.toContain('Rest der Euro-Beträge');
	});
});
