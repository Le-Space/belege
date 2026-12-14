// Wires config, keychain, pairing, Hibiscus, mail and the LLM into a running bridge.

import { createRateLog } from './rate-log.js';
import {
	loadConfig,
	saveConfig,
	defaultConfigPath,
	rateCachePath,
	isLoopbackUrl,
	redactionOff
} from './config.js';
import { createHibiscusClient } from './hibiscus.js';
import { systemKeychain } from './keychain.js';
import { BRIDGE_AUTH_ACCOUNT, LEGACY_DEVICE_AUTH_ACCOUNT } from './node.js';
import { createPairing } from './pairing.js';
import { createBridgeServer } from './server.js';
import { createMailClient } from './mail/imap.js';
import { domainOf } from './mail/auth-results.js';
import { createExtractor } from './llm/extract.js';
import { createConfidentialFetch } from './llm/confidential.js';
import { checkOllama, ollamaSteps } from './llm/ollama.js';
import { isOllamaUrl, providerLabel, providerOf } from './llm/providers.js';
import { createLlmChoice, needsDefaultQuestion } from './llm/default-choice.js';
import { createMailAssist } from './llm/assist.js';
import { createDexRates, createRateService } from '@le-space/rates';
import { createFileRateStore } from '@le-space/rates/rate-store-file';
import { createMatchAssist } from './llm/match-assist.js';
import { createTransferAssist } from './llm/transfer-assist.js';
import { createVendorAssist } from './llm/vendor-assist.js';
import { createTravelAssist } from './llm/travel-assist.js';
import { createBookingAssist } from './llm/booking-assist.js';
import { createKrakenClient, parseKrakenCredentials } from './kraken.js';
import { createPaperlessClient } from './paperless.js';
import { createEnableBankingClient, enableBankingSecrets } from './enablebanking.js';
import { createEnableBankingLinks } from './enablebanking-links.js';
import { createWalletService } from '@le-space/chains';
import { ALEPH_API, createAlephClient } from '@le-space/chains/aleph';
import { createFilecoinPayClient } from '@le-space/chains/filecoin-pay';
import { createAlephBackup } from './aleph-backup.js';
import { buildRecipes, createPortalManager, keychainAccount } from './portals/index.js';
import { macosPasswordDialog } from './portals/credentials.js';
import { publicOnlyFetch } from './public-fetch.js';
import { dirname, join } from 'node:path';

export { createBridgeServer, LOOPBACK } from './server.js';
export { createPairing, hashToken } from './pairing.js';
export {
	createHibiscusClient,
	peerFingerprint,
	normalizeFingerprint,
	PinMismatchError
} from './hibiscus.js';
export { macosKeychain, systemKeychain, memoryKeychain, KeychainError } from './keychain.js';
export { windowsKeychain } from './windows-keychain.js';
export { loadConfig, saveConfig, defaultConfig, defaultConfigPath } from './config.js';
export * from './normalize.js';
export { createMailClient } from './mail/imap.js';
export { createExtractor, checkExtraction } from './llm/extract.js';
export { redact } from './llm/redact.js';
export { createRateService, RATE_SOURCES, RateError } from '@le-space/rates';
export { createKrakenClient, KrakenError, parseAsset } from './kraken.js';
export { createPaperlessClient, PaperlessError } from './paperless.js';
export {
	createEnableBankingClient,
	EnableBankingError,
	enableBankingSecrets
} from './enablebanking.js';
export {
	createWalletService,
	CHAINS,
	publicChains,
	WalletError,
	isCosmosAddress,
	isEvmAddress,
	bech32Encode,
	moduleAddress,
	toChecksumAddress
} from '@le-space/chains';
export { createPortalManager, buildRecipes, isPdf } from './portals/index.js';

