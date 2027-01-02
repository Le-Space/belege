// The closing rates of the crypto holdings at a balance-sheet date (#1193):
// asked through the bridge, which asks the rate sources it already uses
// (Kraken, CoinGecko, the ECB) – no new host. The rate package decides what
// to ask: a rate set by hand (with its reason) asks nobody, a stablecoin is
// 1 USD at the ECB's rate of the date, anything else the market price at the
// cut-off minute, and the currency of a bank account in another currency
// than the euro (#1222) the ECB reference rate of the date.
//
// A token's rate is asked by its contract, with its decimals, so that its
// Uniswap pool at the cut-off counts where no market prices it. Two accounts
// may hold different tokens under one symbol: then no rate is taken from
// either unless both have the same one (`rateOfAll`).
//
// While the network is paused nothing is asked: the rates set by hand stand,
// the others are missing and say why.

import { closingRates, USD_PEGGED } from '@le-space/rates/closing-rate';
import { cutoffAt, holdingsAt } from '@le-space/holdings';
import { t } from '../i18n/index.js';
import { walletChain } from '../wallets/chains.js';
import { isCryptoAccount, movementsOf, withoutFakeAccounts } from './books.js';
import { foreignCurrencies } from './foreign.js';

/** @typedef {Record<string, any>} Rec */
/** @typedef {import('@le-space/rates/closing-rate').ClosingRate} ClosingRate */
/** @typedef {{ error: string, code?: string }} NoRate */
/** @typedef {{ transactions: Rec[], accounts: Rec[], classifications: Record<string, any> }} Books */

/**
 * @typedef {object} Token what an account's asset is, for its rate
 * @property {string} key one per token: chain and contract; `symbol` for an asset known by its symbol
 * @property {string} label for a message: `Ethereum 0x1234…abcd`, or the symbol
 * @property {{ contract: string, chain: string, decimals?: number }} [by] asked by its contract
 * @property {true} [unasked] a contract no source is asked by (not an EVM one): never by its symbol
 */

/** `0x1234…abcd` @param {string} c */
const short = (c) => (c.length > 14 ? `${c.slice(0, 6)}…${c.slice(-4)}` : c);

/** @param {Rec} account @returns {Token} */
function tokenOf(account) {
	const contract = typeof account.tokenContract === 'string' ? account.tokenContract : '';
	if (!contract) return { key: 'symbol', label: String(account.asset) };
	const chain = account.kind === 'wallet' ? walletChain(account.source) : null;
	const evm = chain !== null && /^0x[0-9a-fA-F]{40}$/.test(contract);
	const named = evm ? contract.toLowerCase() : contract;
	return {
		key: `${chain?.id ?? account.source}:${named}`,
		label: `${chain?.shortName ?? account.source} ${short(named)}`,
		...(evm
			? {
					by: {
						contract: named,
						chain: chain.id,
						...(Number.isInteger(account.decimals) ? { decimals: account.decimals } : {})
					}
				}
			: { unasked: /** @type {const} */ (true) })
	};
}

/**
 * The tokens behind each asset of the accounts: a token known by its contract
 * is asked by it, never by the symbol it claims, and two tokens of one symbol
 * are two.
 *
 * @param {Rec[]} accounts
 * @returns {Record<string, Token[]>}
 */
export function tokensOf(accounts) {
	/** @type {Record<string, Token[]>} */
	const out = {};
	for (const a of accounts) {
		if (!isCryptoAccount(a)) continue;
		const token = tokenOf(a);
		const known = (out[a.asset] ??= []);
		if (!known.some((k) => k.key === token.key)) known.push(token);
	}
	return out;
}

/**
 * The accounts whose token counts at a cut-off: not one that only ever held a
 * fake token, nor one that held nothing then – by its bookings, or without any
 * by the balance its source reports.
 *
 * @param {Books} books
 * @param {{ date: string, time?: string, timeZone?: string }} cutoff
 */
