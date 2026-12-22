// SPDX-License-Identifier: AGPL-3.0-or-later
// The text a holder signs to show control of an account, bound to one
// request: who asks, for what, the request's facts, when it was issued and
// until when it holds, and a nonce. The nonce is 16 random bytes and a
// 16-byte HMAC over them and every line above it, under the issuer's
// secret: the issuer checks a challenge it gave out without storing it.
// Changing any line, or the expiry, breaks the nonce.
//
// The text is plain lines, readable in a wallet's signing window:
//
//   <domain> asks you to sign this message to show that you control the account below.
//   Signing costs nothing, moves no funds and authorises no payment.
//
//   Purpose: <purpose>
//   <Label>: <value>            (the request's facts, in order)
//   Issued at: <ISO time>
//   Expires at: <ISO time>
//   Nonce: <64 hex digits>
//
// Plain ASCII only: wallets disagree on anything else. NEAR's JavaScript
// Borsh writes a character outside ASCII as one truncated byte where NEP-413
// means UTF-8, and Hedera's prefix counts UTF-16 code units, not bytes. A
// name with umlauts goes in through toAscii (Müller → Mueller).

import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import {
	bytesToHex,
	concatBytes,
	hexToBytes,
	randomBytes,
	utf8ToBytes
} from '@noble/hashes/utils.js';
import { equalBytes } from './bytes.js';
import { ControlError } from './error.js';

/** How long a challenge holds, in seconds, unless the issuer says otherwise. */
export const CHALLENGE_TTL = 600;
/** The longest a challenge may hold, in seconds. */
export const MAX_CHALLENGE_TTL = 3600;
const RESERVED = new Set(['Purpose', 'Issued at', 'Expires at', 'Nonce']);
const LABEL = /^[A-Z][A-Za-z ]{0,39}$/;
const DOMAIN = /^[a-z0-9.-]{1,253}(:\d{1,5})?$/;
const SECOND_LINE = 'Signing costs nothing, moves no funds and authorises no payment.';

/** A fresh secret for an issuer: 32 random bytes. Kept in memory, a restart voids open challenges. */
export const newSecret = () => randomBytes(32);

/** @param {string} domain */
const firstLine = (domain) =>
	`${domain} asks you to sign this message to show that you control the account below.`;

/** @param {unknown} secret */
function checkSecret(secret) {
	if (!(secret instanceof Uint8Array) || secret.length < 32)
		throw new TypeError('the secret: at least 32 bytes');
}

/** One line of printable ASCII, 1 to 300 characters. @param {unknown} v */
const oneLine = (v) => typeof v === 'string' && /^[\x20-\x7e]{1,300}$/.test(v);

const GERMAN = /** @type {Record<string, string>} */ ({
	ä: 'ae',
	ö: 'oe',
	ü: 'ue',
	Ä: 'Ae',
	Ö: 'Oe',
	Ü: 'Ue',
	ß: 'ss',
	ẞ: 'SS'
});
const OTHER = /** @type {Record<string, string>} */ ({
	Æ: 'AE',
	æ: 'ae',
	Ø: 'O',
	ø: 'o',
	Œ: 'OE',
	œ: 'oe',
	Ł: 'L',
	ł: 'l',
	Đ: 'D',
	đ: 'd',
	Þ: 'Th',
	þ: 'th',
	'–': '-',
	'—': '-',
	'‘': "'",
	'’': "'",
	'‚': "'",
	'“': '"',
	'”': '"',
	'„': '"',
	'…': '...'
});

/**
 * A text as one line of printable ASCII, for a challenge: German umlauts and ß as ae, oe, ue, ss;
 * other letters without their accents; dashes and quotes plain; what is left outside ASCII as `?`;
 * white space as one space. The same text gives the same line, so an issuer compares a request's
 * value with a challenge's field through it.
 *
 * @param {string} s
 */
export function toAscii(s) {
	return String(s)
		.replace(/[äöüÄÖÜßẞ]/g, (c) => GERMAN[c])
		.replace(/[ÆæØøŒœŁłĐđÞþ–—‘’‚“”„…]/g, (c) => OTHER[c])
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/\s+/g, ' ')
		.replace(/[^\x20-\x7e]/g, '?')
		.trim();
}

/**
 * The lines above the nonce.
 *
 * @param {{ domain: string, purpose: string, fields: [string, string][], issuedAt: string, expiresAt: string }} c
 */
function head({ domain, purpose, fields, issuedAt, expiresAt }) {
	return [
		firstLine(domain),
		SECOND_LINE,
		'',
		`Purpose: ${purpose}`,
		...fields.map(([k, v]) => `${k}: ${v}`),
		`Issued at: ${issuedAt}`,
		`Expires at: ${expiresAt}`
	].join('\n');
}

/** @param {Uint8Array} secret @param {Uint8Array} random @param {string} text */
const mac = (secret, random, text) =>
	hmac(sha256, secret, concatBytes(random, utf8ToBytes(text))).slice(0, 16);

/**
 * A new challenge.
 *
 * @param {{ secret: Uint8Array, domain: string, purpose: string, fields: [string, string][], now?: Date, ttl?: number, random?: Uint8Array }} o
 *   domain: who asks, as the holder knows it (a host name); purpose: what the proof is for, one line;
 *   fields: the request's facts, label and value, in order (labels: a capital letter, then letters and spaces);
 *   ttl: seconds it holds (CHALLENGE_TTL, at most MAX_CHALLENGE_TTL); random: 16 bytes instead of fresh ones, for tests
 * @returns {{ text: string, nonce: string, issuedAt: string, expiresAt: string }} nonce: 64 hex digits (32 bytes: NEP-413 takes them as its nonce)
 */
