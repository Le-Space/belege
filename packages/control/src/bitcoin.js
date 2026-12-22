// SPDX-License-Identifier: AGPL-3.0-or-later
// Bitcoin message signatures, two formats:
//
// - BIP-322 "simple": the witness that spends a virtual output locked to the
//   address, in a virtual transaction that commits to the message. Read for
//   native SegWit v0 key hashes (P2WPKH, bc1q…) and Taproot key paths
//   (P2TR, bc1p…). The base64 may carry BIP-322's `smp` prefix.
// - BIP-137 (the "Bitcoin Signed Message" of Bitcoin Core, Electrum and
//   most hardware wallets): a 65-byte compact signature from which the key is
//   recovered. Read for P2PKH (1…), P2SH-wrapped P2WPKH (3…) and P2WPKH: the
//   recovered key's hash must be the address's.
//
// Script addresses (multisig P2WSH, P2SH other than wrapped P2WPKH, Taproot
// script paths) are not checked here.

import { schnorr, secp256k1 } from '@noble/curves/secp256k1.js';
import { ripemd160 } from '@noble/hashes/legacy.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, concatBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { bech32, bech32m, createBase58check } from '@scure/base';
import { fromBase64Strict } from './bytes.js';
import { ControlError } from './error.js';

const base58check = createBase58check(sha256);
const NETWORKS = Object.freeze({
	mainnet: { hrp: 'bc', p2pkh: 0x00, p2sh: 0x05 },
	testnet: { hrp: 'tb', p2pkh: 0x6f, p2sh: 0xc4 }
});

/** @param {Uint8Array} b */
const hash160 = (b) => ripemd160(sha256(b));
/** @param {Uint8Array} b */
const dsha = (b) => sha256(sha256(b));
/** BIP-340's tagged hash. @param {string} tag @param {Uint8Array[]} parts */
export function taggedHash(tag, ...parts) {
	const t = sha256(utf8ToBytes(tag));
	return sha256(concatBytes(t, t, ...parts));
}
/** @param {number} n */
const u32le = (n) => {
	const b = new Uint8Array(4);
	new DataView(b.buffer).setUint32(0, n, true);
	return b;
};
const ZERO8 = new Uint8Array(8);
/** @param {number} n */
function varint(n) {
	if (n < 0xfd) return Uint8Array.of(n);
	if (n <= 0xffff) return Uint8Array.of(0xfd, n & 0xff, n >> 8);
	return concatBytes(Uint8Array.of(0xfe), u32le(n));
}
/** @param {Uint8Array} b */
const withLength = (b) => concatBytes(varint(b.length), b);

/**
 * What an address locks to.
 *
 * @param {string} address @param {string} [network]
 * @returns {{ type: 'p2pkh' | 'p2sh' | 'p2wpkh' | 'p2tr', program: Uint8Array, script: Uint8Array }}
 */
export function bitcoinAddress(address, network = 'mainnet') {
	const net = NETWORKS[/** @type {keyof typeof NETWORKS} */ (network)];
	const unsupported = () =>
		new ControlError(
			'address-unsupported',
			`not a Bitcoin ${network} address checked here: P2PKH, P2SH-P2WPKH, P2WPKH or P2TR`
		);
	if (!net || typeof address !== 'string') throw unsupported();
	if (address.toLowerCase().startsWith(`${net.hrp}1`)) {
		const lower = address.toLowerCase();
		if (address !== lower && address !== address.toUpperCase()) throw unsupported();
		// Version 0 in bech32, 1 and up in bech32m (BIP-350): the other encoding is not the address.
		/** @type {{ prefix: string, words: number[] } | undefined} */
		let d;
		for (const [coder, v0] of /** @type {const} */ ([
			[bech32, true],
			[bech32m, false]
		])) {
			try {
				const x = coder.decode(/** @type {`${string}1${string}`} */ (lower));
				if ((x.words[0] === 0) === v0) d = x;
			} catch {
				// the other encoding
			}
		}
		if (!d) throw unsupported();
		if (d.prefix !== net.hrp) throw unsupported();
		const version = d.words[0];
		const program = Uint8Array.from(bech32.fromWords(d.words.slice(1)));
		if (version === 0 && program.length === 20)
			return { type: 'p2wpkh', program, script: concatBytes(Uint8Array.of(0x00, 0x14), program) };
		if (version === 1 && program.length === 32)
			return { type: 'p2tr', program, script: concatBytes(Uint8Array.of(0x51, 0x20), program) };
		throw unsupported();
	}
	let raw;
	try {
		raw = base58check.decode(address);
	} catch {
		throw unsupported();
	}
	if (raw.length !== 21) throw unsupported();
	const program = raw.slice(1);
	if (raw[0] === net.p2pkh)
		return {
			type: 'p2pkh',
			program,
			script: concatBytes(Uint8Array.of(0x76, 0xa9, 0x14), program, Uint8Array.of(0x88, 0xac))
		};
	if (raw[0] === net.p2sh)
		return {
			type: 'p2sh',
			program,
			script: concatBytes(Uint8Array.of(0xa9, 0x14), program, Uint8Array.of(0x87))
		};
	throw unsupported();
}

