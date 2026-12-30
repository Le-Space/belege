// An exchange and a wallet that keep one asset with different numbers of
// decimals: every booking counts, in every document, whatever the order of
// the list. Earlier the side that came second in the list was left out.
//
// Made-up books: "Konto B", a wallet in FIL with 8 decimals, receives 100 at
// 2,00 and 100 at 4,00, sends 150 to "Konto A", an exchange that keeps FIL
// with 10 decimals (day's values −750,00 and +765,00), where 100 are sold for
// 500,00. No real data.

import { describe, expect, it } from 'vitest';
import { extractText, getDocumentProxy } from 'unpdf';
import { leftOutOfHoldings, movementsOf } from '../holdings/books.js';
import { accountView, dailySettings, dayView } from '../holdings/daily.js';
import { holdingsCsv } from '../holdings/list-csv.js';
import { holdingsList } from '../holdings/list.js';
import { holdingsPdf } from '../holdings/list-pdf.js';
import { realisedResults } from '../holdings/realised.js';
import { holdingsReport } from '../holdings/report.js';
import { holdingsSettings } from '../holdings/settings.js';
import { transferCosts } from '../holdings/transfers.js';
import { accountStatement } from './account-statement.js';
import { planMonth } from './plan.js';
import { compareWithRecord, recordLines } from './record.js';
import { statementPdf } from './statement-pdf.js';
import { statementsOfYear } from './year-statements.js';
import { carryingValue } from './year-carrying.js';
import { withClosingValuations, withRealisedResults } from './year-valuation.js';

/** @typedef {Record<string, any>} Rec */

/** `-1.5` at 8 decimals → `-150000000`. @param {string} amount @param {number} decimals */
const units = (amount, decimals) => {
	const neg = amount.startsWith('-');
	const [i, f = ''] = amount.replace('-', '').split('.');
	const v = BigInt(i + f.padEnd(decimals, '0'));
	return (neg ? -v : v).toString();
};

const AT = '2026-12-01T00:00:00Z';

/**
 * @param {object} [o]
 * @param {number} [o.wallet] the wallet's decimals
 * @param {number} [o.exchange] the exchange's
 * @param {boolean} [o.reversed] the same bookings, listed the other way round
 * @param {Rec[]} [o.more] further bookings
 */
function booksOf({ wallet = 8, exchange = 10, reversed = false, more = [] } = {}) {
	const decimals = /** @type {Record<string, number>} */ ({ 'acc-w': wallet, 'acc-x': exchange });
	const month = (/** @type {string} */ id, /** @type {string} */ closing) => ({
		'2025-12': { closing: '0', source: 'history' },
		'2026-12': { closing: units(closing, decimals[id]), source: 'history' }
	});
	const accounts = [
		{
			id: 'acc-x',
			kind: 'exchange',
			source: 'kraken',
			name: 'Konto A',
			asset: 'FIL',
			decimals: exchange,
			ledgerAccount: '1340',
			createdAt: '2025-01-01T00:00:00Z',
			monthBalances: month('acc-x', '50')
		},
		{
			id: 'acc-w',
			kind: 'wallet',
			source: 'filecoin',
			name: 'Konto B',
			asset: 'FIL',
			decimals: wallet,
			ledgerAccount: '1341',
			createdAt: '2025-01-01T00:00:00Z',
			monthBalances: month('acc-w', '50')
		}
	];
	const tx = (
		/** @type {string} */ id,
		/** @type {string} */ accountId,
		/** @type {string} */ amount,
		/** @type {number} */ cents,
		/** @type {string} */ at,
		/** @type {string} */ account
	) => ({
		id,
		accountId,
		bookedAt: at,
		bookedOn: at.slice(0, 10),
		createdAt: '2026-04-20T00:00:00.000Z',
		asset: 'FIL',
		decimals: decimals[accountId],
		quantity: units(amount, decimals[accountId]),
		amountCents: cents,
		currency: 'EUR',
		counterparty: 'Wolkenfabrik Hosting GmbH',
		valuation: { rate: '5', currency: 'EUR', source: 'kraken', at },
		booking: { account, taxKey: '', confirmedAt: AT }
	});
	const transactions = [
		tx('t-buy1', 'acc-w', '100', 20000, '2026-02-03T09:00:00Z', '8400'),
		tx('t-buy2', 'acc-w', '100', 40000, '2026-02-20T09:00:00Z', '8400'),
		tx('t-out', 'acc-w', '-150', -75000, '2026-03-10T10:00:00Z', '1360'),
		tx('t-in', 'acc-x', '150', 76500, '2026-03-10T10:20:00Z', '1360'),
		tx('t-sale', 'acc-x', '-100', -50000, '2026-04-02T12:00:00Z', '4900'),
		...more
	];
	const side = (/** @type {string} */ other, /** @type {string} */ account) => ({
		kind: 'own-transfer',
		account: '1360',
		counterBookingId: other,
		counterAccountId: account
	});
	return {
		transactions: reversed ? transactions.reverse() : transactions,
		accounts,
		classifications: /** @type {Record<string, any>} */ ({
			't-out': side('t-in', 'acc-x'),
			't-in': side('t-out', 'acc-w')
		}),
		receipts: [],
		matches: []
	};
}
/** @typedef {ReturnType<typeof booksOf>} Books */
/** @typedef {{ method: 'fifo' | 'average', scope: 'asset' | 'wallet' }} How */

