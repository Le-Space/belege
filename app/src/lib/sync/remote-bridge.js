// The desktop's bridge for the person's other devices, over UCEP (issue #142).
//
// The bridge listens on 127.0.0.1 of the Mac only; a phone with the same
// books cannot reach it. A desktop that has the bridge paired can serve it to
// its own devices: with "Bridge für eigene Geräte freigeben" switched on (a
// flag in that browser), its device-sync node (sync/device-sync.js) offers
// the UCEP extension `belege-bridge` with its commands by name
// (@le-space/bridge-protocol, #577) and `request`, which names a method and a
// path, for devices from before. The desktop checks each against a fixed list
// (no pairing, no setup, nothing that changes the bridge or deletes), makes
// the same call to its own bridge with its own token, and sends the answer
// back. The token never leaves the desktop.
//
// Who may call: the device-sync node's peers are per device (not the UCEP
// node of ucep/net.js, whose key every device of the passkey shares), and
// only a device the books know and have not removed (`device:<peer id>`) is
// answered. The connection is Noise-encrypted end to end; a relay in between
// sees ciphertext. Nothing is redacted between own devices.
//
// To the bridge's own node, what a call carries is sealed a second time above
// that connection, with the bridge's own key that this device holds from the
// books and proves at the gate (@le-space/bridge-protocol/seal): the
// arguments here, the answer there. A bridge from before says nothing of it
// in `help` and is called as before.
//
// Since #573 the bridge has a node of its own that serves the same extension
// with the same `request` (bridge/src/stream.js): a peer of the books, gated
// like a device. It is paired by its invitation (`web+ucep:pair?…`, printed
// by `pnpm bridge`): this device pairs over the stream, hands the books'
// device key, relays and device list over (`handover`), and adds the bridge
// to the books as a device – from then on every device of the books reaches
// it through the relays, with no desktop browser open, and keeps its device
// list current (`devices`). The desktop forwarding above stays as the last
// resort for a bridge that does not go online itself (paired by code, no
// relays); the desktop calls it over its node on 127.0.0.1 (#580).
//
// On a device, `bridgeFetch` stands in for fetch in the bridge client
// (bridge/client.js): the bridge's own node first when it is connected and
// proved, then the bridge on this machine over HTTP, then a connected own
// device that serves the extension. Pairing and unpairing over HTTP stay
// with HTTP.
//
// UCEP's limits hold: a request up to 64 KiB, an answer up to 1 MiB over a
// direct connection (64 KiB while relayed), 60 s to answer. The bridge's node
// states a bigger request in its manifest once armed (bridge/src/stream.js
// REQUEST_LIMIT, #976): this device reads it and sends up to that, and 64 KiB
// to a bridge from before, to a desktop that forwards, and over a limited
// (relayed) connection. A stream answer that is too large falls back to HTTP
// on this machine, when there is one. A request that is too large is not
// sent: the node would only reset the stream, which says nothing. It is
// answered here with STREAM_TOO_LARGE and goes nowhere else – HTTP on this
// machine may be another bridge, paired with another token (#969).

import {
	LIMITS,
	UcepError,
	createConsumer,
	createProvider,
	isLimited,
	parseInvitation
} from '@le-space/ucep';
import { COMMANDS, checkArgs, command as specOf, httpRequest } from '@le-space/bridge-protocol';
import { createBlockExchange } from '@le-space/bridge-protocol/exchange';
import { handoverSecret, sealCall } from '@le-space/bridge-protocol/seal';

import { setBridgeRequestLimit } from './bridge-limit.js';

export const EXTENSION = 'belege-bridge';
export const SHARE_FLAG_KEY = 'belege.bridge-share';
/** The bridge's own pairing and unpairing, over HTTP only (bridge/src/stream.js HTTP_ONLY). */
const HTTP_ONLY_PATH = /^\/(pair|unpair)$/;
/**
 * What a call says when it went to HTTP only because the bridge's node was
 * not connected, and this device holds no HTTP token (paired by invitation):
 * the bridge would answer 401, which is not "unknown device" here.
 */
export const NODE_UNREACHABLE = 'BRIDGE_NODE_UNREACHABLE';

/** What a call says when its request is larger than the stream takes. */
export const STREAM_TOO_LARGE = 'BRIDGE_STREAM_TOO_LARGE';

/**
 * Room for UCEP's own fields around the arguments (request id, extension,
 * command, timestamp, the framing): the arguments' JSON may take the rest.
 */
const REQUEST_ENVELOPE = 512;

/** A request too large for the stream, refused before it is sent. */
export class StreamTooLarge extends Error {
	/** @param {string} command @param {number} bytes */
	constructor(command, bytes) {
		super(`the call ${command} is too large for the stream (${bytes} bytes)`);
		this.name = 'StreamTooLarge';
		this.code = STREAM_TOO_LARGE;
		this.bytes = bytes;
	}
}

/**
 * The most this device sends the bridge's node in one request, whatever the
 * node states: what the bridge states today (bridge/src/stream.js).
 */
export const MAX_STREAM_REQUEST = 1024 * 1024;

/**
 * Throw StreamTooLarge when these arguments, as they go (sealed, when they
 * are), do not fit a UCEP request of `limit` bytes.
 *
 * @param {string} command @param {unknown} args @param {number} [limit] UCEP's default without it
 */
export function checkRequestSize(command, args, limit = LIMITS.request) {
	const bytes = new TextEncoder().encode(JSON.stringify(args ?? {})).length;
	if (bytes + REQUEST_ENVELOPE > limit) throw new StreamTooLarge(command, bytes);
}

