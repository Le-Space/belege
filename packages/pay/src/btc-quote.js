// SPDX-License-Identifier: AGPL-3.0-or-later
// The BTC/USD rate of the moment, for a price in satoshis (quote.js, satsFor).
//
// It is Kraken's last trade of XBT/USD (GET /0/public/Ticker), kept for at
// most 60 seconds. The request names nothing but the pair. Without a rate
// there is no price: nothing is guessed, and the caller leaves the offer out.

/** How long a rate is used. */
export const QUOTE_SECONDS = 60;
/** After a failed read, Kraken is not asked again this long. */
export const QUOTE_RETRY_SECONDS = 10;
export const KRAKEN_TICKER = 'https://api.kraken.com/0/public/Ticker?pair=XBTUSD';
/** A rate outside these is taken for an error, not for the market. USD per BTC. */
const PLAUSIBLE = { min: 1_000, max: 10_000_000 };

/**
 * The live BTC/USD rate, read at most once in QUOTE_SECONDS.
 *
 * @param {object} [o]
 * @param {typeof fetch} [o.fetch]
 * @param {() => Date} [o.now]
 * @param {number} [o.timeoutMs]
 * @param {(line: string) => void} [o.log]
 * @param {string} [o.url] Kraken's ticker for XBT/USD, or a proxy that answers like it
 * @returns {{ rate: () => Promise<{ usdPerBtc: string, at: string, source: string } | null> }}
 *   `rate`: the rate and when it was read, or null where there is none now
 */
export function createBtcQuote({
	fetch: f = globalThis.fetch,
	now = () => new Date(),
	timeoutMs = 3000,
	log = () => {},
	url = KRAKEN_TICKER
} = {}) {
	/** @typedef {{ usdPerBtc: string, at: string, source: string, read: number }} Kept */
	/** @type {Kept | null} */
	let kept = null;
	let failedAt = -Infinity;
	/** @type {Promise<Kept | null> | null} */
	let reading = null;

	async function read() {
		const res = await f(url, {
			signal: AbortSignal.timeout(timeoutMs),
			headers: { accept: 'application/json' }
		});
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		const answer = await res.json();
		if (Array.isArray(answer?.error) && answer.error.length)
			throw new Error('Kraken answered with an error');
		const pair =
			answer?.result && typeof answer.result === 'object' ? Object.values(answer.result)[0] : null;
		// c: the last trade closed, [price, lot volume]
		const last = /** @type {any} */ (pair)?.c?.[0];
		if (typeof last !== 'string' || !/^\d{1,9}(\.\d{1,8})?$/.test(last))
			throw new Error('no last trade in the answer');
		const usdPerBtc = last.includes('.') ? last.replace(/0+$/, '').replace(/\.$/, '') : last;
		if (!(Number(usdPerBtc) >= PLAUSIBLE.min && Number(usdPerBtc) <= PLAUSIBLE.max))
			throw new Error('the rate is not plausible');
		const t = now();
		return {
			usdPerBtc,
			at: t.toISOString(),
			source: 'Kraken, XBT/USD, last trade',
			read: t.getTime()
		};
	}

	return {
		async rate() {
			const t = now().getTime();
			if (kept && t - kept.read < QUOTE_SECONDS * 1000 && t >= kept.read)
				return { usdPerBtc: kept.usdPerBtc, at: kept.at, source: kept.source };
			kept = null;
			if (t - failedAt < QUOTE_RETRY_SECONDS * 1000) return null;
			reading ??= read()
				.then(
					(r) => (kept = r),
					(e) => {
						failedAt = now().getTime();
						log(
							`${now().toISOString()} BTC/USD rate not read: ${String(/** @type {Error} */ (e)?.message ?? e).slice(0, 120)}`
						);
						return null;
					}
				)
				.finally(() => {
					reading = null;
				});
			const r = await reading;
			return r ? { usdPerBtc: r.usdPerBtc, at: r.at, source: r.source } : null;
		}
	};
}
