#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The launcher, as it runs at Le Space. Configuration from the environment:
//
//   LAUNCHER_PORT              default 8790
//   LAUNCHER_HOST              default 127.0.0.1 (the reverse proxy is in front); in a container
//                              0.0.0.0, with the port published to the proxy's network only
//   LAUNCHER_ORIGINS           browser origins, comma-separated (default the hosted app and localhost:5173)
//   NEAR_RPC_URL               default https://rpc.testnet.fastnear.com
//   BRIDGE_CONTRACT_ID         the contract (bridge/tee/near-contract)
//   LAUNCHER_ACCOUNT_ID        the launcher's NEAR account (named a launcher in the contract)
//   LAUNCHER_NEAR_KEY_FILE     its key, a near-cli credentials file (default ~/.near-credentials/<network>/<id>.json)
//   PHALA_API_KEY              or the macOS keychain, service "phala"
//   BRIDGE_IMAGE               the released bridge image, pinned: ghcr.io/…@sha256:…
//   LAUNCHER_PUBLIC_URL        where the VM sends its quote (default https://bridge-launcher.le-space.de);
//                              part of the compose, so another URL is another hash to approve
//   LAUNCHER_QUOTE_DIR         a test run: keep each quote the VMs hand in (public data), to
//                              read the measurements the contract is to approve from it
//
//   Limits. On testnet Le Space pays every VM and anyone with a little testnet NEAR can ask,
//   so these are on there by default:
//   LAUNCHER_MAX_VMS           VMs at once (testnet default 2)
//   LAUNCHER_MAX_VM_HOURS_DAY  VM hours per UTC day, all books together (testnet default 6)
//   LAUNCHER_MAX_RUN_MINUTES   a VM is deleted after this long (testnet default 60)
//   On mainnet a start costs the books' Credits. Until the launcher reads them, it starts only
//   for the books in LAUNCHER_ALLOW_BOOKS (NEAR accounts, comma-separated) and refuses every
//   other start ("no credits"); the limits apply there too where they are set.
//
// Secrets are read, never printed.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { createLauncher } from './launcher.js';
import { nearClient } from './near.js';
import { phalaClient, vmName } from './phala.js';
import { launcherServer } from './server.js';
import { provisionBody } from '../../dstack/provision.mjs';

const env = process.env;
const need = (/** @type {string} */ name) => {
	if (!env[name]) {
		console.error(`[launcher] set ${name}`);
		process.exit(2);
	}
	return /** @type {string} */ (env[name]);
};

const rpcUrl = env.NEAR_RPC_URL || 'https://rpc.testnet.fastnear.com';
const network = rpcUrl.includes('testnet') ? 'testnet' : 'mainnet';
const contractId = need('BRIDGE_CONTRACT_ID');
const accountId = need('LAUNCHER_ACCOUNT_ID');
const image = need('BRIDGE_IMAGE');
const keyFile =
	env.LAUNCHER_NEAR_KEY_FILE || join(homedir(), '.near-credentials', network, `${accountId}.json`);
const secretKey = JSON.parse(readFileSync(keyFile, 'utf8')).private_key;

let phalaKey = env.PHALA_API_KEY ?? '';
if (!phalaKey) {
	try {
		phalaKey = execFileSync('security', ['find-generic-password', '-s', 'phala', '-w'], {
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore']
		}).trim();
	} catch {
		// none
	}
}

/** @param {string} name @param {number | undefined} fallback */
const number = (name, fallback) => {
	if (!env[name]) return fallback;
	const n = Number(env[name]);
	if (!(n > 0)) {
		console.error(`[launcher] ${name} is a positive number`);
		process.exit(2);
	}
	return n;
};
const testnet = network === 'testnet';
const maxVms = number('LAUNCHER_MAX_VMS', testnet ? 2 : undefined);
const maxHours = number('LAUNCHER_MAX_VM_HOURS_DAY', testnet ? 6 : undefined);
const maxMinutes = number('LAUNCHER_MAX_RUN_MINUTES', testnet ? 60 : undefined);
const limits =
	maxVms || maxHours || maxMinutes
		? {
				maxVms: maxVms ?? Infinity,
				maxDayMs: (maxHours ?? Infinity) * 3_600_000,
				maxRunMs: (maxMinutes ?? Infinity) * 60_000
			}
		: undefined;
const allowed = new Set(
	(env.LAUNCHER_ALLOW_BOOKS ?? '')
		.split(',')
		.map((b) => b.trim())
		.filter(Boolean)
);
/** Testnet: every books (within the limits). Mainnet: only the allowed ones, until Credits are read. */
const mayStart = testnet
	? async () => true
	: async (/** @type {string} */ books) => allowed.has(books);

const near = nearClient({ rpcUrl, contractId, accountId, secretKey });
// One Phala key may serve a testnet and a mainnet launcher: the VM names carry the network,
// and each launcher lists, counts and deletes its own only (phala.js, vmName).
const phala = phalaClient({ apiKey: phalaKey, network });
const launcher = createLauncher({
	near,
	phala,
	mayStart,
	limits,
	// Only while an image from before the fetch key is still released.
	legacyFetch: env.LAUNCHER_LEGACY_SECRETS_FETCH === '1',
	// One VM name per books, without the account in it: Phala sees a hash, not the books' name.
	provisionBody: (books) =>
		provisionBody(image, {
			name: vmName(network, createHash('sha256').update(books).digest('hex')),
			launcherUrl: env.LAUNCHER_PUBLIC_URL || undefined
		})
});

if (env.LAUNCHER_QUOTE_DIR) {
	const quote = launcher.quote;
	launcher.quote = async (body) => {
		const file = join(env.LAUNCHER_QUOTE_DIR ?? '', `quote-${Date.now()}.json`);
		writeFileSync(file, JSON.stringify(body));
		console.error(`[launcher] quote kept in ${file}`);
		return quote(body);
	};
}

const origins = (env.LAUNCHER_ORIGINS || 'https://belege.le-space.de,http://localhost:5173').split(
	','
);
const port = Number(env.LAUNCHER_PORT || 8790);
const host = env.LAUNCHER_HOST || '127.0.0.1';
launcherServer(launcher, { origins }).listen(port, host, () =>
	console.error(
		`[launcher] on ${host}:${port}, ${network}, contract ${contractId}, as ${accountId}` +
			(limits
				? `, limits ${maxVms ?? '∞'} VMs, ${maxHours ?? '∞'} h a day, ${maxMinutes ?? '∞'} min each`
				: '') +
			(testnet ? '' : `, ${allowed.size} books allowed`)
	)
);

// The bridges' VMs still on Phala from before a restart: counted and stopped as theirs.
await launcher.recover().catch((e) => console.error(`[launcher] recover: ${e.message}`));

const tick = () =>
	launcher
		.tick()
		.catch((e) => console.error(`[launcher] tick: ${e.message}`))
		.finally(() => setTimeout(tick, 5_000));
tick();
