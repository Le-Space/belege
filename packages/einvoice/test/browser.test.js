// SPDX-License-Identifier: AGPL-3.0-or-later
// E-invoices are written the same in Chromium as in Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sameInChromium } from '@le-space/browser-test';

test('the CII XML and a Factur-X are the same in Chromium and in Node', async (t) => {
	const r = await sameInChromium(t, new URL('./browser/scenario.js', import.meta.url));
	if (!r) return;
	assert.deepEqual(Object.keys(r.xml), [
		'01-domestic-19',
		'02-reverse-charge-eu',
		'03-not-taxable-outside-eu',
		'14-payment-link'
	]);
	for (const hash of Object.values(r.xml)) assert.match(hash, /^[0-9a-f]{64}$/);
	assert.deepEqual(r.facturx, { same: true, profile: 'EN 16931' });
	assert.deepEqual(r.smallAmount, { small: true, problems: ['buyerName'] });
});
