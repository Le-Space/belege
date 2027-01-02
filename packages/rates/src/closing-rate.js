// SPDX-License-Identifier: AGPL-3.0-or-later
// The closing rate of an asset at a balance-sheet date, for the list of
// holdings in the annual accounts (belege#1193). Which rate counts is the
// company's and its tax adviser's decision; this gives the one set, and says
// where it is from and for which moment:
//
//   manual   a rate set by hand, with the reason (a market closed that day,
//            the adviser's figure); `at` is the cut-off
//   peg      a stablecoin worth one US dollar by design (USDC, USDT): 1 USD
//            in euros by the ECB reference rate of the date, or the last
//            before it – the market's wobble around the peg is no value of
//            its own (`via` keeps the way: price 1 USD, USD per EUR, the ECB
//            day)
//   reference a currency held in a bank account (§ 256a HGB): the ECB
//            reference rate of the date, or the last one before it (`at`
//            says which day; `fxDay` too), as the Devisenkassamittelkurs
//   market   the price at the cut-off minute: Kraken's EUR pair first (its
//            15-minute candle, else its first trade at or after the minute,
//            else its USD pair through the ECB), else CoinGecko's nearest
//            point, else the day's rate (`precision: 'day'`) – as
//            rates.js's `rate(…, { at })` gives it. A token by its contract
//            that no market prices: its Uniswap pool at the last block at or
//            before the cut-off (`pool`: which one, the block, the price in
//            ETH or USDC and that one's euro rate at the cut-off minute)
//
// `rate` is handed in: a rate service's (createRateService) or a client's
// that asks one (Belege's bridge), the same signature. Nothing about the
// holdings leaves: a request names an asset, a day and a minute.

/**
 * 1 / rate with 12 decimals, as rates.js's `invert` (kept apart so this file
 * needs nothing of the rate service).
 *
 * @param {string} rate
 */
function invert(rate) {
	const [int, frac = ''] = rate.split('.');
	const value = BigInt(int + frac);
	if (value === 0n) throw new Error('rate is zero');
	const q = (10n ** BigInt(frac.length) * 10n ** 13n) / value;
	const s = ((q + 5n) / 10n).toString().padStart(13, '0');
	return `${s.slice(0, -12)}.${s.slice(-12)}`.replace(/0+$/, '').replace(/\.$/, '');
}

/** Stablecoins worth one US dollar by design, valued as 1 USD unless the caller says otherwise. */
export const USD_PEGGED = Object.freeze(['USDC', 'USDT']);

const DECIMAL = /^\d+(\.\d+)?$/;

/**
 * @typedef {object} Cutoff
 * @property {string} date YYYY-MM-DD in the books' time zone
 * @property {string} instant the cut-off, ISO 8601 UTC
 * @property {string} [timeZone]
 */

/**
 * @typedef {object} ClosingRate
 * @property {string} asset
 * @property {string} rate EUR per whole unit
 * @property {'manual' | 'peg' | 'reference' | 'market'} basis how it was set
 * @property {string} source who gave the figure: `manual`, `ecb`, `kraken`, `coingecko`, `dex` (a pool), …
 * @property {string} at the moment the figure is for, ISO 8601
 * @property {string} askedAt the cut-off it was asked for
 * @property {string} [reason] a rate set by hand
 * @property {string} [ref]
 * @property {string} [pair]
 * @property {'time' | 'block' | 'day'} [precision]
 * @property {{ quote: 'USD', price: string, perEur: string, fxSource: 'ecb', fxDay: string }} [via]
 * @property {string} [fxDay] a reference rate: the day it is of, YYYY-MM-DD
 * @property {string} [perEur] a reference rate: the currency's units per euro, as the ECB quotes it
 * @property {import('./rate-store.js').PoolOrigin} [pool] a token's pool (source `dex`): all it
 *   takes to compute the rate again
 */

/**
 * @typedef {(asset: string, date: string, options?: Record<string, any>) => Promise<Record<string, any>>} RateFn
 */

/**
 * The closing rate of one asset.
 *
 * @param {RateFn} rate `rate(asset, date, { at, prefer, contract, chain })`
 * @param {object} p
 * @param {string} p.asset
 * @param {Cutoff} p.cutoff
 * @param {{ rate: string, reason: string } | null} [p.manual] a rate set by hand; a reason is required
 * @param {readonly string[]} [p.pegged] assets valued as 1 USD; USD_PEGGED by default
 * @param {boolean} [p.reference] a currency: the reference rate of the date (§ 256a HGB)
 * @param {string | null} [p.contract] a token by its contract (with `chain`)
 * @param {string | null} [p.chain]
 * @param {number | null} [p.decimals] the token's: with them its pool counts where no market has a rate
 * @returns {Promise<ClosingRate>}
 */
