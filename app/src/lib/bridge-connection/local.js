// The bridge on a computer (#844, B5): its node reached over a stream – on
// this machine with device sync off, as a device of the books with it on –,
// its pairing by invitation, the bridge between own devices, and what each
// device may call there. Moved out of session.svelte.js unchanged; the stream
// to the bridge's node and the node on this machine are this module's state.
import { networkPause } from '#lib/network-pause.js';
import { keyGenerationOf, readBridgeRecord, writeBridgeRecord } from './record.js';
import { settleThen } from './settle.js';
import { t } from '#lib/i18n/index.js';

/**
 * @typedef {object} SessionContext what this module reads from the session, anew at each use
 * @property {import('#lib/node.js').Session | null} session the open books, or null
 * @property {typeof import('#lib/session.svelte.js').app} app
 * @property {Awaited<ReturnType<typeof import('#lib/sync/device-sync.js').startDeviceSync>> | null} deviceSync
 * @property {() => string} deviceLabel how this device names itself to the bridge
 */

/** @type {SessionContext} */
let ctx;

/** @param {SessionContext} context */
export function bindSession(context) {
	ctx = context;
}

const isoNow = () => new Date().toISOString();

/** The stream to the bridge's node, when there is one: for the hosted bridges and the cards. */
export const currentBridgeConsumer = () => bridgeConsumer;

/** @type {Awaited<ReturnType<typeof import('../sync/remote-bridge.js').startBridgeConsumer>> | null} */
let bridgeConsumer = null;

/** A device list the bridge did not take is told again after this long (#984). */
const TELL_AGAIN_MS = 5_000;

/** This device's own peer id (node.js `devicePeerKey`): what the bridge lists it as. */
async function devicePeerId() {
	if (!ctx.session?.devicePeerKey) return /** @type {string} */ (ctx.session?.peerId);
	const { peerIdFromPrivateKey } = await import('@libp2p/peer-id');
	return peerIdFromPrivateKey(ctx.session.devicePeerKey).toString();
}

/** @type {{ libp2p: any, gate: any } | null} the node to the bridge on this machine (#580) */
let loopback = null;
/** Dial the bridge's node on this machine again; set while `loopback` runs. @type {(() => Promise<void>) | null} */
let loopbackDial = null;

/**
 * Whether these books may pair the bridge's node by its invitation on their
 * own (#580): a bridge paired by code whose node these books never paired.
 * One they paired before and that is unarmed now was unpaired on purpose –
 * "Kopplung lösen", or on its own machine – and is not paired again unasked.
 *
 * @param {any} saved settings `bridge`
 */
const mayPairNodeByCode = (saved) => Boolean(saved?.token) && !saved?.nodePairedAt;

/**
 * Pair the node of a bridge paired by code, when these books may (above):
 * its invitation over HTTP with the token (`node.invite`), then
 * `pairBridgeNode` over whichever node reaches it – device sync's, or the one
 * on this machine. Quietly nothing when the bridge has no node or it is
 * armed already.
 *
 * @param {{ health: () => Promise<any>, nodeInvite: () => Promise<string> }} http
 * @param {any} saved settings `bridge`
 */
async function pairNodeByCode(http, saved) {
	if (!mayPairNodeByCode(saved)) return;
	/** @type {any} */
	const health = await http.health().catch(() => null);
	if (!health?.node?.enabled || health.node.armed) return;
	const invitation = await http.nodeInvite().catch(() => null);
	// No relays: paired by code, the bridge does not go online itself.
	if (invitation) await pairBridgeNode(invitation, { relays: [] });
}

/**
 * The bridge on this machine over a stream, with device sync off (#580,
 * sync/loopback-bridge.js): a node of its own that dials 127.0.0.1 only. A
 * bridge paired by code whose node these books never paired is paired here by
 * its invitation (`pairNodeByCode`); from then on its functions go over the
 * stream, and HTTP keeps pairing, health, shares and the backup upload. Not
 * while the network is paused. A bridge whose node is paired with other books,
 * or unpaired on purpose, is not reached this way; HTTP answers its functions
 * 410 then, and the card says so.
 */
export function startLoopbackBridge() {
	// One start at a time: the unlock and the card's check may both ask, and two
	// nodes with the same key would each take the other's place.
	loopbackStarting ??= startLoopbackBridgeOnce().finally(() => (loopbackStarting = null));
	return loopbackStarting;
}

