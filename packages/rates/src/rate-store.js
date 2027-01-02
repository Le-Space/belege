// SPDX-License-Identifier: AGPL-3.0-or-later
// A store of rates already found, for completed past days only (#1106): the
// rate service looks here before it asks a source, and keeps here what a
// source answered. A rate of a completed day does not change, so the network
// is asked once per source, asset and day – also across restarts, when the
// store is kept in a file (rate-store-file.js, Node only).
//
// What it holds:
//   - `rates`: one successful answer per source, asset, quote currency and
//     day – `coingecko|BTC|EUR|2026-01-02` → { rate, usdRate, source, at, ref? }.
//     The fx leg of a rate into another currency is kept the same way, the
//     euro as the asset: `cbr|EUR|RUB|2026-01-02` → { perEur, source, at }.
//     A price at a moment is kept under its minute in UTC instead of the
//     day: `kraken|BTC|EUR|2026-01-02T20:05` → { rate, …, at, ref, pair,
//     via? }, once the minute is over (`via`: a USD price turned into euros
//     with the ECB's rate of a day). Kraken's daily VWAP is kept as its own
//     source, `kraken-vwap`. A pool's rate at a moment has the moment in
//     its asset (`<chain>:<contract>@2026-12-31T22:59:59Z`) and keeps how it
//     came about (`pool`).
//   - `ecb`: the ECB's reference rates per currency (units per euro, by the
//     day of publication) and the spans of days for which the store holds
//     every rate the ECB published. A day is answered from it only when a
//     span reaches a week back from the day and up to the day itself, the
//     same rule the service's own ECB windows follow.
// Never a failure, never today or a later day, never a minute not yet over:
// those are not written.
//
// Rates are public market data, no secret; nothing about a booking is in it.
// Its size is bounded: at most `perSource` answers per source (the oldest
// written goes first) and `ecbPerCurrency` ECB days per currency (the oldest
// day goes first).

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DECIMAL = /^\d+(\.\d+)?$/;
const SOURCE = /^[a-z][a-z-]{1,20}$/;
const KEY =
	/^([a-z][a-z-]{1,20})\|([^|]{1,120})\|([A-Z]{3})\|(\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2})?)$/;
/** A day, or a minute in UTC (`2026-01-02T20:05`) for a price at a moment. */
const PERIOD = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/;
const AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

/** The format of the kept data; another version is not read. */
export const RATE_STORE_VERSION = 1;

/** Answers kept per source (CoinGecko, Kraken, …), by default. */
export const RATE_STORE_PER_SOURCE = 50_000;
/** ECB days kept per currency, by default: the whole history since 1999 is about 7 000. */
export const RATE_STORE_ECB_PER_CURRENCY = 12_000;

/** @param {string} day @param {number} n */
const addDays = (day, n) =>
	new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

/**
 * @typedef {{ quote: 'USD', price: string, perEur: string, fxSource: 'ecb', fxDay: string }} StoredVia
 * @typedef {{ rate: string, source: string, at: string, ref?: string, pair?: string, precision?: 'time' | 'block' | 'day', via?: StoredVia }} QuoteRate
 * @typedef {{ chain: string, contract: string, version: 2 | 3 | 4, id: string, block: number, quote: 'ETH' | 'USDC', price: string, depth: string, quoteRate: QuoteRate, compared: number[], deviation: string }} PoolOrigin
 *   a pool's rate at a moment (rates.js): the pool, its block, the price in its quote, and the
 *   quote's own euro rate
 * @typedef {{ rate: string, usdRate: string | null, source: string, at: string, ref?: string, pair?: string, via?: StoredVia, pool?: PoolOrigin }} StoredRate
 * @typedef {{ perEur: string, source: string, at: string }} StoredFx
 * @typedef {{ days: Map<string, string>, spans: [string, string][] }} EcbSeries
 */

/** A price in USD turned into euros: the way it took. @param {unknown} v */
function validVia(v) {
	if (!v || typeof v !== 'object') return false;
	const o = /** @type {Record<string, unknown>} */ (v);
	return (
		o.quote === 'USD' &&
		typeof o.price === 'string' &&
		DECIMAL.test(o.price) &&
		typeof o.perEur === 'string' &&
		DECIMAL.test(o.perEur) &&
		o.fxSource === 'ecb' &&
		typeof o.fxDay === 'string' &&
		DAY.test(o.fxDay)
	);
}

