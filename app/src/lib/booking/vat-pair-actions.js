// What the person does with a fee and its VAT line (#927, vat-pair.js):
//   confirm   one click for both: each booking gets its account and key and
//             `vatPair: { with, role, rate, mode }`, so the export can join them
//   lift      "Paar aufheben": both become two plain bookings again, without
//             an account, to be confirmed one by one
//   dismiss   "Kein Paar": the rule does not suggest these two again
// One event in the Verlauf each.

import { recordEvent } from '../activity/events.js';
import { isAccountNumber } from './skr03.js';

/** @typedef {import('../matching/engine.js').MatchingStore} MatchingStore */

/**
 * @param {MatchingStore} store
 * @param {import('./vat-pair.js').VatPair} pair
 * @param {import('./vat-pair.js').VatPairBooking} booking
 * @param {{ now?: () => Date }} [options]
 */
export async function confirmVatPair(store, pair, booking, { now = () => new Date() } = {}) {
	for (const side of [booking.fee, booking.tax]) {
		if (!isAccountNumber(side.account)) throw new Error(`Not an account: ${side.account}`);
		if (!/^\d{0,4}$/.test(side.taxKey)) throw new Error(`Not a key: ${side.taxKey}`);
	}
	const at = now().toISOString();
	const fee = await store.transactions.get(pair.fee.id);
	const tax = await store.transactions.get(pair.tax.id);
	if (!fee || !tax) throw new Error('The pair is no longer in the books');
	const mark = (/** @type {string} */ other, /** @type {'fee' | 'tax'} */ role) => ({
		with: other,
		role,
		rate: pair.rate,
		mode: booking.mode
	});
	await store.transactions.put({
		...fee,
		booking: { ...booking.fee, confirmedAt: at, vatPair: mark(tax.id, 'fee') },
		importChange: null
	});
	await store.transactions.put({
		...tax,
		booking: { ...booking.tax, confirmedAt: at, vatPair: mark(fee.id, 'tax') },
		importChange: null
	});
	await recordEvent(store.events, 'decision', {
		action: 'vat-pair-confirmed',
		transactionId: fee.id,
		mode: booking.mode,
		rate: pair.rate
	});
}

/**
 * Two plain bookings again: the accounts go, to be confirmed one by one.
 *
 * @param {MatchingStore} store
 * @param {import('./vat-pair.js').VatPair} pair
 */
export async function liftVatPair(store, pair) {
	for (const id of [pair.fee.id, pair.tax.id]) {
		const tx = await store.transactions.get(id);
		if (tx?.booking?.vatPair) await store.transactions.put({ ...tx, booking: null });
	}
	await recordEvent(store.events, 'decision', {
		action: 'vat-pair-lifted',
		transactionId: pair.fee.id
	});
}

/**
 * "Kein Paar": remembered on both, so the rule leaves them apart.
 *
 * @param {MatchingStore} store
 * @param {import('./vat-pair.js').VatPair} pair
 */
export async function dismissVatPair(store, pair) {
	for (const [id, other] of [
		[pair.fee.id, pair.tax.id],
		[pair.tax.id, pair.fee.id]
	]) {
		const tx = await store.transactions.get(id);
		if (!tx) continue;
		const before = Array.isArray(tx.vatPairDismissed) ? tx.vatPairDismissed : [];
		if (!before.includes(other)) {
			await store.transactions.put({ ...tx, vatPairDismissed: [...before, other] });
		}
	}
	await recordEvent(store.events, 'decision', {
		action: 'vat-pair-dismissed',
		transactionId: pair.fee.id
	});
}
