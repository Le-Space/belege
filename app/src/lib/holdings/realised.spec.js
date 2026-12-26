// The realised result of crypto disposals (#1224): the result per booking,
// the export's lines and the year's sums. Made-up books: one exchange account
// in FIL, one wallet in FIL, made-up amounts and rates; no real data.

import { describe, expect, it } from 'vitest';
import { realisedResults, realisedSum } from './realised.js';
import { planMonth } from '../export/plan.js';
import { buchungsstapel } from '../export/datev.js';
import { cleanDatevSettings, defaultDatevSettings } from '../booking/settings.js';
import { withRealisedResults } from '../export/year-valuation.js';
import { statementPdf } from '../export/statement-pdf.js';
import { yearStatements } from '../export/statement.js';
import { holdingsReport } from './report.js';
import { holdingsList } from './list.js';
import { holdingsSettings } from './settings.js';
import { buildMonthZip } from '../export/build.js';
import { fxLinesAt } from './foreign-datev.js';
import { yearEndLines } from './datev-lines.js';
import { yearEndAccounts } from './year-end-accounts.js';

/** `1.5` FIL → its smallest unit (18 decimals). @param {string} amount */
const fil = (amount) => {
	const neg = amount.startsWith('-');
	const [i, f = ''] = amount.replace(/^-/, '').split('.');
	const v = BigInt(i + f.padEnd(18, '0'));
	return (neg ? -v : v).toString();
};

const ACCOUNTS = [
	{
		id: 'acc-ex',
		kind: 'exchange',
		source: 'kraken',
		name: 'Konto A',
		asset: 'FIL',
		decimals: 18,
		ledgerAccount: '1340'
	},
	{
		id: 'acc-wallet',
		kind: 'wallet',
		source: 'filecoin',
		name: 'Konto B',
		asset: 'FIL',
		decimals: 18,
		ledgerAccount: '1341'
	}
];

let n = 0;
/**
 * A confirmed crypto booking.
 *
 * @param {string} accountId
 * @param {string} amount signed FIL
 * @param {number} cents signed euro value at its day
 * @param {string} at ISO instant
 * @param {Record<string, any>} [more]
 */
const tx = (accountId, amount, cents, at, more = {}) => ({
	id: `tx-${++n}`,
	accountId,
	bookedAt: at,
	bookedOn: at.slice(0, 10),
	asset: 'FIL',
	decimals: 18,
	quantity: fil(amount),
	amountCents: cents,
	currency: 'EUR',
	counterparty: 'Wolkenfabrik Hosting GmbH',
	booking: { account: '4900', taxKey: '', confirmedAt: '2026-12-01T00:00:00Z' },
	...more
});

/** @param {any[]} transactions @param {Record<string, any>} [classifications] */
const booksOf = (transactions, classifications = {}) => ({
	transactions,
	accounts: ACCOUNTS,
	classifications,
	receipts: [],
	matches: []
});

/** @param {ReturnType<typeof booksOf>} books @param {'fifo' | 'average'} method */
const realisedFor = (books, method) => ({
	results: realisedResults(books, { method }),
	gain: '2660',
	loss: '2150'
});

/** @param {ReturnType<typeof booksOf>} books @param {string} month @param {'fifo' | 'average'} [method] */
const plan = (books, month, method = 'fifo') =>
	planMonth({
		month,
		...books,
		withStatements: false,
		realised: realisedFor(books, method)
	});

