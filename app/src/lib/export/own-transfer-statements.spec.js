// Own crypto transfers and trade legs on the statements (#1256): the holdings,
// the export plan and the statements follow one rule for "own transfer that
// moves cost" (holdings/books.js `ownTransferRule`), so FIFO and the statements
// cannot disagree; a line that stays at its day's value says why; every line
// names the account it was booked against.
//
// Made-up books: a wallet "Konto B" (1341) and an exchange account "Konto A"
// (1340) in FIL, the exchange's euro account "Konto C" (1220). 328 FIL come
// in at 1,92 (629,76), go to the exchange (day's values −650,00 and +665,00)
// and are sold there for 700,00. No real data.

import { describe, expect, it } from 'vitest';
import { extractText, getDocumentProxy } from 'unpdf';
import { cutoffAt, holdingsAt } from '@le-space/holdings';
import { movementsOf, ownTransferRule } from '../holdings/books.js';
import { transferCosts } from '../holdings/transfers.js';
import { realisedResults } from '../holdings/realised.js';
import { planMonth } from './plan.js';
import { accountStatement } from './account-statement.js';
import { statementsOfYear } from './year-statements.js';
import { withRealisedResults } from './year-valuation.js';
import { statementPdf } from './statement-pdf.js';
import { compareWithRecord, recordLines } from './record.js';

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

const AT = '2026-12-01T00:00:00Z';
/** @param {string} account */
const on = (account) => ({ account, taxKey: '', confirmedAt: AT });

/**
 * @param {string} id
 * @param {string} accountId
 * @param {string} amount signed FIL
 * @param {number} cents signed euro value of its day
 * @param {string} at ISO instant
 * @param {Record<string, any>} [more]
 */
const tx = (id, accountId, amount, cents, at, more = {}) => ({
	id,
	accountId,
	bookedAt: at,
	bookedOn: at.slice(0, 10),
	asset: 'FIL',
	decimals: 18,
	quantity: fil(amount),
	amountCents: cents,
	currency: 'EUR',
	counterparty: '',
	valuation: { rate: '1.92', currency: 'EUR', source: 'kraken', at },
	...more
});

/**
 * The books of one case.
 *
 * @param {object} [o]
 * @param {string | null} [o.out] the account the wallet's side was confirmed on; null: not confirmed
 * @param {string | null} [o.inn] the same for the exchange's side
 * @param {boolean} [o.linked] the two sides know each other as an own transfer
 * @param {'both' | 'alone' | 'none'} [o.sale] the sale on the exchange: both legs in the books, the
 *   crypto leg alone (the euro account is not in the books), or none
 */
