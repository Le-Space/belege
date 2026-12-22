// SPDX-License-Identifier: AGPL-3.0-or-later
// Hedera's signed message (`hedera_signMessage` of Hedera WalletConnect): the
// wallet signs "\x19Hedera Signed Message:\n" + the message's length + the
// message, as UTF-8. The length is the message's length as a JavaScript
// string (UTF-16 code units), as the reference implementation counts it.
// An ED25519 key signs those bytes; an ECDSA (secp256k1) key signs their
// keccak256, as the Hedera SDKs do. The account's key is read from the
// Mirror Node: a single ED25519 or ECDSA key is checked; a key list or a
// threshold key is not.
//
// The signature: the wallet's `signatureMap` (base64 of the protobuf
// SignatureMap), or the 64 bytes of the signature alone (hex or base64).

import { ed25519 } from '@noble/curves/ed25519.js';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { keccak_256 } from '@noble/hashes/sha3.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { signatureBytes } from './bytes.js';
import { ControlError } from './error.js';

/** The Mirror Node asked by default: the one @le-space/chains' Hedera reader uses, so no host is added. */
export const HEDERA_MIRROR = Object.freeze({
	mainnet: 'https://mainnet.mirrornode.hedera.com',
	testnet: 'https://testnet.mirrornode.hedera.com'
});
const ACCOUNT = /^\d{1,10}\.\d{1,10}\.\d{1,20}$/;
/** DER prefixes of a public key, as some answers carry them. */
const DER_ED25519 = '302a300506032b6570032100';
const DER_SECP256K1 = '302d300706052b8104000a032200';

/** The bytes a Hedera wallet signs for `message`. @param {string} message */
export const hederaMessageBytes = (message) =>
	utf8ToBytes(`\x19Hedera Signed Message:\n${message.length}${message}`);

/**
 * The pairs of a protobuf SignatureMap: { pubKeyPrefix, ed25519?, ecdsa? }. Null when the bytes
 * are not one.
 *
 * @param {Uint8Array} b
 */
export function readSignatureMap(b) {
	const varint = (/** @type {Uint8Array} */ buf, /** @type {{ i: number }} */ at) => {
		let n = 0;
		for (let shift = 0; shift < 35; shift += 7) {
			if (at.i >= buf.length) throw new Error('short');
			const x = buf[at.i++];
			n += (x & 0x7f) * 2 ** shift;
			if (!(x & 0x80)) return n;
		}
		throw new Error('varint');
	};
	/** @param {Uint8Array} buf @returns {[number, Uint8Array][]} field number and bytes of each length-delimited field */
	const fields = (buf) => {
		const at = { i: 0 };
		/** @type {[number, Uint8Array][]} */
		const out = [];
		while (at.i < buf.length) {
			const key = varint(buf, at);
			if ((key & 7) !== 2) throw new Error('not length-delimited');
			const len = varint(buf, at);
			if (at.i + len > buf.length) throw new Error('short');
			out.push([key >>> 3, buf.slice(at.i, at.i + len)]);
			at.i += len;
		}
		return out;
	};
	try {
		const pairs = fields(b).map(([n, pair]) => {
			if (n !== 1) throw new Error('not a SignaturePair');
			/** @type {{ pubKeyPrefix: Uint8Array, ed25519?: Uint8Array, ecdsa?: Uint8Array }} */
			const p = { pubKeyPrefix: new Uint8Array() };
			for (const [k, v] of fields(pair)) {
				if (k === 1) p.pubKeyPrefix = v;
				else if (k === 3) p.ed25519 = v;
				else if (k === 6) p.ecdsa = v;
			}
			return p;
		});
		return pairs.length ? pairs : null;
	} catch {
		return null;
	}
}

/**
 * The account's key from the Mirror Node.
 *
 * @param {string} account @param {string} mirror @param {typeof fetch} f
 * @returns {Promise<{ type: 'ed25519' | 'secp256k1', key: Uint8Array }>}
 */
