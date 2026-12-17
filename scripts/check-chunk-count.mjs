#!/usr/bin/env node
// A first visit asks for a few dozen scripts, not hundreds.
//
//   node scripts/check-chunk-count.mjs app/build
//
// With SvelteKit 3 and Vite 8 (Rolldown) the start page preloaded 197 modules
// at once: Rolldown cut the root layout's imports into ~180 chunks, and the
// IPFS gateway answered the burst with HTTP 429, so a fresh browser did not
// boot. app/vite.config.js keeps that graph in one chunk ("boot"). This check
// fails when a page of the build names more scripts than PRELOADS, or when
// _app/immutable/chunks holds more files than CHUNKS – both well above what
// the build makes now (22 on the start page, 170 chunks), well below the
// regression (197, ~350).
//
// Runs next to check-production-build.mjs: in unit.yml after the build, in
// e2e.yml on the build the production spec tested, and in deploy.yml on the
// very directory that is published.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The most scripts one page may name (modulepreload links and imports). */
export const PRELOADS = 40;
/** The most files in _app/immutable/chunks. */
export const CHUNKS = 260;

/** @param {string} dir @returns {string[]} */
function filesIn(dir) {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? filesIn(path) : [path];
	});
}

/** @param {string} html @returns {number} the distinct scripts under _app/ a page names */
export function scriptsNamed(html) {
	return new Set(Array.from(html.matchAll(/_app\/immutable\/[^"'`\s)]+\.js/g), ([m]) => m)).size;
}

/**
 * @param {string} dir the built site
 * @param {{ preloads?: number, chunks?: number }} [limits]
 * @returns {{ pages: { file: string, scripts: number }[], chunks: number, findings: string[] }}
 */
export function checkChunks(dir, { preloads = PRELOADS, chunks: maxChunks = CHUNKS } = {}) {
	const pages = filesIn(dir)
		.filter((file) => file.endsWith('.html'))
		.map((file) => ({
			file: relative(dir, file),
			scripts: scriptsNamed(readFileSync(file, 'utf8'))
		}));
	const chunkDir = join(dir, '_app/immutable/chunks');
	const chunks = existsSync(chunkDir)
		? readdirSync(chunkDir).filter((f) => f.endsWith('.js')).length
		: 0;
	const findings = [];
	for (const page of pages) {
		if (page.scripts > preloads) {
			findings.push(`${page.file}: names ${page.scripts} scripts (at most ${preloads})`);
		}
	}
	if (chunks > maxChunks) {
		findings.push(`_app/immutable/chunks: ${chunks} scripts (at most ${maxChunks})`);
	}
	return { pages, chunks, findings };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const dir = process.argv[2];
	if (!dir) {
		console.error('usage: node scripts/check-chunk-count.mjs <build directory>');
		process.exit(2);
	}
	const { pages, chunks, findings } = checkChunks(dir);
	// An empty or wrong directory must not pass for a small build.
	if (chunks === 0 || !pages.some((p) => p.scripts > 0)) {
		console.error(`${dir}: no chunk or no page with scripts – is this the built site?`);
		process.exit(2);
	}
	for (const f of findings) console.error(f);
	if (findings.length) {
		console.error(
			`\n${dir}: too many scripts on first load. Rolldown split the boot graph again? See bootChunk() in app/vite.config.js.`
		);
		process.exit(1);
	}
	const most = pages.reduce((a, b) => (b.scripts > a.scripts ? b : a));
	console.log(
		`${dir}: at most ${most.scripts} scripts on a page (${most.file}, limit ${PRELOADS}), ${chunks} chunks (limit ${CHUNKS}).`
	);
}