function booksOf({ out = '1360', inn = '1360', linked = true, sale = 'both' } = {}) {
	const eur = sale === 'both';
	const transactions = [
		tx('t-in', 'acc-wallet', '328', 62976, '2026-02-03T09:00:00Z', {
			counterparty: 'Wolkenfabrik Hosting GmbH',
			booking: on('8400')
		}),
		tx('t-out', 'acc-wallet', '-328', -65000, '2026-03-10T10:00:00Z', {
			movement: 'transfer',
			...(out ? { booking: on(out) } : {})
		}),
		tx('t-arr', 'acc-ex', '328', 66500, '2026-03-10T10:20:00Z', {
			movement: 'transfer',
			...(inn ? { booking: on(inn) } : {})
		}),
		...(sale === 'none'
			? []
			: [
					tx('t-sell', 'acc-ex', '-328', -70000, '2026-04-02T12:00:00Z', {
						movement: 'trade',
						txRef: 'TMADE-UP001',
						counterparty: 'Kraken',
						booking: on('1360')
					})
				]),
		...(eur
			? [
					{
						id: 't-eur',
						accountId: 'acc-eur',
						bookedAt: '2026-04-02T12:00:00Z',
						bookedOn: '2026-04-02',
						amountCents: 70000,
						currency: 'EUR',
						counterparty: 'Kraken',
						movement: 'trade',
						txRef: 'TMADE-UP001',
						booking: on('1360')
					}
				]
			: [])
	];
	/** @type {Record<string, any>} */
	const classifications = {};
	if (linked) {
		classifications['t-out'] = {
			kind: 'own-transfer',
			account: '1360',
			counterBookingId: 't-arr',
			counterAccountId: 'acc-ex'
		};
		classifications['t-arr'] = {
			kind: 'own-transfer',
			account: '1360',
			counterBookingId: 't-out',
			counterAccountId: 'acc-wallet'
		};
	}
	if (sale === 'both') {
		classifications['t-sell'] = {
			kind: 'own-transfer',
			account: '1360',
			via: 'reference',
			counterBookingId: 't-eur',
			counterAccountId: 'acc-eur'
		};
		classifications['t-eur'] = {
			kind: 'own-transfer',
			account: '1360',
			via: 'reference',
			counterBookingId: 't-sell',
			counterAccountId: 'acc-ex'
		};
	}
	// The euro account is not in the books: the leg was said to be an own transfer by hand.
	if (sale === 'alone') {
		classifications['t-sell'] = {
			kind: 'own-transfer',
			account: '1360',
			via: 'one-sided',
			counterMissing: true
		};
	}
	return { transactions, accounts: ACCOUNTS, classifications, receipts: [], matches: [] };
}

/** @typedef {ReturnType<typeof booksOf>} Books */

const HOW = /** @type {const} */ ({ method: 'fifo', scope: 'asset' });

/** A month planned as the export page plans it. @param {Books} books @param {string} month @param {string[]} [transit] */
const plan = (books, month, transit) =>
	planMonth({
		month,
		...books,
		...(transit ? { transitAccounts: transit } : {}),
		realised: { results: realisedResults(books, HOW), gain: '2725', loss: '2325' },
		transfers: transferCosts(books, HOW)
	});

/** The year's statements, with the realised results, as the export menu makes them. */
const year = (/** @type {Books} */ books, /** @type {string[]} */ transit = ['1360']) =>
	withRealisedResults(
		statementsOfYear({
			year: 2026,
			...books,
			transitAccounts: transit,
			transfers: transferCosts(books, HOW)
		}),
		{ books, settings: HOW }
	);

/** @param {import('./statement.js').Statement[]} statements @param {string} accountId */
const of = (statements, accountId) =>
	/** @type {import('./statement.js').Statement} */ (
		statements.find((s) => s.account.id === accountId)
	);
/** @param {import('./statement.js').Statement} statement @param {string} id */
const line = (statement, id) =>
	/** @type {import('./statement.js').StatementLine} */ (
		statement.lines.find((l) => l.tx.id === id)
	);

/** What every month's stack leaves on each ledger account, in cents (S above zero). */
function ledgers(/** @type {Books} */ books, /** @type {string[]} */ transit = ['1360']) {
	/** @type {Record<string, number>} */
	const sums = {};
	for (const month of ['2026-02', '2026-03', '2026-04']) {
		for (const { line: l } of plan(books, month, transit).lines) {
			sums[l.account] = (sums[l.account] ?? 0) + l.amountCents;
			sums[l.contra] = (sums[l.contra] ?? 0) - l.amountCents;
		}
	}
	return sums;
}

/** The cost the Bestandsliste lists per account. */
function held(/** @type {Books} */ books) {
	const h = holdingsAt({ movements: movementsOf(books), cutoff: cutoffAt({ date: '2999-12-31' }) });
	return {
		warnings: h.warnings.map((w) => w.code),
		cost: Object.fromEntries(h.rows.map((r) => [r.account, r.cost.fifo]))
	};
}

/** @param {import('./statement.js').Statement} statement */
async function pdfText(statement) {
	const bytes = await statementPdf(statement, { created: new Date('2027-01-05T12:00:00Z') });
	const { text } = await extractText(await getDocumentProxy(bytes), { mergePages: true });
	return String(text).replace(/\s+/g, ' ');
}

