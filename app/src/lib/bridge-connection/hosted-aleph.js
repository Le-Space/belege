// The hosted bridge in a confidential VM on Aleph (#585, #587, #777): its
// records, its own image, the nodes, the credits and the plan, start, unlock
// and stop. Moved out of session.svelte.js as it was (#844, step B3); the
// pages keep calling it through session.svelte.js, which loads this module
// when one of its functions is first asked for and hands it the open session.

import { getSetting, setSetting } from '#lib/store/settings.js';
import { intlLocale, t } from '#lib/i18n/index.js';
import { networkPause } from '#lib/network-pause.js';
import {
	keyGenerationOf,
	readBridgeRecord,
	readHostedRecord,
	readHostedVmRecord,
	writeBridgeRecord,
	writeHostedRecord,
	writeHostedVmRecord
} from './record.js';

/**
 * What this module needs of the open session, read anew at every use: the
 * books may be closed while a call waits.
 *
 * @typedef {object} SessionContext
 * @property {any} session the open session (node.js), or null
 * @property {typeof import('#lib/session.svelte.js').app} app
 * @property {any} deviceSync device sync, when it runs
 * @property {any} bridgeConsumer the stream to the bridge's node, when there is one
 * @property {() => Promise<import('#lib/integrations/hosted-settings.js').HostedSettings>} keptHostedSettings
 */

/** @type {SessionContext} */
let ctx;

/** @param {SessionContext} context set by session.svelte.js before any call */
export function bindSession(context) {
	ctx = context;
}

const isoNow = () => new Date().toISOString();

/**
 * "Alles pausieren" holds here too: while the network is paused, nothing in
 * this module asks Aleph, Le Space Credits, a node or a VM – not to list, not
 * to start, unlock or build. Asked by every function that dials, so a caller
 * cannot get around the card; marked `fatal`, so a loop that tries again
 * (integrations/hosted-unlock.js) ends at once. The one exception is stopping
 * (`stopHostedBridge`, `stopHostedInstance`): a VM costs while it runs, so a
 * person may stop it while paused; that asks Aleph whether the VM is forgotten
 * already and sends it the FORGET, nothing else (#1036).
 */
function refuseWhilePaused() {
	if (!networkPause()) return;
	const error = new Error(t('messages.hostedBridge.paused'));
	/** @type {any} */ (error).fatal = true;
	/** @type {any} */ (error).code = 'NETWORK_PAUSED';
	throw error;
}

/**
 * The hosted bridge the books know (settings `bridge/hosted`): which VM, its
 * name, its peer id and when it was last attested; never the peer key.
 * `autoStop` is what that VM was handed of the auto-stop (#1073,
 * core/hosted/auto-stop.js); absent for a VM unlocked before the books kept it.
 *
 * @returns {Promise<{ instance: string, host: string, peerId: string, measurement: string, attestedAt: string, autoStop?: import('./core/hosted/auto-stop.js').Handed, stoppedAt?: string } | null>}
 */
export async function hostedBridgeRecord() {
	if (!ctx.session?.store) return null;
	const kept = await readHostedRecord(ctx.session.store.settings);
	if (typeof kept?.instance !== 'string') return null;
	const { instance, host, peerId, measurement, attestedAt } = kept;
	const autoStop = /** @type {any} */ (kept).autoStop;
	const stoppedAt = /** @type {any} */ (kept).stoppedAt;
	// `stoppedAt`: this VM ended, so its unlock no longer stands (#1070).
	return {
		instance,
		host,
		peerId,
		measurement,
		attestedAt,
		...(autoStop && typeof autoStop === 'object' ? { autoStop } : {}),
		...(typeof stoppedAt === 'string' ? { stoppedAt } : {})
	};
}

/**
 * The `fetch` for the hosted bridge's calls to Aleph (#587): progress of a
 * download as an `onProgress` phase 'bytes', a second Aleph host when the
 * first fails, and the runtime kept in the browser's cache once fetched.
 *
 * @param {string} apiHost
 * @param {(p: { phase: string, detail: string, received?: number, total?: number | null, ms?: number }) => void} onProgress
 */
async function alephFetchFor(apiHost, onProgress) {
	const { alephFetch, ALEPH_API_HOSTS } = await import('../integrations/aleph-fetch.js');
	const own = ALEPH_API_HOSTS.some((h) => new URL(h).origin === new URL(apiHost).origin);
	return alephFetch({
		hosts: own ? ALEPH_API_HOSTS : [apiHost],
		onDownload: ({ host, received, total, ms }) =>
			onProgress({ phase: 'bytes', detail: host, received, total, ms })
	});
}

/**
 * An Aleph that did not answer, said as that (#587); anything else unchanged.
 *
 * @param {unknown} error
 */
function alephSaid(error) {
	const tried =
		/** @type {any} */ (error)?.name === 'AlephUnavailable' && /** @type {any} */ (error).tried;
	if (!tried) return error;
	const detail = tried
		.map(
			(/** @type {{ host: string, outcome: string }} */ t) =>
				`${new URL(t.host).host}: ${t.outcome}`
		)
		.join(', ');
	return new Error(t('messages.hostedBridge.alephDown', { detail }));
}

/**
 * What the guest must prove before anything goes to it: the measurement this
 * browser computes from Aleph's published SEV-SNP runtime and the owner's
 * address – or, in an E2E build, the one the test names, with a check of
 * that measurement only (the fake agent's reports carry no AMD signature, as
 * in bridge/test/support/fake-attest-agent.js).
 *
 * @param {{ owner: string, vcpus: number, apiHost: string, alephGet: typeof fetch, onProgress: (p: any) => void }} p
 * @returns {Promise<{ wasm: any, published: any, verify: any }>}
 */
async function guestPins({ owner, vcpus, apiHost, alephGet, onProgress }) {
	const hosted = await import('../integrations/hosted-bridge.js');
	const wasm = await import('@le-space/attest-wasm/pkg/relay_button_attest.js');
	await wasm.default();
	if (import.meta.env.VITE_E2E === 'true') {
		const pins = globalThis.localStorage?.getItem(hosted.E2E_HOSTED_PINS_KEY);
		if (pins) {
			const verify = async (/** @type {any} */ { report, expectedMeasurements }) => {
				const m = Array.from(report.subarray(0x90, 0xc0), (/** @type {number} */ b) =>
					b.toString(16).padStart(2, '0')
				).join('');
				if (!expectedMeasurements.includes(m)) throw new Error('measurement not pinned');
				return { verified: true, measurement: m, policy: '0x30000', launchTcb: {} };
			};
			return { wasm, published: JSON.parse(pins), verify };
		}
	}
	const { confidentialTrustedExecution } = await import('@le-space/attest-wasm/instance');
	const published = await confidentialTrustedExecution({
		wasm,
		owner,
		vcpus,
		apiHost,
		fetch: alephGet,
		onProgress
	}).catch((e) => {
		throw alephSaid(e);
	});
	return { wasm, published, verify: undefined };
}

/**
 * The auto-stop the books keep for their hosted bridge (#1059), or null when
 * it is off.
 *
 * @returns {Promise<import('../integrations/hosted-auto-stop.js').AutoStop | null>}
 */
export async function hostedAutoStop() {
	if (!ctx.session?.store) return null;
	const as = await import('../integrations/hosted-auto-stop.js');
	return as.autoStopSetting(await getSetting(ctx.session.store.settings, as.AUTO_STOP_SETTING));
}

/**
 * The secret `auto_stop` for the VM `hash`: the kept setting and a FORGET of
 * exactly this VM, signed here with the books' key for `payer` – the key
 * itself, or Le Space's sub-account whose delegate it is. Aleph checks that
 * right when the VM sends it. The "off" value when auto-stop is off.
 * `setting` is what the VM gets; the kept one when not given.
 *
 * @param {{ hash: string, payer: string, key: Uint8Array, owner: string, setting?: import('../integrations/hosted-auto-stop.js').AutoStop | null }} p
 */
async function autoStopSecretFor({ hash, payer, key, owner, setting: given }) {
	const as = await import('../integrations/hosted-auto-stop.js');
	const setting = given === undefined ? await hostedAutoStop() : given;
	if (!setting) return as.autoStopSecret(null);
	const vm = await import('../integrations/hosted-vm.js');
	const { alephEndpoints } = await import('../backup/keeper.js');
	const { alephSign } = await import('../backup/aleph-signer.js');
	const message = await vm.signedMessage({
		type: 'FORGET',
		content: vm.forgetContent(payer, hash, undefined, as.SELF_STOP_REASON),
		sign: async (/** @type {string} */ payload) => alephSign(key, payload),
		sender: owner
	});
	return as.autoStopSecret(setting, { forget: { api: alephEndpoints().apiHost, message } });
}

