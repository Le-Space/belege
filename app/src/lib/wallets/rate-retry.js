// "Kurs abrufen" (#162 follow-up): the day's rate asked again for bookings
// that were kept without one ("Kurs fehlt"), without a new sync or import –
// one booking at a time, so a bridge reached over its node's stream gets one
// call after the other. A rate entered by hand is never touched; a booking
// that still has no rate keeps its quantity and gets the newest reason, so
// the person sees why (a bridge that did not answer, no source for the day).

import { valuedFields } from '../assets/valuation.js';

/**
 * A stored booking's day: `bookedOn` in the books (`date` is the import's word for it).
 *
 * @param {Record<string, any>} tx
 */
function dayOf(tx) {
	return String(tx.bookedOn ?? tx.date ?? '');
}

/**
 * Whether a stored booking is one the rate can be asked again for: a crypto
 * movement with its quantity, no rate yet, and none entered by hand.
 *
 * @param {Record<string, any> | null | undefined} tx
 */
export function canRetryRate(tx) {
	return Boolean(
		tx &&
			!tx.deleted &&
			tx.rateMissing &&
			tx.valuation?.source !== 'manual' &&
			tx.valuation?.source !== 'swap' &&
			typeof tx.asset === 'string' &&
			/^[A-Z0-9]{2,10}$/i.test(tx.asset) &&
			/^-?\d+$/.test(String(tx.quantity ?? '')) &&
			BigInt(String(tx.quantity)) !== 0n &&
			Number.isInteger(tx.decimals) &&
			/^\d{4}-\d{2}-\d{2}$/.test(dayOf(tx))
	);
}

/**
 * The fields that change when a rate came, or the newest reason when it did not.
 *
 * @param {Record<string, any>} tx
 * @param {(asset: string, date: string) => Promise<import('../assets/valuation.js').Rate>} getRate
 * @returns {Promise<{ priced: true, fields: Record<string, any> } | { priced: false, fields: Record<string, any>, reason: string }>}
 */
async function rateFields(tx, getRate) {
	try {
		const rate = await getRate(String(tx.asset).toUpperCase(), dayOf(tx));
		const value = valuedFields({
			asset: tx.asset,
			units: String(tx.quantity),
			decimals: tx.decimals,
			rate
		});
		return {
			priced: true,
			fields: {
				amountCents: value.amountCents,
				currency: 'EUR',
				valuation: value.valuation,
				rateMissing: null
			}
		};
	} catch (error) {
		const reason = String(/** @type {any} */ (error)?.message ?? error ?? '').slice(0, 400);
		return { priced: false, fields: { rateMissing: { reason } }, reason };
	}
}

/**
 * Ask the day's rate again for bookings without one, one after the other.
 *
 * @param {object} p
 * @param {{ rate: (asset: string, date: string, options?: { prefer?: 'kraken' }) => Promise<import('../assets/valuation.js').Rate> }} p.client the bridge client
 * @param {{ transactions: import('../store/repository.js').Collection, accounts?: import('../store/repository.js').Collection }} p.store
 * @param {string[]} [p.ids] these bookings
 * @param {string[]} [p.accountIds] or every booking of these accounts (a wallet's)
 * @param {(done: number, total: number) => void} [p.onProgress]
 * @returns {Promise<{ priced: number, missing: { id: string, date: string, asset: string, reason: string }[] }>}
 */
export async function retryMissingRates({ client, store, ids, accountIds, onProgress = () => {} }) {
	const wanted = ids ? new Set(ids) : null;
	const inAccounts = accountIds ? new Set(accountIds) : null;
	const open = (
		await store.transactions.list({
			where: (r) =>
				canRetryRate(r) &&
				(!wanted || wanted.has(r.id)) &&
				(!inAccounts || inAccounts.has(String(r.accountId)))
		})
	).sort((a, b) => dayOf(a).localeCompare(dayOf(b)));

	// A Kraken booking: Kraken's own EUR price first, as its sync asks.
	/** @type {Map<string, string>} */
	const sourceOf = new Map();
	if (store.accounts) {
		for (const a of await store.accounts.list()) sourceOf.set(a.id, String(a.source ?? ''));
	}
	/** One question per asset and day, as a sync asks it. @type {Map<string, Promise<any>>} */
	const asked = new Map();
	const result = {
		priced: 0,
		missing: /** @type {{ id: string, date: string, asset: string, reason: string }[]} */ ([])
	};
	let done = 0;
	onProgress(done, open.length);
	for (const tx of open) {
		const prefer = sourceOf.get(String(tx.accountId)) === 'kraken' ? 'kraken' : undefined;
		const answer = await rateFields(tx, (asset, date) => {
			const key = `${asset}@${date}@${prefer ?? ''}`;
			if (!asked.has(key)) asked.set(key, client.rate(asset, date, prefer ? { prefer } : {}));
			return /** @type {Promise<any>} */ (asked.get(key));
		});
		// Read again: a rate entered by hand meanwhile stays.
		const now = await store.transactions.get(tx.id);
		if (now && canRetryRate(now)) {
			const same = !answer.priced && now.rateMissing?.reason === answer.reason;
			if (!same) await store.transactions.put({ ...now, ...answer.fields });
		}
		if (answer.priced) result.priced++;
		else
			result.missing.push({ id: tx.id, date: dayOf(tx), asset: tx.asset, reason: answer.reason });
		onProgress(++done, open.length);
	}
	return result;
}
