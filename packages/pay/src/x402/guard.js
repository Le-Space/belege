// SPDX-License-Identifier: AGPL-3.0-or-later
// What a payer is told when a payment cannot be verified or settled: a fixed text. The details, without
// keys, go to the server's log.

import { redact, redactError } from '../redact.js';

/** What a payer reads when a settlement fails: a fixed text, the details go to the server log only. */
export const SETTLE_FAILED = 'the payment could not be settled; details are in the server log';
/** What a payer reads when a payment cannot be verified: a fixed text, as above. */
export const VERIFY_FAILED = 'the payment could not be verified; details are in the server log';
/** An x402 reason code (snake_case); anything else is replaced, it might be an error's text. */
const REASON_CODE = /^[a-z][a-z0-9_]{0,79}$/;
/**
 * A facilitator whose answers carry no error text to the payer. x402 copies `errorMessage` /
 * `invalidMessage` (and, for a thrown error, its message) into the 402's body and the
 * PAYMENT-RESPONSE header; those texts come from RPC clients and remote facilitators and may name
 * a URL with a key. Here they become fixed texts, a reason code stays only where it is one, and
 * the details go to `log`, without keys (redact.js).
 * @param {any} f a facilitator client: verify, settle, getSupported
 * @param {(line: string) => void} log
 * @param {{ reasons?: Iterable<string> }} [o] reasons: refusals of the caller's own schemes that are fixed
 *   texts, not codes; they are handed on as they are
 */
export function guardFacilitator(f, log, { reasons = [] } = {}) {
	const kept = new Set(reasons);
	const isReason = (/** @type {unknown} */ r) =>
		typeof r === 'string' && (REASON_CODE.test(r) || kept.has(r));
	const stamp = () => new Date().toISOString();
	return {
		verify: async (/** @type {any} */ payload, /** @type {any} */ req) => {
			try {
				const r = await f.verify(payload, req);
				if (
					r?.isValid ||
					(r?.invalidMessage === undefined &&
						(r?.invalidReason === undefined || isReason(r.invalidReason)))
				)
					return r;
				log(
					`${stamp()} x402 verify refused on ${req?.network}: ${redact(r.invalidReason)}${r.invalidMessage ? `: ${redact(r.invalidMessage)}` : ''}`.slice(
						0,
						600
					)
				);
				return {
					...r,
					invalidReason: isReason(r.invalidReason) ? r.invalidReason : 'unexpected_verify_error',
					invalidMessage: VERIFY_FAILED
				};
			} catch (e) {
				log(`${stamp()} x402 verify failed on ${req?.network}: ${redactError(e, 600)}`);
				return {
					isValid: false,
					invalidReason: 'unexpected_verify_error',
					invalidMessage: VERIFY_FAILED
				};
			}
		},
		settle: async (/** @type {any} */ payload, /** @type {any} */ req) => {
			try {
				const r = await f.settle(payload, req);
				if (r?.success) return r.errorMessage === undefined ? r : { ...r, errorMessage: undefined };
				log(
					`${stamp()} x402 settle failed on ${req?.network}: ${redact(r?.errorReason)}${r?.errorMessage ? `: ${redact(r.errorMessage)}` : ''}`.slice(
						0,
						600
					)
				);
				return {
					...r,
					success: false,
					errorReason: isReason(r?.errorReason) ? r.errorReason : 'unexpected_settle_error',
					errorMessage: SETTLE_FAILED
				};
			} catch (e) {
				log(`${stamp()} x402 settle failed on ${req?.network}: ${redactError(e, 600)}`);
				// A thrown SettleError may still name the transaction; keep it (a hash), so the payer can look it up.
				const ex = /** @type {any} */ (e);
				return {
					success: false,
					errorReason: 'unexpected_settle_error',
					errorMessage: SETTLE_FAILED,
					transaction: typeof ex?.transaction === 'string' ? ex.transaction : '',
					network: req?.network,
					...(typeof ex?.payer === 'string' ? { payer: ex.payer } : {})
				};
			}
		},
		getSupported: async () => {
			try {
				return await f.getSupported();
			} catch (e) {
				throw new Error(redact(e));
			}
		}
	};
}
