import { describe, expect, it } from 'vitest';
import { holdingsSettings } from './settings.js';
import { YEAR_END_PROPOSALS, chartNamedAccounts } from './year-end-accounts.js';
import { holdingsReport } from './report.js';
import { holdingsList } from './list.js';
import {
	mergeYearEndLines,
	receiptField,
	valuationLines,
	valuationStapel,
	yearEndDateOf,
	yearEndLines
} from './datev-lines.js';
import { BOOKS } from './holdings.fixtures.js';
import { COLUMNS, bookingLine, buchungsstapel } from '../export/datev.js';
import { defaultDatevSettings } from '../booking/settings.js';
import { splitCsvLine } from '../booking/chart.js';

// Made-up books (holdings.fixtures.js): Wallet A and Wallet B hold FIL, Wallet B USDC.
// Made-up rates: FIL 4 € at the end of 2025; USDC 1 USD = 0.85 €.

const AFTER = new Date('2027-01-10T12:00:00Z');
const SKR03 = YEAR_END_PROPOSALS.skr03.valuation;
const SKR04 = YEAR_END_PROPOSALS.skr04.valuation;
const REALISED = YEAR_END_PROPOSALS.skr03.realised;

/**
 * The write-down and write-up lines, as before #1232; the fixture's disposal of
 * 2026 (tx-6) also releases a part of the 2025 write-down: `releases`.
 *
 * @param {Parameters<typeof valuationLines>[0]} p
 */
const vl = (p) => {
	const out = valuationLines({ realised: REALISED, ...p });
	return {
		...out,
		lines: out.lines.filter((l) => l.kind !== 'release'),
		releases: out.lines.filter((l) => l.kind === 'release')
	};
};

/**
 * @param {{ fil2026?: string, usdc?: string, manual?: boolean }} [p]
 */
const ratesWith =
	({ fil2026 = '4.5', usdc = '0.85' } = {}) =>
	async (/** @type {string[]} */ assets, /** @type {any} */ cutoff, /** @type {any} */ manual) => {
		/** @type {Record<string, any>} */
		const out = {};
		for (const a of assets) {
			const at = cutoff.instant;
			if (manual[a])
				out[a] = { asset: a, ...manual[a], basis: 'manual', source: 'manual', at, askedAt: at };
			else if (a === 'USDC')
				out[a] = { asset: a, rate: usdc, basis: 'peg', source: 'ecb', at, askedAt: at };
			else if (a === 'FIL')
				out[a] = {
					asset: a,
					rate: cutoff.date < '2026-01-01' ? '4' : fil2026,
					basis: 'market',
					source: 'kraken',
					at,
					askedAt: at
				};
		}
		return out;
	};

/** The fixture's crypto accounts on ledger accounts: by default all on 1520. */
const booksWith = (/** @type {Record<string, string>} */ ledgers = {}) => ({
	...BOOKS,
	accounts: BOOKS.accounts.map((a) =>
		a.kind === 'wallet' ? { ...a, ledgerAccount: ledgers[a.id] ?? '1520' } : a
	)
});

/**
 * @param {object} [p]
 * @param {ReturnType<typeof booksWith>} [p.books]
 * @param {Record<string, any>} [p.settings]
 * @param {ReturnType<typeof ratesWith>} [p.fetchRates]
 */
async function listOf({ books = booksWith(), settings = {}, fetchRates = ratesWith() } = {}) {
	const report = await holdingsReport({
		books,
		// the figures below were worked out with the moving average (the default before #1224)
		settings: holdingsSettings({ method: 'average', ...settings }),
		date: '2026-12-31',
		fetchRates
	});
	return holdingsList(report);
}

/** A CSV line's fields by column heading, text fields as written (quoted). @param {string} line */
const fieldsOf = (line) => {
	const raw = line.split(';');
	const values = splitCsvLine(line, ';');
	// splitCsvLine unquotes; put the quotes back where the field was quoted.
	let at = 0;
	return Object.fromEntries(
		COLUMNS.map((c, i) => {
			const quoted = raw[at]?.startsWith('"');
			at += quoted ? values[i].split(';').length : 1;
			return [c, quoted ? `"${values[i].replace(/"/g, '""')}"` : values[i]];
		})
	);
};

