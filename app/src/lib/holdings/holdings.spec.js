import { describe, expect, it } from 'vitest';
import { movementsOf, reportedBalances } from './books.js';
import {
	balanceSheetDate,
	costMethodOf,
	holdingsSettings,
	holdingsToStore,
	withManualRate
} from './settings.js';
import { fiscalYears, holdingsReport } from './report.js';
import { BOOKS } from './holdings.fixtures.js';

const FIL = (/** @type {string} */ a) => {
	const [i, f = ''] = a.split('.');
	return BigInt(i + f.padEnd(18, '0')).toString();
};

/** Made-up closing rates: FIL 4 € at the end of 2025, 4.50 € at the end of 2026; USDC 1 USD = 0.85 €. */
async function fetchRates(
	/** @type {string[]} */ assets,
	/** @type {any} */ cutoff,
	/** @type {any} */ manual
) {
	/** @type {Record<string, any>} */
	const out = {};
	for (const a of assets) {
		if (manual[a])
			out[a] = {
				asset: a,
				...manual[a],
				basis: 'manual',
				source: 'manual',
				at: cutoff.instant,
				askedAt: cutoff.instant
			};
		else if (a === 'USDC')
			out[a] = {
				asset: a,
				rate: '0.85',
				basis: 'peg',
				source: 'ecb',
				at: `${cutoff.date}T00:00:00Z`,
				askedAt: cutoff.instant
			};
		else if (a === 'FIL')
			out[a] = {
				asset: a,
				rate: cutoff.date < '2026-01-01' ? '4' : '4.5',
				basis: 'market',
				source: 'kraken',
				at: cutoff.instant,
				askedAt: cutoff.instant
			};
		else out[a] = { error: 'no rate found' };
	}
	return out;
}

describe('the books as movements', () => {
	it('takes every crypto booking, marks own transfers and leaves fake tokens out', () => {
		const m = movementsOf(BOOKS);
		expect(m.map((x) => x.id)).toEqual(['tx-1', 'tx-2', 'tx-3', 'tx-4', 'tx-5', 'tx-6', 'tx-7']);
		expect(m.find((x) => x.id === 'tx-4')).toMatchObject({
			transfer: true,
			units: `-${FIL('7.5')}`
		});
		expect(m.find((x) => x.id === 'tx-1')).toMatchObject({
			costCents: 4000,
			at: '2025-02-01T10:00:00Z'
		});
	});

	it('the balances the sources reported: month end and last sync', () => {
		const b = reportedBalances(BOOKS.accounts, { date: '2026-12-31' });
		expect(b).toEqual([
			{
				account: 'acc-wallet-a-fil',
				asset: 'FIL',
				decimals: 18,
				units: FIL('7.5'),
				at: '2026-12-31T23:59:59.999Z',
				source: 'history'
			},
			{
				account: 'acc-wallet-a-fil',
				asset: 'FIL',
				decimals: 18,
				units: FIL('7.5'),
				at: '2027-01-15T23:59:59.999Z',
				source: 'sync'
			},
			{
				account: 'acc-wallet-b-fil',
				asset: 'FIL',
				decimals: 18,
				units: FIL('5.5'),
				at: '2026-12-31T23:59:59.999Z',
				source: 'explorer'
			}
		]);
	});
});

