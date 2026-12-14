// node --test scripts/check-related-origins.test.mjs – runs in unit.yml.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
	EXPECTED_ORIGINS,
	problemWithBuild,
	problemWithServed,
	problemWithText
} from './check-related-origins.mjs';

const GOOD = '{"origins":["https://rechnung.le-space.de"]}\n';

test('the file in app/static names exactly the expected origins', () => {
	const text = readFileSync(
		fileURLToPath(new URL('../app/static/.well-known/webauthn', import.meta.url)),
		'utf8'
	);
	assert.equal(problemWithText(text), null);
	assert.deepEqual(JSON.parse(text).origins, EXPECTED_ORIGINS);
});

test('the text: one more origin, one fewer, or no JSON is refused', () => {
	assert.equal(problemWithText(GOOD), null);
	assert.match(
		problemWithText('{"origins":["https://rechnung.le-space.de","https://example.com"]}') ?? '',
		/expected/
	);
	assert.match(problemWithText('{"origins":[]}') ?? '', /expected/);
	assert.match(problemWithText('{"origins":"https://rechnung.le-space.de"}') ?? '', /list/);
	assert.match(problemWithText('<!doctype html>') ?? '', /not JSON/);
});

test('the build: present and right, or named as missing', () => {
	const dir = mkdtempSync(join(tmpdir(), 'belege-ror-'));
	assert.match(problemWithBuild(dir) ?? '', /missing/);
	mkdirSync(join(dir, '.well-known'));
	writeFileSync(join(dir, '.well-known', 'webauthn'), GOOD);
	assert.equal(problemWithBuild(dir), null);
});

/** @param {number} status @param {string} type @param {string} body */
const answer = (status, type, body) => async () =>
	new Response(body, { status, headers: type ? { 'content-type': type } : {} });

test('served: 200 and application/json pass; what a browser refuses fails', async () => {
	/** @type {any[]} */
	const asked = [];
	const ok = await problemWithServed('https://belege.example.com', async (url, init) => {
		asked.push([String(url), init]);
		return answer(200, 'application/json', GOOD)();
	});
	assert.equal(ok, null);
	assert.deepEqual(asked, [
		['https://belege.example.com/.well-known/webauthn', { redirect: 'manual', credentials: 'omit' }]
	]);
	assert.equal(
		await problemWithServed('https://x', answer(200, 'application/json; charset=utf-8', GOOD)),
		null
	);
	assert.match(
		(await problemWithServed('https://x', answer(200, 'text/plain; charset=utf-8', GOOD))) ?? '',
		/text\/plain/
	);
	assert.match((await problemWithServed('https://x', answer(301, '', ''))) ?? '', /status 301/);
	assert.match(
		(await problemWithServed('https://x', answer(404, 'text/html', '<html>'))) ?? '',
		/status 404/
	);
	assert.match(
		(await problemWithServed('https://x', async () => {
			throw new Error('offline');
		})) ?? '',
		/offline/
	);
});

test('served: a path gateway is asked under its path', async () => {
	/** @type {string[]} */
	const asked = [];
	const ok = await problemWithServed('https://ipfs.example.com/ipfs/bafyexample', async (url) => {
		asked.push(String(url));
		return answer(200, 'application/json', GOOD)();
	});
	assert.equal(ok, null);
	assert.deepEqual(asked, ['https://ipfs.example.com/ipfs/bafyexample/.well-known/webauthn']);
});