function accountsHolding(books, cutoff) {
	const movements = movementsOf(books);
	const booked = new Set(movements.map((m) => m.account));
	const held = new Set(
		holdingsAt({ movements, cutoff: cutoffAt(cutoff) })
			.rows.filter((r) => BigInt(r.units) !== 0n)
			.map((r) => r.account)
	);
	return withoutFakeAccounts(books.accounts, books.transactions, books.classifications).filter(
		(a) => {
			const id = String(a.id);
			return booked.has(id) ? held.has(id) : Number(a.balance ?? 0) !== 0;
		}
	);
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

/**
 * @param {object} p
 * @param {{ rate: (asset: string, date: string, options?: Rec) => Promise<Rec> } | null} p.client
 *   the bridge's client; null when there is none
 * @param {boolean} p.paused the network pause
 * @param {string[]} p.assets
 * @param {{ date: string, instant: string, time?: string, timeZone?: string }} p.cutoff
 * @param {Record<string, { rate: string, reason: string }>} [p.manual] rates set by hand, by asset
 * @param {readonly string[]} [p.pegged] assets valued as 1 USD
 * @param {Books} [p.books] for tokens known by their contract, and the currencies of
 *   bank accounts in another currency (valued at the reference rate, § 256a HGB)
 * @returns {Promise<Record<string, ClosingRate | NoRate>>}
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
	/** @param {string[]} of @param {Record<string, NonNullable<Token['by']>>} [tokens] */
	const ask = (of, tokens) =>
		closingRates(rate, { assets: of, cutoff, manual, pegged, reference, tokens });

	const all = tokensOf(books.accounts);
	const settled = (/** @type {string} */ a) =>
		Object.hasOwn(manual, a) || pegged.includes(a) || reference.includes(a);
	/** The tokens of an asset that count at the cut-off, where its symbol names several. @type {Record<string, Token[]> | null} */
	let holding = null;
	/** @type {string[]} */
	const plain = [];
	/** @type {Record<string, NonNullable<Token['by']>>} */
	const byContract = {};
	/** @type {[string, Token[]][]} */
	const several = [];
	for (const asset of new Set(assets)) {
		let tokens = Object.hasOwn(all, asset) ? all[asset] : [];
		if (!settled(asset) && !blocked && tokens.length > 1) {
			holding ??= tokensOf(accountsHolding(books, cutoff));
			tokens = holding[asset] ?? tokens;
		}
		if (settled(asset) || blocked || (tokens.length <= 1 && !tokens[0]?.unasked)) {
			plain.push(asset);
			if (tokens[0]?.by) byContract[asset] = tokens[0].by;
		} else several.push([asset, tokens]);
	}

	/**
	 * One rate for an asset whose symbol names several tokens: only when each
	 * of them has the same (one coin on two chains) – never one token's rate for
	 * another.
	 *
	 * @param {string} asset
	 * @param {Token[]} tokens
	 * @returns {Promise<ClosingRate | NoRate>}
	 */
	async function rateOfAll(asset, tokens) {
		/** @type {ClosingRate | null} */
		let first = null;
		for (const token of tokens) {
			const r = token.unasked
				? { error: `no rate source for ${asset}`, code: 'NO_RATE_SOURCE' }
				: (await ask([asset], token.by ? { [asset]: token.by } : {}))[asset];
			if (tokens.length === 1) return r;
			if ('error' in r || (first && first.rate !== r.rate)) {
				return {
					error: t('bestaende.noRate.several', {
						asset,
						tokens: tokens.map((x) => x.label).join(', ')
					})
				};
			}
			first ??= r;
		}
		return /** @type {ClosingRate} */ (first);
	}

	/** @type {Record<string, ClosingRate | NoRate>} */
	const out = await ask(plain, byContract);
	for (const [asset, tokens] of several) out[asset] = await rateOfAll(asset, tokens);
	for (const [asset, r] of Object.entries(out)) if ('error' in r) out[asset] = explained(r);
	return out;
}
