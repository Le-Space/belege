import { describe, expect, it } from 'vitest';
import { fetchClosingRates } from './closing-rates.js';

const cutoff = { date: '2026-12-31', instant: '2026-12-31T22:59:59Z', timeZone: 'Europe/Berlin' };

function client() {
	/** @type {any[]} */
	const asked = [];
	return {
		asked,
		/** @param {string} asset @param {string} date @param {any} [options] */
		async rate(asset, date, options) {
			asked.push([asset, date, options ?? null]);
			if (asset === 'USD') return { rate: '0.85', source: 'ecb', at: '2026-12-31T00:00:00Z' };
			return { rate: '3.21', source: 'kraken', at: '2026-12-31T22:45:00Z', precision: 'time' };
		}
	};
}

describe('closing rates through the bridge', () => {
	it('asks the market at the cut-off minute and values a stablecoin at 1 USD', async () => {
		const c = client();
		const r = await fetchClosingRates({
			client: c,
			paused: false,
			assets: ['FIL', 'USDC'],
			cutoff
		});
		expect(c.asked).toEqual([
			['FIL', '2026-12-31', { at: '2026-12-31T22:59:00.000Z', prefer: 'kraken' }],
			['USD', '2026-12-31', null]
		]);
		expect(r.FIL).toMatchObject({ rate: '3.21', basis: 'market', source: 'kraken' });
		expect(r.USDC).toMatchObject({ rate: '0.85', basis: 'peg', source: 'ecb' });
	});

	it('asks nobody while the network is paused; a rate set by hand still stands', async () => {
		const c = client();
		const r = await fetchClosingRates({
			client: c,
			paused: true,
			assets: ['FIL', 'USDC'],
			cutoff,
			manual: { FIL: { rate: '3', reason: 'made-up figure' } }
		});
		expect(c.asked).toEqual([]);
		expect(r.FIL).toMatchObject({ rate: '3', basis: 'manual', reason: 'made-up figure' });
		expect(r.USDC).toEqual({ error: 'paused' });
	});

	it('without a bridge, says so', async () => {
		const r = await fetchClosingRates({ client: null, paused: false, assets: ['FIL'], cutoff });
		expect(r.FIL).toEqual({ error: 'no-bridge' });
	});

	const A = `0x${'a1'.repeat(20)}`;
	const B = `0x${'b2'.repeat(20)}`;
	/** @param {string} id @param {Record<string, any>} [more] */
	const wallet = (id, more = {}) => ({
		id,
		kind: 'wallet',
		source: 'ethereum',
		asset: 'XYZ',
		decimals: 0,
		...more
	});
	const kraken = { id: 'k', kind: 'exchange', source: 'kraken', asset: 'XYZ', decimals: 0 };
	/** One unit in on each account. @param {any[]} accounts @param {string} [day] */
	const holding = (accounts, day = '2026-05-01') => ({
		accounts,
		transactions: accounts.map((a) => ({
			id: `tx-${a.id}`,
			accountId: a.id,
			asset: a.asset,
			decimals: 0,
			quantity: '1',
			amountCents: 100,
			bookedOn: day
		})),
		classifications: {}
	});
	/** A client that knows these rates, by contract or symbol. @param {Record<string, string>} rates */
	const priced = (rates) => {
		/** @type {any[]} */
		const asked = [];
		return {
			asked,
			/** @param {string} asset @param {string} date @param {any} [options] */
			async rate(asset, date, options) {
				asked.push([asset, options?.contract ?? null, options?.chain ?? null]);
				const rate = rates[options?.contract ?? asset];
				if (!rate) throw new Error('no rate found');
				return { rate, source: 'coingecko', at: date };
			}
		};
	};
	const keyA = `XYZ@ethereum:${A}`;
	const keyB = `XYZ@base:${B}`;
	/** @param {any} c @param {any} books @param {string[]} assets @param {any} [more] */
	const ask = (c, books, assets, more = {}) =>
		fetchClosingRates({ client: c, paused: false, assets, cutoff, books, ...more });

	it('each of two tokens of one symbol is asked by its own contract, the listed one by the symbol', async () => {
		const books = holding([
			wallet('a', { tokenContract: A.toUpperCase().replace('0X', '0x') }),
			wallet('b', { tokenContract: B, source: 'base' }),
			kraken
		]);
		const c = priced({ [A]: '0.02', XYZ: '250' });
		const r = await ask(c, books, [keyA, keyB, 'XYZ']);
		expect(r).toMatchObject({
			XYZ: { rate: '250', asset: 'XYZ' },
			[keyA]: { rate: '0.02', asset: 'XYZ' },
			// Nobody prices it: it gets none of the others' rates.
			[keyB]: { error: 'no rate found' }
		});
		expect(c.asked).toEqual([
			['XYZ', null, null],
			['XYZ', B, 'base'],
			['XYZ', A, 'ethereum']
		]);
	});

	it('a contract no source is asked by is never asked by its symbol', async () => {
		const c = priced({ XYZ: '250' });
		const r = await ask(
			c,
			holding([wallet('s', { source: 'solana', tokenContract: 'MadeUpMint1111111111' })]),
			['XYZ@solana:MadeUpMint1111111111']
		);
		expect(Object.values(r)[0]).toHaveProperty('error');
		expect(c.asked).toEqual([]);
	});

	it('a rate by hand for the symbol is the listed asset’s where a token of its symbol is held too', async () => {
		const manual = { XYZ: { rate: '3', reason: 'made-up figure' } };
		const c = priced({ [A]: '0.02' });
		const both = holding([wallet('a', { tokenContract: A }), kraken]);
		expect(await ask(c, both, ['XYZ', keyA], { manual })).toMatchObject({
			XYZ: { rate: '3', basis: 'manual' },
			[keyA]: { rate: '0.02', basis: 'market' }
		});
		// Two tokens and no listed asset: it is neither's.
		const tokens = holding([
			wallet('a', { tokenContract: A }),
			wallet('b', { tokenContract: B, source: 'base' })
		]);
		const r = await ask(priced({}), tokens, [keyA, keyB], { manual });
		expect(r[keyA]).toEqual({ error: 'no rate found' });
		expect(r[keyB]).toEqual({ error: 'no rate found' });
		// A rate set for the token itself is its own.
		const own = { ...manual, [keyA]: { rate: '7', reason: 'made-up figure' } };
		expect(await ask(priced({}), tokens, [keyA], { manual: own })).toMatchObject({
			[keyA]: { rate: '7', basis: 'manual' }
		});
	});

	it('a rate by hand or a peg for the symbol stays a token’s that is the only one held', async () => {
		const books = holding([wallet('a', { tokenContract: A })]);
		// Another of its symbol came after the date: that changes nothing at the date.
		const later = holding([wallet('b', { tokenContract: B })], '2027-01-05');
		const all = {
			accounts: [...books.accounts, ...later.accounts],
			transactions: [...books.transactions, ...later.transactions],
			classifications: {}
		};
		for (const b of [books, all]) {
			expect(
				await ask(priced({}), b, [keyA], {
					manual: { XYZ: { rate: '3', reason: 'made-up figure' } }
				})
			).toMatchObject({ [keyA]: { rate: '3', basis: 'manual' } });
			expect(await ask(priced({ USD: '0.85' }), b, [keyA], { pegged: ['XYZ'] })).toMatchObject({
				[keyA]: { rate: '0.85', basis: 'peg' }
			});
		}
	});
});
