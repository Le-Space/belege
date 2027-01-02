// "These two tokens are the same coin", as a person says it on the page of the
// holdings, and taken back: kept on the accounts of the token (`sameCoinAs`, the
// coins it is the same as – coins.js), so every figure computed from the books
// follows it. `sameCoinChangedAt` tells a later comparison with an export why a
// line differs (export/record.js).

import { recordEvent } from '../activity/events.js';
import { isCryptoAccount } from './books.js';
import { ownCoin, symbolOf } from './coins.js';

/** @typedef {Record<string, any>} Rec */
/** @typedef {{ accounts: import('../store/repository.js').Collection, events: import('../store/repository.js').Collection }} CoinStore */

/** The accounts of a coin's unlisted tokens. @param {CoinStore} store @param {import('./coins.js').Coin} coin */
async function accountsOf(store, coin) {
	const keys = new Set(coin.tokens.map((t) => t.key));
	return store.accounts.list({
		where: (/** @type {Rec} */ a) => isCryptoAccount(a) && keys.has(ownCoin(a))
	});
}

/** Whether a person joined tokens of a coin. @param {import('./coins.js').Coin} coin @param {Rec[]} accounts */
export function joinedByHand(coin, accounts) {
	const keys = new Set(coin.tokens.map((t) => t.key));
	return accounts.some(
		(a) =>
			isCryptoAccount(a) &&
			keys.has(ownCoin(a)) &&
			Array.isArray(a.sameCoinAs) &&
			a.sameCoinAs.length > 0
	);
}

/**
 * @param {CoinStore} store
 * @param {import('./coins.js').Coin} coin an unlisted one
 * @param {import('./coins.js').Coin} other of the same symbol
 * @param {Date} [now]
 */
export async function joinCoins(store, coin, other, now = new Date()) {
	if (coin.symbol !== other.symbol || coin.key === other.key || !coin.tokens.length) return;
	for (const a of await accountsOf(store, coin)) {
		const before = Array.isArray(a.sameCoinAs) ? a.sameCoinAs.map(String) : [];
		await store.accounts.put({
			id: a.id,
			sameCoinAs: [...new Set([...before, other.key])],
			sameCoinChangedAt: now.toISOString()
		});
	}
	await recordEvent(store.events, 'decision', { action: 'same-coin', asset: symbolOf(coin.key) });
}

/**
 * What a person joined in a coin taken apart again; what own transfers join stays.
 *
 * @param {CoinStore} store
 * @param {import('./coins.js').Coin} coin
 * @param {Date} [now]
 */
export async function separateCoins(store, coin, now = new Date()) {
	let changed = false;
	for (const a of await accountsOf(store, coin)) {
		if (!Array.isArray(a.sameCoinAs) || !a.sameCoinAs.length) continue;
		await store.accounts.put({ id: a.id, sameCoinAs: [], sameCoinChangedAt: now.toISOString() });
		changed = true;
	}
	if (changed)
		await recordEvent(store.events, 'decision', {
			action: 'same-coin-undo',
			asset: symbolOf(coin.key)
		});
}