/** @returns {Response} */
const tooLarge = () =>
	new Response(
		JSON.stringify({
			error: 'the call is too large for the bridge’s node',
			code: STREAM_TOO_LARGE
		}),
		{ status: 413, headers: { 'content-type': 'application/json' } }
	);

/** The stream had no connection to the bridge's node (streamFetch), not some other failure. @param {unknown} error */
const notConnected = (error) =>
	error instanceof TypeError && /not connected|no bridge node is known/.test(error.message);

/**
 * The node is connected, but this device does not know yet that it serves
 * the extension (UCEP's catalogue, filled from identify): nothing was sent.
 * @param {unknown} error
 */
const unidentified = (error) =>
	/** @type {any} */ (error)?.name === 'UcepError' &&
	/** @type {any} */ (error).code === 'UNKNOWN_EXTENSION';

/**
 * The node was reached and refused the call itself (a command that takes
 * bytes, one not offered over the stream): no transport failure.
 * @param {unknown} error
 */
const refusedByNode = (error) => /** @type {any} */ (error)?.code === 'INVALID_ARGUMENTS';

/** @returns {Response} */
const nodeUnreachable = () =>
	new Response(
		JSON.stringify({ error: 'the bridge’s node is not connected', code: NODE_UNREACHABLE }),
		{ status: 503, headers: { 'content-type': 'application/json' } }
	);

/**
 * What a call says when the stream to the bridge's node was there and failed
 * on its way – a connection left over from before the bridge restarted, a node
 * not identified yet, an answer too big –, and this device holds no HTTP token
 * to try instead: that failure, not HTTP's 401.
 */
export const STREAM_FAILED = 'BRIDGE_STREAM_FAILED';

/**
 * What a call says when the bridge's node refused it itself – it takes bytes,
 * which do not go over the stream (`backup.put`) – and HTTP answered 401 for
 * want of a token (a device paired by invitation): a 401 still, so the caller
 * takes its other way (backup/keeper.js), but one the client does not read as
 * "the node is not connected" (bridge/client.js). It was connected.
 */
export const NOT_OVER_STREAM = 'BRIDGE_NOT_OVER_STREAM';

/** @returns {Response} */
const notOverStream = () =>
	new Response(
		JSON.stringify({
			error: 'not over the bridge’s node, and no token for HTTP',
			code: NOT_OVER_STREAM
		}),
		{ status: 401, headers: { 'content-type': 'application/json' } }
	);

/** @param {unknown} cause @returns {Response} */
const streamFailed = (cause) =>
	new Response(
		JSON.stringify({
			error: 'the call over the bridge’s node failed',
			code: STREAM_FAILED,
			cause: String(cause instanceof Error ? cause.message || cause.name : cause).slice(0, 160)
		}),
		{ status: 503, headers: { 'content-type': 'application/json' } }
	);

/** How long a call without a token waits for the bridge's node after an unlock. */
export const STREAM_WAIT_MS = 20_000;
/** How long a block answer may take to arrive: a 15 MB original through a relay (#578). */
export const BLOCK_WAIT_MS = 120_000;
/**
 * How long one call to the bridge may take before it counts as unanswered.
 * UCEP's own limit for an answer is a minute, which a mailbox listed over
 * IMAP, a wallet with a long history or a receipt read by a language model
 * can exceed: the bridge would finish, and nobody would take the answer. A
 * caller's own signal (`init.signal`) comes first.
 */
export const CALL_WAIT_MS = 10 * 60_000;
const PEER_ID = /^12D3KooW[1-9A-HJ-NP-Za-km-z]{44}$/;

/**
 * The bridge's own node, as the books keep it (settings `bridge.peerId`, the
 * device record for its addresses): module state, read on every call.
 *
 * @type {{ peerId: string } | null}
 */
let bridgeNode = null;

/** @param {{ peerId?: unknown } | null} node */
export function setBridgeNode(node) {
	const peerId = String(node?.peerId ?? '');
	bridgeNode = PEER_ID.test(peerId) ? { peerId } : null;
}

/** The bridge's node's peer id, when the books know one. */
export const bridgeNodePeer = () => bridgeNode?.peerId ?? null;

/** @param {Uint8Array} bytes */
const toBase64 = (bytes) => {
	let s = '';
	for (let i = 0; i < bytes.length; i += 0x8000)
		s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(s);
};
/** @param {string} b64 */
const fromBase64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/**
 * The bridge routes another device may use: reading and asking, never
 * pairing, setup, shares, portals or deleting (bridge/src/server.js).
 */
const ALLOWED = /** @type {const} */ ([
	['GET', /^\/health$/],
	['GET', /^\/llm\/status$/],
	['GET', /^\/hibiscus\/accounts$/],
	['GET', /^\/hibiscus\/transactions$/],
	['GET', /^\/mail\/messages$/],
	['GET', /^\/mail\/attachment$/],
	['GET', /^\/mail\/search$/],
	['POST', /^\/mail\/assist$/],
	['POST', /^\/match\/assist$/],
	['POST', /^\/transfer\/assist$/],
	['POST', /^\/vendor\/assist$/],
	['POST', /^\/travel\/assist$/],
	// "✦ Konto vorschlagen" on a phone, answered by the desktop's model (#961).
	['POST', /^\/booking\/assist$/],
	['POST', /^\/extract$/],
	['GET', /^\/rates(\/range)?$/],
	['GET', /^\/kraken\/(balances|ledgers)$/],
	['GET', /^\/chains$/],
	['GET', /^\/bitcoin\/key$/],
	['POST', /^\/[a-z0-9-]{2,20}\/wallet$/],
	['POST', /^\/aleph\/accounts$/],
	['GET', /^\/aleph\/statement$/]
]);