/**
 * @param {object} [options]
 * @param {string} [options.configPath]
 * @param {import('./keychain.js').Keychain} [options.keychain] the Hibiscus password
 * @param {import('./keychain.js').Keychain} [options.mailKeychain] the mail password
 * @param {import('./keychain.js').Keychain} [options.llmKeychain] the LLM API key
 * @param {import('./keychain.js').Keychain} [options.coingeckoKeychain] an optional CoinGecko demo key
 * @param {import('./keychain.js').Keychain} [options.krakenKeychain] the Kraken API key, JSON { key, secret }
 * @param {import('./keychain.js').Keychain} [options.paperlessKeychain] the Paperless-ngx API token
 * @param {import('./keychain.js').Keychain} [options.enablebankingKeychain] the key to the sealed Enable Banking file
 * @param {import('./keychain.js').Keychain} [options.alchemyKeychain] an optional Alchemy API key (own EVM wallets)
 * @param {(network: string) => string} [options.alchemyBaseUrl] tests: a fake Alchemy on 127.0.0.1
 * @param {import('./keychain.js').Keychain} [options.heliusKeychain] an optional Helius API key (own Solana wallets)
 * @param {import('./keychain.js').Keychain} [options.blockscoutKeychain] an optional Blockscout API key (Filecoin Pay's events)
 * @param {{ index: string, filfox: string, blockscout: string, keyedApi: string, keyedRpc: string }} [options.filecoinPayFake]
 *   tests: a fake of what the Filecoin Pay reader asks, on 127.0.0.1 – the key is then sent there only
 * @param {string} [options.alephApi] tests: a fake Aleph API on 127.0.0.1, the default for /aleph
 * @param {import('./keychain.js').Keychain} [options.alephBackupKeychain] the backup key (setup:aleph)
 * @param {string} [options.alephIngestUrl] tests: a fake of Aleph's IPFS host on 127.0.0.1
 * @param {typeof fetch} [options.backupFetch] fetch for the backup's upload (tests hand in a fake)
 * @param {number} [options.krakenPageDelayMs] pause between Kraken ledger pages (tests: 0)
 * @param {typeof fetch} [options.rateFetch] fetch for the exchange-rate sources (tests hand in a fake)
 * @param {string | null} [options.rateCache] the file the rates of completed days are kept in
 *   (#1106); default `rates-cache.json` next to the config, null: in memory only
 * @param {Record<string, string | { rate: string, usdRate?: string, source?: string, at?: string, timeRate?: string, timeSource?: string, timeRef?: string }> | null} [options.fixedRates] tests only: EUR per unit by asset (`timeRate`: the price at any moment asked),
 *   answered for every day instead of asking CoinGecko, Kraken or the ECB (source `manual`)
 * @param {typeof fetch} [options.walletFetch] fetch for the chain nodes (tests hand in a fake)
 * @param {import('./keychain.js').Keychain} [options.bitcoinKeychain] the Bitcoin zpub (read only)
 * @param {number} [options.bitcoinPauseMs] between Esplora requests (tests: 0)
 * @param {boolean} [options.walletLoopback] a wallet may name an endpoint on http://127.0.0.1 (tests only)
 * @param {(portalId: string) => import('./keychain.js').Keychain} [options.portalKeychain] a portal's password
 * @param {'auto' | 'always'} [options.portalHeadless] `always` for tests: no window ever opens
 * @param {boolean} [options.portalLoopback] a new portal may start on http://127.0.0.1 (tests only)
 * @param {import('./portals/credentials.js').AskPassword} [options.portalPasswordDialog]
 *   asks for a portal's password on this Mac ("Zugangsdaten speichern"); tests hand in a fake
 * @param {boolean} [options.lanRelayLoopback] the LAN relay may listen on 127.0.0.1 (tests only)
 * @param {boolean} [options.forcePairingCode] issue a code even when already paired
 * @param {boolean} [options.node] the bridge's own libp2p node (node.js, #573); false: tests only
 * @param {boolean} [options.legacyRoutes] tests only: the HTTP routes gone with #580 answer again
 * @param {import('./keychain.js').Keychain} [options.bridgeAuthKeychain] the bridge's own key, from the handover (#575)
 * @param {import('./keychain.js').Keychain | null} [options.legacyDeviceAuthKeychain] where a build before #575 kept the books' device key: removed at start
 * @param {any[]} [options.nodeTransports] tests: the memory transport
 * @param {string[]} [options.nodeListen] tests: listen addresses
 * @param {boolean} [options.logPairing] print the pairing invitation and code (default); the hosted
 *   bridge does not: its log is the host's, and it is paired after attestation (#585)
 * @param {boolean} [options.llmEnclaveOnly] the hosted bridge (#754): a language model only in an
 *   attested enclave (`llm.tee`); any other model counts as not set up
 * @param {boolean} [options.publishKeyHash] the hosted bridge (#583, #696): write the SHA-256 of the
 *   node's public key (its protobuf encoding, as the peer id carries it) as hex to
 *   `<config dir>/node/public-key.sha256`, for a TEE quote's report data to bind
 * @param {boolean} [options.autoStop] the hosted bridge (#1059): write when a device last called a
 *   command, and whether one runs, to `<config dir>/activity.json` for the VM's auto-stop (activity.js),
 *   and offer `enablebanking.sealed`, so the books keep what is linked across a stop
 * @param {number} [options.port] overrides the config
 * @param {(line: string) => void} [options.print] the console; gets the pairing code
 * @param {(line: string) => void} [options.log]
 */
