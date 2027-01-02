// SPDX-License-Identifier: AGPL-3.0-or-later
// What is one asset. A symbol does not say it: any contract can claim any
// symbol, and one coin lives on several chains under the same one. Whoever
// keeps the books knows which movements are of one coin and says so with
// `coin`, any string, the same on all of them; without it the symbol stands.
// Movements of one coin share the pool their cost is kept in, the closing
// rate and the write-down; those of two coins share nothing, whatever they
// are called.

/**
 * The coin of a movement, or of anything computed from it: its `coin`, else
 * its `asset`. Rates and the totals per asset go by it.
 *
 * @param {{ asset: string, coin?: string }} x
 * @returns {string}
 */
export const coinOf = (x) => x.coin ?? x.asset;

/**
 * The coin to put on what is computed from `x`: only where the asset does not say it already.
 *
 * @param {{ asset: string, coin?: string }} x
 * @returns {{ coin?: string }}
 */
export const sameCoin = (x) => (x.coin === undefined || x.coin === x.asset ? {} : { coin: x.coin });