/**
 * Keep the hosted bridge's auto-stop (#1059) in the sealed settings – only
 * an owner's device – and hand it to the running VM at once, with a new
 * FORGET, after attesting it again. `handedOver` says whether it reached
 * the VM; `error` why not, when it was tried. What the VM holds is recorded
 * with it only when it took the setting (#1073): after a hand-over that
 * failed, the books still say that it stops by the earlier one, or not at all.
 *
 * @param {unknown} raw `{ idleMinutes, dailyAt, tz, postponeUntil }`; null or nothing valid: off
 * @returns {Promise<{ setting: import('../integrations/hosted-auto-stop.js').AutoStop | null, handedOver: boolean, error?: string }>}
 */
export async function keepHostedAutoStop(raw) {
	if (!ctx.session?.store || ctx.app.member)
		throw new Error(t('messages.hostedSettings.ownerOnly'));
	const as = await import('../integrations/hosted-auto-stop.js');
	const { keepAutoStop } = await import('./core/hosted/auto-stop.js');
	const settings = ctx.session.store.settings;
	/** The VM the hand-over went to: what it holds is recorded with that one only. */
	let handedTo = '';
	const kept = await keepAutoStop(as.autoStopSetting(raw), {
		saveWanted: (setting) => setSetting(settings, as.AUTO_STOP_SETTING, setting ?? { off: true }),
		handOver: async (setting) => {
			handedTo = (await hostedBridgeRecord())?.instance ?? '';
			return handOverHostedAutoStop(setting);
		},
		noteHanded: async (handed) => {
			const record = await readHostedRecord(settings);
			if (record?.instance && record.instance === handedTo)
				await writeHostedRecord(settings, /** @type {any} */ ({ ...record, autoStop: handed }));
		},
		now: Date.now
	});
	const { error, ...done } = kept;
	return error === undefined
		? done
		: { ...done, error: error instanceof Error ? error.message : String(error) };
}

/**
 * Hand the kept auto-stop to the running VM the books unlocked: Aleph's
 * INSTANCE held against the published image and pins as at the unlock, the
 * guest attested again through the relay's /attest, and only then the
 * secret `auto_stop`, signed by the owner's key. False when no VM of these
 * books runs unlocked. `setting` is what it gets; the kept one when not given.
 *
 * @param {import('../integrations/hosted-auto-stop.js').AutoStop | null} [setting]
 * @returns {Promise<boolean>}
 */
export async function handOverHostedAutoStop(setting) {
	refuseWhilePaused();
	const record = await hostedVmRecord();
	const kept = await hostedBridgeRecord();
	if (!record || record.stoppedAt || kept?.instance !== record.instance) return false;
	if (!ctx.session?.online) throw new Error(t('messages.bridge.needsSync'));
	const hosted = await import('../integrations/hosted-bridge.js');
	const { alephEndpoints } = await import('../backup/keeper.js');
	const { alephSign } = await import('../backup/aleph-signer.js');
	const { key, owner } = await hostedOwner();
	const { apiHost } = alephEndpoints();
	const relayUrl = hosted.attestUrlOf(ctx.session.relays ?? []);
	if (!relayUrl) throw new Error(t('messages.hostedBridge.noRelay'));
	const alephGet = await alephFetchFor(apiHost, () => {});
	const hash = record.instance;
	const { content, crn, vcpus } = await hosted
		.fetchInstance(hash, { apiHost, fetch: alephGet })
		.catch((e) => {
			throw alephSaid(e);
		});
	const { wasm, published, verify } = await guestPins({
		owner,
		vcpus,
		apiHost,
		alephGet,
		onProgress: () => {}
	});
	const image = typeof record.image === 'string' ? record.image : hosted.HOSTED_IMAGE;
	const { payerOf } = await import('./core/hosted/payer.js');
	const recorded = payerOf({ owner, record, instance: hash }).address;
	const payers = [owner, ...(recorded === owner ? [] : [recorded])];
	const pins = hosted.releaseCheck({ instance: content, published, image, owner, payers });
	const secret = await autoStopSecretFor({
		hash,
		payer: payerOf({ owner, content, record, instance: hash }).address,
		key,
		owner,
		setting
	});
	const { attestGuest, injectSecrets, websocketTransport } = await import(
		'@le-space/attest-wasm/ratls'
	);
	const url = `${relayUrl}${relayUrl.includes('?') ? '&' : '?'}crn=${crn}&vm=${hash}`;
	// As unlockInstance attests (AMD's key service through the browser's own fetch), then the secret.
	const attested = await attestGuest(
		/** @type {any} */ ({
			wasm,
			transport: websocketTransport(url),
			...pins,
			...(verify ? { verify } : {})
		})
	);
	try {
		await injectSecrets({
			wasm,
			attested,
			secrets: { auto_stop: secret },
			sign: async (/** @type {string} */ payload) => alephSign(key, payload)
		});
	} finally {
		attested.channel.close();
	}
	return true;
}

/**
 * "Gehostete Bridge" (Integrationen → Bridge, #585): attest the bridge's VM
 * from this browser and unlock it, paired in the same step
 * (integrations/hosted-bridge.js). The VM is the books' Aleph key's: the
 * measurement names it and it signs the unlock. It is paid by that key or by
 * `payer` (Le Space's sub-account for these books; asked of Le Space Credits
 * when not given and they are switched on). The passphrase is the image's:
 * typed here for the shared image, derived here for a VM started from the
 * books' own image (#777); kept nowhere either way. The bridge's peer key is made here once per VM
 * and kept in the sealed settings, so a restart unlocks the same bridge again.
 *
 * `attempts` is how often the guest is asked before giving up (attest-wasm's
 * own patience when not given); `signal` cancels the waiting between them.
 * An error trying again will not help with is marked `fatal`
 * (integrations/hosted-unlock.js).
 *
 * @param {{ instance: string, passphrase?: string, payer?: string, attempts?: number, signal?: AbortSignal, onProgress?: (p: { phase: string, detail: string }) => void }} p
 * @returns {Promise<{ peerId: string, host: string, measurement: string }>}
 */