/** The start under way, if any. @type {Promise<void> | null} */
let loopbackStarting = null;
/** Asked again while the bridge was not there to start the node for. @type {ReturnType<typeof setTimeout> | undefined} */
let loopbackRetry;
let loopbackRetryPause = 2_000;

async function startLoopbackBridgeOnce() {
	if (!ctx.session || ctx.session.online || loopback || !ctx.session.devicePeerKey) return;
	if (networkPause()) return;
	const session = ctx.session;
	const settings = session.store.settings;
	const saved = await readBridgeRecord(settings);
	if (!saved?.token && !saved?.peerId) return;
	const { createBridgeClient, setBridgeTransport, holdBridgeTransport } = await import(
		'../bridge/client.js'
	);
	// Calls wait until the stream is the bridge's transport, and until the
	// bridge's node is paired when this pairs it: over HTTP they would only
	// get 410 (a page opened right after pairing by code). From then on each
	// call waits for the node itself (`waitMs` below). Not again on a retry:
	// calls then say at once that the node is not connected.
	const release = loopbackRetry === undefined ? holdBridgeTransport(30_000) : () => {};
	/** @type {'absent' | undefined} */
	let outcome;
	try {
		outcome = await startLoopbackBridgeHeld(saved, createBridgeClient, setBridgeTransport, release);
	} finally {
		release();
	}
	// The books know its node, and the bridge was not there (not running yet, or
	// restarting): asked again, with growing pauses, while these books are open –
	// else every call goes to HTTP, which serves none of its functions (#580).
	if (outcome === 'absent' && saved?.peerId && !loopback) {
		clearTimeout(loopbackRetry);
		ctx.app.sync.bridgeReconnecting = !networkPause();
		loopbackRetry = setTimeout(() => {
			if (ctx.session !== session || loopback) return;
			startLoopbackBridge().catch(() => {});
		}, loopbackRetryPause);
		loopbackRetryPause = Math.min(loopbackRetryPause * 2, 30_000);
	} else {
		loopbackRetryPause = 2_000;
	}
}

/**
 * @param {any} saved settings `bridge`
 * @param {typeof import('../bridge/client.js').createBridgeClient} createBridgeClient
 * @param {typeof import('../bridge/client.js').setBridgeTransport} setBridgeTransport
 * @param {() => void} release lets the held calls go
 * @returns {Promise<'absent' | undefined>} `absent`: no bridge, or no node of it, answered here
 */
