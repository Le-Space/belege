#!/usr/bin/env node
// Start the bridge.
//
//   pnpm --filter @belege/bridge start            # prints a pairing code until one client is paired
//   pnpm --filter @belege/bridge start -- --pair  # a new code, to pair another browser
//
//   pnpm --filter @belege/bridge start -- --list-pairings | --revoke <n> | --revoke-all
//                                                  # manage paired devices, then exit (pairings.js)
//
// Options: --config <path> (default ~/.config/belege/bridge.json or
// $BELEGE_BRIDGE_CONFIG), --port <n>.
//
// --test-mode is for the E2E suite: the secrets come from environment
// variables instead of the keychain ($BELEGE_BRIDGE_TEST_PASSWORD for Hibiscus,
// $BELEGE_BRIDGE_TEST_IMAP_PASSWORD, $BELEGE_BRIDGE_TEST_LLM_KEY,
// $BELEGE_BRIDGE_TEST_PORTAL_PASSWORD, $BELEGE_BRIDGE_TEST_KRAKEN_KEY as the
// keychain's JSON, $BELEGE_BRIDGE_TEST_COINGECKO_KEY,
// $BELEGE_BRIDGE_TEST_BLOCKSCOUT_KEY (sent only to the fake at
// $BELEGE_BRIDGE_TEST_FILECOINPAY_URL), $BELEGE_BRIDGE_TEST_ALCHEMY_KEY, $BELEGE_BRIDGE_TEST_ENABLEBANKING_KEY as the
// key to the sealed Enable Banking file; the macOS keychain is never read), an
// Alchemy key is sent only to a fake Alchemy at $BELEGE_BRIDGE_TEST_ALCHEMY_URL
// (http://127.0.0.1:<port>, asked as `<url>/<network>/v2/<key>`; a key
// without it is refused), exchange rates come from
// $BELEGE_BRIDGE_TEST_FIXED_RATES (JSON, EUR per unit by symbol, or
// { rate, usdRate?, source, at, timeRate?, timeSource?, timeRef? }, `timeRate` the
// price at any moment asked with `at`) when it is
// set, a wallet may name a chain
// node on http://127.0.0.1, portal browsers never open a window,
// the portal password dialog never opens either (it answers
// $BELEGE_BRIDGE_TEST_PORTAL_DIALOG, or is cancelled without it), and it
// refuses to run on the real config file.

import { dirname, resolve } from 'node:path';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { startBridge } from './index.js';
import { defaultConfigPath, loadConfig, saveConfig } from './config.js';
import {
	DEFAULT_QUESTION,
	keepCloud,
	needsDefaultQuestion,
	switchToLocal
} from './llm/default-choice.js';
import { ask, closePrompts } from './prompt.js';
import { yes } from './setup-secret.js';
import { memoryKeychain, unlockedKeychain } from './keychain.js';
import { managePairings } from './pairings.js';

const args = process.argv.slice(2);
/** @param {string} name */
const value = (name) => {
	const i = args.indexOf(name);
	return i > -1 ? args[i + 1] : undefined;
};

const testMode = args.includes('--test-mode');
const hosted = args.includes('--hosted');
if (hosted && testMode) {
	console.error('--hosted and --test-mode exclude each other.');
	process.exit(1);
}
const configPath = resolve(value('--config') ?? defaultConfigPath());
const port = value('--port') ? Number(value('--port')) : undefined;

const pairingAction = args.includes('--list-pairings')
	? 'list'
	: args.includes('--revoke-all')
		? 'revoke-all'
		: args.includes('--revoke')
			? 'revoke'
			: null;
if (pairingAction) {
	process.exit(
		await managePairings({
			configPath,
			action: pairingAction,
			index: Number(value('--revoke'))
		})
	);
}

