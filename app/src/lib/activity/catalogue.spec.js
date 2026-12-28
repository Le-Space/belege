// Verlauf shows a text for every decision the app records and for every
// source a sync can come from: a new action or wallet chain without a
// catalogue text would show its raw key (`verlauf.decision.…`).
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import de from '../i18n/de.js';
import en from '../i18n/en.js';
import { WALLET_CHAINS } from '../wallets/chains.js';

const src = fileURLToPath(new URL('../..', import.meta.url));

/** Every decision action the sources name: `recordEvent(…, 'decision', { action: '…' })`, or a file's `decided(store, '…')`. */
function decisionActions() {
	const found = new Set();
	const patterns = [
		/'decision',\s*\{\s*action:\s*'([a-z-]+)'/g,
		/\bdecided\(\s*[\w.]+,\s*'([a-z-]+)'/g
	];
	for (const entry of readdirSync(src, { recursive: true, withFileTypes: true })) {
		if (!entry.isFile() || !/\.(js|svelte)$/.test(entry.name) || /\.spec\.js$/.test(entry.name))
			continue;
		const text = readFileSync(`${entry.parentPath}/${entry.name}`, 'utf8');
		for (const pattern of patterns) for (const m of text.matchAll(pattern)) found.add(m[1]);
	}
	return [...found].sort();
}

describe('Verlauf has a text for what it shows', () => {
	const actions = decisionActions();

	it('finds the decisions in the sources', () => {
		expect(actions).toContain('loan-mark');
		expect(actions).toContain('takeover');
		expect(actions.length).toBeGreaterThan(40);
	});

	for (const { name, catalogue } of [
		{ name: 'de', catalogue: de },
		{ name: 'en', catalogue: en }
	]) {
		it(`${name}: every decision`, () => {
			const texts = /** @type {Record<string, string>} */ (catalogue.verlauf.decision);
			expect(actions.filter((a) => !texts[a])).toEqual([]);
		});
		it(`${name}: every wallet chain as a source`, () => {
			const texts = /** @type {Record<string, string>} */ (catalogue.verlauf.source);
			expect(Object.keys(WALLET_CHAINS).filter((id) => !texts[id])).toEqual([]);
		});
	}
});
