// SPDX-License-Identifier: AGPL-3.0-or-later
// A proof of control in a browser: a challenge issued and checked, then a
// signature over it checked for each chain family, made here with made-up
// keys (and the BIP-322 test vector for Taproot). browser.test.js runs it in
// Node and in Chromium and compares. NEAR's RPC and Hedera's Mirror Node are
// faked; nothing goes to the network.
import { checkChallenge, issueChallenge, toAscii, verifyControl } from '../../src/index.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { madeUpKey, signEip191, signHedera, signNep413, signBip137 } from '../support.js';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { evmAddressOf } from '../../src/evm.js';
import { ripemd160 } from '@noble/hashes/legacy.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bech32 } from '@scure/base';

export default async function scenario() {
	const secret = madeUpKey(9);
	const now = new Date('2026-12-22T10:00:00Z');
	const c = issueChallenge({
		secret,
		domain: 'api.example.com',
		purpose: 'Kontoauszug (account statement)',
		fields: [['Account holder', toAscii('Wolkenfabrik Hosting GmbH – Süd')]],
		now,
		random: madeUpKey(1).slice(0, 16)
	});
	const back = checkChallenge({ secret, domain: 'api.example.com', text: c.text, now });
	const message = c.text;

	const evmKey = madeUpKey(0x11);
	const evm = await verifyControl({
		chain: 'base',
		account: evmAddressOf(secp256k1.getPublicKey(evmKey)),
		message,
		signature: signEip191(evmKey, message)
	});

	const nonce = madeUpKey(0x21);
	const n = signNep413(madeUpKey(0x22), { message, nonce, recipient: 'api.example.com' });
	const near = await verifyControl({
		chain: 'near',
		account: 'wolkenfabrik.near',
		message,
		nonce,
		recipient: 'api.example.com',
		...n,
		fetch: async () => new Response(JSON.stringify({ result: { permission: 'FullAccess' } }))
	});

	const h = signHedera(madeUpKey(0x32), 'secp256k1', message);
	const hedera = await verifyControl({
		chain: 'hedera',
		account: '0.0.1234567',
		message,
		signature: bytesToHex(h.sig),
		fetch: async () =>
			new Response(JSON.stringify({ key: { _type: 'ECDSA_SECP256K1', key: bytesToHex(h.key) } }))
	});

	const btcKey = madeUpKey(0x41);
	const p2wpkh = bech32.encode('bc', [
		0,
		...bech32.toWords(ripemd160(sha256(secp256k1.getPublicKey(btcKey, true))))
	]);
	const bitcoin = await verifyControl({
		chain: 'bitcoin',
		account: p2wpkh,
		message,
		signature: signBip137(btcKey, message, 39)
	});
	const taproot = await verifyControl({
		chain: 'bitcoin',
		account: 'bc1pss0zhytly75awhm6x2hhvd5lnzv3vssgrf9axfheq8ldyzn88ges79fler',
		message: 'No prefix fallback',
		signature:
			'AUCJYOwOjxYAvatTAGYaVlNXBVyFuc4MwNQkOuK2tl8xhfKDONd0NjfYyNSYcRqeCp8hsAnCEPHAVEkO9h6vbQ/R'
	});
	let refused = '';
	try {
		await verifyControl({
			chain: 'base',
			account: evm.account,
			message: `${message}.`,
			signature: signEip191(evmKey, message)
		});
	} catch (e) {
		refused = /** @type {any} */ (e).code;
	}
	return {
		nonce: back.nonce,
		holder: back.fields['Account holder'],
		methods: [evm.method, near.method, hedera.method, bitcoin.method, taproot.method],
		keys: [evm.publicKey, near.publicKey, hedera.publicKey, bitcoin.publicKey, taproot.publicKey],
		refused
	};
}
