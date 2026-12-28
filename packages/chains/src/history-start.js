// SPDX-License-Identifier: AGPL-3.0-or-later
// When an asset first appeared on an address, and whether the read proves
// it. A reader says in `history.start` what its read reaches back to: "no earlier transaction found by a source read from its beginning to
// its end" is proof; "the source cannot see further back", "the read stopped
// at a limit" or "this kind of movement is not read" is not. Without that
// statement nothing is proven.
//
// What stays outside any proof: a source's own index with a hole, a Bitcoin
// wallet with more than twenty unused addresses in a row, an asset the reader
// does not book at all (it has no entries, and so no first one).

/**
 * @typedef {object} HistoryStart what a read proves about the beginning
 * @property {boolean} native the chain's own coin was read from the address's first transaction
 * @property {boolean} tokens every other asset among the entries was
 * @property {string} [reason] why not, as a code: `pruned`, `unverified`, `limit`, `no-count`,
 *   `unknown-status`, `inner-receipts`, `node-history`, `closed-accounts`, `unknown-amounts`, `export`
 * @property {string} [created] ISO 8601: when the account was created, where the source says
 */

/**
 * @typedef {object} FirstAppearance
 * @property {string} asset
 * @property {string} at ISO 8601: the asset's first movement on the address
 */

/** A read from the address's first transaction on, of everything it books. */
export const FROM_THE_START = Object.freeze({ native: true, tokens: true });

/**
 * A read that proves no beginning.
 *
 * @param {string} reason
 * @returns {HistoryStart}
 */
export const startUnknown = (reason) => ({ native: false, tokens: false, reason });

const time = (/** @type {unknown} */ v) => {
	const ms = typeof v === 'string' ? Date.parse(v) : NaN;
	return Number.isFinite(ms) ? ms : null;
};

/**
 * The first appearance of every asset a read proves one for: the earliest of
 * its entries, where the reader says its read began at the beginning. An
 * asset without an entry gets none – "never seen" is not told apart here
 * from "not booked by this reader".
 *
 * @param {{ native: { symbol: string } }} chain
 * @param {{ entries?: { asset?: string, time?: string }[], history?: { pruned?: boolean, completedBy?: string, start?: HistoryStart } }} result
 * @returns {FirstAppearance[]} by asset
 */
export function firstAppearances(chain, result) {
	const history = result?.history;
	const start = history?.start;
	if (!start || typeof start !== 'object') return [];
	// A node that has forgotten its beginning, unless an indexer filled it in.
	if (history?.pruned && history?.completedBy !== 'indexer') return [];
	/** @type {Map<string, number>} */
	const first = new Map();
	for (const e of result.entries ?? []) {
		const asset = String(e?.asset ?? '');
		const ms = time(e?.time);
		if (!asset) continue;
		// An entry without a time: this asset's first one cannot be told.
		if (ms === null) {
			first.set(asset, NaN);
			continue;
		}
		const known = first.get(asset);
		if (known === undefined || ms < known) first.set(asset, ms);
	}
	const created = time(start.created);
	/** @type {FirstAppearance[]} */
	const out = [];
	for (const [asset, ms] of first) {
		const native = asset === chain.native.symbol;
		if (!(native ? start.native === true : start.tokens === true) || Number.isNaN(ms)) continue;
		const at = native && created !== null && created < ms ? created : ms;
		out.push({ asset, at: new Date(at).toISOString() });
	}
	return out.sort((a, b) => (a.asset < b.asset ? -1 : a.asset > b.asset ? 1 : 0));
}
