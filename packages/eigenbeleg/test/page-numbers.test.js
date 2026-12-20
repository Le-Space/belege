// SPDX-License-Identifier: AGPL-3.0-or-later
// Every page of an Eigenbeleg names its number and how many there are: "Seite 2 von 2",
// counted per Eigenbeleg in a file that holds several. Made-up data (test/support/samples.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractText, getDocumentProxy } from 'unpdf';

import { samples } from './support/samples.js';

test('an Eigenbeleg’s pages are numbered "Seite x von y", per Eigenbeleg', async () => {
	const { pdfs } = await samples();
	/** @type {Record<string, number[]>} */
	const sizes = {};
	for (const name of ['eigenbeleg-collective.pdf', 'eigenbeleg-single.pdf', 'booking-wallet.pdf']) {
		const { text } = await extractText(await getDocumentProxy(pdfs[name].slice()), {
			mergePages: false
		});
		/** @type {Map<string, { no: number, of: number }[]>} */
		const byNumber = new Map();
		for (const [i, page] of /** @type {string[]} */ (text).entries()) {
			const m = /(EB-[\d-]+) · Seite (\d+) von (\d+)/.exec(page.replace(/\s+/g, ' '));
			assert.ok(m, `${name}, page ${i + 1}: a foot with the page and the number of pages`);
			byNumber.set(m[1], [...(byNumber.get(m[1]) ?? []), { no: +m[2], of: +m[3] }]);
		}
		for (const [number, feet] of byNumber)
			assert.deepEqual(
				feet,
				feet.map((_, i) => ({ no: i + 1, of: feet.length })),
				`${name}, ${number}`
			);
		sizes[name] = [...byNumber.values()].map((feet) => feet.length);
	}
	assert.ok(sizes['eigenbeleg-collective.pdf'].includes(2), 'one sample runs over two pages');
	assert.ok(sizes['eigenbeleg-single.pdf'].length > 1, 'one file holds several Eigenbelege');
});
