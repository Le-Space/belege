#!/usr/bin/env node
// An optional Helius API key for own Solana wallets (@le-space/chains solana.js):
//
//   pnpm setup:helius
//
// Without a key, Solana wallets are read from the public RPC node
// (api.mainnet-beta.solana.com), which allows only a few calls a second
// from one IP address: a wallet with a long history takes minutes. With one,
// from Helius (mainnet.helius-rpc.com).
//
// 1. On dashboard.helius.dev create an API key (the free plan is enough).
// 2. Paste it into the hidden prompt. Enter keeps a stored key, `-` deletes it.
// 3. A test call (getSlot) says whether Helius answers. A key Helius refuses
//    is not stored.
//
// The key goes into the macOS keychain (service `belege-bridge`, account
// `helius`) and nowhere else: it is never printed, logged or read from a
// file. The bridge puts it into the URL of its requests to Helius only, and
// only for a wallet that names no endpoint of its own.

import { fileURLToPath } from 'node:url';

import { heliusRpc, isHeliusKey } from '@le-space/chains/solana';
import { systemKeychain } from './keychain.js';
import { ask, askHidden, closePrompts } from './prompt.js';
import { yes } from './setup-secret.js';

/** @typedef {'ok' | 'refused-key' | 'unreachable'} HeliusCheck */

/**
 * @param {object} deps
 * @param {{ ask: (q: string) => Promise<string>, askHidden: (q: string) => Promise<string>, print: (line: string) => void }} deps.io
 * @param {import('./keychain.js').Keychain} deps.keychain
 * @param {(key: string) => Promise<HeliusCheck>} [deps.check] the test call
 * @returns {Promise<boolean>} whether a key is stored afterwards
 */
export async function runHeliusSetup({ io, keychain, check = testCall }) {
	const stored = await keychain.read().then(
		() => true,
		() => false
	);
	io.print('A Helius API key reads own Solana wallets without the public node’s rate limit.');
	const answer = (
		await io.askHidden(
			stored
				? 'Helius API key (hidden; Enter keeps the stored one, "-" deletes it): '
				: 'Helius API key (hidden; Enter stores none): '
		)
	).trim();

	if (answer === '-') {
		if (!stored) {
			io.print('No Helius key is stored; nothing to delete.');
			return false;
		}
		if (!yes((await io.ask('Delete the stored Helius key? [y/N]: ')) || 'n')) {
			io.print('Keeping the one already in the keychain.');
			return true;
		}
		await keychain.remove?.();
		io.print('Deleted. Solana wallets are read from the public node again (restart not needed).');
		return false;
	}
	if (!answer) {
		io.print(stored ? 'Keeping the one already in the keychain.' : 'Nothing stored.');
		return stored;
	}
	if (!isHeliusKey(answer)) {
		io.print('That does not look like a Helius API key (a UUID); nothing changed.');
		return stored;
	}
	const result = await check(answer);
	if (result === 'refused-key') {
		io.print('Helius did not accept the key; nothing changed.');
		return stored;
	}
	await keychain.write(answer);
	io.print('Stored in the keychain (service belege-bridge, account helius).');
	io.print(
		result === 'ok'
			? '  Helius answers.'
			: '  Helius is not reachable right now; the key is kept and used from the next sync on.'
	);
	io.print('The bridge uses it from the next sync on; no restart needed.');
	return true;
}

/**
 * getSlot on Helius. Only the outcome comes back, never the answer's text.
 *
 * @param {string} key
 * @returns {Promise<HeliusCheck>}
 */
async function testCall(key) {
	try {
		const res = await fetch(heliusRpc(key), {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getSlot', params: [] }),
			signal: AbortSignal.timeout(15_000),
			redirect: 'error'
		});
		if (res.status === 401 || res.status === 403) return 'refused-key';
		const body = await res.json().catch(() => null);
		return Number.isSafeInteger(body?.result) ? 'ok' : 'unreachable';
	} catch {
		return 'unreachable';
	}
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	try {
		await runHeliusSetup({
			io: { ask, askHidden, print: (line) => console.log(line) },
			keychain: systemKeychain({ account: 'helius' })
		});
		closePrompts();
		process.exit(0);
	} catch (/** @type {any} */ error) {
		closePrompts();
		console.error(`Setup failed: ${error.message}`);
		process.exit(1);
	}
}
