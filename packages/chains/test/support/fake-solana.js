// SPDX-License-Identifier: AGPL-3.0-or-later
// A Solana RPC node for tests, in memory: it answers what the Solana reader
// asks (solana.js) from a list of made-up transactions, in the node's form
// (jsonParsed, lamports and token units, signatures newest first and paged
// with `before`, an address's transactions found by its place among the
// account keys). Addresses, signatures and amounts are made up: each is
// base58 of a hash of a name.
//
//   const W = fakeAddress('wallet');
//   const node = fakeSolana({ txs: [solanaTx({ day: '2026-10-05', payer: W, sol: [[W, -500], [SHOP, 500]] })], balances: { [W]: 1000 } });
//   await readSolana({ account: W, from, to, fetch: node.fetch, endpoints: { rpc: node.url } });

import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { base58 } from '@scure/base';
import { utf8 } from '@le-space/ledger/bytes';

/** A made-up address: base58 of 32 bytes. @param {string} name */
export const fakeAddress = (name) => base58.encode(sha256(utf8(`solana-address:${name}`)));

export const FAKE_TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const SYSTEM = '11111111111111111111111111111111';

let counter = 0;

/**
 * @typedef {object} FakeTokenMove
 * @property {string} mint
 * @property {string} account the token account
 * @property {string} owner
 * @property {number | bigint} pre units; null: the account did not exist before
 * @property {number | bigint} post units; null: closed in this transaction
 * @property {number} [decimals]
 */

/**
 * A transaction in the node's form (getTransaction, jsonParsed). `sol` is
 * what moved besides the fee; the fee is taken from the payer, who is the
 * first account key.
 *
 * @param {object} o
 * @param {string} o.day YYYY-MM-DD; the time of day counts up with every transaction made
 * @param {string} o.payer
 * @param {[string, number][]} [o.sol] [address, lamports] besides the fee
 * @param {(Omit<FakeTokenMove, 'pre' | 'post'> & { pre: number | bigint | null, post: number | bigint | null })[]} [o.tokens]
 * @param {number} [o.fee] lamports, 5000 by default
 * @param {boolean} [o.failed]
 * @param {string} [o.memo]
 * @param {any[]} [o.instructions] parsed instructions besides the memo
 * @param {string[]} [o.extra] more account keys (with no change of balance)
 * @param {0 | 1} [o.version] the transaction's version (0 by default)
 * @param {Record<string, number>} [o.lamports] balances before, by address (default 1 SOL; 0 for an account a token move opens)
 */
export function solanaTx(o) {
	counter++;
	const signature = base58.encode(sha512(utf8(`solana-signature:${counter}:${o.day}`)));
	const blockTime = Math.floor(Date.parse(`${o.day}T00:00:00Z`) / 1000) + 60 * counter;
	const fee = o.fee ?? 5000;
	const keys = [o.payer];
	const add = (/** @type {string} */ a) => {
		if (a && !keys.includes(a)) keys.push(a);
	};
	for (const [a] of o.sol ?? []) add(a);
	for (const t of o.tokens ?? []) add(t.account);
	for (const a of o.extra ?? []) add(a);
	add(SYSTEM);

	const pre = keys.map((a) => {
		const opened = (o.tokens ?? []).some((t) => t.account === a && t.pre === null);
		return o.lamports?.[a] ?? (opened ? 0 : 1_000_000_000);
	});
	const post = [...pre];
	post[0] -= fee;
	if (!o.failed) for (const [a, d] of o.sol ?? []) post[keys.indexOf(a)] += d;

	/** @param {'pre' | 'post'} side */
	const balances = (side) =>
		(o.tokens ?? [])
			.filter((t) => t[side] !== null && !(o.failed && side === 'post' && t.pre === null))
			.map((t) => ({
				accountIndex: keys.indexOf(t.account),
				mint: t.mint,
				owner: t.owner,
				programId: FAKE_TOKEN_PROGRAM,
				uiTokenAmount: {
					amount: String(o.failed && side === 'post' ? t.pre : t[side]),
					decimals: t.decimals ?? 6
				}
			}));

	const instructions = [...(o.instructions ?? [])];
	if (o.memo)
		instructions.push({
			program: 'spl-memo',
			programId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
			parsed: o.memo
		});
	return {
		slot: 300_000_000 + counter,
		blockTime,
		meta: {
			err: o.failed ? { InstructionError: [0, 'Custom'] } : null,
			fee,
			preBalances: pre,
			postBalances: post,
			preTokenBalances: balances('pre'),
			postTokenBalances: balances('post'),
			innerInstructions: [],
			logMessages: []
		},
		transaction: {
			signatures: [signature],
			message: {
				accountKeys: keys.map((pubkey, i) => ({
					pubkey,
					signer: i === 0,
					writable: true,
					source: 'transaction'
				})),
				instructions
			}
		},
		version: o.version ?? 0
	};
}