describe('the result of each disposal', () => {
	const buys = [
		tx('acc-ex', '10', 4000, '2026-02-01T10:00:00Z'),
		tx('acc-ex', '10', 6000, '2026-03-01T10:00:00Z')
	];
	const sale = tx('acc-ex', '-5', -3500, '2026-04-01T10:00:00Z');
	const books = booksOf([...buys, sale]);

	it('buy, buy, sell under FIFO and under the moving average', () => {
		const f = realisedResults(books, { method: 'fifo' }).get(sale.id);
		expect(f).toMatchObject({ method: 'fifo', proceeds: 3500, cost: 2000, result: 1500 });
		expect(f?.day).toBe('2026-04-01');
		const a = realisedResults(books, { method: 'average' }).get(sale.id);
		expect(a).toMatchObject({ method: 'average', cost: 2500, result: 1000 });
		// what came in is no disposal
		expect(realisedResults(books, { method: 'fifo' }).has(buys[0].id)).toBe(false);
	});

	it('a swap and a payment in crypto are disposals; an own transfer is none', () => {
		const buy = tx('acc-ex', '10', 1000, '2026-02-01T10:00:00Z');
		const out = tx('acc-ex', '-4', -600, '2026-03-01T10:00:00Z');
		const inn = tx('acc-wallet', '4', 600, '2026-03-01T10:05:00Z');
		const swap = tx('acc-wallet', '-2', -500, '2026-04-01T10:00:00Z');
		const pay = tx('acc-ex', '-1', -80, '2026-05-01T10:00:00Z');
		const r = realisedResults(
			booksOf([buy, out, inn, swap, pay], {
				[out.id]: { kind: 'own-transfer' },
				[inn.id]: { kind: 'own-transfer' },
				[swap.id]: { kind: 'crypto-swap' }
			}),
			{ method: 'fifo' }
		);
		expect(r.has(out.id)).toBe(false);
		expect(r.has(inn.id)).toBe(false);
		// the transfer carried the cost: 2 FIL at 100 each
		expect(r.get(swap.id)).toMatchObject({ cost: 200, result: 300 });
		expect(r.get(pay.id)).toMatchObject({ cost: 100, result: -20 });
	});

	it('a network fee booked on its own is a disposal with its own small result', () => {
		const buy = tx('acc-ex', '10', 1000, '2026-02-01T10:00:00Z');
		const fee = tx('acc-ex', '-0.5', -75, '2026-02-02T10:00:00Z', { movement: 'fee' });
		const r = realisedResults(booksOf([buy, fee]), { method: 'fifo' });
		expect(r.get(fee.id)).toMatchObject({ cost: 50, result: 25 });
	});

	it('without a known cost: not known, said so, never guessed', () => {
		const noRate = tx('acc-ex', '10', 0, '2026-02-01T10:00:00Z', {
			rateMissing: { reason: 'made up' }
		});
		const sell = tx('acc-ex', '-5', -900, '2026-03-01T10:00:00Z');
		const r = realisedResults(booksOf([noRate, sell]), { method: 'fifo' });
		expect(r.get(sell.id)).toMatchObject({ result: null, unknown: 'cost-missing' });
		const p = plan(booksOf([noRate, sell]), '2026-03');
		expect(p.lines.some((l) => l.realised)).toBe(false);
		expect(p.checks.realisedUnknown.map((t) => t.id)).toEqual([sell.id]);
	});
});

