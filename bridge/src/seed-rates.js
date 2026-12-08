#!/usr/bin/env node
// Load the ECB's whole history of reference rates into the bridge's rate
// cache (#1106), so the ECB is hardly asked for a past day afterwards:
//
//   pnpm seed:rates                       # USD, CHF and GBP, from 1999
//   pnpm seed:rates -- JPY SEK            # these instead (any ECB currency)
//   pnpm seed:rates -- --config <path>    # the cache next to another bridge.json
//
// Only when run by hand – the bridge never does it by itself. It asks
// data-api.ecb.europa.eu (the host the bridge asks for every ECB rate) and
// nothing else: per currency in spans of five years, one request at a time
// (the ECB refuses the whole history at once and answers slowly). Each span
// read is written at once; run it again after an interruption or an ECB
// outage and it goes on with the spans still missing. The cache is
// `rates-cache.json` next to the config; restart the bridge afterwards so it
// reads the seeded days.

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ECB_CURRENCIES, createRateService } from '@le-space/rates';

/** What a seed loads unless told otherwise: the currencies bookings mostly
 * come in besides the euro. Every other rate fills the cache when it is first
 * asked for. */
export const SEED_CURRENCIES = ['USD', 'CHF', 'GBP'];
import { createFileRateStore } from '@le-space/rates/rate-store-file';

import { defaultConfigPath, rateCachePath } from './config.js';

/**
 * @param {object} options
 * @param {string} options.configPath
 * @param {string[]} [options.currencies] default: SEED_CURRENCIES
 * @param {typeof fetch} [options.fetch]
 * @param {() => Date} [options.now]
 * @param {(line: string) => void} [options.print]
 * @param {(ms: number) => Promise<void>} [options.delay] the wait before a span is asked again
 * @returns {Promise<number>} the exit code: 0 when every currency was read
 */
export async function runRateSeed({
	configPath,
	currencies = [...SEED_CURRENCIES],
	fetch: f = fetch,
	now = () => new Date(),
	print = (line) => console.log(line),
	delay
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
	const rates = createRateService({ fetch: f, now, store, ...(delay ? { delay } : {}) });
	print(`Reading the ECB's reference rates from data-api.ecb.europa.eu into ${file} …`);
	print('(in spans of five years, one request at a time; a span can take a minute)');
	/** `1999–2003`, or a run of spans `1999–2013`. @param {[string, string][]} spans */
	const years = (spans) =>
		runs(spans)
			.map(([a, b]) => `${a.slice(0, 4)}–${b.slice(0, 4)}`)
			.join(', ');
	const read = await rates.seedEcb({
		currencies,
		onSpan: (currency, [a, b], days, error) =>
			print(
				days === null
					? `    ${currency} ${a.slice(0, 4)}–${b.slice(0, 4)}: not read (${error})`
					: `    ${currency} ${a.slice(0, 4)}–${b.slice(0, 4)}: ${days} days`
			),
		progress: (currency, days, error, spans) =>
			print(
				days === null
					? `  ${currency}: ${spans?.read.length ? `${years(spans.read)} read; ` : ''}${years(spans?.missing ?? [])} still missing${error ? ` (${error})` : ''}`
					: `  ${currency}: ${years(spans?.read ?? [])} read (${days} days)`
			)
	});
	await store.flush();
	const missing = Object.entries(read).filter(([, days]) => days === null);
	print(
		missing.length
			? `Done, without all of ${missing.map(([c]) => c).join(', ')}: run it again later – it goes on with the spans still missing.`
			: 'Done. Restart the bridge so it reads them.'
	);
	return missing.length ? 1 : 0;
}

/**
 * Spans next to each other as one: [1999, 2003] and [2004, 2008] → [1999, 2008].
 *
 * @param {[string, string][]} spans in order
 * @returns {[string, string][]}
 */
function runs(spans) {
	/** @type {[string, string][]} */
	const out = [];
	for (const [a, b] of spans) {
		const last = out.at(-1);
		const next = last
			? new Date(Date.parse(`${last[1]}T00:00:00Z`) + 86400_000).toISOString().slice(0, 10)
			: null;
		if (last && next === a) last[1] = b;
		else out.push([a, b]);
	}
	return out;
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
