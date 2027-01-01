// The books' Bitswap: the blocks behind a head, also through a relay.
//
// A head reaches another device over a relay's limited circuit (OrbitDB since
// 4.0.3). What it points to and the device lacks – earlier entries, the
// identity of a writer it has not seen – comes as blocks. Left as it is,
// `@helia/bitswap` does not run on a limited connection: two devices that
// never get a direct one (a symmetric NAT on one side is enough) saw each
// other's heads and could join none of them.
//
// So the books' Bitswap gets a view of libp2p of its own, as the bridge's has
// (@le-space/bridge-protocol exchange.js):
//
// - it hears of devices on a limited connection, and may open its streams
//   there. The option `runOnLimitedConnections` alone does neither in 4.0.6;
// - a stream is opened on a connection that is there. `dialProtocol` would try
//   for a direct connection first, each time, for longer than Bitswap waits;
// - a receipt file never goes through a relay that limits its circuits, as the
//   public ones do: it would carry every file. Bitswap asks every connected
//   device for what it wants, so this is decided where a message meets its
//   connection: on a limited one, file chunks are taken out of it, asked for
//   or sent. Chunks are the only raw blocks there are; entries, identities and
//   manifests are dag-cbor.
//
// A new direct connection can be open on one side and given up on the other.
// An answer sent there is lost, and Bitswap does not send it again when asked
// again at once. So a message goes to the next connection when one fails, and
// an entry's block that does not come is asked for again after a few seconds
// rather than at the end of OrbitDB's 30 – until then every write to that
// database waits.
//
// Nothing here opens a door: the device gate wraps the registrar below this,
// so a peer that has not proved the passkey is neither told of nor answered.

import { withBitswap } from '@helia/bitswap';
import { CID } from 'multiformats/cid';
import * as raw from 'multiformats/codecs/raw';

/** How long one of several connections may take to open a stream. */
const CONNECTION_TRY_MS = 2000;
/** How long an entry's block may take before it is asked for again: longer than Bitswap remembers an answer it sent (5 s). */
export const BLOCK_TRY_MS = 6000;
/** Bitswap forgets a want that was given up a moment later; asked for sooner, it would stay given up. */
const FORGET_MS = 200;

/** @param {any} connection */
const isOpen = (connection) => (connection?.status ?? 'open') === 'open';

/** A connection that may carry receipt files: no relay limits it. @param {any} connection */
export const carriesFiles = (connection) => isOpen(connection) && connection.limits == null;

/**
 * Whether a block's prefix (version, codec, hash, length, as varints) is a file
 * chunk's. Version 1 is one byte, and so is raw (0x55): a longer codec starts
 * with a byte above 0x7f.
 *
 * @param {Uint8Array} prefix
 */
const isFilePrefix = (prefix) => prefix[1] === raw.code;

/**
 * Take the file chunks out of a Bitswap message, asked for and sent.
 *
 * @param {{ wantlist: Map<string, { cid: Uint8Array }>, blocks: Map<string, { prefix: Uint8Array }> }} message
 */
export function withoutFiles(message) {
	for (const [key, { cid }] of message.wantlist)
		if (CID.decode(cid).code === raw.code) message.wantlist.delete(key);
	for (const [key, { prefix }] of message.blocks)
		if (isFilePrefix(prefix)) message.blocks.delete(key);
}

/**
 * libp2p as the books' Bitswap sees it.
 *
 * @param {any} libp2p
 * @returns {any}
 */
