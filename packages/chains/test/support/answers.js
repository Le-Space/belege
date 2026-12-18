// SPDX-License-Identifier: AGPL-3.0-or-later
// Answers that are no answer, made up: an HTML page with HTTP 200, an empty
// body, a throttle page, a plan used up (as a page and as JSON-RPC), a body
// larger than the caller reads – through the JSON fetcher and the Alchemy
// reader. A fetch handed in, no server: answers.test.js runs it in Node,
// browser/scenario.js in Chromium too. Key, addresses and hashes are made up.

import { createJsonFetcher } from '../../src/http.js';
import { createAlchemyReader } from '../../src/alchemy.js';
import { CHAINS } from '../../src/registry.js';
import { TOKENS_WALLET, fakeAlchemyFetch } from './fake-alchemy-fetch.js';

export const FAKE_KEY = 'fakeAlchemyKey_0123456789abcdef';
const URL_ = 'https://rpc.example.com/v1/some/path';
const BASE = 'https://eth-mainnet.g.alchemy.example/v2';
const ethereum = /** @type {import('../../src/registry.js').EvmChain} */ (CHAINS.ethereum);

const html = `<!DOCTYPE html><html><body>Something went wrong ${FAKE_KEY}</body></html>`;

/**
 * A fetch that answers from a list, one per request (the last one again when
 * the list runs out), and counts the requests.
 *
 * @param {(() => Response)[]} answers
 */
function scripted(answers) {
	let n = 0;
	/** @type {typeof fetch} */
	const f = async () => answers[Math.min(n++, answers.length - 1)]();
	return { fetch: f, count: () => n };
}

/**
 * An answer whose body fails as the bridge's capped read fails
 * (bridge/src/public-fetch.js). As an object of its own: a browser's stream
 * would not hand the error on as it is.
 */
const tooLarge = () =>
	/** @type {Response} */ (
		/** @type {unknown} */ ({
			status: 200,
			ok: true,
			headers: new Headers({ 'content-type': 'application/json' }),
			text: async () => {
				throw Object.assign(new Error('the answer is larger than allowed'), {
					code: 'ANSWER_TOO_LARGE'
				});
			}
		})
	);

/** @param {any} error */
const summary = (error) => ({
	code: error?.code ?? null,
	kind: error?.bodyKind ?? null,
	status: error?.httpStatus ?? null,
	// what a person could see: the host, never the path, the key or the body
	clean:
		typeof error?.message === 'string' &&
		!error.message.includes(FAKE_KEY) &&
		!error.message.includes('/v1/some/path') &&
		!error.message.includes('Something went wrong')
});

/** @param {() => Promise<unknown>} run */
async function failure(run) {
	try {
		await run();
		return { code: 'NO_ERROR' };
	} catch (error) {
		return summary(error);
	}
}

/**
 * The JSON fetcher on each kind of non-answer.
 *
 * @param {(() => Response)[]} answers
 */
async function fetcherOn(answers) {
	const s = scripted(answers);
	const get = createJsonFetcher({ fetch: s.fetch, retries: 2, sleep: async () => {} });
	const result = await failure(() => get(URL_));
	return { ...result, requests: s.count() };
}

/** A wallet whose transactions only the nonce shows: one in each of ten blocks. */
const HIDDEN = [3, 7, 11, 15, 19, 23, 27, 31, 35, 39];
const hex = (/** @type {number} */ n) => `0x${n.toString(16)}`;
const hiddenHash = (/** @type {number} */ b) => `0x${b.toString(16).padStart(64, '0')}`;

