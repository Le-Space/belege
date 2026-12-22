// SPDX-License-Identifier: AGPL-3.0-or-later
// Signers with made-up keys, so each check is tested against a signature made
// here, and fake chain answers (NEAR's RPC, Hedera's Mirror Node). Nothing goes
// to the network.

import { ed25519 } from '@noble/curves/ed25519.js';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { keccak_256 } from '@noble/hashes/sha3.js';
import { bytesToHex, concatBytes } from '@noble/hashes/utils.js';
import { base58, base64 } from '@scure/base';
import { eip191Digest } from '../src/evm.js';
import { hederaMessageBytes } from '../src/hedera.js';
import { nep413Digest } from '../src/near.js';
import { bip137Digest } from '../src/bitcoin.js';

/** A made-up 32-byte key: the byte `n` repeated. @param {number} n */
export const madeUpKey = (n) => new Uint8Array(32).fill(n);

/** @param {Uint8Array} priv @param {string} message */
export function signEip191(priv, message) {
	const rec = secp256k1.sign(eip191Digest(message), priv, { prehash: false, format: 'recovered' });
	return `0x${bytesToHex(concatBytes(rec.slice(1), Uint8Array.of(27 + rec[0])))}`;
}

/** @param {Uint8Array} seed @param {{ message: string, nonce: Uint8Array, recipient: string, callbackUrl?: string | null }} p */
export function signNep413(seed, p) {
	return {
		publicKey: `ed25519:${base58.encode(ed25519.getPublicKey(seed))}`,
		signature: base64.encode(ed25519.sign(nep413Digest(p), seed))
	};
}

/** @param {Uint8Array} priv @param {'ed25519' | 'secp256k1'} type @param {string} message */
export function signHedera(priv, type, message) {
	const bytes = hederaMessageBytes(message);
	if (type === 'ed25519')
		return { key: ed25519.getPublicKey(priv), sig: ed25519.sign(bytes, priv) };
	return {
		key: secp256k1.getPublicKey(priv, true),
		sig: secp256k1.sign(keccak_256(bytes), priv, { prehash: false })
	};
}

/** A protobuf SignatureMap with one pair, as a Hedera wallet returns it. @param {Uint8Array} prefix @param {number} field 3 ed25519, 6 ECDSA @param {Uint8Array} sig */
export function signatureMap(prefix, field, sig) {
	const pair = concatBytes(
		Uint8Array.of(0x0a, prefix.length),
		prefix,
		Uint8Array.of((field << 3) | 2, sig.length),
		sig
	);
	return base64.encode(concatBytes(Uint8Array.of(0x0a, pair.length), pair));
}

/** A BIP-137 signature: header, r, s. @param {Uint8Array} priv @param {string} message @param {number} base 27, 31, 35 or 39 */
export function signBip137(priv, message, base) {
	const rec = secp256k1.sign(bip137Digest(message), priv, { prehash: false, format: 'recovered' });
	return base64.encode(concatBytes(Uint8Array.of(base + rec[0]), rec.slice(1)));
}

/**
 * A fetch that answers from a table: url (and for a POST, the body's account and key) to a body
 * or a status. Records what it was asked.
 *
 * @param {(url: string, body: any) => unknown} answer a body, a number (an HTTP status) or an Error (the network failing)
 */
export function fakeFetch(answer) {
	/** @type {{ url: string, body: any }[]} */
	const asked = [];
	/** @type {typeof fetch} */
	const f = async (input, init) => {
		const url = String(input);
		const body = init?.body ? JSON.parse(String(init.body)) : null;
		asked.push({ url, body });
		const a = answer(url, body);
		if (a instanceof Error) throw a;
		if (typeof a === 'number') return new Response('{}', { status: a });
		return new Response(JSON.stringify(a), {
			status: 200,
			headers: { 'content-type': 'application/json' }
		});
	};
	return Object.assign(f, { asked });
}