export function bitswapView(libp2p) {
	/** @type {Record<string, any>} */
	const own = {
		register: (/** @type {string} */ protocol, /** @type {any} */ topology) =>
			libp2p.register(protocol, { ...topology, notifyOnLimitedConnection: true }),
		async dialProtocol(
			/** @type {any} */ peer,
			/** @type {any} */ protocols,
			/** @type {any} */ options = {}
		) {
			const open = libp2p.getConnections(peer).filter(isOpen);
			// Nobody there: libp2p's own way, which refuses a limited connection.
			if (!open.length) return libp2p.dialProtocol(peer, protocols, options);
			const inOrder = [
				...open.filter(carriesFiles),
				...open.filter((/** @type {any} */ c) => !carriesFiles(c))
			];
			/** @type {unknown} */
			let failure;
			for (const [i, connection] of inOrder.entries()) {
				options.signal?.throwIfAborted();
				if (!isOpen(connection)) continue;
				const limited = !carriesFiles(connection);
				// Bitswap hands its message over with the options (network.js
				// `sendMessage`) and writes that same one once the stream is open. One
				// that cannot be looked at does not go through a relay.
				const { message } = options;
				if (limited) {
					if (!(message?.wantlist instanceof Map && message?.blocks instanceof Map))
						throw new Error('A Bitswap message that cannot be checked stays off a relay.');
					withoutFiles(message);
				}
				// The last one gets all the time there is.
				const turn = i < inOrder.length - 1 ? AbortSignal.timeout(CONNECTION_TRY_MS) : null;
				const signals = [options.signal, turn].filter(Boolean);
				try {
					return await connection.newStream(protocols, {
						...options,
						...(signals.length ? { signal: AbortSignal.any(signals) } : {}),
						...(limited ? { runOnLimitedConnection: true } : {})
					});
				} catch (error) {
					failure = error;
				}
			}
			throw failure ?? new Error('Every connection to the device closed.');
		}
	};
	return view(libp2p, own);
}

/**
 * Bitswap's `retrieve`, an entry's block asked for again while it does not
 * come. Not a file's: a chunk of 1 MiB may need longer than one try.
 *
 * @param {(cid: CID, options?: any) => Promise<Uint8Array>} retrieve
 * @param {number} [tryMs]
 */
export const askAgain =
	(retrieve, tryMs = BLOCK_TRY_MS) =>
	async (/** @type {CID} */ cid, /** @type {any} */ options = {}) => {
		if (cid.code === raw.code) return retrieve(cid, options);
		for (;;) {
			const turn = AbortSignal.timeout(tryMs);
			try {
				const signal = options.signal ? AbortSignal.any([options.signal, turn]) : turn;
				return await retrieve(cid, { ...options, signal });
			} catch (error) {
				// Given up by who asked, or failed for another reason than time. With
				// nobody to give it up, one try is all.
				if (!options.signal || options.signal.aborted || !turn.aborted) throw error;
			}
			await new Promise((resolve) => setTimeout(resolve, FORGET_MS));
			options.signal.throwIfAborted();
		}
	};

/** An object with some of its members replaced. @param {any} of @param {Record<string, any>} own */
const view = (of, own) =>
	new Proxy(of, {
		get(target, prop) {
			if (typeof prop === 'string' && Object.hasOwn(own, prop)) return own[prop];
			const value = Reflect.get(target, prop, target);
			return typeof value === 'function' ? value.bind(target) : value;
		}
	});

/**
 * `withBitswap` for the books' node.
 *
 * @template T
 * @param {T} helia a Helia node with its libp2p, not started yet
 * @returns {T}
 */
export function withBooksBitswap(helia) {
	/** @type {any} */
	let mixin = null;
	withBitswap(/** @type {any} */ ({ addMixin: (/** @type {any} */ m) => (mixin = m) }), {
		runOnLimitedConnections: true
	});
	/** @type {any} */ (helia).addMixin({
		...mixin,
		start: (/** @type {any} */ node) =>
			mixin.start(
				view(node, {
					libp2p: bitswapView(node.libp2p),
					addBlockBroker: (/** @type {any} */ broker) => {
						broker.retrieve = askAgain(broker.retrieve.bind(broker));
						node.addBlockBroker(broker);
					}
				})
			)
	});
	return helia;
}
