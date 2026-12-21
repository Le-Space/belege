// The chain picker of "add wallet" lists the chains by name; the table keeps
// its own order, which cosmosChainOf relies on.
import { describe, expect, it } from 'vitest';

import { WALLET_CHAINS, chainsByName } from './chains.js';

describe('chainsByName', () => {
	for (const locale of ['de-DE', 'en-GB']) {
		it(`sorts every chain by its name (${locale})`, () => {
			const names = chainsByName(locale).map((c) => c.name);
			expect(names).toHaveLength(Object.keys(WALLET_CHAINS).length);
			const expected = [...names].sort((a, b) =>
				a.localeCompare(b, locale, { sensitivity: 'base' })
			);
			expect(names).toEqual(expected);
			expect(names.indexOf('Akash')).toBeLessThan(names.indexOf('Bitcoin'));
			expect(names.indexOf('NEAR')).toBeLessThan(names.indexOf('Nym (Nyx)'));
			expect(names.indexOf('Nym (Nyx)')).toBeLessThan(names.indexOf('OP Mainnet'));
		});
	}

	it('leaves the table in its own order', () => {
		const before = Object.keys(WALLET_CHAINS);
		chainsByName('de-DE');
		expect(Object.keys(WALLET_CHAINS)).toEqual(before);
		expect(before[0]).toBe('nyx');
	});
});
