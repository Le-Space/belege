// SPDX-License-Identifier: AGPL-3.0-or-later
// What the README says about the package: only ./x402 needs Node, and every host it can contact is named.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (/** @type {string} */ path) => readFile(new URL(path, root), 'utf8');
const sources = (await readdir(new URL('src/', root), { recursive: true }))
	.filter((f) => f.endsWith('.js'))
	.sort();
/** A file's code without its comments: a URL in a comment is a reference, not a host. */
const codeOf = async (/** @type {string} */ f) =>
	(await read(`src/${f}`)).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

test('outside src/x402 nothing needs Node, and nothing there is imported from the rest', async () => {
	const portable = sources.filter((f) => !f.startsWith('x402/'));
	assert.ok(portable.length >= 12 && portable.length < sources.length);
	for (const f of portable) {
		const code = await codeOf(f);
		assert.doesNotMatch(code, /['"]node:|\bBuffer\b|\bprocess\./, f);
		assert.doesNotMatch(code, /(?:from|import\()\s*['"][^'"]*(?:x402|viem)/, f);
	}
});

test('every host in the code is named in the README, and every export exists', async () => {
	const readme = await read('README.md');
	const hosts = new Set();
	for (const f of sources)
		for (const [, host] of (await codeOf(f)).matchAll(
			/(?:https?|wss):\/\/([a-z0-9][a-z0-9.-]*\.[a-z]+)/g
		))
			hosts.add(host);
	assert.ok(hosts.size >= 8, [...hosts].join(' '));
	for (const host of hosts) assert.ok(readme.includes(host), `${host} is not in the README`);
	const { exports } = JSON.parse(await read('package.json'));
	for (const [name, path] of Object.entries(exports)) {
		assert.ok(Object.keys(await import(new URL(path, root).href)).length, name);
		assert.ok(readme.includes(`@le-space/pay${name.slice(1)}`), `${name} is not in the README`);
	}
});
