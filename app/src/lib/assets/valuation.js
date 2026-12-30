// A crypto movement becomes a booking in euros.
//
// Belege books in EUR cents, as the bank accounts do: `amountCents` is what
// the movement was worth on its day. Next to it the transaction keeps what
// actually moved and how the euro amount came about, so the booking can be
// checked (GoBD) and recomputed:
//
//   asset      the symbol (registry.js)
//   quantity   integer of the smallest unit, signed, as a string (quantity.js)
//   decimals   the asset's decimals, kept so the record explains itself
//   valuation  { rate, currency: 'EUR', source, at, precision?, usdRate? }: EUR per
//              whole unit, from which source, for which moment
//              (packages/rates/src/rates.js); `precision: 'time'` when the
//              price is of the booking's own moment (a block's time, the
//              exchange's trade time; `at` is then the trade's or the hour's
//              moment), `'day'` when that moment was asked but only the
//              day's rate was found. Without it: the day's rate, as before.
//              `usdRate`, USD per whole unit, where the source named one
//              (CoinGecko, Kraken's USD pair) – what a crypto payment of a
//              USD invoice paid in dollars (instalments.js)

import { intlLocale, t } from '../i18n/index.js';
import { formatDate } from '../bank/format.js';
import { assetOf } from './registry.js';
import { rateOriginOf, rateOriginText } from './rate-origin.js';
import { formatQuantity, groupDigits, separators, valueCents } from './quantity.js';

/**
 * @typedef {object} Rate what the bridge answers for GET /rates
 * @property {string} asset
 * @property {string} date YYYY-MM-DD
 * @property {'EUR'} currency
 * @property {string} rate EUR per whole unit, a decimal string
 * @property {string | null} usdRate USD per whole unit, when the source has it
 * @property {'coingecko' | 'kraken' | 'ecb' | 'cbr' | 'nbk' | 'cbr-cross' | 'trade' | 'dex' | 'migration' | 'swap' | 'manual'} source
 *   `trade`: the price of the trade itself (what was paid for the asset);
 *   `dex`: a DEX pool's price at the booking's block (#163);
 *   `migration`: a replacement token, worth the holding burned for it (#162);
 *   `swap`: derived from the other side of a swap linked over two transactions (#1115)
 * @property {string} at the moment the rate is for, ISO 8601
 * @property {string} [ref] `dex`: `uniswap-v2:<pool>@<block>` (V4: the pool id);
 *   `kraken-trade:<id>` Kraken's trade, `kraken-ohlc:15m` Kraken's 15-minute candle, `kraken-ohlc:vwap` its day's VWAP
 * @property {'time' | 'block' | 'day'} [precision] only when the booking's moment was asked:
 *   `time` the price at that moment, `day` the day's rate instead
 * @property {string} [askedAt] the minute asked (the booking's), beside `at`, the price's own moment
 * @property {string} [pair] the Kraken pair a price at a moment came from, e.g. `XMRUSD`
 * @property {Via} [via] a price in USD turned into euros with the ECB's rate of a day
 */

/**
 * @typedef {object} Via
 * @property {'USD'} quote
 * @property {string} price USD per whole unit
 * @property {string} perEur USD per EUR, the ECB reference rate
 * @property {'ecb'} fxSource
 * @property {string} fxDay YYYY-MM-DD of that reference rate
 */

/**
 * @typedef {object} Valuation
 * @property {string} rate
 * @property {'EUR'} currency
 * @property {Rate['source']} source
 * @property {string} at
 * @property {string} [usdRate] USD per whole unit, from the same source and moment, where it named one
 * @property {string} [ref] `dex`: the pool and block, `uniswap-v2:<pool>@<block>` (V4: the pool id);
 *   `swap`: the id of the booking that values the swap
 * @property {Valuation} [market] `swap`: the booking's own market valuation, where it had one
 * @property {'time' | 'block' | 'day'} [precision] see Rate
 * @property {string} [askedAt] see Rate
 * @property {string} [pair] see Rate
 * @property {Via} [via] see Rate
 * @property {import('./rate-origin.js').RateOrigin} [origin] `manual`: where the person has the rate from
 */

/** Sources whose rate is a market price of a day or of a moment (not a trade, a pool, a hand). */
export const MARKET_SOURCES = Object.freeze(['coingecko', 'kraken']);

/**
 * A booking's moment to price it at: its ISO time, where it has a real one –
 * not a day's midnight standing in for a time nobody knows (the day's rate
 * is that moment anyway).
 *
 * @param {unknown} time
 * @returns {string | null}
 */
