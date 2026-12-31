#!/usr/bin/env node
// A Bitcoin wallet's extended public key in the keychain, read only:
//
//   pnpm setup:bitcoin
//
// Optional since #1203: the app takes a key per wallet itself and sends it with
// each sync. The one stored here serves a wallet taken over from the bridge.
//
// A zpub (native SegWit, bc1q…), a ypub (3…) or an xpub – the account's
// public key from the wallet app's settings or a hardware wallet's companion
// app. It can show every address and payment, but spend nothing. Wallets
// hand out an xpub for more than one address type, so for an xpub this asks
// which: bc1q… (p2wpkh) or 1… (p2pkh).
//
// It also asks for the look-ahead: after how many unused receive addresses in
// a row Belege stops looking. 20 is right for a wallet app; a service that
// gives every invoice an address of its own needs more, or a payment behind 20
// invoices paid by bank transfer is never seen. Run it again to change that:
// Enter keeps the stored key.
//
// It goes into the macOS keychain (service `belege-bridge`, account
// `bitcoin`, JSON `{ key, type }`, and `lookAhead` when it is not 20), and
// only there: the app knows the wallet by its fingerprint (`btc-` + 8 hex of
// the key alone), which this prints with the type.
// BITCOIN_XPUB from the repo's .env is offered instead, once.

import { fileURLToPath } from 'node:url';

import { systemKeychain } from './keychain.js';
import {
	deriveAddress,
	GAP_LIMIT,
	isLookAhead,
	keyFingerprint,
	MAX_LOOK_AHEAD,
	parseExtendedKey,
	parseStoredKey
} from '@le-space/chains/bitcoin';
import { ask, askHidden, closePrompts } from './prompt.js';
import { loadRepoEnv, yes } from './setup-secret.js';

const NAMES = {
	p2wpkh: 'bc1q… (native SegWit)',
	'p2sh-p2wpkh': '3… (SegWit in P2SH)',
	p2pkh: '1… (legacy)'
};

/**
 * After how many unused receive addresses in a row to stop looking; Enter
 * takes `before`.
 *
 * @param {{ ask: (q: string) => Promise<string>, print: (line: string) => void }} io
 * @param {number} before
 * @returns {Promise<number | null>} null after three answers that cannot be one
 */
async function askLookAhead(io, before) {
	io.print(
		'How many receive addresses in a row may be unused before Belege stops looking? 20 fits a wallet app. A service that gives every invoice an address of its own needs more, e.g. 100. Each one is a request on every sync, about a second at a public API.'
	);
	for (let tries = 0; tries < 3; tries++) {
		const answer = (await io.ask(`  ${GAP_LIMIT}–${MAX_LOOK_AHEAD} [${before}]: `)).trim();
		if (!answer) return before;
		const number = /^\d+$/.test(answer) ? Number(answer) : NaN;
		if (isLookAhead(number)) return number;
		io.print(`A whole number from ${GAP_LIMIT} to ${MAX_LOOK_AHEAD}, please.`);
	}
	return null;
}

/**
 * @param {object} deps
 * @param {{ ask: (q: string) => Promise<string>, askHidden: (q: string) => Promise<string>, print: (line: string) => void }} deps.io
 * @param {import('./keychain.js').Keychain} deps.keychain
 * @param {string} [deps.envValue] BITCOIN_XPUB from .env
 * @returns {Promise<string | null>} the fingerprint, or null when nothing was stored
 */
export async function runBitcoinSetup({ io, keychain, envValue }) {
	const stored = await keychain
		.read()
		.then((entry) => parseStoredKey(entry))
		.catch(() => null);
	let key = '';
	if (envValue) {
		if (yes((await io.ask('BITCOIN_XPUB found in .env. Use it? [Y/n]: ')) || 'y')) key = envValue;
	}
	if (!key) {
		key = await io.askHidden(
			stored
				? 'Bitcoin xpub, ypub or zpub (hidden; empty keeps the stored one): '
				: 'Bitcoin xpub, ypub or zpub (hidden): '
		);
	}
	key = key.trim();
	/** @type {string | undefined} */
	let type;
	if (!key && stored) {
		({ key, type } = stored);
	} else if (key.startsWith('xpub')) {
		io.print('An xpub is used for more than one kind of address. Which does your wallet show?');
		const answer = (await io.ask('  1) bc1q…  (native SegWit)   2) 1…  (legacy)  [1]: ')) || '1';
		type = answer.trim() === '2' ? 'p2pkh' : 'p2wpkh';
	}
	try {
		const parsed = parseExtendedKey(key, type);
		deriveAddress(parsed.account, parsed.type, 0, 0);
		type = parsed.type;
	} catch (/** @type {any} */ error) {
		io.print(`${error.message}. Nothing changed.`);
		return null;
	}
	// The same key keeps the look-ahead it has: Enter must not take it back to 20.
	const before = stored?.key === key ? stored.lookAhead : GAP_LIMIT;
	const lookAhead = await askLookAhead(io, before);
	if (lookAhead === null) {
		io.print('Nothing changed.');
		return null;
	}
	await keychain.write(
		JSON.stringify({ key, type, ...(lookAhead === GAP_LIMIT ? {} : { lookAhead }) })
	);
	const fingerprint = keyFingerprint(key);
	io.print('Stored in the keychain (service belege-bridge, account bitcoin).');
	io.print(
		`Addresses: ${NAMES[/** @type {keyof typeof NAMES} */ (type)]}. In the app the wallet shows as ${fingerprint}.`
	);
	io.print(`It stops looking after ${lookAhead} unused receive addresses in a row.`);
	io.print('Restart the bridge (pnpm bridge) to use it.');
	if (envValue && key === envValue.trim()) {
		io.print('You can now delete BITCOIN_XPUB from .env: the bridge reads only the keychain.');
	}
	return fingerprint;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	loadRepoEnv(new URL('../../.env', import.meta.url));
	try {
		const stored = await runBitcoinSetup({
			io: { ask, askHidden, print: (line) => console.log(line) },
			keychain: systemKeychain({ account: 'bitcoin' }),
			envValue: process.env.BITCOIN_XPUB
		});
		closePrompts();
		process.exit(stored ? 0 : 1);
	} catch (/** @type {any} */ error) {
		closePrompts();
		console.error(`Setup failed: ${error.message}`);
		process.exit(1);
	}
}