/** How a pool's rate at a moment came about. @param {unknown} v */
function validPool(v) {
	if (!v || typeof v !== 'object') return false;
	const o = /** @type {Record<string, any>} */ (v);
	const q = o.quoteRate;
	return (
		/^[a-z]{2,20}$/.test(o.chain) &&
		/^0x[0-9a-f]{40}$/.test(o.contract) &&
		[2, 3, 4].includes(o.version) &&
		/^0x([0-9a-f]{40}|[0-9a-f]{64})$/.test(o.id) &&
		Number.isSafeInteger(o.block) &&
		(o.quote === 'ETH' || o.quote === 'USDC') &&
		[o.price, o.depth, o.deviation].every((d) => typeof d === 'string' && DECIMAL.test(d)) &&
		Array.isArray(o.compared) &&
		o.compared.length <= 20 &&
		o.compared.every((b) => Number.isSafeInteger(b)) &&
		Boolean(q) &&
		(q.precision === undefined || ['time', 'block', 'day'].includes(q.precision)) &&
		validValue({ ...q, usdRate: null })
	);
}

/** @param {unknown} v @returns {v is StoredRate | StoredFx} */
function validValue(v) {
	if (!v || typeof v !== 'object') return false;
	const o = /** @type {Record<string, unknown>} */ (v);
	if (typeof o.source !== 'string' || !SOURCE.test(o.source)) return false;
	if (typeof o.at !== 'string' || !AT.test(o.at)) return false;
	if (o.ref !== undefined && (typeof o.ref !== 'string' || o.ref.length > 200)) return false;
	if (o.pair !== undefined && (typeof o.pair !== 'string' || !/^[A-Z0-9]{3,20}$/.test(o.pair))) {
		return false;
	}
	if (o.via !== undefined && !validVia(o.via)) return false;
	if (o.pool !== undefined && !validPool(o.pool)) return false;
	if (typeof o.perEur === 'string') return DECIMAL.test(o.perEur);
	if (typeof o.rate !== 'string' || !DECIMAL.test(o.rate)) return false;
	return o.usdRate === null || (typeof o.usdRate === 'string' && DECIMAL.test(o.usdRate));
}

/** Only the fields of an answer that are kept. @param {StoredRate | StoredFx} v */
function pick(v) {
	if ('perEur' in v) return { perEur: v.perEur, source: v.source, at: v.at };
	return {
		rate: v.rate,
		usdRate: v.usdRate ?? null,
		source: v.source,
		at: v.at,
		...(v.ref ? { ref: v.ref } : {}),
		...(v.pair ? { pair: v.pair } : {}),
		...(v.via
			? {
					via: {
						quote: v.via.quote,
						price: v.via.price,
						perEur: v.via.perEur,
						fxSource: v.via.fxSource,
						fxDay: v.via.fxDay
					}
				}
			: {}),
		...(v.pool ? { pool: pickPool(v.pool) } : {})
	};
}

/** Only the fields of a pool's origin that are kept. @param {PoolOrigin} p @returns {PoolOrigin} */
function pickPool(p) {
	const { usdRate: _, ...quoteRate } = /** @type {StoredRate} */ (
		pick({ ...p.quoteRate, usdRate: null })
	);
	return {
		chain: p.chain,
		contract: p.contract,
		version: p.version,
		id: p.id,
		block: p.block,
		quote: p.quote,
		price: p.price,
		depth: p.depth,
		quoteRate: {
			...quoteRate,
			...(p.quoteRate.precision ? { precision: p.quoteRate.precision } : {})
		},
		compared: [...p.compared],
		deviation: p.deviation
	};
}

/**
 * Spans of days, sorted and merged where they overlap or touch.
 *
 * @param {[string, string][]} spans
 * @returns {[string, string][]}
 */
function merge(spans) {
	const sorted = [...spans].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
	/** @type {[string, string][]} */
	const out = [];
	for (const [from, to] of sorted) {
		const last = out.at(-1);
		if (last && from <= addDays(last[1], 1)) {
			if (to > last[1]) last[1] = to;
		} else out.push([from, to]);
	}
	return out;
}

/**
 * @param {object} [options]
 * @param {unknown} [options.data] what `toJSON()` gave before; anything else is ignored
 * @param {() => void} [options.changed] called after each change (the file store writes then)
 * @param {() => Date} [options.now]
 * @param {number} [options.perSource]
 * @param {number} [options.ecbPerCurrency]
 */