describe('the rule the holdings, the plan and the statements share', () => {
	it('an own transfer between two accounts of the same asset moves cost', () => {
		const books = booksOf();
		const rule = ownTransferRule(books);
		const [out, arr, sell] = ['t-out', 't-arr', 't-sell'].map((id) =>
			rule(/** @type {any} */ (books.transactions.find((t) => t.id === id)))
		);
		expect(out).toMatchObject({ cost: true, other: { id: 't-arr' } });
		expect(arr).toMatchObject({ cost: true, other: { id: 't-out' } });
		// a trade's leg against euros is classified as an own transfer, and moves none
		expect(sell).toMatchObject({ cost: false, other: { id: 't-eur' } });
		// what came in from outside is no transfer at all
		expect(rule(books.transactions[0])).toBeNull();
	});

	it('the holdings mark exactly what the rule says', () => {
		const books = booksOf();
		expect(
			movementsOf(books)
				.filter((m) => m.transfer)
				.map((m) => m.id)
		).toEqual(['t-out', 't-arr']);
	});
});

describe('both sides confirmed on Geldtransit, linked (what #1234 built)', () => {
	const books = booksOf();

	it('both sides stand at cost on the year’s statements, marked AK', () => {
		const statements = year(books);
		const out = line(of(statements, 'acc-wallet'), 't-out');
		const arr = line(of(statements, 'acc-ex'), 't-arr');
		expect(out.amountCents).toBe(-62976);
		expect(arr.amountCents).toBe(62976);
		expect(out.atCost).toEqual({ method: 'fifo', dayCents: -65000 });
		expect(arr.atCost).toEqual({ method: 'fifo', dayCents: 66500 });
	});

	it('the month’s statement shows the same, from the export and from Zahlungen', () => {
		const march = plan(books, '2026-03');
		const zip = of(march.statements, 'acc-wallet');
		const single = accountStatement({
			month: '2026-03',
			accountId: 'acc-wallet',
			...books,
			transfers: transferCosts(books, HOW)
		});
		expect(line(zip, 't-out').amountCents).toBe(-62976);
		expect(single?.lines.map((l) => [l.tx.id, l.amountCents, l.contra, l.hint])).toEqual(
			zip.lines.map((l) => [l.tx.id, l.amountCents, l.contra, l.hint])
		);
	});

	it('every line names its contra account, a transfer the other own account', () => {
		const statements = year(books);
		const wallet = of(statements, 'acc-wallet');
		expect(line(wallet, 't-in').contra).toEqual({ account: '8400', proposed: false });
		const out = line(wallet, 't-out');
		expect(out.contra).toEqual({ account: '1360', proposed: false });
		expect(out.other).toMatchObject({ accountId: 'acc-ex', ledger: '1340' });
		expect(out.other?.label).toContain('Konto A');
		expect(out.hint).toContain('Umbuchung an');
		expect(out.hint).toContain('Konto A');
		expect(out.hint).toContain('1340');
		expect(line(of(statements, 'acc-ex'), 't-arr').hint).toContain('Umbuchung von');
		expect(line(of(statements, 'acc-ex'), 't-arr').hint).toContain('Konto B');
	});

	it('the sale is named a trade, at its value, and the year has its result', () => {
		const ex = of(year(books), 'acc-ex');
		const sell = line(ex, 't-sell');
		expect(sell.amountCents).toBe(-70000);
		expect(sell.atCost).toBeUndefined();
		expect(sell.receipt).toBe('Handel');
		expect(sell.why).toEqual(['trade-leg']);
		expect(sell.hint).toContain('Konto C');
		expect(sell.hint).toContain('Abgang zum Tageswert');
		expect(ex.realised).toMatchObject({ count: 1, sum: 7024, unknown: 0 });
	});

	it('nothing to say in the check list', () => {
		for (const month of ['2026-03', '2026-04']) {
			const { checks } = plan(books, month);
			expect(checks.transferElsewhere).toEqual([]);
			expect(checks.tradeOpen).toEqual([]);
			expect(checks.transitAtValue).toEqual([]);
			expect(checks.openTransit).toEqual([]);
		}
	});

	it('the ledger accounts carry what the Bestandsliste lists', () => {
		const sums = ledgers(books);
		expect(held(books)).toEqual({ warnings: [], cost: {} });
		expect(sums['1341'] ?? 0).toBe(0);
		expect(sums['1340'] ?? 0).toBe(0);
		expect(sums['1360'] ?? 0).toBe(0);
		expect(sums['2725']).toBe(-7024);
	});

	it('the PDF has the contra column, AK and the other account', async () => {
		const text = await pdfText(of(year(books), 'acc-wallet'));
		expect(text).toContain('Gegenkto.');
		expect(text).toContain('AK');
		expect(text).toContain('1360');
		expect(text).toContain('Umbuchung an');
		expect(text).toContain('Konto A');
		const ex = await pdfText(of(year(books), 'acc-ex'));
		expect(ex).toContain('Realisiertes Ergebnis (FIFO)');
		expect(ex).toContain('= Gewinn 70,24');
		expect(ex).toContain('Handel');
	});
});