/** Whether another device may make this call. @param {string} method @param {string} path without query */
export const allowed = (method, path) => ALLOWED.some(([m, re]) => m === method && re.test(path));

/**
 * The catalogue's command for a method and path, for a call that came as
 * `request`: its scope decides, as for one by name.
 *
 * @param {string} method
 * @param {string} path without query
 */
export function commandOf(method, path) {
	const found = COMMANDS.find(
		(c) =>
			c.method === method &&
			new RegExp(
				`^${c.path.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{[a-zA-Z]+\\?\}/g, '[^/]+')}$`
			).test(path)
	);
	return found?.name ?? null;
}

/**
 * The same calls by their names (@le-space/bridge-protocol, #577): every
 * command whose route is in the list above and that may go over a stream.
 */
export const DEVICE_COMMANDS = Object.freeze(
	COMMANDS.filter(
		(c) =>
			c.via !== 'http' &&
			c.args !== 'bytes' &&
			allowed(c.method, c.path.replace(/\{[a-zA-Z]+\}/g, 'sample'))
	).map((c) => c.name)
);

/** @returns {Storage | null} */
function storage() {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}

/** Whether this desktop serves its bridge to own devices (per browser). */
export function bridgeShareOn() {
	try {
		return storage()?.getItem(SHARE_FLAG_KEY) === 'on';
	} catch {
		return false;
	}
}

/** @param {boolean} on */
export function setBridgeShare(on) {
	try {
		if (on) storage()?.setItem(SHARE_FLAG_KEY, 'on');
		else storage()?.removeItem(SHARE_FLAG_KEY);
	} catch {
		// Blocked: stays off.
	}
}

/**
 * The command's work, apart from libp2p: check the caller and the call, ask
 * the own bridge, package the answer.
 *
 * @param {object} p
 * @param {{ method?: unknown, path?: unknown, body?: unknown } | null} p.args
 * @param {string} p.peerId the caller, authenticated by the secure channel
 * @param {(peerId: string) => boolean | Promise<boolean>} p.isOwnDevice
 * @param {() => { url: string, token: string } | null} p.bridge this desktop's pairing
 * @param {typeof fetch} [p.fetch] how this desktop reaches its own bridge: since #580 over its
 *   node (bridge/client.js `bridgeTransportFetch`), with the token for the way over HTTP
 * @param {{ name: string, args: Record<string, unknown> }} [p.named] the command, when it came by name
 * @param {(peerId: string, command: string) => Promise<void>} [p.mayCall] throws when the asking
 *   device may not make this call (its own scopes at the bridge, #579)
 * @returns {Promise<{ status: number, contentType: string, json?: unknown, base64?: string }>}
 */
export async function serveRequest({
	args,
	peerId,
	isOwnDevice,
	bridge,
	fetch: f = fetch,
	named,
	mayCall = async () => {}
}) {
	if (!(await isOwnDevice(peerId))) throw new UcepError('PAIRING_REQUIRED', 'not an own device');
	const method = String(args?.method ?? '');
	const target = String(args?.path ?? '');
	if (!target.startsWith('/') || target.startsWith('//')) {
		throw new UcepError('INVALID_ARGUMENTS', 'path');
	}
	const url = new URL(target, 'http://bridge');
	if (!allowed(method, url.pathname)) throw new UcepError('INVALID_ARGUMENTS', 'not allowed');
	const name = named?.name ?? commandOf(method, url.pathname);
	if (!name) throw new UcepError('INVALID_ARGUMENTS', 'not allowed');
	await mayCall(peerId, name);
	const own = bridge();
	if (!own) throw new UcepError('UNAVAILABLE', 'no bridge paired here');
	let res;
	try {
		res = await f(`${own.url.replace(/\/+$/, '')}${url.pathname}${url.search}`, {
			method,
			headers: {
				...(own.token ? { Authorization: `Bearer ${own.token}` } : {}),
				...(args?.body !== undefined ? { 'Content-Type': 'application/json' } : {})
			},
			...(args?.body !== undefined ? { body: JSON.stringify(args.body) } : {}),
			...(named ? { command: named } : {}),
			cache: 'no-store',
			credentials: 'omit'
		});
	} catch {
		throw new UcepError('UNAVAILABLE', 'the bridge on the desktop does not answer');
	}
	const contentType = res.headers.get('content-type') ?? '';
	if (contentType.includes('application/json')) {
		return { status: res.status, contentType, json: await res.json().catch(() => null) };
	}
	return {
		status: res.status,
		contentType,
		base64: toBase64(new Uint8Array(await res.arrayBuffer()))
	};
}

/**
 * One command by its name for an own device: checked against the catalogue,
 * then the same call to the own bridge as `request` makes.
 *
 * @param {object} p
 * @param {string} p.name
 * @param {unknown} p.args
 * @param {string} p.peerId
 * @param {(peerId: string) => boolean | Promise<boolean>} p.isOwnDevice
 * @param {() => { url: string, token: string } | null} p.bridge
 * @param {typeof fetch} [p.fetch]
 * @param {(peerId: string, command: string) => Promise<void>} [p.mayCall]
 */
export async function serveNamed({ name, args, ...rest }) {
	const named = { name, args: /** @type {Record<string, unknown>} */ (args ?? {}) };
	if (!DEVICE_COMMANDS.includes(name)) throw new UcepError('UNKNOWN_COMMAND', name);
	const problems = checkArgs(name, args ?? {});
	if (problems.length) throw new UcepError('INVALID_ARGUMENTS', problems.join('; '));
	const { method, path, body } = httpRequest(
		name,
		/** @type {Record<string, unknown>} */ (args ?? {})
	);
	return serveRequest({
		...rest,
		args: { method, path, ...(body !== null ? { body: JSON.parse(body) } : {}) },
		named
	});
}

