// The take-over of a wallet that existed before it was the company's: what
// moved before stays out of the books, what it held comes in as one booking,
// and that booking is a lender's loan payout. Every name, address, amount and
// rate is made up: "Wallet A" held 1,5 XMR, worth 100,00 € each.
import { beforeEach, describe, expect, it } from 'vitest';

import { cutoffAt } from '@le-space/holdings/cutoff';
import { holdingsAt } from '@le-space/holdings/holdings';
import { memoryCollection } from '../bank/test-support.js';
import { flowOf } from '../dashboard/totals.js';
import { planMonth } from '../export/plan.js';
import { compareWithRecord, recordLines } from '../export/record.js';
import { balancesOf } from '../export/statement.js';
import { movementsOf } from '../holdings/books.js';
import { markLoan } from '../loans/mark.js';
import { loanTimeline } from '../loans/timeline.js';
import { classifyTransaction } from '../matching/classify.js';
import { buildMatchingContext } from '../matching/context.js';
import { coverageBadge } from '../matching/view.js';
import { setSetting, getSetting } from '../store/settings.js';
import { balanceGap } from '../wallets/balance-check.js';
import {
	beforeTakeover,
	changeTakeover,
	heldAt,
	monthBalancesInBooks,
	takeOverAccount,
	takeoverDrift,
	takeoverOf,
	undoTakeover
} from './takeover.js';

const XMR = 12;
const units = (/** @type {string} */ whole) =>
	String(BigInt(Math.round(Number(whole) * 1e6)) * 10n ** 6n);
const AT = '2025-04-10T12:00:00.000Z';
const LENDER = { id: 'L1', number: 1, name: 'Darlehensgeberin Beispiel' };

/** @type {any} */
let store;
/** @type {any} */
let wallet;
/** @type {{ asset: string, date: string, options: any }[]} */
let asked;
const client = {
	rate: async (
		/** @type {string} */ asset,
		/** @type {string} */ date,
		/** @type {any} */ options
	) => {
		asked.push({ asset, date, options });
		return {
			rate: '100',
			source: 'kraken',
			at: options?.at ?? `${date}T00:00:00.000Z`,
			precision: 'time'
		};
	}
};
const now = () => new Date('2026-12-28T10:00:00.000Z');

/** @param {Record<string, any>} fields */
const booking = (fields) =>
	store.transactions.put({
		accountId: wallet.id,
		source: 'monero',
		currency: 'EUR',
		asset: 'XMR',
		decimals: XMR,
		movement: 'transfer',
		counterparty: '',
		purpose: '',
		bookedOn: String(fields.bookedAt).slice(0, 10),
		valuation: { rate: '100', currency: 'EUR', source: 'kraken', at: fields.bookedAt },
		...fields
	});

beforeEach(async () => {
	asked = [];
	store = Object.fromEntries(
		['accounts', 'transactions', 'events', 'settings'].map((name) => [
			name,
			memoryCollection(/** @type {any} */ (name)).collection
		])
	);
	wallet = await store.accounts.put({
		kind: 'wallet',
		source: 'monero',
		name: 'Wallet A · XMR',
		asset: 'XMR',
		decimals: XMR,
		currency: 'EUR',
		ledgerAccount: '1195',
		balance: '1.1',
		balanceOn: '2026-12-28',
		fullHistory: true
	});
	await setSetting(store.settings, 'loans', { lenders: [LENDER] });
	// Private, before the hand-over: 2 in, 0,5 out.
	await booking({ bookedAt: '2024-03-01T10:00:00.000Z', quantity: units('2'), amountCents: 20000 });
	await booking({
		bookedAt: '2025-02-10T09:00:00.000Z',
		quantity: units('-0.5'),
		amountCents: -5000,
		booking: { account: '1800', taxKey: '', confirmedAt: '2025-03-01T00:00:00.000Z' }
	});
	// The company's: a customer pays 0,1 later the same day, and 0,5 goes back to the lender.
	await booking({
		bookedAt: '2025-04-10T18:30:00.000Z',
		quantity: units('0.1'),
		amountCents: 1000
	});
	await booking({
		bookedAt: '2025-06-03T08:00:00.000Z',
		quantity: units('-0.5'),
		amountCents: -5500
	});
});

