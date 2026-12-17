// A swap's euro value from one of its sides (issue #1115).
//
// Two bookings a person linked as one swap (`matching.ownSwaps`, "Als Tausch
// verknüpfen") are one exchange: asset A out of one own wallet, asset B into
// another, e.g. over a non-custodial swap service. Its value comes from ONE
// side – by default the more liquid asset, whose market rate is the surer
// one – and both legs carry it. The other leg gets the rate that value
// implies (value ÷ its quantity), marked `source: 'swap'` with the valuing
// leg as `ref`: derived from the swap, no market rate. Its own market
// valuation, where it had one, is kept inside (`market`), so the side can be
// switched and a link undone without asking for the rate again.
//
// A rate a person entered (`source: 'manual'`) always wins. Network fees are
// bookings of their own and stay as they are. Pure: the matching run writes
// what this returns.

import { LIQUID_FIRST } from '@le-space/eigenbeleg/value';

import { tradeRate } from '../assets/valuation.js';
import { valueCents } from '../assets/quantity.js';

/**
 * Assets by how liquid their EUR market is, the most liquid first; any other
 * asset after these. A side without a market rate never values a swap. The
 * same order values a swap on an Eigenbeleg (@le-space/eigenbeleg).
 */
export { LIQUID_FIRST };

/** Why a leg has no rate once the swap it was valued from is gone. */
export const UNLINKED_REASON = 'The swap this booking was valued from was unlinked.';

/** @param {Record<string, any>} tx */
const hasUnits = (tx) =>
	typeof tx?.asset === 'string' &&
	/^-?\d+$/.test(String(tx.quantity ?? '')) &&
	BigInt(String(tx.quantity)) !== 0n &&
	Number.isInteger(tx.decimals);

/**
 * A leg's own market value: what it is worth at its own rate, whatever the
 * swap made of it. null when it has none.
 *
 * @param {Record<string, any>} tx
 * @returns {{ cents: number, valuation: Record<string, any> } | null}
 */
export function marketOf(tx) {
	const v = tx?.valuation;
	if (!hasUnits(tx) || !v?.rate) return null;
	if (v.source === 'swap') {
		const m = v.market;
		if (!m?.rate) return null;
		try {
			return { cents: valueCents(String(tx.quantity), tx.decimals, String(m.rate)), valuation: m };
		} catch {
			return null;
		}
	}
	if (tx.rateMissing || !Number(tx.amountCents)) return null;
	return { cents: Number(tx.amountCents), valuation: v };
}

/** @param {string} asset */
const rank = (asset) => {
	const i = LIQUID_FIRST.indexOf(String(asset ?? '').toUpperCase());
	return i < 0 ? LIQUID_FIRST.length : i;
};

/**
 * Which of a swap's two legs values it: the one a person chose, if it has a
 * market value; else the more liquid asset with one; between equals, what
 * was received. null when neither has a market value.
 *
 * @param {Record<string, any>} a
 * @param {Record<string, any>} b
 * @param {string} [chosen] the id of the leg a person chose
 * @returns {Record<string, any> | null}
 */
export function valuingLeg(a, b, chosen = '') {
	const priced = [a, b].filter((x) => marketOf(x));
	if (!priced.length) return null;
	const pick = priced.find((x) => String(x.id) === String(chosen));
	if (pick) return pick;
	return [...priced].sort(
		(x, y) =>
			rank(x.asset) - rank(y.asset) ||
			(Number(y.quantity) > 0 ? 1 : 0) - (Number(x.quantity) > 0 ? 1 : 0)
	)[0];
}

/**
 * The fields of the leg valued from the other one.
 *
 * @param {Record<string, any>} leg
 * @param {Record<string, any>} from the valuing leg
 * @returns {Record<string, any> | null}
 */
export function derivedFields(leg, from) {
	const source = marketOf(from);
	if (!source || !hasUnits(leg)) return null;
	const cents = Math.abs(source.cents);
	const units = BigInt(String(leg.quantity));
	const own = marketOf(leg);
	return {
		amountCents: units < 0n ? -cents : cents,
		valuation: {
			rate: tradeRate(cents, String(units), leg.decimals),
			currency: 'EUR',
			source: 'swap',
			at: String(source.valuation.at ?? ''),
			ref: String(from.id),
			...(own ? { market: own.valuation } : {})
		},
		rateMissing: null
	};
}

/**
 * A leg's fields back on its own: its market value, or none ("Kurs fehlt").
 *
 * @param {Record<string, any>} leg a leg valued from a swap
 */
export function undoneFields(leg) {
	const own = marketOf(leg);
	return own
		? { amountCents: own.cents, valuation: own.valuation, rateMissing: null }
		: { amountCents: 0, valuation: null, rateMissing: { reason: UNLINKED_REASON } };
}

/** @param {unknown} a @param {unknown} b */
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * What to write so that every linked swap is valued from one side, and no
 * booking keeps a swap valuation whose swap is gone.
 *
 * @param {Record<string, any>[]} transactions
 * @param {string[]} pairs `"<idA>|<idB>"` (`matching.ownSwaps`)
 * @param {Record<string, string>} [valueFrom] pair key → the id of the leg a person chose
 * @returns {{ id: string, fields: Record<string, any> }[]}
 */
export function swapValuations(transactions, pairs, valueFrom = {}) {
	const byId = new Map(transactions.filter((t) => !t.deleted).map((t) => [String(t.id), t]));
	/** @type {Map<string, Record<string, any>>} */
	const wanted = new Map();
	for (const key of pairs) {
		const [a, b] = String(key)
			.split('|')
			.map((id) => byId.get(id));
		if (!a || !b || a.id === b.id || !hasUnits(a) || !hasUnits(b)) continue;
		if (String(a.asset).toUpperCase() === String(b.asset).toUpperCase()) continue;
		// One leg goes out, the other comes in.
		if (BigInt(String(a.quantity)) > 0n === BigInt(String(b.quantity)) > 0n) continue;
		const from = valuingLeg(a, b, valueFrom[key]);
		if (!from) continue;
		const leg = from === a ? b : a;
		if (leg.valuation?.source === 'manual') continue;
		const fields = derivedFields(leg, from);
		if (fields) wanted.set(String(leg.id), fields);
	}
	/** @type {{ id: string, fields: Record<string, any> }[]} */
	const writes = [];
	for (const tx of byId.values()) {
		const fields =
			wanted.get(String(tx.id)) ?? (tx.valuation?.source === 'swap' ? undoneFields(tx) : null);
		if (!fields) continue;
		const changed = Object.entries(fields).some(([k, v]) => !same(tx[k], v));
		if (changed) writes.push({ id: String(tx.id), fields });
	}
	return writes;
}