/**
 * BIP-322's virtual transactions for `message` and an address's script: the txid of to_spend and
 * the parts of to_sign a signature hash needs.
 *
 * @param {string} message @param {Uint8Array} script
 */
export function bip322ToSpend(message, script) {
	const messageHash = taggedHash('BIP0322-signed-message', utf8ToBytes(message));
	const toSpend = concatBytes(
		u32le(0), // version
		Uint8Array.of(1), // one input
		new Uint8Array(32), // prevout hash
		u32le(0xffffffff), // prevout index
		withLength(concatBytes(Uint8Array.of(0x00, 0x20), messageHash)), // scriptSig: OP_0 PUSH32 message_hash
		u32le(0), // sequence
		Uint8Array.of(1), // one output
		ZERO8, // value 0
		withLength(script),
		u32le(0) // locktime
	);
	return { messageHash, txid: dsha(toSpend) };
}

/** to_sign's one output: value 0, OP_RETURN. */
const TO_SIGN_OUTPUT = concatBytes(ZERO8, Uint8Array.of(1, 0x6a));

/** BIP-143's signature hash of to_sign for P2WPKH, SIGHASH_ALL. @param {Uint8Array} txid @param {Uint8Array} keyHash */
function bip143Hash(txid, keyHash) {
	const outpoint = concatBytes(txid, u32le(0));
	return dsha(
		concatBytes(
			u32le(0), // version
			dsha(outpoint), // hashPrevouts
			dsha(u32le(0)), // hashSequence
			outpoint,
			concatBytes(Uint8Array.of(0x19, 0x76, 0xa9, 0x14), keyHash, Uint8Array.of(0x88, 0xac)), // scriptCode
			ZERO8, // amount
			u32le(0), // sequence
			dsha(TO_SIGN_OUTPUT), // hashOutputs
			u32le(0), // locktime
			u32le(1) // SIGHASH_ALL
		)
	);
}

/** BIP-341's signature hash of to_sign for a key-path spend. @param {Uint8Array} txid @param {Uint8Array} script @param {number} hashType */
function bip341Hash(txid, script, hashType) {
	return taggedHash(
		'TapSighash',
		Uint8Array.of(0x00), // epoch
		Uint8Array.of(hashType),
		u32le(0), // version
		u32le(0), // locktime
		sha256(concatBytes(txid, u32le(0))), // sha_prevouts
		sha256(ZERO8), // sha_amounts
		sha256(withLength(script)), // sha_scriptpubkeys
		sha256(u32le(0)), // sha_sequences
		sha256(TO_SIGN_OUTPUT), // sha_outputs
		Uint8Array.of(0x00), // spend type: key path, no annex
		u32le(0) // input index
	);
}

/** A serialized witness stack. @param {Uint8Array} b @returns {Uint8Array[] | null} */
function readWitness(b) {
	let i = 0;
	const vi = () => {
		const x = b[i++];
		if (x === undefined) throw new Error('short');
		if (x < 0xfd) return x;
		if (x === 0xfd) {
			const n = b[i] | (b[i + 1] << 8);
			i += 2;
			return n;
		}
		throw new Error('too long');
	};
	try {
		const n = vi();
		const items = [];
		for (let k = 0; k < n; k++) {
			const len = vi();
			if (i + len > b.length) throw new Error('short');
			items.push(b.slice(i, i + len));
			i += len;
		}
		return i === b.length ? items : null;
	} catch {
		return null;
	}
}

