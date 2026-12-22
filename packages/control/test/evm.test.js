// SPDX-License-Identifier: AGPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { evmAddressOf, verifyEip191 } from '../src/evm.js';
import { madeUpKey, signEip191 } from './support.js';

const key = madeUpKey(0x11);
const address = evmAddressOf(secp256k1.getPublicKey(key));
const message =
	'api.example.com asks you to sign this message.\nAccount holder: Stromwerk Test AG – Zweigstelle Süd';
const code = (/** @type {string} */ c) => (/** @type {any} */ e) => e.code === c;

test('the address of a key: the private key 1 gives the well-known address', () => {
	const one = new Uint8Array(32);
	one[31] = 1;
	assert.equal(
		evmAddressOf(secp256k1.getPublicKey(one)),
		'0x7e5f4552091a69125d5dfcb7b8c2659029395bdf'
	);
});

test('an EIP-191 signature by the account is accepted, in any case of the address and with v as 0/1 too', () => {
	const signature = signEip191(key, message);
	const r = verifyEip191({
		address: address.toUpperCase().replace('0X', '0x'),
		message,
		signature
	});
	assert.equal(r.method, 'eip191');
	assert.match(r.publicKey, /^0x0[23][0-9a-f]{64}$/);
	const v01 =
		signature.slice(0, -2) + (parseInt(signature.slice(-2), 16) - 27).toString(16).padStart(2, '0');
	assert.equal(verifyEip191({ address, message, signature: v01 }).method, 'eip191');
});

test('another message, another signer or a broken signature is refused', () => {
	const signature = signEip191(key, message);
	assert.throws(
		() => verifyEip191({ address, message: `${message}.`, signature }),
		code('signature-invalid')
	);
	assert.throws(
		() => verifyEip191({ address, message, signature: signEip191(madeUpKey(0x12), message) }),
		code('signature-invalid')
	);
	assert.throws(
		() => verifyEip191({ address, message, signature: signature.slice(0, -2) + '1f' }),
		code('signature-invalid')
	);
	assert.throws(
		() => verifyEip191({ address, message, signature: '0x1234' }),
		code('signature-invalid')
	);
	assert.throws(
		() => verifyEip191({ address, message, signature: `0x${'00'.repeat(65)}` }),
		code('signature-invalid')
	);
	assert.throws(
		() => verifyEip191({ address: 'alice.near', message, signature }),
		code('address-unsupported')
	);
});