export async function closingRate(
	rate,
	{
		asset,
		cutoff,
		manual = null,
		pegged = USD_PEGGED,
		reference = false,
		contract = null,
		chain = null,
		decimals = null
	}
) {
	if (
		!/^\d{4}-\d{2}-\d{2}$/.test(String(cutoff?.date)) ||
		!Number.isFinite(Date.parse(cutoff?.instant))
	)
		throw new Error('a cutoff needs a date and an instant');
	const askedAt = cutoff.instant;
	if (manual) {
		const reason = String(manual.reason ?? '').trim();
		if (!DECIMAL.test(String(manual.rate))) throw new Error('a rate set by hand must be a decimal');
		if (!reason) throw new Error('a rate set by hand needs a reason');
		return {
			asset,
			rate: String(manual.rate),
			basis: 'manual',
			source: 'manual',
			at: askedAt,
			askedAt,
			reason
		};
	}
	if (reference) {
		// The day's rate, no minute: the reference rate of the date or the last before it.
		const r = await rate(asset, cutoff.date);
		const fxDay = String(r.at).slice(0, 10);
		if (fxDay > cutoff.date) throw new Error(`reference rate after the date: ${fxDay}`);
		return {
			asset,
			rate: String(r.rate),
			basis: 'reference',
			source: String(r.source),
			at: String(r.at),
			askedAt,
			fxDay,
			perEur: invert(String(r.rate))
		};
	}
	if (pegged.includes(asset)) {
		const usd = await rate('USD', cutoff.date);
		return {
			asset,
			rate: String(usd.rate),
			basis: 'peg',
			source: String(usd.source),
			at: String(usd.at),
			askedAt,
			via: {
				quote: 'USD',
				price: '1',
				perEur: invert(String(usd.rate)),
				fxSource: 'ecb',
				fxDay: String(usd.at).slice(0, 10)
			}
		};
	}
	// The minute of the cut-off: 23:59:59 asks 23:59.
	const minute = new Date(Math.floor(Date.parse(askedAt) / 60_000) * 60_000).toISOString();
	const r = await rate(asset, cutoff.date, {
		// A pool is read at the last block at or before the cut-off itself, to the second.
		at: contract ? askedAt : minute,
		prefer: 'kraken',
		...(contract ? { contract, chain } : {}),
		...(contract && Number.isInteger(decimals) ? { decimals, closing: true } : {})
	});
	return {
		asset,
		rate: String(r.rate),
		basis: 'market',
		source: String(r.source),
		at: String(r.at),
		askedAt,
		...(r.ref ? { ref: String(r.ref) } : {}),
		...(r.pair ? { pair: String(r.pair) } : {}),
		...(r.precision ? { precision: r.precision } : {}),
		...(r.via ? { via: r.via } : {}),
		...(r.pool ? { pool: r.pool } : {})
	};
}

/**
 * The closing rates of several assets, one after another (a source's limits
 * are the service's to keep). An asset whose rate is not found gets its
 * error instead (with its `code`, rates.js NO_RATE, where it has one), so one
 * missing rate does not hide the others.
 *
 * @param {RateFn} rate
 * @param {object} p
 * @param {string[]} p.assets
 * @param {Cutoff} p.cutoff
 * @param {Record<string, { rate: string, reason: string }>} [p.manual] by asset
 * @param {readonly string[]} [p.pegged]
 * @param {readonly string[]} [p.reference] currencies valued at the reference rate of the date
 * @param {Record<string, { contract: string, chain: string, decimals?: number }>} [p.tokens] by asset
 * @returns {Promise<Record<string, ClosingRate | { error: string, code?: string }>>}
 */
export async function closingRates(
	rate,
	{ assets, cutoff, manual = {}, pegged, reference = [], tokens = {} }
) {
	/** @type {Record<string, ClosingRate | { error: string, code?: string }>} */
	const out = {};
	for (const asset of [...new Set(assets)].sort()) {
		try {
			out[asset] = await closingRate(rate, {
				asset,
				cutoff,
				manual: Object.hasOwn(manual, asset) ? manual[asset] : null,
				pegged,
				reference: reference.includes(asset),
				contract: tokens[asset]?.contract ?? null,
				chain: tokens[asset]?.chain ?? null,
				decimals: tokens[asset]?.decimals ?? null
			});
		} catch (error) {
			const code = /** @type {any} */ (error)?.code;
			out[asset] = {
				error: error instanceof Error ? error.message : String(error),
				...(typeof code === 'string' ? { code } : {})
			};
		}
	}
	return out;
}