export function issueChallenge({
	secret,
	domain,
	purpose,
	fields,
	now = new Date(),
	ttl = CHALLENGE_TTL,
	random = randomBytes(16)
}) {
	checkSecret(secret);
	if (!DOMAIN.test(domain)) throw new TypeError('domain: a host name');
	if (!oneLine(purpose)) throw new TypeError('purpose: one line of printable ASCII');
	for (const [k, v] of fields) {
		if (!LABEL.test(k) || RESERVED.has(k)) throw new TypeError(`field label ${JSON.stringify(k)}`);
		if (!oneLine(v))
			throw new TypeError(
				`field ${k}: one line of printable ASCII (toAscii), at most 300 characters`
			);
	}
	if (new Set(fields.map(([k]) => k)).size !== fields.length)
		throw new TypeError('field labels: each once');
	if (!Number.isInteger(ttl) || ttl < 1 || ttl > MAX_CHALLENGE_TTL)
		throw new TypeError(`ttl: 1 to ${MAX_CHALLENGE_TTL} seconds`);
	if (!(random instanceof Uint8Array) || random.length !== 16)
		throw new TypeError('random: 16 bytes');
	const issuedAt = new Date(Math.floor(now.getTime() / 1000) * 1000).toISOString();
	const expiresAt = new Date(Date.parse(issuedAt) + ttl * 1000).toISOString();
	const text = head({ domain, purpose, fields, issuedAt, expiresAt });
	const nonce = bytesToHex(concatBytes(random, mac(secret, random, text)));
	return { text: `${text}\nNonce: ${nonce}`, nonce, issuedAt, expiresAt };
}

/**
 * Reads a challenge this issuer gave out and checks it: its own first lines, an intact nonce, not
 * expired. What it was issued for (purpose, fields) the caller compares with the request.
 *
 * @param {{ secret: Uint8Array, domain: string, text: unknown, now?: Date }} o
 * @returns {{ purpose: string, fields: Record<string, string>, issuedAt: string, expiresAt: string, nonce: string }}
 * @throws {ControlError} challenge-invalid, challenge-expired
 */
export function checkChallenge({ secret, domain, text, now = new Date() }) {
	checkSecret(secret);
	const invalid = () =>
		new ControlError('challenge-invalid', 'not a challenge given out here, or changed since');
	if (typeof text !== 'string' || text.length > 8000 || !/^[\x20-\x7e\r\n]*$/.test(text))
		throw invalid();
	// A wallet may hand back CRLF line ends: the lines are what was signed, read either way.
	const lines = text.replace(/\r\n/g, '\n').split('\n');
	if (
		lines.length < 7 ||
		lines[0] !== firstLine(domain) ||
		lines[1] !== SECOND_LINE ||
		lines[2] !== ''
	)
		throw invalid();
	const pairs = lines.slice(3).map((l) => {
		const i = l.indexOf(': ');
		if (i < 1) throw invalid();
		return /** @type {[string, string]} */ ([l.slice(0, i), l.slice(i + 2)]);
	});
	const [p, ...rest] = pairs;
	const n = rest.pop();
	const e = rest.pop();
	const s = rest.pop();
	if (
		p?.[0] !== 'Purpose' ||
		s?.[0] !== 'Issued at' ||
		e?.[0] !== 'Expires at' ||
		n?.[0] !== 'Nonce'
	)
		throw invalid();
	if (!/^[0-9a-f]{64}$/.test(n[1])) throw invalid();
	const fields = Object.fromEntries(rest);
	if (
		Object.keys(fields).length !== rest.length ||
		rest.some(([k]) => RESERVED.has(k) || !LABEL.test(k))
	)
		throw invalid();
	const nonce = hexToBytes(n[1]);
	const body = head({ domain, purpose: p[1], fields: rest, issuedAt: s[1], expiresAt: e[1] });
	if (!equalBytes(nonce.slice(16), mac(secret, nonce.slice(0, 16), body))) throw invalid();
	const expires = Date.parse(e[1]);
	if (!(expires > now.getTime()))
		throw new ControlError(
			'challenge-expired',
			`the challenge expired at ${e[1]}; ask for a new one`
		);
	return { purpose: p[1], fields, issuedAt: s[1], expiresAt: e[1], nonce: n[1] };
}

/**
 * Remembers the nonces already used, until they expire: for a proof that must work once (a new
 * retrieval key, #124). In memory only; a second instance keeps its own.
 */
export function createNonceGuard() {
	/** @type {Map<string, number>} */
	const used = new Map();
	return {
		/**
		 * Marks a nonce as used. False when it was used before.
		 *
		 * @param {string} nonce @param {string} expiresAt @param {Date} [now]
		 */
		use(nonce, expiresAt, now = new Date()) {
			const t = now.getTime();
			for (const [k, until] of used) if (until <= t) used.delete(k);
			if (used.has(nonce)) return false;
			used.set(nonce, Date.parse(expiresAt));
			return true;
		},
		get size() {
			return used.size;
		}
	};
}

/** The SHA-256 of a challenge's text, as hex: what a document names the challenge by. @param {string} text */
export const challengeHash = (text) => bytesToHex(sha256(utf8ToBytes(text)));
