// SPDX-License-Identifier: AGPL-3.0-or-later
// Exchange rates for the day of a booking: how many euros one unit of an
// asset was worth. The one definition of "the rate of a day" for Le Space's
// tools (Belege, the Eigenbeleg API and web UI; Le-Space/eigenbeleg-agent#6,
// decided 2026-11-06: the price at 00:00 UTC).
//
// It runs wherever `fetch` reaches the sources. Belege's browser cannot ask
// CoinGecko, Kraken or the ECB itself (CORS, and the CoinGecko key stays in
// the keychain), so there the bridge runs it; the caller hands in `fetch` and
// the keys (`coingeckoKey`, and the Alchemy key for dex-rate.js).
//
// What "the rate of a day" means, the same for every source:
//   - a crypto asset: its price at 00:00 UTC of that day
//       1. CoinGecko /coins/{id}/history (its daily snapshot at 00:00 UTC)
//       2. failing that, Kraken's daily candle of that day: its volume-weighted
//          average price (VWAP; `dayPrice: 'open'` for its open instead)
//       3. a day before Kraken's daily candles: Kraken's first trade of the pair
//          at or after 00:00 UTC of that day – the price the candle would have
//          opened with; none on that day, no rate
//     CoinGecko's public and demo API answer for the last 365 days only. Kraken
//     answers one call with its last 720 daily candles; the completed ones are
//     kept per pair, so a wallet with bookings on many days costs one Kraken
//     call per asset, not one per day – Kraken's public API refuses more than a
//     handful in a row ("EGeneral:Too many requests"), and those days then had
//     no rate at all. A day older than the candles costs one call to Kraken's
//     trade history, one at a time and spaced, for the same reason – and only
//     that call: the candles are not loaded for it. Candles that could not be
//     read are not asked again for a minute, so a burst of bookings does not
//     wait through Kraken's retries once for each.
//     With `prefer: 'kraken'` (a booking on the Kraken exchange) the order
//     turns: Kraken's own EUR price first, CoinGecko as the fallback; and
//     Kraken can then price any asset it trades against EUR (`<SYMBOL>EUR`),
//     also one Belege does not list yet.
//     A period of days (`rates(asset, from, to)`, for a chart of two months):
//     CoinGecko /coins/{id}/market_chart/range with `interval=daily` answers
//     with one point per day at 00:00 UTC – the same figure /history gives for
//     that day (compared against the live API on 2026-11-21, digit for digit,
//     EUR and USD) – so a period costs two calls (EUR, USD) instead of one per
//     day, which the public API refuses after about ten. A day without a point
//     goes to Kraken as above; a day neither has stays without a rate.
//   - a crypto asset at a moment (`at`, the booking's own time – a block's,
//     an exchange's trade): the price at that minute, `precision: 'time'`
//       1. Kraken's EUR pair: within its last 7.5 days the open of the
//          15-minute candle the moment falls in, if that quarter had trades
//          (`ref: kraken-ohlc:15m`); otherwise its first trade at or after
//          the moment within 15 minutes (`/0/public/Trades?since=…&count=1`),
//          the trade's own time as `at`, `ref: kraken-trade:<id>`
//       2. unless the EUR pair traded within the minute: the same on Kraken's
//          deeper USD pair (XMR/EUR's next trade can be hours later, XMR/USD
//          trades within a minute), turned into euros with the ECB reference
//          rate of the price's day or the last before it; the one nearer to
//          the moment counts, the EUR pair on a tie; `pair` and `via` keep
//          the way it took
//       3. CoinGecko's market_chart/range around the moment (hourly points,
//          5-minute ones near today; the last 365 days only): the point
//          nearest to it, at most half an hour away
//       4. none: the day's rate as above, `precision: 'day'`
//     `askedAt` is the minute asked: a gap to `at` shows, nothing is passed
//     off as more precise than it is.
//     Invoices for crypto payments state the price at the time of payment,
//     and for VAT the consideration is the euro value when the coins arrive;
//     the day's opening price can be well off that on a volatile day. A
//     currency has no price at a moment: its day's rate, `precision: 'day'`;
//     a token priced by its DEX pool at the booking's block, `precision: 'block'`.
//     A token without a booking's block – a closing rate at a balance-sheet
//     date – by its pool at the last block at or before the moment, times the
//     quote's price at that minute (`pool` in the answer keeps both legs).
//     Only once every market source answered: one that was not reached or
//     refused is an error, never replaced by a pool. And only a price that
//     held: the same pool an hour and half an hour before and after may not
//     be more than MAX_POOL_DEVIATION away.
//     Prices at a moment are kept under their minute once they cannot
//     change any more (a CoinGecko point an hour after it).
//   - a currency: the ECB reference rate of that day, or the last one before
//     it (weekends, holidays), inverted: EUR per unit
//   - RUB: the Bank of Russia's official rate valid on that day (RUB per EUR,
//     set on the working day before), inverted – for every day, also before
//     2022-03-01, when the ECB still published one: the ruble's own central
//     bank, not the ECB
//   - KZT: the National Bank of Kazakhstan's official rate of the day (KZT per
//     EUR), inverted (#325)
//   - a currency neither publishes against the euro, but the Bank of Russia
//     lists (UZS, GEL, AMD, …): a cross rate through the ruble from the same
//     day's file, EUR per unit = (RUB per unit) / (RUB per EUR); marked
//     `cbr-cross`, so nobody takes it for an official EUR rate

//
// A rate into another currency than the euro (`currency`, for a document kept
// in CHF, USD, RUB …; Le-Space/eigenbeleg-agent#72) is that euro rate times
// the currency's units per euro of the day: the ECB reference rate, or the
// last one before it; for RUB the Bank of Russia's official rate valid on the
// day. The answer carries both legs (`eurRate`, `fx`). USD
// too: the euro is converted with the ECB's reference rate for every currency
// but the ruble, also where CoinGecko has a USD price of its own.

// Every answer says which source it came from and for what moment, so a
// booking can show where its euro amount came from.
//
// Rates are decimal strings, never floats: `60123.45`, `0.000012`.
// Nothing about the person's bookings leaves the bridge: a request names an
// asset and a day, nothing else.

import { DEX_CHAINS, POOL_COMPARE_MINUTES, multiplyRates } from './dex-rate.js';

/**
 * @typedef {object} AssetSources
 * @property {string} [coingecko] CoinGecko coin id
 * @property {string} [kraken] Kraken OHLC pair against EUR
 * @property {boolean} [ecb] a currency with an ECB reference rate
 * @property {boolean} [cbr] the Bank of Russia's official rate, where the ECB has none
 * @property {boolean} [nbk] the National Bank of Kazakhstan's official rate against EUR
 * @property {boolean} [cbrCross] a cross rate through the ruble, from the Bank of Russia's daily rates
 */

/**
 * The currencies priced by the ECB reference rate (BGN until the end of 2025;
 * a day without one falls through to the next source). Not RUB, which the ECB
 * quoted until 2022-03-01: the ruble is the Bank of Russia's, for every day.
 */
export const ECB_CURRENCIES = Object.freeze(
	'USD JPY BGN CZK DKK GBP HUF PLN RON SEK CHF ISK NOK TRY AUD BRL CAD CNY HKD IDR ILS INR KRW MXN MYR NZD PHP SGD THB ZAR'.split(
		' '
	)
);

/**
 * The currencies a rate can be given in (`rate(asset, date, { currency })`):
 * the euro, and every currency with an official rate against it from the ECB
 * or, for RUB, the Bank of Russia. A cross rate through the ruble is none.
 */
export const TARGET_CURRENCIES = Object.freeze(['EUR', ...ECB_CURRENCIES, 'RUB']);

/**
 * The currencies the Bank of Russia rates daily and the ECB does not: priced
 * as a cross rate through the ruble (#325). Its SDR line (XDR) is no currency.
 */
export const CBR_CROSS_CURRENCIES = Object.freeze(
	'AED AMD AZN BYN EGP GEL KGS KZT MDL QAR RSD TJS TMT UAH UZS VND'.split(' ')
);

/** The assets the bridge can price, by the symbol the app uses. */
export const RATE_SOURCES = /** @type {Readonly<Record<string, AssetSources>>} */ (
	Object.freeze({
		BTC: { coingecko: 'bitcoin', kraken: 'XBTEUR' },
		ETH: { coingecko: 'ethereum', kraken: 'ETHEUR' },
		USDC: { coingecko: 'usd-coin', kraken: 'USDCEUR' },
		ALEPH: { coingecko: 'aleph' },
		NYM: { coingecko: 'nym', kraken: 'NYMEUR' },
		AKT: { coingecko: 'akash-network', kraken: 'AKTEUR' },
		FIL: { coingecko: 'filecoin', kraken: 'FILEUR' },
		XMR: { coingecko: 'monero', kraken: 'XMREUR' },
		POL: { coingecko: 'polygon-ecosystem-token', kraken: 'POLEUR' },
		// NEAR (Eigenbeleg's NEAR reader) and USDT: CoinGecko first, Kraken's EUR pair after.
		NEAR: { coingecko: 'near', kraken: 'NEAREUR' },
		USDT: { coingecko: 'tether', kraken: 'USDTEUR' },
		// HBAR (the Hedera reader): CoinGecko's id and Kraken's EUR pair, both asked on 2026-12-05.
		HBAR: { coingecko: 'hedera-hashgraph', kraken: 'HBAREUR' },
		// SOL and EURC (the Solana reader): CoinGecko's ids and Kraken's EUR pairs, asked on 2026-12-08.
		// EURC is Circle's euro coin: about 1 EUR, priced by the market, never taken as 1.
		SOL: { coingecko: 'solana', kraken: 'SOLEUR' },
		EURC: { coingecko: 'euro-coin', kraken: 'EURCEUR' },
		// No EUR pair on Kraken; a swap's other side prices it where CoinGecko has no rate (#163).
		USDFC: { coingecko: 'usdfc' },
		...Object.fromEntries(ECB_CURRENCIES.map((c) => [c, { ecb: true }])),
		RUB: { cbr: true },
		...Object.fromEntries(CBR_CROSS_CURRENCIES.map((c) => [c, { cbrCross: true }])),
		// The country's central bank first; the cross rate when it has no answer.
		KZT: { nbk: true, cbrCross: true }
	})
);

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A source that did not answer for the moment – no response, "too many
 * requests" (429) or a server error (5xx) – as against one that answered and
 * has no rate. Kept apart so a booking is not told "no rate found" when the
 * source was only unreachable; `rate` turns it into a RateError with status 503.
 */
class Unreachable extends Error {
	/** @param {string} host @param {string} detail */
	constructor(host, detail) {
		super(`${host}: ${detail}`);
		this.name = 'Unreachable';
		this.detail = detail;
	}
}

/**
 * Run a source and take "unreachable" as no answer, noted in `problems`.
 *
 * @template T
 * @param {() => Promise<T>} ask
 * @param {string[]} problems
 * @returns {Promise<T | null>}
 */
async function soft(ask, problems) {
	try {
		return await ask();
	} catch (error) {
		if (!(error instanceof Unreachable)) throw error;
		if (!problems.includes(error.message)) problems.push(error.message);
		return null;
	}
}

/**
 * "No rate found", with what each source asked said (`tried`) – 503 when a
 * source was not reached, else 502.
 *
 * @param {string} message
 * @param {string[]} problems the sources not reached, `<host>: <why>`
 * @param {string[]} [tried] each source asked and its answer, `<source>: <what it said>`
 */
function notFound(message, problems, tried = []) {
	const why = tried.length ? tried : problems.map((p) => `source unreachable – ${p}`);
	const error = new RateError(
		why.length ? `${message} (${why.join('; ')})` : message,
		problems.length ? 503 : 502
	);
	error.tried = why;
	return error;
}

