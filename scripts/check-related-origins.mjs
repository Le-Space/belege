#!/usr/bin/env node
// The origins that may use Belege's passkeys (WebAuthn Related Origin
// Requests, #1100): `/.well-known/webauthn` of belege.le-space.de.
//
//   node scripts/check-related-origins.mjs build app/build
//   node scripts/check-related-origins.mjs served https://belege.le-space.de [tries]
//
// `build` reads the file in the built site: it is there, and it names exactly
// the expected origins – no more, because every origin listed may use the
// passkey that opens the books.
//
// `served` fetches it as a browser does before it lets another origin use the
// passkey: no credentials, no redirect, status 200, Content-Type
// application/json. Aleph's gateway gives a file without an extension its
// type by reading it, not by a setting of ours; this is where a change of that
// shows. A domain just linked to a new CID may serve the old one for a while,
// so it is asked again, `tries` times, 30 s apart.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Every origin that may use the passkeys of belege.le-space.de. */
export const EXPECTED_ORIGINS = ['https://rechnung.le-space.de'];

/** Where the file is, relative to the site's root. */
export const WELL_KNOWN_PATH = '.well-known/webauthn';

/**
 * What is wrong with the file's text, or null.
 *
 * @param {string} text
 * @param {string[]} [expected]
 * @returns {string | null}
 */
export function problemWithText(text, expected = EXPECTED_ORIGINS) {
	/** @type {any} */
	let parsed;
	try {
		parsed = JSON.parse(text);
	} catch {
		return 'not JSON';
	}
	const origins = parsed?.origins;
	if (!Array.isArray(origins) || !origins.every((o) => typeof o === 'string')) {
		return '"origins" is not a list of strings';
	}
	const listed = [...origins].sort();
	const want = [...expected].sort();
	if (listed.length !== want.length || listed.some((o, i) => o !== want[i])) {
		return `origins ${JSON.stringify(origins)}, expected ${JSON.stringify(expected)}`;
	}
	return null;
}

/**
 * The file in a built site.
 *
 * @param {string} dir
 * @returns {string | null} what is wrong, or null
 */
export function problemWithBuild(dir) {
	let text;
	try {
		text = readFileSync(join(dir, WELL_KNOWN_PATH), 'utf8');
	} catch {
		return `${WELL_KNOWN_PATH} is missing`;
	}
	return problemWithText(text);
}

/**
 * The file as a site serves it.
 *
 * @param {string} site e.g. https://belege.le-space.de
 * @param {typeof fetch} [fetcher]
 * @returns {Promise<string | null>} what is wrong, or null
 */
export async function problemWithServed(site, fetcher = fetch) {
	const url = new URL(`/${WELL_KNOWN_PATH}`, site);
	let response;
	try {
		response = await fetcher(url, { redirect: 'manual', credentials: 'omit' });
	} catch (error) {
		return `fetch failed: ${error instanceof Error ? error.message : String(error)}`;
	}
	if (response.status !== 200) return `status ${response.status}, expected 200 (no redirect)`;
	const type = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
	if (type !== 'application/json') return `Content-Type "${type}", expected application/json`;
	return problemWithText(await response.text());
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [mode, target, triesArg] = process.argv.slice(2);
	if (mode === 'build' && target) {
		const problem = problemWithBuild(target);
		if (problem) {
			console.error(`${target}: ${problem}`);
			process.exit(1);
		}
		console.log(`${target}: ${WELL_KNOWN_PATH} names ${EXPECTED_ORIGINS.join(', ')}.`);
	} else if (mode === 'served' && target) {
		const tries = Math.max(1, Number(triesArg) || 1);
		let problem = null;
		for (let i = 1; i <= tries; i++) {
			problem = await problemWithServed(target);
			if (!problem) break;
			console.error(`${target} (try ${i} of ${tries}): ${problem}`);
			if (i < tries) await new Promise((r) => setTimeout(r, 30_000));
		}
		if (problem) process.exit(1);
		console.log(
			`${target}/${WELL_KNOWN_PATH}: 200, application/json, ${EXPECTED_ORIGINS.join(', ')}.`
		);
	} else {
		console.error(
			'usage: node scripts/check-related-origins.mjs build <dir> | served <https://site> [tries]'
		);
		process.exit(2);
	}
}