export async function unlockHostedBridge({
	instance,
	passphrase,
	payer,
	attempts,
	signal,
	onProgress = () => {}
}) {
	const { fatal, pause } = await import('../integrations/hosted-unlock.js');
	refuseWhilePaused();
	// It hands the VM the accounts and the node key only the owner's device opens (restricted-settings.js).
	if (ctx.app.member) throw fatal(t('messages.hostedBridge.unlockOwnerOnly'));
	if (
		!ctx.session?.online ||
		!ctx.session.bridgeAuthBase ||
		!ctx.deviceSync ||
		!ctx.bridgeConsumer
	) {
		throw fatal(t('messages.bridge.needsSync'));
	}
	const hosted = await import('../integrations/hosted-bridge.js');
	const { ensureBackupKey, alephEndpoints } = await import('../backup/keeper.js');
	const { alephAddressOf, alephSign } = await import('../backup/aleph-signer.js');
	const { twoN6Host } = await import('../ucep/net.js');
	const { knownDevices } = await import('../sync/device-sync.js');
	const { setBridgeNode } = await import('../sync/remote-bridge.js');
	const { bridgeAuthKeyOf } = await import('../database-keys.js');
	const { generateKeyPair, privateKeyFromProtobuf, privateKeyToProtobuf } = await import(
		'@libp2p/crypto/keys'
	);
	const { peerIdFromPrivateKey } = await import('@libp2p/peer-id');

	const hash = instance.trim();
	if (!hosted.isInstanceHash(hash)) throw fatal(t('messages.hostedBridge.notInstance'));
	const settings = ctx.session.store.settings;
	// Started here from the books' own image (#777): that image, and its passphrase derived, not typed.
	const started = await hostedVmRecord();
	const ownImage =
		started?.instance === hash &&
		typeof started?.image === 'string' &&
		typeof started?.plainSha256 === 'string'
			? { store: started.image, plainSha256: started.plainSha256 }
			: null;
	if (ownImage) passphrase = await ownImagePassphrase(ownImage.plainSha256);
	if (!passphrase) throw fatal(t('messages.hostedBridge.noPassphrase'));
	// The books' key, made on the owner's device as for the backup; a member's device waits for it (#613).
	const ownerKey = await ensureBackupKey(settings, { create: !ctx.app.member });
	if (!ownerKey) throw fatal(t('messages.hostedBridge.noAlephKey'));
	const owner = alephAddressOf(ownerKey);
	const { apiHost } = alephEndpoints();
	const relayUrl = hosted.attestUrlOf(ctx.session.relays ?? []);
	if (!relayUrl) throw fatal(t('messages.hostedBridge.noRelay'));

	onProgress({ phase: 'instance', detail: hash });
	const alephGet = await alephFetchFor(apiHost, onProgress);
	const { content, crn, vcpus } = await hosted
		.fetchInstance(hash, { apiHost, fetch: alephGet })
		.catch((e) => {
			throw alephSaid(e);
		});
	// Paid by another account than the books' key: the one the books recorded at this VM's
	// start, or Le Space's sub-account for these books as Le Space Credits name it – asked only
	// when the record does not say, and "no answer" said as that (#1072, core/hosted/payer.js).
	const payerRule = await import('./core/hosted/payer.js');
	const payers = await payerRule
		.acceptedPayers(
			{ owner, instance: hash, paidBy: content?.address, given: payer, record: started },
			{ packageAccount: () => leSpaceVmAccount(ownerKey) }
		)
		.catch((e) => {
			if (/** @type {any} */ (e)?.code !== 'CREDITS_UNANSWERED') throw e;
			const error = new Error(t('messages.hostedBridge.creditsUnanswered'), { cause: e });
			/** @type {any} */ (error).code = 'CREDITS_UNANSWERED';
			throw error;
		});
	const { wasm, published, verify } = await guestPins({
		owner,
		vcpus,
		apiHost,
		alephGet,
		onProgress
	});

	// The bridge's own peer key: the one made for this VM before, or a new one.
	const kept = await readHostedRecord(settings);
	const peerKey =
		kept?.instance === hash && typeof kept?.peerKey === 'string'
			? privateKeyFromProtobuf(Uint8Array.from(atob(kept.peerKey), (c) => c.charCodeAt(0)))
			: await generateKeyPair('Ed25519');
	const peerKeyBytes = privateKeyToProtobuf(peerKey);
	const peerId = peerIdFromPrivateKey(peerKey).toString();

	const saved = (await readBridgeRecord(settings)) ?? {};
	const keyGeneration = keyGenerationOf(saved);
	const authKey = await bridgeAuthKeyOf(ctx.session.bridgeAuthBase, keyGeneration);
	const records = await settings.list({ includeDeleted: true });
	const { whose } = await import('../members/whose.js');
	const members = whose(records);
	// Own devices, and a writing member's the owner let use the bridge (#641, #579): as at a handover.
	const own = knownDevices(records)
		.filter((d) => !d.bridge && members.mayUseBridge(d.peerId))
		.map((d) => d.peerId);
	const host = twoN6Host(hash);
	const secrets = hosted.hostedSecrets({
		host,
		authKey,
		peerKey: peerKeyBytes,
		relays: ctx.session.relays ?? [],
		devices: [ctx.session.peerId, ...own]
	});
	// What else it starts with (#728): the accounts and settings kept for a hosted bridge.
	const { withHostedSettings } = await import('../integrations/hosted-settings.js');
	const startWith = withHostedSettings(secrets, await ctx.keptHostedSettings());
	// The auto-stop (#1059): the setting and this VM's FORGET, signed here for its payer. Only on
	// an owner's device (a member's holds no key to sign with), and only while it fits the
	// agent's limit; without it the VM runs until it is stopped – and the books record that
	// this VM holds none, and why (#1073).
	const autoStops = await import('./core/hosted/auto-stop.js');
	const { MAX_GUEST_SECRETS } = await import('../integrations/hosted-auto-stop.js');
	const wantedAutoStop = await hostedAutoStop();
	const autoStopPlan = autoStops.handOverPlan({
		wanted: wantedAutoStop,
		member: Boolean(ctx.app.member),
		secrets: Object.keys(startWith).length,
		max: MAX_GUEST_SECRETS
	});
	if (autoStopPlan.hand) {
		startWith.auto_stop = await autoStopSecretFor({
			hash,
			payer: payerRule.payerOf({ owner, content }).address,
			key: ownerKey,
			owner,
			setting: wantedAutoStop
		});
	}

	signal?.throwIfAborted();
	const nodesOf = await import('../integrations/hosted-nodes.js');
	/** What the books remember about nodes, changed and kept; never in the way of the unlock. */
	const rememberNode = async (
		/** @type {(h: import('../integrations/hosted-nodes.js').NodeHistory) => import('../integrations/hosted-nodes.js').NodeHistory} */ change
	) => {
		try {
			const history = nodesOf.nodeHistoryOf(await getSetting(settings, nodesOf.NODES_SETTING));
			await setSetting(settings, nodesOf.NODES_SETTING, change(history));
		} catch {
			// A device that may not write the settings: the next one remembers.
		}
	};
	const result = await hosted
		.unlockHosted({
			instance: content,
			published,
			image: ownImage?.store ?? hosted.HOSTED_IMAGE,
			owner,
			payers,
			wasm,
			relayUrl,
			crnHash: crn,
			instanceItemHash: hash,
			passphrase,
			secrets: startWith,
			sign: async (/** @type {string} */ payload) => alephSign(ownerKey, payload),
			onProgress,
			sleep: (/** @type {number} */ ms) => pause(ms, signal),
			...(attempts ? { attempts } : {}),
			...(verify ? { verify } : {})
		})
		.catch(async (/** @type {unknown} */ e) => {
			// AMD has no certificate for this node's processor and firmware: the attestation
			// cannot be checked, so nothing went to the VM. Said plainly, and the node remembered.
			if (!nodesOf.isUnverifiableNode(e)) throw e;
			if (crn) await rememberNode((h) => nodesOf.noteUnverifiable(h, crn, isoNow()));
			const { reasonOf } = await import('../integrations/hosted-unlock.js');
			const error = fatal(t('messages.hostedBridge.nodeUnverifiable'));
			/** @type {any} */ (error).code = 'NODE_UNVERIFIABLE';
			/** @type {any} */ (error).detail = reasonOf(e);
			throw error;
		});
	const attestedAt = isoNow();
	if (crn) await rememberNode((h) => nodesOf.noteUnlocked(h, crn, attestedAt));
	await writeHostedRecord(settings, {
		instance: hash,
		host,
		peerId,
		peerKey: btoa(String.fromCharCode(...peerKeyBytes)),
		measurement: result.measurement,
		attestedAt,
		autoStop: autoStops.handedAtUnlock(autoStopPlan, wantedAutoStop, attestedAt)
	});
	// The books' bridge from now on, as after a handover.
	ctx.session.bridgeAuth.peerId = peerId;
	ctx.session.bridgeAuth.key = authKey;
	setBridgeNode({ peerId });
	await writeBridgeRecord(settings, {
		token: null,
		...saved,
		peerId,
		keyGeneration,
		nodePairedAt: attestedAt
	});
	const addrs = [`/dns4/${host}/tcp/443/tls/ws/p2p/${peerId}`];
	await ctx.deviceSync.addDevice(peerId, t('messages.hostedBridge.deviceLabel'), {
		bridge: true,
		addrs,
		hosted: { host }
	});
	return { peerId, host, measurement: result.measurement };
}

/**
 * The hosted bridge's VM as the books last recorded it (#587): which
 * instance, on which node, since when, at what price; null when none.
 */
export async function hostedVmRecord() {
	if (!ctx.session?.store) return null;
	return /** @type {any} */ (await readHostedVmRecord(ctx.session.store.settings));
}

/**
 * The books' own image of the hosted bridge (#777), as built from this
 * browser: its STORE and the plain image it was made from; null while there
 * is none. Its passphrase is in no record: it is derived when needed.
 */
export async function hostedOwnImage() {
	if (!ctx.session?.store) return null;
	const { IMAGE_SETTING, ownImageOf } = await import('../integrations/hosted-image.js');
	return ownImageOf(await getSetting(ctx.session.store.settings, IMAGE_SETTING));
}

/** The passphrase of the books' own image made from `plainSha256`, derived here, never kept. @param {string} plainSha256 */
export async function ownImagePassphrase(plainSha256) {
	if (!ctx.session?.imageBase) throw new Error(t('messages.hostedBridge.ownImageOwnerOnly'));
	const { deriveImagePassphrase } = await import('../database-keys.js');
	return deriveImagePassphrase(ctx.session.imageBase, plainSha256);
}

/** The books' key as the app key the shared VM code signs with. @param {Uint8Array} key @param {string} owner */
async function alephAppKey(key, owner) {
	const { alephSign } = await import('../backup/aleph-signer.js');
	return {
		address: owner,
		signMessage: async (/** @type {{ message: string }} */ { message }) => alephSign(key, message)
	};
}

