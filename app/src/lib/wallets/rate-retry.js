// "Kurs abrufen" (#162 follow-up): the day's rate asked again for bookings
// that were kept without one ("Kurs fehlt"), without a new sync or import –
// one booking at a time, so a bridge reached over its node's stream gets one
// call after the other. A rate entered by hand is never touched; a booking
// that still has no rate keeps its quantity and gets the newest reason, so
// the person sees why (a bridge that did not answer, no source for the day).
// It always asks, also for a token a sync no longer asks for
// (unpriced-tokens.js) – by its contract, as the sync does –, but for one a
// person marked as fake.
// A booking that knows its moment (`bookedAt`: the block's time, Kraken's
// time of the trade) is asked for the price at that minute.
//
// "Kurse neu bewerten (zur Uhrzeit)" (`revalue`): a wallet's bookings valued
// at their day's market rate before rates came at the booking's moment are
// valued anew at their moment, once, when the person asks for it. A rate
// entered by hand, a trade's own price, a swap's, a pool's are never touched.

import { cleanMatchingSettings } from '../matching/classify.js';
import { getSetting } from '../store/settings.js';
import { contractOf, isEvmContract, markableToken } from './fake-tokens.js';
import { forgetUnpriced } from './unpriced-tokens.js';
import { MARKET_SOURCES, bookingMoment, valuedFields } from '../assets/valuation.js';

/**
 * A stored booking's day: `bookedOn` in the books (`date` is the import's word for it).
 *
 * @param {Record<string, any>} tx
 */
function dayOf(tx) {
	return String(tx.bookedOn ?? tx.date ?? '');
}

/** A stored booking's moment, where the books know one. @param {Record<string, any>} tx */
function momentOf(tx) {
	return bookingMoment(tx.bookedAt);
}

/** A crypto movement with its quantity and its day. @param {Record<string, any>} tx */
function isMovement(tx) {
	return (
		typeof tx.asset === 'string' &&
		/^[A-Z0-9]{2,10}$/i.test(tx.asset) &&
		/^-?\d+$/.test(String(tx.quantity ?? '')) &&
		BigInt(String(tx.quantity)) !== 0n &&
		Number.isInteger(tx.decimals) &&
		/^\d{4}-\d{2}-\d{2}$/.test(dayOf(tx))
	);
}

/**
 * Whether a stored booking can be valued anew at its moment: a crypto
 * movement valued at its day's market rate (CoinGecko, Kraken; not yet
 * asked at its moment, or asked when no source had a price near it), and
 * the books know that moment.
 *
 * @param {Record<string, any> | null | undefined} tx
 */
export function canRevalueAtTime(tx) {
	return Boolean(
		tx &&
			!tx.deleted &&
			!tx.rateMissing &&
			tx.valuation?.rate &&
			MARKET_SOURCES.includes(tx.valuation.source) &&
			// Not asked at its moment yet, or asked when no source had a price near it.
			(tx.valuation.precision === undefined || tx.valuation.precision === 'day') &&
			momentOf(tx) &&
			isMovement(tx)
	);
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
			isMovement(tx)
	);
}

/**
 * The fields that change when a rate came, or the newest reason when it did not.
 *
 * @param {Record<string, any>} tx
 * @param {(asset: string, date: string, moment: string | null) => Promise<import('../assets/valuation.js').Rate>} getRate
 * @returns {Promise<{ priced: true, fields: Record<string, any> } | { priced: false, fields: Record<string, any>, reason: string }>}
 */