describe('in the DATEV export', () => {
	it('one line per disposal, on its day, its ledger account against the gain or loss account', () => {
		const books = booksOf([
			tx('acc-ex', '10', 4000, '2026-02-01T10:00:00Z'),
			tx('acc-ex', '10', 6000, '2026-03-01T10:00:00Z'),
			tx('acc-ex', '-5', -3500, '2026-04-01T10:00:00Z'),
			tx('acc-ex', '-10', -4000, '2026-04-20T10:00:00Z')
		]);
		const p = plan(books, '2026-04');
		const results = p.lines.filter((l) => l.realised).map((l) => l.line);
		expect(results).toEqual([
			expect.objectContaining({
				amountCents: 1500,
				account: '1340',
				contra: '2660',
				taxKey: '',
				date: '2026-04-01',
				text: expect.stringMatching(/^Kursgewinn FIFO Abgang 5 FIL$/)
			}),
			// FIFO: the other 5 of February (2.000) and 5 of March (3.000) for 4.000
			expect.objectContaining({
				amountCents: -1000,
				account: '1340',
				contra: '2150',
				date: '2026-04-20',
				text: expect.stringMatching(/^Kursverlust FIFO Abgang 10 FIL$/)
			})
		]);
		// a gain raises the asset's ledger account (S), a loss lowers it (H)
		const csv = buchungsstapel({
			settings: defaultDatevSettings(),
			month: '2026-04',
			created: new Date('2026-05-02T00:00:00Z'),
			lines: results
		});
		expect(csv).toContain('15,00;"S";;;;;1340;2660;');
		expect(csv).toContain('10,00;"H";;;;;1340;2150;');
	});

	it('the method of the books names the line', () => {
		const books = booksOf([
			tx('acc-ex', '10', 4000, '2026-02-01T10:00:00Z'),
			tx('acc-ex', '10', 6000, '2026-03-01T10:00:00Z'),
			tx('acc-ex', '-5', -3500, '2026-04-01T10:00:00Z')
		]);
		const [line] = plan(books, '2026-04', 'average')
			.lines.filter((l) => l.realised)
			.map((l) => l.line);
		expect(line).toMatchObject({
			amountCents: 1000,
			text: 'Kursgewinn gl. Durchschnitt Abgang 5 FIL'
		});
	});

	it('an export made again gives the same lines, never one more', () => {
		const books = booksOf([
			tx('acc-ex', '10', 4000, '2026-02-01T10:00:00Z'),
			tx('acc-ex', '-5', -2500, '2026-04-01T10:00:00Z')
		]);
		const first = plan(books, '2026-04').lines.map((l) => l.line);
		const again = plan(books, '2026-04').lines.map((l) => l.line);
		expect(again).toEqual(first);
		expect(first.filter((l) => l.contra === '2660')).toHaveLength(1);
		// and nothing for a month without a disposal
		expect(plan(books, '2026-02').lines.some((l) => l.realised)).toBe(false);
	});

	it('an own transfer gets no result line; a disposal at its cost none either', () => {
		const buy = tx('acc-ex', '10', 1000, '2026-02-01T10:00:00Z');
		const out = tx('acc-ex', '-10', -1000, '2026-03-01T10:00:00Z');
		const inn = tx('acc-wallet', '10', 1000, '2026-03-01T10:05:00Z');
		const at = tx('acc-wallet', '-1', -100, '2026-03-02T10:00:00Z');
		const p = plan(
			booksOf([buy, out, inn, at], {
				[out.id]: { kind: 'own-transfer' },
				[inn.id]: { kind: 'own-transfer' }
			}),
			'2026-03'
		);
		expect(p.lines.some((l) => l.realised)).toBe(false);
	});

	it('a ledger account at quantity 0 ends at 0 € with the result lines', () => {
		const books = booksOf([
			tx('acc-ex', '10', 4000, '2026-02-01T10:00:00Z'),
			tx('acc-ex', '7', 6300, '2026-02-15T10:00:00Z'),
			tx('acc-ex', '-0.001', -1, '2026-02-20T10:00:00Z', { movement: 'fee' }),
			tx('acc-ex', '-12', -9000, '2026-02-25T10:00:00Z'),
			tx('acc-ex', '-4.999', -3100, '2026-02-27T10:00:00Z')
		]);
		for (const method of /** @type {const} */ (['fifo', 'average'])) {
			const balance = plan(books, '2026-02', method)
				.lines.filter((l) => l.line.account === '1340')
				.reduce((s, l) => s + l.line.amountCents, 0);
			expect(balance, method).toBe(0);
		}
	});

	it('without `realised` the plan is as before', () => {
		const books = booksOf([
			tx('acc-ex', '10', 4000, '2026-02-01T10:00:00Z'),
			tx('acc-ex', '-5', -2500, '2026-02-02T10:00:00Z')
		]);
		const p = planMonth({ month: '2026-02', ...books, withStatements: false });
		expect(p.lines).toHaveLength(2);
		expect(p.checks.realisedUnknown).toEqual([]);
	});
});