/**
 * The builder noted in the settings, and how to clear it away: what the build
 * lock needs to tell a closed window's builder from one that still builds
 * (@le-space/sealed-image/build-lock). One build per books' key at a time.
 */
async function hostedBuildGuard() {
	const { BUILDER_SETTING } = await import('../integrations/hosted-image.js');
	const settings = /** @type {any} */ (ctx.session).store.settings;
	return {
		name: (await hostedOwner()).owner.toLowerCase(),
		readNote: async () => {
			const left = /** @type {any} */ (await getSetting(settings, BUILDER_SETTING));
			// A note from before the lock has only `startedAt`.
			return left?.vprogram ? { ...left, at: left.at ?? left.startedAt } : null;
		},
		cleanUp: forgetNotedBuilder
	};
}

/**
 * A builder a window closed during a build left on Aleph (#777): forgotten
 * now, so it costs no longer than until the card opens again. One that still
 * builds, in another window or on another device, is left alone. Quiet: a
 * device that may not write the settings leaves it to the next one.
 */
export async function forgetLeftHostedBuilder() {
	if (!ctx.session?.store || !ctx.session.online || ctx.app.member || networkPause()) return;
	const { BUILDER_SETTING } = await import('../integrations/hosted-image.js');
	// Nothing noted, nothing to do: the guard would ask for the books' Aleph key, and make one.
	const left = /** @type {any} */ (await getSetting(ctx.session.store.settings, BUILDER_SETTING));
	if (!left?.vprogram) return;
	const { cleanUpLeftBuild } = await import('@le-space/sealed-image/build-lock');
	await cleanUpLeftBuild(await hostedBuildGuard());
}

/** @param {any} left the note of a builder nobody builds on any more */
async function forgetNotedBuilder(left) {
	const { BUILDER_SETTING, forgetLeftBuilder } = await import('../integrations/hosted-image.js');
	const { alephEndpoints } = await import('../backup/keeper.js');
	const { poster } = await import('@le-space/aleph-vm');
	const { key, owner } = await hostedOwner();
	const { apiHost } = alephEndpoints();
	const forgotten = await forgetLeftBuilder({
		app: await alephAppKey(key, owner),
		payer: typeof left.payer === 'string' ? left.payer : owner,
		vprogram: left.vprogram,
		post: poster({ api: apiHost, fetch: await alephFetchFor(apiHost, () => {}) })
	}).catch(() => false);
	if (forgotten)
		await setSetting(/** @type {any} */ (ctx.session).store.settings, BUILDER_SETTING, null).catch(
			() => {}
		);
}

/**
 * What Aleph wants in reserve before it starts the builder, and what the
 * books' key holds: a day of the builder besides what the key pays for
 * already (a VM it runs itself).
 *
 * @param {{ owner: string, apiHost: string, running: any }} p
 */
async function buildReserve({ owner, apiHost, running }) {
	const vm = await import('../integrations/hosted-vm.js');
	const image = await import('../integrations/hosted-image.js');
	const spending =
		running && !running.stoppedAt && running.payer === owner
			? Number(running.creditsPerHour) || 0
			: 0;
	const needed = image.creditsNeededForBuild({ spendingPerHour: spending });
	// Aleph's second host when the first does not answer; an address neither
	// host knows (404 from both) holds nothing.
	const credits = await vm
		.creditsOf(owner, { apiHost, fetch: await alephFetchFor(apiHost, () => {}) })
		.catch((e) => {
			const tried = /** @type {any} */ (e)?.name === 'AlephUnavailable' && e.tried;
			if (tried?.length && tried.every((/** @type {any} */ x) => x.outcome === 'HTTP 404'))
				return 0;
			throw e;
		});
	return { credits, needed };
}

/**
 * Whether the books' key can pay a build now, for the card before the click:
 * its credits and the reserve Aleph wants; null when that cannot be asked
 * (no books open, a member's device, Aleph not answering).
 *
 * @returns {Promise<{ credits: number, needed: number, address: string } | null>}
 */
export async function hostedBuildReserve() {
	if (!ctx.session?.online || !ctx.session.store || !ctx.session.imageBase || ctx.app.member)
		return null;
	if (networkPause()) return null;
	try {
		const { alephEndpoints } = await import('../backup/keeper.js');
		const { owner } = await hostedOwner();
		const { apiHost } = alephEndpoints();
		const r = await buildReserve({ owner, apiHost, running: await hostedVmRecord() });
		return { ...r, address: owner };
	} catch {
		return null;
	}
}

/**
 * "Bridge-Image bauen" (#777): the books' own image of the hosted bridge,
 * sealed by an attested builder with a passphrase derived here, stored on
 * Aleph as a STORE of the books' key and paid by it. Only with the books' own
 * key as payer: a build through Le Space's plan is not offered yet. The next
 * start uses this image and unlocks it without a typed passphrase.
 *
 * @param {BuildOptions} [p]
 */
export async function buildHostedImage(p = {}) {
	refuseWhilePaused();
	if (!ctx.session?.online || !ctx.session.store) throw new Error(t('messages.bridge.needsSync'));
	if (!ctx.session.imageBase || ctx.app.member)
		throw new Error(t('messages.hostedBridge.ownImageOwnerOnly'));
	const { BuildRunningError, runBuildExclusively } = await import(
		'@le-space/sealed-image/build-lock'
	);
	return runBuildExclusively(await hostedBuildGuard(), () => buildUnderLock(p)).catch((e) => {
		if (!(e instanceof BuildRunningError)) throw e;
		throw new Error(
			t(
				e.where === 'here'
					? 'messages.hostedBridge.ownImageBuildingHere'
					: 'messages.hostedBridge.ownImageBuildingElsewhere'
			)
		);
	});
}

/** @typedef {{ signal?: AbortSignal, onProgress?: (p: { phase: string, detail?: string, received?: number, total?: number | null, step?: string, data?: Record<string, any> }) => void }} BuildOptions */

/** The build itself, while no other window builds. @param {BuildOptions} [p] */
async function buildUnderLock({ signal, onProgress = () => {} } = {}) {
	const session = /** @type {any} */ (ctx.session);
	const hosted = await import('../integrations/hosted-bridge.js');
	const image = await import('../integrations/hosted-image.js');
	const { alephEndpoints } = await import('../backup/keeper.js');
	const { noteOf } = await import('@le-space/sealed-image/build-lock');
	const { key, owner } = await hostedOwner();
	const { apiHost } = alephEndpoints();
	const settings = session.store.settings;
	const running = await hostedVmRecord();

	const first = hosted.attestUrlOf(session.relays ?? []);
	/** @type {string[]} */
	const relays = [...(first ? [first] : []), ...image.attestUrlsOf(session.relays ?? [])].filter(
		(u, i, all) => all.indexOf(u) === i
	);
	if (!relays.length) throw new Error(t('messages.hostedBridge.noRelay'));

	const { credits, needed } = await buildReserve({ owner, apiHost, running });
	if (credits < needed) {
		throw new Error(
			t('messages.hostedBridge.ownImageFewCredits', {
				needed: needed.toLocaleString(intlLocale()),
				credits: Math.floor(credits).toLocaleString(intlLocale())
			})
		);
	}

	const appKey = await alephAppKey(key, owner);
	signal?.throwIfAborted();
	/** What went wrong, in the card's words; the package's own message stays for the technical view. */
	const failed = (/** @type {unknown} */ e) => {
		const code = String(/** @type {any} */ (e)?.code ?? '');
		const message = e instanceof Error ? e.message : String(e);
		const why = /measurement|policy|signature|rejected/i.test(message)
			? 'attestation'
			: code === 'refused'
				? 'refused'
				: code === 'unreachable' || code === 'no-relay'
					? 'unreachable'
					: /^(upload-refused|upload-broken|store-rejected|other-image)$/.test(code)
						? 'upload'
						: 'other';
		const error = new Error(
			t('messages.hostedBridge.ownImageFailed', {
				reason: t(`messages.hostedBridge.ownImageWhy.${why}`)
			})
		);
		/** @type {any} */ (error).detail = message;
		/** @type {any} */ (error).code = code;
		return error;
	};
	const built = await image
		.buildBridgeImage({
			imageBase: session.imageBase,
			app: appKey,
			relays,
			apiHost,
			// Aleph's second host when the first does not answer (aleph-fetch.js).
			fetch: await alephFetchFor(apiHost, () => {}),
			attest: async () => {
				const wasm = await import('@le-space/attest-wasm/pkg/relay_button_attest.js');
				await wasm.default();
				const { attestGuest, websocketTransport } = await import('@le-space/attest-wasm/ratls');
				return {
					attestGuest,
					wasm,
					relayTransports:
						(/** @type {string[]} */ [relay]) =>
						(/** @type {string} */ route) =>
							websocketTransport(`${relay}${route}`)
				};
			},
			onStarted: async (/** @type {string} */ vprogram) => {
				await setSetting(settings, image.BUILDER_SETTING, {
					vprogram,
					payer: owner,
					...noteOf()
				});
			},
			onForgotten: async () => {
				await setSetting(settings, image.BUILDER_SETTING, null);
			},
			onProgress: ({ step, data = {} }) => {
				// `step` and `data` as the build reported them, for the journey view (@le-space/build-journey).
				if (step === 'fetch' || step === 'upload') {
					onProgress({
						phase: `ownImage.${step}`,
						detail: String(data.host ?? ''),
						received: Number(data.got ?? 0),
						total: Number(data.size ?? 0) || null,
						step,
						data
					});
				} else onProgress({ phase: `ownImage.${step}`, detail: '', step, data });
			}
		})
		.catch((e) => {
			throw failed(e);
		});
	await setSetting(settings, image.IMAGE_SETTING, { ...built, payer: owner });
	return built;
}