let keychain;
let mailKeychain;
let llmKeychain;
let krakenKeychain;
let paperlessKeychain;
let enablebankingKeychain;
let coingeckoKeychain;
let bitcoinKeychain;
/** @type {number | undefined} between Esplora requests; tests read a fake one, without a pause */
let bitcoinPauseMs;
let alchemyKeychain;
let heliusKeychain;
/** @type {((network: string) => string) | undefined} */
let alchemyBaseUrl;
/** @type {Record<string, string> | null} */
let blockscoutKeychain;
/** @type {{ index: string, filfox: string, blockscout: string, keyedApi: string, keyedRpc: string } | undefined} tests: a fake on 127.0.0.1 */
let filecoinPayFake;
/** @type {string | undefined} tests: a fake Aleph API on 127.0.0.1 */
let alephApi;
let alephBackupKeychain;
/** @type {string | undefined} tests: the fake's IPFS host, where the app uploads a backup */
let alephIngestUrl;
let fixedRates = null;
/** @type {import('./keychain.js').Keychain | undefined} */
let bridgeAuthKeychain;
/** @type {((id: string) => import('./keychain.js').Keychain) | undefined} */
let portalKeychain;
/** @type {import('./portals/credentials.js').AskPassword | undefined} */
let portalPasswordDialog;
if (testMode) {
	if (configPath === join(homedir(), '.config', 'belege', 'bridge.json')) {
		console.error(
			'--test-mode refuses the real config file; pass --config or BELEGE_BRIDGE_CONFIG.'
		);
		process.exit(1);
	}
	console.error('[bridge] TEST MODE: secrets from BELEGE_BRIDGE_TEST_*, not the keychain.');
	keychain = memoryKeychain(process.env.BELEGE_BRIDGE_TEST_PASSWORD ?? null);
	mailKeychain = memoryKeychain(process.env.BELEGE_BRIDGE_TEST_IMAP_PASSWORD ?? null, 'imap');
	llmKeychain = memoryKeychain(process.env.BELEGE_BRIDGE_TEST_LLM_KEY ?? null, 'llm');
	const portalPassword = memoryKeychain(process.env.BELEGE_BRIDGE_TEST_PORTAL_PASSWORD ?? null);
	portalKeychain = () => portalPassword;
	portalPasswordDialog = async () => process.env.BELEGE_BRIDGE_TEST_PORTAL_DIALOG ?? null;
	krakenKeychain = memoryKeychain(process.env.BELEGE_BRIDGE_TEST_KRAKEN_KEY ?? null, 'kraken');
	paperlessKeychain = memoryKeychain(
		process.env.BELEGE_BRIDGE_TEST_PAPERLESS_TOKEN ?? null,
		'paperless'
	);
	enablebankingKeychain = memoryKeychain(
		process.env.BELEGE_BRIDGE_TEST_ENABLEBANKING_KEY ?? null,
		'enablebanking'
	);
	coingeckoKeychain = memoryKeychain(
		process.env.BELEGE_BRIDGE_TEST_COINGECKO_KEY ?? null,
		'coingecko'
	);
	bitcoinKeychain = memoryKeychain(process.env.BELEGE_BRIDGE_TEST_BITCOIN_KEY ?? null, 'bitcoin');
	bitcoinPauseMs = 0;
	alchemyKeychain = memoryKeychain(process.env.BELEGE_BRIDGE_TEST_ALCHEMY_KEY ?? null, 'alchemy');
	// No Helius key in tests: Solana is read from the wallet's own (fake) endpoint.
	heliusKeychain = memoryKeychain(null, 'helius');
	const fakeAlchemy = process.env.BELEGE_BRIDGE_TEST_ALCHEMY_URL;
	if (fakeAlchemy) {
		if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(fakeAlchemy)) {
			console.error('BELEGE_BRIDGE_TEST_ALCHEMY_URL must be http://127.0.0.1:<port>.');
			process.exit(1);
		}
		alchemyBaseUrl = (network) => `${fakeAlchemy}/${network}/v2`;
	} else if (process.env.BELEGE_BRIDGE_TEST_ALCHEMY_KEY) {
		console.error('BELEGE_BRIDGE_TEST_ALCHEMY_KEY needs BELEGE_BRIDGE_TEST_ALCHEMY_URL (a fake).');
		process.exit(1);
	}
	blockscoutKeychain = memoryKeychain(
		process.env.BELEGE_BRIDGE_TEST_BLOCKSCOUT_KEY ?? null,
		'blockscout'
	);
	const fakeFilecoinPay = process.env.BELEGE_BRIDGE_TEST_FILECOINPAY_URL;
	if (fakeFilecoinPay) {
		if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(fakeFilecoinPay)) {
			console.error('BELEGE_BRIDGE_TEST_FILECOINPAY_URL must be http://127.0.0.1:<port>.');
			process.exit(1);
		}
		filecoinPayFake = {
			index: `${fakeFilecoinPay}/index`,
			filfox: `${fakeFilecoinPay}/filfox`,
			blockscout: `${fakeFilecoinPay}/blockscout`,
			keyedApi: `${fakeFilecoinPay}/keyed/v2/api`,
			keyedRpc: `${fakeFilecoinPay}/keyed/314/json-rpc`
		};
	} else if (process.env.BELEGE_BRIDGE_TEST_BLOCKSCOUT_KEY) {
		console.error(
			'BELEGE_BRIDGE_TEST_BLOCKSCOUT_KEY needs BELEGE_BRIDGE_TEST_FILECOINPAY_URL (a fake).'
		);
		process.exit(1);
	}
	const fakeAleph = process.env.BELEGE_BRIDGE_TEST_ALEPH_URL;
	if (fakeAleph) {
		if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(fakeAleph)) {
			console.error('BELEGE_BRIDGE_TEST_ALEPH_URL must be http://127.0.0.1:<port>.');
			process.exit(1);
		}
		alephApi = fakeAleph;
		alephIngestUrl = `${fakeAleph}/api/v0/add`;
	}
	alephBackupKeychain = memoryKeychain(
		process.env.BELEGE_BRIDGE_TEST_ALEPH_BACKUP_KEY ?? null,
		'aleph-backup'
	);
	// The bridge's key a test device hands over (node.js): in memory, never the real keychain.
	// A spec that restarts the bridge (app/e2e/bridge-restart.spec.js) keeps it beside its
	// throwaway config instead, as the keychain keeps it across runs of `pnpm bridge`.
	bridgeAuthKeychain = process.env.BELEGE_BRIDGE_TEST_KEEP_BRIDGE_AUTH
		? keptTestKeychain(join(dirname(configPath), 'bridge-auth.test-key'))
		: memoryKeychain(null, 'bridge-auth');
	if (process.env.BELEGE_BRIDGE_TEST_FIXED_RATES) {
		fixedRates = JSON.parse(process.env.BELEGE_BRIDGE_TEST_FIXED_RATES);
	}
}