async function startLoopbackBridgeHeld(saved, createBridgeClient, setBridgeTransport, release) {
	if (!ctx.session) return undefined;
	const http = createBridgeClient({
		...(saved?.url ? { url: saved.url } : {}),
		token: saved?.token ?? null,
		fetch
	});
	/** @type {any} */
	const health = await http.health().catch(() => null);
	const { loopbackAddr, startLoopbackNode } = await import('../sync/loopback-bridge.js');
	/** @type {string} */
	let addr = loopbackAddr(health?.node?.addrs) ?? '';
	if (!health?.node?.enabled || !addr || typeof health.node.peerId !== 'string') return 'absent';
	// A node already paired, but not with these books: theirs is not ours to call.
	if (health.node.armed && saved?.peerId !== health.node.peerId) return undefined;
	// Unpaired on purpose: not paired again unasked.
	if (!health.node.armed && !mayPairNodeByCode(saved)) return undefined;

	const { startBridgeConsumer, bridgeFetch, setBridgeNode } = await import(
		'../sync/remote-bridge.js'
	);
	const { multiaddr } = await import('@multiformats/multiaddr');
	const nodePeer = health.node.peerId;
	await loadBridgeAuth().catch(() => {});
	ctx.session.bridgeAuth.peerId = nodePeer;
	loopback = await startLoopbackNode({
		privateKey: ctx.session.devicePeerKey,
		bridge: ctx.session.bridgeAuth
	});
	const node = loopback;
	const dialAt = (/** @type {string} */ at) =>
		node.libp2p.dial(multiaddr(`${at}/p2p/${nodePeer}`), { signal: AbortSignal.timeout(5000) });
	loopbackDial = async () => {
		try {
			await dialAt(addr);
		} catch (error) {
			// The bridge's node takes a free port at every start: a bridge restarted
			// while this page stayed open listens elsewhere now. Asked where, over
			// HTTP (no token needed), and dialled there – only the node these books know.
			/** @type {any} */
			const now = await http.health().catch(() => null);
			const at = loopbackAddr(now?.node?.addrs);
			if (!at || at === addr || now?.node?.peerId !== nodePeer) throw error;
			addr = at;
			await dialAt(addr);
		}
	};
	// Connected and proved (the gate forgets a proof when the connection goes).
	const there = () =>
		node.gate.isProved(nodePeer) &&
		node.libp2p
			.getConnections()
			.some((/** @type {any} */ c) => c.remotePeer.toString() === nodePeer && c.status === 'open');
	// Dialled until it is there and proved, with growing pauses: the bridge
	// may start after the page, or take its time to restart (a pairing, an
	// update). One loop at a time; none while the network is paused.
	let dialling = false;
	const keepDialling = async () => {
		if (dialling) return;
		dialling = true;
		try {
			for (let pause = 1000; loopback === node && !there(); ) {
				if (!networkPause()) await loopbackDial?.().catch(() => {});
				if (there()) break;
				await new Promise((r) => setTimeout(r, pause));
				pause = Math.min(pause * 2, 30_000);
			}
		} finally {
			dialling = false;
		}
	};
	node.libp2p.addEventListener('peer:disconnect', (/** @type {any} */ e) => {
		if (String(e.detail) !== nodePeer || loopback !== node) return;
		setTimeout(() => keepDialling().catch(() => {}), 1000);
	});
	const consumer = await startBridgeConsumer({
		libp2p: node.libp2p,
		label: ctx.deviceLabel(),
		devices: () => [],
		isProved: (peerId) => Boolean(node.gate.isProved(peerId)),
		bridgeKey: () => ctx.session?.bridgeAuth.key ?? null
	});
	bridgeConsumer = consumer;
	watchStream(consumer, keepDialling, node.libp2p);
	setBridgeTransport(
		bridgeFetch({
			// HTTP no longer carries the bridge's functions: a call waits a while for
			// the node (a restart, a dial still on its way) rather than go there.
			stream: () => (input, init) => consumer.streamFetch(input, init, { waitMs: 45_000 }),
			remote: () => null,
			onRoute: (r) => (ctx.app.sync.bridgeRoute = r)
		})
	);
	// The node's peer id is the same before and after its pairing: calls wait for it from now on.
	setBridgeNode({ peerId: nodePeer });
	if (health.node.armed) {
		release();
		keepDialling().catch(() => {});
		return undefined;
	}
	// Not paired yet: the calls stay held until it is. The node answers the
	// dial below at once, unpaired, and restarts when it is paired; a call let
	// go in between finds a stream, loses it, and gets HTTP's 410 – "the
	// bridge's node is not reachable", a second after the pairing (#916).
	await loopbackDial().catch(() => {});
	await pairNodeByCode(http, saved);
	release();
	keepDialling().catch(() => {});
	return undefined;
}

/** The look at the stream to the bridge's node that runs now. @type {ReturnType<typeof setInterval> | undefined} */
let streamWatch;
/** Stops listening for the connections the look above follows. @type {(() => void) | null} */
let stopStreamWatch = null;
/** How often the card's state of the stream is looked at. */
const STREAM_LOOK_MS = 2_000;

/**
 * Keep `app.sync.bridgeStreamUp` – whether the stream to the books' bridge's
 * node is connected and proved now – for the card: it says "verbunden" only
 * when the bridge's functions can be reached (#580). While the books know a
 * node and the stream is not up, `redial` is asked to find it, with growing
 * pauses: a bridge restarted while this page stayed open listens elsewhere.
 *
 * Looked at every 2 s, and at once when a connection goes: a bridge
 * restarted on this machine is dialled again within about a second, and a
 * look every 2 s alone missed the gap – the card never said "verbindet neu …",
 * and the person never saw that the bridge had been away.
 *
 * @param {{ streamServer: () => string | null }} consumer
 * @param {() => Promise<unknown>} redial
 * @param {{ addEventListener?: Function, removeEventListener?: Function } | null | undefined} libp2p the node the stream runs over
 */