/**
 * The node: a `fetch` answering JSON-RPC on `url`.
 *
 * @param {object} o
 * @param {ReturnType<typeof solanaTx>[]} o.txs
 * @param {Record<string, number>} [o.balances] SOL now, lamports by address
 * @param {{ owner: string, address: string, mint: string, amount: number | bigint, decimals?: number, program?: string }[]} [o.tokenAccounts] now
 * @param {number} [o.page] signatures a page at most (the real node: 1000)
 * @param {number} [o.limitEvery] answer HTTP 429 to every n-th call
 * @param {string} [o.url]
 */
export function fakeSolana({
	txs,
	balances = {},
	tokenAccounts = [],
	page,
	limitEvery,
	url = 'https://solana-rpc.example'
}) {
	/** @type {{ method: string, params: any[] }[]} */
	const calls = [];
	let n = 0;
	const sorted = [...txs].sort((a, b) => b.slot - a.slot);

	/** @param {string} method @param {any[]} params */
	function answer(method, params) {
		switch (method) {
			case 'getBalance':
				return { context: { slot: 1 }, value: balances[params[0]] ?? 0 };
			case 'getTokenAccountsByOwner': {
				const program = params[1]?.programId;
				return {
					context: { slot: 1 },
					value: tokenAccounts
						.filter((t) => t.owner === params[0] && (t.program ?? FAKE_TOKEN_PROGRAM) === program)
						.map((t) => ({
							pubkey: t.address,
							account: {
								owner: program,
								data: {
									program: 'spl-token',
									parsed: {
										type: 'account',
										info: {
											mint: t.mint,
											owner: t.owner,
											tokenAmount: { amount: String(t.amount), decimals: t.decimals ?? 6 }
										}
									}
								}
							}
						}))
				};
			}
			case 'getSignaturesForAddress': {
				const [address, opts = {}] = params;
				const limit = Math.min(opts.limit ?? 1000, page ?? 1000);
				let list = sorted.filter((tx) =>
					tx.transaction.message.accountKeys.some((k) => k.pubkey === address)
				);
				if (address === FAKE_TOKEN_PROGRAM) list = sorted;
				if (opts.before) {
					const at = list.findIndex((tx) => tx.transaction.signatures[0] === opts.before);
					list = at < 0 ? [] : list.slice(at + 1);
				}
				return list.slice(0, limit).map((tx) => ({
					signature: tx.transaction.signatures[0],
					slot: tx.slot,
					blockTime: tx.blockTime,
					err: tx.meta.err
				}));
			}
			case 'getTransaction': {
				const tx = txs.find((t) => t.transaction.signatures[0] === params[0]) ?? null;
				// As a node does: a transaction newer than the caller takes is refused, with its version.
				if (tx && Number(tx.version) > Number(params[1]?.maxSupportedTransactionVersion ?? -1))
					return {
						error: {
							code: -32015,
							message: `Transaction version (${tx.version}) is not supported by the requesting client`
						}
					};
				return tx;
			}
			default:
				return undefined;
		}
	}

	/** @type {typeof fetch} */
	const fetch = async (input, init) => {
		const target = String(input);
		if (!target.startsWith(url)) throw new TypeError(`fetch failed: ${target}`);
		n++;
		if (limitEvery && n % limitEvery === 0)
			return new Response(JSON.stringify({ error: { code: 429, message: 'Too many requests' } }), {
				status: 429,
				headers: { 'content-type': 'application/json' }
			});
		const body = JSON.parse(String(init?.body ?? '{}'));
		calls.push({ method: body.method, params: body.params });
		const result = answer(body.method, body.params);
		const reply = result?.error
			? { jsonrpc: '2.0', id: body.id, error: result.error }
			: result === undefined
				? { jsonrpc: '2.0', id: body.id, error: { code: -32601, message: 'Method not found' } }
				: { jsonrpc: '2.0', id: body.id, result };
		return new Response(JSON.stringify(reply), {
			status: 200,
			headers: { 'content-type': 'application/json' }
		});
	};
	return { url, fetch, calls };
}