export function bookingMoment(time) {
	if (typeof time !== 'string') return null;
	if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/.test(time)) {
		return null;
	}
	const ms = Date.parse(time);
	if (Number.isNaN(ms) || ms % 86_400_000 === 0) return null;
	return time;
}

/** How a source is named in German documents (the Eigenbeleg); the app's own words are in the catalogue. */
export const SOURCE_NAMES = Object.freeze({
	coingecko: 'CoinGecko',
	kraken: 'Kraken',
	ecb: 'EZB-Referenzkurs',
	cbr: 'Referenzkurs der Bank of Russia',
	nbk: 'Referenzkurs der Nationalbank Kasachstans',
	// eslint-disable-next-line belege/no-german -- German documents stay German (#192)
	'cbr-cross': 'Kreuzkurs über RUB (Bank of Russia)',
	trade: 'Preis des Handels',
	dex: 'DEX-Pool',
	migration: 'Wert der verbrannten alten Token',
	// eslint-disable-next-line belege/no-german -- German documents stay German (#192)
	swap: 'aus dem Tausch abgeleitet (kein Marktkurs)',
	manual: 'von Hand eingetragen'
});

/**
 * The transaction fields for a movement of `units` of `asset`, valued at `rate`.
 * `decimals` defaults to the asset's (registry.js); an exchange that keeps
 * more digits (Kraken: 10 for BTC) passes its own, and may then also name an
 * asset Belege does not list.
 *
 * @param {{ asset: string, units: string, rate: Pick<Rate, 'rate' | 'source' | 'at' | 'ref' | 'precision' | 'askedAt' | 'pair' | 'via'> & { usdRate?: string | null }, decimals?: number }} params
 */
export function valuedFields({ asset, units, rate, decimals }) {
	const known = assetOf(asset);
	const digits = decimals ?? known?.decimals;
	if (!Number.isInteger(digits) || !/^[A-Z0-9]{2,10}$/i.test(asset)) {
		throw new Error(`Unknown asset: ${asset}`);
	}
	return {
		amountCents: valueCents(units, /** @type {number} */ (digits), rate.rate),
		currency: 'EUR',
		asset: known?.symbol ?? asset.toUpperCase(),
		quantity: String(units),
		decimals: /** @type {number} */ (digits),
		/** @type {Valuation} */
		valuation: {
			rate: rate.rate,
			currency: 'EUR',
			source: rate.source,
			at: rate.at,
			...(typeof rate.usdRate === 'string' && /^\d+(?:\.\d+)?$/.test(rate.usdRate)
				? { usdRate: rate.usdRate }
				: {}),
			...(rate.ref ? { ref: rate.ref } : {}),
			...(rate.precision === 'time' || rate.precision === 'block' || rate.precision === 'day'
				? { precision: rate.precision }
				: {}),
			// How a price at a moment was found: kept, so the booking explains itself.
			...(rate.precision === 'time' && typeof rate.askedAt === 'string'
				? { askedAt: rate.askedAt }
				: {}),
			...(rate.precision === 'time' && typeof rate.pair === 'string' ? { pair: rate.pair } : {}),
			...(rate.precision === 'time' && rate.via
				? {
						via: {
							quote: rate.via.quote,
							price: rate.via.price,
							perEur: rate.via.perEur,
							fxSource: rate.via.fxSource,
							fxDay: rate.via.fxDay
						}
					}
				: {})
		}
	};
}

/**
 * Value a movement with the rate of its day.
 *
 * @param {{ asset: string, units: string, date: string }} movement
 * @param {(asset: string, date: string) => Promise<Rate>} getRate usually the bridge client's `rate`
 */
export async function valueMovement({ asset, units, date }, getRate) {
	const known = assetOf(asset);
	if (!known) throw new Error(`Unknown asset: ${asset}`);
	return valuedFields({ asset: known.symbol, units, rate: await getRate(known.symbol, date) });
}

/**
 * EUR per whole unit when `cents` bought or sold `units`: the price of a
 * trade, as a decimal string with up to 12 decimals.
 *
 * @param {number} cents
 * @param {string} units
 * @param {number} decimals
 */
export function tradeRate(cents, units, decimals) {
	const q = BigInt(units) < 0n ? -BigInt(units) : BigInt(units);
	if (q === 0n) throw new Error('A trade of nothing has no price.');
	const c = BigInt(Math.abs(cents));
	const digits = 12n;
	// cents / 100 / (q / 10^decimals), with 12 decimals, rounded half up
	const scaled = (c * 10n ** BigInt(decimals) * 10n ** digits * 10n) / (100n * q);
	const rounded = (scaled + 5n) / 10n;
	const s = rounded.toString().padStart(Number(digits) + 1, '0');
	const out = `${s.slice(0, -Number(digits))}.${s.slice(-Number(digits))}`;
	return out.replace(/0+$/, '').replace(/\.$/, '');
}

