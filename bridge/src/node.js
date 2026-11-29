// The bridge's own libp2p node (Le-Space/belege#573, milestone M1 of #567):
// a peer of the books, like a phone, so that every device of the books
// reaches the bridge's functions over a stream – through the relays the
// books use, the bridge's own LAN relay, or a WebSocket on this machine –
// and no longer only over HTTP on 127.0.0.1.
//
// Identity. An Ed25519 peer key, made at the first start and kept as
// `<config dir>/node/peer-key` (0600), the way the LAN relay keeps its own.
// Its peer id is this bridge's name in the books' device list.
//
// Who gets in. The same gate as on every device (@belege/device-gate), on a
// key of the bridge's own: a peer proves that it holds the bridge's key before
// any protocol but identify, the relay's and the proof itself answers it; and
// only a peer the books list as a device is admitted, so a device removed in
// the app is refused here too. The key is derived on a device from the books'
// root, for this bridge and one generation of its pairing – never the books'
// device key, which stays in the browser (#575). A device proves with it
// toward this peer only, so a copy of it opens no device. The bridge has none
// until a device hands it over:
//
//   unarmed  – no auth key yet. The node runs without the gate and offers one
//              thing: pairing by invitation (UCEP), printed on the console as
//              `web+ucep:pair?…`. The proof of the pairing is the invitation's
//              secret, so whoever can read the console may pair, as with the
//              pairing code today.
//   handover – under the grant that pairing gave, the device sends `handover`
//              with the bridge's key, the relays the books use and the devices
//              the books know. The key goes to the keychain, the rest to
//              bridge.json, and the node restarts …
//   armed    – … with the gate. From now on the proof decides, and `devices`
//              keeps the list current when the app's device list changes.
//              Armed, the node offers the bridge's functions: `request`
//              dispatches onto the command table of commands.js (stream.js).
//              `unpair` ("Kopplung lösen" on a device): the key leaves the
//              keychain and the node runs unarmed again; the books move on to
//              the next generation of the key, so the old one is worth nothing.
//
// What a device may call (#579). Getting in is not everything: each command
// needs a scope, and each device holds a set (grants.js). A device the books
// list holds all scopes unless the device that paired the bridge says
// otherwise; a device unused for 90 days is refused until that device renews
// it; and the model's calls and tokens and the backups are counted per device.
// A member's device is on the list the app sends only if the owner let the
// member use the bridge when admitting them (#641); otherwise it holds none.
//
// What is kept where: the peer key on disk (not a secret: a peer id names,
// it does not open); the bridge's key in the keychain (`bridge-auth`), never in
// bridge.json, never logged; UCEP's grants in `<config dir>/node/grants.json`
// (grant ids and peer ids, no secrets); each device's scopes and last use in
// `device-grants.json` beside it; relays and devices in bridge.json.
//
// What the node does not do: no DHT, no discovery, no provide, no gossipsub,
// no OrbitDB – the bridge holds no books. identify names the extension to
// proved devices only (quiet identify); a relay or a stranger is told
// identify and the relay protocols, nothing else.

