// A run over books that are settled writes nothing. Each write goes to the
// other own device, which runs in turn: a run that always writes keeps two
// devices busy for ever. Made-up wallets and amounts.
import { beforeEach, describe, expect, it } from 'vitest';

import { memoryCollection } from '../bank/test-support.js';
import { setSetting } from '../store/settings.js';
import { sameValue } from '../same-value.js';
import { receipt, tx } from './fixtures.js';
import { runMatching } from './engine.js';

/** @type {import('./engine.js').MatchingStore} */
let store;
const now = new Date('2026-09-24T12:00:00Z');

beforeEach(() => {
	const names = /** @type {const} */ ([
		'transactions',
		'receipts',
		'matches',
		'questions',
		'settings',
		'accounts',
		'partners',
		'events'
	]);
	store = /** @type {any} */ (
		Object.fromEntries(names.map((name) => [name, memoryCollection(name).collection]))
	);
});

describe('a run over settled books', () => {
	it('writes a linked swap’s value once, not on every run', async () => {
		const at = '2026-03-04T10:20:00Z';
		const out = await store.transactions.put({
			accountId: 'acc-xmr',
			source: 'monero',
			bookedOn: '2026-03-04',
			asset: 'XMR',
			quantity: '-500000000000',
			decimals: 12,
			amountCents: -7500,
			valuation: { rate: '150', currency: 'EUR', source: 'coingecko', at }
		});
		const into = await store.transactions.put({
			accountId: 'acc-btc',
			source: 'bitcoin',
			bookedOn: '2026-03-04',
			asset: 'BTC',
			quantity: '120000',
			decimals: 8,
			amountCents: 7200,
			valuation: { rate: '60000', currency: 'EUR', source: 'coingecko', at }
		});
		await setSetting(store.settings, 'matching', {
			ownSwaps: [[into.id, out.id].sort().join('|')]
		});

		expect((await runMatching({ store, now })).writes).toBeGreaterThan(0);
		expect((await store.transactions.get(out.id))?.valuation.source).toBe('swap');
		const logged = (await store.events?.list())?.length;
		expect((await runMatching({ store, now })).writes).toBe(0);
		expect((await store.events?.list())?.length).toBe(logged);
	});

	it('leaves an open question with its candidates as it is', async () => {
		// Two payments fit one receipt: a question with candidates.
		const paid = { amountCents: -1234, counterparty: 'Wolkenfabrik Hosting GmbH' };
		for (let i = 0; i < 2; i++) {
			const booking = /** @type {any} */ (tx({ ...paid, bookedOn: '2026-09-01' }));
			delete booking.id;
			await store.transactions.put(booking);
		}
		const invoice = /** @type {any} */ (
			receipt({
				vendor: 'Wolkenfabrik Hosting GmbH',
				invoice_date: '2026-09-01',
				gross: 12.34
			})
		);
		delete invoice.id;
		await store.receipts.put(invoice);
		await runMatching({ store, now });
		const open = await store.questions.list({ where: (q) => q.state === 'open' });
		expect(open.some((q) => q.candidates.length > 0)).toBe(true);
		expect((await runMatching({ store, now })).writes).toBe(0);
	});
});

describe('sameValue', () => {
	it('takes no notice of the keys’ order, but of a list’s', () => {
		expect(sameValue({ a: 1, b: { c: 2, d: 3 } }, { b: { d: 3, c: 2 }, a: 1 })).toBe(true);
		expect(sameValue(undefined, null)).toBe(true);
		expect(sameValue([1, 2], [2, 1])).toBe(false);
		expect(sameValue({ a: 1 }, { a: 2 })).toBe(false);
	});
});