/** Where Aleph's node list is read: Aleph's, or in an E2E build the fake Aleph's. */
async function hostedNodeList() {
	const vm = await import('../integrations/hosted-vm.js');
	if (import.meta.env.VITE_E2E === 'true') {
		const { E2E_ALEPH_URL_KEY } = await import('../backup/keeper.js');
		const base = globalThis.localStorage?.getItem(E2E_ALEPH_URL_KEY);
		if (base) return { url: `${base}/crns.json`, loopback: true };
	}
	return { url: vm.CRN_LIST, loopback: false };
}

/**
 * What the books remember about nodes (sealed settings): which could not be
 * attested and when, and where the last unlock held.
 *
 * @returns {Promise<import('../integrations/hosted-nodes.js').NodeHistory>}
 */
export async function hostedNodeHistory() {
	const { NODES_SETTING, nodeHistoryOf } = await import('../integrations/hosted-nodes.js');
	return nodeHistoryOf(
		ctx.session?.store ? await getSetting(ctx.session.store.settings, NODES_SETTING) : null
	);
}

/** The confidential nodes a hosted bridge can start on, best first (#587). */
export async function hostedNodes() {
	refuseWhilePaused();
	const { loadNodes } = await import('../integrations/hosted-vm.js');
	return loadNodes(await hostedNodeList());
}

/**
 * The books' Aleph key and its address, on a device that may start a VM.
 * @returns {Promise<{ key: Uint8Array, owner: string }>}
 */
async function hostedOwner() {
	if (!ctx.session?.store) throw new Error(t('messages.bridge.needsSync'));
	const { ensureBackupKey } = await import('../backup/keeper.js');
	const { alephAddressOf } = await import('../backup/aleph-signer.js');
	const key = await ensureBackupKey(ctx.session.store.settings, { create: !ctx.app.member });
	if (!key) throw new Error(t('messages.hostedBridge.noAlephKey'));
	return { key, owner: alephAddressOf(key) };
}

/** A Le Space Credits client for the books, or null while the person has not switched them on. */
async function creditsClientOf(/** @type {Uint8Array} */ key) {
	if (!ctx.session?.store) return null;
	const { ON_SETTING, createCreditsClient } = await import('../credits/credits.js');
	if ((await getSetting(ctx.session.store.settings, ON_SETTING)) !== true) return null;
	return createCreditsClient({ key });
}

/**
 * Le Space's sub-account that pays these books' VM, as Le Space Credits name
 * it; null when Credits are off or name none.
 *
 * @param {Uint8Array} key the books' Aleph key
 */
async function leSpaceVmAccount(key) {
	const client = await creditsClientOf(key);
	const owner = client ? (await client.balance())?.vm?.owner : null;
	return typeof owner === 'string' && /^0x[0-9a-fA-F]{40}$/.test(owner) ? owner : null;
}

/**
 * What the hosted bridge card shows of Le Space Credits (#587): whether they
 * are on, the balance in credits, the plan and the hours it holds, and the
 * declaration on withdrawal for choosing a plan. Null fields when Credits are
 * off. When they are on and the service does not answer, it throws with the
 * code `CREDITS_UNANSWERED` (#1072): that is not "off", and the card says so.
 */
export async function hostedCredits() {
	refuseWhilePaused();
	const { key } = await hostedOwner();
	const client = await creditsClientOf(key);
	if (!client)
		return {
			on: false,
			credits: null,
			plan: null,
			hoursLeft: null,
			periodEnd: null,
			termsDue: false,
			withdrawal: null
		};
	const { termsOf } = await import('../credits/credits.js');
	const balance = await client.balance().catch((e) => {
		const error = new Error(t('messages.hostedBridge.creditsUnanswered'), { cause: e });
		/** @type {any} */ (error).code = 'CREDITS_UNANSWERED';
		throw error;
	});
	const plan = balance?.package ?? null;
	// The declaration on withdrawal a plan from the balance may come with
	// (le-space-credits#119); only needed while no plan runs.
	const withdrawal = plan ? null : ((await client.terms().catch(() => null))?.withdrawal ?? null);
	return {
		on: true,
		credits: Number(balance?.credits ?? 0) - Number(balance?.reserved ?? 0),
		plan: plan?.id ?? null,
		hoursLeft: plan?.hours_left ?? null,
		periodEnd: plan?.period_end ?? null,
		termsDue: termsOf(balance?.terms).due,
		withdrawal
	};
}

/**
 * "Paket wählen" on the hosted bridge card: a plan of the hosted bridge, paid
 * from the books' balance at Le Space Credits; its first period opens now.
 *
 * @param {string} planId one of credits.js BRIDGE_PLANS
 * @param {string | null} [waiver] the version of the declaration on withdrawal the person ticked
 */
export async function chooseHostedPlan(planId, waiver) {
	refuseWhilePaused();
	const { BRIDGE_PLANS, wantsWaiver } = await import('../credits/credits.js');
	if (!BRIDGE_PLANS.some((p) => p.id === planId))
		throw new Error('not a plan of the hosted bridge');
	const { key } = await hostedOwner();
	const client = await creditsClientOf(key);
	if (!client) throw new Error(t('messages.hostedBridge.creditsOff'));
	try {
		await client.choosePlan(planId, waiver);
	} catch (e) {
		// The terms came into force since the card read the balance.
		if (/** @type {any} */ (e)?.status === 412 && /** @type {any} */ (e)?.code === 'TERMS')
			throw new Error(t('credits.terms.needed'), { cause: e });
		// A plan was withdrawn within 30 days: only with the declaration (le-space-credits#119).
		if (wantsWaiver(e)) throw new Error(t('credits.planWithdrawn'), { cause: e });
		throw e;
	}
	return hostedCredits();
}

/**
 * Le Space's sub-account for these books, with the books' key authorized to
 * start, forget and forward its VM (Le Space Credits' model A).
 *
 * @param {Uint8Array} key @param {string} owner the books' key's address
 * @returns {Promise<{ payer: string, hoursLeft: number | null }>}
 */
async function authorizeLeSpacePayer(key, owner) {
	const client = await creditsClientOf(key);
	if (!client) throw new Error(t('messages.hostedBridge.creditsOff'));
	let answer;
	try {
		answer = await client.vmAuthorize(owner);
	} catch (e) {
		if (/** @type {any} */ (e)?.code === 'NO_PLAN')
			throw new Error(t('messages.hostedBridge.noPlan'));
		// Le Space's terms are in force and not agreed to yet (credits/TermsConsent.svelte).
		if (/** @type {any} */ (e)?.status === 412 && /** @type {any} */ (e)?.code === 'TERMS')
			throw new Error(t('credits.terms.needed'), { cause: e });
		throw e;
	}
	if (!/^0x[0-9a-fA-F]{40}$/.test(String(answer?.owner ?? ''))) {
		throw new Error(t('messages.hostedBridge.noPayer'));
	}
	return { payer: answer.owner, hoursLeft: answer.hours_left ?? null };
}