/** @returns {Promise<any[]>} */
const all = () => store.transactions.list();
/** @returns {Promise<any[]>} */
const accounts = () => store.accounts.list();
async function classifications() {
	const transactions = await all();
	const ctx = await buildMatchingContext({
		accounts: await accounts(),
		transactions,
		settings: null,
		loans: await getSetting(store.settings, 'loans')
	});
	return Object.fromEntries(
		transactions.flatMap((tx) => {
			const c = classifyTransaction(tx, ctx);
			return c ? [[tx.id, c]] : [];
		})
	);
}
const takeOver = (/** @type {Record<string, any>} */ more = {}) =>
	takeOverAccount({
		store,
		client,
		accountId: wallet.id,
		at: AT,
		contra: { lenderId: LENDER.id },
		now,
		...more
	});

describe('what an account held at a moment', () => {
	it('sums what was booked before it, by the instant', async () => {
		const held = heldAt(await all(), wallet.id, AT);
		expect(held.units).toBe(BigInt(units('1.5')));
		expect(held.count).toBe(2);
		expect(held.last?.bookedOn).toBe('2025-02-10');
		// The customer's payment of the same day came after.
		expect(heldAt(await all(), wallet.id, '2025-04-10T21:00:00.000Z').units).toBe(
			BigInt(units('1.6'))
		);
	});
});

describe('takeOverAccount', () => {
	it('books what was held as one inflow at the price of that moment', async () => {
		const { transaction, unpriced } = await takeOver();
		expect(unpriced).toBe(false);
		expect(asked).toEqual([{ asset: 'XMR', date: '2025-04-10', options: { at: AT } }]);
		expect(transaction).toMatchObject({
			accountId: wallet.id,
			source: 'monero',
			bookedOn: '2025-04-10',
			bookedAt: AT,
			quantity: units('1.5'),
			amountCents: 15000,
			asset: 'XMR',
			movement: 'transfer',
			takeover: { at: AT },
			loan: { lenderId: 'L1' }
		});
		expect(transaction.valuation).toMatchObject({ rate: '100', source: 'kraken' });
		expect(takeoverOf(await store.accounts.get(wallet.id))).toMatchObject({
			at: AT,
			transactionId: transaction.id,
			contra: { lenderId: 'L1' }
		});
	});

	it('confirms the loan account where it is saved, and leaves the account open where not', async () => {
		expect((await takeOver()).transaction.booking).toBeUndefined();
		await undoTakeover({ store, accountId: wallet.id });
		await setSetting(store.settings, 'datev', {
			loanAccounts: { loan: '0730', interest: '2114', accrued: '1665' }
		});
		expect((await takeOver()).transaction.booking).toMatchObject({ account: '0730' });
	});

	it('a value by hand needs a reason and is kept with it', async () => {
		await expect(takeOver({ value: { cents: 14950, reason: ' ' } })).rejects.toThrow();
		const { transaction } = await takeOver({
			client: null,
			value: { cents: 14950, reason: 'laut Übergabeprotokoll' }
		});
		expect(transaction.amountCents).toBe(14950);
		expect(transaction.valuation).toMatchObject({
			source: 'manual',
			reason: 'laut Übergabeprotokoll'
		});
		expect(Number(transaction.valuation.rate)).toBeCloseTo(99.6667, 3);
		expect(asked).toEqual([]);
	});

	it('against a ledger account instead of a loan', async () => {
		const { transaction } = await takeOver({ contra: { account: '0880' } });
		expect(transaction.loan).toBeUndefined();
		expect(transaction.booking).toMatchObject({ account: '0880' });
		expect((await classifications())[transaction.id]).toEqual({ kind: 'takeover' });
	});

	it('without a rate the booking stands unpriced, for a rate by hand', async () => {
		const { transaction, unpriced } = await takeOver({
			client: { rate: async () => Promise.reject(new Error('kein Kurs')) }
		});
		expect(unpriced).toBe(true);
		expect(transaction).toMatchObject({ amountCents: 0, rateMissing: { reason: 'kein Kurs' } });
	});

	it('refuses a moment with nothing held, the future, a second take-over, an unknown lender', async () => {
		await expect(takeOver({ at: '2024-01-01T00:00:00.000Z' })).rejects.toThrow();
		await expect(takeOver({ at: '2027-01-01T00:00:00.000Z' })).rejects.toThrow();
		await expect(takeOver({ contra: { lenderId: 'nobody' } })).rejects.toThrow();
		await takeOver();
		await expect(takeOver()).rejects.toThrow();
	});
});