function watchStream(consumer, redial, libp2p) {
	clearInterval(streamWatch);
	stopStreamWatch?.();
	let pause = 5_000;
	let next = Date.now() + pause;
	const look = () => {
		if (bridgeConsumer !== consumer) {
			clearInterval(id);
			if (streamWatch === id) stopStreamWatch?.();
			return;
		}
		const up = Boolean(consumer.streamServer());
		if (ctx.app.sync.bridgeStreamUp !== up) ctx.app.sync.bridgeStreamUp = up;
		// Dialled again by itself, unless the network is paused: "verbindet neu …".
		const again = !up && !networkPause();
		if (ctx.app.sync.bridgeReconnecting !== again) ctx.app.sync.bridgeReconnecting = again;
		if (up) {
			pause = 5_000;
			next = Date.now() + pause;
		} else if (Date.now() >= next && !networkPause()) {
			next = Date.now() + pause;
			pause = Math.min(pause * 2, 60_000);
			redial().catch(() => {});
		}
	};
	const id = setInterval(look, STREAM_LOOK_MS);
	streamWatch = id;
	const gone = () => look();
	libp2p?.addEventListener?.('connection:close', gone);
	stopStreamWatch = () => libp2p?.removeEventListener?.('connection:close', gone);
	look();
}

/**
 * The bridge on this machine over a stream (#580): right after it was paired
 * by code, and whenever the card finds it answering while this device has no
 * stream to it yet (it started after the page, say).
 */
export async function bridgeOnThisMachine() {
	if (!ctx.session?.online) {
		await startLoopbackBridge();
		return;
	}
	// Device sync on: its node is paired over device sync's node, as at an unlock.
	if (!bridgeConsumer || !ctx.deviceSync) return;
	const saved = await readBridgeRecord(ctx.session.store.settings);
	if (saved?.peerId) {
		await findBridgeNodeHere(saved);
		return;
	}
	const { createBridgeClient } = await import('../bridge/client.js');
	await pairNodeByCode(
		createBridgeClient({
			...(saved?.url ? { url: saved.url } : {}),
			token: saved?.token ?? null,
			fetch
		}),
		saved
	);
}

/**
 * The books' bridge runs on this machine: tell device sync where its node
 * listens now (sync/device-sync.js `bridgeListensAt`). The node takes a free
 * port at every start, and it may sit at none of the relays this device uses,
 * so without this a restarted bridge answers its status over HTTP while none
 * of its functions can be reached. Quiet when no bridge answers here – a
 * phone, or a bridge that is another machine's.
 *
 * @param {any} saved the settings' `bridge`
 */
async function findBridgeNodeHere(saved) {
	if (!ctx.deviceSync || !saved?.peerId) return;
	// Connected: nothing to find, and nothing asked over HTTP.
	if (bridgeConsumer?.streamServer()) return;
	const { createBridgeClient } = await import('../bridge/client.js');
	const { loopbackAddr } = await import('../sync/loopback-bridge.js');
	/** @type {any} */
	const health = await createBridgeClient({ ...(saved.url ? { url: saved.url } : {}), fetch })
		.health()
		.catch(() => null);
	const addr = loopbackAddr(health?.node?.addrs);
	// Only the node these books paired: another one's address is not ours to dial.
	if (!addr || health?.node?.peerId !== saved.peerId) return;
	await ctx.deviceSync.bridgeListensAt(saved.peerId, addr);
}

/**
 * The bridge over the stream (#573, #575): the bridge's own node, a device of
 * the books, first; the bridge between own devices (issue #142) after – this
 * device may use a desktop's bridge when its own cannot be reached, and a
 * desktop that switched "Bridge für eigene Geräte freigeben" on serves its own
 * to the devices the books know.
 */