/**
 * Why a token has no rate, as `RateError.code` – only where every source was
 * asked and answered. A source that was not reached, or refused, gives none of
 * the first two: a caller may keep those and not ask again for a while.
 *   NO_RATE_SOURCE   no source knows the token, whatever the day
 *   NO_RATE_AT_BLOCK no source knows it, and it had no pool (deep enough) at
 *                    the block asked; at another block it may have one
 *   NO_RATE_POOLS_UNASKED no source knows it, and its pools were not looked
 *                    for: no key, or no block given. Not an answer to keep
 *   NO_RATE_POOL_KEY at a moment: no source has one, and its pool there would
 *                    need an Alchemy key
 *   NO_RATE_POOL_UNSTEADY at a moment: its pool has a price, but one that did
 *                    not hold around it (MAX_POOL_DEVIATION)
 */
export const NO_RATE = Object.freeze({
	source: 'NO_RATE_SOURCE',
	atBlock: 'NO_RATE_AT_BLOCK',
	poolsUnasked: 'NO_RATE_POOLS_UNASKED',
	poolKey: 'NO_RATE_POOL_KEY',
	poolUnsteady: 'NO_RATE_POOL_UNSTEADY'
});

/**
 * How far, in percent, a pool's price at a moment may lie from the same
 * pool's within the hour before and after (POOL_COMPARE_MINUTES). A price of a
 * single block can be bent by one trade; one that did not hold is refused.
 */
export const MAX_POOL_DEVIATION = 10;

/**
 * What a source that refused said (a key not accepted, no JSON), as against
 * "not found" or a day outside its range: no answer about the rate.
 */
const REFUSED = /^(HTTP (?!404)\d+|no JSON)$/;

/**
 * The largest distance of `others` from `price`, in percent with two
 * decimals, rounded up; null when one of them has no price.
 *
 * @param {string} price
 * @param {(string | null)[]} others
 */
export function deviationPercent(price, others) {
	const scaled = (/** @type {string} */ d) => {
		const [int, frac = ''] = d.split('.');
		return BigInt(int + frac.slice(0, 18).padEnd(18, '0'));
	};
	const base = scaled(price);
	if (base === 0n) return null;
	let most = 0n;
	for (const o of others) {
		if (o === null) return null;
		const gap = scaled(o) - base;
		const part = ((gap < 0n ? -gap : gap) * 10_000n + base - 1n) / base;
		if (part > most) most = part;
	}
	return Number(most) / 100;
}

export class RateError extends Error {
	/** @param {string} message @param {number} status @param {string | null} [code] one of NO_RATE */
	constructor(message, status, code = null) {
		super(message);
		this.name = 'RateError';
		this.status = status;
		this.code = code;
		/** @type {string[]} each source asked and what it said, when the rate was searched for */
		this.tried = [];
	}
}

/**
 * A number from a JSON API as a plain decimal string, without an exponent.
 *
 * @param {unknown} value
 * @returns {string | null}
 */
export function toDecimal(value) {
	const n = typeof value === 'string' ? Number(value) : value;
	if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return null;
	const plain = String(n);
	if (!/e/i.test(plain)) return plain;
	return n.toFixed(20).replace(/0+$/, '').replace(/\.$/, '');
}

/**
 * `a / b` for two decimal strings, exactly, rounded half up to 12 decimals,
 * trailing zeros dropped: a USD price over USD per EUR without the rounding
 * a reciprocal first would add.
 *
 * @param {string} a
 * @param {string} b not zero
 */
export function divideDecimal(a, b) {
	const parse = (/** @type {string} */ x) => {
		const [int, frac = ''] = String(x).split('.');
		return { n: BigInt(int + frac), scale: frac.length };
	};
	const x = parse(a);
	const y = parse(b);
	if (y.n === 0n) throw new Error('division by zero');
	// (x.n / 10^xs) / (y.n / 10^ys) with 13 decimals, then rounded to 12.
	const q = (x.n * 10n ** BigInt(y.scale + 13)) / (y.n * 10n ** BigInt(x.scale));
	const r = (q + 5n) / 10n;
	const str = r.toString().padStart(13, '0');
	const out = `${str.slice(0, -12)}.${str.slice(-12)}`;
	return out.replace(/0+$/, '').replace(/\.$/, '');
}

/**
 * 1 / rate, as a decimal string with 12 significant digits after the point.
 *
 * @param {string} rate
 */
export function invert(rate) {
	const [int, frac = ''] = rate.split('.');
	const scale = 10n ** BigInt(frac.length);
	const value = BigInt(int + frac);
	if (value === 0n) throw new RateError('rate is zero', 502);
	const digits = 12n;
	const q = (scale * 10n ** digits * 10n) / value; // one extra digit to round
	const rounded = (q + 5n) / 10n;
	const s = rounded.toString().padStart(Number(digits) + 1, '0');
	const out = `${s.slice(0, -Number(digits))}.${s.slice(-Number(digits))}`;
	return out.replace(/0+$/, '').replace(/\.$/, '');
}

/** `2026-09-01` → `01-09-2026` (CoinGecko's date format) */
const ddmmyyyy = (/** @type {string} */ day) => day.split('-').reverse().join('-');

/** A day, `n` days later (earlier for a negative `n`). */
const addDays = (/** @type {string} */ day, /** @type {number} */ n) =>
	new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

/** The first day of the ECB's reference rates (the euro's start). */
export const ECB_FIRST_DAY = '1999-01-04';
/**
 * Where a span of ECB days read from `from` on counts as complete: from the
 * euro's start on, also every day before it – the ECB has no rate there.
 *
 * @param {string} from
 */
const ecbSpanStart = (from) => (from <= ECB_FIRST_DAY ? '1900-01-01' : from);
/**
 * The seed (`seedEcb`) reads a currency's history in spans of this many
 * years: the ECB's data API refuses the whole history in one request (503),
 * and answers a span of years slowly – tens of seconds.
 */
const ECB_SEED_YEARS = 5;
/** A span of the seed without an answer after this long is not read, in ms. */
const ECB_SEED_TIMEOUT_MS = 90_000;
/** Waits before a span of the seed is asked again (503, no answer in time), in ms. */
const ECB_SEED_RETRIES = Object.freeze([5_000, 15_000, 45_000]);
/** How far back from a day its ECB rate may lie (weekends, holidays). */
const ECB_LOOKBACK_DAYS = 7;
/** How many days before and after a day one ECB request reads. */
const ECB_WINDOW_DAYS = 45;
/** How many such windows are kept per currency. */
const ECB_WINDOWS_KEPT = 8;

/** @param {string} day */
const startOfDay = (day) => Math.floor(Date.parse(`${day}T00:00:00Z`) / 1000);

/** The longest period `rates()` answers at once, both ends included. */
export const MAX_RANGE_DAYS = 100;
/**
 * How many days back CoinGecko's public and demo API are asked for a period:
 * they answer for "the past 365 days" counted from the moment of the call, and
 * refuse the whole period (401) when its first day lies before that.
 */
const COINGECKO_DAYS_BACK = 364;

/**
 * Waits before the ECB is asked again after it did not answer for the moment
 * (429, 5xx, no response), in ms. Its data API fails now and then under a burst
 * of requests, and it is the only source of a currency's rate.
 */
const ECB_RETRIES = Object.freeze([1000, 3000]);
/** At most this many requests to one host at a time (CoinGecko, the ECB). */
const PER_HOST = 4;
/** A request that has not answered after this long counts as no answer, in ms. */
const REQUEST_TIMEOUT_MS = 20_000;

/**
 * Kraken's answers that mean "not now", not "no such data": too many requests,
 * its rate limit, a lockout for a while, the service busy or down.
 */
const KRAKEN_BUSY = /too many requests|rate limit|temporary lockout|EService:(Unavailable|Busy)/i;

/** Waits before Kraken is asked again after "too many requests", in ms. */
const KRAKEN_RETRIES = Object.freeze([1000, 2000, 4000, 8000]);
/** The pause between two calls to Kraken's trade history (one per day older than the candles). */
const KRAKEN_TRADES_GAP_MS = 1100;
/**
 * How many daily candles Kraken's OHLC endpoint answers with: the last 720,
 * today's included. A day before them is never in the series, so it goes to
 * the trade history straight away, without loading the series first.
 */
const KRAKEN_CANDLES = 720;
/** A 15-minute candle, in seconds (Kraken's OHLC interval=15). */
const QUARTER_S = 900;
/** How many 15-minute candles Kraken's OHLC endpoint answers with: the last 720, 7.5 days. */
const KRAKEN_QUARTERS = 720;
/**
 * How far after a booking's moment a Kraken trade still counts as the price
 * at that moment, in seconds. A thin pair's first trade can come hours later;
 * that is not the price at the moment, and a deeper pair is asked instead.
 */
const TIME_WINDOW_S = 900;
/**
 * How far from the moment CoinGecko's nearest point may lie, in seconds: its
 * range has hourly points beyond the last day, so half an hour.
 */
const COINGECKO_WINDOW_S = 1800;
/** A booking's moment: ISO 8601 with Z or an offset. */
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;
/**
 * How long Kraken's candles of a pair are not asked again after they could
 * not be read (not reached, refused for good), in ms: a burst of bookings
 * would otherwise pay the whole retry ladder for each of them. Kept in
 * memory only; the store never holds a failure.
 */
const KRAKEN_DOWN_MS = 60_000;

/**
 * CoinGecko's platform ids of the EVM chains a wallet can be on, for a token's
 * rate by its contract (issue #115: a token not in the list).
 */
export const COINGECKO_PLATFORMS = Object.freeze({
	ethereum: 'ethereum',
	base: 'base',
	arbitrum: 'arbitrum-one',
	optimism: 'optimistic-ethereum',
	polygon: 'polygon-pos'
});

/**
 * @param {object} [options]
 * @param {typeof fetch} [options.fetch]
 * @param {() => Promise<string | null>} [options.coingeckoKey] a CoinGecko demo key, if the caller has one
 * @param {() => Date} [options.now]
 * @param {number} [options.cacheSize]
 * @param {(ms: number) => Promise<void>} [options.delay] the wait before Kraken is asked again after it said "too many requests"
 * @param {(answer: { asset: string, date: string, source: string, from?: string }) => void} [options.report]
 *   told of each rate `rate` answers and where from (`source`; `cache` with `from` for a kept one), for a log
 * @param {ReturnType<typeof import('./dex-rate.js').createDexRates> | null} [options.dex]
 *   a token's pool rate at a block, when CoinGecko has none (issue #163)
 * @param {import('./rate-store.js').RateStore | null} [options.store]
 *   rates of completed days already found, asked before any source and kept
 *   for every source that answers (rate-store.js, #1106); in a file with
 *   rate-store-file.js, so they outlive a restart
 * @param {'open' | 'vwap'} [options.dayPrice] what Kraken's daily candle gives as
 *   the day's rate: its volume-weighted average price of the day (the
 *   default; `ref: 'kraken-ohlc:vwap'`, kept in the store as `kraken-vwap`)
 *   or its open (00:00 UTC; kept as `kraken`, apart from the VWAP). A day older than the candles stays the day's
 *   first trade either way; CoinGecko's daily snapshot is not changed.
 */
