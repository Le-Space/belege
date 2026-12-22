// SPDX-License-Identifier: AGPL-3.0-or-later
// The MIT list of known contracts: one format, a source and a date per entry,
// EVM addresses in lower case, no address twice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { CONTRACT_KINDS, KNOWN_CONTRACT_LISTS, knownContract } from '../src/known-contracts.js';

const DIR = new URL('../known-contracts/', import.meta.url);

test('every list is loaded, and is under MIT', async () => {
	const files = (await readdir(DIR)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
	assert.deepEqual(files.sort(), Object.keys(KNOWN_CONTRACT_LISTS).sort());
	assert.match(await readFile(new URL('LICENSE', DIR), 'utf8'), /^MIT License/);
});

test('each entry has its fields, a source of its own and a date; no address twice', () => {
	for (const [chain, list] of Object.entries(KNOWN_CONTRACT_LISTS)) {
		assert.equal(list.chain, chain);
		const seen = new Set();
		for (const c of list.contracts) {
			const at = `${chain} ${c.address}`;
			assert.deepEqual(
				Object.keys(c).sort(),
				['address', 'checked', 'kind', 'name', 'project', 'source'],
				at
			);
			assert.ok(CONTRACT_KINDS.includes(c.kind), at);
			assert.ok(c.name.trim(), at);
			assert.match(c.project, /^https:\/\//, at);
			assert.ok(c.source.length > 10 && !/etherscan|basescan|nearblocks|label/i.test(c.source), at);
			assert.match(c.checked, /^\d{4}-\d{2}-\d{2}$/, at);
			if (c.address.startsWith('0x')) assert.match(c.address, /^0x[0-9a-f]{40}$/, at);
			if (chain === 'near') assert.equal(c.address, c.address.toLowerCase(), at);
			assert.ok(!seen.has(c.address), `${at} twice`);
			seen.add(c.address);
		}
	}
});

test('knownContract finds an address however it is written, on mainnet only', () => {
	const weth = '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2';
	assert.equal(knownContract('ethereum', weth)?.kind, 'wrap');
	assert.equal(knownContract('ethereum', weth, 'sepolia'), null);
	assert.equal(knownContract('ethereum', '0x00000000000000000000000000000000000000c1'), null);
	assert.equal(knownContract('solana', weth), null);
	assert.equal(knownContract('near', 'WRAP.near')?.name, 'wNEAR');
});