describe('a swap whose two legs are confirmed on Geldtransit (#1233)', () => {
	const USDC = {
		id: 'acc-usdc',
		kind: 'wallet',
		source: 'base',
		name: 'Konto C',
		asset: 'USDC',
		decimals: 6,
		ledgerAccount: '1345'
	};
	const transit = { account: '1360', taxKey: '', confirmedAt: '2026-12-01T00:00:00Z' };
	/** @param {string} ledgerOfFil the FIL account's ledger account */
	const swapBooks = (ledgerOfFil) => {
		const buy = tx('acc-ex', '10', 1000, '2026-02-01T10:00:00Z');
		const out = tx('acc-ex', '-10', -3000, '2026-03-01T10:00:00Z', { booking: transit });
		const inn = tx('acc-usdc', '0', 3000, '2026-03-01T10:00:30Z', {
			asset: 'USDC',
			decimals: 6,
			quantity: '30000000',
			booking: transit
		});
		const books = booksOf([buy, out, inn], {
			[out.id]: { kind: 'crypto-swap', counterTransactionId: inn.id },
			[inn.id]: { kind: 'crypto-swap', counterTransactionId: out.id }
		});
		return {
			out,
			inn,
			books: {
				...books,
				accounts: [{ ...ACCOUNTS[0], ledgerAccount: ledgerOfFil }, ACCOUNTS[1], USDC]
			}
		};
	};

	// The line between the two ledger accounts is carried by the leg on the lower one:
	// once the disposal (1340 < 1345), once the leg that came in (1350 > 1345).
	for (const ledgerOfFil of ['1340', '1350']) {
		it(`equal value, one line between the ledger accounts: the result is booked (FIL on ${ledgerOfFil})`, () => {
			const { out, books } = swapBooks(ledgerOfFil);
			expect(realisedResults(books, { method: 'fifo' }).get(out.id)?.result).toBe(2000);
			const p = plan(/** @type {any} */ (books), '2026-03');
			expect(p.lines.filter((l) => !l.realised)).toHaveLength(1);
			const result = p.lines.filter((l) => l.realised);
			expect(
				result.map((l) => [l.tx.id, l.line.account, l.line.contra, l.line.amountCents])
			).toEqual([[out.id, ledgerOfFil, '2660', 2000]]);
			expect(result[0].line.date).toBe('2026-03-01');
			// The FIL ledger account: 1.000 in (February), 3.000 out, 2.000 gain = nothing at quantity 0.
			const onFil = p.lines.reduce(
				(s, l) =>
					s +
					(l.line.account === ledgerOfFil ? l.line.amountCents : 0) -
					(l.line.contra === ledgerOfFil ? l.line.amountCents : 0),
				1000
			);
			expect(onFil).toBe(0);
		});
	}

	it('an own transfer between two ledger accounts still gets no result line', () => {
		const buy = tx('acc-ex', '10', 1000, '2026-02-01T10:00:00Z');
		const out = tx('acc-ex', '-10', -3000, '2026-03-01T10:00:00Z', { booking: transit });
		const inn = tx('acc-wallet', '10', 3000, '2026-03-01T10:00:30Z', { booking: transit });
		const books = booksOf([buy, out, inn], {
			[out.id]: { kind: 'own-transfer', counterTransactionId: inn.id },
			[inn.id]: { kind: 'own-transfer', counterTransactionId: out.id }
		});
		const p = plan(books, '2026-03');
		expect(p.lines).toHaveLength(1);
		expect(p.lines[0].transferWith).toBeTruthy();
	});
});

describe('held back until the accounts are saved (#1230)', () => {
	it('no result line, the disposal listed; saved, the line is in', () => {
		const books = booksOf([
			tx('acc-ex', '10', 4000, '2026-02-01T10:00:00Z'),
			tx('acc-ex', '-5', -2500, '2026-02-02T10:00:00Z')
		]);
		const held = planMonth({
			month: '2026-02',
			...books,
			withStatements: false,
			realised: { ...realisedFor(books, 'fifo'), gain: '', loss: '', held: true }
		});
		expect(held.lines).toHaveLength(2);
		expect(held.checks.realisedHeld.map((t) => t.id)).toEqual([books.transactions[1].id]);
		const saved = plan(books, '2026-02');
		expect(saved.lines).toHaveLength(3);
		expect(saved.checks.realisedHeld).toEqual([]);
		expect(cleanDatevSettings({ cryptoGainAccount: 'x' }).cryptoGainAccount).toBe('');
	});
});

