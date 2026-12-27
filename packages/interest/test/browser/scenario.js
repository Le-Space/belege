// SPDX-License-Identifier: AGPL-3.0-or-later
// A year's interest in a browser: the three day counts and a changed rate.
// browser.test.js runs it in Node and in Chromium and compares.
import { interestLines } from '../../src/index.js';

export default async function scenario() {
	const movements = [
		{ date: '2026-03-10', cents: 150000 },
		{ date: '2026-05-02', cents: 60000 },
		{ date: '2026-07-15', cents: -100000 },
		{ date: '2026-09-20', cents: -30000 }
	];
	const rates = [
		{ from: '2026-01-01', percent: '3' },
		{ from: '2026-10-01', percent: '3.5' }
	];
	/** @type {Record<string, unknown>} */
	const out = {};
	for (const dayCount of /** @type {const} */ (['act/act', 'act/365', '30/360'])) {
		const r = interestLines({
			movements,
			rates,
			from: '2026-01-01',
			to: '2026-12-31',
			dayCount,
			dayOfChange: 'excluded'
		});
		out[dayCount] = {
			sum: r.interestCents,
			closing: r.closingCents,
			lines: r.lines.map((l) => [l.from, l.to, l.days, l.balanceCents, l.percent, l.interestCents])
		};
	}
	return out;
}