export async function startBridge({
	configPath = defaultConfigPath(),
	keychain = systemKeychain(),
	mailKeychain = systemKeychain({ account: 'imap' }),
	llmKeychain = systemKeychain({ account: 'llm' }),
	coingeckoKeychain = systemKeychain({ account: 'coingecko' }),
	krakenKeychain = systemKeychain({ account: 'kraken' }),
	paperlessKeychain = systemKeychain({ account: 'paperless' }),
	enablebankingKeychain = systemKeychain({ account: 'enablebanking' }),
	alchemyKeychain = systemKeychain({ account: 'alchemy' }),
	alchemyBaseUrl,
	heliusKeychain = systemKeychain({ account: 'helius' }),
	blockscoutKeychain = systemKeychain({ account: 'blockscout' }),
	filecoinPayFake,
	alephApi,
	alephBackupKeychain = systemKeychain({ account: 'aleph-backup' }),
	alephIngestUrl,
	backupFetch = fetch,
	krakenPageDelayMs,
	rateFetch = fetch,
	rateCache,
	fixedRates = null,
	walletFetch = fetch,
	bitcoinKeychain = systemKeychain({ account: 'bitcoin' }),
	bitcoinPauseMs,
	walletLoopback = false,
	portalKeychain = (id) => systemKeychain({ account: keychainAccount(id) }),
	portalHeadless = 'auto',
	portalLoopback = false,
	portalPasswordDialog = macosPasswordDialog(),
	lanRelayLoopback = false,
	forcePairingCode = false,
	node: nodeWanted = true,
	legacyRoutes = false,
	bridgeAuthKeychain = systemKeychain({ account: BRIDGE_AUTH_ACCOUNT }),
	legacyDeviceAuthKeychain = systemKeychain({ account: LEGACY_DEVICE_AUTH_ACCOUNT }),
	nodeTransports,
	nodeListen,
	publishKeyHash = false,
	llmEnclaveOnly = false,
	logPairing = true,
	autoStop = false,
	port,
	print = (line) => console.log(line),
	log = (line) => console.error(`[bridge] ${line}`)
} = {}) {
	const config = await loadConfig(configPath);
	// Hosted, a model only in LibertAI's attested enclave (#754): never a
	// public one, whatever the config says.
	if (llmEnclaveOnly && config.llm.configured && !config.llm.tee) {
		config.llm.configured = false;
		log('LLM not in an attested enclave: a hosted bridge runs without it.');
	}

	const pairing = createPairing({
		getHashes: () => config.pairedTokens,
		saveHashes: async (hashes) => {
			config.pairedTokens = hashes;
			await saveConfig(config, configPath);
		}
	});

	const { host, port: hibiscusPort, certSha256, ibanSuffixes } = config.hibiscus;
	const ready = Boolean(certSha256 && ibanSuffixes.length > 0);
	if (!ready) {
		log(
			'Hibiscus is not set up (no pinned certificate or no IBAN suffix): run `pnpm --filter @belege/bridge setup:hibiscus`.'
		);
	}
	const client = ready
		? createHibiscusClient({
				host,
				port: hibiscusPort,
				certSha256: /** @type {string} */ (certSha256),
				getPassword: () => keychain.read()
			})
		: null;

	const mail =
		config.mail.host && config.mail.user
			? createMailClient({ config: config.mail, getPassword: () => mailKeychain.read() })
			: null;
	if (!mail) log('Mail is not set up: run `pnpm setup:mail`.');

	// Our own addresses are blacked out before text goes to the LLM.
	const ownDomains = [
		...new Set(
			[domainOf(config.mail.user), domainOf(config.mail.accountingAddress)].filter(Boolean)
		)
	];
	// A model on this machine gets the text as it is (#423, config.js redactionOff).
	const off = redactionOff(config.llm);
	if (config.llm.configured && off)
		log(
			config.llm.tee
				? 'LLM in the attested enclave: text is not blacked out.'
				: 'LLM on this machine: text is not blacked out.'
		);
	else if (
		config.llm.configured &&
		config.llm.redaction === 'auto' &&
		isLoopbackUrl(config.llm.baseUrl)
	)
		log(
			'LLM on 127.0.0.1: text is blacked out until `pnpm setup:llm` is told the model runs on this machine.'
		);
	// A confidential model (#416): every request to the pinned enclave, attested.
	const tee =
		config.llm.configured && config.llm.tee
			? createConfidentialFetch({ pin: config.llm.tee, baseUrl: config.llm.baseUrl })
			: null;
	if (tee)
		log(
			`LLM in a confidential VM: every request goes to the attested enclave ${config.llm.tee?.itemHash.slice(0, 12)}…`
		);
	// A model on this machine needs no key: a missing one is no error there.
	const llmLocal = isLoopbackUrl(config.llm.baseUrl);
	const llm = config.llm.configured
		? createExtractor({
				config: config.llm,
				getKey: llmLocal ? () => llmKeychain.read().catch(() => '') : () => llmKeychain.read(),
				ownDomains,
				...(tee ? { fetch: tee.fetch } : {})
			})
		: null;
	if (!llm)
		log(
			llmEnclaveOnly
				? 'No LLM is set up.'
				: `No LLM is set up: run \`pnpm setup:llm\` (the default: Ollama on this computer, ${config.llm.model}).`
		);
	else log(`LLM: ${providerLabel(providerOf(config.llm.baseUrl))}, ${config.llm.model}.`);
	if (needsDefaultQuestion(config.llm))
		log(
			'DeepSeek (China) is set up because it was the default until now; the default is now Ollama on this computer. Answer once in the app (Integrationen → KI) or with `pnpm setup:llm`: switch, or keep DeepSeek on purpose.'
		);
	// Ollama: said at the start whether it is there, with what to do; never a model elsewhere instead.
	const ollamaCheck =
		!llmEnclaveOnly && isOllamaUrl(config.llm.baseUrl)
			? () => checkOllama({ baseUrl: config.llm.baseUrl, model: config.llm.model })
			: null;
	if (ollamaCheck && config.llm.configured) {
		ollamaCheck()
			.then((check) => {
				for (const line of ollamaSteps(check)) log(line);
			})
			.catch(() => {});
	}
	// The answer to the question about the old DeepSeek default, from the app (/llm/choice).
	const llmChoice = llmEnclaveOnly
		? null
		: createLlmChoice({ config, save: () => saveConfig(config, configPath), log });
	const matchAssist = llm
		? createMatchAssist({ llm, redaction: { terms: config.llm.redactTerms, ownDomains, off } })
		: null;
	const transferAssist = llm
		? createTransferAssist({ llm, redaction: { terms: config.llm.redactTerms, ownDomains, off } })
		: null;
	const vendorAssist = llm
		? createVendorAssist({ llm, redaction: { terms: config.llm.redactTerms, ownDomains, off } })
		: null;
	// Unredacted (#693 d): refused unless the model is here or in the enclave.
	const travelAssist = llm ? createTravelAssist({ llm, unredacted: () => off }) : null;
	const bookingAssist = llm
		? createBookingAssist({ llm, redaction: { terms: config.llm.redactTerms, ownDomains, off } })
		: null;
	const assist =
		llm && mail
			? createMailAssist({
					llm,
					mail,
					redaction: { terms: config.llm.redactTerms, ownDomains, off }
				})
			: null;

	// Customer portals: a browser with a profile per portal next to bridge.json.
	// Recorded recipes ("Portal aufzeichnen") are kept next to them.
	const recipesDir = join(dirname(configPath), 'recipes');
	const portals = createPortalManager({
		recipes: buildRecipes(config.portals, { recipesDir, log, allowLoopback: portalLoopback }),
		dir: join(dirname(configPath), 'portals'),
		recipesDir,
		rebuild: (id) =>
			buildRecipes(config.portals, { recipesDir, log, allowLoopback: portalLoopback })[id],
		allowLoopback: portalLoopback,
		headless: portalHeadless,
		visibleFetch: (id) => config.portals[id]?.headless === false,
		// "Zugangsdaten speichern": the user name into bridge.json, the password
		// (from the native dialog, never from the app) into the keychain.
		credentialStore: {
			has: (id) => Boolean(config.portals[id]?.username && config.portals[id]?.passwordStored),
			async save(id, { username, password }) {
				await portalKeychain(id).write(password);
				config.portals = {
					...config.portals,
					[id]: { ...(config.portals[id] ?? {}), username, passwordStored: true }
				};
				await saveConfig(config, configPath);
			},
			async remove(id) {
				await portalKeychain(id).remove?.();
				const { username: _u, passwordStored: _p, ...rest } = config.portals[id] ?? {};
				const next = { ...config.portals };
				if (Object.keys(rest).length) next[id] = rest;
				else delete next[id];
				config.portals = next;
				await saveConfig(config, configPath);
			}
		},
		askPassword: portalPasswordDialog,
		credentials: async (id) => {
			const p = config.portals[id];
			if (!p?.username || !p.passwordStored) return null;
			try {
				return { username: p.username, password: await portalKeychain(id).read() };
			} catch {
				log(`portal ${id}: no password in the keychain; the user logs in by hand`);
				return null;
			}
		},
		log
	});

	// The chain nodes, indexers and APIs a caller may name: the public internet
	// only, also for what a name resolves to (public-fetch.js). A fetch handed
	// in by a test is taken as it is; this machine is let through only when the
	// bridge itself was started against a stand-in there (tests).
	const standIn =
		Boolean(alchemyBaseUrl) ||
		[alephApi, filecoinPayFake?.index].some((url) => typeof url === 'string' && isLoopbackUrl(url));
	const chainFetch =
		walletFetch === fetch
			? publicOnlyFetch(fetch, { allowLoopback: walletLoopback || standIn })
			: walletFetch;
	const rates = fixedRates
		? /** @type {ReturnType<typeof createRateService>} */ (
				/** @type {unknown} */ (fixedRateService(fixedRates))
			)
		: createRateService({
				fetch: rateFetch,
				// Completed days, kept across restarts: a source is asked once per asset and day.
				store:
					rateCache === null
						? null
						: createFileRateStore(rateCache ?? rateCachePath(configPath), { log }),
				coingeckoKey: () => coingeckoKeychain.read().catch(() => null),
				// Which source answered: one line per burst in the log (rate-log.js).
				report: createRateLog(log).report,
				// The day's rate from Kraken's daily candle: its open (default) or its VWAP.
				dayPrice: rateDayPrice(),
				// A token CoinGecko does not price: its pool at the block, through the Alchemy key (#163).
				dex: createDexRates({
					fetch: chainFetch,
					alchemyKey: () => alchemyKeychain.read().catch(() => null),
					...(alchemyBaseUrl ? { alchemyBaseUrl } : {})
				})
			});
	// The relay for own devices in the own network (#148), when set up; the
	// bridge runs on without it when it cannot start.
	/** @type {Awaited<ReturnType<typeof import('./lan-relay.js').startLanRelay>> | null} */
	let lanRelay = null;
	if (config.lanRelay.host) {
		try {
			const { startLanRelay } = await import('./lan-relay.js');
			lanRelay = await startLanRelay({
				host: config.lanRelay.host,
				port: config.lanRelay.port,
				dir: join(dirname(configPath), 'lan-relay'),
				allowLoopback: lanRelayLoopback,
				log
			});
		} catch (/** @type {any} */ error) {
			log(`${error.message} – run \`pnpm setup:relay\` again, or switch it off there.`);
		}
	}

	const enablebankingSecrets = enableBankingSecrets({
		configPath,
		keychain: enablebankingKeychain
	});
	const enablebankingClient =
		config.enablebanking.configured && config.enablebanking.appId
			? createEnableBankingClient({
					appId: config.enablebanking.appId,
					baseUrl: config.enablebanking.baseUrl,
					// Opened on every request, so a key set up again counts at once.
					getPrivateKey: async () =>
						/** @type {import('./enablebanking.js').EnableBankingSecrets} */ (
							await enablebankingSecrets.read()
						).privateKey
				})
			: null;

	// The hosted bridge's auto-stop reads when a device last called a command (#1059).
	const activity = autoStop
		? (await import('./activity.js')).createActivity({
				file: join(dirname(configPath), 'activity.json'),
				log
			})
		: null;
	await activity?.start();

	// The bridge's own libp2p node (#573): unarmed until a device hands the
	// bridge's own key over by the invitation printed below, armed after.
	/** @type {import('./node.js').BridgeNode | null} */
	let node = null;
	const nodeDir = join(dirname(configPath), 'node');
	// Always, since #580: the bridge's functions are called over its node only.
	// `node: false` is for tests that call the commands over HTTP (`legacyRoutes`).
	const nodeOn = nodeWanted;
	if (config.node.enabled === false) {
		log(
			'bridge.json: "node": { "enabled": false } – the node runs since #580, on 127.0.0.1 only, without relays.'
		);
	}
	// A build before #575 kept the books' device key here: it goes, unread.
	if (nodeOn) await legacyDeviceAuthKeychain?.remove?.().catch(() => {});
	/** The key as the keychain holds it, or null. */
	async function bridgeAuthKey() {
		try {
			const hex = await bridgeAuthKeychain.read();
			return /^[0-9a-f]{64}$/.test(hex) ? Uint8Array.from(Buffer.from(hex, 'hex')) : null;
		} catch {
			return null;
		}
	}
	/** The WebSocket port the node took: the same again after the restart at the handover, so the invitation's address stays good. */
	let wsPort = config.node.wsPort;
	async function startNode() {
		if (!nodeOn) return;
		const { startBridgeNode } = await import('./node.js');
		node = await startBridgeNode({
			dir: nodeDir,
			authKey: await bridgeAuthKey(),
			// `"enabled": false` from before #580: the node runs, on this machine only.
			relays: config.node.enabled === false ? [] : config.node.relays,
			devices: config.node.devices,
			limits: config.node.limits,
			// The same table as HTTP: `request { method, path, body? }` over the stream (stream.js).
			commands: bridge.commands,
			wsPort,
			announce: config.node.announce,
			activity,
			...(nodeTransports ? { transports: nodeTransports } : {}),
			...(nodeListen ? { listen: nodeListen } : {}),
			onHandover: async ({ authKey, relays, devices }) => {
				await bridgeAuthKeychain.write(Buffer.from(authKey).toString('hex'));
				// A device on this machine with device sync off names no relays (#580): the bridge keeps its own.
				if (relays.length) config.node.relays = relays;
				config.node.devices = devices;
				await saveConfig(config, configPath);
				await restartNode();
				print(`Paired with the books: the node is armed, peer ${node?.peerId ?? '?'}.`);
			},
			onDevices: async (devices) => {
				config.node.devices = devices;
				await saveConfig(config, configPath);
			},
			onUnpair: async () => {
				await disarmNode();
				print('Unpaired by a device of the books: the node waits to be paired again.');
				if (node && !node.armed && logPairing) print(await node.invite());
			},
			log
		});
		if (publishKeyHash) await writePublicKeyHash(nodeDir, node.libp2p.peerId);
		const ws = node.addrs().find((a) => /^\/ip4\/127\.0\.0\.1\/tcp\/\d+\/ws/.test(a));
		if (ws) wsPort = Number(/\/tcp\/(\d+)\//.exec(ws)?.[1] ?? wsPort);
	}
	/** "Kopplung lösen": the bridge's key leaves, the node runs on unarmed. */
	async function disarmNode() {
		await bridgeAuthKeychain.remove?.().catch(() => {});
		config.node.devices = [];
		await saveConfig(config, configPath);
		await restartNode();
	}
	/**
	 * The node again, with what was just saved. While it restarts there is
	 * none: nothing in between reaches a stopped node (an invitation, a
	 * device's scopes). A start that fails is logged, and the node stays off.
	 */
	async function restartNode() {
		const old = node;
		node = null;
		await old?.stop().catch(() => {});
		try {
			await startNode();
		} catch (/** @type {any} */ error) {
			log(`the node did not start again: ${String(error?.message ?? error).slice(0, 200)}`);
		}
	}
	/** What the HTTP front door tells, and does, about the node. */
	const nodeHandle = nodeOn
		? {
				status: () => ({
					enabled: true,
					armed: node?.armed ?? false,
					peerId: node?.peerId ?? null,
					addrs: node?.addrs() ?? [],
					devices: node ? node.devices().size : 0
				}),
				disarm: () => disarmNode(),
				/**
				 * The node's invitation while it is unarmed (`node.invite`, #580): the
				 * app on this machine, paired by code over HTTP, pairs the node with it
				 * over a stream on 127.0.0.1. Null once it is armed.
				 */
				invite: async () => (node && !node.armed ? node.invite() : null),
				/** One device's scopes (`device.scopes`): from the device that paired the bridge, over the stream (#580: no longer over HTTP). @param {unknown} peerId @param {unknown} scopes */
				setScopes: async (peerId, scopes) => {
					if (!node)
						throw Object.assign(new Error('the bridge’s node is not running'), {
							code: 'PAIRING_REQUIRED'
						});
					return node.setScopes(peerId, scopes);
				}
			}
		: null;

	/**
	 * What a hosted bridge may take over from this one (#728): the accounts it
	 * reads in hosted mode and the non-secret settings of the integrations.
	 * The language model only when it is pinned to LibertAI's attested
	 * enclave (#754): a hosted bridge uses no other. Not Hibiscus (it stays on
	 * this computer), not portal passwords (a hosted image has no browser to
	 * log in with), not this bridge's own keys, origins or paired tokens.
	 * Asked for only over the stream, by the device that paired this bridge
	 * (commands.js `settings.export`, grants.js).
	 */
	async function settingsExport() {
		/** @type {Record<string, import('./keychain.js').Keychain>} */
		const accounts = {
			imap: mailKeychain,
			kraken: krakenKeychain,
			paperless: paperlessKeychain,
			enablebanking: enablebankingKeychain,
			coingecko: coingeckoKeychain,
			bitcoin: bitcoinKeychain,
			alchemy: alchemyKeychain,
			helius: heliusKeychain,
			blockscout: blockscoutKeychain
		};
		/** @type {Record<string, string>} */
		const secrets = {};
		for (const [account, kc] of Object.entries(accounts)) {
			try {
				const value = await kc.read();
				if (value) secrets[account] = value;
			} catch {
				// Not set up here.
			}
		}
		// Enable Banking's application key and sessions are in a file sealed with
		// the `enablebanking` key (enablebanking.js): it goes as it is, sealed.
		/** @type {Record<string, string>} */
		const files = {};
		if (secrets.enablebanking) {
			try {
				const { readFile } = await import('node:fs/promises');
				files.enablebanking_sealed = await readFile(
					join(dirname(configPath), 'enablebanking.sealed'),
					'utf8'
				);
			} catch {
				// Not set up here.
			}
		}
		const { mail, kraken, paperless, enablebanking } = config;
		/** @type {Record<string, unknown>} */
		const sections = { mail, kraken, paperless, enablebanking };
		if (config.llm.configured && config.llm.tee) {
			try {
				const key = await llmKeychain.read();
				if (key) {
					secrets.llm = key;
					const { baseUrl, model, retryModel, redactTerms, redaction, tee } = config.llm;
					sections.llm = {
						baseUrl,
						model,
						retryModel,
						redactTerms,
						redaction,
						configured: true,
						tee
					};
				}
			} catch {
				// No key here: no model to take over.
			}
		}
		return { config: sections, secrets, files };
	}

	const bridge = createBridgeServer({
		config,
		settingsExport,
		bankSessionsSealed: autoStop
			? async () => {
					const { readFile } = await import('node:fs/promises');
					return readFile(join(dirname(configPath), 'enablebanking.sealed'), 'utf8').catch(
						() => null
					);
				}
			: null,
		node: nodeHandle,
		legacyRoutes,
		lanRelay: lanRelay
			? { addr: lanRelay.addr, stats: lanRelay.stats }
			: config.lanRelay.host
				? { addr: null, stats: () => ({ reservations: 0, connections: 0 }) }
				: null,
		pairing,
		hibiscus: client ? () => client : null,
		mail,
		llm,
		assist,
		matchAssist,
		transferAssist,
		vendorAssist,
		travelAssist,
		bookingAssist,
		// Reads the keychain entry to see that there is one; the value stays here.
		llmTee: tee ? tee.status : null,
		llmOllama: ollamaCheck,
		llmChoice,
		llmKeyPresent: async () => {
			try {
				return Boolean(await llmKeychain.read());
			} catch {
				return false;
			}
		},
		portals,
		kraken: config.kraken.configured
			? createKrakenClient({
					baseUrl: config.kraken.baseUrl,
					pageDelayMs: krakenPageDelayMs,
					getCredentials: async () => parseKrakenCredentials(await krakenKeychain.read())
				})
			: null,
		paperless: config.paperless.configured
			? createPaperlessClient({
					baseUrl: config.paperless.baseUrl,
					getToken: () => paperlessKeychain.read()
				})
			: null,
		enablebanking: enablebankingClient,
		enablebankingLinks: enablebankingClient
			? createEnableBankingLinks({
					client: enablebankingClient,
					secrets: enablebankingSecrets,
					redirectUrl: config.enablebanking.redirectUrl,
					allowedSuffixes: () => config.enablebanking.ibanSuffixes,
					log
				})
			: null,
		rates,
		// Aleph Cloud credits, read only (issue #113); valued with the same rates.
		aleph: createAlephClient({ fetch: chainFetch, rates }),
		alephLoopback: walletLoopback,
		...(alephApi ? { alephApi } : {}),
		alephBackup: config.alephBackup.configured
			? createAlephBackup({
					getKey: () => alephBackupKeychain.read(),
					apiHost: alephApi ?? ALEPH_API,
					...(alephIngestUrl ? { ingestUrl: alephIngestUrl } : {}),
					fetch: backupFetch
				})
			: null,
		// Filecoin Pay, read only: a payer's month, valued with the same rates.
		filecoinPay: createFilecoinPayClient({
			fetch: chainFetch,
			rates,
			...(filecoinPayFake
				? { keyed: { api: filecoinPayFake.keyedApi, rpc: filecoinPayFake.keyedRpc }, pauseMs: 0 }
				: {})
		}),
		filecoinPayLoopback: walletLoopback,
		...(filecoinPayFake
			? {
					filecoinPayEndpoints: {
						index: filecoinPayFake.index,
						filfox: filecoinPayFake.filfox,
						blockscout: filecoinPayFake.blockscout
					}
				}
			: {}),
		// Read on every statement, so a key set up while the bridge runs counts at once.
		blockscoutKey: () => blockscoutKeychain.read().catch(() => null),
		wallets: createWalletService({
			fetch: chainFetch,
			allowLoopback: walletLoopback,
			getZpub: () => bitcoinKeychain.read().catch(() => null),
			bitcoinPauseMs,
			// Read on every sync, so a key set up while the bridge runs counts at once.
			alchemyKey: () => alchemyKeychain.read().catch(() => null),
			alchemyBaseUrl,
			heliusKey: () => heliusKeychain.read().catch(() => null)
		}),
		log
	});
	const address = await bridge.listen({ port: port ?? config.bridge.port });
	print(`belege bridge listening on http://${address.host}:${address.port}`);
	print(
		`Allowed app origins: ${config.appOrigins.join(', ') || '(none)'} (change: pnpm setup:origins)`
	);
	if (lanRelay) {
		print(`LAN relay for own devices on ${config.lanRelay.host}, UDP ${config.lanRelay.port}`);
	}
	try {
		await startNode();
	} catch (/** @type {any} */ error) {
		log(`the node did not start: ${error.message} – the bridge runs on over HTTP`);
		node = null;
	}
	if (node) {
		print(
			`Node: peer ${node.peerId}${node.armed ? ', armed (the books know it)' : ', waiting to be paired'}`
		);
		if (!node.armed && logPairing) {
			print(
				'Pair it from the app: paste this invitation under Integrationen → Bridge koppeln (valid 10 minutes):'
			);
			print(await node.invite());
		} else if (!node.armed) {
			print('Hosted: no invitation in the log; a device pairs after attesting this VM (#585).');
		}
	}

	if (logPairing && (forcePairingCode || !pairing.isPaired())) {
		const code = pairing.issueCode();
		print(`Pairing code (valid 10 minutes, once): ${code}`);
		print('Enter it in the app under Integrationen → Bridge koppeln.');
	}

	return {
		...bridge,
		address,
		config,
		pairing,
		portals,
		lanRelay,
		/** The bridge's own node, or null. */
		get node() {
			return node;
		},
		async close() {
			portals.close();
			await node?.stop().catch(() => {});
			await activity?.stop().catch(() => {});
			await lanRelay?.stop().catch(() => {});
			return bridge.close();
		}
	};
}

/**
 * What Kraken's daily candle gives as a day's rate (@le-space/rates
 * `dayPrice`): `open` (00:00 UTC, the default) or `vwap` (the day's
 * volume-weighted average), set with BELEGE_RATE_DAY_PRICE. Anything else is
 * the default, said once in the log.
 *
 * @returns {'open' | 'vwap'}
 */
function rateDayPrice() {
	const v = process.env.BELEGE_RATE_DAY_PRICE;
	if (v === 'vwap') return 'vwap';
	if (v && v !== 'open')
		console.error(`BELEGE_RATE_DAY_PRICE=${v.slice(0, 20)}: not open or vwap, open is used`);
	return 'open';
}

/**
 * The same answer for every day: for the E2E suite, which must not ask the
 * real rate sources.
 *
 * @param {Record<string, string | { rate: string, usdRate?: string, source?: string, at?: string, timeRate?: string, timeSource?: string, timeRef?: string }>} rates
 *   EUR per unit, by symbol; with a source and its moment, to stand for a
 *   reference rate (the ECB's, the Bank of Russia's)
 */
function fixedRateService(rates) {
	return {
		/**
		 * A token not in the list by its contract only, never by the symbol it claims.
		 * Asked at a moment (`at`): `timeRate` at that minute where it is given
		 * (`precision: 'time'`), else the day's (`precision: 'day'`).
		 *
		 * @param {string} asset @param {string} date @param {{ contract?: string | null, at?: string | null }} [options]
		 */
		async rate(asset, date, { contract = null, at = null } = {}) {
			const key = contract ?? asset;
			const given = Object.hasOwn(rates, key) ? rates[key] : null;
			if (!given) {
				throw Object.assign(new Error(`no rate source for ${asset}`), { status: 400 });
			}
			const fixed = typeof given === 'string' ? { rate: given } : given;
			if (at && fixed.timeRate) {
				return {
					asset,
					date,
					currency: /** @type {const} */ ('EUR'),
					rate: fixed.timeRate,
					usdRate: null,
					source: /** @type {any} */ (fixed.timeSource ?? 'kraken'),
					at: new Date(Math.floor(Date.parse(at) / 60_000) * 60_000).toISOString(),
					...(fixed.timeRef ? { ref: fixed.timeRef } : {}),
					precision: /** @type {const} */ ('time')
				};
			}
			return {
				asset,
				date,
				currency: /** @type {const} */ ('EUR'),
				rate: fixed.rate,
				usdRate: typeof fixed.usdRate === 'string' ? fixed.usdRate : null,
				source: /** @type {any} */ (fixed.source ?? 'manual'),
				at: fixed.at ?? `${date}T00:00:00Z`,
				...(at ? { precision: /** @type {const} */ ('day') } : {})
			};
		},
		/**
		 * The same fixed rate for each day of a period.
		 *
		 * @param {string} asset @param {string} from @param {string} to
		 */
		async rates(asset, from, to) {
			const out = [];
			for (
				let t = Date.parse(`${from}T00:00:00Z`);
				t <= Date.parse(`${to}T00:00:00Z`);
				t += 86400_000
			) {
				out.push(await this.rate(asset, new Date(t).toISOString().slice(0, 10)));
			}
			return { asset, from, to, currency: /** @type {const} */ ('EUR'), rates: out };
		}
	};
}

/**
 * The hosted bridge's node key, for a TEE quote (#583, #696): SHA-256 over
 * the public key's protobuf encoding – the bytes an Ed25519 peer id carries –
 * as hex, in `<dir>/public-key.sha256`. Not a secret: the peer id names it.
 *
 * @param {string} dir
 * @param {any} peerId
 */
async function writePublicKeyHash(dir, peerId) {
	const { publicKeyToProtobuf } = await import('@libp2p/crypto/keys');
	const { createHash } = await import('node:crypto');
	const { writeFile } = await import('node:fs/promises');
	const hash = createHash('sha256').update(publicKeyToProtobuf(peerId.publicKey)).digest('hex');
	await writeFile(join(dir, 'public-key.sha256'), `${hash}\n`, { mode: 0o644 });
}