describe('write-down and write-up at the balance-sheet date (#1221)', () => {
	it('both in one year: one line per asset on its ledger account, the list’s figures', async () => {
		const list = await listOf();
		const out = vl({ list, accounts: SKR03, now: AFTER });
		expect(out.blocked).toEqual([]);
		expect(out.lines.map((l) => [l.key, l.kind, l.asset, l.ledger, l.cents, l.positions])).toEqual([
			['BL-2026-12-31/1+2', 'writeUp', 'FIL', '1520', 675, [1, 2]],
			['BL-2026-12-31/3', 'writeDown', 'USDC', '1520', 7000, [3]]
		]);
		// The same figures as the list: no second computation.
		const fil = list.assets.find((a) => a.asset === 'FIL');
		const usdc = list.assets.find((a) => a.asset === 'USDC');
		expect(out.lines[0].cents).toBe(fil?.writeUp);
		expect(out.lines[1].cents).toBe(usdc?.writeDownNow);
		expect(out.lines.reduce((s, l) => s + l.line.amountCents, 0)).toBe(
			list.total.writeUp - list.total.writeDownNow
		);

		const [up, down] = out.lines.map((l) => fieldsOf(bookingLine(l.line)));
		expect(up).toMatchObject({
			'Umsatz (ohne Soll/Haben-Kz)': '6,75',
			'Soll/Haben-Kennzeichen': '"S"',
			Konto: '1520',
			'Gegenkonto (ohne BU-Schlüssel)': '2715',
			'BU-Schlüssel': '',
			Belegdatum: '3112',
			'Belegfeld 1': '"BL-2026-12-31/1+2"',
			Buchungstext: '"Zuschreibung FIL 31.12.2026 BL Z. 1+2"',
			'Beleginfo – Art 1': '"Beleg"',
			'Beleginfo – Inhalt 1': '"Bestandsliste BL-2026-12-31, Zeile 1, 2"',
			'Beleginfo – Art 2': ''
		});
		expect(down).toMatchObject({
			'Umsatz (ohne Soll/Haben-Kz)': '70,00',
			'Soll/Haben-Kennzeichen': '"H"',
			Konto: '1520',
			'Gegenkonto (ohne BU-Schlüssel)': '4880',
			'Belegfeld 1': '"BL-2026-12-31/3"',
			Buchungstext: '"Abschreibung USDC 31.12.2026 BL Z. 3"'
		});
	});

	it('a write-down only', async () => {
		const list = await listOf({ fetchRates: ratesWith({ fil2026: '3', usdc: '0.92' }) });
		const out = vl({ list, accounts: SKR03, now: AFTER });
		expect(out.lines.map((l) => [l.kind, l.asset, l.cents])).toEqual([
			['writeDown', 'FIL', list.assets.find((a) => a.asset === 'FIL')?.writeDownNow]
		]);
		expect(out.lines[0].line.amountCents).toBeLessThan(0);
	});

	it('nothing to book: the value stands as it was', async () => {
		// FIL at 4 € again (the 2025 value carried), USDC at its cost.
		const list = await listOf({ fetchRates: ratesWith({ fil2026: '4', usdc: '0.92' }) });
		expect(list.total).toMatchObject({ writeDownNow: 0, writeUp: 0, complete: true });
		expect(vl({ list, accounts: SKR03, now: AFTER })).toMatchObject({
			lines: [],
			blocked: []
		});
	});

	it('a rate set by hand carries its reason into the posting text', async () => {
		const list = await listOf({
			settings: {
				manualRates: {
					'2026-12-31': { USDC: { rate: '0.8', reason: 'Made-up reason: market closed' } }
				}
			}
		});
		const usdc = vl({ list, accounts: SKR03, now: AFTER }).lines.find((l) => l.asset === 'USDC');
		expect(usdc?.manual).toEqual({ reason: 'Made-up reason: market closed' });
		// Buchungstext takes 60 characters; the whole reason is in Beleginfo 2.
		expect(usdc?.line.text).toBe('Abschreibung USDC 31.12.2026 BL Z. 3; Kurs manuell: Made-up');
		expect(usdc?.line.text.length).toBeLessThanOrEqual(60);
		const f = fieldsOf(bookingLine(/** @type {any} */ (usdc).line));
		expect(f['Beleginfo – Art 2']).toBe('"Kurs manuell"');
		expect(f['Beleginfo – Inhalt 2']).toBe('"Made-up reason: market closed"');
	});

	it('SKR 03 and SKR 04: the accounts from the settings, nothing hard-coded', async () => {
		const list = await listOf();
		const contra = (/** @type {{ writeDown: string, writeUp: string }} */ accounts) =>
			vl({ list, accounts, now: AFTER }).lines.map((l) => [l.kind, l.line.contra]);
		expect(contra(SKR03)).toEqual([
			['writeUp', '2715'],
			['writeDown', '4880']
		]);
		expect(contra(SKR04)).toEqual([
			['writeUp', '4915'],
			['writeDown', '6270']
		]);
		expect(contra({ writeDown: '4999', writeUp: '2799' })).toEqual([
			['writeUp', '2799'],
			['writeDown', '4999']
		]);
		// Never saved (#1230): nothing booked, the reason said.
		expect(vl({ list, accounts: null, now: AFTER })).toMatchObject({
			lines: [],
			blocked: ['no-accounts']
		});
		// What the holdings settings stored before #1230 is kept for the move, cleaned.
		expect(holdingsSettings({}).datevAccounts).toEqual({ writeDown: '', writeUp: '' });
		expect(
			holdingsSettings({ datevAccounts: { writeDown: ' 4880 ', writeUp: 'abc' } }).datevAccounts
		).toEqual({ writeDown: '4880', writeUp: '' });
	});

	it('a second export for the same cut-off does not double the lines', async () => {
		const list = await listOf();
		const first = vl({ list, accounts: SKR03, now: AFTER }).lines;
		const again = vl({ list: await listOf(), accounts: SKR03, now: AFTER }).lines;
		expect(again).toEqual(first);
		const merged = mergeYearEndLines(first, again);
		expect(merged).toHaveLength(2);
		const csv = buchungsstapel({
			settings: defaultDatevSettings(),
			month: '2026-12',
			created: new Date('2027-01-10T12:00:00Z'),
			lines: mergeYearEndLines(merged, first).map((l) => l.line)
		});
		expect(csv.match(/"BL-2026-12-31\/1\+2"/g)).toHaveLength(1);
		expect(csv.match(/"BL-2026-12-31\/3"/g)).toHaveLength(1);
	});

	it('spread over several ledger accounts: each gets the sum of the list’s rows on it', async () => {
		const list = await listOf({
			books: booksWith({ 'acc-wallet-a-fil': '1520', 'acc-wallet-b-fil': '1521' })
		});
		const out = vl({ list, accounts: SKR03, now: AFTER });
		const fil = out.lines.filter((l) => l.asset === 'FIL' && l.kind !== 'move');
		// The units Wallet A sent to Wallet B took their part of last year's write-down along:
		// the transfer is booked at cost, so this line moves it after them (#1234).
		expect(
			out.lines
				.filter((l) => l.kind === 'move')
				.map((l) => [l.key, l.line.account, l.line.amountCents, l.line.contra])
		).toEqual([['BL-2026-12-31/U/FIL/1520/1521', '1521', -750, '1520']]);
		expect(fil.map((l) => [l.ledger, l.positions, l.line.amountCents])).toEqual(
			list.lines
				.filter((l) => l.asset === 'FIL')
				.map((l) => [l.ledger, [l.position], /** @type {number} */ (l.change)])
		);
		expect(fil.reduce((s, l) => s + l.line.amountCents, 0)).toBe(
			list.assets.find((a) => a.asset === 'FIL')?.writeUp
		);
	});

	it('per wallet: one line per row, each its own item', async () => {
		const list = await listOf({ settings: { scope: 'wallet' } });
		expect(list.scope).toBe('wallet');
		const out = vl({ list, accounts: SKR03, now: AFTER });
		expect(out.lines.map((l) => l.positions)).toEqual(
			list.lines.filter((l) => l.change).map((l) => [l.position])
		);
		for (const l of out.lines) {
			const row = list.lines.find((r) => r.position === l.positions[0]);
			expect(l.line.amountCents).toBe(row?.change);
		}
	});

	it('nothing before the cut-off has passed, without rates, ledger accounts or the two accounts', async () => {
		const list = await listOf();
		expect(vl({ list, accounts: SKR03, now: new Date('2026-12-31T12:00:00Z') }).blocked).toEqual([
			'not-yet'
		]);
		expect(vl({ list, accounts: { writeDown: '', writeUp: '' }, now: AFTER })).toMatchObject({
			lines: [],
			blocked: ['no-accounts']
		});

		const unpriced = await listOf({
			fetchRates: async (assets) => Object.fromEntries(assets.map((a) => [a, { error: 'paused' }]))
		});
		expect(vl({ list: unpriced, accounts: SKR03, now: AFTER }).blocked).toEqual([
			'missing-rates',
			'earlier-rates'
		]);

		const noLedger = await listOf({ books: /** @type {any} */ (BOOKS) });
		expect(vl({ list: noLedger, accounts: SKR03, now: AFTER })).toMatchObject({
			lines: [],
			blocked: ['no-ledger'],
			noLedger: ['Wallet A', 'Wallet B']
		});
	});

	it('its own Buchungsstapel for the holdings page', async () => {
		const list = await listOf();
		const { lines } = vl({ list, accounts: SKR04, now: AFTER });
		const { csv, fileName } = valuationStapel({
			number: list.number,
			date: list.cutoff.date,
			lines,
			settings: defaultDatevSettings(),
			created: AFTER
		});
		expect(fileName).toBe('EXTF_Buchungsstapel_Bewertung_BL-2026-12-31.csv');
		const rowsOf = csv.trimEnd().split('\r\n');
		expect(rowsOf).toHaveLength(4);
		expect(rowsOf[0]).toContain(';20261201;20261231;"Bewertung BL-2026-12-31";');
	});

	it('in the DATEV export of the fiscal year’s last month only', async () => {
		expect(yearEndDateOf('2026-12', 1)).toBe('2026-12-31');
		expect(yearEndDateOf('2026-11', 1)).toBeNull();
		expect(yearEndDateOf('2026-12', 1, 'bank')).toBeNull();
		expect(yearEndDateOf('2027-06', 7, 'crypto')).toBe('2027-06-30');
		const p = {
			startMonth: 1,
			books: booksWith(),
			settings: holdingsSettings({ method: 'average' }),
			accounts: SKR03,
			realised: REALISED,
			fetchRates: ratesWith(),
			now: AFTER
		};
		expect(await yearEndLines({ ...p, month: '2026-11' })).toBeNull();
		const out = await yearEndLines({ ...p, month: '2026-12' });
		expect(out?.lines.map((l) => l.key)).toEqual([
			'BL-2026-12-31/1+2',
			'BL-2026-12-31/3',
			'BL-2026-12-31/A/FIL/1520'
		]);
	});

	it('the write-down of 2025 on what went out in 2026 is released (#1232)', async () => {
		const list = await listOf();
		// 20 FIL at 7.500 written down to 6.000 at the end of 2025; 1,5 of them went out in 2026.
		expect(list.releases).toEqual([
			{ asset: 'FIL', ledger: '1520', accounts: ['Wallet B'], cents: list.released, count: 1 }
		]);
		expect(list.released).toBeGreaterThan(0);
		const { releases } = vl({ list, accounts: SKR03, now: AFTER });
		expect(releases).toHaveLength(1);
		expect(fieldsOf(bookingLine(releases[0].line))).toMatchObject({
			'Soll/Haben-Kennzeichen': '"S"',
			Konto: '1520',
			'Gegenkonto (ohne BU-Schlüssel)': REALISED.gain,
			Belegdatum: '3112',
			'Belegfeld 1': '"BL-2026-12-31"',
			Buchungstext: '"Auflösung Abschr. Abgänge FIL 31.12.2026"'
		});
		expect(releases[0].line.amountCents).toBe(list.released);
		// Without the accounts of the realised result nothing is booked at all.
		expect(valuationLines({ list, accounts: SKR03, now: AFTER })).toMatchObject({
			lines: [],
			blocked: ['no-accounts']
		});
	});

	it('Belegfeld 1 stays within what DATEV takes', () => {
		expect(receiptField('BL-2026-12-31', [1, 2])).toBe('BL-2026-12-31/1+2');
		const many = Array.from({ length: 12 }, (_, i) => i + 1);
		expect(receiptField('BL-2026-12-31', many)).toBe('BL-2026-12-31');
	});

	it('the imported chart’s own accounts as proposal', () => {
		expect(
			chartNamedAccounts({
				accounts: [
					{ number: '4875', name: 'Abschreibungen auf Wertpapiere des Umlaufvermögens' },
					{
						number: '4880',
						name: 'Abschreibungen auf Umlaufvermögen außer Vorräte und Wertpapiere'
					},
					{ number: '2715', name: 'Erträge aus Zuschreibungen des Umlaufvermögens' }
				]
			}).valuation
		).toEqual({ writeDown: '4880', writeUp: '2715' });
		expect(chartNamedAccounts(null).valuation).toEqual({ writeDown: '', writeUp: '' });
	});
});