/** @param {Record<string, any>} tx */
export function hasQuantity(tx) {
	return typeof tx?.quantity === 'string' && Boolean(tx.asset);
}

/**
 * `0,015 BTC`, or '' for a transaction without a crypto quantity.
 *
 * @param {Record<string, any>} tx
 * @param {string} [locale] DOCUMENT_LOCALE for documents
 */
export function quantityText(tx, locale = intlLocale()) {
	if (!hasQuantity(tx)) return '';
	const decimals = Number.isInteger(tx.decimals) ? tx.decimals : assetOf(tx.asset)?.decimals;
	if (!Number.isInteger(decimals)) return '';
	return formatQuantity(tx.quantity, /** @type {number} */ (decimals), tx.asset, { locale });
}

/**
 * `60123.4` → `60.123,40` (German), `60,123.40` (English): at least two
 * decimals, every further significant one.
 *
 * @param {string} rate
 * @param {string} [locale] DOCUMENT_LOCALE for documents
 */
export function formatRate(rate, locale = intlLocale()) {
	const [int, frac = ''] = String(rate).split('.');
	return `${groupDigits(int, locale)}${separators(locale).decimal}${frac.replace(/0+$/, '').padEnd(2, '0')}`;
}

/**
 * A rate to read, not to calculate with: at most six significant digits, at
 * least two decimals – `1,1138`, `60.123,40`, `0,000012346`. The full rate
 * stays in the books and on hover.
 *
 * @param {string} rate
 * @param {string} [locale]
 */
export function formatRateShort(rate, locale = intlLocale()) {
	const [int, frac = ''] = String(rate).split('.');
	const whole = int.replace(/^-?0+(?=\d)/, '');
	const intDigits = /^-?0$/.test(int) ? 0 : whole.replace('-', '').length;
	// Below one, count from the first digit that is not zero.
	const lead = intDigits ? 0 : (/^0*/.exec(frac)?.[0].length ?? 0);
	const keep = Math.max(2, intDigits ? 6 - intDigits : lead + 6);
	const cut = frac.slice(0, keep).replace(/0+$/, '');
	return formatRate(cut ? `${int}.${cut}` : int, locale);
}

/**
 * A rate for a document's rate column (#1220): rounded half up to six
 * significant digits, yet to no fewer than two decimals (a cent stays a cent), never cut off with "…" –
 * `1,11380`, `60.123,40`, `0,0000123457`, `1.234.567,10`. As Eigenbeleg's
 * statement shows its rates (`deRate`). Only what is shown: every amount is
 * computed from the stored rate, with every digit.
 *
 * @param {string} rate a plain decimal, `60123.4012`
 * @param {string} [locale] DOCUMENT_LOCALE for documents
 * @param {number} [digits] significant digits
 */
export function formatRateRounded(rate, locale = intlLocale(), digits = 6) {
	const s = String(rate);
	if (!/^\d+(\.\d+)?$/.test(s)) return s;
	const [int, frac = ''] = s.split('.');
	const whole = int.replace(/^0+(?=\d)/, '');
	// Below one, count from the first digit that is not zero.
	const places =
		whole !== '0'
			? Math.max(2, digits - whole.length)
			: (/^0*/.exec(frac)?.[0].length ?? 0) + digits;
	if (frac.length <= places) return formatRate(`${whole}.${frac}`, locale);
	const scaled = BigInt(whole + frac.slice(0, places)) + (Number(frac[places]) >= 5 ? 1n : 0n);
	const text = scaled.toString().padStart(places + 1, '0');
	const rounded = places ? `${text.slice(0, -places)}.${text.slice(-places)}` : text;
	return formatRate(rounded, locale);
}

/**
 * The placeholder of the "EUR per unit" field: the rate the booking has, as it
 * is typed – the locale's decimal mark, no grouping (a grouping mark before
 * three digits is what the field refuses as ambiguous, parseRateInput; the
 * decimal mark before three digits it reads as decimals) – or nothing when it
 * has none. Never a fixed example: one number cannot be right for BTC and for a
 * cent token at once.
 *
 * @param {string | null | undefined} rate
 * @param {string} [locale]
 */
export function rateInputPlaceholder(rate, locale = intlLocale()) {
	if (typeof rate !== 'string' || !/^\d+(\.\d+)?$/.test(rate)) return '';
	return rate.replace('.', separators(locale).decimal);
}

/**
 * ` (Uniswap V2, Pool 0x1234…abcd, Block 123)` from a `dex` rate's ref, or ''.
 *
 * @param {unknown} ref
 */
