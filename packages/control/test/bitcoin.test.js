// SPDX-License-Identifier: AGPL-3.0-or-later
// The BIP-322 test vectors (bitcoin/bips, bip-0322/basic-test-vectors.json: keys
// published for testing, no one's funds), and BIP-137 signatures made here with
// made-up keys.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { ripemd160 } from '@noble/hashes/legacy.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, concatBytes } from '@noble/hashes/utils.js';
import { bech32, createBase58check } from '@scure/base';
import { bip322ToSpend, bitcoinAddress, taggedHash, verifyBitcoinMessage } from '../src/bitcoin.js';
import { madeUpKey, signBip137 } from './support.js';

const code = (/** @type {string} */ c) => (/** @type {any} */ e) => e.code === c;
const P2WPKH = 'bc1q9vza2e8x573nczrlzms0wvx3gsqjx7vavgkx0l';
const EMPTY =
	'smpAkcwRAIgM2gBAQqvZX15ZiysmKmQpDrG83avLIT492QBzLnQIxYCIBaTpOaD20qRlEylyxFSeEA2ba9YOixpX8z46TSDtS40ASECx/EgAxlkQpQ9hYjgGu6EBCPMVPwVIVJqO4XCsMvViHI=';
const EMPTY_HIGH_R =
	'smpAkgwRQIhAPkJ1Q4oYS0htvyuSFHLxRQpFAY56b70UvE7Dxazen0ZAiAtZfFz1S6T6I23MWI2lK/pcNTWncuyL8UL+oMdydVgzAEhAsfxIAMZZEKUPYWI4BruhAQjzFT8FSFSajuFwrDL1Yhy';
const HELLO =
	'smpAkcwRAIgZRfIY3p7/DoVTty6YZbWS71bc5Vct9p9Fia83eRmw2QCICK/ENGfwLtptFluMGs2KsqoNSk89pO7F29zJLUx9a/sASECx/EgAxlkQpQ9hYjgGu6EBCPMVPwVIVJqO4XCsMvViHI=';
const P2TR = 'bc1pss0zhytly75awhm6x2hhvd5lnzv3vssgrf9axfheq8ldyzn88ges79fler';
const P2TR_SIG =
	'AUCJYOwOjxYAvatTAGYaVlNXBVyFuc4MwNQkOuK2tl8xhfKDONd0NjfYyNSYcRqeCp8hsAnCEPHAVEkO9h6vbQ/R';

test('BIP-322: the message hash and the to_spend txid of the test vectors', () => {
	const script = bitcoinAddress(P2WPKH).script;
	const empty = bip322ToSpend('', script);
	assert.equal(
		bytesToHex(empty.messageHash),
		'c90c269c4f8fcbe6880f72a721ddfbf1914268a794cbb21cfafee13770ae19f1'
	);
	assert.equal(
		bytesToHex(empty.txid.slice().reverse()),
		'c5680aa69bb8d860bf82d4e9cd3504b55dde018de765a91bb566283c545a99a7'
	);
	const hello = bip322ToSpend('Hello World', script);
	assert.equal(
		bytesToHex(hello.messageHash),
		'f0eb03b1a75ac6d9847f55c624a99169b5dccba2a31f5b23bea77ba270de0a7a'
	);
	assert.equal(
		bytesToHex(hello.txid.slice().reverse()),
		'b79d196740ad5217771c1098fc4a4b51e0535c32236c71f1ea4d61a2d603352b'
	);
	assert.equal(
		bytesToHex(taggedHash('BIP0322-signed-message', new Uint8Array())),
		bytesToHex(empty.messageHash)
	);
});

test('BIP-322 simple: the P2WPKH and P2TR test vectors verify, with and without the smp prefix', () => {
	assert.equal(
		verifyBitcoinMessage({ address: P2WPKH, message: '', signature: EMPTY }).method,
		'bip322'
	);
	assert.equal(
		verifyBitcoinMessage({ address: P2WPKH, message: '', signature: EMPTY_HIGH_R }).method,
		'bip322'
	);
	assert.equal(
		verifyBitcoinMessage({ address: P2WPKH, message: 'Hello World', signature: HELLO.slice(3) })
			.method,
		'bip322'
	);
	const tr = verifyBitcoinMessage({
		address: P2TR,
		message: 'No prefix fallback',
		signature: P2TR_SIG
	});
	assert.equal(tr.method, 'bip322');
	assert.equal(tr.publicKey.length, 64);
});