/**
 * Serve the own bridge to own devices on the device-sync node.
 *
 * @param {object} p
 * @param {any} p.libp2p the device-sync node
 * @param {(peerId: string) => boolean | Promise<boolean>} p.isOwnDevice
 * @param {() => { url: string, token: string } | null} p.bridge
 * @param {typeof fetch} [p.fetch] how this desktop reaches its own bridge: over its node since #580
 * @param {(peerId: string, command: string) => Promise<void>} [p.mayCall] the asking device's own scopes
 * @param {(line: string) => void} [p.log] counts only
 */
export async function startBridgeProvider({
	libp2p,
	isOwnDevice,
	bridge,
	fetch: f = fetch,
	mayCall = async () => {},
	log = () => {}
}) {
	const provider = createProvider({
		libp2p,
		manifest: {
			id: EXTENSION,
			name: 'Belege bridge for own devices',
			version: '0.2.0',
			description: 'The bridge of this desktop, for devices of the same books.'
		},
		commands: {
			request: {
				description: 'One bridge call: { method, path, body? } → { status, json | base64 }',
				handler: async ({ argsJson, peerId }) => {
					const answer = await serveRequest({
						args: argsJson,
						peerId,
						isOwnDevice,
						bridge,
						fetch: f,
						mayCall
					});
					log(`bridge for a device: ${String(argsJson?.method)} → ${answer.status}`);
					return answer;
				}
			},
			...Object.fromEntries(
				DEVICE_COMMANDS.map((name) => [
					name,
					{
						description: `The bridge's ${name}, by its name (@le-space/bridge-protocol)`,
						handler: async (/** @type {any} */ { argsJson, peerId }) => {
							const answer = await serveNamed({
								name,
								args: argsJson,
								fetch: f,
								mayCall,
								peerId,
								isOwnDevice,
								bridge
							});
							log(`bridge for a device: ${name} → ${answer.status}`);
							return answer;
						}
					}
				])
			)
		},
		pairingModes: []
	});
	await provider.start();
	return provider;
}

/**
 * One call to a peer that serves the extension: the command by its name when
 * the caller named one (`init.command`, bridge/client.js), else – and for a
 * peer that does not know the command – `request` with the method and path.
 *
 * @param {object} p
 * @param {(command: string, args: unknown) => Promise<any>} p.call the UCEP call to that peer
 * @param {string} p.peerId
 * @param {string | URL | Request} p.input
 * @param {RequestInit} p.init
 * @param {Set<string>} p.pathOnly `<peer> <command>` known to go as `request`; added to here
 * @param {boolean} [p.blocks] this device takes big answers as blocks (#578): `$accept` goes along
 *   with a command that answers bytes
 * @param {Set<string>} [p.noBlocks] peers that refused `$accept` (a bridge from before #578); added to here
 * @param {boolean} [p.sealed] the call is sealed: an answer of JSON that no longer fits the
 *   stream comes as blocks too, so `$accept` goes along with every command
 */
export async function askPeer({
	call,
	peerId,
	input,
	init,
	pathOnly,
	blocks = false,
	noBlocks = new Set(),
	sealed = false
}) {
	const url = new URL(String(input instanceof Request ? input.url : input));
	const body = typeof init.body === 'string' && init.body ? JSON.parse(init.body) : undefined;
	/** @type {{ name: string, args: Record<string, unknown> } | undefined} */
	const named = /** @type {any} */ (init).command;
	const byPath = () =>
		call('request', {
			method: String(init.method ?? 'GET').toUpperCase(),
			path: `${url.pathname}${url.search}`,
			...(body !== undefined ? { body } : {})
		});
	const key = named ? `${peerId} ${named.name}` : '';
	if (!named || pathOnly.has(key)) return byPath();
	const accept =
		blocks && (sealed || specOf(named.name)?.answer === 'bytes') && !noBlocks.has(peerId);
	try {
		if (accept) {
			try {
				return await call(named.name, { ...(named.args ?? {}), $accept: ['blocks'] });
			} catch (error) {
				// A bridge from before #578 checks `$accept` as an argument it does not know:
				// only that refusal turns blocks off for the peer, not any argument's.
				const e = /** @type {any} */ (error);
				if (e?.code !== 'INVALID_ARGUMENTS' || !String(e.message ?? '').includes('$accept')) {
					throw error;
				}
				noBlocks.add(peerId);
			}
		}
		return await call(named.name, named.args ?? {});
	} catch (error) {
		// A bridge or desktop from before #577 knows `request` only, and a
		// desktop serves fewer commands than the bridge's node.
		if (/** @type {any} */ (error)?.code !== 'UNKNOWN_COMMAND') throw error;
		pathOnly.add(key);
		return byPath();
	}
}

/**
 * The consumer on a device: the bridge's own node when it is connected and
 * proved, else which connected own devices serve the extension, and a fetch
 * that calls through either.
 *
 * @param {object} p
 * @param {any} p.libp2p the device-sync node
 * @param {() => string[]} p.devices the own devices connected now
 * @param {(peerId: string) => boolean} [p.isProved] the device gate's word on a peer (device-gate.js)
 * @param {() => Uint8Array | null} [p.bridgeKey] the bridge's own key of this generation (node.js
 *   `bridgeAuth`): calls to the bridge's node are sealed with it when the bridge seals
 * @param {string} [p.label]
 */