/** @param {Books} books @param {string} month @param {How} how */
const plan = (books, month, how) =>
	planMonth({
		month,
		...books,
		transitAccounts: ['1360'],
		realised: { results: realisedResults(books, how), gain: '2725', loss: '2325' },
		transfers: transferCosts(books, how),
		leftOut: leftOutOfHoldings(books)
	});

/** The stack's lines, without what differs by nothing but the way it is listed. @param {Books} books @param {string} month @param {How} how */
const lines = (books, month, how) =>
	plan(books, month, how)
		.lines.map(({ line: l }) => `${l.date} ${l.account} ${l.contra} ${l.amountCents}`)
		.sort();

/** @type {any} */
const fetchRates = async (
	/** @type {string[]} */ assets,
	/** @type {{ instant: string }} */ cutoff
) =>
	Object.fromEntries(assets.map((a) => [a, { rate: '3', source: 'kraken', at: cutoff.instant }]));

/** @param {How} how */
const settingsOf = (how) => holdingsSettings({ ...how });

/** @param {Books} books @param {How} how */
const listOf = async (books, how) =>
	holdingsList(
		await holdingsReport({ books, settings: settingsOf(how), date: '2026-12-31', fetchRates })
	);

/** The year's statements as the export makes them. @param {Books} books @param {How} how */
const yearOf = async (books, how) =>
	/** @type {any[]} */ (
		await withClosingValuations(
			withRealisedResults(
				statementsOfYear({
					year: 2026,
					...books,
					transitAccounts: ['1360'],
					transfers: transferCosts(books, how)
				}),
				{ books, settings: how }
			),
			{ books, settings: settingsOf(how), fetchRates }
		)
	);

/** Two decimals, whatever the account keeps. @param {string} u @param {number} decimals */
const whole = (u, decimals) => Number(BigInt(u) / 10n ** BigInt(decimals - 2)) / 100;

const CASES = /** @type {const} */ ([
	// cost of the 150 sent, of the 100 sold, and the cost left on each account
	{ method: 'fifo', scope: 'asset', moved: 40000, sold: 20000, left: 20000 },
	{ method: 'fifo', scope: 'wallet', moved: 40000, sold: 20000, left: 20000 },
	{ method: 'average', scope: 'asset', moved: 45000, sold: 30000, left: 15000 },
	{ method: 'average', scope: 'wallet', moved: 45000, sold: 30000, left: 15000 }
]).flatMap((c) => [
	{ ...c, reversed: false },
	{ ...c, reversed: true }
]);