test('BIP-322: the error vectors are refused', () => {
	assert.throws(
		() => verifyBitcoinMessage({ address: P2WPKH, message: '', signature: 'not-valid-base64!!!' }),
		code('signature-invalid')
	);
	assert.throws(
		() => verifyBitcoinMessage({ address: P2WPKH, message: '', signature: '' }),
		code('signature-invalid')
	);
	assert.throws(
		() =>
			verifyBitcoinMessage({
				address: P2WPKH,
				message: 'Wrong message that was not signed',
				signature: EMPTY
			}),
		code('signature-invalid')
	);
	assert.throws(
		() =>
			verifyBitcoinMessage({
				address: 'bc1qp0ahvfh83088w49k405szqgg4f3pptr7p2g06tdxfjcd40z4lh4q95lsz9',
				message: '',
				signature: EMPTY
			}),
		code('address-unsupported')
	);
	assert.throws(
		() => verifyBitcoinMessage({ address: P2WPKH, message: '', signature: 'smpAA==' }),
		code('signature-invalid')
	);
	assert.throws(
		() => verifyBitcoinMessage({ address: P2WPKH, message: '', signature: 'fooAA==' }),
		code('signature-invalid')
	);
	assert.throws(
		() => verifyBitcoinMessage({ address: P2TR, message: 'Hello World', signature: P2TR_SIG }),
		code('signature-invalid')
	);
	assert.throws(
		() =>
			verifyBitcoinMessage({
				address: P2WPKH,
				message: 'Hello World',
				signature: HELLO,
				network: 'testnet'
			}),
		code('address-unsupported')
	);
});

/** The addresses of a made-up key. @param {Uint8Array} priv */
function addressesOf(priv, testnet = false) {
	const pub = secp256k1.getPublicKey(priv, true);
	const h = ripemd160(sha256(pub));
	const b58 = createBase58check(sha256);
	return {
		p2pkh: b58.encode(concatBytes(Uint8Array.of(testnet ? 0x6f : 0x00), h)),
		p2sh: b58.encode(
			concatBytes(
				Uint8Array.of(testnet ? 0xc4 : 0x05),
				ripemd160(sha256(concatBytes(Uint8Array.of(0, 20), h)))
			)
		),
		p2wpkh: bech32.encode(testnet ? 'tb' : 'bc', [0, ...bech32.toWords(h)])
	};
}

test('BIP-137: P2PKH, P2SH-P2WPKH and P2WPKH, also with the P2PKH headers Electrum uses for SegWit', () => {
	const key = madeUpKey(0x41);
	const a = addressesOf(key);
	const message =
		'api.example.com asks you to sign this message.\nAccount holder: Wolkenfabrik Hosting GmbH';
	assert.equal(
		verifyBitcoinMessage({ address: a.p2pkh, message, signature: signBip137(key, message, 31) })
			.method,
		'bip137'
	);
	assert.equal(
		verifyBitcoinMessage({ address: a.p2sh, message, signature: signBip137(key, message, 35) })
			.method,
		'bip137'
	);
	assert.equal(
		verifyBitcoinMessage({ address: a.p2wpkh, message, signature: signBip137(key, message, 39) })
			.method,
		'bip137'
	);
	assert.equal(
		verifyBitcoinMessage({ address: a.p2wpkh, message, signature: signBip137(key, message, 31) })
			.method,
		'bip137'
	);
	const t = addressesOf(key, true);
	assert.equal(
		verifyBitcoinMessage({
			address: t.p2wpkh,
			message,
			signature: signBip137(key, message, 39),
			network: 'testnet'
		}).method,
		'bip137'
	);
	// Another key, another message, or an uncompressed header for a compressed key's P2PKH address.
	assert.throws(
		() =>
			verifyBitcoinMessage({
				address: a.p2pkh,
				message,
				signature: signBip137(madeUpKey(0x42), message, 31)
			}),
		code('signature-invalid')
	);
	assert.throws(
		() =>
			verifyBitcoinMessage({
				address: a.p2pkh,
				message: `${message}.`,
				signature: signBip137(key, message, 31)
			}),
		code('signature-invalid')
	);
	assert.throws(
		() =>
			verifyBitcoinMessage({ address: a.p2pkh, message, signature: signBip137(key, message, 27) }),
		code('signature-invalid')
	);
	assert.throws(
		() =>
			verifyBitcoinMessage({
				address: '1NotAnAddress',
				message,
				signature: signBip137(key, message, 31)
			}),
		code('address-unsupported')
	);
});