if (hosted) {
	const dir = process.env.BELEGE_BRIDGE_SECRETS_DIR || '/tmp/secrets';
	console.error(`[bridge] HOSTED: secrets from the unlock (${dir}), kept in memory.`);
	/** @param {string} account */
	const fromUnlock = (account) => unlockedKeychain({ dir, account });
	keychain = fromUnlock('hibiscus');
	mailKeychain = fromUnlock('imap');
	// A language model only in LibertAI's attested enclave (#754, startBridge
	// `llmEnclaveOnly`); its key came with the unlock like the others.
	llmKeychain = fromUnlock('llm');
	krakenKeychain = fromUnlock('kraken');
	paperlessKeychain = fromUnlock('paperless');
	enablebankingKeychain = fromUnlock('enablebanking');
	coingeckoKeychain = fromUnlock('coingecko');
	bitcoinKeychain = fromUnlock('bitcoin');
	alchemyKeychain = fromUnlock('alchemy');
	blockscoutKeychain = fromUnlock('blockscout');
	alephBackupKeychain = fromUnlock('aleph-backup');
	bridgeAuthKeychain = fromUnlock('bridge-auth');
	portalKeychain = (id) => fromUnlock(`portal:${id}`);
	// Nobody sits at the VM: a portal never asks for a password there.
	portalPasswordDialog = async () => null;
}

