// An own crypto transfer is exported at the acquisition cost of the units it
// moves (#1234, #1235): both sides the same amount, nothing left on
// Geldtransit, every ledger account at the cost the Bestandsliste lists.
// Made-up books: an exchange account (1340) and a wallet (1341) in FIL,
// made-up amounts and rates; no real data.

import { describe, expect, it } from 'vitest';
import { transferCosts } from './transfers.js';
import { realisedResults } from './realised.js';
import { planMonth } from '../export/plan.js';
import { buchungsstapel } from '../export/datev.js';
import { overviewCsv } from '../export/overview.js';
import { cleanDatevSettings, defaultDatevSettings } from '../booking/settings.js';
import { statementsOfYear } from '../export/year-statements.js';
import { statementPdf } from '../export/statement-pdf.js';
import { holdingsReport } from './report.js';
import { holdingsList } from './list.js';
import { holdingsSettings } from './settings.js';
import { valuationLines } from './datev-lines.js';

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
	},
	{
		id: 'acc-eur',
		kind: 'exchange',
		source: 'kraken',
		name: 'Konto C',
		asset: 'EUR',
		decimals: 2,
		ledgerAccount: '1220'
	}
];

let n = 0;
/**
 * A confirmed booking: on 4900 unless `more` says otherwise.
 *
 * @param {string} accountId
 * @param {string} amount signed FIL
 * @param {number} cents signed euro value at its day
 * @param {string} at ISO instant
 * @param {Record<string, any>} [more]
 */