export async function startBridgeConsumer({
	libp2p,
	devices,
	isProved = () => true,
	bridgeKey = () => null,
	label = 'Belege'
}) {
	const consumer = createConsumer({ libp2p, label, limits: { request: MAX_STREAM_REQUEST } });
	await consumer.start?.();
	const self = () => libp2p.peerId.toString();

	/**
	 * The request limit each peer's manifest states, as far as asked
	 * (`consumer.limitsFor`): the bridge's node states one, a desktop that
	 * forwards and a bridge from before do not.
	 *
	 * @type {Map<string, number>}
	 */
	const stated = new Map();
	/** @type {Map<string, Promise<number>>} */
	const asking = new Map();
	/** @type {Map<string, number>} when the manifest was last read again for its limit, per peer */
	const reread = new Map();
	/**
	 * @param {string} peerId
	 * @param {{ refresh?: boolean }} [options] `refresh`: read the manifest again, not the
	 *   catalogue's copy – a bridge armed since its pairing states more than it did then
	 */
	function askLimit(peerId, { refresh = false } = {}) {
		let known = refresh ? undefined : asking.get(peerId);
		if (!known) {
			known = Promise.resolve()
				.then(() => consumer.limitsFor(peerId, EXTENSION, { refresh }))
				.then((/** @type {{ request: number }} */ l) => {
					stated.set(peerId, l.request);
					return l.request;
				})
				.finally(() => asking.delete(peerId));
			asking.set(peerId, known);
		}
		return known;
	}
	/**
	 * Whether every open connection to the peer is limited: UCEP keeps 64 KiB
	 * there, whatever the manifest says.
	 *
	 * @param {string} peerId
	 */
	const limitedOnly = (peerId) => {
		const open = libp2p
			.getConnections()
			.filter((/** @type {any} */ c) => c.remotePeer.toString() === peerId && c.status === 'open');
		return open.length > 0 && open.every((/** @type {any} */ c) => isLimited(c));
	};
	/**
	 * The request limit for a call to this peer now.
	 *
	 * @param {string} peerId
	 */
	async function requestLimit(peerId) {
		if (limitedOnly(peerId)) return LIMITS.request;
		const known = stated.get(peerId) ?? (await askLimit(peerId).catch(() => LIMITS.request));
		return limitedOnly(peerId) ? LIMITS.request : known;
	}
	// What a caller sizes a long call by (bridge-limit.js): the node's limit
	// once it is connected and its manifest read, asked as soon as it is.
	setBridgeRequestLimit(() => {
		const peerId = streamServer();
		if (!peerId) return LIMITS.request;
		const known = stated.get(peerId);
		// Asked once the node is there, so the next call is sized by it.
		if (known === undefined) askLimit(peerId).catch(() => {});
		return known === undefined || limitedOnly(peerId) ? LIMITS.request : known;
	});

	/**
	 * Whether a peer seals (its `help` says so): asked once per peer. A peer
	 * that answers `help` without it is one from before; a `help` that fails
	 * is asked again with the next call.
	 *
	 * @type {Map<string, Promise<boolean>>}
	 */
	const seals = new Map();
	/** @param {string} peerId */
	function sealsWith(peerId) {
		let known = seals.get(peerId);
		if (!known) {
			known = consumer
				.call(peerId, EXTENSION, 'help', {})
				.then((/** @type {any} */ help) => Number(help?.seal) >= 1);
			seals.set(peerId, known);
			known.catch(() => seals.delete(peerId));
		}
		return known;
	}

	/**
	 * The key calls to this peer are sealed with, or null: only the bridge's
	 * own node, when it seals.
	 *
	 * @param {string} peerId
	 */
	async function sealKey(peerId) {
		const key = peerId === bridgeNode?.peerId ? bridgeKey() : null;
		return key && (await sealsWith(peerId)) ? key : null;
	}

	/**
	 * One UCEP call to a peer of the extension: sealed to the bridge's own node
	 * when it seals, and then only a sealed answer counts.
	 *
	 * @param {string} peerId
	 * @param {string} name the command
	 * @param {unknown} args
	 * @param {{ signal?: AbortSignal }} [options]
	 * @returns {Promise<any>}
	 */
	async function callPeer(peerId, name, args, options) {
		const key = await sealKey(peerId);
		const call = key
			? await sealCall(key, { consumer: self(), provider: peerId, command: name }, args)
			: null;
		const sent = call ? call.sent : args;
		let limit = await requestLimit(peerId);
		try {
			checkRequestSize(name, sent, limit);
		} catch (error) {
			// The limit known may be from before the bridge was armed: asked once
			// more, at most once a minute per peer (a bridge from before stays so).
			if (!(error instanceof StreamTooLarge) || limit >= MAX_STREAM_REQUEST) throw error;
			if (Date.now() - (reread.get(peerId) ?? 0) < 60_000) throw error;
			reread.set(peerId, Date.now());
			await askLimit(peerId, { refresh: true }).catch(() => {});
			limit = await requestLimit(peerId);
			checkRequestSize(name, sent, limit);
		}
		try {
			const answer = await consumer.call(
				peerId,
				EXTENSION,
				name,
				/** @type {any} */ (sent),
				options
			);
			return call ? call.open(answer) : answer;
		} catch (error) {
			// UCEP refused the request itself before sending it (a connection that
			// turned limited meanwhile): the same as the check above.
			const e = /** @type {any} */ (error);
			if (e instanceof UcepError && e.code === 'TOO_LARGE' && e.part === 'request') {
				throw new StreamTooLarge(name, new TextEncoder().encode(JSON.stringify(sent)).length);
			}
			throw error;
		}
	}
	// Big answers of the bridge's node as blocks (#578): Bitswap on the
	// bridge's own protocol, which the device gate lets the bridge reach
	// (node.js `reach`). Without it, such an answer goes over HTTP as before.
	const blocks = await createBlockExchange({ libp2p }).catch(() => null);
	/** @type {Set<string>} */
	const noBlocks = new Set();

	/**
	 * `<peer> <command>` that a peer answered with UNKNOWN_COMMAND – a bridge
	 * or desktop from before #577, or a command a desktop does not serve: that
	 * call goes as `request` from then on.
	 *
	 * @type {Set<string>}
	 */
	const pathOnly = new Set();

	/** The device found last, kept a minute while it stays connected. */
	/** @type {{ peerId: string, at: number } | null} */
	let last = null;

	/** A connected own device that serves the bridge, or null. */
	async function server() {
		const connected = devices();
		if (last && Date.now() - last.at < 60_000 && connected.includes(last.peerId))
			return last.peerId;
		last = null;
		for (const peerId of connected) {
			const found = await consumer.addProvider(peerId).catch(() => null);
			if (found?.extensions?.some((/** @type {any} */ e) => e.extensionId === EXTENSION)) {
				last = { peerId, at: Date.now() };
				return peerId;
			}
		}
		return null;
	}

	/** The bridge's own node, when the books know it and it is connected and proved on this run. */
	function streamServer() {
		const peerId = bridgeNode?.peerId;
		if (!peerId || !isProved(peerId)) return null;
		const open = libp2p
			.getConnections()
			.some((/** @type {any} */ c) => c.remotePeer.toString() === peerId && c.status === 'open');
		return open ? peerId : null;
	}

	/**
	 * One bridge call through a peer that serves the extension: the same
	 * Request in, a Response out.
	 *
	 * @param {string} peerId
	 * @param {string | URL | Request} input
	 * @param {RequestInit} [init]
	 * @param {{ takesBlocks?: boolean }} [options] the peer is the bridge's own node, which hands big answers over as blocks
	 */
	async function callThrough(peerId, input, init = {}, { takesBlocks = false } = {}) {
		/** @type {any} */
		let answer;
		try {
			answer = await askPeer({
				call: (/** @type {string} */ name, /** @type {any} */ args) =>
					callPeer(peerId, name, args, {
						signal: init.signal ?? AbortSignal.timeout(CALL_WAIT_MS)
					}),
				peerId,
				input,
				init,
				pathOnly,
				blocks: takesBlocks && blocks !== null,
				noBlocks,
				sealed: (await sealKey(peerId)) !== null
			});
		} catch (error) {
			// The bridge said no to this device: an answer, not a way that failed –
			// no other way to the bridge may say yes instead (#579).
			const refusal = grantRefusal(error);
			if (!refusal) throw error;
			return new Response(JSON.stringify(refusal.json), {
				status: refusal.status,
				headers: { 'content-type': 'application/json' }
			});
		}
		/** @type {BodyInit} */
		let payload;
		if (answer.block && blocks) {
			// The sealed blocks over the bridge's Bitswap, checked and opened;
			// then the bridge may let them go (#578).
			payload = /** @type {BodyInit} */ (
				await blocks.fetch(answer.block, { signal: AbortSignal.timeout(BLOCK_WAIT_MS) })
			);
			callPeer(peerId, 'blob.done', { cid: answer.block.cid }).catch(() => {});
		} else if (answer.base64 !== undefined) {
			payload = /** @type {BodyInit} */ (fromBase64(answer.base64));
		} else {
			payload = JSON.stringify(answer.json ?? {});
		}
		return new Response(payload, {
			status: answer.status,
			headers: { 'content-type': answer.contentType || 'application/json' }
		});
	}

	/**
	 * fetch, through a desktop that serves its bridge.
	 *
	 * @param {string | URL | Request} input
	 * @param {RequestInit} [init]
	 */
	async function remoteFetch(input, init = {}) {
		const peerId = await server();
		if (!peerId) throw new TypeError('no own device serves a bridge');
		return callThrough(peerId, input, init);
	}

	/**
	 * fetch, over the stream to the bridge's own node. `waitMs`: how long to
	 * wait for the node to be connected and proved – right after an unlock the
	 * first calls come before that, and a device paired by invitation only has
	 * no token to fall back to HTTP with.
	 *
	 * @param {string | URL | Request} input
	 * @param {RequestInit} [init]
	 * @param {{ waitMs?: number }} [options]
	 */
	async function streamFetch(input, init = {}, { waitMs = 0 } = {}) {
		if (!bridgeNode) throw new TypeError('no bridge node is known');
		const until = Date.now() + waitMs;
		let peerId = streamServer();
		while (!peerId && Date.now() < until) {
			await new Promise((r) => setTimeout(r, 250));
			peerId = streamServer();
		}
		if (!peerId) throw new TypeError('the bridge’s node is not connected');
		for (;;) {
			try {
				return await callThrough(peerId, input, init, { takesBlocks: true });
			} catch (error) {
				// Connected and proved, but not yet told the extension: the bridge's
				// quiet identify names it only after the proof, a moment later (a
				// bridge just restarted). The call never left – it waits for that
				// too, within the same while, rather than fail at once.
				if (!unidentified(error) || Date.now() >= until) throw error;
				await new Promise((r) => setTimeout(r, 250));
				peerId = streamServer();
				while (!peerId && Date.now() < until) {
					await new Promise((r) => setTimeout(r, 250));
					peerId = streamServer();
				}
				if (!peerId) throw new TypeError('the bridge’s node is not connected');
			}
		}
	}

	/**
	 * Pair the bridge's node by its invitation and hand it its own key
	 * (bridge/src/node.js `handover`): from then on the bridge proves itself to
	 * the books' devices with it, as that one peer. The key goes once, over the
	 * Noise channel to the peer the invitation names; the books' device key
	 * never leaves the browser (database-keys.js deriveBridgeAuthBase).
	 *
	 * @param {object} p
	 * @param {string} p.invitation `web+ucep:pair?…`, as the bridge printed it
	 * @param {Uint8Array} p.authKey the bridge's own key of this generation (node.js `bridgeAuth`)
	 * @param {string[]} p.relays the relays the books use
	 * @param {string[]} p.devices the books' devices, this one included
	 * @param {(peerId: string) => void} [p.before] hears which peer is about to be dialled
	 * @returns {Promise<{ peerId: string, addrs: string[] }>} the bridge's node, and where it listens besides the relays
	 */
	async function pairBridge({ invitation, authKey, relays, devices: list, before }) {
		const inv = parseInvitation(invitation.trim());
		if (inv.extensionId !== EXTENSION) throw new UcepError('UNKNOWN_EXTENSION');
		before?.(inv.providerPeerId);
		await consumer.pairWithInvitation(invitation.trim());
		const handover = {
			bridgeAuth: toBase64(authKey),
			relays: relays.slice(0, 16),
			devices: [...new Set(list)].slice(0, 64)
		};
		// The key goes sealed with one from the invitation's secret, which came
		// from the bridge's own screen; to a bridge from before, as it is.
		if (await sealsWith(inv.providerPeerId)) {
			const call = await sealCall(
				await handoverSecret(inv.secret),
				{ consumer: self(), provider: inv.providerPeerId, command: 'handover' },
				handover
			);
			await call.open(
				await consumer.call(inv.providerPeerId, EXTENSION, 'handover', {
					...call.sent,
					inv: inv.invitationId
				})
			);
		} else {
			await consumer.call(inv.providerPeerId, EXTENSION, 'handover', handover);
		}
		// Armed, the bridge is the same peer: whether it seals, and what it takes, is asked anew.
		seals.delete(inv.providerPeerId);
		stated.delete(inv.providerPeerId);
		reread.delete(inv.providerPeerId);
		return {
			peerId: inv.providerPeerId,
			addrs: inv.addrs.filter((a) => !a.includes('/p2p-circuit'))
		};
	}

	/**
	 * The books' device list to the bridge's node, when it is connected: a
	 * device removed in the app is refused there too.
	 *
	 * @param {(string | { peerId: string, initial: string[] })[]} list peer ids, or with what a
	 *   device was given when added to the books (#579): the bridge gives that to a device new to it
	 * @returns {Promise<boolean>} whether the bridge took it
	 */
	async function tellDevices(list) {
		const peerId = streamServer();
		if (!peerId) return false;
		/** @type {Map<string, string | { peerId: string, initial: string[] }>} */
		const once = new Map();
		for (const d of list) once.set(typeof d === 'string' ? d : d.peerId, d);
		await callPeer(peerId, 'devices', { devices: [...once.values()].slice(0, 64) });
		return true;
	}

	/**
	 * "Kopplung lösen": the bridge's node forgets its key and runs unarmed,
	 * printing a new invitation (bridge/src/node.js `unpair`).
	 *
	 * @returns {Promise<boolean>} whether the bridge was reached
	 */
	async function forgetBridge() {
		const peerId = streamServer();
		if (!peerId) return false;
		await callPeer(peerId, 'unpair', {});
		seals.delete(peerId);
		stated.delete(peerId);
		return true;
	}

	/**
	 * What each device may do with the bridge (bridge/src/node.js `grants`):
	 * the device that paired it sees every device's, another its own.
	 *
	 * @returns {Promise<{ holder: boolean, scopes: string[], settable?: string[], devices: { peerId: string, scopes: string[], lastUsedAt: number | null, expiresAt: number | null }[] } | null>}
	 *   null: the bridge's node is not connected
	 */
	async function bridgeGrants() {
		const peerId = streamServer();
		if (!peerId) return null;
		return /** @type {any} */ (await callPeer(peerId, 'grants', {}));
	}

	/**
	 * Let a device whose access lapsed in again (bridge/src/node.js `renew`):
	 * only the device that paired the bridge may.
	 *
	 * @param {string} device peer id
	 */
	async function renewDevice(device) {
		const peerId = streamServer();
		if (!peerId) return false;
		await callPeer(peerId, 'renew', { peerId: device });
		return true;
	}

	/**
	 * What one device may call at the bridge (bridge/src/commands.js
	 * `device.scopes`): only the device that paired the bridge may set it.
	 *
	 * @param {string} device peer id
	 * @param {string[]} scopes
	 * @returns {Promise<string[] | null>} the scopes it holds now; null: the node is not connected
	 */
	async function setDeviceScopes(device, scopes) {
		const peerId = streamServer();
		if (!peerId) return null;
		const answer = /** @type {any} */ (
			await callPeer(peerId, 'device.scopes', { peerId: device, scopes })
		);
		if (answer?.status !== 200) {
			throw new Error(String(answer?.json?.error ?? answer?.json?.code ?? answer?.status));
		}
		return Array.isArray(answer.json?.scopes) ? answer.json.scopes : [];
	}

	return {
		consumer,
		forgetBridge,
		bridgeGrants,
		renewDevice,
		setDeviceScopes,
		server,
		streamServer,
		remoteFetch,
		streamFetch,
		pairBridge,
		tellDevices,
		async stop() {
			setBridgeRequestLimit(null);
			await blocks?.stop().catch(() => {});
			await consumer.stop?.();
		}
	};
}