describe('an exchange with 10 decimals and a wallet with 8', () => {
	describe.each(CASES)(
		'$method, scope $scope, reversed $reversed',
		({ method, scope, moved, sold, left, reversed }) => {
			const how = { method, scope };
			const books = booksOf({ reversed });

			it('the export books the transfer at cost and the result of the sale', () => {
				const march = plan(books, '2026-03', how);
				expect(march.lines).toHaveLength(1);
				expect(Math.abs(march.lines[0].line.amountCents)).toBe(moved);
				expect(march.checks.transferUnknown).toEqual([]);
				expect(march.checks.leftOut).toEqual([]);
				const april = plan(books, '2026-04', how);
				expect(april.lines.map(({ line: l }) => Math.abs(l.amountCents)).sort()).toEqual(
					[50000, 50000 - sold].sort()
				);
				expect(april.checks.realisedUnknown).toEqual([]);
			});

			it('the month statement and the year statements carry the same cost', async () => {
				const month = accountStatement({
					...books,
					accountId: 'acc-x',
					month: '2026-03',
					transitAccounts: ['1360'],
					transfers: transferCosts(books, how)
				});
				expect(month?.lines.map((l) => l.amountCents)).toEqual([moved]);

				const year = await yearOf(books, how);
				const of = (/** @type {string} */ id) => year.find((s) => s.account.id === id);
				const amount = (/** @type {any} */ s, /** @type {string} */ id) =>
					s.lines.find((/** @type {any} */ l) => l.tx.id === id).amountCents;
				expect(amount(of('acc-w'), 't-out')).toBe(-moved);
				expect(amount(of('acc-x'), 't-in')).toBe(moved);
				expect(of('acc-x').realised).toMatchObject({ sum: 50000 - sold, unknown: 0 });

				// Opening + additions + transfers in − transfers out − disposals = closing, at cost.
				for (const id of ['acc-w', 'acc-x']) {
					const { opening, closing, parts, reason } = of(id).carrying;
					expect(closing.cost).toBe(left);
					// Market 50 × 3,00 = 150,00: written down where the cost is above it.
					expect(closing.cents).toBe(15000);
					if (scope === 'asset') continue;
					expect(reason).toBeNull();
					expect(
						opening.cost +
							parts.additions +
							parts.transfersIn -
							parts.transfersOut -
							parts.disposals
					).toBe(closing.cost);
				}
			});

			it('over all accounts of the asset the identity holds in either scope', async () => {
				const year = await yearOf(books, how);
				const all = year.map((s) => s.carrying);
				const sum = (/** @type {(c: any) => number} */ of) => all.reduce((s, c) => s + of(c), 0);
				expect(sum((c) => c.opening.cost + c.parts.additions - c.parts.disposals)).toBe(
					sum((c) => c.closing.cost)
				);
				expect(sum((c) => c.parts.transfersIn)).toBe(sum((c) => c.parts.transfersOut));
			});

			it('the Bestandsliste has every unit, each account in its own decimals', async () => {
				const list = await listOf(books, how);
				expect(
					list.lines.map((l) => [l.account, l.decimals, whole(l.units, l.decimals), l.cost]).sort()
				).toEqual([
					['Konto A', 10, 50, left],
					['Konto B', 8, 50, left]
				]);
				expect(list.warnings).toEqual([]);
				expect(list.differences).toEqual([]);
				expect(list.total).toMatchObject({ value: 30000 });
				const csv = holdingsCsv(list);
				expect(csv.match(/50,0/g)?.length).toBeGreaterThanOrEqual(2);
			});
		}
	);

	it('everything is what it would be with the same decimals on both sides', async () => {
		for (const [wallet, exchange] of [
			[8, 10],
			[18, 10],
			[6, 10],
			[24, 8]
		]) {
			for (const c of CASES) {
				const mixed = booksOf({ wallet, exchange, reversed: c.reversed });
				const even = booksOf({ wallet: 10, exchange: 10 });
				for (const month of ['2026-02', '2026-03', '2026-04'])
					expect(lines(mixed, month, c)).toEqual(lines(even, month, c));
				const cost = (/** @type {Awaited<ReturnType<typeof listOf>>} */ l) =>
					l.lines.map((x) => [x.accountId, x.costFifo, x.costAverage, x.value, x.writeDown]);
				expect(cost(await listOf(mixed, c))).toEqual(cost(await listOf(even, c)));
			}
		}
	});

	it('the daily balances: each account in its own decimals', () => {
		const books = booksOf();
		const movements = movementsOf(books);
		const settings = dailySettings({});
		const timeZone = 'UTC';
		const view = dayView({
			movements,
			...books,
			settings,
			date: '2026-12-31',
			timeZone,
			fetched: new Map()
		});
		expect(view.lines.map((l) => [l.accountId, l.decimals, l.units])).toEqual([
			['acc-x', 10, units('50', 10)],
			['acc-w', 8, units('50', 8)]
		]);
		expect(view.lines.flatMap((l) => l.checks).every((c) => c.ok)).toBe(true);
		const one = accountView({
			movements,
			...books,
			settings,
			accountId: 'acc-w',
			from: '2026-03-09',
			to: '2026-03-10',
			timeZone
		});
		expect(one).toMatchObject({ decimals: 8, accountDecimals: 8 });
		expect(one?.days.map((d) => d.units)).toEqual([units('50', 8), units('200', 8)]);
	});
});

