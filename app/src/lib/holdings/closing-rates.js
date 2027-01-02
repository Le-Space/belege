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
// asked by it, never by the symbol it claims. What is set for a symbol – a
// rate by hand from before the coins were told apart, a stablecoin – is the
// listed asset's; it counts for an unlisted token only where no other coin of
// that symbol is held at the date.
//
// While the network is paused nothing is asked: the rates set by hand stand,
// the others are missing and say why.

import { closingRates, USD_PEGGED } from '@le-space/rates/closing-rate';
import { coinOf, cutoffAt, holdingsAt } from '@le-space/holdings';
import { isEvmContract } from '../wallets/fake-tokens.js';
import { coinsOf, movementsOf } from './books.js';
import { foreignCurrencies } from './foreign.js';

/** @typedef {Record<string, any>} Rec */
/** @typedef {import('@le-space/rates/closing-rate').ClosingRate} ClosingRate */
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
 * @returns {Promise<Record<string, ClosingRate | { error: string }>>} by coin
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

	/** @type {Record<string, ClosingRate | { error: string }>} */
	const out = {};
	for (const key of [...new Set(assets)].sort()) {
		const c = coins.coin(key);
		const byHand = manualOf(c);
		/** @param {{ contract: string, chain: string }} [token] */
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
		/** @type {ClosingRate | { error: string }} */
		let r =
			c.listed || settled
				? await ask()
				: { error: `no rate source for ${c.symbol} by its contract` };
		// A coin known by several contracts: the first one a source prices.
		for (const t of settled ? [] : tokens) {
			if (!('error' in r)) break;
			r = await ask({ contract: t.contract, chain: t.chain });
		}
		out[key] = r;
	}
	return out;
}