/** @param {any} c */
function hiddenAnswer(c) {
	switch (c.method) {
		case 'eth_chainId':
			return '0x1';
		case 'eth_blockNumber':
			return hex(40);
		case 'alchemy_getAssetTransfers':
			return { transfers: [] };
		case 'eth_getTransactionCount':
			return hex(HIDDEN.filter((b) => b <= Number(BigInt(c.params[1]))).length);
		case 'eth_getBlockByNumber': {
			const b = Number(BigInt(c.params[0]));
			return {
				timestamp: hex(1_790_000_000 + b * 12),
				transactions: [
					{ hash: hiddenHash(b), from: TOKENS_WALLET, to: TOKENS_WALLET, value: '0x0' }
				]
			};
		}
		case 'eth_getTransactionReceipt':
			return {
				status: '0x1',
				blockNumber: hex(Number(BigInt(c.params[0]))),
				transactionIndex: '0x0',
				gasUsed: '0x5208',
				effectiveGasPrice: '0x3b9aca00'
			};
		case 'eth_getBalance':
			return '0x0';
		case 'alchemy_getTokenBalances':
			return { tokenBalances: [] };
		default:
			throw new Error(`not answered: ${c.method}`);
	}
}

/** Blocks are asked a few at a time: fifty full blocks are more than the bridge reads at once. */
async function blocksPerRequest() {
	let most = 0;
	/** @type {typeof fetch} */
	const f = async (_input, init) => {
		const body = JSON.parse(String(init?.body));
		const calls = Array.isArray(body) ? body : [body];
		most = Math.max(most, calls.filter((c) => c.method === 'eth_getBlockByNumber').length);
		const out = calls.map((c) => ({ jsonrpc: '2.0', id: c.id, result: hiddenAnswer(c) }));
		return Response.json(Array.isArray(body) ? out : out[0]);
	};
	const r = await createAlchemyReader({ fetch: f, sleep: async () => {} }).read({
		chain: ethereum,
		address: TOKENS_WALLET,
		key: FAKE_KEY,
		baseUrl: BASE
	});
	return { fees: r.normal.length, most };
}

/**
 * The Alchemy reader when the first answers are no answer, then the fake
 * Alchemy's real ones.
 *
 * @param {(() => Response)[]} first
 */
async function alchemyOn(first) {
	const real = fakeAlchemyFetch().fetch;
	let n = 0;
	/** @type {typeof fetch} */
	const f = async (input, init) => (n < first.length ? first[n++]() : real(input, init));
	const reader = createAlchemyReader({ fetch: f, sleep: async () => {} });
	const result = await failure(() =>
		reader.read({ chain: ethereum, address: TOKENS_WALLET, key: FAKE_KEY, baseUrl: BASE })
	);
	return { ...result, requests: n };
}

const rpcError = (/** @type {number} */ status, /** @type {string} */ message) => () =>
	Response.json({ jsonrpc: '2.0', id: 1, error: { code: 429, message } }, { status });

export async function answerScenarios() {
	const ok = () => Response.json({ result: 'fine' });
	const page = () => new Response(html, { status: 200, headers: { 'content-type': 'text/html' } });
	const empty = () => new Response('', { status: 200 });
	const throttle = () => new Response('Too Many Requests, slow down', { status: 200 });
	const quotaPage = () =>
		new Response('<html>Monthly capacity limit exceeded</html>', { status: 200 });
	const quotaJson = rpcError(
		429,
		`Monthly capacity limit exceeded. Visit https://dashboard.alchemy.example/${FAKE_KEY}`
	);
	return {
		fetcher: {
			html: await fetcherOn([page]),
			empty: await fetcherOn([empty]),
			throttleThenOk: await fetcherOn([throttle, ok]),
			throttle: await fetcherOn([throttle]),
			quotaPage: await fetcherOn([quotaPage]),
			quotaJson: await fetcherOn([quotaJson]),
			tooLarge: await fetcherOn([tooLarge])
		},
		alchemy: {
			html: await alchemyOn([page, page]),
			quota: await alchemyOn([quotaJson]),
			// Compute units per second used up: waited out, then read.
			perSecond: await alchemyOn([
				rpcError(429, 'Your app has exceeded its compute units per second capacity')
			]),
			jsonRpcError: await alchemyOn([
				() =>
					Response.json({
						jsonrpc: '2.0',
						id: 1,
						error: { code: -32602, message: 'invalid params' }
					})
			]),
			tooLarge: await alchemyOn([tooLarge])
		},
		blocks: await blocksPerRequest()
	};
}
