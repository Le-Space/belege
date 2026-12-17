// SPDX-License-Identifier: AGPL-3.0-or-later
// A Hedera Mirror Node for tests, in memory: it answers what the Hedera
// reader asks (hedera.js) from a list of made-up transactions, in the Mirror
// Node's form (amounts in tinybars, 100 a page, the time walked in windows of
// 60 days, so a page can be empty and still name a next one). Accounts,
// tokens, hashes and amounts are made up.
//
//   const api = fakeMirror({ txs: [hederaTx({ day: '2026-10-05', payer: OURS, transfers: [[OURS, -500], [SHOP, 500]] })] });
//   await readHedera({ account: OURS, from, to, fetch: api.fetch, endpoints: { api: api.url } });

import { sha384 } from '@noble/hashes/sha2.js';
import { toBase64, utf8 } from '@le-space/ledger/bytes';

/** The node every made-up transaction went to, and where the rest of a fee goes. */
export const FAKE_NODE = '0.0.3';
export const FAKE_FEE_ACCOUNT = '0.0.98';

const WINDOW = 60 * 86400;
const nanos = (/** @type {string} */ stamp) => {
	const [s, n = '0'] = stamp.split('.');
	return BigInt(s) * 1_000_000_000n + BigInt(n.padEnd(9, '0'));
};
const stampOf = (/** @type {bigint} */ n) =>
	`${n / 1_000_000_000n}.${String(n % 1_000_000_000n).padStart(9, '0')}`;

let counter = 0;

/**
 * A transaction in the Mirror Node's form. `transfers` is what moved besides
 * the fee; the fee is taken from the payer and split between the node and the
 * fee account, as the network does.
 *
 * @param {object} o
 * @param {string} o.day YYYY-MM-DD; the time of day counts up with every transaction made
 * @param {string} o.payer
 * @param {string} [o.name]
 * @param {number} [o.fee] tinybars
 * @param {string} [o.result]
 * @param {[string, number][]} [o.transfers] [account, tinybars]
 * @param {[string, string, number][]} [o.tokens] [token id, account, units]
 * @param {[string, number][]} [o.rewards] [account, tinybars], paid from 0.0.800 on top of `transfers`
 * @param {string} [o.entity]
 * @param {string} [o.memo]
 * @param {boolean} [o.nodePays] a duplicate: the payer is charged nothing
 */
export function hederaTx({
	day,
	payer,
	name = 'CRYPTOTRANSFER',
	fee = 100_000,
	result = 'SUCCESS',
	transfers = [],
	tokens = [],
	rewards = [],
	entity,
	memo = '',
	nodePays = false
}) {
	const seconds = Math.floor(Date.parse(`${day}T08:00:00Z`) / 1000) + ++counter * 60;
	/** @type {Map<string, number>} */
	const net = new Map();
	const add = (/** @type {string} */ a, /** @type {number} */ n) =>
		net.set(a, (net.get(a) ?? 0) + n);
	const failed = result !== 'SUCCESS';
	if (!failed) for (const [a, n] of transfers) add(a, n);
	if (!nodePays) {
		add(payer, -fee);
		add(FAKE_NODE, Math.floor(fee / 10));
		add(FAKE_FEE_ACCOUNT, fee - Math.floor(fee / 10));
	}
	for (const [a, n] of rewards) {
		add(a, n);
		add('0.0.800', -n);
	}
	return {
		consensus_timestamp: `${seconds}.000000${String(counter).padStart(3, '0')}`,
		transaction_id: `${payer}-${seconds - 5}-000000000`,
		transaction_hash: toBase64(sha384(utf8(`hedera tx:${day}:${counter}`))),
		name,
		result,
		charged_tx_fee: nodePays ? 0 : fee,
		entity_id: entity ?? null,
		memo_base64: memo ? toBase64(utf8(memo)) : '',
		node: FAKE_NODE,
		nonce: 0,
		scheduled: false,
		transfers: [...net]
			.filter(([, n]) => n !== 0)
			.map(([account, amount]) => ({ account, amount, is_approval: false })),
		token_transfers: failed
			? []
			: tokens.map(([token_id, account, amount]) => ({
					token_id,
					account,
					amount,
					is_approval: false
				})),
		staking_reward_transfers: rewards.map(([account, amount]) => ({ account, amount })),
		nft_transfers: []
	};
}

/**
 * @param {object} o
 * @param {ReturnType<typeof hederaTx>[]} o.txs
 * @param {Record<string, { hbar: number, evm?: string, created?: string, tokens?: Record<string, [number, number]> }>} [o.accounts]
 *   `created`: YYYY-MM-DD, answered as the account's `created_timestamp`
 *   by account id: the HBAR balance now, its EVM address, and [balance, decimals] of each token held
 * @param {Record<string, { decimals: number, type?: string }>} [o.tokens] what GET /tokens/<id> knows
 * @param {string} [o.now] YYYY-MM-DD, where the walk through the windows ends
 * @param {number} [o.page] transactions a page, when fewer than 100
 * @param {boolean} [o.down] every request fails as a network error
 */
