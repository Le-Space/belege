// Two different tokens of one symbol are two coins: each its own acquisition
// cost, closing rate and write-down. One coin in several places stays one.
// Made-up tokens, amounts and rates.

import { describe, expect, it } from 'vitest';
import { cutoffAt, holdingsAt, valueHoldings } from '@le-space/holdings';
import { coinsOf, movementsOf } from './books.js';
import { coinNames } from './coins.js';
import { joinCoins, joinedByHand, separateCoins } from './coin-actions.js';
import { valuationLines } from './datev-lines.js';
import { holdingsCsv } from './list-csv.js';
import { holdingsPdf } from './list-pdf.js';
import { holdingsList } from './list.js';
import { realisedResults } from './realised.js';
import { holdingsReport } from './report.js';
import { holdingsSettings, withManualRate } from './settings.js';
import { compareWithRecord } from '../export/record.js';
import { statementsOfYear } from '../export/year-statements.js';
import { withClosingValuations } from '../export/year-valuation.js';

const A = `0x${'a1'.repeat(20)}`;
const B = `0x${'b2'.repeat(20)}`;
const END = cutoffAt({ date: '2026-12-31' });

/** @param {string} id @param {Record<string, any>} [more] */
const wallet = (id, more = {}) => ({
	id,
	kind: 'wallet',
	source: 'ethereum',
	asset: 'XYZ',
	decimals: 0,
	...more
});
const kraken = { id: 'kraken', kind: 'exchange', source: 'kraken', asset: 'XYZ', decimals: 0 };

/** @param {string} id @param {string} accountId @param {string} quantity @param {number} amountCents @param {string} bookedOn */
const tx = (id, accountId, quantity, amountCents, bookedOn) => ({
	id,
	accountId,
	asset: 'XYZ',
	decimals: 0,
	quantity,
	amountCents,
	bookedOn
});

/** Ten units for 1.000,00 on one account, ten for 10,00 on the other; then five of the cheap ones sold for 20,00. @param {any[]} accounts */
const books = (accounts) => ({
	accounts,
	transactions: [
		tx('buy-1', accounts[0].id, '10', -100000, '2026-01-10'),
		tx('buy-2', accounts[1].id, '10', -1000, '2026-02-10'),
		tx('sell-2', accounts[1].id, '-5', 2000, '2026-03-10')
	],
	classifications: {}
});

/** @param {any} b */
const costs = (b) =>
	holdingsAt({ movements: movementsOf(b), cutoff: END }).pools.map((p) => p.cost);

describe('two different tokens of one symbol', () => {
	for (const [what, accounts] of /** @type {[string, any[]][]} */ ([
		['two contracts', [wallet('a', { tokenContract: A }), wallet('b', { tokenContract: B })]],
		['a listed asset and a contract', [kraken, wallet('b', { tokenContract: B })]]
	])) {
		it(`${what}: each has its own cost`, () => {
			expect(costs(books(accounts))).toEqual([
				{ fifo: 100000, average: 100000 },
				{ fifo: 500, average: 500 }
			]);
		});

		it(`${what}: a disposal takes the cost of its own token`, () => {
			for (const method of /** @type {const} */ (['fifo', 'average'])) {
				expect(realisedResults(books(accounts), { method }).get('sell-2')).toMatchObject({
					cost: 500,
					result: 1500
				});
			}
		});

		it(`${what}: no one rate and write-down for both`, () => {
			const holdings = holdingsAt({ movements: movementsOf(books(accounts)), cutoff: END });
			expect(valueHoldings({ holdings, rates: {} }).pools).toHaveLength(2);
		});
	}
});

describe('one coin in several places', () => {
	it('a listed coin at an exchange and on two chains is one pool', () => {
		const accounts = [
			{ ...kraken, asset: 'USDC' },
			wallet('e', { asset: 'USDC' }),
			wallet('o', { asset: 'USDC', source: 'base' })
		];
		const transactions = accounts.map((a, i) => ({
			...tx(`t${i}`, a.id, '10', 1000, '2026-01-10'),
			asset: 'USDC'
		}));
		expect(costs({ accounts, transactions, classifications: {} })).toEqual([
			{ fifo: 3000, average: 3000 }
		]);
	});

	it('a contract token withdrawn from an exchange keeps its cost in one pool', () => {
		const accounts = [kraken, wallet('a', { tokenContract: A })];
		const transactions = [
			tx('buy', 'kraken', '10', -1000, '2026-01-10'),
			tx('out', 'kraken', '-4', -500, '2026-02-10'),
			tx('in', 'a', '4', 500, '2026-02-10')
		];
		const classifications = {
			out: { kind: 'own-transfer', counterBookingId: 'in' },
			in: { kind: 'own-transfer', counterBookingId: 'out' }
		};
		expect(costs({ accounts, transactions, classifications })).toEqual([
			{ fifo: 1000, average: 1000 }
		]);
	});
});

const keyA = `XYZ@ethereum:${A}`;
const keyB = `XYZ@ethereum:${B}`;
const TWO = [
	wallet('a', { tokenContract: A, name: 'Wallet A', ledgerAccount: '1520' }),
	wallet('b', { tokenContract: B, name: 'Wallet B', ledgerAccount: '1520' })
];

