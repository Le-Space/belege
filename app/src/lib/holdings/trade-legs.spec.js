// A trade's leg is no own transfer for the holdings (#1247): the classifier
// pairs the two legs of an exchange trade by their reference and calls both an
// own transfer between the two exchange accounts – that is how the export
// books them, as one line between the two ledger accounts. For the holdings
// the crypto leg of a sale is a disposal and that of a buy an acquisition at
// its value; only what moves between two accounts of the same asset moves
// cost. Made-up books, run through the real classifier: exchange accounts in
// FIL, BTC and EUR, a wallet in FIL; made-up amounts; no real data.

import { describe, expect, it } from 'vitest';
import { cutoffAt, holdingsAt } from '@le-space/holdings';
import { buildMatchingContext } from '../matching/context.js';
import { classifyTransaction } from '../matching/classify.js';
import { movementsOf } from './books.js';
import { realisedResults } from './realised.js';
import { planMonth } from '../export/plan.js';

/** @param {string} id @param {string} asset @param {number} decimals @param {string} ledger */
const exchange = (id, asset, decimals, ledger) => ({
	id,
	kind: 'exchange',
	source: 'kraken',
	name: `Konto ${asset}`,
	asset,
	decimals,
	ledgerAccount: ledger
});

const ACCOUNTS = [
	exchange('acc-fil', 'FIL', 18, '1340'),
	exchange('acc-fil-earn', 'FIL', 18, '1340'),
	exchange('acc-btc', 'BTC', 8, '1342'),
	exchange('acc-eur', 'EUR', 2, '1350'),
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

const DECIMALS = /** @type {Record<string, number>} */ ({ FIL: 18, BTC: 8 });

/** `1.5` → the asset's smallest unit. @param {string} amount @param {number} decimals */
const units = (amount, decimals) => {
	const neg = amount.startsWith('-');
	const [i, f = ''] = amount.replace(/^-/, '').split('.');
	const v = BigInt(i + f.padEnd(decimals, '0'));
	return (neg ? -v : v).toString();
};

let n = 0;
/**
 * A booking as the exchange's sync writes it, confirmed on Geldtransit.
 *
 * @param {string} accountId
 * @param {string} asset
 * @param {string} amount signed, in the asset
 * @param {number} cents signed euro value
 * @param {string} at ISO instant
 * @param {string} ref the exchange's reference, shared by a trade's two legs
 * @param {Record<string, any>} [more]
 */
const leg = (accountId, asset, amount, cents, at, ref, more = {}) => ({
	id: `tx-${++n}`,
	accountId,
	source: accountId === 'acc-wallet' ? 'filecoin' : 'kraken',
	bookedAt: at,
	bookedOn: at.slice(0, 10),
	amountCents: cents,
	currency: 'EUR',
	counterparty: 'Kraken',
	purpose: `Handel · Ref. ${ref}`,
	txRef: ref,
	movement: 'trade',
	...(asset === 'EUR'
		? {}
		: { asset, decimals: DECIMALS[asset], quantity: units(amount, DECIMALS[asset]) }),
	booking: { account: '1360', taxKey: '', confirmedAt: '2026-12-01T00:00:00Z' },
	...more
});

/** The books with what the real classifier says about each booking. @param {any[]} transactions */
async function booksOf(transactions) {
	const ctx = await buildMatchingContext({ accounts: ACCOUNTS, transactions, settings: null });
	/** @type {Record<string, any>} */
	const classifications = {};
	for (const tx of transactions) {
		const c = classifyTransaction(tx, ctx);
		if (c) classifications[tx.id] = c;
	}
	return { transactions, accounts: ACCOUNTS, classifications, receipts: [], matches: [] };
}

const ALL = cutoffAt({ date: '2999-12-31' });

/** @param {Awaited<ReturnType<typeof booksOf>>} books */
const holdings = (books) => holdingsAt({ movements: movementsOf(books), cutoff: ALL });

/**
 * A month's stack with the realised results.
 *
 * @param {Awaited<ReturnType<typeof booksOf>>} books
 * @param {string} month
 * @param {'fifo' | 'average'} method
 */
const plan = (books, month, method) =>
	planMonth({
		month,
		...books,
		withStatements: false,
		realised: { results: realisedResults(books, { method }), gain: '2660', loss: '2150' }
	});

/**
 * What every month's stack leaves on a ledger account, in cents (S above zero).
 *
 * @param {Awaited<ReturnType<typeof booksOf>>} books
 * @param {'fifo' | 'average'} method
 */
function ledgerBalances(books, method) {
	/** @type {Map<string, number>} */
	const sums = new Map();
	const add = (/** @type {string} */ k, /** @type {number} */ c) =>
		sums.set(k, (sums.get(k) ?? 0) + c);
	const months = new Set(books.transactions.map((t) => String(t.bookedOn).slice(0, 7)));
	for (const month of months) {
		for (const { line } of plan(books, month, method).lines) {
			add(String(line.account), line.amountCents);
			add(String(line.contra), -line.amountCents);
		}
	}
	return sums;
}

// 10 FIL for 40,00 €, 10 FIL for 60,00 €, then 5 FIL sold for 35,00 €.
const buySellBooks = () => {
	const buy1 = [
		leg('acc-eur', 'EUR', '-40', -4000, '2026-02-01T10:00:00Z', 'TAAAA-BUY01'),
		leg('acc-fil', 'FIL', '10', 4000, '2026-02-01T10:00:00Z', 'TAAAA-BUY01')
	];
	const buy2 = [
		leg('acc-eur', 'EUR', '-60', -6000, '2026-03-01T10:00:00Z', 'TAAAA-BUY02'),
		leg('acc-fil', 'FIL', '10', 6000, '2026-03-01T10:00:00Z', 'TAAAA-BUY02')
	];
	const sale = [
		leg('acc-fil', 'FIL', '-5', -3500, '2026-04-01T10:00:00Z', 'TAAAA-SELL1'),
		leg('acc-eur', 'EUR', '35', 3500, '2026-04-01T10:00:00Z', 'TAAAA-SELL1')
	];
	return { buy1, buy2, sale, all: [...buy1, ...buy2, ...sale] };
};

describe('a sale against euros on an exchange, its two legs paired by reference', () => {
	it('the classifier calls both legs an own transfer by reference', async () => {
		const { sale, all } = buySellBooks();
		const books = await booksOf(all);
		for (const l of sale)
			expect(books.classifications[l.id]).toMatchObject({ kind: 'own-transfer', via: 'reference' });
		expect(books.classifications[sale[0].id].counterBookingId).toBe(sale[1].id);
	});

	it('is a disposal for the holdings: no transfer, no warning, the cost of what is left', async () => {
		const { all } = buySellBooks();
		const books = await booksOf(all);
		expect(movementsOf(books).some((m) => m.transfer)).toBe(false);
		const h = holdings(books);
		expect(h.warnings).toEqual([]);
		expect(h.rows).toHaveLength(1);
		expect(h.rows[0]).toMatchObject({ account: 'acc-fil', units: units('15', 18) });
		expect(h.rows[0].cost).toEqual({ fifo: 8000, average: 7500 });
	});

	it.each(
		/** @type {const} */ ([
			['fifo', 2000, 1500, 8000],
			['average', 2500, 1000, 7500]
		])
	)('books its result under %s', async (method, cost, result, left) => {
		const { sale, all } = buySellBooks();
		const books = await booksOf(all);
		const r = realisedResults(books, { method });
		expect([...r.keys()]).toEqual([sale[0].id]);
		expect(r.get(sale[0].id)).toMatchObject({ proceeds: 3500, cost, result });

		const april = plan(books, '2026-04', method);
		// one line between the two ledger accounts at the euro amount, and the result line
		expect(april.lines).toHaveLength(2);
		const gain = april.lines.find((l) => l.realised);
		expect(gain?.line).toMatchObject({ amountCents: result, account: '1340', contra: '2660' });
		expect(april.checks.openTransit).toEqual([]);
		expect(april.checks.realisedUnknown).toEqual([]);

		// the ledger account ends at the Bestandsliste's cost, nothing on Geldtransit
		const sums = ledgerBalances(books, method);
		expect(sums.get('1340')).toBe(left);
		expect(sums.get('1340')).toBe(holdings(books).rows[0].cost[method]);
		expect(sums.get('1350')).toBe(-6500);
		expect(sums.get('1360') ?? 0).toBe(0);
		expect(sums.get('2660')).toBe(-result);
	});

	it('a sale at a loss books the loss', async () => {
		const buy = [
			leg('acc-eur', 'EUR', '-40', -4000, '2026-02-01T10:00:00Z', 'TBBBB-BUY01'),
			leg('acc-fil', 'FIL', '10', 4000, '2026-02-01T10:00:00Z', 'TBBBB-BUY01')
		];
		const sale = [
			leg('acc-fil', 'FIL', '-10', -3000, '2026-03-01T10:00:00Z', 'TBBBB-SELL1'),
			leg('acc-eur', 'EUR', '30', 3000, '2026-03-01T10:00:00Z', 'TBBBB-SELL1')
		];
		const books = await booksOf([...buy, ...sale]);
		const march = plan(books, '2026-03', 'fifo');
		expect(march.lines.find((l) => l.realised)?.line).toMatchObject({
			amountCents: -1000,
			account: '1340',
			contra: '2150'
		});
		const sums = ledgerBalances(books, 'fifo');
		expect(sums.get('1340') ?? 0).toBe(0);
		expect(sums.get('1360') ?? 0).toBe(0);
	});
});

describe('crypto against crypto on an exchange, paired by reference', () => {
	// 10 FIL for 40,00 €, then 4 FIL (worth 30,00 € that day) against 0.001 BTC.
	const swapBooks = () => {
		const buy = [
			leg('acc-eur', 'EUR', '-40', -4000, '2026-02-01T10:00:00Z', 'TCCCC-BUY01'),
			leg('acc-fil', 'FIL', '10', 4000, '2026-02-01T10:00:00Z', 'TCCCC-BUY01')
		];
		const swap = [
			leg('acc-fil', 'FIL', '-4', -3000, '2026-03-01T10:00:00Z', 'TCCCC-SWAP1'),
			leg('acc-btc', 'BTC', '0.001', 3000, '2026-03-01T10:00:00Z', 'TCCCC-SWAP1')
		];
		return { buy, swap, all: [...buy, ...swap] };
	};

	it.each(/** @type {const} */ (['fifo', 'average']))(
		'the outgoing leg is a disposal, the incoming one an acquisition at its value (%s)',
		async (method) => {
			const { swap, all } = swapBooks();
			const books = await booksOf(all);
			expect(books.classifications[swap[0].id]).toMatchObject({
				kind: 'own-transfer',
				via: 'reference'
			});
			const h = holdings(books);
			expect(h.warnings).toEqual([]);
			const btc = h.rows.find((r) => r.asset === 'BTC');
			const fil = h.rows.find((r) => r.asset === 'FIL');
			expect(btc?.cost[method]).toBe(3000);
			expect(fil?.cost[method]).toBe(2400);

			const r = realisedResults(books, { method });
			expect([...r.keys()]).toEqual([swap[0].id]);
			expect(r.get(swap[0].id)).toMatchObject({ proceeds: 3000, cost: 1600, result: 1400 });

			const march = plan(books, '2026-03', method);
			expect(march.lines).toHaveLength(2);
			expect(march.lines.find((l) => l.realised)?.line).toMatchObject({
				amountCents: 1400,
				account: '1340',
				contra: '2660'
			});
			const sums = ledgerBalances(books, method);
			expect(sums.get('1340')).toBe(2400);
			expect(sums.get('1342')).toBe(3000);
			expect(sums.get('1360') ?? 0).toBe(0);
		}
	);
});

describe('what moves between two accounts of the same asset still moves cost', () => {
	const buy = () => [
		leg('acc-eur', 'EUR', '-40', -4000, '2026-02-01T10:00:00Z', 'TDDDD-BUY01'),
		leg('acc-fil', 'FIL', '10', 4000, '2026-02-01T10:00:00Z', 'TDDDD-BUY01')
	];

	it('spot to earn, paired by reference: no result, the cost goes along', async () => {
		const move = [
			leg('acc-fil', 'FIL', '-4', -3000, '2026-03-01T10:00:00Z', 'TDDDD-EARN1', {
				movement: 'transfer'
			}),
			leg('acc-fil-earn', 'FIL', '4', 3000, '2026-03-01T10:00:00Z', 'TDDDD-EARN1', {
				movement: 'transfer'
			})
		];
		const books = await booksOf([...buy(), ...move]);
		expect(books.classifications[move[0].id]).toMatchObject({
			kind: 'own-transfer',
			via: 'reference'
		});
		expect(
			movementsOf(books)
				.filter((m) => m.transfer)
				.map((m) => m.id)
		).toEqual(move.map((m) => m.id));
		const h = holdings(books);
		expect(h.warnings).toEqual([]);
		expect(h.rows.find((r) => r.account === 'acc-fil-earn')?.cost).toEqual({
			fifo: 1600,
			average: 1600
		});
		expect(realisedResults(books, { method: 'fifo' }).size).toBe(0);
		expect(plan(books, '2026-03', 'fifo').lines.some((l) => l.realised)).toBe(false);
	});

	it('a withdrawal to an own wallet, paired by its hash: no result', async () => {
		const hash = 'bafy2bzacemadeupmadeupmadeup';
		const out = leg('acc-fil', 'FIL', '-4', -3000, '2026-03-01T10:00:00Z', 'TDDDD-WDRAW', {
			movement: 'transfer',
			chainTxRef: hash
		});
		const inn = leg('acc-wallet', 'FIL', '4', 3100, '2026-03-01T10:05:00Z', hash, {
			movement: 'transfer',
			counterparty: ''
		});
		const books = await booksOf([...buy(), out, inn]);
		expect(books.classifications[out.id]).toMatchObject({ kind: 'own-transfer' });
		expect(books.classifications[inn.id]).toMatchObject({ kind: 'own-transfer' });
		const h = holdings(books);
		expect(h.warnings).toEqual([]);
		expect(h.rows.find((r) => r.account === 'acc-wallet')?.cost).toEqual({
			fifo: 1600,
			average: 1600
		});
		expect(realisedResults(books, { method: 'average' }).size).toBe(0);
	});

	it('an own transfer whose other side is not in the books stays a transfer sent', async () => {
		const out = leg('acc-fil', 'FIL', '-4', -3000, '2026-03-01T10:00:00Z', 'TDDDD-WDRW2', {
			movement: 'transfer'
		});
		const books = await booksOf([...buy(), out]);
		// said by hand, as a person confirms a one-sided transfer
		books.classifications[out.id] = {
			kind: 'own-transfer',
			via: 'one-sided',
			counterMissing: true
		};
		const h = holdings(books);
		expect(h.warnings).toMatchObject([{ code: 'unpaired-out', id: out.id }]);
		expect(realisedResults(books, { method: 'fifo' }).size).toBe(0);
	});
});