async function accountKey(account, mirror, f) {
	let body;
	try {
		const r = await f(`${mirror}/api/v1/accounts/${account}`, {
			headers: { accept: 'application/json' }
		});
		if (r.status === 404)
			throw new ControlError('key-not-of-account', `${account} is not an account on this network`);
		if (!r.ok) throw new Error(`HTTP ${r.status}`);
		body = await r.json();
	} catch (e) {
		if (e instanceof ControlError) throw e;
		throw new ControlError(
			'lookup-failed',
			`Hedera Mirror Node: ${/** @type {Error} */ (e).message}`
		);
	}
	const type = body?.key?._type;
	let hex = typeof body?.key?.key === 'string' ? body.key.key.toLowerCase() : '';
	if (type === 'ED25519') {
		if (hex.startsWith(DER_ED25519)) hex = hex.slice(DER_ED25519.length);
		if (/^[0-9a-f]{64}$/.test(hex)) return { type: 'ed25519', key: hexToBytes(hex) };
	} else if (type === 'ECDSA_SECP256K1') {
		if (hex.startsWith(DER_SECP256K1)) hex = hex.slice(DER_SECP256K1.length);
		if (/^0[23][0-9a-f]{64}$/.test(hex)) return { type: 'secp256k1', key: hexToBytes(hex) };
	}
	if (body?.key === null) throw new ControlError('key-unsupported', `${account} has no key`);
	if (type && type !== 'ED25519' && type !== 'ECDSA_SECP256K1')
		throw new ControlError(
			'key-unsupported',
			`${account} is held by a key list or a threshold key, which is not checked here`
		);
	throw new ControlError(
		'lookup-failed',
		"Hedera Mirror Node: an answer without the account's key"
	);
}

/**
 * Checks a Hedera signed message of `message` by the key of `account`.
 *
 * @param {{ account: string, message: string, signature: string, network?: string, mirror?: string, fetch?: typeof fetch }} o
 *   account: 0.0.N; signature: the wallet's signatureMap (base64) or the 64 signature bytes (hex or base64);
 *   mirror: instead of HEDERA_MIRROR[network]
 * @returns {Promise<{ method: 'hedera', account: string, publicKey: string }>} publicKey: `ed25519:` or `secp256k1:` and hex
 * @throws {import('./error.js').ControlError}
 */
export async function verifyHederaMessage({
	account,
	message,
	signature,
	network = 'mainnet',
	mirror,
	fetch: f = globalThis.fetch
}) {
	if (typeof account !== 'string' || !ACCOUNT.test(account))
		throw new ControlError('address-unsupported', 'a Hedera account id: shard.realm.number');
	const url = mirror ?? HEDERA_MIRROR[/** @type {keyof typeof HEDERA_MIRROR} */ (network)];
	if (!url)
		throw new ControlError('address-unsupported', `no Hedera Mirror Node for network ${network}`);
	const raw = signatureBytes(signature, [64]);
	const { type, key } = await accountKey(account, url, f);
	/** @type {Uint8Array | undefined} */
	let sig;
	if (raw.length === 64) sig = raw;
	else {
		const pairs = readSignatureMap(raw);
		if (!pairs)
			throw new ControlError(
				'signature-invalid',
				'neither a signature of 64 bytes nor a signatureMap'
			);
		const hexKey = bytesToHex(key);
		const pair =
			pairs.find((p) => hexKey.startsWith(bytesToHex(p.pubKeyPrefix))) ??
			(pairs.length === 1 ? pairs[0] : undefined);
		sig = type === 'ed25519' ? pair?.ed25519 : pair?.ecdsa;
		if (!sig)
			throw new ControlError(
				'signature-invalid',
				`the signatureMap holds no ${type} signature by the account's key`
			);
	}
	if (sig.length !== 64) throw new ControlError('signature-invalid', 'a signature of 64 bytes');
	const bytes = hederaMessageBytes(message);
	let valid = false;
	try {
		valid =
			type === 'ed25519'
				? ed25519.verify(sig, bytes, key, { zip215: false })
				: secp256k1.verify(sig, keccak_256(bytes), key, { prehash: false, lowS: false });
	} catch {
		valid = false;
	}
	if (!valid)
		throw new ControlError(
			'signature-invalid',
			`the signature is not by the key of ${account} over this message`
		);
	return { method: 'hedera', account, publicKey: `${type}:${bytesToHex(key)}` };
}
