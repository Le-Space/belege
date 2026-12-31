// SPDX-License-Identifier: AGPL-3.0-or-later
// Everything but ./x402 runs the same in Chromium as in Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sameInChromium } from '@le-space/browser-test';

test('a quote, a payment link, a payment and a Lightning proof are the same in Chromium and in Node', async (t) => {
	const r = await sameInChromium(t, new URL('./browser/scenario.js', import.meta.url));
	if (!r) return;
	assert.equal(r.rate.usdPerBtc, '90000.5');
	assert.deepEqual([r.sats, r.holds], ['13223', true]);
	assert.equal(
		r.link,
		'bitcoin:bc1qnjg0jd8228aq7egyzacy8cys3knf9xvrerkf9g?amount=0.00013223&label=Bestellung%207%20%26%208'
	);
	assert.equal(r.usdc.amount, '12934783');
	assert.equal(r.paid.confirmations, 1);
	assert.deepEqual([r.payee, r.proven, r.refused], [true, true, false]);
	assert.equal(r.log, 'sent [redacted] to https://[redacted]@rpc.example/');
});
