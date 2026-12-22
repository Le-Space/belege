// SPDX-License-Identifier: AGPL-3.0-or-later
// Proof that someone controls a blockchain account. An issuer hands out a
// challenge bound to one request (challenge.js); the holder signs it with the
// account's key by the chain's own standard; verifyControl checks the
// signature against the key the chain holds for the account. Control of a
// key is shown, nothing more: not who owns the account in law.

import { verifyBitcoinMessage } from './bitcoin.js';
import { ControlError } from './error.js';
import { verifyEip191 } from './evm.js';
import { verifyHederaMessage } from './hedera.js';
import { verifyNep413 } from './near.js';

export { ControlError } from './error.js';
export {
	CHALLENGE_TTL,
	MAX_CHALLENGE_TTL,
	challengeHash,
	checkChallenge,
	createNonceGuard,
	issueChallenge,
	newSecret,
	toAscii
} from './challenge.js';
export { eip191Digest, evmAddressOf, verifyEip191 } from './evm.js';
export { NEAR_RPC, nep413Digest, verifyNep413 } from './near.js';
export {
	HEDERA_MIRROR,
	hederaMessageBytes,
	readSignatureMap,
	verifyHederaMessage
} from './hedera.js';
export {
	bip137Digest,
	bip322ToSpend,
	bitcoinAddress,
	taggedHash,
	verifyBitcoinMessage
} from './bitcoin.js';

/**
 * The chain families and the standard each signs by.
 *
 * @type {Readonly<Record<'evm' | 'near' | 'hedera' | 'bitcoin', { method: string, standard: string }>>}
 */
export const FAMILIES = Object.freeze({
	evm: { method: 'eip191', standard: 'EIP-191 (personal_sign)' },
	near: { method: 'nep413', standard: 'NEP-413 (signMessage)' },
	hedera: { method: 'hedera', standard: 'Hedera signed message (hedera_signMessage)' },
	bitcoin: { method: 'bip322', standard: 'BIP-322 (simple) or BIP-137' }
});

/** The family of each chain id Le Space's tools use. */
export const CHAIN_FAMILIES = Object.freeze({
	ethereum: 'evm',
	base: 'evm',
	near: 'near',
	hedera: 'hedera',
	bitcoin: 'bitcoin'
});

/**
 * @typedef {{ method: 'eip191' | 'nep413' | 'hedera' | 'bip322' | 'bip137', account: string, publicKey: string }} Control
 *   method: how control was shown; publicKey: the key that signed, as the chain writes it
 */

/**
 * Checks a signature of `message` by the key that controls `account` on `chain`.
 *
 * @param {{ chain: string, network?: string, account: string, message: string, signature: string, publicKey?: string, nonce?: Uint8Array | string, recipient?: string, callbackUrl?: string | null, fetch?: typeof fetch, endpoints?: { rpc?: string, mirror?: string } }} o
 *   NEAR also needs publicKey (the wallet names it), nonce (the challenge's) and recipient (what the wallet was given);
 *   endpoints: NEAR's RPC or Hedera's Mirror Node instead of the defaults
 * @returns {Promise<Control>}
 * @throws {ControlError}
 */
export async function verifyControl({
	chain,
	network = 'mainnet',
	account,
	message,
	signature,
	publicKey,
	nonce,
	recipient,
	callbackUrl,
	fetch: f,
	endpoints = {}
}) {
	const family = Object.hasOwn(CHAIN_FAMILIES, chain)
		? CHAIN_FAMILIES[/** @type {keyof typeof CHAIN_FAMILIES} */ (chain)]
		: undefined;
	if (typeof message !== 'string') throw new TypeError('message: the challenge text');
	switch (family) {
		case 'evm':
			return verifyEip191({ address: account, message, signature });
		case 'near':
			if (nonce === undefined || typeof recipient !== 'string')
				throw new TypeError('NEAR: nonce and recipient');
			return verifyNep413({
				account,
				message,
				nonce,
				recipient,
				callbackUrl,
				publicKey: /** @type {string} */ (publicKey),
				signature,
				network,
				rpc: endpoints.rpc,
				fetch: f
			});
		case 'hedera':
			return verifyHederaMessage({
				account,
				message,
				signature,
				network,
				mirror: endpoints.mirror,
				fetch: f
			});
		case 'bitcoin':
			return verifyBitcoinMessage({ address: account, message, signature, network });
		default:
			throw new ControlError('address-unsupported', `no proof of control for chain ${chain} yet`);
	}
}