export function createRateService({
	fetch: f = fetch,
	coingeckoKey = async () => null,
	now = () => new Date(),
	cacheSize = 500,
	dex = null,
	store = null,
	delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
	report = () => {},
	dayPrice = 'vwap'
} = {}) {
	if (dayPrice !== 'open' && dayPrice !== 'vwap') throw new Error('dayPrice must be open or vwap');
	/** Kraken's daily candle gives its VWAP instead of its open. */
	const vwap = dayPrice === 'vwap';
	/** @type {Map<string, Rate>} */
	const cache = new Map();
	/** @type {Map<string, string | null>} `<platform>:<contract>` → CoinGecko coin id */
	const ids = new Map();
	/** @type {Map<string, { from: string, days: { date: string, perEur: string }[] }[]>} currency → the ECB windows read */
	const ecbWindows = new Map();
	/**
	 * The ECB windows being read: a day inside one waits for it instead of
	 * asking the ECB again (forty days of a statement are one or two requests).
	 *
	 * @type {Map<string, { from: string, to: string, read: Promise<{ date: string, perEur: string }[] | null> }[]>}
	 */
	const ecbReading = new Map();
	/** @type {Map<string, Promise<Rate>>} the same rate asked again while it is being found */
	const finding = new Map();
	/** A log's report must never break a rate. @param {Parameters<typeof report>[0]} answer */
	const tell = (answer) => {
		try {
			report(answer);
		} catch {
			// a log only
		}
	};
	/** @type {Map<string, { active: number, waiting: (() => void)[] }>} requests per host */
	const hosts = new Map();

	/**
	 * Run a request with at most PER_HOST of them to its host at a time.
	 *
	 * @template T
	 * @param {string} host
	 * @param {() => Promise<T>} request
	 * @returns {Promise<T>}
	 */
	async function oneOfFew(host, request) {
		let slot = hosts.get(host);
		if (!slot) hosts.set(host, (slot = { active: 0, waiting: [] }));
		const s = slot;
		if (s.active < PER_HOST) s.active++;
		else await new Promise((resolve) => s.waiting.push(() => resolve(undefined)));
		try {
			return await request();
		} finally {
			// The slot goes straight to the next one waiting, or is freed.
			const next = s.waiting.shift();
			if (next) next();
			else s.active--;
		}
	}

	/**
	 * A JSON answer, or null when the source answered without one (404, 401
	 * for a day CoinGecko keeps no more, a body that is no JSON). A source that
	 * did not answer for the moment is asked again after each of `retries` ms,
	 * and then throws Unreachable.
	 *
	 * @param {string} url
	 * @param {Record<string, string>} [headers]
	 * @param {readonly number[]} [retries]
	 * @param {(note: string) => void} [note] told why there is no answer (`HTTP 401`)
	 * @param {{ timeoutMs?: number }} [options] how long to wait for an answer
	 */
	async function getJson(
		url,
		headers = {},
		retries = [],
		note = () => {},
		{ timeoutMs = REQUEST_TIMEOUT_MS } = {}
	) {
		const host = new URL(url).host;
		for (let attempt = 0; ; attempt++) {
			const answer = await oneOfFew(host, async () => {
				let res;
				try {
					res = await f(url, {
						headers: { accept: 'application/json', ...headers },
						signal: AbortSignal.timeout(timeoutMs)
					});
				} catch (error) {
					const timedOut = /** @type {any} */ (error)?.name === 'TimeoutError';
					return { failed: timedOut ? 'no answer in time' : 'no answer' };
				}
				if (res.status === 429 || res.status >= 500) return { failed: `HTTP ${res.status}` };
				if (!res.ok) {
					note(`HTTP ${res.status}`);
					return { body: null };
				}
				const body = await res.json().catch(() => null);
				if (body === null) note('no JSON');
				return { body };
			});
			if (!('failed' in answer)) return answer.body;
			if (attempt >= retries.length) throw new Unreachable(host, String(answer.failed));
			await delay(retries[attempt]);
		}
	}

	/** @param {string} id @param {string} day @param {(note: string) => void} [note] */
	async function fromCoinGecko(id, day, note = () => {}) {
		const key = await coingeckoKey().catch(() => null);
		const old = day < addDays(now().toISOString().slice(0, 10), -COINGECKO_DAYS_BACK);
		const body = await getJson(
			`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}/history?date=${ddmmyyyy(day)}&localization=false`,
			key ? { 'x-cg-demo-api-key': key } : {},
			[],
			(n) => note(old ? `${n}, the day is older than a year` : n)
		);
		const eur = toDecimal(body?.market_data?.current_price?.eur);
		if (!eur) {
			if (body) note(old ? 'no price, the day is older than a year' : 'no price for the day');
			return null;
		}
		return {
			rate: eur,
			usdRate: toDecimal(body?.market_data?.current_price?.usd),
			source: 'coingecko',
			at: `${day}T00:00:00Z`
		};
	}

	/**
	 * CoinGecko's daily points of a coin from one day to another, in one
	 * currency: its price at 00:00 UTC of each day, by day. Null when CoinGecko
	 * did not answer with a series; a point at another moment (the newest one
	 * of a running day) is none of a day.
	 *
	 * @param {string} id
	 * @param {string} from YYYY-MM-DD
	 * @param {string} to YYYY-MM-DD
	 * @param {'eur' | 'usd'} currency
	 * @returns {Promise<Map<string, string> | null>}
	 */
	async function coinGeckoDays(id, from, to, currency) {
		const key = await coingeckoKey().catch(() => null);
		const body = await getJson(
			`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}/market_chart/range?vs_currency=${currency}&from=${startOfDay(from)}&to=${startOfDay(to)}&interval=daily&precision=full`,
			key ? { 'x-cg-demo-api-key': key } : {}
		);
		if (!Array.isArray(body?.prices)) return null;
		/** @type {Map<string, string>} */
		const days = new Map();
		for (const point of body.prices) {
			const at = Array.isArray(point) ? point[0] : null;
			const price = Array.isArray(point) ? toDecimal(point[1]) : null;
			if (!Number.isSafeInteger(at) || at % 86400_000 !== 0 || !price) continue;
			const day = new Date(at).toISOString().slice(0, 10);
			if (day >= from && day <= to) days.set(day, price);
		}
		return days;
	}

	/** @type {Set<string>} contracts CoinGecko said it does not know, as `ids` names them */
	const unlisted = new Set();

	/**
	 * A token's CoinGecko id by its contract; null when CoinGecko does not know it.
	 *
	 * @param {string} platform
	 * @param {string} contract 0x + 40 hex, lower case
	 */
	async function idOfContract(platform, contract) {
		const k = `${platform}:${contract}`;
		if (ids.has(k)) return ids.get(k) ?? null;
		const key = await coingeckoKey().catch(() => null);
		/** @type {string[]} */
		const notes = [];
		const body = await getJson(
			`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(platform)}/contract/${contract}`,
			key ? { 'x-cg-demo-api-key': key } : {},
			[],
			(n) => void notes.push(n)
		);
		const id = typeof body?.id === 'string' && /^[a-z0-9-]{1,100}$/.test(body.id) ? body.id : null;
		// "Not found" is an answer; a refused key (401, 403) or a body that is none is not.
		if (!id && notes[0] === 'HTTP 404') unlisted.add(k);
		ids.set(k, id);
		return id;
	}

	/**
	 * Per Kraken pair: the open of each completed day, by its 00:00 UTC in
	 * seconds, and the start of the day the series was asked on. Days before
	 * its first candle Kraken has no daily candle for; days from `until` on
	 * need a newer series.
	 *
	 * @type {Map<string, { until: number, opens: Map<number, string> }>}
	 */
	const krakenSeries = new Map();
	/** @type {Map<string, string>} why Kraken's candles of a pair could not be read, the last time */
	const krakenTrouble = new Map();
	/** @type {Map<string, Promise<{ until: number, opens: Map<number, string> } | null>>} one call per pair at a time */
	const krakenAsking = new Map();
	/** @type {Map<string, { until: number, error: Unreachable }>} candles that could not be read, until when they are not asked again */
	const krakenDown = new Map();

	/**
	 * Kraken's candles of a pair (daily, or 15-minute with `interval` 15); on "too
	 * many requests" it is asked again, a few times, waiting longer each time.
	 *
	 * @param {string} pair
	 * @param {1440 | 60} [interval] minutes per candle
	 */
	async function krakenOhlc(pair, interval = 1440) {
		const url = `https://api.kraken.com/0/public/OHLC?pair=${encodeURIComponent(pair)}&interval=${interval}`;
		const troubleKey = interval === 1440 ? pair : `${pair}@${interval}`;
		for (let attempt = 0; ; attempt++) {
			const asked = Date.now();
			let res;
			try {
				res = await f(url, {
					headers: { accept: 'application/json' },
					signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
				});
			} catch {
				throw new Unreachable('api.kraken.com', 'no answer');
			}
			const headers = Date.now() - asked;
			/** Why a 200 could not be read: what came instead, for the log. */
			let unread = '';
			let body = null;
			if (res.ok) {
				const type = res.headers.get('content-type') ?? 'no type';
				try {
					const text = await res.text();
					try {
						body = JSON.parse(text);
					} catch {
						unread = `no JSON: ${type}, ${text.length} bytes`;
					}
				} catch (e) {
					// When the headers came and when the body was given up: a slow
					// network and a busy process (the headers late too) look different.
					const secs = (/** @type {number} */ ms) => `${(ms / 1000).toFixed(1)} s`;
					unread = `no JSON: ${type}, body not read (${/** @type {any} */ (e)?.name ?? 'error'}; headers after ${secs(headers)}, given up after ${secs(Date.now() - asked)})`;
				}
			}
			const errors = Array.isArray(body?.error) ? body.error.map(String) : [];
			// A 200 whose body is no JSON (cut off by a timeout, a page in front of
			// the API) is a failed answer, asked again like a refusal.
			const broken = res.ok && !body;
			const throttled = broken || res.status === 429 || errors.some((e) => KRAKEN_BUSY.test(e));
			if (throttled && attempt < KRAKEN_RETRIES.length) {
				await delay(KRAKEN_RETRIES[attempt]);
				continue;
			}
			// Still refusing, or a server error: not reached – not "no rate for the day".
			if (throttled)
				throw new Unreachable(
					'api.kraken.com',
					broken ? unread || 'no JSON' : (errors[0] ?? `HTTP ${res.status}`)
				);
			if (res.status >= 500) throw new Unreachable('api.kraken.com', `HTTP ${res.status}`);
			if (!body || errors.length) {
				krakenTrouble.set(troubleKey, errors.join(', ') || `HTTP ${res.status}`);
				return null;
			}
			const key = Object.keys(body.result ?? {}).find((k) => k !== 'last');
			const candles = key ? body.result[key] : null;
			if (!Array.isArray(candles)) {
				krakenTrouble.set(troubleKey, 'no candles in the answer');
				return null;
			}
			krakenTrouble.delete(troubleKey);
			return /** @type {unknown[][]} */ (candles);
		}
	}

	/** @param {string} pair */
	function loadKraken(pair) {
		let asking = krakenAsking.get(pair);
		if (!asking) {
			asking = (async () => {
				let candles;
				try {
					candles = await krakenOhlc(pair);
				} catch (error) {
					// Not asked again for a while: the next bookings get the same answer at once.
					if (error instanceof Unreachable) {
						krakenDown.set(pair, { until: now().getTime() + KRAKEN_DOWN_MS, error });
					}
					throw error;
				}
				krakenDown.delete(pair);
				if (!candles) return null;
				const until = startOfDay(now().toISOString().slice(0, 10));
				/** @type {Map<number, string>} */
				const opens = new Map();
				for (const c of candles) {
					const time = Array.isArray(c) ? Number(c[0]) : NaN;
					// [time, open, high, low, close, vwap, volume, count]
					const open = Array.isArray(c) ? toDecimal(c[vwap ? 5 : 1]) : null;
					if (Number.isSafeInteger(time) && open) opens.set(time, open);
				}
				// Today's candle is kept out, as the day's answer is (see rate()).
				const done = new Map([...opens].filter(([time]) => time < until));
				if (done.size) krakenSeries.set(pair, { until, opens: done });
				return { until, opens };
			})().finally(() => krakenAsking.delete(pair));
			krakenAsking.set(pair, asking);
		}
		return asking;
	}

	/** @param {string} pair @param {string} day @param {(note: string) => void} [note] */
	async function fromKraken(pair, day, note = () => {}) {
		const time = startOfDay(day);
		// Older than the 720 candles: the first trade of that day, without the series.
		if (time < startOfDay(now().toISOString().slice(0, 10)) - KRAKEN_CANDLES * 86400) {
			const trade = await fromKrakenTrades(pair, time);
			if (!trade) note('no trade on the day');
			return trade;
		}
		const kept = krakenSeries.get(pair);
		const down = kept && time < kept.until ? null : krakenDown.get(pair);
		if (down && now().getTime() < down.until) {
			throw new Unreachable(
				'api.kraken.com',
				`${down.error.detail} (not asked again for a minute)`
			);
		}
		const series = kept && time < kept.until ? kept : await loadKraken(pair);
		if (!series) {
			const trouble = krakenTrouble.get(pair);
			note(trouble ? `no candles for ${pair} (${trouble})` : `no candles for ${pair}`);
			return null;
		}
		const open = series.opens.get(time);
		if (open) {
			return {
				rate: open,
				usdRate: null,
				source: 'kraken',
				at: `${day}T00:00:00Z`,
				...(vwap ? { ref: 'kraken-ohlc:vwap' } : {})
			};
		}
		// Before the series' first candle (the day just past the 720): the first trade of that day.
		const first = series.opens.size ? Math.min(...series.opens.keys()) : null;
		if (first !== null && time < first) {
			const trade = await fromKrakenTrades(pair, time);
			if (!trade) note('no trade on the day');
			return trade;
		}
		note('no candle for the day');
		return null;
	}

	/** Calls to the trade history, one after the other, spaced (Kraken counts them). */
	let tradesQueue = Promise.resolve();

	/**
	 * Kraken's first trade of a pair at or after `time` (00:00 UTC of a day, in
	 * seconds), if it falls on that day: the price the day's candle would have
	 * opened with. Before a pair was listed Kraken answers with its first trade
	 * ever, which is not that day's.
	 *
	 * With `end`, the trade must come before it instead (a booking's own
	 * moment: within 15 minutes after it).
	 *
	 * @param {string} pair
	 * @param {number} time
	 * @param {number} [end] seconds; by default the end of the day
	 */
	function fromKrakenTrades(pair, time, end = time + 86400) {
		const url = `https://api.kraken.com/0/public/Trades?pair=${encodeURIComponent(pair)}&since=${time}&count=1`;
		const ask = tradesQueue.then(async () => {
			for (let attempt = 0; ; attempt++) {
				let res;
				try {
					res = await f(url, { headers: { accept: 'application/json' } });
				} catch {
					return null;
				}
				const body = res.ok ? await res.json().catch(() => null) : null;
				const errors = Array.isArray(body?.error) ? body.error.map(String) : [];
				const throttled = res.status === 429 || errors.some((e) => KRAKEN_BUSY.test(e));
				if (throttled && attempt < KRAKEN_RETRIES.length) {
					await delay(KRAKEN_RETRIES[attempt]);
					continue;
				}
				if (!body || errors.length) return null;
				const key = Object.keys(body.result ?? {}).find((k) => k !== 'last');
				const trade = key && Array.isArray(body.result[key]) ? body.result[key][0] : null;
				const price = Array.isArray(trade) ? toDecimal(trade[0]) : null;
				const at = Array.isArray(trade) ? Number(trade[2]) : NaN;
				if (!price || !Number.isFinite(at) || at < time || at >= end) return null;
				return /** @type {const} */ ({
					rate: price,
					usdRate: null,
					source: 'kraken',
					at: new Date(Math.floor(at * 1000)).toISOString(),
					ref: `kraken-trade:${trade[6] ?? ''}`
				});
			}
		});
		tradesQueue = ask.then(
			() => delay(KRAKEN_TRADES_GAP_MS),
			() => delay(KRAKEN_TRADES_GAP_MS)
		);
		return ask;
	}

	/**
	 * Per Kraken pair: the open of each 15-minute candle that had trades, by
	 * its start in seconds, and the start of the newest one read. Kraken
	 * answers with the last 720 (7.5 days); a quarter newer than `last` needs
	 * a newer series.
	 *
	 * @type {Map<string, { last: number, opens: Map<number, string> }>}
	 */
	const krakenQuarters = new Map();
	/** @type {Map<string, Promise<{ last: number, opens: Map<number, string> } | null>>} one call per pair at a time */
	const krakenQuartersAsking = new Map();
	/** @type {Map<string, { until: number, error: Unreachable }>} 15-minute candles that could not be read */
	const krakenQuartersDown = new Map();

	/** @param {string} pair */
	function loadKrakenQuarters(pair) {
		let asking = krakenQuartersAsking.get(pair);
		if (!asking) {
			asking = (async () => {
				let candles;
				try {
					candles = await krakenOhlc(pair, 15);
				} catch (error) {
					if (error instanceof Unreachable) {
						krakenQuartersDown.set(pair, { until: now().getTime() + KRAKEN_DOWN_MS, error });
					}
					throw error;
				}
				krakenQuartersDown.delete(pair);
				if (!candles) return null;
				/** @type {Map<number, string>} */
				const opens = new Map();
				let last = 0;
				for (const c of candles) {
					const time = Array.isArray(c) ? Number(c[0]) : NaN;
					const open = Array.isArray(c) ? toDecimal(c[1]) : null;
					// [time, open, high, low, close, vwap, volume, count]
					const count = Array.isArray(c) ? Number(c[7]) : 0;
					if (!Number.isSafeInteger(time) || time % QUARTER_S !== 0) continue;
					if (time > last) last = time;
					// A quarter without a trade carries the last price on: no price of that moment.
					if (open && count > 0) opens.set(time, open);
				}
				if (!last) return null;
				const series = { last, opens };
				krakenQuarters.set(pair, series);
				return series;
			})().finally(() => krakenQuartersAsking.delete(pair));
			krakenQuartersAsking.set(pair, asking);
		}
		return asking;
	}

	/**
	 * Kraken's price of a pair at a moment (seconds, a whole minute): within
	 * the last 7.5 days the open of the 15-minute candle the moment falls in,
	 * if that quarter had trades – its first trade, at most 15 minutes from
	 * the moment; otherwise the first trade at or after the moment, within 15
	 * minutes of it. A thin pair (XMR/EUR) often has none that close: then
	 * null, and the caller tries a deeper pair. `pair` names the pair asked.
	 *
	 * @param {string} pair
	 * @param {number} time
	 * @param {(note: string) => void} [note]
	 */
	async function fromKrakenAt(pair, time, note = () => {}) {
		const nowS = Math.floor(now().getTime() / 1000);
		const quarter = Math.floor(time / QUARTER_S) * QUARTER_S;
		if (quarter > nowS - KRAKEN_QUARTERS * QUARTER_S) {
			const kept = krakenQuarters.get(pair);
			const down = kept && quarter <= kept.last ? null : krakenQuartersDown.get(pair);
			let series = null;
			if (kept && quarter <= kept.last) series = kept;
			else if (!down || now().getTime() >= down.until) {
				// Candles not reached: the trade history may still answer.
				series = await loadKrakenQuarters(pair).catch((error) => {
					if (error instanceof Unreachable) return null;
					throw error;
				});
			}
			const open = series?.opens.get(quarter);
			if (open) {
				return {
					rate: open,
					usdRate: null,
					source: /** @type {const} */ ('kraken'),
					at: new Date(quarter * 1000).toISOString(),
					ref: 'kraken-ohlc:15m',
					pair
				};
			}
		}
		const trade = await fromKrakenTrades(pair, time, time + TIME_WINDOW_S);
		if (!trade) {
			note(`no ${pair} trade within 15 minutes after the moment`);
			return null;
		}
		return { ...trade, pair };
	}

	/**
	 * Kraken's EUR pair `XMREUR` → its USD pair `XMRUSD`; null for another.
	 *
	 * @param {string} pair
	 */
	const usdPairOf = (pair) => (/^[A-Z0-9]{2,12}EUR$/.test(pair) ? `${pair.slice(0, -3)}USD` : null);

	/**
	 * Kraken's price in USD at a moment (the deeper pair: XMR/USD trades
	 * within a minute where XMR/EUR trades hours later), turned into euros
	 * with the ECB reference rate of the price's day, or the last one before
	 * it (weekends, holidays). The way it took is kept: `pair`, the USD price
	 * and the ECB day (`via`). Null when either leg is missing.
	 *
	 * @param {string} usdPair
	 * @param {number} time
	 * @param {(note: string) => void} [note]
	 */
	async function fromKrakenUsdAt(usdPair, time, note = () => {}) {
		const usd = await fromKrakenAt(usdPair, time, note);
		if (!usd) return null;
		const day = usd.at.slice(0, 10);
		const ecb = await ecbRate('USD', day);
		if (!ecb) {
			note(`no ECB rate for USD on ${day} or the week before`);
			return null;
		}
		return {
			...usd,
			rate: divideDecimal(usd.rate, ecb.perEur),
			usdRate: usd.rate,
			via: { quote: 'USD', price: usd.rate, perEur: ecb.perEur, fxSource: 'ecb', fxDay: ecb.date }
		};
	}

	/**
	 * CoinGecko's price nearest to a moment (seconds), from its points around
	 * it (market_chart/range over two hours: hourly points, 5-minute ones near
	 * today), at most half an hour away. Null beyond the last 365 days, which
	 * the public and demo API do not answer for.
	 *
	 * @param {string} id
	 * @param {number} time
	 * @param {(note: string) => void} [note]
	 */
	async function fromCoinGeckoAt(id, time, note = () => {}) {
		const nowS = Math.floor(now().getTime() / 1000);
		if (time < nowS - COINGECKO_DAYS_BACK * 86400) {
			note('the moment is older than a year');
			return null;
		}
		const key = await coingeckoKey().catch(() => null);
		const body = await getJson(
			`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}/market_chart/range?vs_currency=eur&from=${time - 2 * COINGECKO_WINDOW_S}&to=${Math.min(time + 2 * COINGECKO_WINDOW_S, nowS)}&precision=full`,
			key ? { 'x-cg-demo-api-key': key } : {},
			[],
			note
		);
		/** @type {{ at: number, price: string } | null} */
		let best = null;
		for (const point of Array.isArray(body?.prices) ? body.prices : []) {
			const at = Array.isArray(point) ? point[0] : null;
			const price = Array.isArray(point) ? toDecimal(point[1]) : null;
			if (!Number.isSafeInteger(at) || !price) continue;
			const off = Math.abs(at / 1000 - time);
			if (off <= COINGECKO_WINDOW_S && (!best || off < Math.abs(best.at / 1000 - time))) {
				best = { at, price };
			}
		}
		if (!best) {
			if (body) note('no point within half an hour of the moment');
			return null;
		}
		return {
			rate: best.price,
			usdRate: null,
			source: /** @type {const} */ ('coingecko'),
			at: new Date(best.at).toISOString()
		};
	}

	/**
	 * A token's rate from its deepest pool against ETH or USDC at the booking's
	 * block, times that quote's rate of the day (dex-rate.js, issue #163).
	 *
	 * @param {{ contract: string, chain: string, block: number, decimals: number }} p
	 * @param {string} day
	 */
	async function fromPool(p, day) {
		/** @type {Map<string, Promise<string | null>>} */
		const quotes = new Map();
		/** @param {'ETH' | 'USDC'} q */
		const quoteEur = (q) => {
			if (!quotes.has(q)) {
				quotes.set(
					q,
					rate(q, day).then(
						(r) => r.rate,
						() => null
					)
				);
			}
			return /** @type {Promise<string | null>} */ (quotes.get(q));
		};
		// Not reached is not "no pool": a node that did not answer, or a quote without
		// its euro rate, by which a pool is weighed.
		const price = await dex?.poolPrice({ ...p, quoteEur }).catch((error) => {
			throw new Unreachable('pools', String(error?.message ?? error));
		});
		const unweighed = async () => {
			for (const [q, asked] of quotes) {
				if ((await asked) === null) throw new Unreachable('pools', `no euro rate for ${q}`);
			}
			return null;
		};
		if (!price) return unweighed();
		const eur = await quoteEur(price.quote);
		if (!eur) return unweighed();
		return {
			rate: multiplyRates(price.price, eur),
			usdRate: null,
			source: /** @type {const} */ ('dex'),
			at: price.at || `${day}T00:00:00Z`,
			ref: `uniswap-v${price.version}:${price.pool}@${price.block}`
		};
	}

	/**
	 * A token's rate from its deepest pool at a moment without a booking: the
	 * last block at or before it, times the quote's price at that minute – as a
	 * closing rate of the quote itself (closing-rate.js, Kraken first).
	 *
	 * @param {{ contract: string, chain: string, instant: string, decimals: number }} p
	 * @param {string} day
	 * @param {string} asset for the message
	 */
	async function fromPoolAt({ contract, chain, instant, decimals }, day, asset) {
		if (!dex) return null;
		/** @type {Map<string, Rate | null>} */
		const quotes = new Map();
		/** @param {'ETH' | 'USDC'} q */
		const quoteEur = async (q) => {
			if (!quotes.has(q)) {
				quotes.set(q, await rate(q, day, { at: instant, prefer: 'kraken' }).catch(() => null));
			}
			return quotes.get(q)?.rate ?? null;
		};
		/** @type {Awaited<ReturnType<typeof dex.poolPrice>>} */
		let price;
		try {
			const perMinute = 60 / (DEX_CHAINS[chain]?.blockSeconds ?? 60);
			const ahead = Math.round(Math.max(...POOL_COMPARE_MINUTES) * perMinute);
			const block = await dex.blockAt(chain, instant, { ahead });
			price = block
				? await dex.poolPrice({
						contract,
						chain,
						block,
						decimals,
						quoteEur,
						compare: POOL_COMPARE_MINUTES
					})
				: null;
		} catch (error) {
			throw new Unreachable('pools', String(/** @type {any} */ (error)?.message ?? error));
		}
		// A pool that could not be weighed may have been the deepest one.
		for (const [q, known] of quotes) {
			if (!known) throw new Unreachable('pools', `no euro rate for ${q}`);
		}
		const quote = price && quotes.get(price.quote);
		if (!price || !quote) return null;
		const compared = price.compared ?? [];
		const deviation = deviationPercent(
			price.price,
			compared.map((c) => c.price)
		);
		if (deviation === null || deviation > MAX_POOL_DEVIATION) {
			throw new RateError(
				deviation === null
					? `no rate for ${asset}: its pool was not there, or not deep enough, within an hour of the cut-off`
					: `no rate for ${asset}: its pool's price was up to ${deviation} % away within an hour of the cut-off`,
				502,
				NO_RATE.poolUnsteady
			);
		}
		return {
			rate: multiplyRates(price.price, quote.rate),
			usdRate: null,
			source: /** @type {const} */ ('dex'),
			at: price.at || instant,
			ref: `uniswap-v${price.version}:${price.pool}@${price.block}`,
			/** @type {PoolOrigin} */
			pool: {
				chain,
				contract,
				version: price.version,
				id: price.pool,
				block: price.block,
				quote: price.quote,
				price: price.price,
				depth: price.depth,
				quoteRate: {
					rate: quote.rate,
					source: quote.source,
					at: quote.at,
					...(quote.ref ? { ref: quote.ref } : {}),
					...(quote.pair ? { pair: quote.pair } : {}),
					...(quote.precision ? { precision: quote.precision } : {}),
					...(quote.via ? { via: quote.via } : {})
				},
				compared: compared.map((c) => c.block),
				deviation: String(deviation)
			}
		};
	}

	/**
	 * The ECB's reference rates of a currency in a window of days, or null when
	 * the ECB did not answer with a series.
	 *
	 * @param {string} currency
	 * @param {string} from YYYY-MM-DD
	 * @param {string} to YYYY-MM-DD
	 * @returns {Promise<{ date: string, perEur: string }[] | null>} newest first
	 */
	async function ecbWindow(
		currency,
		from,
		to,
		{ retries = ECB_RETRIES, timeoutMs = REQUEST_TIMEOUT_MS } = {}
	) {
		const body = await getJson(
			`https://data-api.ecb.europa.eu/service/data/EXR/D.${currency}.EUR.SP00.A?startPeriod=${from}&endPeriod=${to}&format=jsondata`,
			{},
			retries,
			() => {},
			{ timeoutMs }
		);
		const series = body?.dataSets?.[0]?.series?.['0:0:0:0:0']?.observations;
		const dates = body?.structure?.dimensions?.observation?.[0]?.values;
		if (!series || !Array.isArray(dates)) return null;
		/** @type {{ date: string, perEur: string }[]} */
		const days = [];
		for (const [index, obs] of Object.entries(series)) {
			const date = dates[Number(index)]?.id;
			const value = toDecimal(/** @type {any} */ (obs)?.[0]);
			if (typeof date === 'string' && value) days.push({ date, perEur: value });
		}
		return days.sort((a, b) => (a.date < b.date ? 1 : -1));
	}

	/**
	 * The ECB reference rate of a currency (units per EUR) of the day or the
	 * last one before it.
	 *
	 * One request reads the weeks around the day, and the days near it are
	 * answered from that: a month of daily rates is one request, not thirty.
	 * A window answers a day only when it reaches a week back from it and holds
	 * a rate of that day or a later one – then the ECB has published everything
	 * up to the day, and a published reference rate does not change. The newest
	 * days, which may still get a rate of their own, are asked for each time.
	 *
	 * @param {string} currency
	 * @param {string} day
	 * @returns {Promise<{ date: string, perEur: string } | null>}
	 */
	async function ecbRate(currency, day) {
		const start = addDays(day, -ECB_LOOKBACK_DAYS);
		const read = () =>
			ecbWindows.get(currency)?.find((w) => w.from <= start && w.days[0]?.date >= day)?.days;
		let days = read();
		// What the store holds of the ECB (an earlier run, the seed) answers a day it covers.
		const stored = days ? undefined : store?.ecbDay(currency, day, ECB_LOOKBACK_DAYS);
		if (stored !== undefined) return stored;
		// A window being read that holds the day: wait for it, ask nothing more.
		const reading = days
			? null
			: ecbReading.get(currency)?.find((r) => r.from <= start && r.to >= day);
		if (reading) {
			const got = await reading.read; // its Unreachable is this day's too
			if (!got) return null;
			days = read();
		}
		if (!days) {
			const today = now().toISOString().slice(0, 10);
			const from = addDays(day, -ECB_WINDOW_DAYS);
			const ahead = addDays(day, ECB_WINDOW_DAYS);
			const to = ahead < today ? ahead : day > today ? day : today;
			const entry = {
				from,
				to,
				read: ecbWindow(currency, from, to).then((fetched) => {
					if (fetched) {
						store?.putEcb(currency, ecbSpanStart(from), fetched);
						let windows = ecbWindows.get(currency);
						if (!windows) ecbWindows.set(currency, (windows = []));
						if (windows.length >= ECB_WINDOWS_KEPT) windows.shift();
						windows.push({ from, days: fetched });
					}
					return fetched;
				})
			};
			const list = ecbReading.get(currency) ?? [];
			ecbReading.set(currency, [...list, entry]);
			try {
				const fetched = await entry.read;
				if (!fetched) return null;
				days = fetched;
			} finally {
				const left = (ecbReading.get(currency) ?? []).filter((r) => r !== entry);
				if (left.length) ecbReading.set(currency, left);
				else ecbReading.delete(currency);
			}
		}
		return days.find((d) => d.date <= day && d.date >= start) ?? null;
	}

	/** EUR per unit of a currency: its ECB reference rate (ecbRate), inverted. @param {string} currency @param {string} day @param {(note: string) => void} [note] */
	async function fromEcb(currency, day, note = () => {}) {
		const last = await ecbRate(currency, day);
		if (!last) {
			note('no rate published for the day or the week before');
			return null;
		}
		return {
			rate: invert(last.perEur),
			usdRate: currency === 'USD' ? '1' : null,
			source: 'ecb',
			at: `${last.date}T00:00:00Z`
		};
	}

	/**
	 * The text of an official rates file, or null when it cannot be had.
	 *
	 * @param {string} url
	 * @param {string} encoding
	 */
	async function getText(url, encoding) {
		try {
			const res = await f(url, { headers: { accept: 'application/xml' } });
			if (!res.ok) return null;
			return new TextDecoder(encoding).decode(await res.arrayBuffer());
		} catch {
			return null;
		}
	}

	/**
	 * @typedef {object} CbrDay
	 * @property {string} date YYYY-MM-DD the rates are valid for
	 * @property {Map<string, { nominal: string, value: string }>} valutes RUB per `nominal` units, by code
	 */

	/** @type {Map<string, Promise<CbrDay | null>>} one file per day, for RUB and every cross rate */
	const cbrDays = new Map();

	/**
	 * The Bank of Russia's official rates valid on the day: `XML_daily.asp`
	 * answers with the last rates set for it (on the working day before; none
	 * on weekends and holidays), RUB per `Nominal` units of each currency.
	 * Null when the file is not to be had, or is for a later day.
	 *
	 * @param {string} day
	 * @returns {Promise<CbrDay | null>}
	 */
	function cbrDay(day) {
		const known = cbrDays.get(day);
		if (known) return known;
		const loading = (async () => {
			// windows-1251; the dates, codes and numbers read here are ASCII.
			const text = await getText(
				`https://www.cbr.ru/scripts/XML_daily.asp?date_req=${ddmmyyyy(day).replaceAll('-', '/')}`,
				'latin1'
			);
			if (!text) return null;
			const valid = /<ValCurs\b[^>]*\bDate="(\d{2})\.(\d{2})\.(\d{4})"/.exec(text);
			if (!valid) return null;
			const date = `${valid[3]}-${valid[2]}-${valid[1]}`;
			if (date > day) return null;
			/** @type {Map<string, { nominal: string, value: string }>} */
			const valutes = new Map();
			for (const [entry] of text.matchAll(/<Valute\b[^>]*>[\s\S]*?<\/Valute>/g)) {
				const code = /<CharCode>([A-Z]{3})<\/CharCode>/.exec(entry)?.[1];
				const nominal = /<Nominal>([1-9]\d*)<\/Nominal>/.exec(entry)?.[1];
				const value = /<Value>(\d+),(\d+)<\/Value>/.exec(entry);
				if (code && nominal && value && /[1-9]/.test(value[1] + value[2])) {
					valutes.set(code, { nominal, value: `${value[1]}.${value[2]}` });
				}
			}
			return { date, valutes };
		})();
		cbrDays.set(day, loading);
		// A failed answer is asked again next time; only the last days are kept.
		loading.then((d) => {
			if (!d) cbrDays.delete(day);
		});
		if (cbrDays.size > 60) cbrDays.delete(/** @type {string} */ (cbrDays.keys().next().value));
		return loading;
	}

	/**
	 * EUR per RUB on the day: the Bank of Russia's RUB per `nominal` EUR, inverted.
	 *
	 * @param {CbrDay} d
	 */
	function eurPerRub(d) {
		const eur = d.valutes.get('EUR');
		if (!eur) return null;
		const perRub = invert(eur.value);
		return eur.nominal === '1' ? perRub : multiplyRates(perRub, eur.nominal);
	}

	/** EUR per RUB from the Bank of Russia's official rates valid on the day. @param {string} day */
	async function fromCbr(day) {
		const d = await cbrDay(day);
		const rate = d && eurPerRub(d);
		if (!d || !rate) return null;
		return { rate, usdRate: null, source: 'cbr', at: `${d.date}T00:00:00Z` };
	}

	/**
	 * A cross rate through the ruble, from one day's file: EUR per unit =
	 * (RUB per unit) × (EUR per RUB). Not an official EUR rate, and named so.
	 *
	 * @param {string} currency
	 * @param {string} day
	 */
	async function fromCbrCross(currency, day) {
		const d = await cbrDay(day);
		const line = d?.valutes.get(currency);
		const perRub = d && eurPerRub(d);
		if (!d || !line || !perRub) return null;
		const perNominal = multiplyRates(line.value, perRub);
		return {
			rate: line.nominal === '1' ? perNominal : multiplyRates(perNominal, invert(line.nominal)),
			usdRate: null,
			source: 'cbr-cross',
			at: `${d.date}T00:00:00Z`
		};
	}

	/**
	 * EUR per KZT from the National Bank of Kazakhstan's official rates of the
	 * day (`get_rates.cfm`, KZT per `quant` units of each currency; it answers
	 * for weekends too, with the last rate set).
	 *
	 * @param {string} day
	 */
	async function fromNbk(day) {
		const [y, m, d] = day.split('-');
		const text = await getText(
			`https://nationalbank.kz/rss/get_rates.cfm?fdate=${d}.${m}.${y}`,
			'utf-8'
		);
		if (!text) return null;
		const valid = /<date>(\d{2})\.(\d{2})\.(\d{4})<\/date>/.exec(text);
		const item =
			/<item>(?:(?!<\/item>)[\s\S])*?<title>EUR<\/title>(?:(?!<\/item>)[\s\S])*?<\/item>/.exec(
				text
			)?.[0] ?? '';
		const value = /<description>(\d+(?:\.\d+)?)<\/description>/.exec(item)?.[1];
		const quant = /<quant>([1-9]\d*)<\/quant>/.exec(item)?.[1];
		if (!valid || !value || !quant || !/[1-9]/.test(value)) return null;
		const date = `${valid[3]}-${valid[2]}-${valid[1]}`;
		if (date > day) return null;
		// `value` KZT per `quant` EUR: EUR per KZT = quant / value.
		const perKzt = invert(value);
		return {
			rate: quant === '1' ? perKzt : multiplyRates(perKzt, quant),
			usdRate: null,
			source: 'nbk',
			at: `${date}T00:00:00Z`
		};
	}

	/**
	 * How many units of a currency one euro is on the day: the ECB reference
	 * rate; for RUB the Bank of Russia's official rate valid on the day.
	 * Null where neither has one.
	 *
	 * @param {string} currency
	 * @param {string} day
	 * @param {string[]} [problems] where a source was not reached, for the error
	 * @returns {Promise<Fx | null>}
	 */
	async function perEuro(currency, day, problems = /** @type {string[]} */ ([])) {
		const sources = RATE_SOURCES[currency];
		const ecb = sources.ecb ? await soft(() => ecbRate(currency, day), problems) : null;
		if (ecb) return { currency, perEur: ecb.perEur, source: 'ecb', at: `${ecb.date}T00:00:00Z` };
		if (!sources.cbr) return null;
		const kept = store?.get('cbr', 'EUR', currency, day);
		if (kept && 'perEur' in kept)
			return { currency, perEur: kept.perEur, source: 'cbr', at: kept.at };
		const d = await cbrDay(day);
		const eur = d?.valutes.get('EUR');
		if (!d || !eur) return null;
		/** @type {Fx} */
		const fx = {
			currency,
			perEur: eur.nominal === '1' ? eur.value : multiplyRates(eur.value, invert(eur.nominal)),
			source: 'cbr',
			at: `${d.date}T00:00:00Z`
		};
		store?.put('cbr', 'EUR', currency, day, fx);
		return fx;
	}

	/**
	 * @typedef {{ currency: string, perEur: string, source: 'ecb' | 'cbr', at: string }} Fx
	 *   the second leg of a rate into another currency: its units per euro, from whom, of which day
	 */

	/**
	 * @typedef {import('./rate-store.js').PoolOrigin} PoolOrigin a pool's rate at a moment, to be
	 *   recomputed: `price` (the quote per token) × `quoteRate.rate` = `rate`; `compared`: the
	 *   blocks the price was held against, `deviation`: the farthest of them, in percent
	 */

	/**
	 * @typedef {{ asset: string, date: string, currency: string, rate: string, usdRate: string | null, source: 'coingecko' | 'kraken' | 'ecb' | 'cbr' | 'nbk' | 'cbr-cross' | 'dex' | 'same', at: string, ref?: string, eurRate?: string, fx?: Fx, precision?: 'time' | 'block' | 'day', askedAt?: string, pair?: string, via?: { quote: 'USD', price: string, perEur: string, fxSource: 'ecb', fxDay: string }, pool?: PoolOrigin }} Rate
	 *   `ref` for `dex`: `uniswap-v2:<pool>@<block>`, V4 with its pool id; for a
	 *   price at a moment `kraken-trade:<id>` (Kraken's trade) or
	 *   `kraken-ohlc:15m` (the open of Kraken's 15-minute candle, which had
	 *   trades); for a day's Kraken VWAP `kraken-ohlc:vwap`.
	 *   `precision` only when a moment (`at`) was asked: `time` – `at` is the
	 *   moment of the price itself (the trade, the quarter, CoinGecko's point)
	 *   and `askedAt` the minute asked, so a gap between them shows; `day` – no
	 *   price near the moment, the day's rate instead.
	 *   `pair`: the Kraken pair a price at a moment came from; `via`: a price
	 *   in USD turned into euros – `{ quote: 'USD', price, perEur, fxSource:
	 *   'ecb', fxDay }`, the ECB reference rate of `fxDay`.
	 *   With a `currency` other than EUR: `rate` is in that currency, `source`
	 *   and `at` are those of the euro rate (`eurRate`), and `fx` is the leg
	 *   from the euro into the currency (ECB, for RUB the Bank of Russia) –
	 *   absent only for the currency in itself (`same`, rate 1).
	 */

	/**
	 * The rate of one unit of `asset` in another currency than the euro.
	 *
	 * @param {string} asset
	 * @param {string} date
	 * @param {string} currency from TARGET_CURRENCIES, not EUR
	 * @param {Parameters<typeof rate>[2]} options
	 * @returns {Promise<Rate>}
	 */
	async function rateIn(asset, date, currency, options) {
		if (!TARGET_CURRENCIES.includes(currency)) {
			throw new RateError(`no rate into ${String(currency).slice(0, 10)}`, 400);
		}
		if (asset === currency && !options?.contract) {
			if (!DAY.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
				throw new RateError('date must be YYYY-MM-DD', 400);
			}
			return {
				asset,
				date,
				currency,
				rate: '1',
				usdRate: currency === 'USD' ? '1' : null,
				source: 'same',
				at: `${date}T00:00:00Z`
			};
		}
		const eur = await rate(asset, date, options);
		/** @type {string[]} */
		const problems = [];
		const fx = await perEuro(currency, date, problems);
		if (!fx) throw notFound(`no rate found for EUR in ${currency} on ${date}`, problems);
		return { ...eur, currency, rate: multiplyRates(eur.rate, fx.perEur), eurRate: eur.rate, fx };
	}

	/**
	 * The second leg alone: how many units of `currency` one euro is on `date` –
	 * for a value already in euros (a reference value set by hand) that goes
	 * into a document in another currency. The same rate, cache and requests
	 * as `rate(…, { currency })`; the euro in itself is 1 (`same`).
	 *
	 * @param {string} currency from TARGET_CURRENCIES
	 * @param {string} date YYYY-MM-DD, not in the future
	 * @returns {Promise<{ currency: string, perEur: string, source: 'ecb' | 'cbr' | 'same', at: string }>}
	 */
	async function perEuroOf(currency, date) {
		if (!TARGET_CURRENCIES.includes(currency)) {
			throw new RateError(`no rate into ${String(currency).slice(0, 10)}`, 400);
		}
		if (!DAY.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
			throw new RateError('date must be YYYY-MM-DD', 400);
		}
		if (date > now().toISOString().slice(0, 10)) {
			throw new RateError('date lies in the future', 400);
		}
		if (currency === 'EUR')
			return { currency, perEur: '1', source: 'same', at: `${date}T00:00:00Z` };
		/** @type {string[]} */
		const problems = [];
		const fx = await perEuro(currency, date, problems);
		if (!fx) throw notFound(`no rate found for EUR in ${currency} on ${date}`, problems);
		return fx;
	}

	/**
	 * The rate of one unit of `asset` on `date`, in EUR unless another `currency` is asked for.
	 *
	 * @param {string} asset a symbol from RATE_SOURCES; with prefer 'kraken', any symbol
	 * @param {string} date YYYY-MM-DD, not in the future
	 * @param {{ prefer?: 'kraken' | null, contract?: string | null, chain?: string | null, block?: number | null, decimals?: number | null, currency?: string, at?: string | null }} [options]
	 *   `contract` and `chain`: a token not in the list, by its contract only – its
	 *   symbol is its own claim and says nothing (issue #115); with `block` and
	 *   `decimals`, the DEX pool at that block when CoinGecko has no rate (#163);
	 *   with `decimals` and `at` but no `block` – a closing rate –, the pool at the
	 *   last block at or before `at` (`pool` says how), when every source answered
	 *   and none has one;
	 *   `currency`: one of TARGET_CURRENCIES, the euro rate times that currency's
	 *   official rate of the day (see the head of this file);
	 *   `at`: the booking's own moment (ISO 8601, on `date` or a day next to it):
	 *   the price at that minute where a source has one (`precision: 'time'`),
	 *   else the day's rate (`precision: 'day'`); see the head of this file
	 * @returns {Promise<Rate>}
	 */
	async function rate(asset, date, options = {}) {
		const { at = null, currency = 'EUR', ...rest } = options ?? {};
		if (currency !== 'EUR') {
			return rateIn(asset, date, currency, { ...rest, ...(at ? { at } : {}) });
		}
		if (at === null || at === undefined || at === '') return dayRate(asset, date, rest);
		if (typeof at !== 'string' || !MOMENT.test(at) || Number.isNaN(Date.parse(at))) {
			throw new RateError('at must be an ISO 8601 time', 400);
		}
		if (!DAY.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
			throw new RateError('date must be YYYY-MM-DD', 400);
		}
		// The minute of the moment: one answer per minute, kept under it.
		const minute = Math.floor(Date.parse(at) / 60_000) * 60;
		if (minute * 1000 > now().getTime()) throw new RateError('at lies in the future', 400);
		// The booking's day may be a local one: a day either side of the moment's own.
		const gap = Math.abs(minute - startOfDay(date)) / 86400;
		if (gap >= 2 || (gap >= 1 && minute < startOfDay(date))) {
			throw new RateError('at must lie on the date or next to it', 400);
		}
		const time = await timeRate(asset, date, rest, minute);
		if (time) return time;
		// Without a booking's block: the pool at the last block at or before the moment.
		const instant = new Date(Math.floor(Date.parse(at) / 1000) * 1000)
			.toISOString()
			.replace('.000Z', 'Z');
		const day = await dayRate(asset, date, rest.block ? rest : { ...rest, instant }, 'day');
		// A token's pool at the booking's block is that moment's price already (#163).
		return { ...day, precision: day.source === 'dex' ? 'block' : 'day' };
	}

	/**
	 * The sources of a symbol: the listed ones; with prefer 'kraken' also
	 * Kraken's `<SYMBOL>EUR` pair for an asset Belege does not list.
	 *
	 * @param {string} asset
	 * @param {'kraken' | null} prefer
	 * @returns {AssetSources | null}
	 */
	function symbolSources(asset, prefer) {
		const listed = Object.hasOwn(RATE_SOURCES, asset) ? RATE_SOURCES[asset] : null;
		return prefer === 'kraken' && /^[A-Z0-9]{2,10}$/.test(asset)
			? {
					...listed,
					kraken:
						listed?.ecb || listed?.cbr || listed?.cbrCross || listed?.nbk
							? undefined
							: (listed?.kraken ?? `${asset}EUR`)
				}
			: listed;
	}

	/**
	 * Kraken's price nearest to a minute: the EUR pair's, and – unless that
	 * one traded within the minute – the deeper USD pair's through the ECB
	 * (XMR/USD trades within a minute where XMR/EUR waits hours); the one
	 * closer to the moment counts, the EUR pair on a tie (no conversion).
	 *
	 * @param {string} pair the EUR pair
	 * @param {number} minute seconds
	 * @param {<T>(ask: () => Promise<T>) => Promise<T | null>} softly
	 */
	async function krakenNearest(pair, minute, softly) {
		const off = (/** @type {{ at: string } | null} */ r) =>
			r ? Math.abs(Date.parse(r.at) / 1000 - minute) : Infinity;
		const eur = await softly(() => fromKrakenAt(pair, minute));
		const usdPair = usdPairOf(pair);
		if (!usdPair || off(eur) <= 60) return eur;
		const usd = await softly(() => fromKrakenUsdAt(usdPair, minute));
		return off(usd) < off(eur) ? usd : eur;
	}

	/** @type {Set<string>} moments asked before without a price at them (bounded) */
	const timeMisses = new Set();

	/**
	 * The price of a crypto asset at a minute (seconds): Kraken's (15-minute
	 * candle, else its trade history; the USD pair through the ECB where the
	 * EUR pair has nothing near it), else CoinGecko's nearest point. Null
	 * when neither has one near it, or the asset is a currency – then the
	 * day's rate stands.
	 *
	 * @param {string} asset
	 * @param {string} date
	 * @param {{ prefer?: 'kraken' | null, contract?: string | null, chain?: string | null }} options
	 * @param {number} minute
	 * @returns {Promise<Rate | null>}
	 */
	async function timeRate(asset, date, { prefer = null, contract = null, chain = null }, minute) {
		const platform =
			contract && chain && Object.hasOwn(COINGECKO_PLATFORMS, chain)
				? COINGECKO_PLATFORMS[/** @type {keyof typeof COINGECKO_PLATFORMS} */ (chain)]
				: null;
		if (contract && (!platform || !/^0x[0-9a-f]{40}$/.test(contract))) return null;
		const bySymbol = contract ? null : symbolSources(asset, prefer);
		if (
			!contract &&
			(!bySymbol || bySymbol.ecb || bySymbol.cbr || bySymbol.nbk || bySymbol.cbrCross)
		) {
			return null;
		}
		if (!contract && !bySymbol?.kraken && !bySymbol?.coingecko) return null;
		const stamp = new Date(minute * 1000).toISOString().slice(0, 16);
		/** The minute asked: beside `at`, the moment of the price itself, so a gap shows. */
		const askedAt = new Date(minute * 1000).toISOString();
		const key = `${contract ?? asset}@${stamp}@${prefer ?? ''}@time`;
		const cached = cache.get(key);
		if (cached) {
			tell({ asset, date, source: 'cache', from: cached.source, precision: 'time' });
			return cached;
		}
		if (timeMisses.has(key)) return null;
		const running = finding.get(key);
		if (running) return running;
		const kept = contract ? `${chain}:${contract}` : asset;
		const order = contract ? ['coingecko'] : ['kraken', 'coingecko'];
		for (const source of order) {
			const hit = store?.get(source, kept, 'EUR', stamp);
			if (hit && 'rate' in hit) {
				/** @type {Rate} */
				const result = { asset, date, currency: 'EUR', ...hit, precision: 'time', askedAt };
				keep(key, result, true);
				tell({ asset, date, source: 'cache', from: hit.source, precision: 'time' });
				return result;
			}
		}
		/** Not reached is not found here: the day's rate is asked next. @template T @param {() => Promise<T>} ask */
		const softly = async (ask) => {
			try {
				return await ask();
			} catch (error) {
				if (error instanceof Unreachable) return null;
				throw error;
			}
		};
		const search = (async () => {
			const sources = contract
				? await softly(async () => {
						const id = await idOfContract(/** @type {string} */ (platform), contract);
						return id ? { coingecko: id } : null;
					})
				: bySymbol;
			const found =
				(sources?.kraken ? await krakenNearest(sources.kraken, minute, softly) : null) ??
				(sources?.coingecko
					? await softly(() => fromCoinGeckoAt(sources.coingecko, minute))
					: null);
			if (!found) {
				if (timeMisses.size >= cacheSize) {
					timeMisses.delete(/** @type {string} */ (timeMisses.values().next().value));
				}
				timeMisses.add(key);
				return null;
			}
			/** @type {Rate} */
			const result = { asset, date, currency: 'EUR', ...found, precision: 'time', askedAt };
			// A CoinGecko point near now may still move; Kraken's candle open and trades do not.
			const settled =
				found.source === 'kraken' || Date.parse(found.at) <= now().getTime() - 3600_000;
			if (settled) {
				keep(key, result, true);
				store?.put(found.source, kept, 'EUR', stamp, found);
			}
			tell({ asset, date, source: result.source, precision: 'time' });
			return result;
		})();
		finding.set(key, search);
		try {
			return await search;
		} finally {
			finding.delete(key);
		}
	}

	/**
	 * The rate of one unit of `asset` on `date` (its day's rate), in EUR.
	 *
	 * @param {string} asset
	 * @param {string} date
	 * @param {{ prefer?: 'kraken' | null, contract?: string | null, chain?: string | null, block?: number | null, decimals?: number | null, instant?: string | null }} [options]
	 *   `instant`: without a block, the pool at the last block at or before it
	 * @param {'day'} [precision] told to the log: a moment was asked, its day answered
	 * @returns {Promise<Rate>}
	 */
	async function dayRate(
		asset,
		date,
		{
			prefer = null,
			contract = null,
			chain = null,
			block = null,
			decimals = null,
			instant = null
		} = {},
		precision
	) {
		const platform =
			contract && chain && Object.hasOwn(COINGECKO_PLATFORMS, chain)
				? COINGECKO_PLATFORMS[/** @type {keyof typeof COINGECKO_PLATFORMS} */ (chain)]
				: null;
		if (contract && (!platform || !/^0x[0-9a-f]{40}$/.test(contract))) {
			throw new RateError('a token rate needs a contract and an EVM chain', 400, NO_RATE.source);
		}
		/** @type {AssetSources | null} the sources by symbol; a token by its contract finds its own */
		const bySymbol = contract ? null : symbolSources(asset, prefer);
		const byContract = contract && chain && decimals !== null && dex;
		const pool = byContract && block ? { contract, chain, block, decimals } : null;
		const poolAt = byContract && !block && instant ? { contract, chain, instant, decimals } : null;
		/** What tells a pool's rates of one day apart: its block, or the moment asked. */
		const poolKey = pool ? String(block) : poolAt ? instant : null;
		if (!contract && !bySymbol && !pool) {
			throw new RateError(`no rate source for ${asset}`, 400, NO_RATE.source);
		}
		if (!DAY.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
			throw new RateError('date must be YYYY-MM-DD', 400);
		}
		if (date > now().toISOString().slice(0, 10)) {
			throw new RateError('date lies in the future', 400);
		}
		const key = `${contract ?? asset}@${date}@${prefer ?? ''}@${poolKey ?? ''}`;
		const cached = cache.get(key);
		if (cached) {
			tell({
				asset,
				date,
				source: 'cache',
				from: cached.source,
				...(precision ? { precision } : {})
			});
			return cached;
		}
		// The same rate asked again while it is being found: one search, one answer.
		const running = finding.get(key);
		if (running) return running;

		// A day already priced by any of the asset's sources: no source is asked.
		/** @type {string} the asset as the store names it: a token by chain and contract */
		const kept = contract ? `${chain}:${contract}` : asset;
		const stored = fromStore(
			contract
				? ['coingecko', ...(poolKey ? ['dex'] : [])]
				: [
						...(bySymbol?.ecb ? ['ecb'] : []),
						...(bySymbol?.cbr ? ['cbr'] : []),
						...(bySymbol?.nbk ? ['nbk'] : []),
						...(bySymbol?.cbrCross ? ['cbr-cross'] : []),
						...(prefer === 'kraken' ? ['kraken', 'coingecko'] : ['coingecko', 'kraken']).filter(
							(s) => bySymbol?.[/** @type {'kraken' | 'coingecko'} */ (s)]
						)
					],
			kept,
			date,
			poolKey
		);
		if (stored) {
			/** @type {Rate} */
			const result = { asset, date, currency: 'EUR', ...stored };
			keep(key, result);
			tell({
				asset,
				date,
				source: 'cache',
				from: stored.source,
				...(precision ? { precision } : {})
			});
			return result;
		}

		/** @type {string[]} the sources not reached */
		const problems = [];
		/** @type {string[]} each source asked and what it said: with "no rate found", and for the log */
		const tried = [];
		/** Whether a source refused to answer: that says nothing about the rate. */
		let refused = false;
		/**
		 * Ask one source; what it said goes into `tried`.
		 *
		 * @template T
		 * @param {string} name
		 * @param {(note: (n: string) => void) => Promise<T | null>} ask
		 * @returns {Promise<T | null>}
		 */
		const attempt = async (name, ask) => {
			/** @type {string[]} */
			const notes = [];
			try {
				const found = await ask((n) => void (notes.includes(n) || notes.push(n)));
				if (!found) {
					tried.push(`${name}: ${notes.join(', ') || 'no rate'}`);
					if (notes.some((n) => REFUSED.test(n))) refused = true;
				}
				return found;
			} catch (error) {
				if (!(error instanceof Unreachable)) throw error;
				if (!problems.includes(error.message)) problems.push(error.message);
				tried.push(`${name}: source unreachable – ${error.detail}`);
				return null;
			}
		};
		const search = (async () => {
			const sources = contract
				? await (async () => {
						const id = await idOfContract(/** @type {string} */ (platform), contract).catch(
							(error) => {
								if (error instanceof Unreachable) {
									throw new RateError(`source unreachable (${error.message})`, 503);
								}
								throw error;
							}
						);
						return id ? { coingecko: id } : null;
					})()
				: bySymbol;
			// CoinGecko said it does not know the contract – not: it refused to say.
			const unknown = Boolean(contract && !sources && unlisted.has(`${platform}:${contract}`));
			if (poolAt && !sources && !unknown) {
				throw notFound(
					`no rate found for ${asset} on ${date}`,
					[],
					['coingecko: refused to say whether it knows the token']
				);
			}
			if (!sources && !pool && !poolAt) {
				// Without a block its pools were not looked for, where the chain has any.
				const noPools = !dex || (await dex.reach(String(chain))) === 'none';
				throw new RateError(
					`no rate source for ${asset}`,
					502,
					unknown ? (noPools ? NO_RATE.source : NO_RATE.poolsUnasked) : null
				);
			}
			const coingecko = async () =>
				sources?.coingecko
					? attempt('coingecko', (note) => fromCoinGecko(sources.coingecko, date, note))
					: null;
			const kraken = async () =>
				sources?.kraken
					? attempt('kraken', (note) => fromKraken(sources.kraken, date, note))
					: null;
			const found =
				(sources?.ecb ? await attempt('ecb', (note) => fromEcb(asset, date, note)) : null) ??
				(sources?.cbr ? await attempt('cbr', () => fromCbr(date)) : null) ??
				(sources?.nbk ? await attempt('nbk', () => fromNbk(date)) : null) ??
				(sources?.cbrCross ? await attempt('cbr-cross', () => fromCbrCross(asset, date)) : null) ??
				(prefer === 'kraken'
					? ((await kraken()) ?? (await coingecko()))
					: ((await coingecko()) ?? (await kraken()))) ??
				(pool ? await attempt('dex', () => fromPool(pool, date)) : null) ??
				// At a moment only once every source answered that it has none: a source that
				// was not reached is not replaced by a pool without a word.
				(poolAt && !problems.length && !refused
					? await attempt('dex', () => fromPoolAt(poolAt, date, asset))
					: null);
			if (!found) {
				const reach =
					poolAt && !problems.length && !refused ? await dex?.reach(poolAt.chain) : null;
				if (reach === 'no-key') {
					throw new RateError(
						`no rate source for ${asset}; a pool's price would need an Alchemy key`,
						502,
						NO_RATE.poolKey
					);
				}
				const error = notFound(`no rate found for ${asset} on ${date}`, problems, tried);
				if (reach === 'ready') error.code = NO_RATE.atBlock;
				else if (reach === 'none' && unknown) error.code = NO_RATE.source;
				if (unknown && pool && !problems.length) {
					error.code = {
						none: NO_RATE.source,
						'no-key': NO_RATE.poolsUnasked,
						ready: NO_RATE.atBlock
					}[(await dex?.reach(pool.chain)) ?? 'none'];
				}
				throw error;
			}

			/** @type {Rate} */
			const result = { asset, date, currency: 'EUR', ...found };
			keep(key, result);
			// The ECB's rates are kept by ecbRate, as the days it published.
			if (found.source !== 'ecb') {
				store?.put(
					storeSource(found),
					found.source === 'dex' ? `${kept}@${poolKey}` : kept,
					'EUR',
					date,
					found
				);
			}
			tell({ asset, date, source: result.source, ...(precision ? { precision } : {}) });
			return result;
		})();
		finding.set(key, search);
		try {
			return await search;
		} finally {
			finding.delete(key);
		}
	}

	/**
	 * The first answer the store holds for a day, by the sources in the order
	 * they are asked; null when it holds none.
	 *
	 * @param {string[]} order
	 * @param {string} asset the asset as the store names it
	 * @param {string} day
	 * @param {string | null} [block] a DEX pool's block, or the moment it was asked for
	 * @returns {Omit<Rate, 'asset' | 'date' | 'currency'> | null}
	 */
	function fromStore(order, asset, day, block) {
		if (!store) return null;
		for (const source of order) {
			if (source === 'ecb') {
				const d = store.ecbDay(asset, day, ECB_LOOKBACK_DAYS);
				if (d) {
					return {
						rate: invert(d.perEur),
						usdRate: asset === 'USD' ? '1' : null,
						source: 'ecb',
						at: `${d.date}T00:00:00Z`
					};
				}
				continue;
			}
			// With the day's VWAP, Kraken's days are kept apart; a day's first trade serves either way.
			if (source === 'kraken' && vwap) {
				const v = store.get('kraken-vwap', asset, 'EUR', day);
				if (v && 'rate' in v) return /** @type {Omit<Rate, 'asset' | 'date' | 'currency'>} */ (v);
			}
			const hit = store.get(source, source === 'dex' ? `${asset}@${block}` : asset, 'EUR', day);
			if (
				hit &&
				'rate' in hit &&
				!(source === 'kraken' && vwap && !String(hit.ref ?? '').startsWith('kraken-trade:'))
			) {
				return /** @type {Omit<Rate, 'asset' | 'date' | 'currency'>} */ (hit);
			}
		}
		return null;
	}

	/**
	 * Under which source the store keeps a day's answer: Kraken's VWAP apart
	 * from its open, so switching `dayPrice` never mixes them.
	 *
	 * @param {{ source: string, ref?: string }} found
	 */
	function storeSource(found) {
		return found.source === 'kraken' && found.ref === 'kraken-ohlc:vwap'
			? 'kraken-vwap'
			: found.source;
	}

	/**
	 * Today's rate may still change until the day is over; only past days are
	 * kept – and a price at a moment once it cannot change any more (`settled`).
	 *
	 * @param {string} key
	 * @param {Rate} result
	 * @param {boolean} [settled]
	 */
	function keep(key, result, settled = false) {
		if (!settled && result.date >= now().toISOString().slice(0, 10)) return;
		if (cache.size >= cacheSize) cache.delete(/** @type {string} */ (cache.keys().next().value));
		cache.set(key, result);
	}

	/**
	 * The euro rate of one unit of a listed asset on each day of a period: what
	 * `rate(asset, day)` answers for each of them, asked for together. A crypto
	 * asset costs CoinGecko two calls for the whole period (its EUR and its USD
	 * price at 00:00 UTC of each day) and Kraken at most one more; a currency
	 * goes day by day, as its sources answer by the day or by the window anyway.
	 *
	 * A day without a rate is left out: nothing is carried from the day before.
	 * A token by its contract, a DEX pool, `prefer` and another currency than
	 * the euro stay with `rate`.
	 *
	 * @param {string} asset a symbol from RATE_SOURCES
	 * @param {string} from YYYY-MM-DD
	 * @param {string} to YYYY-MM-DD, not before `from`, not in the future, at most MAX_RANGE_DAYS days with `from`
	 * @returns {Promise<{ asset: string, from: string, to: string, currency: 'EUR', rates: Rate[] }>} the days with a rate, oldest first
	 */
	async function rates(asset, from, to) {
		const sources = Object.hasOwn(RATE_SOURCES, asset) ? RATE_SOURCES[asset] : null;
		if (!sources) throw new RateError(`no rate source for ${String(asset).slice(0, 10)}`, 400);
		for (const day of [from, to]) {
			if (!DAY.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`))) {
				throw new RateError('from and to must be YYYY-MM-DD', 400);
			}
		}
		const today = now().toISOString().slice(0, 10);
		if (to > today) throw new RateError('to lies in the future', 400);
		if (from > to) throw new RateError('from lies after to', 400);
		if (addDays(from, MAX_RANGE_DAYS - 1) < to) {
			throw new RateError(`at most ${MAX_RANGE_DAYS} days at once`, 400);
		}
		/** @type {string[]} */
		const days = [];
		for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
		const keyOf = (/** @type {string} */ day) => `${asset}@${day}@@`;
		/** @type {Map<string, Rate>} */
		const found = new Map();
		for (const day of days) {
			const cached = cache.get(keyOf(day));
			if (cached) {
				found.set(day, cached);
				continue;
			}
			// What the store holds of a crypto asset (a currency's days go through `rate`).
			const stored =
				sources.coingecko || sources.kraken
					? fromStore(
							['coingecko', 'kraken'].filter(
								(s) => sources[/** @type {'kraken' | 'coingecko'} */ (s)]
							),
							asset,
							day
						)
					: null;
			if (stored) found.set(day, { asset, date: day, currency: 'EUR', ...stored });
		}
		const open = () => days.filter((day) => !found.has(day));

		if (!sources.coingecko && !sources.kraken) {
			// A currency: the ECB's window holds the days around; the other banks answer by the day.
			for (const day of open()) {
				const r = await rate(asset, day).catch(() => null);
				if (r) found.set(day, r);
			}
		} else {
			// CoinGecko has nothing older than a year: those days are Kraken's, as for `rate`.
			const oldest = addDays(today, -COINGECKO_DAYS_BACK);
			const asked = open().filter((day) => day >= oldest);
			/** @type {string[]} a source not reached: its days stay open, as days without a rate */
			const problems = [];
			if (sources.coingecko && asked.length) {
				const first = asked[0];
				const last = /** @type {string} */ (asked.at(-1));
				const eur = await soft(
					() => coinGeckoDays(sources.coingecko, first, last, 'eur'),
					problems
				);
				const usd = eur?.size
					? await soft(() => coinGeckoDays(sources.coingecko, first, last, 'usd'), problems)
					: null;
				for (const day of asked) {
					const price = eur?.get(day);
					if (!price) continue;
					/** @type {Rate} */
					const r = {
						asset,
						date: day,
						currency: 'EUR',
						rate: price,
						usdRate: usd?.get(day) ?? null,
						source: 'coingecko',
						at: `${day}T00:00:00Z`
					};
					found.set(day, r);
					// Kept only with the USD price a rate in dollars is taken from (rateIn).
					if (usd) {
						keep(keyOf(day), r);
						store?.put('coingecko', asset, 'EUR', day, r);
					}
				}
			}
			if (sources.kraken) {
				for (const day of open()) {
					const k = await soft(() => fromKraken(sources.kraken, day), problems);
					if (!k) continue;
					/** @type {Rate} */
					const r = { asset, date: day, currency: 'EUR', ...k };
					found.set(day, r);
					keep(keyOf(day), r);
					store?.put(storeSource(k), asset, 'EUR', day, k);
				}
			}
		}
		return {
			asset,
			from,
			to,
			currency: 'EUR',
			rates: days.flatMap((day) => found.get(day) ?? [])
		};
	}

	/**
	 * Load the ECB's whole history of reference rates into the store (#1106),
	 * so the ECB is hardly asked for a past day afterwards. Only on request –
	 * never by itself; it asks data-api.ecb.europa.eu and no other host.
	 *
	 * The ECB refuses the whole history in one request (503) and answers a
	 * span of years slowly, so each currency is read in spans of
	 * ECB_SEED_YEARS years, one request at a time, each waited for up to
	 * ECB_SEED_TIMEOUT_MS and asked again after ECB_SEED_RETRIES. Each span
	 * read goes into the store at once: a later run skips the spans already
	 * kept and goes on where this one stopped. When a span is still not read
	 * after its retries, the ECB is taken to be down: the spans left are not
	 * asked, and said as missing.
	 *
	 * @param {object} [options]
	 * @param {readonly string[]} [options.currencies] from ECB_CURRENCIES
	 * @param {string} [options.from] YYYY-MM-DD, the first day
	 * @param {(currency: string, days: number | null, error?: string, spans?: { read: [string, string][], missing: [string, string][] }) => void} [options.progress]
	 *   per currency: its days kept from `from` to yesterday, or null with the spans still missing
	 * @param {(currency: string, span: [string, string], days: number | null, error?: string) => void} [options.onSpan]
	 *   per span asked: the days it had, or null when it was not read
	 * @returns {Promise<Record<string, number | null>>} ECB days kept per currency; null where a span is still missing
	 */
	async function seedEcb({
		currencies = ECB_CURRENCIES,
		from = ECB_FIRST_DAY,
		progress = () => {},
		onSpan = () => {}
	} = {}) {
		if (!store) throw new RateError('no rate store to fill', 400);
		if (!DAY.test(from)) throw new RateError('from must be YYYY-MM-DD', 400);
		for (const currency of currencies) {
			if (!ECB_CURRENCIES.includes(currency))
				throw new RateError(`no ECB rate for ${String(currency).slice(0, 10)}`, 400);
		}
		const to = addDays(now().toISOString().slice(0, 10), -1);
		/** @type {[string, string][]} */
		const spans = [];
		for (let start = from; start <= to; ) {
			const year = Number(start.slice(0, 4)) + ECB_SEED_YEARS - 1;
			const end = `${year}-12-31` < to ? `${year}-12-31` : to;
			spans.push([start, end]);
			start = `${year + 1}-01-01`;
		}
		/** @type {string | null} why the ECB is taken to be down: no span is asked any more */
		let down = null;
		/** @type {Record<string, number | null>} */
		const read = {};
		for (const currency of currencies) {
			/** @type {[string, string][]} */
			const done = [];
			/** @type {[string, string][]} */
			const missing = [];
			for (const span of spans) {
				const [a, b] = span;
				const kept = ecbSpanStart(a);
				if (store.ecbCovers(currency, kept, b)) {
					done.push(span);
					continue;
				}
				if (down) {
					missing.push(span);
					continue;
				}
				try {
					const days = await ecbWindow(currency, a, b, {
						retries: ECB_SEED_RETRIES,
						timeoutMs: ECB_SEED_TIMEOUT_MS
					});
					// No series for a span (a currency the ECB did not quote then) is an answer too.
					const inSpan = (days ?? []).filter((d) => d.date >= a && d.date <= b);
					store.putEcb(currency, kept, inSpan, b);
					await /** @type {any} */ (store).flush?.();
					done.push(span);
					onSpan(currency, span, inSpan.length);
				} catch (error) {
					if (!(error instanceof Unreachable)) throw error;
					down = error.message;
					missing.push(span);
					onSpan(currency, span, null, error.message);
				}
			}
			read[currency] = missing.length ? null : store.ecbCount(currency, from, to);
			progress(currency, read[currency], missing.length ? (down ?? undefined) : undefined, {
				read: done,
				missing
			});
		}
		return read;
	}

	return { rate, rates, perEuro: perEuroOf, seedEcb };
}
