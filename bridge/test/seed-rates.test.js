// `pnpm seed:rates` (#1106): the ECB's history into the rate cache next to
// the config, read by the next bridge without asking the ECB. The ECB is
// faked; the config directory is a temporary one.
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createRateService } from '@le-space/rates';
import { createFileRateStore } from '@le-space/rates/rate-store-file';

import { rateCachePath } from '../src/config.js';
import { runRateSeed } from '../src/seed-rates.js';

const NOW = () => new Date('2026-09-26T10:00:00Z');
const dir = await mkdtemp(join(tmpdir(), 'seed-rates-'));
after(() => rm(dir, { recursive: true, force: true }));

/** An ECB answer with the given days, units per euro. @param {Record<string, number>} days */
const ecb = (days) => {
	const dates = Object.keys(days);
	return {
		dataSets: [
			{
				series: {
					'0:0:0:0:0': { observations: Object.fromEntries(dates.map((d, i) => [i, [days[d]]])) }
				}
			}
		],
		structure: { dimensions: { observation: [{ values: dates.map((id) => ({ id })) }] } }
	};
};

describe('seed:rates', () => {
	test('fills rates-cache.json next to the config; the bridge then asks nobody', async () => {
		const configPath = join(dir, 'bridge.json');
		/** @type {string[]} */
		const asked = [];
		/** @type {string[]} */
		const printed = [];
		const code = await runRateSeed({
			configPath,
			currencies: ['USD'],
			now: NOW,
			print: (line) => printed.push(line),
			fetch: async (input) => {
				asked.push(String(input));
				return new Response(JSON.stringify(ecb({ '2026-09-24': 1.25, '2026-09-25': 1.2 })));
			}
		});
		assert.equal(code, 0);
		assert.equal(asked.length, 1);
		assert.equal(new URL(asked[0]).host, 'data-api.ecb.europa.eu');
		assert.equal(rateCachePath(configPath), join(dir, 'rates-cache.json'));
		const saved = JSON.parse(await readFile(join(dir, 'rates-cache.json'), 'utf8'));
		assert.equal(saved.ecb.USD.days['2026-09-24'], '1.25');

		const rates = createRateService({
			now: NOW,
			store: createFileRateStore(rateCachePath(configPath), { now: NOW }),
			fetch: async () => {
				throw new Error('no request expected');
			}
		});
		assert.equal((await rates.rate('USD', '2026-09-24')).rate, '0.8');
	});

	test('an unknown currency is refused before anything is asked', async () => {
		/** @type {string[]} */
		const printed = [];
		const code = await runRateSeed({
			configPath: join(dir, 'other.json'),
			currencies: ['RUB'],
			print: (line) => printed.push(line),
			fetch: async () => {
				throw new Error('no request expected');
			}
		});
		assert.equal(code, 1);
		assert.match(printed[0], /No ECB reference rate for RUB/);
	});
});