function poolText(ref) {
	// V2/V3 name a pool contract; V4 a pool id in its one PoolManager.
	const m = /^uniswap-v([234]):(0x[0-9a-f]{40}|0x[0-9a-f]{64})@(\d+)$/.exec(String(ref ?? ''));
	if (m) return ` (Uniswap V${m[1]}, Pool ${m[2].slice(0, 6)}…${m[2].slice(-4)}, Block ${m[3]})`;
	const burn = /^0x[0-9a-f]{64}$/.exec(String(ref ?? ''));
	return burn ? ` (Burn Tx ${burn[0].slice(0, 8)}…${burn[0].slice(-4)})` : '';
}

/**
 * `60.123,40 EUR je BTC · Kurs um 20:05 UTC, 01.09.2026 (Kraken, Handel 42)`
 * for a price at the booking's moment, `… · Tageskurs (Eröffnung) · CoinGecko,
 * 01.09.2026` for a day's market rate, `… · EZB-Referenzkurs, 01.09.2026 00:00
 * UTC` for any other, or ''.
 *
 * @param {Record<string, any>} tx
 * @param {{ short?: boolean }} [options] `short`: the rate in at most six significant digits
 */
export function valuationText(tx, { short = false } = {}) {
	const v = tx?.valuation;
	if (!hasQuantity(tx) || !v?.rate) return '';
	const source = Object.hasOwn(SOURCE_NAMES, v.source)
		? t(`assets.sources.${v.source}`)
		: String(v.source ?? '');
	const at = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(v.at ?? ''));
	const rate = short ? formatRateShort(v.rate) : formatRate(v.rate);
	const asset = String(tx.asset ?? '');
	if (at && MARKET_SOURCES.includes(v.source)) {
		const date = formatDate(`${at[1]}-${at[2]}-${at[3]}`);
		// The price of the booking's own moment: when, and which trade or hour.
		if (v.precision === 'time') {
			const trade = /^kraken-trade:(\d{1,20})$/.exec(String(v.ref ?? ''));
			const pair = /^([A-Z0-9]{2,12})(EUR|USD)$/.exec(String(v.pair ?? ''));
			const asked = /^\d{4}-\d{2}-\d{2}T(\d{2}):(\d{2})/.exec(String(v.askedAt ?? ''));
			const fxDay = /^\d{4}-\d{2}-\d{2}$/.test(String(v.via?.fxDay ?? '')) ? v.via.fxDay : '';
			return t('assets.valuationLineTime', {
				rate,
				asset,
				time: `${at[4]}:${at[5]}`,
				date,
				// The pair it came from, where it is not the plain EUR one: Kraken XMR/USD.
				source: pair && pair[2] === 'USD' ? `${source} ${pair[1]}/${pair[2]}` : source,
				detail: [
					trade
						? t('assets.valuationTrade', { id: trade[1] })
						: v.ref === 'kraken-ohlc:15m'
							? t('assets.valuationQuarter')
							: '',
					fxDay ? t('assets.valuationVia', { day: formatDate(fxDay) }) : '',
					// The price's moment is not the booking's: say when the booking was.
					asked && `${asked[1]}:${asked[2]}` !== `${at[4]}:${at[5]}`
						? t('assets.valuationAsked', { time: `${asked[1]}:${asked[2]}` })
						: ''
				].join('')
			});
		}
		// The day's rate: its opening price (00:00 UTC, or the day's first trade), or Kraken's VWAP.
		return t(
			v.ref === 'kraken-ohlc:vwap' ? 'assets.valuationLineDayVwap' : 'assets.valuationLineDay',
			{
				rate,
				asset,
				source,
				date
			}
		);
	}
	// By hand: where the person has it from, in the full line; the short one stays short.
	const origin = short ? null : rateOriginOf(v);
	const when = at ? `${formatDate(`${at[1]}-${at[2]}-${at[3]}`)} ${at[4]}:${at[5]} UTC` : '';
	return t('assets.valuationLine', {
		rate: short ? formatRateShort(v.rate) : formatRate(v.rate),
		asset: String(tx.asset ?? ''),
		source: `${source}${poolText(v.ref)}${origin ? ` (${rateOriginText(origin)})` : ''}`,
		when: when ? `, ${when}` : ''
	});
}

/**
 * A stored bank movement kept in another currency without a euro value: what
 * a Hibiscus account in that currency brought before #1239. Its amount is not
 * euros, so it is counted nowhere as such and does not go into an export.
 *
 * @param {Record<string, any>} tx
 */
export function notInEuros(tx) {
	return (
		!tx.deleted &&
		typeof tx.currency === 'string' &&
		tx.currency !== '' &&
		tx.currency !== 'EUR' &&
		typeof tx.quantity !== 'string'
	);
}
