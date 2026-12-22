// SPDX-License-Identifier: AGPL-3.0-or-later
// Step 5's lookups against a made-up RPC: what they ask and what they make of the answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evmHasCode, lookUpContracts, nearHasCode, NEAR_NO_CODE } from '../src/code.js';

/** @param {(body: any) => any} answer */
function rpc(answer) {
	/** @type {any[]} */
	const asked = [];
	/** @type {typeof fetch} */
	const fetch = async (url, init) => {
		const body = JSON.parse(String(init?.body));
		asked.push({ url, body });
		return new Response(JSON.stringify(answer(body)), { status: 200 });
	};
	return { fetch, asked };
}

test('evmHasCode asks eth_getCode at the latest block; 0x is no code', async () => {
	const { fetch, asked } = rpc((b) => ({
		result: b.params[0].endsWith('c1') ? '0x6080604052' : '0x'
	}));
	const url = 'https://rpc.example.com/v2/KEY';
	assert.equal(
		await evmHasCode('0x00000000000000000000000000000000000000c1', { url, fetch }),
		true
	);
	assert.equal(
		await evmHasCode('0x00000000000000000000000000000000000000b1', { url, fetch }),
		false
	);
	assert.deepEqual(asked[0].body.params, ['0x00000000000000000000000000000000000000c1', 'latest']);
	assert.equal(asked[0].body.method, 'eth_getCode');
	await assert.rejects(evmHasCode('firma.near', { url, fetch }), /not an EVM address/);
});

test('nearHasCode reads the code hash; an unknown account holds none', async () => {
	const { fetch } = rpc((b) =>
		b.params.account_id === 'shop.near'
			? { result: { code_hash: '8kq1TLbvuHkFv2tRCC7f1YVKE2Vng1U1rHKBx5D2bZz5' } }
			: b.params.account_id === 'gone.near'
				? { error: { cause: { name: 'UNKNOWN_ACCOUNT' } } }
				: { result: { code_hash: NEAR_NO_CODE } }
	);
	const url = 'https://rpc.example.com';
	assert.equal(await nearHasCode('shop.near', { url, fetch }), true);
	assert.equal(await nearHasCode('person.near', { url, fetch }), false);
	assert.equal(await nearHasCode('gone.near', { url, fetch }), false);
});

test('lookUpContracts asks each address once and leaves out what it could not read', async () => {
	/** @type {string[]} */
	const asked = [];
	const found = await lookUpContracts(['a', 'b', 'a', 'c'], async (x) => {
		asked.push(x);
		if (x === 'c') throw new Error('down');
		return x === 'a';
	});
	assert.deepEqual(asked.sort(), ['a', 'b', 'c']);
	assert.deepEqual(found, { a: true, b: false });
});
