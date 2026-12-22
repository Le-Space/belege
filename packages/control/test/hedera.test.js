// SPDX-License-Identifier: AGPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { base64 } from '@scure/base';
import {
	HEDERA_MIRROR,
	hederaMessageBytes,
	readSignatureMap,
	verifyHederaMessage
} from '../src/hedera.js';
import { fakeFetch, madeUpKey, signHedera, signatureMap } from './support.js';

const account = '0.0.1234567';
const message =
	'api.example.com asks you to sign this message.\nAccount holder: Wolkenfabrik Hosting GmbH';
const code = (/** @type {string} */ c) => (/** @type {any} */ e) => e.code === c;
/** @param {string} type @param {string} key */
const mirror = (type, key) =>
	fakeFetch((url) =>
		url.endsWith(`/api/v1/accounts/${account}`) ? { account, key: { _type: type, key } } : 404
	);

test('the bytes a Hedera wallet signs: the prefix, the length as a JavaScript string, the message', () => {
	assert.deepEqual(hederaMessageBytes('hi'), utf8ToBytes('\x19Hedera Signed Message:\n2hi'));
	// "ü" is one code unit and two bytes: the length counts code units, as the reference implementation does.
	assert.deepEqual(hederaMessageBytes('ü'), utf8ToBytes('\x19Hedera Signed Message:\n1ü'));
});

test("an ED25519 account: the raw signature and the wallet's signatureMap are accepted", async () => {
	const { key, sig } = signHedera(madeUpKey(0x31), 'ed25519', message);
	const f = mirror('ED25519', bytesToHex(key));
	const r = await verifyHederaMessage({
		account,
		message,
		signature: bytesToHex(sig),
		network: 'testnet',
		fetch: f
	});
	assert.deepEqual(r, { method: 'hedera', account, publicKey: `ed25519:${bytesToHex(key)}` });
	assert.equal(f.asked[0].url, `${HEDERA_MIRROR.testnet}/api/v1/accounts/${account}`);
	const map = signatureMap(key.slice(0, 4), 3, sig);
	assert.equal(
		(await verifyHederaMessage({ account, message, signature: map, fetch: f })).method,
		'hedera'
	);
	// A key the Mirror Node gives with its DER prefix reads the same.
	assert.equal(
		(
			await verifyHederaMessage({
				account,
				message,
				signature: base64.encode(sig),
				fetch: mirror('ED25519', `302a300506032b6570032100${bytesToHex(key)}`)
			})
		).method,
		'hedera'
	);
});

test('an ECDSA (secp256k1) account: the signature over keccak256 of the bytes is accepted', async () => {
	const { key, sig } = signHedera(madeUpKey(0x32), 'secp256k1', message);
	const f = mirror('ECDSA_SECP256K1', bytesToHex(key));
	assert.equal(
		(await verifyHederaMessage({ account, message, signature: bytesToHex(sig), fetch: f }))
			.publicKey,
		`secp256k1:${bytesToHex(key)}`
	);
	assert.equal(
		(
			await verifyHederaMessage({
				account,
				message,
				signature: signatureMap(key.slice(0, 6), 6, sig),
				fetch: f
			})
		).method,
		'hedera'
	);
});

test('another key, another message, a key list or an unknown account is refused', async () => {
	const { key, sig } = signHedera(madeUpKey(0x31), 'ed25519', message);
	const other = signHedera(madeUpKey(0x33), 'ed25519', message);
	const f = mirror('ED25519', bytesToHex(key));
	await assert.rejects(
		verifyHederaMessage({ account, message, signature: bytesToHex(other.sig), fetch: f }),
		code('signature-invalid')
	);
	await assert.rejects(
		verifyHederaMessage({ account, message: `${message}.`, signature: bytesToHex(sig), fetch: f }),
		code('signature-invalid')
	);
	// A signatureMap with only an ECDSA signature, for an ED25519 account.
	await assert.rejects(
		verifyHederaMessage({
			account,
			message,
			signature: signatureMap(key.slice(0, 4), 6, sig),
			fetch: f
		}),
		code('signature-invalid')
	);
	await assert.rejects(
		verifyHederaMessage({
			account,
			message,
			signature: base64.encode(new Uint8Array([1, 2, 3])),
			fetch: f
		}),
		code('signature-invalid')
	);
	await assert.rejects(
		verifyHederaMessage({
			account,
			message,
			signature: bytesToHex(sig),
			fetch: mirror('ProtobufEncoded', '2a0a')
		}),
		code('key-unsupported')
	);
	await assert.rejects(
		verifyHederaMessage({ account: '0.0.7', message, signature: bytesToHex(sig), fetch: f }),
		code('key-not-of-account')
	);
	await assert.rejects(
		verifyHederaMessage({
			account,
			message,
			signature: bytesToHex(sig),
			fetch: fakeFetch(() => 500)
		}),
		code('lookup-failed')
	);
	await assert.rejects(
		verifyHederaMessage({
			account: 'wolkenfabrik.near',
			message,
			signature: bytesToHex(sig),
			fetch: f
		}),
		code('address-unsupported')
	);
	assert.equal(readSignatureMap(new Uint8Array([0x0a, 0x05, 0x00])), null);
});