/**
 * What the bridge's node answers when a device may not make a call (bridge
 * grants.js, #579), as the HTTP answer the bridge client knows: a scope the
 * device does not hold, scopes that lapsed, or a limit on what costs. The
 * per-minute limit on the model is the 429 a provider's limit is
 * (`LLM_RATE_LIMIT`), so a run waits and goes on; the day's tokens stop it.
 *
 * @param {any} error
 * @returns {{ status: number, json: { error: string, code: string } } | null}
 */
export function grantRefusal(error) {
	if (!(error instanceof UcepError) && typeof error?.code !== 'string') return null;
	const reason = String(error.message ?? '');
	switch (error.code) {
		case 'SCOPE_MISSING':
			return { status: 403, json: { error: reason, code: 'BRIDGE_SCOPE_MISSING' } };
		case 'GRANT_EXPIRED':
			return { status: 403, json: { error: reason, code: 'BRIDGE_GRANT_EXPIRED' } };
		case 'RATE_LIMITED':
			if (reason === 'llm-per-minute') {
				return { status: 429, json: { error: reason, code: 'LLM_RATE_LIMIT' } };
			}
			if (reason === 'llm-tokens-per-day') {
				return { status: 403, json: { error: reason, code: 'BRIDGE_LLM_DAY' } };
			}
			if (reason === 'backup-per-hour') {
				return { status: 429, json: { error: reason, code: 'BRIDGE_BACKUP_HOUR' } };
			}
			return null;
		default:
			return null;
	}
}

