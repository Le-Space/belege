// Which accounts hold the same coin. A symbol does not say it: any contract
// can claim any symbol. Holdings grouped by it alone gave two tokens of one
// symbol one acquisition cost, one closing rate and one write-down.
//
//   - A listed asset is its symbol, wherever it is held: an exchange's asset, a
//     chain's own coin, a token by the contract the chain's list has for it
//     (wallets/chains.js). One coin at an exchange and on three chains is one.
//   - Any other token is its chain and contract.
//   - An own transfer whose two sides are in the books joins the coins of its
//     two accounts: what left here arrived there, so it is one coin.
//   - A person can say that two tokens are one (`sameCoinAs` on the account: the
//     coins it is the same as): a coin bought on two chains and never moved
//     between them.
//
// Only coins of one symbol are ever joined. Pure; books.js `coinsOf` asks it.

import { walletChain } from '../wallets/chains.js';
import { isEvmContract } from '../wallets/fake-tokens.js';

/** @typedef {Record<string, any>} Rec */

/**
 * @typedef {object} Token a token known by its contract only
 * @property {string} key `<symbol>@<chain>:<contract>`
 * @property {string} chain the chain's id
 * @property {string} contract an EVM one in lower case
 * @property {number} decimals
 * @property {string} label `Ethereum 0x1234…abcd`
 */

/**
 * @typedef {object} Coin
 * @property {string} key the symbol for a listed asset, else the key of its first token by name
 * @property {string} symbol
 * @property {boolean} listed
 * @property {Token[]} tokens the unlisted tokens that are this coin
 */

/**
 * @typedef {object} Coins
 * @property {(accountId: unknown) => string | null} of an account's coin; null for none
 * @property {(key: string) => Coin} coin a coin by its key, or by the key of one of its tokens
 */

/** `0x1234…abcd` @param {string} c */
const short = (c) => (c.length > 14 ? `${c.slice(0, 6)}…${c.slice(-4)}` : c);

/**
 * The unlisted token an account holds; null for a listed asset.
 *
 * @param {Rec} account
 * @returns {Token | null}
 */
export function tokenOf(account) {
	const raw = typeof account.tokenContract === 'string' ? account.tokenContract.trim() : '';
	if (account.kind !== 'wallet' || !raw) return null;
	const contract = isEvmContract(raw) ? raw.toLowerCase() : raw;
	const symbol = String(account.asset);
	const chain = walletChain(account.source);
	// Booked by its contract before the chain's list had it.
	if (chain?.tokens && Object.hasOwn(chain.tokens, symbol) && chain.tokens[symbol] === contract)
		return null;
	const id = chain?.id ?? String(account.source);
	return {
		key: `${symbol}@${id}:${contract}`,
		chain: id,
		contract,
		decimals: Number(account.decimals),
		label: `${chain?.shortName ?? id} ${short(contract)}`
	};
}

/** The symbol a coin's key starts with. @param {string} key */
export const symbolOf = (key) => (key.includes('@') ? key.slice(0, key.lastIndexOf('@')) : key);

/** The coin an account's asset is by itself, before any is joined. @param {Rec} account */
export const ownCoin = (account) => tokenOf(account)?.key ?? String(account.asset);

/**
 * @param {Rec[]} accounts the crypto accounts
 * @param {[string, string][]} transfers the accounts of the two sides of each own transfer
 * @returns {Coins}
 */
export function groupCoins(accounts, transfers) {
	/** @type {Map<string, Token | null>} every coin by itself; null for a listed asset */
	const known = new Map();
	/** @type {Map<string, string>} */
	const own = new Map();
	for (const a of accounts) {
		const token = tokenOf(a);
		const key = token?.key ?? String(a.asset);
		known.set(key, token);
		own.set(String(a.id), key);
	}
	/** @type {Map<string, string>} */
	const parent = new Map();
	/** @param {string} key @returns {string} */
	const root = (key) => {
		let k = key;
		for (let up = parent.get(k); up !== undefined; up = parent.get(k)) k = up;
		return k;
	};
	/** A listed asset names the coin, else the first token by name. @param {string} x @param {string} y */
	const join = (x, y) => {
		if (!known.has(x) || !known.has(y) || symbolOf(x) !== symbolOf(y)) return;
		const [a, b] = [root(x), root(y)];
		if (a === b) return;
		const first = known.get(a) === null || (known.get(b) !== null && a < b);
		parent.set(first ? b : a, first ? a : b);
	};
	for (const [x, y] of transfers) join(own.get(x) ?? '', own.get(y) ?? '');
	for (const a of accounts)
		for (const other of Array.isArray(a.sameCoinAs) ? a.sameCoinAs : [])
			join(/** @type {string} */ (own.get(String(a.id))), String(other));

	/** @type {Map<string, Coin>} */
	const coins = new Map();
	for (const key of [...known.keys()].sort()) {
		const r = root(key);
		const c = coins.get(r) ?? {
			key: r,
			symbol: symbolOf(r),
			listed: known.get(r) === null,
			tokens: []
		};
		const token = known.get(key);
		if (token) c.tokens.push(token);
		coins.set(r, c);
	}
	return {
		of: (accountId) => {
			const key = own.get(String(accountId));
			return key === undefined ? null : root(key);
		},
		coin: (key) =>
			coins.get(root(key)) ?? { key, symbol: symbolOf(key), listed: !key.includes('@'), tokens: [] }
	};
}

/**
 * How each of these coins is called where they stand side by side: by its
 * symbol, and by chain and contract as well where another of them has the same
 * symbol and it is not the listed one. The contract is given in full where two
 * look alike when shortened.
 *
 * @param {Coins} coins
 * @param {Iterable<string>} keys
 * @returns {Map<string, string>}
 */
export function coinNames(coins, keys) {
	const all = [...new Set([...keys].map((k) => coins.coin(k).key))].map(coins.coin);
	/** @param {Coin} c */
	const label = (c) => c.tokens.map((t) => t.label).join(', ');
	return new Map(
		all.map((c) => {
			const others = all.filter((x) => x !== c && x.symbol === c.symbol);
			if (!others.length || c.listed) return [c.key, c.symbol];
			const alike = others.some((x) => x.tokens.some((t) => label(c).includes(t.label)));
			const what = alike ? c.tokens.map((t) => `${t.chain}:${t.contract}`).join(', ') : label(c);
			return [c.key, `${c.symbol} (${what})`];
		})
	);
}