describe('confirmed on the chart’s Geldtransit account (SKR 04: 1460)', () => {
	const books = booksOf({ out: '1460', inn: '1460' });

	it('stands at cost on the year’s statement, whether or not the chart’s accounts are handed in', () => {
		for (const transit of [['1460', '1360'], ['1360']]) {
			const statements = year(books, transit);
			expect(line(of(statements, 'acc-wallet'), 't-out').amountCents).toBe(-62976);
			expect(line(of(statements, 'acc-wallet'), 't-out').atCost).toBeTruthy();
			expect(line(of(statements, 'acc-ex'), 't-arr').amountCents).toBe(62976);
		}
	});

	it('with the chart’s accounts it is one line between the two ledger accounts, and no hint', () => {
		const march = plan(books, '2026-03', ['1460', '1360']);
		expect(march.lines.map((l) => [l.line.account, l.line.amountCents, l.line.contra])).toEqual([
			['1340', 62976, '1341']
		]);
		expect(march.checks.transferElsewhere).toEqual([]);
		expect(line(of(march.statements, 'acc-wallet'), 't-out').why).toBeUndefined();
	});

	it('the statements take the chart’s accounts from their callers', () => {
		const single = accountStatement({
			month: '2026-03',
			accountId: 'acc-wallet',
			...books,
			transitAccounts: ['1460', '1360'],
			transfers: transferCosts(books, HOW)
		});
		expect(single && line(single, 't-out').why).toBeUndefined();
		expect(line(of(year(books, ['1460', '1360']), 'acc-wallet'), 't-out').why).toBeUndefined();
	});
});

