// An own invoice paid on a blockchain through its payment page: in USDC on
// Base, or in bitcoin. The invoicing app asks the payment service whether the
// page was paid and lists the transaction that paid it (`list-issued`,
// `payments`, ucep/issued.js); the receipt keeps it as `chainPayments`.
//
// The money is in the books on its own: the wallet was read from the chain,
// and its booking carries the same transaction. That pair is what links the
// two – not the app's word, which alone moves nothing: without a booking that
// came in on an own wallet in just that transaction, nothing is linked.
//
// Such a payment settles what the page asked for, in the invoice's euros. Its
// booking is worth the market price of its minute, and the page's price was
// taken some minutes before: a few cents, or a few per cent in bitcoin, lie
// between the two. Within NAMED_TOLERANCE the payment counts with the amount
// the page asked for, so the invoice is paid and not "0,43 € open"; beyond it,
// with its value, and a person is asked. The booking itself keeps its value.
// Pure.

import { walletChain } from '../wallets/chains.js';
import { normalizeTxRef } from './normalize.js';

/** @typedef {Record<string, any>} Rec */
/**
 * @typedef {object} ChainPayment
 * @property {string} tx the transaction, as the app names it
 * @property {number} cents what it paid of the invoice, in the invoice's currency
 */

/** How far the booking's value may be off the amount the page asked for: the share of it. */
export const NAMED_TOLERANCE = 0.05;

/** A transaction of Bitcoin (64 hex digits) or an EVM chain (with `0x`). @param {unknown} id */
export const isTransaction = (id) => typeof id === 'string' && /^(?:0x)?[0-9a-f]{64}$/i.test(id);

/**
 * The transactions a receipt's payment page was paid in.
 *
 * @param {Rec | null | undefined} receipt
 * @returns {ChainPayment[]}
 */
export function chainPaymentsOf(receipt) {
	const list = receipt?.chainPayments;
	return Array.isArray(list)
		? list.filter((p) => isTransaction(p?.tx) && Number.isSafeInteger(p?.cents) && p.cents > 0)
		: [];
}

/**
 * The transaction that brought money to an own wallet, as it is compared; ''
 * for anything else – money out, a network fee (the wallet may have submitted
 * the payment itself, and then paid its gas in the same transaction), a bank
 * or an exchange.
 *
 * @param {Rec} tx
 */
export function arrivalOf(tx) {
	if (!walletChain(tx.source) || tx.movement !== 'transfer') return '';
	if (Number(tx.amountCents ?? 0) < 0 || String(tx.quantity ?? '').startsWith('-')) return '';
	return normalizeTxRef(tx.txRef);
}

/**
 * The payment of a receipt's payment page that a booking is, or null.
 *
 * @param {Rec | null | undefined} receipt
 * @param {Rec} tx
 * @returns {ChainPayment | null}
 */
export function namedPayment(receipt, tx) {
	const named = chainPaymentsOf(receipt);
	const arrival = named.length ? arrivalOf(tx) : '';
	return arrival ? (named.find((p) => normalizeTxRef(p.tx) === arrival) ?? null) : null;
}

/**
 * Whether a booking's value is what the page asked for, near enough.
 *
 * @param {number} cents
 * @param {ChainPayment} named
 */
export const worthNamed = (cents, named) =>
	Math.abs(Math.abs(cents) - named.cents) <= named.cents * NAMED_TOLERANCE;

/**
 * What a booking paid of an invoice through its payment page, in the invoice's
 * currency: the amount the page asked for, as long as the booking is worth
 * about that. Null for every other booking, which counts with its own amount.
 *
 * @param {Rec | null | undefined} receipt
 * @param {Rec} tx
 * @param {string} [currency] the invoice's
 * @returns {number | null} cents
 */
export function paidOnPage(receipt, tx, currency = 'EUR') {
	if (String(tx.currency ?? 'EUR').toUpperCase() !== currency.toUpperCase()) return null;
	const named = namedPayment(receipt, tx);
	return named && worthNamed(Number(tx.amountCents ?? 0), named) ? named.cents : null;
}