describe('settings', () => {
	it('defaults, and what is wrong falls back to them', () => {
		expect(holdingsSettings(undefined)).toEqual({
			timeZone: 'Europe/Berlin',
			cutoffTime: '23:59:59',
			method: 'fifo',
			scope: 'asset',
			pegged: ['USDC', 'USDT'],
			manualRates: {},
			datevAccounts: { writeDown: '', writeUp: '' },
			fx: { difference: 'show', gainAccount: '', lossAccount: '' }
		});
		const s = holdingsSettings({
			timeZone: 'Mars/Olympus',
			cutoffTime: '18:00',
			method: 'fifo',
			manualRates: {
				'2026-12-31': { FIL: { rate: '3', reason: '' }, XYZ: { rate: '0.4', reason: 'made up' } }
			}
		});
		expect(s).toMatchObject({
			timeZone: 'Europe/Berlin',
			cutoffTime: '18:00:00',
			method: 'fifo'
		});
		expect(s.manualRates).toEqual({ '2026-12-31': { XYZ: { rate: '0.4', reason: 'made up' } } });
	});

	it('the cost method is the books’: DATEV settings, else an earlier choice here, else FIFO (#1224)', () => {
		expect(costMethodOf(null, null)).toBe('fifo');
		expect(costMethodOf({}, {})).toBe('fifo');
		// books that chose the average in the Bestandsliste before keep it
		expect(costMethodOf({ cryptoCostMethod: '' }, { method: 'average' })).toBe('average');
		// the DATEV settings decide once a method is chosen there
		expect(costMethodOf({ cryptoCostMethod: 'fifo' }, { method: 'average' })).toBe('fifo');
		expect(costMethodOf({ cryptoCostMethod: 'average' }, null)).toBe('average');
		expect(holdingsSettings({ method: 'average' }, { cryptoCostMethod: 'fifo' }).method).toBe(
			'fifo'
		);
		expect(holdingsSettings({ method: 'average' }).method).toBe('average');
	});

	it('the Bestandsliste writes back no method of its own, but keeps an earlier choice', () => {
		const s = holdingsSettings({}, { cryptoCostMethod: 'average' });
		expect(holdingsToStore(s, {})).not.toHaveProperty('method');
		expect(holdingsToStore(s, { method: 'fifo' }).method).toBe('fifo');
		expect(holdingsToStore(s, null)).toMatchObject({ timeZone: 'Europe/Berlin', scope: 'asset' });
	});

	it('a rate by hand is set and taken away again', () => {
		const s = withManualRate(holdingsSettings({}), '2026-12-31', 'FIL', {
			rate: '3.1',
			reason: ' made up '
		});
		expect(s.manualRates).toEqual({ '2026-12-31': { FIL: { rate: '3.1', reason: 'made up' } } });
		expect(withManualRate(s, '2026-12-31', 'FIL', null).manualRates).toEqual({});
	});

	it('the balance-sheet date of a fiscal year', () => {
		expect(balanceSheetDate(2026)).toBe('2026-12-31');
		// Named by the year it starts in, as the year switch names it.
		expect(balanceSheetDate(2025, 7)).toBe('2026-06-30');
		expect(balanceSheetDate(2026, 3)).toBe('2027-02-28');
	});
});

describe('the report', () => {
	it('the fiscal years from the first crypto booking', () => {
		const m = movementsOf(BOOKS);
		expect(fiscalYears(m, 1, new Date('2026-12-22T12:00:00Z'))).toEqual([2026, 2025]);
		expect(fiscalYears(m, 7, new Date('2026-12-22T12:00:00Z'))).toEqual([2026, 2025, 2024]);
	});

	it('values the holdings, carries the write-down of 2025 and checks against the chain', async () => {
		const r = await holdingsReport({
			books: BOOKS,
			settings: holdingsSettings({ method: 'average' }),
			date: '2026-12-31',
			fetchRates
		});
		expect(r.cutoff.instant).toBe('2026-12-31T22:59:59Z');
		expect(r.earlier).toEqual(['2025-12-31']);
		const v = r.valuation;
		expect(
			v.rows.map((x) => [x.account, x.asset, x.units, x.average.cost, x.average.value])
		).toEqual([
			['acc-wallet-a-fil', 'FIL', FIL('7.5'), 3750, 3375],
			['acc-wallet-b-fil', 'FIL', FIL('6'), 3000, 2700],
			['acc-wallet-b-usdc', 'USDC', '1000000000', 92000, 85000]
		]);
		// FIL: 2025 written down by 15 €, 13.5 of the 15 still held → 13.50 € carried; market 60.75 € → write-up 6.75 €
		expect(v.pools.find((p) => p.asset === 'FIL')?.average).toMatchObject({
			cost: 6750,
			market: 6075,
			value: 6075,
			carried: 1350,
			change: 675
		});
		expect(v.total).toMatchObject({
			value: 91075,
			writeDownNow: 7000,
			writeUp: 675,
			complete: true
		});
		// FIFO beside it
		expect(v.byMethod.fifo.value).toBe(91075);
		expect(r.previous?.cutoff.date).toBe('2025-12-31');
		// Wallet B's chain balance is 0.5 FIL below the bookings
		expect(r.checks.filter((c) => !c.ok).map((c) => [c.account, c.difference])).toEqual([
			['acc-wallet-b-fil', `-${FIL('0.5')}`]
		]);
	});

	it('a missing rate leaves the value open and is named', async () => {
		const r = await holdingsReport({
			books: BOOKS,
			settings: holdingsSettings({ method: 'average' }),
			date: '2026-12-31',
			fetchRates: async (assets) => Object.fromEntries(assets.map((a) => [a, { error: 'paused' }]))
		});
		expect(r.valuation.total.complete).toBe(false);
		expect(r.rates.FIL).toEqual({ error: 'paused' });
		expect(r.rateErrors).toEqual({ '2025-12-31 FIL': 'paused' });
	});
});