const tx = (accountId, amount, cents, at, more = {}) => ({
	id: `t-${String(++n).padStart(3, '0')}`,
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

/** One side of an own transfer, confirmed on Geldtransit. */
const move = (
	/** @type {string} */ accountId,
	/** @type {string} */ amount,
	/** @type {number} */ cents,
	/** @type {string} */ at
) =>
	tx(accountId, amount, cents, at, {
		counterparty: '',
		booking: { account: '1360', taxKey: '', confirmedAt: '2026-12-01T00:00:00Z' }
	});

/** @typedef {'fifo' | 'average'} Method */
/** @typedef {'asset' | 'wallet'} Scope */

/** Books whose two sides of each pair are classified as an own transfer of each other. */
const booksOf = (/** @type {any[]} */ transactions, /** @type {any[][]} */ pairs = []) => {
	/** @type {Record<string, any>} */
	const classifications = {};
	for (const [a, b] of pairs) {
		classifications[a.id] = { kind: 'own-transfer', ...(b ? { counterBookingId: b.id } : {}) };
		if (b) classifications[b.id] = { kind: 'own-transfer', counterBookingId: a.id };
	}
	return { transactions, accounts: ACCOUNTS, classifications, receipts: [], matches: [] };
};

/** @param {ReturnType<typeof booksOf>} books @param {string} month @param {Method} [method] @param {Scope} [scope] */
const plan = (books, month, method = 'fifo', scope = 'asset') =>
	planMonth({
		month,
		...books,
		withStatements: false,
		realised: { results: realisedResults(books, { method, scope }), gain: '2660', loss: '2150' },
		transfers: transferCosts(books, { method, scope })
	});

/** Every line of the months as `[date, account, amount, contra]`. */
const linesOf = (
	/** @type {ReturnType<typeof booksOf>} */ books,
	/** @type {string[]} */ months,
	/** @type {Method} */ method = 'fifo',
	/** @type {Scope} */ scope = 'asset'
) =>
	months.flatMap((m) =>
		plan(books, m, method, scope).lines.map((l) => [
			l.line.date,
			l.line.account,
			l.line.amountCents,
			l.line.contra
		])
	);

/** The balance of every account the lines touch: S on `account`, H on `contra`. */
const balances = (/** @type {any[][]} */ lines) => {
	/** @type {Record<string, number>} */
	const out = {};
	for (const [, account, cents, contra] of lines) {
		out[account] = (out[account] ?? 0) + cents;
		out[contra] = (out[contra] ?? 0) - cents;
	}
	return out;
};

/** The Bestandsliste's cost per ledger account at the end of 2026. */
async function listCost(
	/** @type {ReturnType<typeof booksOf>} */ books,
	/** @type {Method} */ method,
	/** @type {Scope} */ scope
) {
	const report = await holdingsReport({
		books,
		settings: { ...holdingsSettings({ scope }), method },
		date: '2026-12-31',
		fetchRates: async (assets) =>
			Object.fromEntries(assets.map((a) => [a, closing(a, '100', '2026-12-31T22:59:00Z')]))
	});
	/** @type {Record<string, number>} */
	const out = {};
	for (const l of holdingsList(report).lines) out[l.ledger] = (out[l.ledger] ?? 0) + l.cost;
	return out;
}

/** A made-up closing rate. @param {string} asset @param {string} rate @param {string} at */
function closing(asset, rate, at) {
	return /** @type {import('@le-space/rates/closing-rate').ClosingRate} */ ({
		asset,
		rate,
		basis: 'market',
		source: 'kraken',
		at,
		askedAt: at
	});
}

const MONTHS = ['2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];

describe('bought at two prices, a part moved to the wallet, sold later', () => {
	const make = () => {
		const out = move('acc-ex', '-5', -9000, '2026-04-01T10:00:00Z');
		const inn = move('acc-wallet', '5', 9000, '2026-04-01T10:05:00Z');
		const sale = tx('acc-wallet', '-2', -5000, '2026-05-01T10:00:00Z');
		return {
			out,
			inn,
			sale,
			books: booksOf(
				[
					tx('acc-ex', '10', 4000, '2026-02-01T10:00:00Z'),
					tx('acc-ex', '10', 6000, '2026-03-01T10:00:00Z'),
					out,
					inn,
					sale
				],
				[[out, inn]]
			)
		};
	};

	for (const [
		method,
		scope,
		cost,
		ledgers
	] of /** @type {[Method, Scope, number, Record<string, number>][]} */ ([
		['fifo', 'wallet', 2000, { 1340: 8000, 1341: 1200 }],
		['average', 'wallet', 2500, { 1340: 7500, 1341: 1500 }],
		['fifo', 'asset', 2000, { 1340: 8000, 1341: 1200 }],
		['average', 'asset', 2500, { 1340: 7500, 1341: 1500 }]
	])) {
		it(`${method}, per ${scope}: the transfer at cost ${cost}, the ledger accounts as the Bestandsliste`, async () => {
			const { books, out } = make();
			const april = plan(books, '2026-04', method, scope);
			// one line between the two ledger accounts, at cost – not the day's 90,00
			expect(april.lines.map((l) => [l.line.account, l.line.amountCents, l.line.contra])).toEqual([
				['1340', -cost, '1341']
			]);
			expect(april.lines[0].tx.id).toBe(out.id);
			expect(april.lines[0].atCost).toMatchObject({ method, cost });
			expect(april.transferSides).toMatchObject([{ amountCents: cost }]);
			const b = balances(linesOf(books, MONTHS, method, scope));
			// nothing on Geldtransit
			expect(b['1360'] ?? 0).toBe(0);
			expect({ 1340: b['1340'], 1341: b['1341'] }).toEqual(ledgers);
			// the two together are the Bestandsliste's cost; per wallet, each one is
			const list = await listCost(books, method, scope);
			expect(b['1340'] + b['1341']).toBe(list['1340'] + list['1341']);
			if (scope === 'wallet') expect(list).toEqual(ledgers);
		});
	}

	it('the line says what its amount is, and the day’s value beside it', () => {
		const { books } = make();
		const april = plan(books, '2026-04');
		expect(april.lines[0].line.info).toEqual([
			{
				kind: 'Bewertung',
				text: 'Umbuchung zu Anschaffungskosten (FIFO); Tageswert 90,00 EUR'
			}
		]);
		const csv = overviewCsv(april, {
			accounts: ACCOUNTS,
			classifications: books.classifications
		});
		expect(csv).toMatch(/Anschaffungskosten/);
	});

	it('an export made again is byte for byte the same', () => {
		const { books } = make();
		const settings = cleanDatevSettings({
			...defaultDatevSettings(),
			consultantNumber: '1001',
			clientNumber: '1'
		});
		const csv = () =>
			buchungsstapel({
				settings,
				month: '2026-04',
				created: new Date('2026-12-02T10:00:00Z'),
				lines: plan(books, '2026-04').lines.map((l) => l.line)
			});
		expect(csv()).toBe(csv());
		expect(csv()).toContain('20,00;"H"');
	});

	it('without `transfers` the plan is as before: the day’s value', () => {
		const { books } = make();
		const april = planMonth({ month: '2026-04', ...books, withStatements: false });
		expect(april.lines.map((l) => l.line.amountCents)).toEqual([-9000]);
		expect(april.transferAmounts.size).toBe(0);
	});
});

describe('two sides valued apart (#1234)', () => {
	// The issue's example: bought 10 for 10,00; out valued 50,00, in 52,00; sold for 60,00.
	const out = move('acc-ex', '-10', -5000, '2026-03-01T10:00:00Z');
	const inn = move('acc-wallet', '10', 5200, '2026-03-02T09:00:00Z');
	const books = booksOf(
		[
			tx('acc-ex', '10', 1000, '2026-02-01T10:00:00Z'),
			out,
			inn,
			tx('acc-wallet', '-10', -6000, '2026-03-20T10:00:00Z')
		],
		[[out, inn]]
	);

	it('one line at cost, the result of the sale, every account at nothing', () => {
		const lines = linesOf(books, ['2026-02', '2026-03']);
		expect(lines).toEqual([
			['2026-02-01', '1340', 1000, '4900'],
			['2026-03-01', '1340', -1000, '1341'],
			['2026-03-20', '1341', -6000, '4900'],
			['2026-03-20', '1341', 5000, '2660']
		]);
		const b = balances(lines);
		expect([b['1340'], b['1341'], b['1360'] ?? 0]).toEqual([0, 0, 0]);
	});

	it('the day value moved no gain between the ledger accounts (#1235)', () => {
		// before the sale: 1340 empty at quantity 0, 1341 at cost
		const b = balances(linesOf(books, ['2026-02', '2026-03']).slice(0, 2));
		expect([b['1340'], b['1341']]).toEqual([0, 1000]);
	});
});

describe('the two sides in two months, and across the year’s end', () => {
	for (const [name, sent, received, months] of [
		['a month’s end', '2026-03-31T18:00:00Z', '2026-04-01T08:00:00Z', ['2026-03', '2026-04']],
		['the year’s end', '2026-12-31T18:00:00Z', '2027-01-01T08:00:00Z', ['2026-12', '2027-01']]
	]) {
		it(`${name}: each side in its month against Geldtransit at cost, even after both`, () => {
			const out = move('acc-ex', '-4', -8000, String(sent));
			const inn = move('acc-wallet', '4', 8300, String(received));
			const books = booksOf(
				[tx('acc-ex', '10', 1000, '2026-02-01T10:00:00Z'), out, inn],
				[[out, inn]]
			);
			const [first, second] = /** @type {string[]} */ (months).map((m) => plan(books, m));
			expect(first.lines.map((l) => [l.line.account, l.line.amountCents, l.line.contra])).toEqual([
				['1340', -400, '1360']
			]);
			expect(second.lines.map((l) => [l.line.account, l.line.amountCents, l.line.contra])).toEqual([
				['1341', 400, '1360']
			]);
			const b = balances(linesOf(books, ['2026-02', .../** @type {string[]} */ (months)]));
			expect([b['1340'], b['1341'], b['1360']]).toEqual([600, 400, 0]);
		});
	}
});

describe('a network fee paid in the asset on a transfer', () => {
	it('is a disposal with its own result, no part of the transfer’s amount', () => {
		const out = move('acc-ex', '-5', -9000, '2026-04-01T10:00:00Z');
		const inn = move('acc-wallet', '5', 9000, '2026-04-01T10:05:00Z');
		const fee = tx('acc-ex', '-0.1', -180, '2026-04-01T10:00:00Z', {
			movement: 'fee',
			booking: { account: '4970', taxKey: '', confirmedAt: '2026-12-01T00:00:00Z' }
		});
		const books = booksOf(
			[tx('acc-ex', '10', 1000, '2026-02-01T10:00:00Z'), out, fee, inn],
			[[out, inn]]
		);
		const april = plan(books, '2026-04');
		expect(
			april.lines.map((l) => [l.line.account, l.line.amountCents, l.line.contra]).sort()
		).toEqual(
			[
				['1340', -500, '1341'],
				['1340', -180, '4970'],
				// 0,1 FIL cost 0,10: the fee's value 1,80 less that is a gain of 1,70
				['1340', 170, '2660']
			].sort()
		);
		const b = balances(linesOf(books, ['2026-02', '2026-04']));
		// 4,9 FIL left at 1,00 each on the exchange, 5 on the wallet
		expect([b['1340'], b['1341'], b['1360'] ?? 0]).toEqual([490, 500, 0]);
	});
});

describe('cost not known', () => {
	it('no line at a guess: both sides held back and listed, nothing blocked', () => {
		const out = move('acc-ex', '-4', -8000, '2026-04-01T10:00:00Z');
		const inn = move('acc-wallet', '4', 8000, '2026-04-01T10:05:00Z');
		const books = booksOf(
			[tx('acc-ex', '10', 0, '2026-02-01T10:00:00Z', { rateMissing: true }), out, inn],
			[[out, inn]]
		);
		const april = plan(books, '2026-04');
		expect(april.lines).toEqual([]);
		expect(april.checks.transferUnknown.map((t) => t.id)).toEqual([out.id, inn.id]);
		expect(april.checks.openTransit).toEqual([]);
		expect(april.blocked).toBe(false);
		const csv = overviewCsv(april, {
			accounts: ACCOUNTS,
			classifications: books.classifications
		});
		expect(
			csv.split('\r\n').filter((r) => /nicht im Buchungsstapel|not in the booking/.test(r))
		).toHaveLength(2);
	});

	it('more sent than was held: held back too', () => {
		const out = move('acc-ex', '-4', -8000, '2026-04-01T10:00:00Z');
		const inn = move('acc-wallet', '4', 8000, '2026-04-01T10:05:00Z');
		const books = booksOf([tx('acc-ex', '1', 100, '2026-02-01T10:00:00Z'), out, inn], [[out, inn]]);
		expect(plan(books, '2026-04').checks.transferUnknown).toHaveLength(2);
	});
});

describe('what stays at its value', () => {
	it('a sale against euros on the exchange, paired by reference: the euros received, and its result (#1247)', () => {
		const sold = move('acc-ex', '-5', -9000, '2026-04-01T10:00:00Z');
		const euros = {
			id: 't-eur',
			accountId: 'acc-eur',
			bookedAt: '2026-04-01T10:00:00Z',
			bookedOn: '2026-04-01',
			amountCents: 9000,
			currency: 'EUR',
			booking: { account: '1360', taxKey: '', confirmedAt: '2026-12-01T00:00:00Z' }
		};
		const books = booksOf(
			[tx('acc-ex', '10', 1000, '2026-02-01T10:00:00Z'), sold, euros],
			[[sold, euros]]
		);
		const april = plan(books, '2026-04');
		expect(april.lines.map((l) => [l.line.account, l.line.amountCents, l.line.contra])).toEqual([
			['1220', 9000, '1340'],
			// 5 of 10 bought for 10,00 € cost 5,00 €: the gain of the sale, on the asset's account
			['1340', 8500, '2660']
		]);
		expect(april.lines[0].atCost).toBeUndefined();
	});

	it('a transfer whose other side is not in the books: out at cost, Geldtransit open by it', () => {
		const out = move('acc-ex', '-4', -8000, '2026-04-01T10:00:00Z');
		const books = booksOf([tx('acc-ex', '10', 1000, '2026-02-01T10:00:00Z'), out], [[out]]);
		const april = plan(books, '2026-04');
		expect(april.lines.map((l) => [l.line.account, l.line.amountCents, l.line.contra])).toEqual([
			['1340', -400, '1360']
		]);
		expect(april.checks.openTransit.map((t) => t.id)).toEqual([out.id]);
	});

	it('what comes in from outside the books is an acquisition at its value', () => {
		const inn = move('acc-wallet', '4', 8000, '2026-04-01T10:00:00Z');
		const books = booksOf([inn], [[inn]]);
		expect(plan(books, '2026-04').lines.map((l) => l.line.amountCents)).toEqual([8000]);
	});

	it('fewer units arrive than were sent: each side against Geldtransit, the rest stays there at cost', () => {
		const out = move('acc-ex', '-10', -9000, '2026-04-01T10:00:00Z');
		const inn = move('acc-wallet', '9', 8100, '2026-04-01T10:05:00Z');
		const books = booksOf(
			[tx('acc-ex', '10', 1000, '2026-02-01T10:00:00Z'), out, inn],
			[[out, inn]]
		);
		const b = balances(linesOf(books, ['2026-02', '2026-04']));
		expect([b['1340'], b['1341'], b['1360']]).toEqual([0, 900, 100]);
	});
});

describe('on the statements', () => {
	const out = move('acc-ex', '-5', -9000, '2026-04-01T10:00:00Z');
	const inn = move('acc-wallet', '5', 9100, '2026-04-01T10:05:00Z');
	const books = booksOf(
		[
			tx('acc-ex', '10', 4000, '2026-02-01T10:00:00Z'),
			tx('acc-ex', '10', 6000, '2026-03-01T10:00:00Z'),
			out,
			inn
		],
		[[out, inn]]
	);
	const transfers = transferCosts(books, { method: 'fifo' });

	it('the month’s statement shows the cost the export books, the day’s value beside it', () => {
		const april = planMonth({ month: '2026-04', ...books, transfers });
		const [a, b] = april.statements;
		expect(a.lines.map((l) => [l.amountCents, l.atCost])).toEqual([
			[-2000, { method: 'fifo', dayCents: -9000 }]
		]);
		expect(b.lines.map((l) => l.amountCents)).toEqual([2000]);
		expect(a.totals).toMatchObject({ inCents: 0, outCents: -2000 });
		// the export's line carries the same amount
		expect(april.lines[0].line.amountCents).toBe(-2000);
	});

	it('the year’s statement too: the euro sum is the cost left on the account', async () => {
		const [a, b] = statementsOfYear({ year: 2026, ...books, transfers });
		expect(a.totals.netCents).toBe(8000);
		expect(b.totals.netCents).toBe(2000);
		const bytes = await statementPdf(a, { created: new Date('2027-01-02T10:00:00Z') });
		expect(bytes.length).toBeGreaterThan(1000);
	});

	it('a cost not known: the day’s value, marked', () => {
		const o = move('acc-ex', '-4', -8000, '2026-04-01T10:00:00Z');
		const i = move('acc-wallet', '4', 8000, '2026-04-01T10:05:00Z');
		const unknown = booksOf(
			[tx('acc-ex', '10', 0, '2026-02-01T10:00:00Z', { rateMissing: true }), o, i],
			[[o, i]]
		);
		const april = planMonth({
			month: '2026-04',
			...unknown,
			transfers: transferCosts(unknown, { method: 'fifo' })
		});
		expect(april.statements[0].lines.map((l) => [l.amountCents, l.costUnknown])).toEqual([
			[-8000, true]
		]);
	});
});

describe('a written-down position moved on (#1232)', () => {
	it('the transfer stays at cost; the write-down follows at the balance-sheet date', async () => {
		const out = move('acc-ex', '-1', -6500, '2026-05-01T10:00:00Z');
		const inn = move('acc-wallet', '1', 6500, '2026-05-01T10:05:00Z');
		const books = booksOf(
			[tx('acc-ex', '1', 10000, '2025-03-01T10:00:00Z'), out, inn],
			[[out, inn]]
		);
		expect(plan(books, '2026-05', 'fifo', 'wallet').lines.map((l) => l.line.amountCents)).toEqual([
			-10000
		]);
		const listAt = async (/** @type {string} */ date) =>
			holdingsList(
				await holdingsReport({
					books,
					settings: { ...holdingsSettings({ scope: 'wallet' }), method: 'fifo' },
					date,
					fetchRates: async (assets) =>
						Object.fromEntries(assets.map((a) => [a, closing(a, '60', `${date}T22:59:00Z`)]))
				})
			);
		const accounts = { writeDown: '4880', writeUp: '2715' };
		const now = new Date('2027-02-01T00:00:00Z');
		const y1 = valuationLines({ list: await listAt('2025-12-31'), accounts, now });
		const list = await listAt('2026-12-31');
		const y2 = valuationLines({ list, accounts, now });
		expect(list.moves).toEqual([
			{
				asset: 'FIL',
				from: '1340',
				to: '1341',
				accounts: ['Konto A → Konto B'],
				noLedger: [],
				cents: 4000
			}
		]);
		expect(
			y2.lines.map((l) => [l.kind, l.line.account, l.line.amountCents, l.line.contra])
		).toEqual([['move', '1341', -4000, '1340']]);
		// 1340: bought 100,00, written down 40,00, sent 100,00, the write-down back 40,00 = nothing
		const b = balances([
			['', '1340', 10000, '4900'],
			...y1.lines.map((l) => ['', l.line.account, l.line.amountCents, l.line.contra]),
			...linesOf(books, ['2026-05'], 'fifo', 'wallet'),
			...y2.lines.map((l) => ['', l.line.account, l.line.amountCents, l.line.contra])
		]);
		expect([b['1340'], b['1341']]).toEqual([0, 6000]);
		expect(list.lines.map((l) => [l.ledger, l.value])).toEqual([['1341', 6000]]);
	});
});