describe('the books after a take-over', () => {
	it('what moved before is out, named as such, and nobody’s receipt question', async () => {
		await takeOver();
		const txs = await all();
		const before = beforeTakeover(await accounts());
		expect(
			txs
				.filter(before)
				.map((t) => t.bookedOn)
				.sort()
		).toEqual(['2024-03-01', '2025-02-10']);
		const c = await classifications();
		for (const tx of txs.filter(before)) {
			expect(c[tx.id]).toEqual({ kind: 'before-takeover' });
			expect(coverageBadge({ ...tx, receiptId: 'r' }, c)).toBe('before-takeover');
			expect(flowOf(tx, c[tx.id])).toBeNull();
		}
	});

	it('the holdings: one lot at the take-over’s cost, nothing from before', async () => {
		const { transaction } = await takeOver();
		const movements = movementsOf({
			transactions: await all(),
			accounts: await accounts(),
			classifications: await classifications()
		});
		expect(movements.map((m) => m.id)).not.toContain(
			(await all()).find((t) => t.bookedOn === '2024-03-01').id
		);
		expect(movements.find((m) => m.id === transaction.id)).toMatchObject({
			units: units('1.5'),
			costCents: 15000
		});
		const at = (/** @type {string} */ date) =>
			holdingsAt({ movements, cutoff: cutoffAt({ date, timeZone: 'Europe/Berlin' }) });
		// The day before: nothing of the company's.
		expect(at('2025-04-09').rows).toEqual([]);
		const end = at('2025-12-31');
		expect(end.rows.map((r) => r.units)).toEqual([units('1.1')]);
		expect(end.warnings).toEqual([]);
		// The repayment of 0,5 left the lot of the take-over: cost 100,00 € each, FIFO.
		expect(end.disposals.map((d) => [d.cost.fifo, d.result.fifo])).toEqual([[5000, 500]]);
	});

	it('the loan: the take-over is its payout, a later repayment lowers it', async () => {
		const { transaction } = await takeOver();
		const repaid = (await all()).find((t) => t.bookedOn === '2025-06-03');
		await markLoan(store, repaid.id, 'L1');
		const timeline = loanTimeline({
			transactions: await all(),
			classifications: await classifications(),
			lenderId: 'L1'
		});
		expect(timeline.rows.map((r) => [r.id, r.direction, r.cents, r.balanceCents])).toEqual([
			[transaction.id, 'payout', 15000, 15000],
			[repaid.id, 'repayment', -5500, 9500]
		]);
	});

	it('the balance still adds up: the take-over stands for what was there', async () => {
		expect(balanceGap(wallet, await all())?.gap).toBe(0n);
		await takeOver();
		const account = await store.accounts.get(wallet.id);
		expect(balanceGap(account, await all())?.gap).toBe(0n);
		const own = (await all()).filter((t) => !beforeTakeover([account])(t));
		const year = balancesOf(account, own, {
			kind: 'year',
			key: '2025',
			from: '2025-01-01',
			to: '2025-12-31',
			first: '2025-01',
			last: '2025-12'
		});
		expect(year?.opening.units).toBe('0');
		expect(year?.closing.units).toBe(units('1.1'));
		expect(year?.check?.status).toBe('ok');
	});

	it('the source’s month balances: none from before, the month of the take-over starts at nothing', async () => {
		await takeOver();
		const account = {
			...(await store.accounts.get(wallet.id)),
			monthBalances: {
				'2025-02': { opening: units('2'), closing: units('1.5'), source: 'history' },
				'2025-04': { opening: units('1.5'), closing: units('1.6'), source: 'history' },
				'2025-06': { opening: units('1.6'), closing: units('1.1'), source: 'history' }
			}
		};
		expect(monthBalancesInBooks(account)).toEqual({
			'2025-04': { opening: '0', closing: units('1.6'), source: 'history' },
			'2025-06': { opening: units('1.6'), closing: units('1.1'), source: 'history' }
		});
		const own = (await all()).filter((t) => !beforeTakeover([account])(t));
		expect(balancesOf(account, own, '2025-04')?.check).toMatchObject({ status: 'ok', by: 'month' });
	});

	it('the export: one take-over booking against the loan account, nothing from before', async () => {
		await setSetting(store.settings, 'datev', { loanAccounts: { loan: '0730' } });
		const stored = await all();
		const plan = async (/** @type {string} */ month) =>
			planMonth({
				month,
				transactions: await all(),
				accounts: await accounts(),
				receipts: [],
				matches: [],
				classifications: await classifications(),
				withStatements: false
			});
		// Before: the private outflow of February would have been a line.
		const february = await plan('2025-02');
		expect(february.lines).toHaveLength(1);
		const record = { v: 1, file: '', content: '', shape: {}, lines: recordLines(february.lines) };

		const { transaction } = await takeOver();
		const after = await plan('2025-02');
		expect(after.lines).toEqual([]);
		expect(after.beforeTakeovers).toBe(1);
		const { differences } = compareWithRecord({
			record: /** @type {any} */ (record),
			at: '2026-01-10T00:00:00.000Z',
			lines: recordLines(after.lines),
			transactions: await all(),
			accounts: await accounts()
		});
		expect(differences.map((d) => [d.what, d.reason])).toEqual([['removed', 'takeover']]);

		const may = await plan('2025-04');
		const line = may.lines.find((l) => l.tx.id === transaction.id);
		expect(line?.line).toMatchObject({ amountCents: 15000, account: '1195', contra: '0730' });
		expect(may.lines.map((l) => l.tx.bookedOn).every((d) => d >= '2025-04-10')).toBe(true);
		expect(stored.length + 1).toBe((await all()).length);
	});
});