describe('what is one coin', () => {
	/** @param {any[]} accounts */
	const coins = (accounts) => coinsOf({ accounts, transactions: [], classifications: {} });

	it('a token by the contract its chain’s list has is the listed one', () => {
		const usdc = wallet('u', {
			asset: 'USDC',
			tokenContract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48'
		});
		expect(coins([usdc]).of('u')).toBe('USDC');
		expect(coins([{ ...usdc, tokenContract: A }]).of('u')).toBe(`USDC@ethereum:${A}`);
	});

	it('the same contract address on another chain is another token', () => {
		const c = coins([
			wallet('a', { tokenContract: A }),
			wallet('b', { tokenContract: A, source: 'base' })
		]);
		expect(c.of('a')).not.toBe(c.of('b'));
	});

	it('a person joins coins of one symbol only, whoever says it, and a listed one names them', () => {
		const a = wallet('a', { tokenContract: A, sameCoinAs: [keyB] });
		const b = wallet('b', { tokenContract: B });
		expect(coins([a, b]).of('b')).toBe(keyA);
		expect(coins([a, { ...b, sameCoinAs: ['XYZ'] }, kraken]).of('a')).toBe('XYZ');
		const other = wallet('o', { asset: 'OTHER', tokenContract: B, sameCoinAs: [keyA, 'XYZ'] });
		expect(coins([a, other, kraken]).of('o')).toBe(`OTHER@ethereum:${B}`);
	});

	it('names two tokens in full where they look alike when shortened', () => {
		const like = `0xa1a1${'0'.repeat(32)}a1a1`;
		const c = coins([wallet('a', { tokenContract: A }), wallet('b', { tokenContract: like })]);
		const names = [...coinNames(c, [keyA, `XYZ@ethereum:${like}`]).values()];
		expect(names).toEqual([`XYZ (ethereum:${A})`, `XYZ (ethereum:${like})`]);
		expect([...coinNames(c, [keyA]).values()]).toEqual(['XYZ']);
	});
});

describe('two tokens of one symbol in the Bestandsliste and its documents', () => {
	const settings = holdingsSettings({ method: 'fifo' });
	/** @param {Record<string, string>} rates @returns {import('./report.js').FetchRates} */
	const rates = (rates) => async (assets, cutoff) =>
		Object.fromEntries(
			assets.map((a) => [
				a,
				rates[a]
					? /** @type {any} */ ({
							asset: 'XYZ',
							rate: rates[a],
							basis: 'market',
							source: 'coingecko',
							at: cutoff.instant,
							askedAt: cutoff.instant
						})
					: { error: 'none' }
			])
		);
	/** @param {any} b @param {Record<string, string>} r */
	const listOf = async (b, r) =>
		holdingsList(
			await holdingsReport({ books: b, settings, date: '2026-12-31', fetchRates: rates(r) })
		);

	it('a row, a sum, a rate and a write-down each', async () => {
		const list = await listOf(books(TWO), { [keyA]: '60', [keyB]: '5' });
		expect(list.lines.map((l) => [l.name, l.cost, l.market, l.value, l.change])).toEqual([
			['XYZ (Ethereum 0xa1a1…a1a1)', 100000, 60000, 60000, -40000],
			['XYZ (Ethereum 0xb2b2…b2b2)', 500, 2500, 500, 0]
		]);
		expect(list.assets.map((a) => [a.asset, a.coin, a.cost])).toEqual([
			['XYZ', keyA, 100000],
			['XYZ', keyB, 500]
		]);
		expect(list.sameSymbol).toEqual([
			{
				symbol: 'XYZ',
				coins: [
					{
						coin: keyA,
						name: list.lines[0].name,
						listed: false,
						accounts: [list.lines[0].account]
					},
					{ coin: keyB, name: list.lines[1].name, listed: false, accounts: [list.lines[1].account] }
				]
			}
		]);
		const csv = holdingsCsv(list);
		expect(csv).toContain(';XYZ (Ethereum 0xa1a1…a1a1);10;60;');
		expect(csv).toContain(';XYZ (Ethereum 0xb2b2…b2b2);5;5;');
		const { bytes } = await holdingsPdf(list, { created: new Date('2027-01-10T09:00:00Z') });
		expect(bytes.length).toBeGreaterThan(1000);
		// One ledger account, yet the write-down is of the one token's row only.
		const { lines } = valuationLines({
			list,
			accounts: { writeDown: '4870', writeUp: '4970' },
			now: new Date('2027-01-10T09:00:00Z')
		});
		expect(lines.map((l) => [l.cents, l.positions])).toEqual([[40000, [1]]]);
	});

	it('one without a rate says which, and takes none from the other', async () => {
		const list = await listOf(books(TWO), { [keyA]: '60' });
		expect(list.missingRates).toEqual([
			{ asset: keyB, name: 'XYZ (Ethereum 0xb2b2…b2b2)', error: 'none' }
		]);
		expect(list.lines[1].value).toBe(null);
	});

	it('a token alone with its symbol reads as before', async () => {
		const b = books(TWO);
		const list = await listOf(
			{ ...b, accounts: [TWO[0]], transactions: [b.transactions[0]] },
			{ [keyA]: '60' }
		);
		expect(list.lines[0]).toMatchObject({ asset: 'XYZ', name: 'XYZ' });
		expect(list.sameSymbol).toEqual([]);
	});

	it('the year’s statement values each account by its own token, and its parts add up', async () => {
		const b = books(TWO.map((a) => ({ ...a, fullHistory: true, balanceOn: '2026-12-31' })));
		b.accounts[0].balance = '10';
		b.accounts[1].balance = '5';
		for (const a of b.accounts)
			a.monthBalances = {
				'2026-01': { opening: '0', closing: a.id === 'a' ? '10' : '0', source: 'history' },
				'2026-12': { opening: a.balance, closing: a.balance, source: 'history' }
			};
		const statements = await withClosingValuations(
			statementsOfYear({ year: 2026, ...b, receipts: [], matches: [] }),
			{
				books: b,
				settings,
				fetchRates: rates({ [keyA]: '60', [keyB]: '5' })
			}
		);
		const of = (/** @type {string} */ id) =>
			/** @type {any} */ (statements.find((s) => s.account.id === id));
		expect(of('a').closingValuation).toMatchObject({ cents: 60000, row: 1 });
		expect(of('b').closingValuation).toMatchObject({ cents: 2500, row: 2 });
		expect(of('a').carrying).toMatchObject({
			closing: { cents: 60000, cost: 100000 },
			parts: { additions: 100000, disposals: 0, shift: 0, change: -40000 },
			sum: { cents: 60000 },
			reason: null
		});
		expect(of('b').carrying).toMatchObject({
			closing: { cents: 500 },
			parts: { additions: 1000, disposals: 500, shift: 0 },
			reason: null
		});
		expect(of('b').realised).toMatchObject({ gains: 1500, losses: 0 });
	});

	it('a rate by hand is kept for a token by its key', () => {
		const s = withManualRate(settings, '2026-12-31', keyA, { rate: '2', reason: 'made up' });
		expect(holdingsSettings(JSON.parse(JSON.stringify(s))).manualRates).toEqual({
			'2026-12-31': { [keyA]: { rate: '2', reason: 'made up' } }
		});
	});
});