describe('on the yearly statement', () => {
	const transactions = [
		tx('acc-ex', '10', 4000, '2026-02-01T10:00:00Z'),
		tx('acc-ex', '-4', -2000, '2026-03-01T10:00:00Z'),
		tx('acc-ex', '-6', -2000, '2026-04-01T10:00:00Z')
	];
	const books = booksOf(transactions);
	const statements = () =>
		yearStatements({
			year: 2026,
			accounts: ACCOUNTS,
			transactions,
			classifications: {},
			receiptNumbers: new Map()
		});

	it('the sum of the year’s results on the account, the method named', () => {
		const [ex] = withRealisedResults(statements(), {
			books,
			settings: { method: 'fifo', scope: 'asset' }
		}).filter((s) => s.account.id === 'acc-ex');
		// 4 FIL cost 1.600 → +400; 6 FIL cost 2.400 → −400
		expect(ex.realised).toEqual({
			method: 'fifo',
			gains: 400,
			losses: -400,
			sum: 0,
			count: 2,
			unknown: 0
		});
		expect(
			realisedSum(realisedResults(books, { method: 'fifo' }), {
				from: '2026-03-01',
				to: '2026-03-31'
			})
		).toMatchObject({ sum: 400, count: 1 });
	});

	it('the PDF shows the result row and says the method is for the tax adviser', async () => {
		const [ex] = withRealisedResults(statements(), {
			books,
			settings: { method: 'fifo', scope: 'asset' }
		}).filter((s) => s.account.id === 'acc-ex');
		const { getDocumentProxy, extractText } = await import('unpdf');
		const bytes = await statementPdf(ex, { created: new Date('2027-01-20T10:00:00Z') });
		const pdf = await getDocumentProxy(bytes);
		const { text } = await extractText(pdf, { mergePages: true });
		const flat = String(text).replace(/\s+/g, ' ');
		expect(flat).toContain('Realisiertes Ergebnis aus Abgängen (FIFO) 0,00');
		expect(flat).toContain('Kursgewinne 4,00 EUR, Kursverluste -4,00 EUR');
		expect(flat).toContain('Methode und Konten mit der Steuerberatung abzustimmen');
	});
});

describe('in the Bestandsliste', () => {
	it('the realised results since the year before, by the method, the other beside', async () => {
		const books = booksOf([
			tx('acc-ex', '10', 4000, '2025-06-01T10:00:00Z'),
			// last year's disposal does not count for 2026
			tx('acc-ex', '-1', -500, '2025-07-01T10:00:00Z'),
			tx('acc-ex', '10', 6000, '2026-03-01T10:00:00Z'),
			tx('acc-ex', '-12', -9000, '2026-04-01T10:00:00Z')
		]);
		const report = await holdingsReport({
			books,
			settings: holdingsSettings({}, { cryptoCostMethod: 'fifo' }),
			date: '2026-12-31',
			fetchRates: async (assets) => Object.fromEntries(assets.map((a) => [a, { error: 'paused' }]))
		});
		// FIFO: 9 × 400 + 3 × 600 = 5.400 → +3.600; average: (3.600 + 6.000) / 19 × 12 = 6.063 → +2.937
		expect(report.realised).toEqual({
			sum: { fifo: 3600, average: 2937 },
			count: 1,
			unknown: { fifo: 0, average: 0 }
		});
		expect(holdingsList(report).realised).toEqual({
			sum: 3600,
			count: 1,
			unknown: 0,
			other: 2937
		});
	});
});

describe('with the write-down lines of the balance-sheet date (#1221)', () => {
	it('both kinds in one stack, each once, and an export made again is the same', async () => {
		const books = booksOf([
			tx('acc-ex', '10', 4000, '2026-02-01T10:00:00Z'),
			tx('acc-ex', '-5', -2500, '2026-12-10T10:00:00Z')
		]);
		const writeDown = {
			key: 'BL-2026-12-31/1',
			line: {
				amountCents: -300,
				currency: 'EUR',
				account: '1340',
				contra: '4880',
				taxKey: '',
				date: '2026-12-31',
				receiptNumber: 'BL-2026-12-31/1',
				text: 'Abschreibung FIL 31.12.2026 BL Z. 1'
			}
		};
		const build = () =>
			buildMonthZip({
				plan: plan(books, '2026-12'),
				settings: defaultDatevSettings(),
				accounts: ACCOUNTS,
				classifications: {},
				blobs: { get: async () => new Uint8Array() },
				created: new Date('2027-01-05T00:00:00Z'),
				// the same year-end line handed in twice is still one line
				yearEndLines: [writeDown, writeDown]
			});
		const first = await build();
		const again = await build();
		expect(again.csv).toBe(first.csv);
		const rows = first.csv.trimEnd().split('\r\n').slice(2);
		// the disposal, its result (5 FIL of 4.000 for 10 → cost 2.000, +500), the write-down
		expect(rows).toHaveLength(3);
		expect(rows.filter((r) => r.includes(';1340;2660;'))).toHaveLength(1);
		expect(rows.filter((r) => r.includes(';1340;4880;'))).toHaveLength(1);
	});
});

