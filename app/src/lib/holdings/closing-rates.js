// The closing rates of the crypto holdings at a balance-sheet date (#1193):
// asked through the bridge, which asks the rate sources it already uses
// (Kraken, CoinGecko, the ECB) – no new host. The rate package decides what
// to ask: a rate set by hand (with its reason) asks nobody, a stablecoin is
// 1 USD at the ECB's rate of the date, anything else the market price at the
// cut-off minute, and the currency of a bank account in another currency
// than the euro (#1222) the ECB reference rate of the date.
//
// While the network is paused nothing is asked: the rates set by hand stand,
// the others are missing and say why.

import { closingRates, USD_PEGGED } from '@le-space/rates/closing-rate';
import { walletChain } from '../wallets/chains.js';
import { foreignCurrencies } from './foreign.js';

/** @typedef {Record<string, any>} Rec */

/**
 * The tokens among the accounts that are known by their contract only:
 * their rate is asked by the contract, never by the symbol they claim.
 *
 * @param {Rec[]} accounts
 * @returns {Record<string, { contract: string, chain: string }>}
 */
export function tokensOf(accounts) {
	/** @type {Record<string, { contract: string, chain: string }>} */
	const out = {};
	for (const a of accounts) {
		if (a.deleted || !a.asset || typeof a.tokenContract !== 'string') continue;
		const chain = a.kind === 'wallet' ? walletChain(a.source) : null;
		if (chain && /^0x[0-9a-fA-F]{40}$/.test(a.tokenContract)) {
			out[a.asset] ??= { contract: a.tokenContract.toLowerCase(), chain: chain.id };
		}
	}
	return out;
}

/**
 * @param {object} p
 * @param {{ rate: (asset: string, date: string, options?: Rec) => Promise<Rec> } | null} p.client
 *   the bridge's client; null when there is none
 * @param {boolean} p.paused the network pause
 * @param {string[]} p.assets
 * @param {{ date: string, instant: string, timeZone?: string }} p.cutoff
 * @param {Record<string, { rate: string, reason: string }>} [p.manual] rates set by hand, by asset
 * @param {readonly string[]} [p.pegged] assets valued as 1 USD
 * @param {Rec[]} [p.accounts] for tokens known by their contract, and the currencies of
 *   bank accounts in another currency (valued at the reference rate, § 256a HGB)
 * @returns {Promise<Record<string, import('@le-space/rates/closing-rate').ClosingRate | { error: string }>>}
 */
export async function fetchClosingRates({
	client,
	paused,
	assets,
	cutoff,
	manual = {},
	pegged = USD_PEGGED,
	accounts = []
}) {
	const blocked = paused ? 'paused' : client ? null : 'no-bridge';
	/** @type {(asset: string, date: string, options?: Rec) => Promise<Rec>} */
	const rate = blocked
		? async () => {
				throw new Error(blocked);
			}
		: (asset, date, options) => /** @type {any} */ (client).rate(asset, date, options);
	return closingRates(rate, {
		assets,
		cutoff,
		manual,
		pegged,
		reference: foreignCurrencies(accounts),
		tokens: tokensOf(accounts)
	});
}
