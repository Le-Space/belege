// The UCEP node against an invoicing app on two relays, whose identify message
// is larger than libp2p reads by default. With one relay on this machine, as
// the browser specs start it, this does not show. From Le-Space/invoice
// (net-start.spec.js there). Real libp2p nodes; made-up hosts.
import { afterEach, describe, expect, it } from 'vitest';
import { createLibp2p } from 'libp2p';
import { noise } from '@chainsafe/libp2p-noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { identify } from '@libp2p/identify';
import { memory } from '@libp2p/memory';
import { generateKeyPair, generateKeyPairFromSeed } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';
import { multiaddr } from '@multiformats/multiaddr';
import { ucepLibp2pConfig } from './net.js';

/** libp2p's default `identify({ maxMessageSize })`. */
const LIBP2P_DEFAULT = 8192;
const SERVED = '/uc/extension/invoice/0.5.0';

/** @type {any[]} */
const nodes = [];
afterEach(async () => {
	await Promise.all(nodes.splice(0).map((node) => node.stop().catch(() => {})));
});

/** @template T @param {T} node @returns {T} */
const kept = (node) => (nodes.push(node), node);

const seed = () => crypto.getRandomValues(new Uint8Array(32));

describe('the UCEP node and an app on two relays', () => {
	it('learns what an invoicing app on two relays serves, from a message above libp2p’s default', async () => {
		// Two relays, a dozen addresses each, each once more for WebRTC: 48, and
		// identify carries them twice (plain and in the signed peer record).
		const announce = [];
		for (let r = 0; r < 2; r++) {
			const relayId = peerIdFromPrivateKey(await generateKeyPair('Ed25519')).toString();
			for (let a = 0; a < 12; a++) {
				const through = `/dns4/made-up-relay-${r}-address-${a}.example.com/tcp/443/tls/ws/p2p/${relayId}/p2p-circuit`;
				announce.push(through, `${through}/webrtc`);
			}
		}
		const at = `/memory/invoicing-app-${Math.random().toString(36).slice(2)}`;
		const invoicing = kept(
			await createLibp2p({
				addresses: { listen: [at], announce },
				transports: [memory()],
				connectionEncrypters: [noise()],
				streamMuxers: [yamux()],
				services: { identify: identify() }
			})
		);
		await invoicing.handle(SERVED, () => {});

		// Belege's own configuration, only the transport is in memory.
		const privateKey = await generateKeyPairFromSeed('Ed25519', seed());
		const belege = kept(
			await createLibp2p({
				...ucepLibp2pConfig({ privateKey, relays: [] }),
				addresses: { listen: [] },
				transports: [memory()]
			})
		);
		/** @type {Promise<any>} */
		const identified = new Promise((resolve) =>
			belege.addEventListener('peer:identify', (/** @type {any} */ evt) => resolve(evt.detail))
		);
		await belege.dial(multiaddr(at));
		const told = await identified;

		expect(told.protocols).toContain(SERVED);
		expect(told.listenAddrs).toHaveLength(48);
		// the premise: this message is one libp2p's default would have dropped
		const addressBytes = told.listenAddrs.reduce(
			(/** @type {number} */ sum, /** @type {any} */ addr) => sum + addr.bytes.length,
			0
		);
		expect(2 * addressBytes).toBeGreaterThan(LIBP2P_DEFAULT);
	}, 10_000);
});