describe('with the exchange difference of a foreign-currency bank account too (#1222)', () => {
	it('three kinds in one stack – result, write-down, exchange difference – each once, again the same', async () => {
		const usd = {
			id: 'acc-usd',
			source: 'camt',
			name: 'Konto C USD',
			currency: 'USD',
			asset: 'USD',
			decimals: 2,
			ledgerAccount: '1210'
		};
		const usdTx = {
			id: 'tx-usd-1',
			accountId: 'acc-usd',
			source: 'camt',
			bookedOn: '2026-03-01',
			asset: 'USD',
			decimals: 2,
			quantity: '100000',
			amountCents: 92000,
			currency: 'EUR',
			counterparty: 'Stromwerk Test AG',
			booking: { account: '8400', taxKey: '', confirmedAt: '2026-12-01T00:00:00Z' }
		};
		const crypto = booksOf([
			tx('acc-ex', '10', 4000, '2026-02-01T10:00:00Z'),
			tx('acc-ex', '-5', -2500, '2026-12-10T10:00:00Z')
		]);
		const books = {
			...crypto,
			accounts: [...ACCOUNTS, usd],
			transactions: [...crypto.transactions, usdTx]
		};
		const settings = holdingsSettings(
			{ fx: { difference: 'datev' } },
			{ cryptoCostMethod: 'fifo' }
		);
		/** @type {import('./report.js').FetchRates} */
		const fetchRates = async (assets, cutoff) =>
			Object.fromEntries(
				assets.map((a) => [
					a,
					a === 'USD'
						? {
								asset: 'USD',
								rate: '0.95',
								basis: 'reference',
								source: 'ecb',
								at: '2026-12-31',
								askedAt: cutoff.instant,
								fxDay: '2026-12-31'
							}
						: { error: 'not-asked' }
				])
			);
		const fx = await fxLinesAt({
			books,
			settings,
			accounts: { gain: '2660', loss: '2150' },
			date: '2026-12-31',
			fetchRates
		});
		// 1000 USD × 0,95 = 950,00 € against 920,00 € booked; the row after the crypto row.
		expect(fx.lines.map((l) => [l.key, l.line.amountCents])).toEqual([
			['fx:BL-2026-12-31/2', 3000]
		]);
		const writeDown = {
			key: 'BL-2026-12-31/1',
			line: {
				amountCents: -300,
				currency: 'EUR',
				account: '1340',
				contra: '4880',
				taxKey: '',
				date: '2026-12-31',
				receiptNumber: 'BL-2026-12-31/1',
				text: 'Abschreibung FIL 31.12.2026 BL Z. 1'
			}
		};
		const build = () =>
			buildMonthZip({
				plan: plan(crypto, '2026-12'),
				settings: defaultDatevSettings(),
				accounts: books.accounts,
				classifications: {},
				blobs: { get: async () => new Uint8Array() },
				created: new Date('2027-01-05T00:00:00Z'),
				// handed in twice, as two downloads of the page would
				yearEndLines: [writeDown, ...fx.lines, writeDown, ...fx.lines]
			});
		const first = await build();
		const again = await build();
		expect(again.csv).toBe(first.csv);
		const rows = first.csv.trimEnd().split('\r\n').slice(2);
		// the disposal, its result, the write-down, the exchange difference
		expect(rows).toHaveLength(4);
		expect(rows.filter((r) => r.includes(';1340;2660;'))).toHaveLength(1);
		expect(rows.filter((r) => r.includes(';1340;4880;'))).toHaveLength(1);
		expect(rows.filter((r) => r.includes(';1210;2660;'))).toHaveLength(1);
		expect(rows.filter((r) => r.includes('"BL-2026-12-31/2"'))).toHaveLength(1);
	});
});