async function rateFields(tx, getRate) {
	try {
		const rate = await getRate(String(tx.asset).toUpperCase(), dayOf(tx), momentOf(tx));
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
 * Ask the rate again for bookings without one, one after the other – at the
 * booking's moment where the books know it. With `revalue`, instead the
 * bookings valued at their day's market rate, at their moment
 * (canRevalueAtTime), and those still without a rate; one that finds no
 * price near its moment keeps its day's rate, marked as asked
 * (`precision: 'day'`), and is asked again the next time (`kept`).
 *
 * @param {object} p
 * @param {{ rate: (asset: string, date: string, options?: { prefer?: 'kraken', at?: string, contract?: string, chain?: string, block?: number, decimals?: number }) => Promise<import('../assets/valuation.js').Rate> }} p.client the bridge client
 * @param {{ transactions: import('../store/repository.js').Collection, accounts?: import('../store/repository.js').Collection, settings?: import('../store/repository.js').Collection }} p.store
 * @param {string[]} [p.ids] these bookings
 * @param {string[]} [p.accountIds] or every booking of these accounts (a wallet's)
 * @param {(done: number, total: number) => void} [p.onProgress]
 * @param {boolean} [p.revalue] value the day-rate bookings anew at their moment
 * @returns {Promise<{ priced: number, atTime: number, kept: number, missing: { id: string, date: string, asset: string, reason: string }[] }>}
 */
export async function retryMissingRates({
	client,
	store,
	ids,
	accountIds,
	onProgress = () => {},
	revalue = false
}) {
	const wanted = ids ? new Set(ids) : null;
	const inAccounts = accountIds ? new Set(accountIds) : null;
	// Valuing anew takes the bookings still without a rate along, asked at their moment too.
	/** @type {(tx: Record<string, any>) => boolean} */
	const candidate = revalue ? (tx) => canRevalueAtTime(tx) || canRetryRate(tx) : canRetryRate;
	/** @type {Map<string, Record<string, any>>} */
	const accountOf = new Map();
	for (const a of (await store.accounts?.list()) ?? []) accountOf.set(String(a.id), a);
	const fake = new Set(
		store.settings
			? cleanMatchingSettings(await getSetting(store.settings, 'matching')).fakeTokens
			: []
	);
	const isFake = (/** @type {Record<string, any>} */ r) =>
		fake.has(markableToken(r, accountOf.get(String(r.accountId))) ?? '');
	const open = (
		await store.transactions.list({
			where: (r) =>
				candidate(r) &&
				!isFake(r) &&
				(!wanted || wanted.has(r.id)) &&
				(!inAccounts || inAccounts.has(String(r.accountId)))
		})
	).sort((a, b) => dayOf(a).localeCompare(dayOf(b)));

	// A Kraken booking: Kraken's own EUR price first, as its sync asks.
	/** One question per asset and day, as a sync asks it. @type {Map<string, Promise<any>>} */
	const asked = new Map();
	const result = {
		priced: 0,
		/** how many of them got the price of their moment */
		atTime: 0,
		/** how many valued ones found no price near their moment and keep their day's rate */
		kept: 0,
		missing: /** @type {{ id: string, date: string, asset: string, reason: string }[]} */ ([])
	};
	/** @type {{ chain: string, asset: string, contract: string | null }[]} */
	const found = [];
	let done = 0;
	onProgress(done, open.length);
	for (const tx of open) {
		const account = accountOf.get(String(tx.accountId)) ?? null;
		const prefer = account?.source === 'kraken' ? 'kraken' : undefined;
		// A token not in the list goes by its contract, and its pool at the booking's block.
		const contract = contractOf(tx, account);
		const block = tx.unlistedToken?.block;
		const token =
			contract && isEvmContract(contract)
				? {
						contract: contract.toLowerCase(),
						chain: String(tx.source),
						...(block ? { block, decimals: tx.decimals } : {})
					}
				: null;
		const answer = await rateFields(tx, (asset, date, moment) => {
			const minute = moment ? new Date(moment).toISOString().slice(0, 16) : '';
			const key = `${token ? `${token.chain}:${token.contract}@${block ?? ''}` : asset}@${date}@${prefer ?? ''}@${minute}`;
			if (!asked.has(key)) {
				asked.set(
					key,
					client.rate(asset, date, {
						...(prefer ? { prefer } : {}),
						...(token ?? {}),
						...(moment ? { at: moment } : {})
					})
				);
			}
			return /** @type {Promise<any>} */ (asked.get(key));
		});
		// Read again: a rate entered by hand meanwhile stays.
		const now = await store.transactions.get(tx.id);
		if (now && candidate(now)) {
			// Valuing anew: a booking whose moment found no price keeps its day's rate, as it was.
			const valued = !now.rateMissing;
			const failedAnew = revalue && valued && !answer.priced;
			const same = !answer.priced && now.rateMissing?.reason === answer.reason;
			if (revalue && valued && answer.priced && answer.fields.valuation?.precision !== 'time') {
				// No price near its moment: its day's rate stays as it was, marked as asked.
				result.kept++;
				await store.transactions.put({ ...now, valuation: { ...now.valuation, precision: 'day' } });
			} else if (!same && !failedAnew) await store.transactions.put({ ...now, ...answer.fields });
		}
		if (answer.priced) {
			result.priced++;
			if (answer.fields.valuation?.precision === 'time') result.atTime++;
			found.push({
				chain: String(tx.source ?? ''),
				asset: String(tx.asset).toUpperCase(),
				contract
			});
		} else {
			result.missing.push({ id: tx.id, date: dayOf(tx), asset: tx.asset, reason: answer.reason });
		}
		onProgress(++done, open.length);
	}
	// A token that has a rate after all is asked for by the next sync again.
	if (store.settings && found.length) await forgetUnpriced(store.settings, found);
	return result;
}
