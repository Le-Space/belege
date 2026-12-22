// SPDX-License-Identifier: AGPL-3.0-or-later
// NEP-413 (`signMessage` of NEAR wallets): the wallet signs, with ed25519,
// sha256 of the Borsh-encoded tag 2^31 + 413 and the payload { message,
// nonce (32 bytes), recipient, callbackUrl? }. The key it signs with must be
// one of the account's access keys, with full access: a function-call key
// can be handed to any app and shows no control. The RPC is asked which keys
// the account holds.

import { ed25519 } from '@noble/curves/ed25519.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { base58 } from '@scure/base';
import { signatureBytes } from './bytes.js';
import { ControlError } from './error.js';

/** The RPC asked by default: the one @le-space/chains' NEAR reader uses, so no host is added. */
export const NEAR_RPC = Object.freeze({
	mainnet: 'https://archival-rpc.mainnet.fastnear.com',
	testnet: 'https://archival-rpc.testnet.fastnear.com'
});
const TAG = 2 ** 31 + 413;
/** A NEAR account id: named (2 to 64 characters) or implicit (64 hex digits, or 0x and 40 for an ETH-implicit). */
const ACCOUNT = /^(?=.{2,64}$)(([a-z\d]+[-_])*[a-z\d]+\.)*([a-z\d]+[-_])*[a-z\d]+$/;

/** @param {number} n */
const u32 = (n) => {
	const b = new Uint8Array(4);
	new DataView(b.buffer).setUint32(0, n, true);
	return b;
};
/** @param {string} s */
const borshString = (s) => {
	const b = utf8ToBytes(s);
	return concatBytes(u32(b.length), b);
};

/**
 * The digest NEP-413 signs.
 *
 * @param {{ message: string, nonce: Uint8Array, recipient: string, callbackUrl?: string | null }} p
 */
export function nep413Digest({ message, nonce, recipient, callbackUrl = null }) {
	if (!(nonce instanceof Uint8Array) || nonce.length !== 32) throw new TypeError('nonce: 32 bytes');
	return sha256(
		concatBytes(
			u32(TAG),
			borshString(message),
			nonce,
			borshString(recipient),
			callbackUrl == null
				? Uint8Array.of(0)
				: concatBytes(Uint8Array.of(1), borshString(callbackUrl))
		)
	);
}

/** `ed25519:<base58>` to its 32 bytes. @param {unknown} key */
function keyBytes(key) {
	const m = typeof key === 'string' ? /^ed25519:([1-9A-HJ-NP-Za-km-z]+)$/.exec(key) : null;
	if (!m) throw new ControlError('key-unsupported', 'a NEAR public key: ed25519:<base58>');
	const b = base58.decode(m[1]);
	if (b.length !== 32)
		throw new ControlError('key-unsupported', 'an ed25519 public key has 32 bytes');
	return b;
}

/**
 * Checks a NEP-413 signature of `message` by a full-access key of `account`.
 *
 * @param {{ account: string, message: string, nonce: Uint8Array | string, recipient: string, callbackUrl?: string | null, publicKey: string, signature: string, network?: string, rpc?: string, fetch?: typeof fetch }} o
 *   nonce: the 32 bytes the wallet was given (or 64 hex digits); signature: base64 (as wallets return it) or hex;
 *   rpc: instead of NEAR_RPC[network]
 * @returns {Promise<{ method: 'nep413', account: string, publicKey: string }>}
 * @throws {import('./error.js').ControlError}
 */
export async function verifyNep413({
	account,
	message,
	nonce,
	recipient,
	callbackUrl = null,
	publicKey,
	signature,
	network = 'mainnet',
	rpc,
	fetch: f = globalThis.fetch
}) {
	if (typeof account !== 'string' || !ACCOUNT.test(account))
		throw new ControlError('address-unsupported', 'a NEAR account id');
	const n =
		typeof nonce === 'string' ? (/^[0-9a-f]{64}$/i.test(nonce) ? hexToBytes(nonce) : null) : nonce;
	if (!n || n.length !== 32) throw new ControlError('signature-invalid', 'the nonce: 32 bytes');
	const key = keyBytes(publicKey);
	const sig = signatureBytes(signature, [64]);
	if (sig.length !== 64)
		throw new ControlError('signature-invalid', 'an ed25519 signature has 64 bytes');
	let valid = false;
	try {
		valid = ed25519.verify(sig, nep413Digest({ message, nonce: n, recipient, callbackUrl }), key, {
			zip215: false
		});
	} catch {
		valid = false;
	}
	if (!valid)
		throw new ControlError(
			'signature-invalid',
			`the signature is not by ${publicKey} over this message`
		);
	const url = rpc ?? NEAR_RPC[/** @type {keyof typeof NEAR_RPC} */ (network)];
	if (!url) throw new ControlError('address-unsupported', `no NEAR RPC for network ${network}`);
	let body;
	try {
		const r = await f(url, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				jsonrpc: '2.0',
				id: 'control',
				method: 'query',
				params: {
					request_type: 'view_access_key',
					finality: 'final',
					account_id: account,
					public_key: publicKey
				}
			})
		});
		if (!r.ok) throw new Error(`HTTP ${r.status}`);
		body = await r.json();
	} catch (e) {
		throw new ControlError('lookup-failed', `NEAR RPC: ${/** @type {Error} */ (e).message}`);
	}
	// An unknown key or account comes back as an error, in `error` or (older nodes) in `result.error`.
	const permission = body?.result?.permission;
	if (permission === 'FullAccess') return { method: 'nep413', account, publicKey };
	if (permission?.FunctionCall)
		throw new ControlError(
			'key-not-of-account',
			`${publicKey} is only a function-call key of ${account}: it shows no control`
		);
	const cause = body?.error?.cause?.name;
	const older = typeof body?.result?.error === 'string' ? body.result.error : '';
	if (
		['UNKNOWN_ACCESS_KEY', 'UNKNOWN_ACCOUNT', 'INVALID_ACCOUNT'].includes(cause) ||
		/does not exist/.test(older)
	)
		throw new ControlError('key-not-of-account', `${publicKey} is not an access key of ${account}`);
	if (body?.error || older)
		throw new ControlError('lookup-failed', `NEAR RPC: ${cause ?? (older || 'an error')}`);
	throw new ControlError('lookup-failed', "NEAR RPC: an answer without the key's permission");
}