export function fakeMirror({
	txs,
	accounts = {},
	tokens = {},
	now = '2026-12-31',
	page,
	down = false
}) {
	const url = 'https://mirror.example.com';
	/** @type {string[]} */
	const calls = [];
	const end = BigInt(Math.floor(Date.parse(`${now}T00:00:00Z`) / 1000)) * 1_000_000_000n;
	const json = (/** @type {unknown} */ body, status = 200) =>
		new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
	const notFound = () => json({ _status: { messages: [{ message: 'Not found' }] } }, 404);

	/** @type {typeof fetch} */
	const fakeFetch = async (input) => {
		const href = String(input);
		calls.push(href);
		if (down) throw new TypeError('fetch failed');
		if (!href.startsWith(`${url}/api/v1/`)) return notFound();
		const at = new URL(href);
		const path = at.pathname.slice('/api/v1'.length);

		let m = path.match(/^\/accounts\/([^/]+)$/);
		if (m) {
			const asked = decodeURIComponent(m[1]);
			const id = Object.keys(accounts).find((a) => a === asked || accounts[a].evm === asked);
			if (!id) return notFound();
			return json({
				account: id,
				evm_address: accounts[id].evm ?? null,
				created_timestamp: accounts[id].created
					? `${Math.floor(Date.parse(`${accounts[id].created}T00:00:00Z`) / 1000)}.000000000`
					: null,
				balance: { balance: accounts[id].hbar, timestamp: stampOf(end), tokens: [] },
				links: { next: null }
			});
		}
		m = path.match(/^\/accounts\/([^/]+)\/tokens$/);
		if (m) {
			const held = accounts[decodeURIComponent(m[1])]?.tokens ?? {};
			return json({
				tokens: Object.entries(held).map(([token_id, [balance, decimals]]) => ({
					token_id,
					balance,
					decimals
				})),
				links: { next: null }
			});
		}
		m = path.match(/^\/tokens\/([^/]+)$/);
		if (m) {
			const t = tokens[decodeURIComponent(m[1])];
			if (!t) return notFound();
			return json({
				token_id: m[1],
				decimals: String(t.decimals),
				type: t.type ?? 'FUNGIBLE_COMMON'
			});
		}
		if (path !== '/transactions') return notFound();

		const q = at.searchParams;
		const account = q.get('account.id');
		const limit = Math.min(Number(q.get('limit') ?? 25), page ?? 100);
		let lower = 0n;
		let upper = end;
		for (const t of q.getAll('timestamp')) {
			const [op, value] = t.split(':');
			if (op === 'gte') lower = nanos(value);
			else if (op === 'gt') lower = nanos(value) + 1n;
			else if (op === 'lt') upper = nanos(value) < upper ? nanos(value) : upper;
		}
		if (!account) {
			const newest = [...txs].sort((a, b) =>
				nanos(a.consensus_timestamp) > nanos(b.consensus_timestamp) ? -1 : 1
			);
			return json({ transactions: newest.slice(0, limit), links: { next: null } });
		}
		// One window of 60 days from the lower bound, as the Mirror Node walks.
		const windowEnd =
			lower + BigInt(WINDOW) * 1_000_000_000n < upper
				? lower + BigInt(WINDOW) * 1_000_000_000n
				: upper;
		const touches = (/** @type {ReturnType<typeof hederaTx>} */ tx) =>
			tx.transaction_id.startsWith(`${account}-`) ||
			tx.transfers.some((t) => t.account === account) ||
			tx.token_transfers.some((t) => t.account === account);
		const found = txs
			.filter(
				(tx) =>
					touches(tx) &&
					nanos(tx.consensus_timestamp) >= lower &&
					nanos(tx.consensus_timestamp) < windowEnd
			)
			.sort((a, b) => (nanos(a.consensus_timestamp) < nanos(b.consensus_timestamp) ? -1 : 1));
		const list = found.slice(0, limit);
		const rest = [...q.entries()]
			.filter(([k, v]) => k !== 'timestamp' || v.startsWith('lt:'))
			.map(([k, v]) => `${k}=${v}`)
			.join('&');
		const from =
			found.length > limit
				? list[list.length - 1].consensus_timestamp
				: windowEnd < upper
					? stampOf(windowEnd - 1n)
					: null;
		return json({
			transactions: list,
			links: { next: from ? `/api/v1/transactions?${rest}&timestamp=gt:${from}` : null }
		});
	};
	return { url, fetch: fakeFetch, calls };
}
