// SPDX-License-Identifier: AGPL-3.0-or-later
// What a payer reads of a failed payment (src/x402/guard.js): fixed texts and reason codes, no key.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { REDACTED, keepSecret } from '../../src/redact.js';
import { SETTLE_FAILED, VERIFY_FAILED, guardFacilitator } from '../../src/x402/index.js';

/** A made-up key, shaped like an Alchemy key. */
const KEY = 'Zx9TestKeyNotReal0123456789abcd';
const req = { network: 'eip155:8453' };

test('thrown errors and error texts become fixed texts; the log has them without the key', async () => {
	keepSecret('configured-secret-value-42');
	/** @type {string[]} */
	const lines = [];
	const failing = guardFacilitator(
		{
			verify: async () => {
				throw new Error(`HTTP request failed. URL: https://base-mainnet.g.alchemy.com/v2/${KEY}`);
			},
			settle: async () => ({
				success: false,
				errorReason: `boom at https://x.example/?apikey=${KEY}`,
				errorMessage: 'configured-secret-value-42 was used',
				transaction: '',
				network: 'eip155:8453'
			}),
			getSupported: async () => {
				throw new Error(`https://user:pw-${KEY}@rpc.example/`);
			}
		},
		(l) => lines.push(l)
	);
	assert.deepEqual(await failing.verify({}, req), {
		isValid: false,
		invalidReason: 'unexpected_verify_error',
		invalidMessage: VERIFY_FAILED
	});
	const s = await failing.settle({}, req);
	assert.deepEqual(
		[s.success, s.errorReason, s.errorMessage],
		[false, 'unexpected_settle_error', SETTLE_FAILED]
	);
	await assert.rejects(
		failing.getSupported(),
		(/** @type {Error} */ e) => !e.message.includes(KEY) && e.message.includes(REDACTED)
	);
	const log = lines.join('\n');
	assert.equal(lines.length, 2);
	assert.ok(!log.includes(KEY) && !log.includes('configured-secret-value-42'), log);
	assert.match(log, /x402 verify failed on eip155:8453: .*HTTP request failed/);
});

test('a reason code stays, and so does a fixed text the caller names; a transaction that may exist is told', async () => {
	/** @type {string[]} */
	const lines = [];
	const OURS = 'onchain_waiting: the payment waits for its block';
	const refusing = (/** @type {string} */ invalidReason) => ({
		verify: async () => ({ isValid: false, invalidReason, payer: '0xabc' }),
		settle: async () => {
			throw Object.assign(new Error(`reverted, see https://eth-mainnet.g.alchemy.com/v2/${KEY}`), {
				transaction: '0xfeed',
				payer: '0xabc'
			});
		},
		getSupported: async () => ({ kinds: [] })
	});
	const log = (/** @type {string} */ l) => void lines.push(l);
	const code = 'invalid_exact_evm_payload_signature';
	const coded = guardFacilitator(refusing(code), log);
	assert.deepEqual(await coded.verify({}, req), {
		isValid: false,
		invalidReason: code,
		payer: '0xabc'
	});
	assert.equal(lines.length, 0);
	assert.deepEqual(await coded.settle({}, req), {
		success: false,
		errorReason: 'unexpected_settle_error',
		errorMessage: SETTLE_FAILED,
		transaction: '0xfeed',
		network: 'eip155:8453',
		payer: '0xabc'
	});
	assert.deepEqual(await coded.getSupported(), { kinds: [] });
	// a text is replaced, unless the caller says it is one of its own
	const plain = await guardFacilitator(refusing(OURS), log).verify({}, req);
	assert.equal(plain.invalidReason, 'unexpected_verify_error');
	const kept = await guardFacilitator(refusing(OURS), log, { reasons: [OURS] }).verify({}, req);
	assert.equal(kept.invalidReason, OURS);

	// a success stays a success, without any message
	const ok = guardFacilitator(
		{
			verify: async () => ({ isValid: true, payer: '0xabc' }),
			settle: async () => ({
				success: true,
				transaction: '0x1',
				network: 'eip155:8453',
				errorMessage: 'x'
			}),
			getSupported: async () => ({})
		},
		() => assert.fail('nothing to log')
	);
	assert.deepEqual(await ok.verify({}, req), { isValid: true, payer: '0xabc' });
	assert.equal((await ok.settle({}, req)).errorMessage, undefined);
});