describe('one place, one rule for the accounts (#1230)', () => {
	const usd = {
		id: 'acc-usd',
		source: 'camt',
		name: 'Konto C USD',
		currency: 'USD',
		asset: 'USD',
		decimals: 2,
		ledgerAccount: '1210'
	};
	const usdTx = {
		id: 'tx-usd-1',
		accountId: 'acc-usd',
		source: 'camt',
		bookedOn: '2026-03-01',
		asset: 'USD',
		decimals: 2,
		quantity: '100000',
		amountCents: 92000,
		currency: 'EUR',
		counterparty: 'Stromwerk Test AG',
		booking: { account: '8400', taxKey: '', confirmedAt: '2026-12-01T00:00:00Z' }
	};
	const crypto = booksOf([
		tx('acc-ex', '10', 4000, '2026-02-01T10:00:00Z'),
		tx('acc-ex', '-5', -2500, '2026-12-10T10:00:00Z')
	]);
	const books = {
		...crypto,
		accounts: [...ACCOUNTS, usd],
		transactions: [...crypto.transactions, usdTx]
	};
	/** @type {import('./report.js').FetchRates} */
	const fetchRates = async (assets, cutoff) =>
		Object.fromEntries(
			assets.map((a) => {
				const at = cutoff.instant;
				if (a === 'USD')
					return [
						a,
						{
							asset: 'USD',
							rate: '0.95',
							basis: 'reference',
							source: 'ecb',
							at: '2026-12-31',
							askedAt: at,
							fxDay: '2026-12-31'
						}
					];
				// 5 FIL left at 4 € each; 3,40 € at the date: a write-down of 3,00 €.
				return [a, { asset: a, rate: '3.4', basis: 'market', source: 'kraken', at, askedAt: at }];
			})
		);
	const holdingsRaw = { fx: { difference: 'datev' } };

	/** The December stack as the export page builds it, from the stored settings. @param {unknown} datevRaw */
	async function exportDecember(datevRaw) {
		const { saved } = yearEndAccounts(datevRaw, holdingsRaw, null);
		const settings = holdingsSettings(holdingsRaw, { cryptoCostMethod: 'fifo' });
		const p = planMonth({
			month: '2026-12',
			...crypto,
			withStatements: false,
			realised: {
				results: realisedResults(crypto, { method: 'fifo' }),
				gain: saved.realised?.gain ?? '',
				loss: saved.realised?.loss ?? '',
				held: !saved.realised
			}
		});
		const valuation = await yearEndLines({
			month: '2026-12',
			startMonth: 1,
			books,
			settings,
			accounts: saved.valuation,
			fetchRates,
			now: new Date('2027-01-05T00:00:00Z')
		});
		const fx = await fxLinesAt({
			books,
			settings,
			accounts: saved.fx,
			date: '2026-12-31',
			fetchRates
		});
		const { csv } = await buildMonthZip({
			plan: p,
			settings: defaultDatevSettings(),
			accounts: books.accounts,
			classifications: {},
			blobs: { get: async () => new Uint8Array() },
			created: new Date('2027-01-05T00:00:00Z'),
			yearEndLines: [...(valuation?.lines ?? []), ...fx.lines]
		});
		return { csv, plan: p, valuation, fx };
	}
	const rowsOf = (/** @type {string} */ csv) => csv.trimEnd().split('\r\n').slice(2);

	it('nothing saved: every kind held back and said, only the disposal itself', async () => {
		const out = await exportDecember({});
		expect(rowsOf(out.csv)).toHaveLength(1);
		expect(out.plan.checks.realisedHeld).toHaveLength(1);
		expect(out.valuation?.blocked).toEqual(['no-accounts']);
		expect(out.fx.held).toBe(true);
		// #1227's silent fallback is gone: a single account set before is no kind saved.
		const one = await exportDecember({ cryptoGainAccount: '2660' });
		expect(one.plan.checks.realisedHeld).toHaveLength(1);
	});

	it('saved: all three kinds in the stack, each once; a second export byte for byte the same', async () => {
		const datev = {
			yearEndAccounts: {
				realised: { gain: '2660', loss: '2150' },
				valuation: { writeDown: '4880', writeUp: '2715' },
				fx: { gain: '2660', loss: '2150' }
			}
		};
		const first = await exportDecember(datev);
		const again = await exportDecember(datev);
		expect(again.csv).toBe(first.csv);
		const rows = rowsOf(first.csv);
		expect(rows).toHaveLength(4);
		expect(rows.filter((r) => r.includes(';1340;2660;'))).toHaveLength(1);
		expect(rows.filter((r) => r.includes(';1340;4880;'))).toHaveLength(1);
		expect(rows.filter((r) => r.includes(';1210;2660;'))).toHaveLength(1);
	});

	it('moved from before: the stored accounts count as saved, unchanged', async () => {
		const before = await exportDecember({ cryptoGainAccount: '2700', cryptoLossAccount: '2400' });
		expect(before.plan.checks.realisedHeld).toEqual([]);
		expect(rowsOf(before.csv).filter((r) => r.includes(';1340;2700;'))).toHaveLength(1);
	});
});