/**
 * "Starten" on the "Gehostete Bridge" card (#587): ask Aleph for a
 * confidential VM of the published bridge image, owned by the books' Aleph
 * key and paid by `paidBy` – Le Space from the books' plan (its sub-account,
 * the books' key as delegate) or the books' key itself – then bring it up and
 * unlock and pair it (`continueHostedStart`). The VM is recorded, sealed,
 * before its INSTANCE is sent (#1071, core/hosted/start.js): a start that is
 * interrupted – also between the sending and Aleph's answer – leaves a record
 * the next visit settles and carries on from.
 *
 * @param {{ crn: string, passphrase?: string, paidBy?: 'lespace' | 'books', signal?: AbortSignal, onProgress?: (p: { phase: string, detail: string, attempt?: number, tries?: number }) => void }} p
 */
export async function startHostedBridge({
	crn,
	passphrase,
	paidBy = 'books',
	signal,
	onProgress = () => {}
}) {
	refuseWhilePaused();
	// Only the owner's device unlocks what it starts (unlockHostedBridge): a member's would pay for nothing.
	if (ctx.app.member) throw new Error(t('messages.hostedBridge.unlockOwnerOnly'));
	if (!ctx.session?.online || !ctx.session.bridgeAuthBase || !ctx.deviceSync) {
		throw new Error(t('messages.bridge.needsSync'));
	}
	// The books' own image (#777) when they pay themselves and have one; else the shared one.
	const own = paidBy === 'books' && !ctx.app.member ? await hostedOwnImage() : null;
	if (!own && !passphrase) throw new Error(t('messages.hostedBridge.noPassphrase'));
	const vm = await import('../integrations/hosted-vm.js');
	const hosted = await import('../integrations/hosted-bridge.js');
	const { alephEndpoints } = await import('../backup/keeper.js');
	const { alephSign } = await import('../backup/aleph-signer.js');
	const { key, owner } = await hostedOwner();
	const { apiHost } = alephEndpoints();
	const running = await hostedVmRecord();
	if (running && !running.stoppedAt) throw new Error(t('messages.hostedBridge.alreadyRunning'));

	onProgress({ phase: 'node', detail: crn });
	const node = (await hostedNodes()).find((n) => n.hash === crn);
	if (!node) throw new Error(t('messages.hostedBridge.noNode'));

	// Who pays: Le Space's sub-account for these books, or the books' key.
	let payer = owner;
	if (paidBy === 'lespace') {
		onProgress({ phase: 'payer', detail: '' });
		({ payer } = await authorizeLeSpacePayer(key, owner));
	}

	onProgress({ phase: 'measure', detail: '' });
	/** @type {any} */
	let trustedExecution = null;
	if (import.meta.env.VITE_E2E === 'true') {
		const pins = globalThis.localStorage?.getItem(hosted.E2E_HOSTED_PINS_KEY);
		if (pins) trustedExecution = JSON.parse(pins);
	}
	if (!trustedExecution) {
		const wasm = await import('@le-space/attest-wasm/pkg/relay_button_attest.js');
		await wasm.default();
		const { confidentialTrustedExecution } = await import('@le-space/attest-wasm/instance');
		trustedExecution = await confidentialTrustedExecution({
			wasm,
			owner,
			vcpus: vm.HOSTED_VM.vcpus,
			apiHost,
			fetch: await alephFetchFor(apiHost, onProgress),
			onProgress
		}).catch((e) => {
			throw alephSaid(e);
		});
	}

	const content = vm.instanceContent({
		payer,
		image: own?.store ?? hosted.HOSTED_IMAGE,
		crn,
		trustedExecution,
		name: `belege-bridge-${isoNow().slice(0, 16)}`
	});
	const sign = async (/** @type {string} */ payload) => alephSign(key, payload);
	const message = await vm.signedMessage({ type: 'INSTANCE', content, sign, sender: owner });
	// Aleph takes the VM only with a day of its price in reserve: said here, before it refuses.
	const [perHour, credits] = await Promise.all([
		vm.creditsPerHour(message, { apiHost }),
		vm.creditsOf(payer, { apiHost })
	]);
	if (perHour && credits < vm.RESERVE_HOURS * perHour) {
		throw new Error(
			t(
				paidBy === 'lespace'
					? 'messages.hostedBridge.fewHours'
					: 'messages.hostedBridge.fewCredits',
				{
					needed: (vm.RESERVE_HOURS * perHour).toLocaleString(intlLocale()),
					credits: Math.floor(credits).toLocaleString(intlLocale()),
					perHour: perHour.toLocaleString(intlLocale())
				}
			)
		);
	}

	onProgress({ phase: 'requested', detail: message.item_hash });
	const starting = await import('./core/hosted/start.js');
	const settings = ctx.session.store.settings;
	await starting
		.requestVm(
			{
				record: starting.requestedRecord({
					instance: message.item_hash,
					crn,
					nodeUrl: node.url,
					payer,
					paidBy,
					creditsPerHour: perHour,
					image: own?.store,
					plainSha256: own?.plainSha256,
					now: Date.now()
				}),
				previous: running
			},
			{
				send: () => vm.sendMessage(message, { apiHost }),
				write: (record) => writeHostedVmRecord(settings, record),
				now: Date.now
			}
		)
		.catch((e) => {
			if (!starting.isRefusal(e)) throw e;
			const error = new Error(t('messages.hostedBridge.startRefused'));
			/** @type {any} */ (error).detail = e instanceof Error ? e.message : String(e);
			throw error;
		});
	return continueHostedStart({ passphrase, signal, onProgress });
}

/**
 * From a VM Aleph has to a paired bridge: the node told, 443 forwarded, then
 * the attestation and unlock of #585. The VM boots meanwhile; until its agent
 * answers, the unlock is tried again, each try once, and the card hears which
 * try it is and why the last one failed. An answer that refuses the VM
 * (another measurement, image or owner), or an error trying again will not
 * help with (integrations/hosted-unlock.js), ends it: no secret went out.
 * `signal` cancels the waiting; the VM keeps running.
 *
 * @param {{ passphrase?: string, signal?: AbortSignal, onProgress?: (p: { phase: string, detail: string, attempt?: number, tries?: number }) => void, patience?: { tries?: number, delayMs?: number } }} p
 */
export async function continueHostedStart({
	passphrase,
	signal,
	onProgress = () => {},
	patience = {}
}) {
	refuseWhilePaused();
	const vm = await import('../integrations/hosted-vm.js');
	const { pause, reasonOf, unlockVerdict } = await import('../integrations/hosted-unlock.js');
	const { alephEndpoints } = await import('../backup/keeper.js');
	const { alephSign } = await import('../backup/aleph-signer.js');
	let record = await hostedVmRecord();
	if (!record || record.stoppedAt || !ctx.session?.store)
		throw new Error(t('messages.hostedBridge.noVm'));
	// A VM of the books' own image opens with the derived passphrase; the shared one with the typed one.
	if (!record.image && !passphrase) throw new Error(t('messages.hostedBridge.noPassphrase'));
	const settings = ctx.session.store.settings;
	const { key, owner } = await hostedOwner();
	const { apiHost } = alephEndpoints();
	const { loopback } = await hostedNodeList();
	const nodeUrl = vm.nodeUrlOf(record.nodeUrl, { loopback });
	if (!nodeUrl) throw new Error(t('messages.hostedBridge.noNode'));
	/** @type {{ tries?: number, delayMs?: number }} */
	let e2ePatience = {};
	if (import.meta.env.VITE_E2E === 'true') {
		// A test waits seconds, not minutes, for a VM that does not answer.
		try {
			e2ePatience = JSON.parse(
				globalThis.localStorage?.getItem('belege.e2e.hostedPatience') ?? '{}'
			);
		} catch {
			e2ePatience = {};
		}
	}
	const { tries = 60, delayMs = 10_000 } = { ...e2ePatience, ...patience };
	/** A node retries a failed start a few times; after three it is not going to work there. */
	const gaveUp = (/** @type {any} */ p) => Boolean(p?.failed && p.failed.attempts >= 3);

	// A start whose INSTANCE went out but was never confirmed here (#1071): Aleph says what became of it.
	const { isRequested } = await import('./core/hosted/start.js');
	for (let i = 0; isRequested(record); i++) {
		onProgress({ phase: 'requested', detail: record.instance });
		const settled = await settleRequestedVm(record).catch(() => null);
		if (settled?.state === 'not-started' || settled?.state === 'forgotten')
			throw new Error(t('messages.hostedBridge.startRefused'));
		if (settled?.state === 'running') record = settled.record;
		else if (i + 1 >= tries) throw new Error(t('messages.hostedBridge.notConfirmed'));
		else {
			await pause(delayMs, signal);
			refuseWhilePaused();
		}
	}

	onProgress({ phase: 'network', detail: record.instance });
	let placed = await vm.onNode(nodeUrl, record.instance);
	if (!placed) {
		await vm.notifyNode(nodeUrl, record.instance);
		placed = await vm.onNode(nodeUrl, record.instance);
	}
	// The account that pays the VM holds its port forwards; the books' key sends for it.
	const { payerOf } = await import('./core/hosted/payer.js');
	const payer = payerOf({ owner, record }).address;
	if (!placed?.port443) {
		const sign = async (/** @type {string} */ payload) => alephSign(key, payload);
		await vm.sendMessage(
			await vm.signedMessage({
				type: 'AGGREGATE',
				content: vm.forward443Content(payer, record.instance),
				sign,
				sender: owner
			}),
			{ apiHost }
		);
		for (let i = 0; i < tries && !placed?.port443; i++) {
			// The node gave up starting it: waiting longer will not help (#587).
			if (gaveUp(placed)) break;
			onProgress({ phase: 'network', detail: record.instance, attempt: i + 1, tries });
			await pause(delayMs, signal);
			refuseWhilePaused();
			placed = await vm.onNode(nodeUrl, record.instance);
		}
		if (gaveUp(placed)) {
			throw new Error(
				t('messages.hostedBridge.startupFailed', {
					code: placed?.failed?.code ?? '',
					attempts: placed?.failed?.attempts ?? 0
				})
			);
		}
		if (!placed?.port443) throw new Error(t('messages.hostedBridge.noPort'));
	}

	// The VM boots, and its agent answers only then.
	/** @type {unknown} */
	let last = null;
	for (let i = 0; i < tries; i++) {
		if (i) await pause(delayMs, signal);
		try {
			const done = await unlockHostedBridge({
				instance: record.instance,
				passphrase: record.image ? undefined : passphrase,
				payer,
				// This loop is the patience: one ask per try, so each try's reason is seen.
				attempts: 1,
				signal,
				onProgress
			});
			await writeHostedVmRecord(settings, {
				...record,
				unlockedAt: isoNow()
			});
			return done;
		} catch (e) {
			last = e;
			// Refused, or nothing a later try changes: say why now instead of waiting.
			if (unlockVerdict(e) === 'stop') throw e;
			onProgress({ phase: 'boot', detail: reasonOf(e), attempt: i + 1, tries });
		}
	}
	throw last;
}

