// Tokens no source has a rate for, remembered so that a sync does not ask for
// each of their bookings again (sealed settings, key `unpricedTokens`).
//
// Only an answer is remembered, never a failure: the bridge says with a code
// that every source was asked and none knows the token (the rate package's
// NO_RATE). A source that was not reached, a refused key, an older bridge
// without the codes – all that is asked again on the next sync.
//
//   NO_RATE_SOURCE    nobody knows the token: no more questions for it
//   NO_RATE_AT_BLOCK  nobody knows it and it had no pool at that block: that
//                     block is not asked again, a later booking is – a pool
//                     may have come meanwhile
//
// After REMEMBER_DAYS everything is asked once more. "Kurs abrufen"
// (rate-retry.js) always asks, and a rate it finds clears the entry.
//
// A booking whose question is left out is booked all the same, without a
// rate; one that has a rate keeps it (`rateNotAsked`, bank/import.js).

import { getSetting, patchSetting } from '../store/settings.js';
import { isEvmContract, tokenKey } from './fake-tokens.js';

/** The settings key. */
export const UNPRICED = 'unpricedTokens';
/** After this many days a token is asked for again. */
export const REMEMBER_DAYS = 30;
/** At most this many tokens, and blocks of one token, are kept. */
const MAX_TOKENS = 1000;
const MAX_BLOCKS = 2000;

/**
 * @typedef {object} Unpriced
 * @property {string} on YYYY-MM-DD, when this was first answered
 * @property {number[]} [blocks] the blocks it had no pool at; without: no source at all
 */

/**
 * What a question is remembered by: the token's chain and contract; without a
 * contract the symbol, which then is all the bridge is asked by.
 *
 * @param {string} chain
 * @param {string} asset
 * @param {string} [contract]
 */
const questionKey = (chain, asset, contract) =>
	(contract && tokenKey(chain, contract)) || `symbol:${asset}`;

/** @param {unknown} value @param {string} today @returns {Record<string, Unpriced>} what still holds */
export function cleanUnpriced(value, today) {
	/** @type {Record<string, Unpriced>} */
	const out = {};
	if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
	for (const [key, v] of Object.entries(value).slice(-MAX_TOKENS)) {
		const age = (Date.parse(today) - Date.parse(String(v?.on))) / 86_400_000;
		if (!(age >= 0 && age < REMEMBER_DAYS)) continue;
		const blocks = Array.isArray(v.blocks)
			? v.blocks.filter((/** @type {unknown} */ b) => Number.isSafeInteger(b))
			: null;
		out[key] = { on: v.on, ...(blocks ? { blocks: blocks.slice(-MAX_BLOCKS) } : {}) };
	}
	return out;
}

/** No rate, and nobody was asked: `walletTransactions` marks the booking so. */
export class RateNotAsked extends Error {
	/** @param {string} message */
	constructor(message) {
		super(message);
		this.name = 'RateNotAsked';
		this.notAsked = true;
	}
}

/**
 * The rates of one sync: the bridge's, but for tokens marked as fake and for
 * questions already answered with "no source".
 *
 * @param {object} p
 * @param {{ rate: (asset: string, date: string, options?: any) => Promise<any> }} p.client
 * @param {import('../store/repository.js').Collection} p.settings
 * @param {string} p.chain
 * @param {readonly string[]} [p.fakeTokens] `<chain>:<contract>` (fake-tokens.js)
 * @param {string} p.today YYYY-MM-DD
 */
export async function createRateAsker({ client, settings, chain, fakeTokens = [], today }) {
	const fake = new Set(fakeTokens);
	const known = cleanUnpriced(await getSetting(settings, UNPRICED), today);
	/** What this sync learned. @type {Map<string, Set<number> | null>} */
	const learned = new Map();

	/**
	 * @param {string} asset
	 * @param {string} date
	 * @param {string} [contract]
	 * @param {{ block: number, decimals: number }} [at]
	 * @param {string | null} [moment]
	 */
	async function rate(asset, date, contract, at, moment) {
		const key = questionKey(chain, asset, contract);
		if (fake.has(key)) throw new RateNotAsked('not asked: the token is marked as fake');
		// The bridge prices a token by an EVM contract only; any other has no source.
		if (contract && !isEvmContract(contract)) {
			throw new RateNotAsked(`no rate source for ${asset}`);
		}
		const now = learned.get(key);
		const before = known[key];
		if (now === null || (before && !before.blocks)) {
			throw new RateNotAsked(`no rate source for ${asset}`);
		}
		if (at && (now?.has(at.block) || before?.blocks?.includes(at.block))) {
			throw new RateNotAsked(`no rate found for ${asset} on ${date}`);
		}
		try {
			return await client.rate(asset, date, {
				...(contract ? { contract, chain, ...(at ?? {}) } : {}),
				...(moment ? { at: moment } : {})
			});
		} catch (/** @type {any} */ error) {
			if (error?.code === 'NO_RATE_SOURCE') learned.set(key, null);
			else if (error?.code === 'NO_RATE_AT_BLOCK' && at) {
				learned.set(key, (now ?? new Set()).add(at.block));
			}
			throw error;
		}
	}

	/** Keep what this sync learned, beside what another device wrote meanwhile. */
	async function remember() {
		if (!learned.size) return;
		await patchSetting(settings, UNPRICED, (stored) => {
			const next = cleanUnpriced(stored, today);
			for (const [key, blocks] of learned) {
				// The first day stays: a token that keeps moving is asked for again all the same.
				const on = next[key]?.on ?? today;
				next[key] = blocks
					? {
							on,
							blocks: [...new Set([...(next[key]?.blocks ?? []), ...blocks])].slice(-MAX_BLOCKS)
						}
					: { on };
			}
			return Object.fromEntries(Object.entries(next).slice(-MAX_TOKENS));
		});
	}

	return { rate, remember };
}

/**
 * Ask for these tokens again on the next sync: a rate was found for one, or a
 * person took its mark back.
 *
 * @param {import('../store/repository.js').Collection} settings
 * @param {{ chain: string, asset: string, contract?: string | null }[]} tokens
 */
export async function forgetUnpriced(settings, tokens) {
	const gone = new Set(
		tokens.map((x) => questionKey(x.chain, String(x.asset), x.contract ?? undefined))
	);
	await patchSetting(settings, UNPRICED, (stored) => {
		const kept = Object.entries(stored ?? {}).filter(([key]) => !gone.has(key));
		return kept.length === Object.keys(stored ?? {}).length ? undefined : Object.fromEntries(kept);
	});
}
