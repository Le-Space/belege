// SPDX-License-Identifier: AGPL-3.0-or-later
// EIP-191 (version 0x45, `personal_sign`): the wallet signs
// keccak256("\x19Ethereum Signed Message:\n" + byte length + message). The
// signer's address is recovered from the signature and compared with the
// account's. An account that is a contract (a smart-contract wallet, ERC-1271)
// has no key to recover: it is not checked here.

import { secp256k1 } from '@noble/curves/secp256k1.js';
import { keccak_256 } from '@noble/hashes/sha3.js';
import { bytesToHex, concatBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { fromHexStrict } from './bytes.js';
import { ControlError } from './error.js';

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** The digest EIP-191 signs. @param {string} message */
export function eip191Digest(message) {
	const m = utf8ToBytes(message);
	return keccak_256(concatBytes(utf8ToBytes(`\x19Ethereum Signed Message:\n${m.length}`), m));
}

/** The address of an uncompressed or compressed secp256k1 public key, lowercase. @param {Uint8Array} publicKey */
export function evmAddressOf(publicKey) {
	const full = secp256k1.Point.fromBytes(publicKey).toBytes(false);
	return `0x${bytesToHex(keccak_256(full.slice(1)).slice(-20))}`;
}

/**
 * Checks an EIP-191 signature of `message` by `address`.
 *
 * @param {{ address: string, message: string, signature: string }} o signature: 65 bytes r ‖ s ‖ v as hex (v 27/28 or 0/1)
 * @returns {{ method: 'eip191', account: string, publicKey: string }} publicKey: compressed, 0x hex
 * @throws {import('./error.js').ControlError}
 */
export function verifyEip191({ address, message, signature }) {
	if (typeof address !== 'string' || !ADDRESS.test(address))
		throw new ControlError('address-unsupported', 'an EVM address: 0x and 40 hex digits');
	const sig = fromHexStrict(signature);
	if (sig.length !== 65)
		throw new ControlError('signature-invalid', 'an EIP-191 signature has 65 bytes');
	const v = sig[64];
	const recovery = v >= 27 ? v - 27 : v;
	if (recovery !== 0 && recovery !== 1)
		throw new ControlError('signature-invalid', "the signature's v is neither 27/28 nor 0/1");
	let publicKey;
	try {
		publicKey = secp256k1.recoverPublicKey(
			concatBytes(Uint8Array.of(recovery), sig.slice(0, 64)),
			eip191Digest(message),
			{ prehash: false }
		);
	} catch {
		throw new ControlError('signature-invalid', 'not a valid secp256k1 signature');
	}
	if (evmAddressOf(publicKey) !== address.toLowerCase())
		throw new ControlError('signature-invalid', `the signature is not by ${address}`);
	return {
		method: 'eip191',
		account: address,
		publicKey: `0x${bytesToHex(secp256k1.Point.fromBytes(publicKey).toBytes(true))}`
	};
}