export function createRateStore({
	data = null,
	changed = () => {},
	now = () => new Date(),
	perSource = RATE_STORE_PER_SOURCE,
	ecbPerCurrency = RATE_STORE_ECB_PER_CURRENCY
} = {}) {
	/** @type {Map<string, StoredRate | StoredFx>} in the order written, oldest first */
	const rates = new Map();
	/** @type {Map<string, number>} answers per source */
	const counts = new Map();
	/** @type {Map<string, EcbSeries>} */
	const ecb = new Map();
	/** Whether `data` was there and could not be read as a whole. */
	let damaged = false;

	const today = () => now().toISOString().slice(0, 10);

	/** @param {string} key @param {StoredRate | StoredFx} value */
	function set(key, value) {
		const source = /** @type {string} */ (key.split('|', 1)[0]);
		if (rates.has(key)) rates.delete(key);
		else counts.set(source, (counts.get(source) ?? 0) + 1);
		rates.set(key, pick(value));
		// The oldest of this source goes; the others are not touched.
		while ((counts.get(source) ?? 0) > perSource) {
			for (const k of rates.keys()) {
				if (k.startsWith(`${source}|`)) {
					rates.delete(k);
					counts.set(source, /** @type {number} */ (counts.get(source)) - 1);
					break;
				}
			}
		}
	}

	/** @param {string} currency @param {EcbSeries} series */
	function boundEcb(currency, series) {
		if (series.days.size <= ecbPerCurrency) return;
		const dates = [...series.days.keys()].sort();
		for (const d of dates.slice(0, dates.length - ecbPerCurrency)) series.days.delete(d);
		const oldest = /** @type {string} */ (dates[dates.length - ecbPerCurrency]);
		// A span is complete from the oldest day kept on.
		series.spans = series.spans
			.filter(([, to]) => to >= oldest)
			.map(([from, to]) => [from < oldest ? oldest : from, to]);
		ecb.set(currency, series);
	}

	/**
	 * Take in kept data: every entry checked, one that is not right left out;
	 * an answer already here stays as it is.
	 *
	 * @param {unknown} data
	 * @returns {boolean} whether all of it could be read
	 */
	function absorb(data) {
		const d = /** @type {any} */ (data);
		if (!d || typeof d !== 'object' || d.version !== RATE_STORE_VERSION) return false;
		let whole = true;
		if (d.rates && typeof d.rates === 'object') {
			for (const [key, value] of Object.entries(d.rates)) {
				if (!KEY.test(key) || !validValue(value)) whole = false;
				else if (!rates.has(key)) set(key, value);
			}
		} else whole = false;
		if (d.ecb && typeof d.ecb === 'object') {
			for (const [currency, s] of Object.entries(d.ecb)) {
				if (!/^[A-Z]{3}$/.test(currency) || !s || typeof s !== 'object') {
					whole = false;
					continue;
				}
				const series = ecb.get(currency) ?? { days: new Map(), spans: [] };
				for (const [day, perEur] of Object.entries(/** @type {any} */ (s).days ?? {})) {
					if (DAY.test(day) && typeof perEur === 'string' && DECIMAL.test(perEur)) {
						if (!series.days.has(day)) series.days.set(day, perEur);
					} else whole = false;
				}
				const spans = Array.isArray(/** @type {any} */ (s).spans)
					? /** @type {unknown[]} */ (/** @type {any} */ (s).spans).filter(
							(x) =>
								Array.isArray(x) &&
								x.length === 2 &&
								DAY.test(x[0]) &&
								DAY.test(x[1]) &&
								x[0] <= x[1]
						)
					: [];
				series.spans = merge([...series.spans, .../** @type {[string, string][]} */ (spans)]);
				ecb.set(currency, series);
				boundEcb(currency, series);
			}
		} else whole = false;
		return whole;
	}

	// What was kept before.
	if (data !== null && data !== undefined) damaged = !absorb(data);

	/**
	 * A kept answer, or undefined.
	 *
	 * @param {string} source
	 * @param {string} asset a symbol, `<chain>:<contract>`, or EUR for an fx leg
	 * @param {string} quote EUR, or the currency of an fx leg
	 * @param {string} day YYYY-MM-DD, or YYYY-MM-DDTHH:MM (UTC) for a price at a moment
	 */
	function get(source, asset, quote, day) {
		return rates.get(`${source}|${asset}|${quote}|${day}`);
	}

	/**
	 * Keep an answer – only for a day, or a minute, that is over.
	 *
	 * @param {string} source
	 * @param {string} asset
	 * @param {string} quote
	 * @param {string} day YYYY-MM-DD, or YYYY-MM-DDTHH:MM (UTC) for a price at a moment
	 * @param {StoredRate | StoredFx} value
	 * @returns {boolean} whether it was kept
	 */
	function put(source, asset, quote, day, value) {
		const key = `${source}|${asset}|${quote}|${day}`;
		if (!PERIOD.test(day) || !KEY.test(key) || !validValue(value)) return false;
		const over = day.length === 10 ? day < today() : day < now().toISOString().slice(0, 16);
		if (!over) return false;
		const before = rates.get(key);
		if (before && JSON.stringify(before) === JSON.stringify(pick(value))) return true;
		set(key, value);
		changed();
		return true;
	}

	/**
	 * The ECB rate of a currency for a day (units per euro, of the day or the
	 * last published in the week before), when the store holds all the ECB
	 * published around it: `undefined` when it does not know, null when the
	 * ECB published none that week.
	 *
	 * @param {string} currency
	 * @param {string} day
	 * @param {number} lookback days
	 * @returns {{ date: string, perEur: string } | null | undefined}
	 */
	function ecbDay(currency, day, lookback) {
		const series = ecb.get(currency);
		if (!series) return undefined;
		const start = addDays(day, -lookback);
		if (!series.spans.some(([from, to]) => from <= start && to >= day)) return undefined;
		for (let d = day; d >= start; d = addDays(d, -1)) {
			const perEur = series.days.get(d);
			if (perEur) return { date: d, perEur };
		}
		return null;
	}

	/**
	 * Keep what the ECB published for a currency from one day to another. The
	 * span counts as complete from `from` up to its newest day, and never up
	 * to today: the newest days may still get a rate of their own.
	 *
	 * With `through`, the span counts as complete up to that day (never past
	 * yesterday) even where its last days have no rate (a weekend, a holiday,
	 * a span without any): the ECB answered for all of it (the seed's chunks).
	 *
	 * @param {string} currency
	 * @param {string} from YYYY-MM-DD, the first day asked
	 * @param {{ date: string, perEur: string }[]} days
	 * @param {string} [through] YYYY-MM-DD, the last day asked
	 */
	function putEcb(currency, from, days, through) {
		const yesterday = addDays(today(), -1);
		const kept = days.filter(
			(d) => DAY.test(d.date) && d.date <= yesterday && DECIMAL.test(d.perEur)
		);
		const newest =
			through && DAY.test(through)
				? through < yesterday
					? through
					: yesterday
				: kept.reduce((n, d) => (d.date > n ? d.date : n), '');
		if (!DAY.test(from) || !newest || newest < from) return;
		const series = ecb.get(currency) ?? { days: new Map(), spans: [] };
		let change = false;
		for (const d of kept) {
			if (series.days.get(d.date) !== d.perEur) {
				series.days.set(d.date, d.perEur);
				change = true;
			}
		}
		const spans = merge([...series.spans, [from, newest]]);
		if (JSON.stringify(spans) !== JSON.stringify(series.spans)) change = true;
		series.spans = spans;
		ecb.set(currency, series);
		boundEcb(currency, series);
		if (change) changed();
	}

	/**
	 * Whether the ECB days of a currency from one day to another are all kept
	 * (a span read as a whole covers them): the seed asks for them no more.
	 *
	 * @param {string} currency
	 * @param {string} from
	 * @param {string} to
	 */
	function ecbCovers(currency, from, to) {
		const series = ecb.get(currency);
		return Boolean(series?.spans.some(([a, b]) => a <= from && b >= to));
	}

	/**
	 * How many ECB days of a currency are kept from one day to another.
	 *
	 * @param {string} currency
	 * @param {string} from
	 * @param {string} to
	 */
	function ecbCount(currency, from, to) {
		const series = ecb.get(currency);
		let n = 0;
		for (const d of series?.days.keys() ?? []) if (d >= from && d <= to) n++;
		return n;
	}

	/** How much is kept: answers per source, ECB days per currency. */
	function size() {
		return {
			rates: Object.fromEntries(counts),
			ecb: Object.fromEntries([...ecb].map(([c, s]) => [c, s.days.size]))
		};
	}

	/** Everything, as plain JSON; `createRateStore({ data })` reads it back. */
	function toJSON() {
		return {
			version: RATE_STORE_VERSION,
			rates: Object.fromEntries(rates),
			ecb: Object.fromEntries(
				[...ecb].map(([c, s]) => [
					c,
					{
						spans: s.spans,
						days: Object.fromEntries([...s.days].sort(([a], [b]) => (a < b ? -1 : 1)))
					}
				])
			)
		};
	}

	return {
		get,
		put,
		/** Take in what another process kept meanwhile (the seed, a second bridge), without changing what is here. */
		absorb,
		ecbDay,
		putEcb,
		ecbCovers,
		ecbCount,
		size,
		toJSON,
		/** Whether the data handed in could not be read as a whole (a file to write anew). */
		get damaged() {
			return damaged;
		}
	};
}

/** @typedef {ReturnType<typeof createRateStore>} RateStore */
