// SPDX-License-Identifier: AGPL-3.0-or-later
// What an amount of money costs in an asset, at a rate, for a while.
//
//   unitsFor({ cents: 1190, rate: '90000', decimals: 8 })     // 13223n satoshis
//   createQuote({ amount: '11.90', rate: '0.92', decimals: 6, validSeconds: 900, source })
//
// Exact: amounts are integers of the smallest unit or decimal strings, never
// floats, and the result is rounded up to the next whole unit, never below
// one, so what is paid is never less than what is owed.
//
// The rate says how much of the amount's currency one whole coin costs: EUR
// per BTC, EUR per USDC, USD per BTC. Where it comes from is the caller's
// business (btc-quote.js reads one); a quote keeps its source and time.

/** A plain decimal: digits, and a fraction after a point. */
const DECIMAL = /^(\d+)(?:\.(\d+))?$/;

/**
 * A positive decimal as an integer and its places: "90000.5" → { n: 900005n, places: 1 }.
 * @param {string} text @param {string} what named in the error
 */
function decimalOf(text, what) {
	const m = typeof text === 'string' ? DECIMAL.exec(text) : null;
	if (!m) throw new Error(`not a plain decimal: the ${what}`);
	const n = BigInt(m[1] + (m[2] ?? ''));
	if (n <= 0n) throw new Error(`the ${what} must be above zero`);
	return { n, places: (m[2] ?? '').length };
}

/** @param {number | bigint} cents */
function centsOf(cents) {
	if (typeof cents !== 'bigint' && !Number.isSafeInteger(cents))
		throw new Error('the cents are not a whole number');
	const n = BigInt(cents);
	if (n <= 0n) throw new Error('the cents must be above zero');
	return { n, places: 2 };
}

/**
 * @typedef {object} Owed an amount of money: one of the two
 * @property {string} [amount] a decimal of the currency, e.g. "11.90"
 * @property {number | bigint} [cents] hundredths of the currency, e.g. 1190
 */

/**
 * An amount of money in the smallest units of an asset, rounded up; at least one.
 *
 * @param {Owed & { rate: string, decimals: number }} o rate: the price of one whole coin in the
 *   amount's currency; decimals: the asset's (BTC 8, USDC 6, USDFC 18)
 * @returns {bigint}
 */
export function unitsFor({ amount, cents, rate, decimals }) {
	if ((amount === undefined) === (cents === undefined))
		throw new Error('name the amount or the cents, one of the two');
	if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36)
		throw new Error('the decimals of the asset are a whole number');
	const owed =
		cents === undefined
			? decimalOf(/** @type {string} */ (amount), 'amount')
			: centsOf(/** @type {number | bigint} */ (cents));
	const price = decimalOf(rate, 'rate');
	// units = amount / rate × 10^decimals, with each decimal = n / 10^places
	const numerator = owed.n * 10n ** BigInt(price.places + decimals);
	const denominator = price.n * 10n ** BigInt(owed.places);
	return (numerator + denominator - 1n) / denominator;
}

/**
 * @typedef {object} Quote
 * @property {bigint} units what to pay, in the asset's smallest unit
 * @property {string} rate the rate it was made at
 * @property {string} source where the rate comes from, for the record
 * @property {string} at when it was made, ISO
 * @property {string} validUntil how long it holds, ISO
 */

/**
 * What an amount costs now, and until when that holds.
 *
 * @param {Owed & { rate: string, decimals: number, validSeconds: number, source?: string, now?: () => Date }} o
 * @returns {Quote}
 */
export function createQuote({ validSeconds, source = '', now = () => new Date(), rate, ...owed }) {
	if (!Number.isSafeInteger(validSeconds) || validSeconds < 1)
		throw new Error('a quote holds a whole number of seconds');
	const at = now();
	return {
		units: unitsFor({ ...owed, rate }),
		rate,
		source,
		at: at.toISOString(),
		validUntil: new Date(at.getTime() + validSeconds * 1000).toISOString()
	};
}

/**
 * Whether a quote still holds: up to and at its end, plus a grace the caller allows.
 *
 * @param {Pick<Quote, 'at' | 'validUntil'>} quote
 * @param {{ now?: () => Date, graceSeconds?: number }} [o]
 */
export function quoteHolds(quote, { now = () => new Date(), graceSeconds = 0 } = {}) {
	const end = Date.parse(quote.validUntil);
	return Number.isFinite(end) && now().getTime() <= end + graceSeconds * 1000;
}

const SATOSHI_DECIMALS = 8;

/**
 * A USD price in whole satoshis at a rate, rounded up; never less than one.
 * "$0.005" at "90000" is 6, "$0.10" is 112, "$1.20" is 1334.
 *
 * @param {string} price e.g. "$0.005"
 * @param {string} usdPerBtc a positive decimal, e.g. "90000.1"
 * @returns {bigint}
 */
export function satsFor(price, usdPerBtc) {
	const usd = /^\$(\d+(?:\.\d{1,6})?)$/.exec(price);
	if (!usd) throw new Error(`not a USD price: ${price}`);
	if (!/^\d{1,9}(\.\d{1,8})?$/.test(usdPerBtc) || Number(usdPerBtc) <= 0)
		throw new Error('not a BTC/USD rate');
	if (Number(usd[1]) <= 0) throw new Error(`not a price: ${price}`);
	return unitsFor({ amount: usd[1], rate: usdPerBtc, decimals: SATOSHI_DECIMALS });
}
