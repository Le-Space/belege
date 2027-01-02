// The closing rates of the crypto holdings at a balance-sheet date (#1193):
// asked through the bridge, which asks the rate sources it already uses
// (Kraken, CoinGecko, the ECB) – no new host. The rate package decides what
// to ask: a rate set by hand (with its reason) asks nobody, a stablecoin is
// 1 USD at the ECB's rate of the date, anything else the market price at the
// cut-off minute, and the currency of a bank account in another currency
// than the euro (#1222) the ECB reference rate of the date.
//
// An asset is asked for by its coin (coins.js): two tokens of one symbol are
// two, each with a rate of its own. A token known by its contract only is
// asked by it, with its decimals, so that its Uniswap pool at the cut-off counts
// where no market prices it – never by the symbol it claims. What is set for a symbol – a
// rate by hand from before the coins were told apart, a stablecoin – is the
// listed asset's; it counts for an unlisted token only where no other coin of
// that symbol is held at the date.
//
// While the network is paused nothing is asked: the rates set by hand stand,
// the others are missing and say why.

import { closingRates, USD_PEGGED } from '@le-space/rates/closing-rate';
import { coinOf, cutoffAt, holdingsAt } from '@le-space/holdings';
import { t } from '../i18n/index.js';
import { isEvmContract } from '../wallets/fake-tokens.js';
import { coinsOf, movementsOf } from './books.js';
import { foreignCurrencies } from './foreign.js';

/** @typedef {Record<string, any>} Rec */
/** @typedef {import('@le-space/rates/closing-rate').ClosingRate} ClosingRate */
/** @typedef {{ error: string, code?: string }} NoRate */
/** @typedef {{ transactions: Rec[], accounts: Rec[], classifications: Record<string, any> }} Books */

/**
 * The coins the bookings hold at a cut-off.
 *
 * @param {Books} books
 * @param {{ date: string, time?: string, timeZone?: string }} cutoff
 */
function heldAt(books, { date, time, timeZone }) {
	const { pools } = holdingsAt({
		movements: movementsOf(books),
		cutoff: cutoffAt({ date, time, timeZone })
	});
	return pools.filter((p) => BigInt(p.units) > 0n).map(coinOf);
}

/**
 * Why there is no closing rate, in words, for what the rate package names
 * (rates.js NO_RATE); anything else as the source said it.
 *
 * @param {NoRate} r
 * @returns {NoRate}
 */
function explained(r) {
	const away = /up to (\d+(?:\.\d+)?) %/.exec(r.error)?.[1];
	/** @type {Record<string, string>} */
	const words = {
		NO_RATE_SOURCE: t('bestaende.noRate.source'),
		NO_RATE_AT_BLOCK: t('bestaende.noRate.pool'),
		NO_RATE_POOL_KEY: t('bestaende.noRate.key'),
		NO_RATE_POOL_UNSTEADY: away
			? t('bestaende.noRate.unsteady', { percent: away })
			: t('bestaende.noRate.fleeting')
	};
	return r.code && Object.hasOwn(words, r.code) ? { ...r, error: words[r.code] } : r;
}

/** Every source was asked and none has it (rates.js NO_RATE): another of the coin's contracts may. */
const UNKNOWN = ['NO_RATE_SOURCE', 'NO_RATE_AT_BLOCK'];

/**
 * @param {object} p
 * @param {{ rate: (asset: string, date: string, options?: Rec) => Promise<Rec> } | null} p.client
 *   the bridge's client; null when there is none
 * @param {boolean} p.paused the network pause
 * @param {string[]} p.assets by coin (coins.js): the symbol, or an unlisted token's key
 * @param {{ date: string, instant: string, time?: string, timeZone?: string }} p.cutoff
 * @param {Record<string, { rate: string, reason: string }>} [p.manual] rates set by hand, by coin
 * @param {readonly string[]} [p.pegged] assets valued as 1 USD
 * @param {Books} [p.books] for what each coin is, and the currencies of
 *   bank accounts in another currency (valued at the reference rate, § 256a HGB)
 * @returns {Promise<Record<string, ClosingRate | NoRate>>} by coin
 */
export async function fetchClosingRates({
	client,
	paused,
	assets,
	cutoff,
	manual = {},
	pegged = USD_PEGGED,
	books = { transactions: [], accounts: [], classifications: {} }
}) {
	const blocked = paused ? 'paused' : client ? null : 'no-bridge';
	/** @type {(asset: string, date: string, options?: Rec) => Promise<Rec>} */
	const rate = blocked
		? async () => {
				throw new Error(blocked);
			}
		: (asset, date, options) => /** @type {any} */ (client).rate(asset, date, options);
	const reference = foreignCurrencies(books.accounts);
	const coins = coinsOf(books);
	/** @type {string[] | null} */
	let held = null;
	/** Whether what is set for a coin's symbol is meant for it. @param {import('./coins.js').Coin} c */
	const bySymbol = (c) => {
		if (c.listed) return true;
		held ??= heldAt(books, cutoff);
		return !held.some((k) => k !== c.key && coins.coin(k).symbol === c.symbol);
	};
	/** @param {import('./coins.js').Coin} c */
	const manualOf = (c) => {
		const own = [c.key, ...c.tokens.map((t) => t.key)].find((k) => Object.hasOwn(manual, k));
		if (own !== undefined) return manual[own];
		return Object.hasOwn(manual, c.symbol) && bySymbol(c) ? manual[c.symbol] : null;
	};

	/** @type {Record<string, ClosingRate | NoRate>} */
	const out = {};
	for (const key of [...new Set(assets)].sort()) {
		const c = coins.coin(key);
		const byHand = manualOf(c);
		/** @param {{ contract: string, chain: string, decimals?: number }} [token] */
		const ask = async (token) =>
			(
				await closingRates(rate, {
					assets: [c.symbol],
					cutoff,
					manual: byHand ? { [c.symbol]: byHand } : {},
					pegged: pegged.includes(c.symbol) && bySymbol(c) ? pegged : [],
					reference: c.listed ? reference : [],
					tokens: token ? { [c.symbol]: token } : {}
				})
			)[c.symbol];
		const tokens = c.tokens.filter((t) => isEvmContract(t.contract));
		const settled = blocked || byHand || (pegged.includes(c.symbol) && bySymbol(c));
		/** @type {ClosingRate | NoRate} */
		let r =
			c.listed || settled
				? await ask()
				: { error: `no rate source for ${c.symbol}`, code: 'NO_RATE_SOURCE' };
		// A coin known by several contracts: the first one priced. A source that was not reached is
		// no answer, and another contract's rate does not stand in for it.
		for (const { contract, chain, decimals } of settled ? [] : tokens) {
			if (!('error' in r) || !UNKNOWN.includes(r.code ?? '')) break;
			r = await ask({ contract, chain, ...(Number.isInteger(decimals) ? { decimals } : {}) });
		}
		out[key] = 'error' in r ? explained(r) : r;
	}
	return out;
}
