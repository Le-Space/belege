// SPDX-License-Identifier: AGPL-3.0-or-later
// How both Bitcoin readers (bitcoin.js, bitcoin-address.js) ask an Esplora
// API: one request per address, so a wallet asks many, and a public API
// limits them.

import { createJsonFetcher, WalletError } from './http.js';

/**
 * Pauses after the API has refused a page although it answered before. A
 * public Esplora limits how fast one may ask; mempool.space answers 503 or 429
 * then, and in a browser, where that answer lacks CORS headers, the refusal
 * looks like no answer at all.
 */
const THROTTLE_PAUSES = [15_000, 30_000, 60_000];

/**
 * A getter that waits when the API limits requests. Before the API has
 * answered once, an error is what it says; after that, a refusal (no answer,
 * 429, 5xx) is taken as the limit: wait, ask again, and at last say that the
 * API limits requests, not that it is not reachable.
 *
 * @param {string} api
 * @param {{ fetch?: typeof fetch, timeoutMs?: number, sleep?: (ms: number) => Promise<void> }} p
 */
export function patientGetter(api, p) {
	const sleep = p.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
	const get = createJsonFetcher({
		fetch: p.fetch ?? globalThis.fetch,
		timeoutMs: p.timeoutMs,
		sleep
	});
	const host = new URL(api).host;
	let answered = false;
	/** @param {any} e */
	const refused = (e) =>
		e instanceof WalletError &&
		(e.code === 'WALLET_RATE_LIMIT' ||
			e.code === 'WALLET_UNREACHABLE' ||
			e.code === 'WALLET_TIMEOUT' ||
			(e.code === 'WALLET_NODE' && Number(e.httpStatus) >= 500));
	/** @param {string} url */
	return async function patient(url) {
		for (let round = 0; ; round++) {
			try {
				const body = await get(url);
				answered = true;
				return body;
			} catch (e) {
				const limited =
					/** @type {any} */ (e)?.code === 'WALLET_RATE_LIMIT' || (answered && refused(e));
				if (!limited) throw e;
				if (round >= THROTTLE_PAUSES.length)
					throw new WalletError(
						`${host} limits requests: try again in a few minutes`,
						'WALLET_RATE_LIMIT',
						429
					);
				await sleep(THROTTLE_PAUSES[round]);
			}
		}
	};
}