/** The digest BIP-137 signs. @param {string} message */
export function bip137Digest(message) {
	const m = utf8ToBytes(message);
	return dsha(concatBytes(withLength(utf8ToBytes('Bitcoin Signed Message:\n')), withLength(m)));
}

/**
 * Checks a Bitcoin message signature of `message` by `address`, BIP-322 simple or BIP-137.
 *
 * @param {{ address: string, message: string, signature: string, network?: string }} o signature: base64
 * @returns {{ method: 'bip322' | 'bip137', account: string, publicKey: string }} publicKey: hex (compressed, or x-only for Taproot)
 * @throws {import('./error.js').ControlError}
 */
export function verifyBitcoinMessage({ address, message, signature, network = 'mainnet' }) {
	const a = bitcoinAddress(address, network);
	if (typeof signature !== 'string')
		throw new ControlError('signature-invalid', 'a base64 signature');
	const prefixed = signature.startsWith('smp');
	const sig = fromBase64Strict(prefixed ? signature.slice(3) : signature);
	const notBy = () =>
		new ControlError('signature-invalid', `the signature is not by ${address} over this message`);

	if (sig.length === 65 && !prefixed && sig[0] >= 27 && sig[0] <= 42) {
		// BIP-137: header 27–30 uncompressed P2PKH, 31–34 compressed P2PKH, 35–38 P2SH-P2WPKH, 39–42 P2WPKH.
		// Wallets that sign SegWit addresses with the P2PKH headers (Electrum) are taken as well: the key decides.
		const header = sig[0];
		const recovery = (header - 27) & 3;
		const compressed = header >= 31;
		let key;
		try {
			key = secp256k1.recoverPublicKey(
				concatBytes(Uint8Array.of(recovery), sig.slice(1)),
				bip137Digest(message),
				{ prehash: false }
			);
		} catch {
			throw notBy();
		}
		const point = secp256k1.Point.fromBytes(key);
		const pub = point.toBytes(compressed);
		const h = hash160(pub);
		const match =
			(a.type === 'p2pkh' && bytesToHex(h) === bytesToHex(a.program)) ||
			(compressed && a.type === 'p2wpkh' && bytesToHex(h) === bytesToHex(a.program)) ||
			(compressed &&
				a.type === 'p2sh' &&
				bytesToHex(hash160(concatBytes(Uint8Array.of(0x00, 0x14), h))) === bytesToHex(a.program));
		if (!match) throw notBy();
		return { method: 'bip137', account: address, publicKey: bytesToHex(pub) };
	}

	const witness = readWitness(sig);
	if (!witness)
		throw new ControlError(
			'signature-invalid',
			'neither a BIP-322 simple signature nor a BIP-137 one'
		);
	const { txid } = bip322ToSpend(message, a.script);
	if (a.type === 'p2wpkh') {
		if (witness.length !== 2 || witness[1].length !== 33) throw notBy();
		const [der, pub] = witness;
		if (der.at(-1) !== 0x01)
			throw new ControlError('signature-invalid', 'BIP-322 for P2WPKH: SIGHASH_ALL only');
		if (bytesToHex(hash160(pub)) !== bytesToHex(a.program)) throw notBy();
		let valid = false;
		try {
			valid = secp256k1.verify(der.slice(0, -1), bip143Hash(txid, a.program), pub, {
				prehash: false,
				lowS: false,
				format: 'der'
			});
		} catch {
			valid = false;
		}
		if (!valid) throw notBy();
		return { method: 'bip322', account: address, publicKey: bytesToHex(pub) };
	}
	if (a.type === 'p2tr') {
		if (witness.length !== 1 || (witness[0].length !== 64 && witness[0].length !== 65))
			throw notBy();
		const s = witness[0];
		const hashType = s.length === 65 ? s[64] : 0x00;
		if (s.length === 65 && hashType !== 0x01)
			throw new ControlError(
				'signature-invalid',
				'BIP-322 for P2TR: SIGHASH_DEFAULT or SIGHASH_ALL only'
			);
		let valid = false;
		try {
			valid = schnorr.verify(s.slice(0, 64), bip341Hash(txid, a.script, hashType), a.program);
		} catch {
			valid = false;
		}
		if (!valid) throw notBy();
		return { method: 'bip322', account: address, publicKey: bytesToHex(a.program) };
	}
	throw new ControlError(
		'address-unsupported',
		`BIP-322 simple is read for P2WPKH and P2TR; for ${a.type}, sign with BIP-137`
	);
}