export async function startBridgeForDevices() {
	if (!ctx.session?.online) return;
	const { startBridgeConsumer, startBridgeProvider, bridgeFetch, bridgeShareOn, setBridgeNode } =
		await import('../sync/remote-bridge.js');
	const { knownDevices } = await import('../sync/device-sync.js');
	const { setBridgeTransport } = await import('../bridge/client.js');
	const libp2p = ctx.session.libp2p;
	const settings = ctx.session.store.settings;
	// The bridge's node, as the books know it (settings `bridge.peerId`, written at its pairing).
	const readNode = async () => {
		const saved = await readBridgeRecord(settings);
		setBridgeNode(saved?.peerId ? { peerId: saved.peerId } : null);
		await loadBridgeAuth();
	};
	await readNode();
	const consumer = await startBridgeConsumer({
		libp2p,
		label: ctx.deviceLabel(),
		// `connected` only once the device proved the passkey (device-gate.js).
		devices: () =>
			(ctx.app.sync.state?.devices ?? []).filter((d) => d.connected).map((d) => d.peerId),
		isProved: (peerId) => Boolean(ctx.session?.deviceGate?.isProved(peerId)),
		bridgeKey: () => ctx.session?.bridgeAuth.key ?? null
	});
	bridgeConsumer = consumer;
	// Not up while the books know a node: where it listens on this machine now, if it runs here.
	watchStream(
		consumer,
		async () => {
			const saved = await readBridgeRecord(settings);
			if (saved?.peerId) await findBridgeNodeHere(saved);
		},
		libp2p
	);
	setBridgeTransport(
		bridgeFetch({
			stream: () => consumer.streamFetch,
			remote: () => consumer.remoteFetch,
			onRoute: (r) => (ctx.app.sync.bridgeRoute = r)
		})
	);
	// Paired by code with device sync on: its node is paired by its invitation
	// too (#580) – HTTP no longer carries the bridge's functions. Not awaited:
	// the pairing waits for the node to come back armed.
	(async () => {
		const saved = await readBridgeRecord(settings);
		// Paired already: where its node listens today, when it runs on this machine.
		if (saved?.peerId) return findBridgeNodeHere(saved);
		const { createBridgeClient } = await import('../bridge/client.js');
		await pairNodeByCode(
			createBridgeClient({
				...(saved?.url ? { url: saved.url } : {}),
				token: saved?.token ?? null,
				fetch
			}),
			saved
		);
	})().catch((e) => console.warn('bridge node:', e));
	// The books' device list to the bridge's node whenever it changes, from any
	// device that is connected to it: a device removed here is refused there.
	let toldDevices = '';
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let tellTimer;
	/**
	 * @param {{ force?: boolean }} [o] told again although the list is the one told last
	 * @returns {Promise<boolean>} whether the bridge holds the list now
	 */
	const tellDevices = async ({ force = false } = {}) => {
		const records = await settings.list({ includeDeleted: true });
		const { whose } = await import('../members/whose.js');
		const members = whose(records);
		// Own devices, and a writing member's the owner let use the bridge (#641, #579);
		// with what each was given when added, for a device new to the bridge.
		const list = knownDevices(records)
			.filter((d) => !d.bridge && members.mayUseBridge(d.peerId))
			.sort((a, b) => (a.peerId < b.peerId ? -1 : 1))
			.map((d) => (d.bridgeScopes ? { peerId: d.peerId, initial: d.bridgeScopes } : d.peerId));
		const key = JSON.stringify(list);
		if (key === toldDevices && !force) return true;
		if (!(await consumer.tellDevices(list).catch(() => false))) return false;
		toldDevices = key;
		ctx.app.sync.bridgeDevicesAt = Date.now();
		return true;
	};
	// Not told (the bridge's node not connected or proved yet): again a little
	// later, while these books are open – else a device added meanwhile stays
	// unknown to the bridge until the settings change again (#984).
	const tellSoon = (/** @type {number} */ ms) => {
		clearTimeout(tellTimer);
		tellTimer = setTimeout(async () => {
			if (ctx.session?.libp2p !== libp2p) return;
			if (!(await tellDevices().catch(() => false))) tellSoon(TELL_AGAIN_MS);
		}, ms);
	};
	// After the changes settle, and at the latest 5 s after the first: settings
	// that never stop changing must not keep a new device off the bridge.
	const tell = settleThen(
		() => {
			clearTimeout(tellTimer);
			tellDevices()
				.then((told) => told || tellSoon(TELL_AGAIN_MS))
				.catch(() => tellSoon(TELL_AGAIN_MS));
		},
		{ quiet: 1500, most: 5000 }
	);
	settings.onChange(() => {
		readNode().catch(() => {});
		tell.poke();
	});
	ctx.app.sync.bridgeServed = false;
	if (!bridgeShareOn()) return;
	const { DEFAULT_BRIDGE_URL } = await import('../bridge/client.js');
	const { UcepError } = await import('@le-space/ucep');
	const { command: specOf } = await import('@le-space/bridge-protocol');
	/** @type {{ url: string, token: string } | null} */
	let own = null;
	const readOwn = async () => {
		const saved = await readBridgeRecord(settings);
		// Paired by code or by invitation: over the node it needs no token (#580).
		own =
			saved?.token || saved?.peerId
				? { url: saved.url ?? DEFAULT_BRIDGE_URL, token: saved.token ?? '' }
				: null;
	};
	await readOwn();
	settings.onChange(() => {
		readOwn().catch(() => {});
	});
	/** The bridge's grants, asked at most every 30 s. @type {{ at: number, value: any } | null} */
	let grantsKept = null;
	const grantsNow = async (fresh = false) => {
		if (!fresh && grantsKept && Date.now() - grantsKept.at < 30_000) return grantsKept.value;
		const value = await consumer.bridgeGrants().catch(() => null);
		grantsKept = value ? { at: Date.now(), value } : null;
		return value;
	};
	await startBridgeProvider({
		libp2p,
		bridge: () => own,
		// Its own bridge over the bridge's node (#580): its HTTP routes are gone.
		// Never on to another device: a call that came from one goes no further.
		fetch: bridgeFetch({ stream: () => consumer.streamFetch, remote: () => null }),
		// What the asking device may call there (#579): its own scopes, as the
		// bridge keeps them – not this desktop's. Only the device that paired
		// the bridge sees every device's; another desktop forwards nothing.
		mayCall: async (/** @type {string} */ peerId, /** @type {string} */ name) => {
			const scope = specOf(name)?.scope ?? '';
			// A command without a scope (`bridge.health`) is for every device of the books.
			if (!scope) return;
			const find = (/** @type {any} */ g) =>
				g?.devices?.find((/** @type {any} */ d) => d.peerId === peerId);
			let grants = await grantsNow();
			// A device the kept answer does not know yet (added since): asked again, once.
			if (grants && !find(grants)) grants = await grantsNow(true);
			// Still unknown to the bridge: a device just let in, whose list is not told
			// yet (it goes 1.5 s after the settings change, or failed then). Told now,
			// then asked again – not refused as if it held no scope (#984).
			if (grants && !find(grants) && (await tellDevices({ force: true }).catch(() => false))) {
				grants = await grantsNow(true);
			}
			if (!grants) throw new UcepError('UNAVAILABLE', 'the bridge’s node is not connected');
			const device = find(grants);
			if (!device || !device.scopes.includes(scope)) throw new UcepError('SCOPE_MISSING', scope);
			if (device.expiresAt !== null && device.expiresAt < Date.now()) {
				throw new UcepError('GRANT_EXPIRED', scope);
			}
		},
		// A device the books know and that proved the passkey on this connection:
		// an id typed in by mistake is known, and still gets nothing.
		isOwnDevice: async (peerId) => {
			if (!ctx.session?.deviceGate?.isProved(peerId)) return false;
			// The bridge's own node is no device that may use this one's bridge.
			if (!knownDevices(await settings.list()).some((d) => d.peerId === peerId && !d.bridge)) {
				return false;
			}
			// A member's device proves the same key, and is not one of these: the
			// share is for the owner's own devices (members reach a bridge only as
			// the owner admitted them).
			const { whose } = await import('../members/whose.js');
			return !whose(await settings.list({ includeDeleted: true })).isMemberDevice(peerId);
		}
	});
	ctx.app.sync.bridgeServed = true;
}

