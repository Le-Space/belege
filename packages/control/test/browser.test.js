// SPDX-License-Identifier: AGPL-3.0-or-later
// A proof of control runs the same in Chromium as in Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sameInChromium } from '@le-space/browser-test';

test('a challenge and a signature of every family are checked the same in Chromium and in Node', async (t) => {
	const r = await sameInChromium(t, new URL('./browser/scenario.js', import.meta.url));
	if (!r) return;
	assert.equal(r.holder, 'Wolkenfabrik Hosting GmbH - Sued');
	assert.match(r.nonce, /^[0-9a-f]{64}$/);
	assert.deepEqual(r.methods, ['eip191', 'nep413', 'hedera', 'bip137', 'bip322']);
	assert.equal(r.keys.length, 5);
	assert.equal(r.refused, 'signature-invalid');
});
