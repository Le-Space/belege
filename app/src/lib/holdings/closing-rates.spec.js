import { describe, expect, it } from 'vitest';
import { fetchClosingRates, tokensOf } from './closing-rates.js';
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
	/** @param {string} id @param {Record<string, any>} more */
	const wallet = (id, more) => ({
		id,
		kind: 'wallet',
		source: 'ethereum',
		asset: 'XYZ',
		decimals: 18,
		...more
	});
	/** An inflow of one unit on an account. @param {string} accountId @param {Record<string, any>} [more] */
	const inflow = (accountId, more = {}) => ({
		id: `tx-${accountId}-${more.bookedOn ?? ''}`,
		accountId,
		asset: 'XYZ',
		decimals: 18,
		quantity: '1000000000000000000',
		amountCents: 100,
		bookedOn: '2026-05-01',
		...more
	});
	/** A client whose tokens have the rates given, by contract or symbol. @param {Record<string, string | { code: string, message: string }>} rates */
	const priced = (rates) => {
		/** @type {any[]} */
		const asked = [];
		return {
			asked,
			/** @param {string} asset @param {string} date @param {any} [options] */
			async rate(asset, date, options) {
				asked.push(options);
				const r = rates[options?.contract ?? asset];
				if (typeof r !== 'string')
					throw Object.assign(new Error(r?.message ?? `no rate source for ${asset}`), {
						code: r?.code
					});
				return { rate: r, source: 'coingecko', at: '2026-12-31T23:00:00Z', precision: 'time' };
			}
		};
	};
	/** @param {any} c @param {any[]} accounts @param {any[]} transactions @param {any} [more] */
	const fetched = async (c, accounts, transactions, more = {}) =>
		(
			await fetchClosingRates({
				client: c,
				paused: false,
				assets: ['XYZ'],
				cutoff,
				books: { accounts, transactions, classifications: more.classifications ?? {} },
				...(more.manual ? { manual: more.manual } : {})
			})
		).XYZ;

	it('a token known by its contract is asked by its contract, with its decimals', async () => {
		const accounts = [wallet('a', { tokenContract: A.toUpperCase().replace('0X', '0x') })];
		expect(tokensOf(accounts)).toEqual({
			XYZ: [
				{
					key: `ethereum:${A}`,
					label: 'Ethereum 0xa1a1…a1a1',
					by: { contract: A, chain: 'ethereum', decimals: 18 }
				}
			]
		});
		const c = priced({ [A]: '0.02' });
		expect(await fetched(c, accounts, [inflow('a')])).toMatchObject({ rate: '0.02' });
		expect(c.asked).toEqual([
			{
				at: '2026-12-31T22:59:59Z',
				prefer: 'kraken',
				contract: A,
				chain: 'ethereum',
				decimals: 18,
				closing: true
			}
		]);
	});

	it('two tokens of one symbol: no rate of one for the other', async () => {
		const accounts = [
			wallet('a', { tokenContract: A }),
			wallet('b', { tokenContract: B, source: 'base' })
		];
		const both = [inflow('a'), inflow('b')];
		const r = /** @type {any} */ (await fetched(priced({ [A]: '0.02', [B]: '7' }), accounts, both));
		expect(r.rate).toBeUndefined();
		expect(r.error).toContain('Ethereum 0xa1a1…a1a1, Base 0xb2b2…b2b2');
		// Nor where one of them has none.
		expect(await fetched(priced({ [A]: '0.02' }), accounts, both)).not.toHaveProperty('rate');
		// One coin on two chains has one rate.
		expect(await fetched(priced({ [A]: '3', [B]: '3' }), accounts, both)).toMatchObject({
			rate: '3'
		});
		// By hand stands for all, and asks nobody.
		const c = priced({});
		expect(
			await fetched(c, accounts, both, { manual: { XYZ: { rate: '1', reason: 'made up' } } })
		).toMatchObject({ rate: '1', basis: 'manual' });
		expect(c.asked).toEqual([]);
	});

	it('a listed asset is not valued by a token that claims its symbol', async () => {
		const accounts = [
			wallet('fake', { tokenContract: A }),
			{ id: 'real', kind: 'exchange', source: 'kraken', asset: 'XYZ', decimals: 10 }
		];
		const both = [inflow('fake'), inflow('real', { decimals: 10, quantity: '10000000000' })];
		const c = priced({ [A]: '0.001', XYZ: '250' });
		expect(await fetched(c, accounts, both)).not.toHaveProperty('rate');
		// Marked as fake, it is no holding, and the listed one has its own rate.
		expect(
			await fetched(c, accounts, both, {
				classifications: { [both[0].id]: { kind: 'token-spam' } }
			})
		).toMatchObject({ rate: '250' });
	});

	it('a token that came after the cut-off does not count at it', async () => {
		const accounts = [
			wallet('a', { tokenContract: A }),
			wallet('later', { tokenContract: B, balance: '1' })
		];
		expect(
			await fetched(priced({ [A]: '0.02', [B]: '7' }), accounts, [
				inflow('a'),
				inflow('later', { bookedOn: '2027-01-01' })
			])
		).toMatchObject({ rate: '0.02' });
	});

	it('a contract no source is asked by is never asked by its symbol', async () => {
		const c = priced({ XYZ: '250' });
		const accounts = [wallet('s', { source: 'solana', tokenContract: 'MadeUpMint1111111111' })];
		expect(await fetched(c, accounts, [inflow('s')])).toMatchObject({ code: 'NO_RATE_SOURCE' });
		expect(c.asked).toEqual([]);
	});

	it('says in words why there is no pool rate, and keeps what a source said', async () => {
		const accounts = [wallet('a', { tokenContract: A })];
		/** @param {string} code @param {string} message */
		const why = async (code, message) =>
			/** @type {any} */ (
				await fetched(priced({ [A]: { code, message } }), accounts, [inflow('a')])
			).error;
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