/**
 * The bridge's key for this session's gate (node.js `bridgeAuth`): the peer
 * the books name as their bridge and its key of the current generation. Read
 * before device sync dials anyone, and again when the settings change.
 */
export async function loadBridgeAuth() {
	if (!ctx.session?.bridgeAuthBase) return;
	const saved = await readBridgeRecord(ctx.session.store.settings);
	const { bridgeAuthKeyOf } = await import('../database-keys.js');
	const peerId = typeof saved?.peerId === 'string' ? saved.peerId : null;
	ctx.session.bridgeAuth.key = peerId
		? await bridgeAuthKeyOf(ctx.session.bridgeAuthBase, keyGenerationOf(saved))
		: null;
	ctx.session.bridgeAuth.peerId = peerId;
}

/**
 * "Über Einladung koppeln" (Integrationen → Bridge, #575): pair the bridge's
 * own node by the invitation `pnpm bridge` printed, hand it the bridge's own
 * key (never the books' device key), the relays and the devices, and add it to
 * the books as their bridge. Then wait for it to come back armed and proved,
 * so the next call goes over the stream.
 *
 * @param {string} invitation `web+ucep:pair?…`
 * @param {{ relays?: string[] }} [options] the relays it gets: the books' by default; none for a
 *   bridge paired by code, which stays on this machine (#580)
 * @returns {Promise<{ peerId: string }>} the bridge's node
 */
