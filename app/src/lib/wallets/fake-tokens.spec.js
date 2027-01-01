// A token a person marked as fake: by chain and contract, never by symbol;
// undone without a trace; suggested, never decided. All made up.
import { describe, expect, it } from 'vitest';

import { memoryCollection } from '../bank/test-support.js';
import { flowOf } from '../dashboard/totals.js';
import { movementsOf, withoutFakeAccounts } from '../holdings/books.js';
import { markFakeToken, unmarkFakeToken } from '../matching/actions.js';
import { classifyTransaction, cleanMatchingSettings } from '../matching/classify.js';
import { buildMatchingContext } from '../matching/context.js';
import { getSetting } from '../store/settings.js';
import { contractOf, looksUnasked, markEffect, markableToken, tokenKey } from './fake-tokens.js';

const FAKE = `0x${'fa'.repeat(20)}`;
const REAL = `0x${'ab'.repeat(20)}`;
const KEY = `base:${FAKE}`;
const account = {
	id: 'acc',
	source: 'base',
	kind: 'wallet',
	asset: 'FAKE',
	decimals: 18,
	walletAddress: `0x${'1'.repeat(40)}`,
	tokenContract: FAKE
};
/** @param {Record<string, any>} [over] @returns {Record<string, any>} */
const incoming = (over = {}) => ({
	id: 'in',
	accountId: 'acc',
	source: 'base',
	movement: 'transfer',
	bookedOn: '2026-10-05',
	asset: 'FAKE',
	quantity: '500',
	decimals: 18,
	amountCents: 0,
	currency: 'EUR',
	rateMissing: { reason: 'no rate source for FAKE' },
	unlistedToken: { contract: FAKE, block: 7 },
	...over
});

/** @param {Record<string, any>[]} transactions @param {any} settings */
async function classify(transactions, settings) {
	const ctx = await buildMatchingContext({ accounts: [account], transactions, settings });
	return transactions.map((t) => classifyTransaction(t, ctx));
}

describe('which token', () => {
	it('an EVM contract in any case, another chain’s as it is; nonsense is none', () => {
		expect(tokenKey('base', FAKE.toUpperCase().replace('0X', '0x'))).toBe(KEY);
		expect(tokenKey('solana', 'MadeUpMint111')).toBe('solana:MadeUpMint111');
		expect(tokenKey('nowhere', FAKE)).toBeNull();
		expect(tokenKey('base', '')).toBeNull();
		expect(cleanMatchingSettings({ fakeTokens: [KEY, KEY, 'x', null] }).fakeTokens).toEqual([KEY]);
	});

	it('a booking from before: the contract its id names, else its account’s', () => {
		const old = incoming({ unlistedToken: undefined });
		expect(contractOf({ ...old, sourceId: `0x1:erc20:${REAL}:a:b:1:0` }, account)).toBe(REAL);
		expect(contractOf({ ...old, sourceId: '0x1:log:4' }, account)).toBe(FAKE);
		expect(contractOf({ ...old, asset: 'ETH' }, account)).toBeNull();
	});

	it('neither a fee nor a leg of a swap can be marked', () => {
		expect(markableToken(incoming(), account)).toBe(KEY);
		expect(markableToken(incoming({ movement: 'fee' }), account)).toBeNull();
		expect(markableToken(incoming({ movement: 'trade' }), account)).toBeNull();
	});
});

describe('the mark', () => {
	it('makes its transfers token-spam, not those of the same symbol; the undo restores them', async () => {
		const store = /** @type {any} */ ({
			settings: memoryCollection('settings').collection,
			events: memoryCollection('events').collection
		});
		const same = incoming({ id: 'other', unlistedToken: { contract: REAL, block: 8 } });
		const list = [incoming(), same, incoming({ id: 'leg', movement: 'trade' })];
		const before = await classify(list, null);
		await markFakeToken(store, KEY, 'in');
		const marked = await classify(list, await getSetting(store.settings, 'matching'));
		expect(marked[0]).toEqual({ kind: 'token-spam', via: 'manual' });
		expect(marked.slice(1)).toEqual(before.slice(1));
		await unmarkFakeToken(store, KEY, { id: 'in', asset: 'FAKE' });
		expect(await classify(list, await getSetting(store.settings, 'matching'))).toEqual(before);
		const actions = (await store.events.list()).map((/** @type {any} */ e) => e.action).sort();
		expect(actions).toEqual(['fake-token', 'fake-token-undo']);
	});

	it('keeps it out of the holdings, their accounts and the sums of Home', () => {
		const spam = { in: { kind: 'token-spam', via: 'manual' } };
		const books = { transactions: [incoming()], accounts: [account] };
		expect(movementsOf({ ...books, classifications: {} })).toHaveLength(1);
		expect(movementsOf({ ...books, classifications: spam })).toEqual([]);
		expect(withoutFakeAccounts([account], books.transactions, {})).toEqual([account]);
		expect(withoutFakeAccounts([account], books.transactions, spam)).toEqual([]);
		// An account without bookings, or with a real one, stays.
		expect(withoutFakeAccounts([account], [], spam)).toEqual([account]);
		expect(
			withoutFakeAccounts([account], [incoming(), incoming({ id: 'real' })], spam)
		).toHaveLength(1);
		expect(flowOf(incoming(), undefined)?.bucket).toBe('unpriced');
		expect(flowOf(incoming(), spam.in)).toBeNull();
	});

	it('says how many bookings it touches, and in which exported months', () => {
		const effect = markEffect(KEY, {
			accounts: [account],
			transactions: [
				incoming(),
				incoming({ id: 'b', bookedOn: '2026-11-02' }),
				incoming({ id: 'c', deleted: true }),
				incoming({ id: 'd', bookedOn: '2026-12-02', unlistedToken: { contract: REAL } })
			],
			events: [
				{ kind: 'export', month: '2026-10' },
				{ kind: 'export', month: '2026-12' },
				{ kind: 'matching', month: '2026-11' }
			]
		});
		expect(effect).toEqual({ bookings: 2, exportedMonths: ['2026-10'] });
	});
});

describe('the suggestion', () => {
	it('an unlisted token that came in, without a rate, that nothing explains; it decides nothing', async () => {
		expect(looksUnasked(incoming(), { account })).toBe(true);
		expect(await classify([incoming()], null)).toEqual([null]);
		for (const known of [
			{ quantity: '-500' },
			{ rateMissing: null },
			{ receiptId: 'r' },
			{ booking: { confirmedAt: '2026-10-06' } },
			{ movement: 'trade' },
			{ noReceipt: { reason: 'x' } }
		]) {
			expect(looksUnasked(incoming(known), { account })).toBe(false);
		}
		expect(looksUnasked(incoming(), { account, classified: true })).toBe(false);
	});
});
