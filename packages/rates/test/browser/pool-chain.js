// SPDX-License-Identifier: AGPL-3.0-or-later
// A made-up chain behind a made-up Alchemy key, for the pool's rate at a
// cut-off: blocks every 12 seconds, one Uniswap V2 pair of a token against
// WETH whose reserves depend on the block, every other pool absent. Like a
// node, a contract that is not there (any more) at a block answers `0x`.
import { DEX_CHAINS } from '../../src/dex-rate.js';

export const KEY = 'test-key-1234';
export const TOKEN = `0x${'5e'.repeat(20)}`;
export const PAIR = `0x${'a2'.repeat(20)}`;
const E18 = 10n ** 18n;
/** When the chain began; a block every 12 seconds from then on. */
const GENESIS = Date.parse('2026-12-01T00:00:11Z') / 1000;

const eth = DEX_CHAINS.ethereum;
const hex = (/** @type {bigint | number} */ n) => `0x${BigInt(n).toString(16)}`;
const uint = (/** @type {bigint} */ n) => n.toString(16).padStart(64, '0');
const address = (/** @type {string} */ a) => a.slice(2).padStart(64, '0');

/** The last block at or before an instant. @param {string} instant */
export const blockOf = (instant) => Math.floor((Date.parse(instant) / 1000 - GENESIS) / 12);

/**
 * @param {object} [p]
 * @param {(block: number) => { eth: number, tokens: number } | null} [p.pair] the pair's reserves
 *   in whole units at a block; null: no pair there
 * @param {string} [p.now] the newest final block's moment
 * @param {number} [p.goneFrom] from this block on the token's contract is empty and its pair gone
 * @param {(body: any) => Response | null} [p.fail] an answer instead of the node's
 */
export function poolChain({
	pair = () => ({ eth: 10, tokens: 1_000_000 }),
	now = '2027-01-02T10:00:00Z',
	goneFrom = Infinity,
	fail = () => null
} = {}) {
	/** @type {any[]} */
	const asked = [];
	const final = blockOf(now);
	/** @type {typeof fetch} */
	const fetch = async (input, init) => {
		if (String(input) !== `https://eth-mainnet.g.alchemy.com/v2/${KEY}`) {
			return new Response('{}', { status: 404 });
		}
		const body = JSON.parse(String(init?.body));
		asked.push(body);
		const failed = fail(body);
		if (failed) return failed;
		const answer = (/** @type {unknown} */ result) =>
			new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result }));
		if (body.method === 'eth_getBlockByNumber') {
			const n = body.params[0] === 'finalized' ? final : Number(body.params[0]);
			return answer(n > final ? null : { number: hex(n), timestamp: hex(GENESIS + n * 12) });
		}
		const [{ to, data }, tag] = body.params;
		const block = Number(tag);
		const there = block >= goneFrom ? null : pair(block);
		const selector = data.slice(0, 10);
		if (to === eth.v2Factory) {
			const found = there && data.endsWith(address(eth.weth)) ? PAIR : `0x${'0'.repeat(40)}`;
			return answer(`0x${address(found)}`);
		}
		if (to === eth.v3Factory || to === eth.v4StateView) return answer(`0x${uint(0n)}`);
		const wei = BigInt(Math.round((there?.eth ?? 0) * 1e6)) * 10n ** 12n;
		if (to === eth.weth) return answer(`0x${uint(wei)}`);
		if (to !== PAIR || !there) return answer('0x');
		if (selector === '0x0dfe1681') return answer(`0x${address(TOKEN)}`);
		if (selector === '0x0902f1ac') {
			return answer(`0x${uint(BigInt(there.tokens) * E18)}${uint(wei)}${uint(0n)}`);
		}
		return answer('0x');
	};
	return { fetch, asked };
}

/**
 * CoinGecko without the token, Kraken with ETH at 2,000 EUR a minute before the cut-off.
 *
 * @param {Record<string, number>} [status] another HTTP status by a part of the URL
 * @param {Record<string, unknown>} [bodies] another body by a part of the URL
 * @returns {typeof fetch}
 */
export const markets =
	(status = {}, bodies = {}) =>
	async (input) => {
		const url = String(input);
		const part = Object.keys(status).find((p) => url.includes(p));
		if (part !== undefined) return new Response('{}', { status: status[part] });
		const given = Object.keys(bodies).find((p) => url.includes(p));
		if (given !== undefined) return new Response(JSON.stringify(bodies[given]));
		if (url.includes('api.kraken.com/0/public/OHLC') && url.includes('ETHEUR')) {
			const quarter = Date.parse('2026-12-31T22:45:00Z') / 1000;
			return new Response(
				JSON.stringify({
					error: [],
					result: { XETHZEUR: [[quarter, '2000', '0', '0', '0', '0', '1', 4]], last: 0 }
				})
			);
		}
		return new Response('{}', { status: 404 });
	};