export async function pairBridgeNode(invitation, { relays } = {}) {
	// Online through device sync, or – with it off – over the stream on this machine (#580).
	if (!ctx.session?.bridgeAuthBase || !bridgeConsumer || (ctx.session.online && !ctx.deviceSync)) {
		throw new Error(t('messages.bridge.needsSync'));
	}
	const { knownDevices } = await import('../sync/device-sync.js');
	const { setBridgeNode } = await import('../sync/remote-bridge.js');
	const { bridgeAuthKeyOf } = await import('../database-keys.js');
	const settings = ctx.session.store.settings;
	const saved = (await readBridgeRecord(settings)) ?? {};
	const keyGeneration = keyGenerationOf(saved);
	const key = await bridgeAuthKeyOf(ctx.session.bridgeAuthBase, keyGeneration);
	const records = await settings.list({ includeDeleted: true });
	const { whose } = await import('../members/whose.js');
	const members = whose(records);
	// Own devices, and a writing member's the owner let use the bridge (#641, #579).
	const own = knownDevices(records)
		.filter((d) => !d.bridge && members.mayUseBridge(d.peerId))
		.map((d) => d.peerId);
	// A bridge whose pairing was undone keeps its peer id, and these books hold
	// it as a removed device, which is never dialled: let it through for this.
	/** @type {string | null} */
	let coming = null;
	const { peerId, addrs } = await bridgeConsumer
		.pairBridge({
			invitation,
			authKey: key,
			relays: relays ?? ctx.session.relays,
			devices: [await devicePeerId(), ...own],
			before: (peer) => {
				coming = peer;
				ctx.deviceSync?.expectDevice(peer);
			}
		})
		.catch((error) => {
			if (coming) ctx.deviceSync?.expectDevice(coming, false);
			throw error;
		});
	// Known as the books' bridge at once – the gate proves with its key toward it –
	// and in the books (settings `bridge`), for the other devices.
	ctx.session.bridgeAuth.peerId = peerId;
	ctx.session.bridgeAuth.key = key;
	setBridgeNode({ peerId });
	await writeBridgeRecord(settings, {
		token: null,
		...saved,
		peerId,
		keyGeneration,
		nodePairedAt: isoNow()
	});
	// A device of the books from now on; dialled where it listens, and through the relays.
	const label = t('messages.bridge.deviceLabel');
	const until = Date.now() + 45_000;
	await new Promise((r) => setTimeout(r, 1500)); // the node restarts armed
	if (!ctx.deviceSync) {
		// Device sync off: the node on this machine, dialled again until it proves (#580).
		while (!bridgeConsumer.streamServer() && Date.now() < until) {
			await loopbackDial?.().catch(() => {});
			if (!bridgeConsumer.streamServer()) await new Promise((r) => setTimeout(r, 1000));
		}
		return { peerId };
	}
	await ctx.deviceSync.addDevice(peerId, label, { bridge: true, addrs });
	while (!bridgeConsumer.streamServer() && Date.now() < until) {
		await new Promise((r) => setTimeout(r, 2000));
		if (!bridgeConsumer.streamServer())
			await ctx.deviceSync.addDevice(peerId, label, { bridge: true, addrs });
	}
	return { peerId };
}

/** "Kopplung lösen" over the stream: the bridge's node forgets its key and offers pairing again. */
export async function forgetBridgeNode() {
	await bridgeConsumer?.forgetBridge();
}

/** What each device may do with the bridge's node, or null when it is not connected (#579). */
export async function bridgeGrants() {
	return (await bridgeConsumer?.bridgeGrants()) ?? null;
}

/** The device that paired the bridge lets a device whose access lapsed in again. @param {string} peerId */
export async function renewBridgeDevice(peerId) {
	return (await bridgeConsumer?.renewDevice(peerId)) ?? false;
}

/**
 * The device that paired the bridge sets what one device may call there (#579).
 *
 * @param {string} peerId
 * @param {string[]} scopes
 * @returns {Promise<string[] | null>} what it holds now; null: the bridge's node is not connected
 */
export async function setBridgeDeviceScopes(peerId, scopes) {
	return (await bridgeConsumer?.setDeviceScopes(peerId, scopes)) ?? null;
}