/**
 * The bridge's own node first, over the stream, when `stream` has it; then the
 * bridge on this machine over HTTP; when that cannot be reached either (a
 * phone: no bridge, or a page that may not call 127.0.0.1), an own device's.
 * Pairing and unpairing over HTTP go to HTTP only.
 *
 * `onRoute` hears which way a call went: 'stream' to the bridge's node,
 * 'local' over HTTP here, or 'device' through an own device's bridge.
 *
 * A call without a token (a device paired by invitation only) waits a while
 * for the node: HTTP would only answer 401.
 *
 * A call too large for the stream is answered 413 with STREAM_TOO_LARGE and
 * not handed on: the bridge on this machine may be another one than the
 * books' (a hosted bridge, a local one paired again since), with a token of
 * another pairing, and its 401 would send the person to pair for nothing.
 *
 * @param {{ local?: typeof fetch, stream?: () => ((input: any, init?: RequestInit, options?: { waitMs?: number }) => Promise<Response>) | null, remote: () => ((input: any, init?: RequestInit) => Promise<Response>) | null, onRoute?: (route: 'stream' | 'local' | 'device') => void, waitMs?: number }} p
 * @returns {typeof fetch}
 */
export function bridgeFetch({
	local = fetch,
	stream = () => null,
	remote,
	onRoute = () => {},
	waitMs = STREAM_WAIT_MS
}) {
	return /** @type {typeof fetch} */ (
		async (input, init) => {
			// The token is HTTP's: a peer over the stream is known by its proof.
			const headers = { .../** @type {Record<string, string>} */ (init?.headers ?? {}) };
			const hasToken = Boolean(headers.Authorization);
			delete headers.Authorization;
			const path = new URL(String(input instanceof Request ? input.url : input)).pathname;
			const over = HTTP_ONLY_PATH.test(path) ? null : stream();
			// The node was meant to answer and was not connected, with no token for HTTP:
			// whatever HTTP says then is about the token, not about this device.
			let nodeMissing = false;
			/** What the stream threw, when it was there and failed: the telling cause if HTTP fails too. @type {unknown} */
			let streamError = null;
			if (over) {
				try {
					// A while for the node, token or not: HTTP serves none of the bridge's
					// functions since #580, and a node reconnecting (a restarted bridge) is
					// there again in a moment.
					const res = await over(input, { ...init, headers }, { waitMs });
					onRoute('stream');
					return res;
				} catch (error) {
					if (error instanceof StreamTooLarge) return tooLarge();
					// Not connected, or the stream failed on its way (a connection left over
					// from before the bridge restarted, a node not identified yet): HTTP, when
					// there is one. Without a token HTTP serves none of the bridge's functions
					// (#580), so its 401 says nothing about this device's pairing either way.
					// The node answered and refused the call itself (bytes do not go over
					// the stream, `backup.put`): it is there, and HTTP's answer stands – a
					// 401 lets the caller take its other way (backup/keeper.js).
					if (refusedByNode(error)) {
						streamError = error;
					} else {
						nodeMissing = !hasToken;
						if (!notConnected(error)) streamError = error;
					}
				}
			}
			/** Why the node did not answer, for a device without a token. */
			const missing = () => (streamError ? streamFailed(streamError) : nodeUnreachable());
			/** @type {Response | null} */
			let gone = null;
			try {
				const res = await local(input, init);
				// The node refused it and HTTP wants a token: the caller's other way.
				if (res.status === 401 && !hasToken && refusedByNode(streamError)) {
					onRoute('local');
					return notOverStream();
				}
				// Not this device the bridge here refuses, but a call without its token:
				// another device's bridge may still answer, else the node is missing.
				if (nodeMissing && res.status === 401 && !remote()) return missing();
				// A bridge since #580 serves this over its node only: another device's may still.
				if (res.status !== 410 && !(nodeMissing && res.status === 401)) {
					onRoute('local');
					return res;
				}
				gone = res;
			} catch (error) {
				if (!remote()) {
					if (nodeMissing && !streamError) return nodeUnreachable();
					// The stream reached the node and failed there: that is the cause, not HTTP's.
					throw streamError ?? error;
				}
			}
			const through = remote();
			if (!through) {
				onRoute('local');
				return /** @type {Response} */ (gone);
			}
			try {
				const res = await through(input, { ...init, headers });
				onRoute('device');
				return res;
			} catch (error) {
				if (error instanceof StreamTooLarge) return tooLarge();
				// No own device serves one either: the books' bridge's node is
				// what is missing – a hosted one stopped, say –, not this device's pairing.
				if (nodeMissing) return missing();
				throw error;
			}
		}
	);
}
