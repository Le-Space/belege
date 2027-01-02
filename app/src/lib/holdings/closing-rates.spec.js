import { describe, expect, it } from 'vitest';
import { fetchClosingRates } from './closing-rates.js';
import { localTime, poolDetail, rateDetail } from './rate-text.js';
import { closingPart } from '../export/statement-closing.js';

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
	/** A client that knows these rates, by contract or symbol. @param {Record<string, string | { code: string, message: string }>} rates */
	const priced = (rates) => {
		/** @type {any[]} */
		const asked = [];
		return {
			asked,
			/** @param {string} asset @param {string} date @param {any} [options] */
			async rate(asset, date, options) {
				asked.push([asset, options?.contract ?? null, options?.decimals ?? null]);
				const rate = rates[options?.contract ?? asset];
				if (typeof rate !== 'string')
					throw Object.assign(new Error(rate?.message ?? 'no rate found'), {
						code: rate?.code ?? 'NO_RATE_SOURCE'
					});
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
			[keyB]: { code: 'NO_RATE_SOURCE' }
		});
		expect(c.asked).toEqual([
			['XYZ', null, null],
			['XYZ', B, 0],
			['XYZ', A, 0]
		]);
	});

	it('a contract no source is asked by is never asked by its symbol', async () => {
		const c = priced({ XYZ: '250' });
		const r = await ask(
			c,
			holding([wallet('s', { source: 'solana', tokenContract: 'MadeUpMint1111111111' })]),
			['XYZ@solana:MadeUpMint1111111111']
		);
		expect(Object.values(r)[0]).toMatchObject({ code: 'NO_RATE_SOURCE' });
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
		expect(r[keyA]).not.toHaveProperty('rate');
		expect(r[keyB]).not.toHaveProperty('rate');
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

	it('one coin known by two contracts takes the first one priced, but never past a source not reached', async () => {
		const books = holding([
			wallet('a', { tokenContract: A, sameCoinAs: [keyB] }),
			wallet('b', { tokenContract: B, source: 'base' })
		]);
		expect(await ask(priced({ [A]: '3' }), books, [keyB])).toMatchObject({ [keyB]: { rate: '3' } });
		const down = priced({ [A]: '3', [B]: { code: '', message: 'source unreachable' } });
		expect(await ask(down, books, [keyB])).toMatchObject({
			[keyB]: { error: 'source unreachable' }
		});
	});

	it('says in words why there is no pool rate, and keeps what a source said', async () => {
		const books = holding([wallet('a', { tokenContract: A })]);
		/** @param {string} code @param {string} message */
		const why = async (code, message) =>
			/** @type {any} */ (await ask(priced({ [A]: { code, message } }), books, [keyA]))[keyA].error;
		expect(await why('NO_RATE_POOL_KEY', 'x')).toContain('pnpm setup:alchemy');
		expect(await why('NO_RATE_AT_BLOCK', 'x')).toContain('Uniswap');
		expect(await why('NO_RATE_POOL_UNSTEADY', 'was up to 34.2 % away')).toContain('34.2 %');
		expect(await why('NO_RATE_POOL_UNSTEADY', 'was not there')).not.toContain('{');
		expect(await why('', 'source unreachable')).toBe('source unreachable');
	});
});

describe('where a pool’s closing rate is from', () => {
	/** @type {import('@le-space/rates/closing-rate').ClosingRate} */
	const rate = {
		asset: 'XYZ',
		rate: '0.02',
		basis: 'market',
		source: 'dex',
		at: '2026-12-31T22:59:59Z',
		askedAt: '2026-12-31T22:59:59Z',
		ref: `uniswap-v2:0x${'c3'.repeat(20)}@1000`,
		precision: 'block',
		pool: {
			chain: 'ethereum',
			contract: `0x${'a1'.repeat(20)}`,
			version: 2,
			id: `0x${'c3'.repeat(20)}`,
			block: 1000,
			quote: 'ETH',
			price: '0.00001',
			depth: '10',
			quoteRate: {
				rate: '2000',
				source: 'kraken',
				at: '2026-12-31T22:45:00Z',
				pair: 'ETHEUR',
				precision: 'time'
			},
			compared: [700, 850, 1150, 1300],
			deviation: '1.25'
		}
	};
	const local = (/** @type {string} */ iso) => localTime(iso, 'Europe/Berlin');

	it('names pool, block, the price in ETH and the rate of ETH in the documents', () => {
		expect(poolDetail(rate, local)).toEqual([
			`Uniswap V2 auf Ethereum, Pool 0x${'c3'.repeat(20)}, Block 1000`,
			`Token-Vertrag 0x${'a1'.repeat(20)}`,
			'0,00001 ETH je XYZ × 2.000,00 EUR je ETH (Kraken, Paar ETHEUR, 31.12.2026, 23:45:00)',
			'Derselbe Pool in den Blöcken 700, 850, 1150, 1300: höchstens 1,25 % Abweichung',
			'Tiefe des Pools 10,00 ETH'
		]);
		expect(rateDetail(rate, local).join(' · ')).toContain('Quelle Uniswap-Pool');
		expect(poolDetail({ ...rate, pool: undefined }, local)).toEqual([]);
	});

	it('the year’s statement says it in the note of the rate', () => {
		const closing = closingPart(
			/** @type {any} */ ({
				period: { kind: 'year', from: '2026-01-01', to: '2026-12-31' },
				account: { id: 'a', asset: 'XYZ', decimals: 0 },
				lines: [],
				totals: { quantity: '5', inCents: 0, outCents: 0, netCents: 0 },
				balances: {
					opening: { cents: 0, units: '5', source: 'history' },
					closing: { cents: 0, units: '5', source: 'history' },
					check: null
				},
				closingValuation: {
					cutoff: { date: '2026-12-31', timeZone: 'Europe/Berlin' },
					list: 'BL-2026-12-31',
					row: 1,
					method: 'fifo',
					asset: 'XYZ',
					units: '5',
					decimals: 0,
					rate,
					cents: 10,
					missing: null
				}
			})
		);
		const note = closing.notes.find((n) => n.startsWith('Schlusskurs'));
		expect(note).toContain('Uniswap-Pool, letzter Block bis zum Stichtag');
		expect(note).toContain('Block 1000');
		expect(note).toContain('2.000,00 EUR je ETH');
	});
});
