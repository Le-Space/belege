#!/usr/bin/env node
// Load the ECB's whole history of reference rates into the bridge's rate
// cache (#1106), so the ECB is hardly asked for a past day afterwards:
//
//   pnpm seed:rates                       # every ECB currency, from 1999
//   pnpm seed:rates -- USD CHF            # these only
//   pnpm seed:rates -- --config <path>    # the cache next to another bridge.json
//
// Only when run by hand – the bridge never does it by itself. It asks
// data-api.ecb.europa.eu (the host the bridge asks for every ECB rate) once per
// currency, and nothing else. The cache is `rates-cache.json` next to the
// config; restart the bridge afterwards so it reads the seeded days.

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ECB_CURRENCIES, createRateService } from '@le-space/rates';
import { createFileRateStore } from '@le-space/rates/rate-store-file';

import { defaultConfigPath, rateCachePath } from './config.js';

/**
 * @param {object} options
 * @param {string} options.configPath
 * @param {string[]} [options.currencies] default: every ECB currency
 * @param {typeof fetch} [options.fetch]
 * @param {() => Date} [options.now]
 * @param {(line: string) => void} [options.print]
 * @returns {Promise<number>} the exit code: 0 when every currency was read
 */
export async function runRateSeed({
	configPath,
	currencies = [...ECB_CURRENCIES],
	fetch: f = fetch,
	now = () => new Date(),
	print = (line) => console.log(line)
}) {
	const unknown = currencies.filter((c) => !ECB_CURRENCIES.includes(c));
	if (unknown.length) {
		print(
			`No ECB reference rate for ${unknown.join(', ')}. ECB currencies: ${ECB_CURRENCIES.join(' ')}`
		);
		return 1;
	}
	const file = rateCachePath(configPath);
	const store = createFileRateStore(file, { now, log: print });
	const rates = createRateService({ fetch: f, now, store });
	print(`Reading the ECB's reference rates from data-api.ecb.europa.eu into ${file} …`);
	const read = await rates.seedEcb({
		currencies,
		progress: (currency, days, error) =>
			print(
				days === null
					? `  ${currency}: not read (${error ?? 'no series'})`
					: `  ${currency}: ${days} days`
			)
	});
	await store.flush();
	const missing = Object.entries(read).filter(([, days]) => days === null);
	print(
		missing.length
			? `Done, without ${missing.map(([c]) => c).join(', ')}: run it again for those later.`
			: 'Done. Restart the bridge so it reads them.'
	);
	return missing.length ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	const args = process.argv.slice(2);
	const at = args.indexOf('--config');
	const configPath = resolve(at > -1 ? (args[at + 1] ?? '') : defaultConfigPath());
	const currencies = args.filter((a, i) => /^[A-Z]{3}$/.test(a) && i !== at + 1);
	process.exit(
		await runRateSeed({
			configPath,
			...(currencies.length ? { currencies } : {})
		})
	);
}
