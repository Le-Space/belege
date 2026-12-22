import { describe, expect, it } from 'vitest';
import { fetchClosingRates, tokensOf } from './closing-rates.js';

const cutoff = { date: '2026-12-31', instant: '2026-12-31T22:59:59Z', timeZone: 'Europe/Berlin' };

function client() {
	/** @type {any[]} */
	const asked = [];
	return {
		asked,
		/** @param {string} asset @param {string} date @param {any} [options] */
		async rate(asset, date, options) {
			asked.push([asset, date, options ?? null]);
			if (asset === 'USD') return { rate: '0.85', source: 'ecb', at: '2026-12-31T00:00:00Z' };
			return { rate: '3.21', source: 'kraken', at: '2026-12-31T22:45:00Z', precision: 'time' };
		}
	};
}

describe('closing rates through the bridge', () => {
	it('asks the market at the cut-off minute and values a stablecoin at 1 USD', async () => {
		const c = client();
		const r = await fetchClosingRates({
			client: c,
			paused: false,
			assets: ['FIL', 'USDC'],
			cutoff
		});
		expect(c.asked).toEqual([
			['FIL', '2026-12-31', { at: '2026-12-31T22:59:00.000Z', prefer: 'kraken' }],
			['USD', '2026-12-31', null]
		]);
		expect(r.FIL).toMatchObject({ rate: '3.21', basis: 'market', source: 'kraken' });
		expect(r.USDC).toMatchObject({ rate: '0.85', basis: 'peg', source: 'ecb' });
	});

	it('asks nobody while the network is paused; a rate set by hand still stands', async () => {
		const c = client();
		const r = await fetchClosingRates({
			client: c,
			paused: true,
			assets: ['FIL', 'USDC'],
			cutoff,
			manual: { FIL: { rate: '3', reason: 'made-up figure' } }
		});
		expect(c.asked).toEqual([]);
		expect(r.FIL).toMatchObject({ rate: '3', basis: 'manual', reason: 'made-up figure' });
		expect(r.USDC).toEqual({ error: 'paused' });
	});

	it('without a bridge, says so', async () => {
		const r = await fetchClosingRates({ client: null, paused: false, assets: ['FIL'], cutoff });
		expect(r.FIL).toEqual({ error: 'no-bridge' });
	});

	it('a token known by its contract is asked by its contract', () => {
		expect(
			tokensOf([
				{
					kind: 'wallet',
					source: 'base',
					asset: 'XYZ',
					tokenContract: '0x00000000000000000000000000000000000000AB'
				},
				{ kind: 'wallet', source: 'base', asset: 'ETH' }
			])
		).toEqual({ XYZ: { contract: '0x00000000000000000000000000000000000000ab', chain: 'base' } });
	});
});
