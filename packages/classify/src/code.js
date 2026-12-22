// SPDX-License-Identifier: AGPL-3.0-or-later
// Whether an address holds code – step 5 of the contract heuristic: a payment
// to an address without code went to a person or a company, who may invoice.
// The endpoint and `fetch` are handed in; nothing here knows a host or a key.

/** NEAR's code hash of an account without a contract (32 zero bytes, base58). */
export const NEAR_NO_CODE = '11111111111111111111111111111111';

/**
 * @param {typeof fetch} fetch @param {string} url @param {string} method @param {unknown} params
 * @returns {Promise<any>}
 */
async function rpc(fetch, url, method, params) {
	const res = await fetch(url, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
	});
	if (!res.ok) throw new Error(`${method}: HTTP ${res.status}`);
	return res.json();
}

/**
 * Whether an EVM address holds code (`eth_getCode` at the latest block): true for a contract,
 * false for an account a key controls. A contract that destroyed itself reads as no code.
 *
 * @param {string} address 0x and 40 hex digits
 * @param {{ url: string, fetch?: typeof fetch }} o url: a JSON-RPC endpoint (e.g. Alchemy's, with its key)
 * @returns {Promise<boolean>}
 */
export async function evmHasCode(address, { url, fetch: f = globalThis.fetch }) {
	if (!/^0x[0-9a-fA-F]{40}$/.test(address)) throw new Error(`not an EVM address: ${address}`);
	const body = await rpc(f, url, 'eth_getCode', [address, 'latest']);
	if (body?.error) throw new Error(`eth_getCode: ${body.error.message ?? 'error'}`);
	if (typeof body?.result !== 'string') throw new Error('eth_getCode: no result');
	return !/^0x0*$/.test(body.result);
}

/**
 * Whether a NEAR account holds a contract (`view_account`, its code hash). An account that does not
 * exist (any more) holds none.
 *
 * @param {string} account
 * @param {{ url: string, fetch?: typeof fetch }} o url: a NEAR RPC endpoint
 * @returns {Promise<boolean>}
 */
export async function nearHasCode(account, { url, fetch: f = globalThis.fetch }) {
	const body = await rpc(f, url, 'query', {
		request_type: 'view_account',
		finality: 'final',
		account_id: account
	});
	const cause = body?.error?.cause?.name ?? body?.result?.error ?? '';
	if (/UNKNOWN_ACCOUNT|does not exist/i.test(String(cause))) return false;
	if (body?.error) throw new Error(`view_account: ${body.error.cause?.name ?? body.error.message}`);
	const hash = body?.result?.code_hash;
	if (typeof hash !== 'string') throw new Error('view_account: no code hash');
	return hash !== NEAR_NO_CODE;
}

/**
 * Looks up each address once, a few at a time, and gives what it found by address. One that cannot
 * be read stays out (the heuristic then says the recipient was not checked).
 *
 * @param {string[]} addresses
 * @param {(address: string) => Promise<boolean>} hasCode e.g. `(a) => evmHasCode(a, { url, fetch })`
 * @param {{ parallel?: number }} [o]
 * @returns {Promise<Record<string, boolean>>}
 */
export async function lookUpContracts(addresses, hasCode, { parallel = 4 } = {}) {
	const todo = [...new Set(addresses)];
	/** @type {Record<string, boolean>} */
	const found = {};
	let next = 0;
	const worker = async () => {
		while (next < todo.length) {
			const a = todo[next++];
			try {
				found[a] = await hasCode(a);
			} catch {
				// Not read: no verdict on it.
			}
		}
	};
	await Promise.all(Array.from({ length: Math.min(parallel, todo.length) }, worker));
	return found;
}