describe('one side confirmed on another account than Geldtransit', () => {
	const books = booksOf({ out: '4900' });

	it('the recognition holds: both sides at cost, as the holdings move it', () => {
		const statements = year(books);
		const out = line(of(statements, 'acc-wallet'), 't-out');
		expect(out.amountCents).toBe(-62976);
		expect(out.atCost).toEqual({ method: 'fifo', dayCents: -65000 });
		expect(line(of(statements, 'acc-ex'), 't-arr').amountCents).toBe(62976);
	});

	it('the statement says which account, and why the amount is the cost', () => {
		const out = line(of(year(books), 'acc-wallet'), 't-out');
		expect(out.contra).toEqual({ account: '4900', proposed: false });
		expect(out.why).toEqual(['elsewhere']);
		expect(out.hint).toContain('4900');
		expect(out.hint).toContain('Anschaffungskosten');
	});

	it('the export books the cost against the confirmed account and lists both sides', () => {
		const march = plan(books, '2026-03');
		expect(
			march.lines.map((l) => [l.line.account, l.line.amountCents, l.line.contra]).sort()
		).toEqual(
			[
				['1341', -62976, '4900'],
				['1340', 62976, '1360']
			].sort()
		);
		expect(march.lines.every((l) => l.atCost)).toBe(true);
		expect(march.checks.transferElsewhere.map((t) => t.id).sort()).toEqual(['t-arr', 't-out']);
	});

	it('the ledger accounts still carry what the Bestandsliste lists', () => {
		const sums = ledgers(books);
		expect(sums['1341'] ?? 0).toBe(0);
		expect(sums['1340'] ?? 0).toBe(0);
		// the transfer's cost stays where the person put it, and on Geldtransit
		expect(sums['4900']).toBe(62976);
		expect(sums['1360']).toBe(-62976);
	});

	it('against the last export the line shows as changed: at cost now', () => {
		// what v0.78.1 exported: the wallet's side at its day's value
		const march = plan(books, '2026-03');
		const now = recordLines(march.lines);
		const before = now.map((l) => {
			if (l.tx !== 't-out') return l;
			const old = { ...l, amountCents: -65000 };
			delete old.cost;
			return old;
		});
		const { differences } = compareWithRecord({
			record: /** @type {any} */ ({ lines: before, shape: {} }),
			at: '2026-12-27T10:00:00Z',
			lines: now,
			transactions: books.transactions
		});
		expect(differences.map((d) => [d.what, d.reason, d.fields])).toEqual([
			['changed', 'transferCost', ['amountCents']]
		]);
	});
});

describe('confirmed on the other own account’s ledger account', () => {
	const books = booksOf({ out: '1340', inn: '1341' });

	it('is the transfer the person booked: one line between the two, at cost, no hint', () => {
		const march = plan(books, '2026-03');
		expect(march.lines.map((l) => [l.line.account, l.line.amountCents, l.line.contra])).toEqual([
			['1340', 62976, '1341']
		]);
		expect(march.checks.transferElsewhere).toEqual([]);
		const out = line(of(march.statements, 'acc-wallet'), 't-out');
		expect(out.atCost).toBeTruthy();
		expect(out.why).toBeUndefined();
		expect(out.contra).toEqual({ account: '1340', proposed: false });
	});
});

describe('two sides on Geldtransit that were never linked', () => {
	const books = booksOf({ linked: false });

	it('the holdings know no transfer: a disposal and an acquisition at their values', () => {
		expect(movementsOf(books).some((m) => m.transfer)).toBe(false);
		expect(realisedResults(books, HOW).get('t-out')).toMatchObject({ result: 2024 });
	});

	it('the statement keeps the day’s value and says why', () => {
		const statements = year(books);
		const out = line(of(statements, 'acc-wallet'), 't-out');
		const arr = line(of(statements, 'acc-ex'), 't-arr');
		expect(out.amountCents).toBe(-65000);
		expect(out.atCost).toBeUndefined();
		expect(out.why).toEqual(['transit-unrecognised']);
		expect(out.hint).toContain('nicht als eigene Umbuchung erkannt');
		expect(out.hint).toContain('Abgang zum Tageswert');
		expect(arr.why).toEqual(['transit-unrecognised']);
		expect(arr.hint).toContain('Zugang zum Tageswert');
		// what went out is a disposal: the wallet's statement has its result
		expect(of(statements, 'acc-wallet').realised).toMatchObject({ count: 1, sum: 2024 });
	});

	it('the check list names both', () => {
		const march = plan(books, '2026-03');
		expect(march.checks.transitAtValue.map((t) => t.id).sort()).toEqual(['t-arr', 't-out']);
	});

	it('the PDF says it on the line and has the result', async () => {
		const text = await pdfText(of(year(books), 'acc-wallet'));
		expect(text).toContain('nicht als eigene Umbuchung erkannt');
		expect(text).toContain('Realisiertes Ergebnis (FIFO)');
		expect(text).toContain('= Gewinn 20,24');
	});
});