describe('changing and taking back', () => {
	it('taken back: the booking is gone and the account counts from its first booking again', async () => {
		const { transaction } = await takeOver();
		await undoTakeover({ store, accountId: wallet.id });
		expect((await store.transactions.get(transaction.id)).deleted).toBe(true);
		expect(takeoverOf(await store.accounts.get(wallet.id))).toBeNull();
		expect((await all()).filter(beforeTakeover(await accounts()))).toEqual([]);
		expect(balanceGap(await store.accounts.get(wallet.id), await all())?.gap).toBe(0n);
	});

	it('changed: a new booking, the old one deleted', async () => {
		const first = await takeOver();
		const second = await changeTakeover({
			store,
			client,
			accountId: wallet.id,
			at: '2025-04-11T00:00:00.000Z',
			contra: { account: '0880' },
			now
		});
		expect(second.transaction.id).not.toBe(first.transaction.id);
		expect(second.transaction.quantity).toBe(units('1.6'));
		expect((await store.transactions.get(first.transaction.id)).deleted).toBe(true);
		expect((await all()).filter((t) => t.takeover)).toHaveLength(1);
	});

	it('a later import of an older movement shows as a drift, and is not booked silently', async () => {
		await takeOver();
		expect(takeoverDrift(await store.accounts.get(wallet.id), await all())).toBeNull();
		await booking({
			bookedAt: '2023-07-01T10:00:00.000Z',
			quantity: units('0.25'),
			amountCents: 2500
		});
		expect(takeoverDrift(await store.accounts.get(wallet.id), await all())).toEqual({
			booked: units('1.5'),
			held: units('1.75')
		});
	});
});