describe('accounts the list does not have (first-seen.js)', () => {
	const at2025 = async (/** @type {Record<string, any>[]} */ accounts, starts = {}) => {
		const { holdingsList } = await import('./list.js');
		const report = await holdingsReport({
			books: { ...BOOKS, accounts },
			settings: holdingsSettings({ method: 'average' }),
			date: '2025-12-31',
			fetchRates,
			starts
		});
		const list = holdingsList(report);
		return {
			absent: list.absent.map((a) => [a.label, a.asset, a.reason, a.start, a.startSource]),
			notYet: list.notYet,
			lines: list.lines.map((l) => l.account)
		};
	};

	it('names an account whose first booking is after the date while its start is unknown', async () => {
		// Wallet B's bookings start in 2026: at the end of 2025 nothing says it was not there.
		expect(await at2025(BOOKS.accounts)).toEqual({
			absent: [
				['Wallet B', 'FIL', 'before-first', null, null],
				['Wallet B', 'USDC', 'before-first', null, null]
			],
			notYet: 0,
			lines: ['Wallet A']
		});
	});

	it('is silent about one proven or stated to be newer, and says where history is missing', async () => {
		const accounts = [
			...BOOKS.accounts.map((a) =>
				a.id === 'acc-wallet-b-fil'
					? // the chain's first transaction is its first booking, in 2026
						{ ...a, firstSeen: { at: '2026-05-01T10:00:00Z', source: 'chain' } }
					: a.id === 'acc-wallet-b-usdc'
						? // on the chain since autumn 2025, the books start in March 2026
							{ ...a, firstSeen: { at: '2025-10-01T08:00:00Z', source: 'chain' } }
						: a
			),
			// No booking at all: named only where the source reports a balance.
			{ id: 'acc-c', kind: 'wallet', name: 'Wallet C', asset: 'FIL', decimals: 18, balance: '0' },
			{ id: 'acc-d', kind: 'wallet', name: 'Wallet D', asset: 'FIL', decimals: 18, balance: '2.5' },
			// Stated by hand to exist only since 2026.
			{ id: 'acc-e', kind: 'wallet', name: 'Wallet E', asset: 'XMR', decimals: 12, balance: '1' }
		];
		expect(
			await at2025(accounts, { 'acc-e': { on: '2026-02-01', reason: 'created then' } })
		).toEqual({
			absent: [
				['Wallet B', 'USDC', 'history-missing', '2025-10-01', 'chain'],
				['Wallet D', 'FIL', 'no-bookings', null, null]
			],
			notYet: 2,
			lines: ['Wallet A']
		});
	});
});