describe('two tokens joined by a person', () => {
	/** A store over the accounts given. @param {any[]} accounts */
	const storeOf = (accounts) => {
		/** @type {any[]} */
		const events = [];
		return {
			events,
			accounts: () => accounts,
			store: /** @type {any} */ ({
				accounts: {
					list: async (/** @type {any} */ { where }) => accounts.filter(where),
					put: async (/** @type {any} */ a) => {
						accounts = accounts.map((x) => (x.id === a.id ? { ...x, ...a } : x));
					}
				},
				events: { put: async (/** @type {any} */ e) => events.push(e) }
			})
		};
	};

	it('share one pool, until they are taken apart again', async () => {
		const s = storeOf([...TWO, wallet('b2', { tokenContract: B })]);
		const at = () => coinsOf({ ...books(s.accounts()), accounts: s.accounts() });
		await joinCoins(s.store, at().coin(keyB), at().coin(keyA));
		expect(at().of('b')).toBe(keyA);
		expect(costs({ ...books(TWO), accounts: s.accounts() })).toEqual([
			{ fifo: 51000, average: 75750 }
		]);
		expect(joinedByHand(at().coin(keyA), s.accounts())).toBe(true);
		await separateCoins(s.store, at().coin(keyA));
		expect(at().of('b')).toBe(keyB);
		expect(joinedByHand(at().coin(keyB), s.accounts())).toBe(false);
		expect(s.events.map((e) => e.action)).toEqual(['same-coin', 'same-coin-undo']);
	});
});

describe('compared with an export made before', () => {
	const line = {
		id: 'sell-2/result',
		kind: /** @type {const} */ ('result'),
		date: '2026-03-10',
		amountCents: -48000,
		account: '1520',
		contra: '4900',
		taxKey: '',
		receipt: '',
		rest: 'x',
		tx: 'sell-2'
	};
	/** @param {number} v @param {any[]} accounts */
	const reason = (v, accounts) =>
		compareWithRecord({
			record: /** @type {any} */ ({ v, lines: [line], shape: {} }),
			at: '2026-04-01T00:00:00Z',
			lines: [{ ...line, amountCents: 1500 }],
			...books(accounts)
		}).differences[0].reason;

	it('names the shared symbol as the reason, where it is one', () => {
		expect(reason(2, TWO)).toBe('sameSymbol');
		expect(reason(3, TWO)).not.toBe('sameSymbol');
		const joinedSince = {
			...TWO[1],
			sameCoinAs: [keyA],
			sameCoinChangedAt: '2026-05-01T00:00:00Z'
		};
		expect(reason(3, [TWO[0], joinedSince])).toBe('sameSymbol');
		expect(reason(2, [TWO[0], { ...TWO[1], tokenContract: A }])).not.toBe('sameSymbol');
	});
});
