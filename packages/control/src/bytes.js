// SPDX-License-Identifier: AGPL-3.0-or-later
// A signature as a wallet hands it out: hex (with or without 0x) or base64.
// Strict: a character outside the alphabet is an error, not skipped.

import { base64 } from '@scure/base';
import { hexToBytes } from '@noble/hashes/utils.js';
import { ControlError } from './error.js';

/** @param {unknown} s @returns {Uint8Array} */
export function fromHexStrict(s) {
	const h = typeof s === 'string' ? s.replace(/^0x/i, '') : '';
	if (!h || h.length % 2 || !/^[0-9a-fA-F]+$/.test(h))
		throw new ControlError('signature-invalid', 'not hex');
	return hexToBytes(h);
}

/** @param {unknown} s @returns {Uint8Array} */
export function fromBase64Strict(s) {
	if (typeof s !== 'string' || !s) throw new ControlError('signature-invalid', 'not base64');
	try {
		return base64.decode(
			s
				.replace(/-/g, '+')
				.replace(/_/g, '/')
				.padEnd(Math.ceil(s.length / 4) * 4, '=')
		);
	} catch {
		throw new ControlError('signature-invalid', 'not base64');
	}
}

/**
 * A signature as hex (0x optional) or base64. Hex is taken when the text is hex and gives one of
 * the lengths the signature can have; base64 otherwise.
 *
 * @param {unknown} s
 * @param {number[]} [lengths] the lengths in bytes a hex reading may give
 * @returns {Uint8Array}
 */
export function signatureBytes(s, lengths = []) {
	if (typeof s === 'string' && /^(0x)?([0-9a-fA-F]{2})+$/.test(s)) {
		const h = s.replace(/^0x/i, '');
		if (s.startsWith('0x') || lengths.includes(h.length / 2)) return fromHexStrict(s);
	}
	return fromBase64Strict(s);
}

/** Constant-time comparison of two byte strings. @param {Uint8Array} a @param {Uint8Array} b */
export function equalBytes(a, b) {
	if (a.length !== b.length) return false;
	let d = 0;
	for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
	return d === 0;
}