describe('a booking the holdings cannot count is never silent', () => {
	// The arrival does not say how many decimals its units have.
	const broken = () => {
		const books = booksOf();
		return {
			...books,
			transactions: books.transactions.map((t) =>
				t.id === 't-in' ? { ...t, decimals: undefined } : t
			)
		};
	};
	const how = /** @type {const} */ ({ method: 'fifo', scope: 'asset' });

	it('the check list names it from its month on, and a bank package does not', () => {
		const books = broken();
		expect(plan(books, '2026-02', how).checks.leftOut).toEqual([]);
		for (const month of ['2026-03', '2026-04'])
			expect(plan(books, month, how).checks.leftOut.map((t) => t.id)).toEqual(['t-in']);
		expect(
			planMonth({
				month: '2026-03',
				...books,
				scope: 'bank',
				leftOut: leftOutOfHoldings(books)
			}).checks.leftOut
		).toEqual([]);
	});

	it.each([
		['no decimals', { decimals: null }],
		['no whole number of units', { quantity: '1.5' }],
		['no day', { bookedAt: null, bookedOn: null }]
	])('%s: left out and named, never read as something else', (_, how) => {
		const books = booksOf();
		const transactions = books.transactions.map((t) => (t.id === 't-buy1' ? { ...t, ...how } : t));
		expect(leftOutOfHoldings({ ...books, transactions }).map((t) => t.id)).toEqual(['t-buy1']);
	});

	it('its transfer is held back, never booked at the day’s value', () => {
		const march = plan(broken(), '2026-03', how);
		expect(march.lines).toEqual([]);
		expect(march.checks.transferUnknown.map((t) => t.id).sort()).toEqual(['t-in', 't-out']);
	});

	it('the Bestandsliste names the account, on the page and in the PDF', async () => {
		const list = await listOf(broken(), how);
		const w = list.warnings.find((x) => x.code === 'invalid');
		expect(w).toMatchObject({
			id: 't-in',
			asset: 'FIL',
			label: expect.stringContaining('Konto A')
		});
		const { bytes } = await holdingsPdf(list, { created: new Date('2027-01-05T12:00:00Z') });
		const { text } = await extractText(await getDocumentProxy(bytes), { mergePages: true });
		expect(text.replace(/\s+/g, ' ')).toMatch(/Konto A[^.]*nicht mitgezählt/);
	});

	it('the year statement says why it has no reconciliation', async () => {
		const s = (await yearOf(broken(), { method: 'fifo', scope: 'wallet' })).find(
			(x) => x.account.id === 'acc-x'
		);
		expect(s.carrying.reason).not.toBeNull();
		await expect(
			statementPdf(s, { created: new Date('2027-01-05T12:00:00Z') })
		).resolves.toBeTruthy();
	});
});

describe('a month exported before', () => {
	const how = /** @type {const} */ ({ method: 'fifo', scope: 'asset' });
	const shape = { method: 'fifo', realised: '2725/2325' };
	const compare = (/** @type {Books} */ books, /** @type {number} */ v) => {
		const now = recordLines(plan(books, '2026-04', how).lines);
		// What the version before had: the sale without its result.
		const record = /** @type {any} */ ({
			v,
			shape,
			lines: now.filter((l) => l.kind !== 'result')
		});
		const before = structuredClone(record);
		const result = compareWithRecord({
			record,
			at: '2026-05-02T08:00:00.000Z',
			lines: now,
			shape,
			transactions: books.transactions,
			accounts: books.accounts
		});
		expect(record).toEqual(before);
		return result;
	};

	it('the result that is new now gives the decimals as its reason', () => {
		const c = compare(booksOf(), 1);
		expect(c.differences).toHaveLength(1);
		expect(JSON.stringify(c.differences[0])).toContain('"decimals"');
	});

	it('not where both sides keep the same decimals, nor for a record of this version', () => {
		expect(JSON.stringify(compare(booksOf({ wallet: 10 }), 1).differences)).not.toContain(
			'"decimals"'
		);
		expect(JSON.stringify(compare(booksOf(), 2).differences)).not.toContain('"decimals"');
	});
});

