// node --test scripts/check-chunk-count.test.mjs – runs in unit.yml.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CHUNKS, PRELOADS, checkChunks, scriptsNamed } from './check-chunk-count.mjs';

const SCRIPT = fileURLToPath(new URL('./check-chunk-count.mjs', import.meta.url));

/**
 * @param {number} preloads modulepreload links on the start page
 * @param {number} chunks files in _app/immutable/chunks
 * @returns {string} a built site
 */
function site(preloads, chunks) {
	const dir = mkdtempSync(join(tmpdir(), 'belege-chunk-check-'));
	mkdirSync(join(dir, '_app/immutable/chunks'), { recursive: true });
	mkdirSync(join(dir, '_app/immutable/entry'), { recursive: true });
	for (let i = 0; i < chunks; i++) {
		writeFileSync(join(dir, `_app/immutable/chunks/c${i}.js`), 'export{};');
	}
	const links = Array.from(
		{ length: preloads },
		(_, i) => `<link rel="modulepreload" href="./_app/immutable/chunks/c${i}.js">`
	);
	writeFileSync(
		join(dir, 'index.html'),
		`<!doctype html><head>${links.join('\n')}</head><script>import("./_app/immutable/entry/start.x.js")</script>`
	);
	return dir;
}

test('a page names each script once, however often it appears', () => {
	assert.equal(
		scriptsNamed(
			'<link rel="modulepreload" href="./_app/immutable/entry/start.a.js">' +
				'<script>import("./_app/immutable/entry/start.a.js");import("./_app/immutable/chunks/b.js")</script>'
		),
		2
	);
});

test('a build like the fixed one passes', () => {
	const run = spawnSync('node', [SCRIPT, site(21, 170)], { encoding: 'utf8' });
	assert.equal(run.status, 0, run.stderr);
	assert.match(run.stdout, /at most 22 scripts on a page \(index\.html/);
});

test('the start page of the regression (197 preloads) fails', () => {
	const dir = site(196, 170);
	assert.equal(checkChunks(dir).findings.length, 1);
	const run = spawnSync('node', [SCRIPT, dir], { encoding: 'utf8' });
	assert.equal(run.status, 1);
	assert.match(run.stderr, /index\.html: names 197 scripts \(at most 40\)/);
});

test('too many chunks fail, even with few preloads', () => {
	const run = spawnSync('node', [SCRIPT, site(10, CHUNKS + 1)], {
		encoding: 'utf8'
	});
	assert.equal(run.status, 1);
	assert.match(run.stderr, /_app\/immutable\/chunks: \d+ scripts/);
});

test('exactly at the limits passes', () => {
	assert.deepEqual(checkChunks(site(PRELOADS - 1, CHUNKS)).findings, []);
});

test('a directory that is no build does not pass', () => {
	const dir = mkdtempSync(join(tmpdir(), 'belege-chunk-check-'));
	const run = spawnSync('node', [SCRIPT, dir], { encoding: 'utf8' });
	assert.equal(run.status, 2);
});