/**
 * A requested record held against Aleph (#1071, core/hosted/start.js) and
 * kept as what it became. A device that may not write the settings still
 * gets the answer; the next one records it. Throws when Aleph does not answer.
 *
 * @param {any} record a requested one
 * @param {import('../integrations/hosted-vm.js').InstanceStatus} [said] Aleph's answer, when the caller has it
 */
async function settleRequestedVm(record, said) {
	const vm = await import('../integrations/hosted-vm.js');
	const { alephEndpoints } = await import('../backup/keeper.js');
	const { settleRequestedWith } = await import('./core/hosted/start.js');
	const settings = ctx.session?.store?.settings;
	return settleRequestedWith(record, {
		status: async () =>
			said ?? vm.instanceStatus(record.instance, { apiHost: alephEndpoints().apiHost }),
		write: async (next) => {
			if (settings) await writeHostedVmRecord(settings, next).catch(() => {});
		},
		now: Date.now
	});
}

/**
 * FORGET `hash` unless Aleph has forgotten it already (#1036): asked first,
 * so a second "Stoppen" – here, or after another device stopped it, or after
 * the write that followed the FORGET failed – sends nothing. A FORGET Aleph
 * refuses because the INSTANCE is forgotten meanwhile ends the same way. The
 * VM's end is the FORGET's time as Aleph has it, not now. A VM Aleph does not
 * hold and names no FORGET for (#1070: unknown to it, rejected, removed) has
 * nothing to forget either: `gone`, ended as far as the books can say, now.
 *
 * @param {{ hash: string, payerOf: () => Promise<string> }} p
 * @returns {Promise<{ stoppedAt: string, already: boolean, gone?: boolean }>}
 */
async function forgetOnce({ hash, payerOf }) {
	const vm = await import('../integrations/hosted-vm.js');
	const { alephEndpoints } = await import('../backup/keeper.js');
	const { alephSign } = await import('../backup/aleph-signer.js');
	const { key, owner } = await hostedOwner();
	const { apiHost } = alephEndpoints();
	const statusNow = () => vm.instanceStatus(hash, { apiHost }).catch(() => null);
	const before = await statusNow();
	if (before?.status === 'forgotten') {
		return { stoppedAt: before.forgottenAt ?? isoNow(), already: true };
	}
	const { alephVerdict } = await import('./core/hosted-model.js');
	if (before && alephVerdict(before.status) === 'gone') {
		return { stoppedAt: isoNow(), already: true, gone: true };
	}
	const sign = async (/** @type {string} */ payload) => alephSign(key, payload);
	const message = await vm.signedMessage({
		type: 'FORGET',
		content: vm.forgetContent(await payerOf(), hash),
		sign,
		sender: owner
	});
	try {
		await vm.sendMessage(message, { apiHost });
	} catch (e) {
		const after = await statusNow();
		if (after?.status !== 'forgotten') throw e;
		// Forgotten all the same: by this FORGET (its answer was lost), or by one before it.
		const ours = after.forgottenBy.includes(message.item_hash);
		return { stoppedAt: after.forgottenAt ?? isoNow(), already: !ours };
	}
	return { stoppedAt: isoNow(), already: false };
}

/**
 * The hosted bridge of `instance` leaves the devices, if it is the one paired.
 * With `endedAt` its unlock is recorded as ended too (#1070): a VM that was
 * unlocked by its hash has no other record that says so, and the page would
 * go on showing it as unlocked. Its peer key goes with it: that VM is gone.
 *
 * @param {string} instance @param {string} [endedAt]
 */
async function unpairHosted(instance, endedAt) {
	const paired = await hostedBridgeRecord();
	if (!paired || paired.instance !== instance) return;
	if (endedAt && !paired.stoppedAt && ctx.session?.store) {
		// A device that may not write the settings leaves it to the next one.
		await writeHostedRecord(
			ctx.session.store.settings,
			/** @type {any} */ ({ ...paired, stoppedAt: endedAt })
		).catch(() => {});
	}
	await removeEndedHostedBridge(instance);
}

/**
 * The bridge of a VM that ended leaves the devices (core/hosted/device.js):
 * tried when the VM ends, and again when device sync has started and at every
 * check against Aleph, until the books record that it left. Before, one
 * attempt that could not be made – device sync not up yet right after the
 * books were opened – left it among the devices for good. No network.
 *
 * @param {string | null} [ended] an instance that ended just now
 * @returns {Promise<'removed' | 'pending' | 'none'>}
 */
export async function removeEndedHostedBridge(ended = null) {
	if (!ctx.session?.store) return 'none';
	const settings = ctx.session.store.settings;
	const [kept, vm] = await Promise.all([readHostedRecord(settings), hostedVmRecord()]);
	const { removeEndedBridge } = await import('./core/hosted/device.js');
	const sync = ctx.deviceSync;
	return removeEndedBridge(
		{ kept: /** @type {any} */ (kept), vm, ended },
		{
			remove: sync ? (peerId) => sync.removeDevice(peerId) : null,
			// A member's device may not write the record (restricted-settings.js): the owner's does.
			write: (record) =>
				writeHostedRecord(settings, record).catch((e) => {
					if (/** @type {any} */ (e)?.name !== 'RestrictedSettingError') throw e;
				}),
			now: isoNow
		}
	);
}

/**
 * "Stoppen" (#587): FORGET the VM; its node stops and drops it, and the VM
 * keeps nothing. The books keep when it ran, for the hours used; the hosted
 * bridge leaves the devices. Works while the network is paused (see
 * `refuseWhilePaused`): what goes to Aleph is what the person asked for – the
 * question whether it is forgotten already, and the FORGET. `already` says
 * that Aleph had forgotten it before (#1036); `stoppedAt` is then that time.
 *
 * @returns {Promise<{ stoppedAt: string, already: boolean, notStarted?: boolean, gone?: boolean }>}
 */
