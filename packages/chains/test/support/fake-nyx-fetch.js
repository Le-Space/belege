// SPDX-License-Identifier: AGPL-3.0-or-later
// A fake Nyx node as a fetch function – no server, no Buffer, no node:
// import – so a Nyx read runs the same in Chromium as in Node
// (browser/scenario.js). CometBFT JSON-RPC `status`, `header`, `tx_search`
// and the REST balance; fake-cosmos.js is the full node for Node's tests.
// Addresses are module addresses of made-up names, hashes and amounts made up.
import { moduleAddress } from '../../src/bech32.js';
import { encodeTx } from '../../src/protobuf.js';

export const NYX_SAMPLE = {
	wallet: moduleAddress('n', 'wolkenfabrik-wallet'),
	exchange: moduleAddress('n', 'stromwerk-exchange'),
	friend: moduleAddress('n', 'someone-else')
};

const time = (/** @type {number} */ h) =>
	new Date(Date.parse('2026-09-01T00:00:00Z') + (h - 1000) * 60_000).toISOString();
const attr = (/** @type {string} */ key, /** @type {string} */ value) => ({
	key,
	value,
	index: true
});

/**
 * @param {string} hash
 * @param {number} height
 * @param {string} payer
 * @param {string} fee e.g. `5000unym`
 * @param {{ sender: string, recipient: string, amount: string }} t
 * @param {string} [memo]
 */
const tx = (hash, height, payer, fee, t, memo = '') => ({
	hash,
	height: String(height),
	index: 0,
	tx: encodeTx({
		memo,
		messageTypes: ['/cosmos.bank.v1beta1.MsgSend'],
		fee: [{ denom: 'unym', amount: fee.replace(/\D+$/, '') }]
	}),
	tx_result: {
		code: 0,
		log: '',
		events: [
			{
				type: 'transfer',
				attributes: [
					attr('recipient', moduleAddress('n', 'fee_collector')),
					attr('sender', payer),
					attr('amount', fee)
				]
			},
			{ type: 'tx', attributes: [attr('fee', fee), attr('fee_payer', payer)] },
			{ type: 'message', attributes: [attr('sender', t.sender), attr('msg_index', '0')] },
			{
				type: 'transfer',
				attributes: [
					attr('recipient', t.recipient),
					attr('sender', t.sender),
					attr('amount', t.amount),
					attr('msg_index', '0')
				]
			}
		]
	}
});

/** Three made-up transactions: 250 NYM and 2 NYX in, 12.5 NYM out with its fee. */
export const NYX_TXS = [
	tx('A'.repeat(64), 1000, NYX_SAMPLE.exchange, '4000unym', {
		sender: NYX_SAMPLE.exchange,
		recipient: NYX_SAMPLE.wallet,
		amount: '250000000unym'
	}),
	tx('B'.repeat(64), 1100, NYX_SAMPLE.friend, '2000unym', {
		sender: NYX_SAMPLE.friend,
		recipient: NYX_SAMPLE.wallet,
		amount: '2000000unyx'
	}),
	tx(
		'C'.repeat(64),
		1200,
		NYX_SAMPLE.wallet,
		'5000unym',
		{ sender: NYX_SAMPLE.wallet, recipient: NYX_SAMPLE.friend, amount: '12500000unym' },
		'Rechnung Test 1'
	)
];

/**
 * @param {{ url?: string, txs?: any[], balances?: { denom: string, amount: string }[] }} [o]
 */
export function fakeNyxFetch({
	url = 'https://nyx.example',
	txs = NYX_TXS,
	balances = [
		{ denom: 'unym', amount: '237495000' },
		{ denom: 'unyx', amount: '2000000' }
	]
} = {}) {
	const json = (/** @type {unknown} */ body) =>
		new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
	/** @type {typeof fetch} */
	const f = async (input, init) => {
		const u = new URL(String(input));
		if (u.pathname.startsWith('/cosmos/bank/v1beta1/balances/'))
			return json({ balances, pagination: { next_key: null, total: String(balances.length) } });
		if (u.pathname === '/cosmos/staking/v1beta1/params')
			return json({ params: { unbonding_time: '1814400s', bond_denom: 'unym' } });
		/** @type {any} */
		const body = init?.body ? JSON.parse(String(init.body)) : { method: u.pathname.slice(1) };
		const ok = (/** @type {unknown} */ result) => json({ jsonrpc: '2.0', id: body.id, result });
		const params = body.params ?? Object.fromEntries(u.searchParams);
		if (body.method === 'status')
			return ok({
				node_info: { network: 'nyx', version: '0.38.17' },
				sync_info: {
					earliest_block_height: '1',
					earliest_block_time: time(1000),
					latest_block_height: '99999'
				}
			});
		if (body.method === 'header')
			return ok({ header: { height: String(params.height), time: time(Number(params.height)) } });
		if (body.method === 'tx_search') {
			const m = /^transfer\.(sender|recipient)='([a-z0-9]+)'$/.exec(String(params.query));
			const hits = m
				? txs.filter((t) =>
						t.tx_result.events.some(
							(/** @type {any} */ e) =>
								e.type === 'transfer' &&
								e.attributes.some((/** @type {any} */ a) => a.key === m[1] && a.value === m[2])
						)
					)
				: [];
			return ok({
				txs: Number(params.page ?? 1) > 1 ? [] : hits,
				total_count: String(hits.length)
			});
		}
		return json({
			jsonrpc: '2.0',
			id: body.id,
			error: { code: -32601, message: 'Method not found' }
		});
	};
	return { fetch: f, endpoints: { rpc: url, rest: url } };
}