describe('a trade leg whose other side is not in the books', () => {
	const books = booksOf({ sale: 'alone' });

	it('the holdings send it out at cost, with no result', () => {
		expect(held(books).warnings).toEqual(['unpaired-out']);
		expect(realisedResults(books, HOW).has('t-sell')).toBe(false);
	});

	it('the statement names it: a trade, no result, and why', () => {
		const ex = of(year(books), 'acc-ex');
		const sell = line(ex, 't-sell');
		expect(sell.receipt).toBe('Handel');
		expect(sell.why).toEqual(['trade-open']);
		expect(sell.atCost).toBeTruthy();
		expect(sell.amountCents).toBe(-62976);
		expect(sell.hint).toContain('Gegenseite nicht in den Büchern');
		expect(sell.hint).toContain('kein Ergebnis');
		expect(ex.realised).toMatchObject({ count: 0 });
	});

	it('the check list names it, and Geldtransit stays open', () => {
		const april = plan(books, '2026-04');
		expect(april.checks.tradeOpen.map((t) => t.id)).toEqual(['t-sell']);
		expect(april.checks.openTransit.map((t) => t.id)).toEqual(['t-sell']);
	});

	it('the year’s PDF has the result line all the same, and says what is missing', async () => {
		const text = await pdfText(of(year(books), 'acc-ex'));
		expect(text).toContain('Realisiertes Ergebnis (FIFO)');
		expect(text).toContain('Ergebnis: nicht ermittelt');
		expect(text).toContain('Gegenseite nicht in den Büchern');
		expect(text).toContain('kein Ergebnis');
	});
});

describe('a booking without a confirmed account', () => {
	const books = booksOf({ out: null, inn: null });

	it('shows the proposal, marked as one', async () => {
		const wallet = of(year(books), 'acc-wallet');
		expect(line(wallet, 't-out').contra).toEqual({ account: '1360', proposed: true });
		const text = await pdfText(wallet);
		expect(text).toContain('1360*');
		expect(text).toContain('* Gegenkonto vorgeschlagen');
	});
});

describe('a bank account', () => {
	it('names the contra account and the other own account of a transfer too', async () => {
		const accounts = [
			{ id: 'bank-a', kind: 'bank', name: 'Konto A', ledgerAccount: '1200' },
			{ id: 'bank-b', kind: 'bank', name: 'Konto B', ledgerAccount: '1210' }
		];
		const base = { currency: 'EUR', counterparty: 'Wolkenfabrik Hosting GmbH' };
		const transactions = [
			{ ...base, id: 'b1', accountId: 'bank-a', bookedOn: '2026-03-02', amountCents: -1234 },
			{
				...base,
				id: 'b2',
				accountId: 'bank-a',
				bookedOn: '2026-03-05',
				amountCents: -50000,
				booking: on('1360')
			},
			{
				...base,
				id: 'b3',
				accountId: 'bank-b',
				bookedOn: '2026-03-05',
				amountCents: 50000,
				booking: on('1360')
			}
		];
		const classifications = {
			b2: { kind: 'own-transfer', account: '1360', counterBookingId: 'b3' },
			b3: { kind: 'own-transfer', account: '1360', counterBookingId: 'b2' }
		};
		const march = planMonth({
			month: '2026-03',
			transactions,
			accounts,
			classifications,
			receipts: [],
			matches: []
		});
		const a = of(march.statements, 'bank-a');
		expect(line(a, 'b1').contra).toBeNull();
		expect(line(a, 'b2').contra).toEqual({ account: '1360', proposed: false });
		expect(line(a, 'b2').hint).toContain('Umbuchung an');
		expect(line(a, 'b2').hint).toContain('Konto B');
		const text = await pdfText(a);
		expect(text).toContain('Gegenkto.');
		expect(text).toContain('Umbuchung an');
	});
});