export async function stopHostedBridge() {
	const vm = await import('../integrations/hosted-vm.js');
	const record = await hostedVmRecord();
	if (!record || record.stoppedAt || !ctx.session?.store)
		throw new Error(t('messages.hostedBridge.noVm'));
	const settings = ctx.session.store.settings;
	// A start Aleph never confirmed (#1071): when Aleph does not know it or refused it, there is
	// nothing to forget – the request is discarded. Aleph not answering is said, not guessed.
	const starting = await import('./core/hosted/start.js');
	if (starting.isRequested(record)) {
		const { alephEndpoints } = await import('../backup/keeper.js');
		const said = await vm.instanceStatus(record.instance, { apiHost: alephEndpoints().apiHost });
		if (['unknown', 'rejected', 'removing', 'removed'].includes(said.status)) {
			const discarded = starting.notStartedRecord(
				record,
				said.status === 'unknown' ? 'discarded' : 'refused',
				Date.now()
			);
			await writeHostedVmRecord(settings, discarded);
			return {
				stoppedAt: /** @type {string} */ (discarded.stoppedAt),
				already: false,
				notStarted: true
			};
		}
	}
	const done = await forgetOnce({
		hash: record.instance,
		payerOf: async () => {
			const { payerOf } = await import('./core/hosted/payer.js');
			return payerOf({ owner: (await hostedOwner()).owner, record }).address;
		}
	});
	await writeHostedVmRecord(settings, { ...record, stoppedAt: done.stoppedAt });
	await unpairHosted(record.instance);
	return done;
}

/**
 * The VM the books recorded as running, held against what Aleph says (#1036):
 * one question, only while the network is on. A VM Aleph has forgotten – on
 * another device, or a stop whose record did not reach this one – is recorded
 * as stopped at the FORGET's time, and its bridge leaves the devices.
 *
 * `state`: `none` (no record), `stopped` (recorded so), `unasked` (offline or
 * paused), `running` (Aleph holds it), `forgotten` (just recorded as stopped),
 * `gone` (Aleph does not hold it and names no FORGET: unknown to it, rejected
 * or removed – nothing is recorded, the page says so, #1070), `unreachable`
 * (Aleph did not answer); `record` is the record as it is now.
 *
 * A start whose INSTANCE went out without Aleph's answer reaching the books
 * (#1071) is settled here too: `running` once Aleph processed it (recorded as
 * started), `not-started` when Aleph refused it or never got it (recorded
 * so), `requested` while that is open.
 *
 * `unlocked` says the same of a VM that was unlocked by its hash and is not
 * the one recorded as running: its `instance` and `state` (`running`,
 * `forgotten` – recorded as the end of that unlock –, `gone`, `unreachable`),
 * or null when there is none to ask about.
 *
 * @returns {Promise<{ state: 'none' | 'stopped' | 'unasked' | 'running' | 'forgotten' | 'gone' | 'unreachable' | 'requested' | 'not-started', record: any, unlocked: { instance: string, state: 'running' | 'forgotten' | 'gone' | 'unreachable' } | null }>}
 */
export async function reconcileHostedVm() {
	// A bridge whose VM ended earlier and that could not leave the devices then.
	await removeEndedHostedBridge().catch(() => {});
	const recorded = await reconcileRecordedVm();
	return { ...recorded, unlocked: await reconcileUnlockedVm(recorded) };
}

/**
 * The VM unlocked last, when it is another one than the VM recorded as
 * running, held against Aleph (#1070): nothing else looks at it.
 *
 * @param {{ state: string, record: any }} recorded
 * @returns {Promise<{ instance: string, state: 'running' | 'forgotten' | 'gone' | 'unreachable' } | null>}
 */
async function reconcileUnlockedVm(recorded) {
	if (recorded.state === 'unasked' || networkPause() || !ctx.session?.online) return null;
	const kept = await hostedBridgeRecord();
	if (!kept || kept.stoppedAt || recorded.record?.instance === kept.instance) return null;
	const vm = await import('../integrations/hosted-vm.js');
	const { alephEndpoints } = await import('../backup/keeper.js');
	const { alephVerdict } = await import('./core/hosted-model.js');
	const instance = kept.instance;
	let said;
	try {
		said = await vm.instanceStatus(instance, { apiHost: alephEndpoints().apiHost });
	} catch {
		return { instance, state: 'unreachable' };
	}
	const verdict = alephVerdict(said.status);
	if (verdict === 'held') return { instance, state: 'running' };
	// Only a FORGET ends it in the books; "gone" is said, and the person ends it with "Stoppen".
	if (verdict === 'forgotten') await unpairHosted(instance, said.forgottenAt ?? isoNow());
	return { instance, state: verdict };
}

/** @returns {Promise<{ state: 'none' | 'stopped' | 'unasked' | 'running' | 'forgotten' | 'gone' | 'unreachable' | 'requested' | 'not-started', record: any }>} */
async function reconcileRecordedVm() {
	const record = await hostedVmRecord();
	if (!record) return { state: 'none', record: null };
	if (record.stoppedAt) return { state: 'stopped', record };
	if (networkPause() || !ctx.session?.online) return { state: 'unasked', record };
	const vm = await import('../integrations/hosted-vm.js');
	const { alephEndpoints } = await import('../backup/keeper.js');
	const { apiHost } = alephEndpoints();
	/** @type {import('../integrations/hosted-vm.js').InstanceStatus} */
	let said;
	try {
		said = await vm.instanceStatus(record.instance, { apiHost });
	} catch {
		return { state: 'unreachable', record };
	}
	// A start Aleph never confirmed to the books is settled by its own rule (#1071): unknown
	// to Aleph is "not arrived yet" there, not "gone".
	const starting = await import('./core/hosted/start.js');
	if (starting.isRequested(record)) {
		const settled = await settleRequestedVm(record, said);
		if (settled.state !== 'forgotten') return { state: settled.state, record: settled.record };
	}
	const { alephVerdict } = await import('./core/hosted-model.js');
	const verdict = alephVerdict(said.status);
	if (verdict !== 'forgotten') return { state: verdict === 'held' ? 'running' : 'gone', record };
	// The VM's own FORGET (#1059): stopped when Aleph received it, by itself.
	const { selfForgetOf } = await import('../integrations/hosted-auto-stop.js');
	const own = selfForgetOf(said.forgets ?? [], record.instance);
	const stopped = {
		...record,
		stoppedAt: own?.at ?? said.forgottenAt ?? isoNow(),
		...(own ? { stoppedItself: true } : {})
	};
	// A device that may not write the settings still shows it stopped; the next one records it.
	if (ctx.session?.store)
		await writeHostedVmRecord(ctx.session.store.settings, stopped).catch(() => {});
	await unpairHosted(record.instance);
	return { state: 'forgotten', record: stopped };
}

/**
 * The VMs the books' Aleph key started that Aleph still holds (#587), newest
 * first, with the node each runs on as Aleph's node list names it, and
 * whether it is the one these books recorded or unlocked.
 *
 * @returns {Promise<Array<import('../integrations/hosted-vm.js').OwnInstance & { nodeName: string | null, nodeUrl: string | null, known: boolean }>>}
 */
export async function hostedInstances() {
	refuseWhilePaused();
	const vm = await import('../integrations/hosted-vm.js');
	const { alephEndpoints } = await import('../backup/keeper.js');
	const { owner } = await hostedOwner();
	const { apiHost } = alephEndpoints();
	const [list, nodes, record, paired] = await Promise.all([
		vm.listInstances(owner, { apiHost }),
		hostedNodes().catch(() => []),
		hostedVmRecord(),
		hostedBridgeRecord()
	]);
	return list.map((i) => {
		const node = nodes.find((n) => n.hash === i.crn);
		const recorded = record?.instance === i.hash;
		return {
			...i,
			nodeName: node?.name ?? null,
			nodeUrl:
				node?.url ?? (recorded && typeof record?.nodeUrl === 'string' ? record.nodeUrl : null),
			known: recorded || paired?.instance === i.hash
		};
	});
}

/**
 * "Stoppen" for one of the books' key's VMs from the list (#587): FORGET it,
 * paid by whoever its INSTANCE names. The one these books recorded stops as
 * `stopHostedBridge` stops it.
 *
 * @param {string} instance
 */
export async function stopHostedInstance(instance) {
	const hash = String(instance ?? '').trim();
	const record = await hostedVmRecord();
	if (record && !record.stoppedAt && record.instance === hash) return stopHostedBridge();
	if (!ctx.session?.store) throw new Error(t('messages.bridge.needsSync'));
	const hosted = await import('../integrations/hosted-bridge.js');
	const { alephEndpoints } = await import('../backup/keeper.js');
	if (!hosted.isInstanceHash(hash)) throw new Error(t('messages.hostedBridge.notInstance'));
	const done = await forgetOnce({
		hash,
		payerOf: async () => {
			const { owner } = await hostedOwner();
			const { content } = await hosted.fetchInstance(hash, { apiHost: alephEndpoints().apiHost });
			const { payerOf } = await import('./core/hosted/payer.js');
			return payerOf({ owner, content }).address;
		}
	});
	await unpairHosted(hash, done.stoppedAt);
	return done;
}