describe('the Bestandsliste', () => {
	it('lines, totals and the CSV agree with the valuation', async () => {
		const { holdingsList } = await import('./list.js');
		const { holdingsCsv } = await import('./list-csv.js');
		const report = await holdingsReport({
			books: BOOKS,
			settings: holdingsSettings({ method: 'average' }),
			date: '2026-12-31',
			fetchRates
		});
		const list = holdingsList(report);
		expect(list.number).toBe('BL-2026-12-31');
		expect(list.lines.map((l) => [l.position, l.account, l.asset, l.value, l.check?.ok])).toEqual([
			[1, 'Wallet A', 'FIL', 3375, true],
			[2, 'Wallet B', 'FIL', 2700, false],
			[3, 'Wallet B', 'USDC', 85000, undefined]
		]);
		expect(list.differences).toHaveLength(1);
		const csv = holdingsCsv(list);
		const lines = csv.replace('\uFEFF', '').trimEnd().split('\r\n');
		expect(lines).toHaveLength(4);
		const head = lines[0].split(';');
		const row = Object.fromEntries(lines[2].split(';').map((v, i) => [head[i], v]));
		expect(row).toMatchObject({
			nr: '2',
			stichtag: '2026-12-31 23:59:59',
			zeitzone: 'Europe/Berlin',
			stichtag_utc: '2026-12-31T22:59:59Z',
			methode: 'gleitender Durchschnitt',
			konto: 'Wallet B',
			menge: '6',
			kurs_eur: '4,5',
			kurs_quelle: 'kraken',
			ak_eur: '30,00',
			ansatz_eur: '27,00',
			abgleich_quelle: 'explorer',
			abgleich_differenz: '-0,5'
		});
	});
});

describe('a closing rate from a pool in the Bestandsliste', () => {
	const pool = {
		chain: 'ethereum',
		contract: `0x${'a1'.repeat(20)}`,
		version: 4,
		id: `0x${'c3'.repeat(32)}`,
		block: 1000,
		quote: 'USDC',
		price: '5',
		depth: '50000',
		quoteRate: { rate: '0.9', source: 'kraken', at: '2026-12-31T22:45:00Z', precision: 'time' },
		compared: [700, 850, 1150, 1300],
		deviation: '1.25'
	};
	const priced = async (/** @type {string[]} */ assets, /** @type {any} */ cutoff) =>
		Object.fromEntries(
			assets.map((asset) => [
				asset,
				/** @type {any} */ ({
					asset,
					rate: '4.5',
					basis: 'market',
					source: 'dex',
					at: cutoff.instant,
					askedAt: cutoff.instant,
					pool
				})
			])
		);

	it('the CSV says how it came about, the PDF is made with it', async () => {
		const { holdingsList } = await import('./list.js');
		const { holdingsPdf } = await import('./list-pdf.js');
		const { holdingsCsv } = await import('./list-csv.js');
		const report = await holdingsReport({
			books: BOOKS,
			settings: holdingsSettings({ method: 'average' }),
			date: '2026-12-31',
			fetchRates: priced
		});
		const list = holdingsList(report);
		const [head, first] = holdingsCsv(list).replace('\uFEFF', '').split('\r\n');
		expect(head.split(';').at(-1)).toBe('kurs_herkunft');
		const origin = first.split(';').at(-1);
		expect(origin).toContain(`Pool ${pool.id}, Block 1000`);
		expect(origin).toContain('5,00 USDC je FIL × 0,90 EUR je USDC');
		const { bytes } = await holdingsPdf(list, { created: new Date('2027-01-10T09:00:00Z') });
		expect(bytes.length).toBeGreaterThan(1000);
	});
});

describe('the Bestandsliste as PDF/A', () => {
	it('draws every page with the number and the note, as PDF/A', async () => {
		const { holdingsList } = await import('./list.js');
		const { holdingsPdf } = await import('./list-pdf.js');
		const { pdfaStructure } = await import('@le-space/pdf/testing/pdfa-structure');
		const report = await holdingsReport({
			books: BOOKS,
			settings: holdingsSettings({ method: 'average' }),
			date: '2026-12-31',
			fetchRates
		});
		const { bytes, fileName } = await holdingsPdf(holdingsList(report), {
			created: new Date('2027-01-10T09:00:00Z')
		});
		expect(fileName).toBe('Bestandsliste_2026-12-31.pdf');
		const s = pdfaStructure(bytes);
		expect(s.pdfaid).toEqual({ part: '2', conformance: 'B' });
		expect(s.xmp.title).toBe('Bestandsliste BL-2026-12-31');
		expect(s.outputIntent).toBe(true);
		expect(s.standardFonts).toEqual([]);
	});
});
