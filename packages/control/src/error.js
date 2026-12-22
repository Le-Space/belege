// SPDX-License-Identifier: AGPL-3.0-or-later
// The one error every check throws, with a code a caller can act on and a
// sentence a person can read. The codes say what failed, never more.

/**
 * @typedef {'challenge-invalid' | 'challenge-expired' | 'signature-invalid' | 'key-not-of-account' | 'key-unsupported' | 'address-unsupported' | 'lookup-failed'} ControlCode
 *   challenge-invalid: not a challenge this issuer gave out, or changed since;
 *   challenge-expired: past its expiry;
 *   signature-invalid: not a signature over the challenge, or not by the key it names;
 *   key-not-of-account: a valid signature, by a key the account does not hold (or holds with less than full access);
 *   key-unsupported: the account's key is of a kind not checked here (a Hedera key list, a multisig script);
 *   address-unsupported: an address or account id this check does not read;
 *   lookup-failed: the chain's public data could not be read (NEAR's RPC, Hedera's Mirror Node)
 */

export class ControlError extends Error {
	/** @param {ControlCode} code @param {string} message */
	constructor(code, message) {
		super(message);
		this.name = 'ControlError';
		/** @type {ControlCode} */
		this.code = code;
	}
}