// DeepSeek from the old default (llm/default-choice.js): asked once, in a
// terminal only; without one the log says where to answer (the app's KI page).
if (!testMode && !hosted && !pairingAction && process.stdin.isTTY) {
	try {
		const config = await loadConfig(configPath);
		if (needsDefaultQuestion(config.llm)) {
			for (const line of DEFAULT_QUESTION) console.log(line);
			const local = yes(
				(await ask(
					'Switch to the local model? [Y/n] (n keeps DeepSeek – China, on purpose; you are not asked again): '
				)) || 'y'
			);
			config.llm = local
				? switchToLocal(config.llm)
				: keepCloud(config.llm, new Date().toISOString());
			await saveConfig(config, configPath);
			console.log(
				local
					? 'Switched to Ollama on this computer. Text stays blacked out until `pnpm setup:llm` is told the model runs here.'
					: 'Kept DeepSeek on purpose. Change it any time with pnpm setup:llm.'
			);
		}
	} catch (/** @type {any} */ error) {
		console.error(`The question about the default model was not answered: ${error.message}`);
	} finally {
		closePrompts();
	}
}

try {
	const bridge = await startBridge({
		configPath,
		keychain,
		mailKeychain,
		llmKeychain,
		krakenKeychain,
		paperlessKeychain,
		enablebankingKeychain,
		coingeckoKeychain,
		bitcoinKeychain,
		bitcoinPauseMs,
		alchemyKeychain,
		alchemyBaseUrl,
		heliusKeychain,
		blockscoutKeychain,
		filecoinPayFake,
		alephApi,
		alephBackupKeychain,
		alephIngestUrl,
		bridgeAuthKeychain,
		// Test mode never touches this machine's keychain, not even to clean up.
		...(testMode || hosted ? { legacyDeviceAuthKeychain: null } : {}),
		fixedRates,
		walletLoopback: testMode,
		portalKeychain,
		portalPasswordDialog,
		// Test mode: a new portal may start on a fake portal on this machine.
		portalLoopback: testMode,
		portalHeadless: testMode ? 'always' : 'auto',
		// Test mode: the LAN relay may listen on 127.0.0.1.
		lanRelayLoopback: testMode,
		port,
		forcePairingCode: args.includes('--pair'),
		// The bridge's own tests that start it from here and call a command over
		// HTTP: only together with --test-mode, never in a real bridge (#580).
		legacyRoutes: testMode && process.env.BELEGE_BRIDGE_TEST_LEGACY_ROUTES === '1',
		// For a TEE quote's report data (#696): the node key's hash next to it.
		publishKeyHash: hosted,
		llmEnclaveOnly: hosted,
		// The VM's auto-stop (#1059) reads when a device last called a command.
		autoStop: hosted,
		// Hosted, the log is the host's: no invitation, no pairing code in it (#585 pairs after attestation).
		logPairing: !hosted
	});
	const stop = async () => {
		await bridge.close();
		process.exit(0);
	};
	process.on('SIGINT', stop);
	process.on('SIGTERM', stop);
} catch (/** @type {any} */ error) {
	console.error(`Cannot start the bridge: ${error.message}`);
	process.exit(1);
}

/**
 * `--test-mode` only: a memory keychain whose value is also kept in a file of
 * the spec's own temporary directory, so a restarted test bridge finds it.
 *
 * @param {string} file
 */
function keptTestKeychain(file) {
	const kept = memoryKeychain(existsSync(file) ? readFileSync(file, 'utf8') : null, 'bridge-auth');
	const write = kept.write;
	kept.write = async (/** @type {string} */ value) => {
		await write(value);
		writeFileSync(file, value, { mode: 0o600 });
	};
	return kept;
}