import { chmod, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { noise } from '@chainsafe/libp2p-noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { circuitRelayTransport } from '@libp2p/circuit-relay-v2';
import { generateKeyPair, privateKeyFromProtobuf, privateKeyToProtobuf } from '@libp2p/crypto/keys';
import { tcp } from '@libp2p/tcp';
import { webSockets } from '@libp2p/websockets';
import { createLibp2p } from 'libp2p';
import { FaultTolerance } from '@libp2p/interface';
import {
	NODE_INFO,
	createDeviceGate,
	gatedIdentify,
	quietIdentify,
	quietIdentifyPush
} from '@belege/device-gate';
import { UcepError, createProvider, parseInvitation } from '@le-space/ucep';

import { createGrants, limitsOf, parseDevices, scopesOf, settableOf } from './grants.js';
import { PROTOCOL_VERSION, command as protocolCommand } from '@le-space/bridge-protocol';
import { createBlockExchange } from '@le-space/bridge-protocol/exchange';
import { SEAL_VERSION, handoverSecret, isSealed, openCall } from '@le-space/bridge-protocol/seal';
import { REQUEST_LIMIT, answerNamed, answerRequest, offered } from './stream.js';

/** The UCEP extension the bridge offers: pairing, the device list, and `request` onto commands.js. */
export const EXTENSION = 'belege-bridge';
export const EXTENSION_VERSION = '2.0.0';
/** The scope of pairing itself: the handover (UCEP wants `extension:resource:action`). */
export const PAIR_SCOPE = 'belege-bridge:pairing:manage';
/** The keychain account the bridge's own key is kept under (#575). */
export const BRIDGE_AUTH_ACCOUNT = 'bridge-auth';
/** Where a build before #575 kept the books' device key: removed at start. */
export const LEGACY_DEVICE_AUTH_ACCOUNT = 'device-auth';
/** The answer to `handover` goes first; the restart armed follows this much later. */
export const HANDOVER_RESTART_MS = 1000;
/** How long an invitation printed at start may be used. */
export const INVITATION_TTL_S = 10 * 60;
const AUTH_KEY_BYTES = 32;
const PEER_ID = /^12D3KooW[1-9A-HJ-NP-Za-km-z]{44}$/;

/**
 * The node's peer key: the one on disk, else a new one kept there.
 *
 * @param {string} dir
 */
export async function peerKeyOf(dir) {
	await mkdir(dir, { recursive: true, mode: 0o700 });
	const file = join(dir, 'peer-key');
	try {
		return privateKeyFromProtobuf(await readFile(file));
	} catch {
		const key = await generateKeyPair('Ed25519');
		await writeFile(file, privateKeyToProtobuf(key), { mode: 0o600 });
		await chmod(file, 0o600);
		return key;
	}
}

/**
 * A key-value store in one JSON file, for UCEP's grants and invitations:
 * grant ids, peer ids, scopes and times – nothing secret, so a plain file
 * beside the peer key does.
 *
 * @template T
 * @typedef {object} KeyValue what UCEP's store wants (ucep store.js)
 * @property {(key: string) => Promise<T | undefined>} get
 * @property {(key: string, value: T) => Promise<void>} set
 * @property {(key: string) => Promise<void>} delete
 * @property {() => Promise<T[]>} values
 */

/**
 * @template T
 * @param {string} file
 * @returns {KeyValue<T>}
 */
export function fileStore(file) {
	/** @returns {Promise<Record<string, T>>} */
	async function load() {
		try {
			const parsed = JSON.parse(await readFile(file, 'utf8'));
			return parsed && typeof parsed === 'object' ? parsed : {};
		} catch {
			return {};
		}
	}
	/** @param {Record<string, T>} all */
	async function save(all) {
		await mkdir(join(file, '..'), { recursive: true, mode: 0o700 });
		const tmp = `${file}.${process.pid}.tmp`;
		await writeFile(tmp, `${JSON.stringify(all)}\n`, { mode: 0o600 });
		await rename(tmp, file);
	}
	return {
		get: async (key) => (await load())[key],
		set: async (key, value) => save({ ...(await load()), [key]: value }),
		delete: async (key) => {
			const all = await load();
			delete all[key];
			await save(all);
		},
		values: async () => Object.values(await load())
	};
}

/** @param {unknown} value @returns {value is string} */
export const isPeerId = (value) => typeof value === 'string' && PEER_ID.test(value);

/**
 * What `handover` brings, checked: the key as 32 bytes, relays as multiaddrs
 * with a peer id, devices as peer ids.
 *
 * @param {any} args
 * @returns {{ authKey: Uint8Array, relays: string[], devices: string[] }}
 */
export function parseHandover(args) {
	const raw = typeof args?.bridgeAuth === 'string' ? args.bridgeAuth : '';
	let authKey;
	try {
		authKey = Uint8Array.from(Buffer.from(raw, 'base64'));
	} catch {
		authKey = new Uint8Array();
	}
	if (authKey.length !== AUTH_KEY_BYTES || authKey.every((b) => b === 0)) {
		throw new UcepError('INVALID_ARGUMENTS', 'bridgeAuth must be 32 bytes, base64');
	}
	const relays = Array.isArray(args?.relays) ? args.relays : [];
	if (
		relays.length > 16 ||
		!relays.every((r) => typeof r === 'string' && /\/p2p\/12D3KooW/.test(r))
	) {
		throw new UcepError('INVALID_ARGUMENTS', 'relays must be up to 16 multiaddrs with a peer id');
	}
	const devices = Array.isArray(args?.devices) ? args.devices : [];
	if (devices.length > 64 || !devices.every(isPeerId)) {
		throw new UcepError('INVALID_ARGUMENTS', 'devices must be up to 64 peer ids');
	}
	return { authKey, relays: [...new Set(relays)], devices: [...new Set(devices)] };
}

/** The peer id a relay multiaddr names. @param {string} addr */
const relayPeerOf = (addr) => /\/p2p\/(12D3KooW[1-9A-HJ-NP-Za-km-z]{44})/.exec(addr)?.[1] ?? null;

/**
 * @typedef {object} BridgeNode
 * @property {string} peerId
 * @property {boolean} armed the gate is up: a device must prove the books' auth key
 * @property {() => string[]} addrs where the node listens now
 * @property {() => Promise<string>} invite an invitation to pair, `web+ucep:pair?…` (unarmed only)
 * @property {(peerIds: string[]) => void} setDevices the books' device list, as the app keeps it current
 * @property {() => Set<string>} devices
 * @property {(peerId: unknown, scopes: unknown) => Promise<string[]>} setScopes one device's scopes (grants.js)
 * @property {() => Promise<void>} stop
 * @property {any} libp2p
 */

/**
 * Start the node.
 *
 * @param {object} p
 * @param {string} p.dir where the peer key and the grants live (`<config dir>/node`)
 * @param {Uint8Array | null} p.authKey the bridge's own key, from the handover; null: unarmed, pairing only
 * @param {string[]} p.relays the relays the books use, to be reached through
 * @param {string[]} p.devices the books' devices (peer ids), the only ones admitted
 * @param {import('./commands.js').Command[] | null} [p.commands] the bridge's command table, offered as
 *   `request` to proved devices (stream.js); null: pairing and the device list only
 * @param {(handover: { authKey: Uint8Array, relays: string[], devices: string[] }) => Promise<void>} [p.onHandover]
 *   a device handed the key over (unarmed only): keep it, then restart armed
 * @param {(devices: string[]) => Promise<void>} [p.onDevices] the device list changed
 * @param {Partial<import('./grants.js').Limits>} [p.limits] bridge.json `node.limits` (grants.js)
 * @param {() => Promise<void>} [p.onUnpair] a device unpaired the bridge (armed only): forget the key, restart unarmed
 * @param {number} [p.wsPort] a WebSocket on 127.0.0.1 for the browser on this machine; 0 picks one
 * @param {string[]} [p.announce] public addresses of a TLS proxy in front of that WebSocket (the hosted VM's Caddy)
 * @param {any[]} [p.transports] tests: the memory transport
 * @param {string[]} [p.listen] tests: listen addresses instead of the relays and the WebSocket
 * @param {import('./activity.js').Activity | null} [p.activity] counts the devices' commands, for the hosted
 *   bridge's auto-stop (activity.js); null: not counted
 * @param {(line: string) => void} [p.log] counts and peer ids, never a key
 * @returns {Promise<BridgeNode>}
 */
export async function startBridgeNode({
	dir,
	authKey,
	relays,
	devices,
	commands = null,
	onHandover = async () => {},
	onDevices = async () => {},
	limits,
	onUnpair = async () => {},
	wsPort = 0,
	announce = [],
	transports,
	listen,
	activity = null,
	log = () => {}
}) {
	const privateKey = await peerKeyOf(dir);
	const relayPeers = new Set(relays.map(relayPeerOf).filter(Boolean));
	/** @type {Set<string>} */
	const known = new Set(devices);
	const armed = authKey !== null;
	const offeredCommands = (commands ?? []).filter(offered);
	const allScopes = scopesOf(offeredCommands);
	const deviceGrants = createGrants({
		file: join(dir, 'device-grants.json'),
		scopes: allScopes,
		limits: limitsOf(limits)
	});
	if (armed) await deviceGrants.adopt([...known]);

	const gate = armed
		? createDeviceGate({
				authKey: /** @type {Uint8Array} */ (authKey),
				// The proof is offered to devices, never to a relay this node dials.
				offer: (peer) => !relayPeers.has(peer),
				// A right proof from a peer the books do not list as a device: refused.
				admit: (peer) => known.has(peer)
			})
		: null;
	const whoAmI = gate ? gatedIdentify(gate) : null;
	if (gate && whoAmI) gate.onProved((peer) => whoAmI.learn(peer).catch(() => {}));

	const libp2p = await createLibp2p({
		privateKey,
		addresses: {
			listen: listen ?? [
				...relays.map((relay) => `${relay}/p2p-circuit`),
				`/ip4/127.0.0.1/tcp/${wsPort}/ws`
			],
			// The hosted VM (#583): Caddy ends TLS on 443 and passes the WebSocket on to the one above.
			...(announce.length ? { appendAnnounce: announce } : {})
		},
		transports: transports ?? [tcp(), webSockets(), circuitRelayTransport()],
		// A relay that is down must not keep the node from starting on the others.
		transportManager: { faultTolerance: FaultTolerance.NO_FATAL },
		connectionEncrypters: [noise()],
		streamMuxers: [yamux()],
		nodeInfo: NODE_INFO,
		connectionManager: { inboundConnectionThreshold: 100 },
		connectionGater: {
			// The relays and the own machine have private addresses, which libp2p refuses to dial by default.
			denyDialMultiaddr: () => false
		},
		services: {
			...(gate ? { deviceGate: gate.service } : {}),
			...(whoAmI
				? whoAmI.services
				: { identify: quietIdentify(), identifyPush: quietIdentifyPush() })
		}
	});

	/**
	 * The caller is a device of the books: the node is armed, the peer proved
	 * the key on this connection, and the books list it. The gate refuses an
	 * unproved peer before a stream opens; this is the check a command can
	 * read, and it holds while the node is unarmed, when there is no gate.
	 *
	 * @param {string} peerId
	 */
	function assertDevice(peerId) {
		if (!armed) throw new UcepError('PAIRING_REQUIRED', 'pair the bridge with the books first');
		if (!gate?.isProved(peerId) || !known.has(peerId)) throw new UcepError('PAIRING_REQUIRED');
	}

	// Big answers as blocks (#578): Bitswap on a protocol of its own, gated
	// like everything else, holding only the sealed blocks of answers not yet
	// fetched. `owners`: which device an answer is for, so only it drops it.
	/** @type {Awaited<ReturnType<typeof createBlockExchange>> | null} */
	let blocks = null;
	/** @type {Map<string, string>} */
	const owners = new Map();
	if (armed) {
		try {
			// An answer's blocks that went – fetched and done, or expired – take their owner along.
			blocks = await createBlockExchange({ libp2p, onDrop: (root) => owners.delete(root) });
		} catch (error) {
			await libp2p.stop().catch(() => {});
			throw error;
		}
	}
	/** The bridge's Bitswap for one device's answers. @param {string} peerId */
	const blocksFor = (peerId) =>
		blocks && {
			/** @param {Uint8Array} bytes */
			async offer(bytes) {
				const answer = await /** @type {NonNullable<typeof blocks>} */ (blocks).offer(bytes);
				owners.set(answer.cid, peerId);
				return answer;
			}
		};

	// Unpaired ("Kopplung lösen" empties the device list), the bridge holds no
	// pairing from before: the grants and invitations of the last one go, so
	// only a new invitation pairs it again. Unarmed with devices listed is a
	// keychain that did not answer, and the pairing stays for when it does.
	if (!armed && devices.length === 0) {
		await rm(join(dir, 'grants.json'), { force: true });
		await rm(join(dir, 'invitations.json'), { force: true });
	}
	const grants = fileStore(join(dir, 'grants.json'));
	/**
	 * The device that paired this bridge by invitation: it holds the pairing
	 * scope. Every device of the books proves the same key, a member's too,
	 * so the proof alone does not say who may manage the pairing.
	 *
	 * @param {string} peerId
	 */
	async function pairedBy(peerId) {
		return (await grants.values()).some(
			(/** @type {any} */ g) =>
				g?.consumerPeerId === peerId &&
				Array.isArray(g.scopes) &&
				g.scopes.includes(PAIR_SCOPE) &&
				!(g.expiresAt && g.expiresAt < Date.now())
		);
	}

	/**
	 * May this device call this command now (grants.js)? Let through or
	 * refused, the call is counted by the command's name – no content (#579).
	 *
	 * @param {string} peerId
	 * @param {{ name: string, scope: string }} command
	 */
	async function authorizeCall(peerId, command) {
		try {
			await deviceGrants.authorize(peerId, command.scope, { holder: await pairedBy(peerId) });
		} catch (error) {
			deviceGrants.record(peerId, command.name, false);
			throw error;
		}
		deviceGrants.record(peerId, command.name, true);
	}

	/**
	 * A device's command, counted from the moment it is let through until it
	 * ended, however it ends (activity.js, #1059): the hosted bridge stops
	 * itself only when none runs and none came for a while.
	 *
	 * @template T
	 * @param {string} peerId
	 * @param {(authorize: (command: { name: string, scope: string }) => Promise<void>) => Promise<T>} run
	 * @returns {Promise<T>}
	 */
	async function counted(peerId, run) {
		let end = () => {};
		try {
			return await run(async (command) => {
				await authorizeCall(peerId, command);
				if (activity) end = activity.begin(command.name);
			});
		} finally {
			end();
		}
	}

	// What a call carries is sealed above the connection when the device seals
	// it (@le-space/bridge-protocol/seal): with the bridge's own key, which the
	// device proved at the gate; a handover, which brings that key, with one
	// from the invitation it pairs by, and never unsealed. Any other call
	// from a device from before goes as it is and is answered the same way.
	/** @type {Map<string, { key: Uint8Array, until: number }>} invitation id → the key a handover by it is sealed with */
	const handoverKeys = new Map();
	/**
	 * @param {string} name the command
	 * @param {(ctx: any) => unknown} handler
	 */
	const sealing = (name, handler) => async (/** @type {any} */ ctx) => {
		if (!isSealed(ctx.argsJson)) {
			// The key a handover brings goes sealed by the invitation, always.
			if (name === 'handover') {
				throw new UcepError(
					'INVALID_ARGUMENTS',
					'the handover goes sealed: pair with a new invitation'
				);
			}
			return handler(ctx);
		}
		/** @type {Uint8Array | null | undefined} */
		let secret = authKey;
		if (name === 'handover') {
			const kept = handoverKeys.get(String(ctx.argsJson.inv ?? ''));
			secret = kept && kept.until > Date.now() ? kept.key : null;
		}
		if (!secret) {
			throw new UcepError(
				'INVALID_ARGUMENTS',
				name === 'handover'
					? 'the invitation is gone: pair with a new one'
					: 'nothing to open it with'
			);
		}
		let call;
		try {
			call = await openCall(
				secret,
				{ consumer: String(ctx.peerId), provider: libp2p.peerId.toString(), command: name },
				ctx.argsJson
			);
		} catch {
			throw new UcepError('INVALID_ARGUMENTS', 'the seal does not open');
		}
		const args = call.args;
		return call.seal(
			await handler({
				...ctx,
				argsJson: args && typeof args === 'object' && !Array.isArray(args) ? args : null,
				sealed: true
			})
		);
	};

	/** @type {Record<string, { handler: (ctx: any) => unknown, scope?: string, description?: string }>} */
	const ucepCommands = {
		help: {
			handler: () => ({
				commands: Object.keys(ucepCommands),
				// The commands by name from version 2 on (#577): their schemas are @le-space/bridge-protocol's.
				protocol: PROTOCOL_VERSION,
				// Calls and answers sealed above the connection, in this layout.
				seal: SEAL_VERSION,
				armed,
				// What `request` dispatches on, by the HTTP method and path the app knows (stream.js).
				requests: offeredCommands.map((c) => ({
					name: c.name,
					method: c.method,
					path: typeof c.path === 'string' ? c.path : null,
					scope: c.scope
				})),
				scopes: allScopes
			})
		},
		handover: {
			scope: PAIR_SCOPE,
			description: 'The bridge’s own key, relays and devices → the node restarts armed',
			handler: async ({ argsJson, peerId }) => {
				if (armed) throw new UcepError('INVALID_ARGUMENTS', 'already armed: unpair first');
				const handover = parseHandover(argsJson);
				// The device that hands the key over is a device of the books.
				if (!handover.devices.includes(peerId)) handover.devices.push(peerId);
				log(
					`handover from a device: ${handover.relays.length} relay(s), ${handover.devices.length} device(s)`
				);
				// Not awaited, and not at once: the restart that follows closes this
				// very stream, and the answer must be on its way before (#575).
				setTimeout(() => {
					onHandover(handover).catch((e) => log(`handover failed: ${e.message}`));
				}, HANDOVER_RESTART_MS);
				return { peerId: libp2p.peerId.toString() };
			}
		},
		devices: {
			// Armed: the device that paired the bridge keeps the list current. Any
			// other proved device of the books may only take devices off it – a
			// removal reaches the bridge from wherever it was made – and never the
			// device that paired it. Unarmed, the handover brings the list.
			description: 'The books’ device list, as the app keeps it',
			// Each entry a peer id (as held; all scopes for a new device), `{ peerId, scopes }`
			// or `{ peerId, initial }`: what it was given when added to the books (grants.js).
			handler: async ({ argsJson, peerId }) => {
				const wanted = parseDevices(argsJson?.devices ?? [], allScopes);
				assertDevice(peerId);
				if (await pairedBy(peerId)) {
					setDevices([...wanted.keys()]);
					await deviceGrants.set(wanted);
				} else {
					// Only off the list: the others keep their scopes and their times.
					const held = new Map((await deviceGrants.list()).map((g) => [g.peerId, g.scopes]));
					/** @type {Map<string, string[]>} */
					const next = new Map();
					for (const peer of known) {
						if (wanted.has(peer) || (await pairedBy(peer))) {
							next.set(peer, held.get(peer) ?? [...allScopes]);
						}
					}
					setDevices([...next.keys()]);
					await deviceGrants.set(next);
				}
				await onDevices([...known]);
				return { devices: known.size };
			}
		},
		grants: {
			// What each device may call, for the Geräte card: the device that paired
			// the bridge sees every device's, any other its own. No content.
			description: 'Per device: scopes, last use, when they lapse, calls per command',
			handler: async ({ peerId }) => {
				assertDevice(peerId);
				const holder = await pairedBy(peerId);
				const holders = new Set();
				for (const peer of known) if (await pairedBy(peer)) holders.add(peer);
				const list = (await deviceGrants.list((p) => holders.has(p))).filter(
					(g) => known.has(g.peerId) && (holder || g.peerId === peerId)
				);
				// `settable`: what a device's set is made of (device.scopes); the holder's own are not.
				return { holder, scopes: allScopes, settable: settableOf(allScopes), devices: list };
			}
		},
		renew: {
			// A device's scopes lapsed after 90 days unused: the device that paired
			// the bridge lets it in again.
			scope: PAIR_SCOPE,
			description: 'Renew a device whose scopes lapsed',
			handler: async ({ argsJson, peerId }) => {
				assertDevice(peerId);
				const peer = argsJson?.peerId;
				if (!isPeerId(peer) || !known.has(peer)) {
					throw new UcepError('INVALID_ARGUMENTS', 'peerId must be a device of the books');
				}
				return { renewed: await deviceGrants.renew(peer) };
			}
		},
		unpair: {
			// "Kopplung lösen" on the device that paired the bridge: the key leaves,
			// the node runs unarmed and offers pairing again. On the bridge's own
			// machine, the HTTP route does the same with the token.
			scope: PAIR_SCOPE,
			description: 'Forget the bridge’s key → the node restarts unarmed',
			handler: async ({ peerId }) => {
				assertDevice(peerId);
				log('unpaired by a device: the key leaves the keychain');
				setTimeout(() => {
					onUnpair().catch((e) => log(`unpair failed: ${e.message}`));
				}, HANDOVER_RESTART_MS);
				return { unpaired: true };
			}
		},
		...(commands
			? {
					request: {
						description:
							'One bridge call: { method, path, body? } → { status, contentType, json | base64 } (the commands of src/commands.js)',
						handler: async ({ argsJson, peerId, limited, sealed }) => {
							assertDevice(peerId);
							return counted(peerId, (authorize) =>
								answerRequest({
									commands,
									args: argsJson,
									limited,
									sealed: sealed === true,
									authorize,
									spent: (command, json) => {
										if (command.scope === 'bridge:llm') deviceGrants.spent(peerId, json);
									},
									log
								})
							);
						}
					}
				}
			: {})
	};

	// Each command of the table by its name (`bank.transactions`), the
	// arguments as @le-space/bridge-protocol describes them, checked against
	// their schema before the command runs (#577). Same gate, scopes and
	// answer as `request`, which stays for clients that still send paths.
	for (const command of offeredCommands) {
		const spec = protocolCommand(command.name);
		if (!spec || spec.via === 'http') continue;
		ucepCommands[command.name] = {
			description: spec.description,
			handler: async ({ argsJson, peerId, limited, sealed }) => {
				assertDevice(peerId);
				return counted(peerId, (authorize) =>
					answerNamed({
						command,
						args: argsJson,
						limited,
						sealed: sealed === true,
						blocks: blocksFor(peerId),
						authorize,
						spent: (c, json) => {
							if (c.scope === 'bridge:llm') deviceGrants.spent(peerId, json);
						},
						log
					})
				);
			}
		};
	}

	if (blocks) {
		ucepCommands['blob.done'] = {
			description:
				'A block answer arrived: its blocks leave the bridge. { cid } → { dropped } (#578)',
			handler: async ({ argsJson, peerId }) => {
				assertDevice(peerId);
				const cid = typeof argsJson?.cid === 'string' ? argsJson.cid : '';
				if (!/^[a-z0-9]{8,128}$/.test(cid)) throw new UcepError('INVALID_ARGUMENTS', 'cid');
				if (owners.get(cid) !== peerId) return { dropped: false };
				owners.delete(cid);
				return { dropped: await /** @type {NonNullable<typeof blocks>} */ (blocks).drop(cid) };
			}
		};
	}

	// `help` says whether the bridge seals, so it is not sealed itself.
	for (const [name, c] of Object.entries(ucepCommands)) {
		if (name !== 'help') c.handler = sealing(name, c.handler);
	}

	/** @type {ReturnType<typeof createProvider>} */
	let provider;
	try {
		provider = createProvider({
			libp2p,
			manifest: {
				id: EXTENSION,
				name: 'Belege bridge',
				version: EXTENSION_VERSION,
				description: 'The bridge of these books, for their devices.',
				scopes: [{ name: PAIR_SCOPE, description: 'Pair this bridge with the books' }]
			},
			commands: ucepCommands,
			// Bigger requests only behind the gate (stream.js REQUEST_LIMIT).
			...(armed ? { limits: { request: REQUEST_LIMIT } } : {}),
			pairingModes: ['INVITATION'],
			store: {
				grants,
				invitations: fileStore(join(dir, 'invitations.json'))
			}
		});
		await provider.start();
	} catch (error) {
		await libp2p.stop().catch(() => {});
		throw error;
	}

	/** @param {string[]} peerIds */
	function setDevices(peerIds) {
		const next = new Set(peerIds);
		for (const peer of known) if (!next.has(peer)) gate?.forget(peer);
		known.clear();
		for (const peer of next) known.add(peer);
	}

	const peerId = libp2p.peerId.toString();
	log(`node ${armed ? 'armed' : 'unarmed'}, peer ${peerId}`);

	return {
		peerId,
		armed,
		libp2p,
		addrs: () => libp2p.getMultiaddrs().map((/** @type {any} */ a) => a.toString()),
		async invite() {
			if (armed)
				throw new Error('An armed bridge pairs no new device by invitation: unpair first.');
			const { uri } = await provider.createInvitation({
				scopes: [PAIR_SCOPE],
				ttlSeconds: INVITATION_TTL_S
			});
			// The handover by this invitation is sealed with a key from its secret.
			const inv = parseInvitation(uri);
			const now = Date.now();
			for (const [id, kept] of handoverKeys) if (kept.until <= now) handoverKeys.delete(id);
			handoverKeys.set(inv.invitationId, {
				key: await handoverSecret(inv.secret),
				until: now + INVITATION_TTL_S * 1000
			});
			return uri;
		},
		setDevices,
		devices: () => new Set(known),
		/**
		 * One device's scopes (`device.scopes`, commands.js): the caller is the
		 * device that paired the bridge (grants.js HOLDER_ONLY), over the stream.
		 *
		 * @param {unknown} peer
		 * @param {unknown} scopes
		 */
		async setScopes(peer, scopes) {
			if (!armed) throw new UcepError('PAIRING_REQUIRED', 'pair the bridge with the books first');
			if (!isPeerId(peer) || !known.has(peer)) {
				throw new UcepError('INVALID_ARGUMENTS', 'peerId must be a device of the books');
			}
			const now = await deviceGrants.setScopes(peer, scopes);
			log(`device.scopes: a device holds ${now.length} scope(s) now`);
			return now;
		},
		/** Whether no block answer waits on the bridge (#578). */
		blocksEmpty: () => blocks?.isEmpty() ?? true,
		async stop() {
			await provider.stop().catch(() => {});
			await blocks?.stop().catch(() => {});
			await libp2p.stop();
			await deviceGrants.flush();
		}
	};
}