describe('an exchange account emptied in the year: two deposits, two sales', () => {
	// 100 bought at 6,00 in the wallet, sent in two halves and sold for 250,00 and 200,00:
	// at cost 600,00, a loss of 150,00.
	const emptied = (/** @type {boolean} */ reversed) => {
		const base = booksOf();
		const [buy, , out, arrival, sale] = base.transactions;
		const x = (/** @type {string} */ amount) => ({ quantity: units(amount, 10) });
		const w = (/** @type {string} */ amount) => ({ quantity: units(amount, 8) });
		const day = (/** @type {string} */ d, /** @type {string} */ h) => ({
			bookedOn: d,
			bookedAt: `${d}T${h}:00:00Z`
		});
		const transactions = /** @type {any[]} */ ([
			{ ...buy, amountCents: 60000 },
			{ ...out, id: 'o1', ...w('-50'), amountCents: -26000, ...day('2026-03-10', '10') },
			{ ...arrival, id: 'i1', ...x('50'), amountCents: 26500, ...day('2026-03-10', '11') },
			{ ...out, id: 'o2', ...w('-50'), amountCents: -24000, ...day('2026-05-10', '10') },
			{ ...arrival, id: 'i2', ...x('50'), amountCents: 23500, ...day('2026-05-10', '11') },
			{ ...sale, id: 's1', ...x('-50'), amountCents: -25000, ...day('2026-04-02', '12') },
			{ ...sale, id: 's2', ...x('-50'), amountCents: -20000, ...day('2026-06-02', '12') }
		]);
		const { 't-out': o, 't-in': i } = base.classifications;
		return {
			...base,
			transactions: reversed ? transactions.reverse() : transactions,
			accounts: base.accounts.map((a) => ({
				...a,
				monthBalances: { ...a.monthBalances, '2026-12': { closing: '0', source: 'history' } }
			})),
			classifications: {
				o1: { ...o, counterBookingId: 'i1' },
				i1: { ...i, counterBookingId: 'o1' },
				o2: { ...o, counterBookingId: 'i2' },
				i2: { ...i, counterBookingId: 'o2' }
			}
		};
	};
	const pdf = async (/** @type {any} */ s) => {
		const bytes = await statementPdf(s, { created: new Date('2027-01-05T12:00:00Z') });
		const { text } = await extractText(await getDocumentProxy(bytes), { mergePages: true });
		return text.replace(/\s+/g, ' ');
	};
	const HOWS = CASES.map(({ method, scope, reversed }) => ({ method, scope, reversed }));

	it.each(HOWS)('$method, $scope, reversed $reversed: nothing left but the result', async (c) => {
		const s = (await yearOf(emptied(c.reversed), c)).find((x) => x.account.id === 'acc-x');
		expect(s.carrying.parts).toMatchObject({ transfersIn: 60000, disposals: 60000 });
		expect(s.carrying.closing.cost).toBe(0);
		expect(s.carrying.reason).toBeNull();
		expect(s.realised).toMatchObject({ count: 2, unknown: 0, sum: -15000 });
		// Transfers in at cost less the sales at their value leaves the loss, the other way round.
		expect(s.totals).toMatchObject({ quantity: '0', netCents: 15000 });
		expect(await pdf(s)).toContain('= Verlust -150,00');
	});

	it.each(HOWS)(
		'$method, $scope, reversed $reversed: movements the holdings lack are no reconciliation',
		async (c) => {
			const books = emptied(c.reversed);
			const known = {
				...books,
				transactions: books.transactions.filter((t) => t.accountId !== 'acc-x')
			};
			const report = await holdingsReport({
				books: known,
				settings: settingsOf(c),
				date: '2026-12-31',
				fetchRates
			});
			const s = (await yearOf(books, c)).find((x) => x.account.id === 'acc-x');
			const carrying = carryingValue(s, { report, movements: movementsOf(known) });
			// Opening 0, closing 0 and no part between them: that adds up, and says nothing.
			expect(carrying?.parts).toMatchObject({ additions: 0, transfersIn: 0, disposals: 0 });
			expect(carrying?.reason).toBe('left-out');
			const text = await pdf({ ...s, carrying, realised: { ...s.realised, count: 0, sum: 0 } });
			expect(text).toContain('Überleitung in Euro: nicht möglich');
			expect(text).toContain('in den Beständen nicht mitgezählt');
			expect(text).not.toContain('Endbestand zum Buchwert');
		}
	);
});
