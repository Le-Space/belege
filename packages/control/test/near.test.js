// SPDX-License-Identifier: AGPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bytesToHex } from '@noble/hashes/utils.js';
import { NEAR_RPC, nep413Digest, verifyNep413 } from '../src/near.js';
import { fakeFetch, madeUpKey, signNep413 } from './support.js';

const account = 'wolkenfabrik.testnet';
const nonce = madeUpKey(0x21);
const message = 'api.example.com asks you to sign this message.';
const recipient = 'api.example.com';
const signed = signNep413(madeUpKey(0x22), { message, nonce, recipient });
const code = (/** @type {string} */ c) => (/** @type {any} */ e) => e.code === c;
/** @param {unknown} answer */
const rpc = (answer) => fakeFetch(() => answer);
const full = {
	jsonrpc: '2.0',
	id: 'control',
	result: { nonce: 1, permission: 'FullAccess', block_height: 1, block_hash: 'x' }
};
const base = { account, message, nonce, recipient, ...signed, network: 'testnet' };

test('the NEP-413 digest: the tag 2^31 + 413, then the Borsh payload, hashed', () => {
	// The same payload with and without a callback URL gives different digests; the nonce must be 32 bytes.
	const a = nep413Digest({ message: 'hi', nonce, recipient: 'r' });
	const b = nep413Digest({
		message: 'hi',
		nonce,
		recipient: 'r',
		callbackUrl: 'https://example.com'
	});
	assert.equal(a.length, 32);
	assert.notEqual(bytesToHex(a), bytesToHex(b));
	assert.throws(
		() => nep413Digest({ message: 'hi', nonce: new Uint8Array(31), recipient: 'r' }),
		/32 bytes/
	);
});

test('a NEP-413 signature by a full-access key of the account is accepted; the RPC is asked for that key', async () => {
	const f = rpc(full);
	const r = await verifyNep413({ ...base, nonce: bytesToHex(nonce), fetch: f });
	assert.deepEqual(r, { method: 'nep413', account, publicKey: signed.publicKey });
	assert.equal(f.asked[0].url, NEAR_RPC.testnet);
	assert.deepEqual(f.asked[0].body.params, {
		request_type: 'view_access_key',
		finality: 'final',
		account_id: account,
		public_key: signed.publicKey
	});
});

test('a function-call key, a key the account does not hold, or a wrong signature is refused', async () => {
	await assert.rejects(
		verifyNep413({
			...base,
			fetch: rpc({
				result: {
					permission: { FunctionCall: { allowance: null, receiver_id: 'x', method_names: [] } }
				}
			})
		}),
		code('key-not-of-account')
	);
	await assert.rejects(
		verifyNep413({
			...base,
			fetch: rpc({ error: { name: 'HANDLER_ERROR', cause: { name: 'UNKNOWN_ACCESS_KEY' } } })
		}),
		code('key-not-of-account')
	);
	await assert.rejects(
		verifyNep413({
			...base,
			fetch: rpc({ result: { error: 'access key ed25519:x does not exist while viewing' } })
		}),
		code('key-not-of-account')
	);
	const f = rpc(full);
	await assert.rejects(
		verifyNep413({ ...base, recipient: 'other.example.com', fetch: f }),
		code('signature-invalid')
	);
	await assert.rejects(
		verifyNep413({ ...base, nonce: madeUpKey(0x23), fetch: f }),
		code('signature-invalid')
	);
	await assert.rejects(
		verifyNep413({
			...base,
			publicKey: signNep413(madeUpKey(0x24), { message, nonce, recipient }).publicKey,
			fetch: f
		}),
		code('signature-invalid')
	);
	// A wrong signature never reaches the RPC.
	assert.equal(f.asked.length, 0);
	await assert.rejects(
		verifyNep413({ ...base, publicKey: 'secp256k1:abc', fetch: f }),
		code('key-unsupported')
	);
	await assert.rejects(
		verifyNep413({ ...base, account: 'Not An Account', fetch: f }),
		code('address-unsupported')
	);
});

test('an RPC that fails is a failed lookup, not a refusal', async () => {
	await assert.rejects(verifyNep413({ ...base, fetch: rpc(503) }), code('lookup-failed'));
	await assert.rejects(
		verifyNep413({ ...base, fetch: rpc(new Error('offline')) }),
		code('lookup-failed')
	);
	await assert.rejects(
		verifyNep413({
			...base,
			fetch: rpc({ error: { name: 'HANDLER_ERROR', cause: { name: 'TIMEOUT_ERROR' } } })
		}),
		code('lookup-failed')
	);
	await assert.rejects(
		verifyNep413({ ...base, network: 'betanet', fetch: rpc(full) }),
		code('address-unsupported')
	);
});
