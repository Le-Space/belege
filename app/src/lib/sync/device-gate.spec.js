// The device gate (device-gate.js) on real libp2p nodes over the in-memory
// transport: own devices of one passkey, a stranger without the gate, and one
// with a gate but another passkey.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createLibp2p } from 'libp2p';
import { memory } from '@libp2p/memory';
import { noise } from '@chainsafe/libp2p-noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { identify } from '@libp2p/identify';
import { gossipsub } from '@libp2p/gossipsub';
import { lpStream } from '@libp2p/utils';
import { multiaddr } from '@multiformats/multiaddr';

import { deriveDeviceAuthKey } from '../database-keys.js';
import {
	PROOF_PROTOCOL,
	checkDeviceProof,
	createDeviceGate,
	deviceProof,
	isOpenProtocol
} from './device-gate.js';

const SECRET = '/test/books/1.0.0';
const TOPIC = 'books';
const wait = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/** @param {() => boolean} ok */
async function until(ok, ms = 3000) {
	const end = Date.now() + ms;
	while (!ok()) {
		if (Date.now() > end) throw new Error('timed out');
		await wait(20);
	}
}

/**
 * A node like the device-sync one: gossipsub, and a protocol that hands out
 * the books.
 *
 * @param {string} name
 * @param {ReturnType<typeof createDeviceGate> | null} gate
 */
async function node(name, gate) {
	const libp2p = await createLibp2p({
		addresses: { listen: [`/memory/${name}`] },
		transports: [memory()],
		connectionEncrypters: [noise()],
		streamMuxers: [yamux()],
		services: {
			...(gate ? { deviceGate: gate.service } : {}),
			identify: identify(),
			pubsub: gossipsub({ emitSelf: false, allowPublishToZeroTopicPeers: true })
		}
	});
	await libp2p.handle(SECRET, async (stream) => {
		const lp = lpStream(stream);
		await lp.write(new TextEncoder().encode('Wolkenfabrik Hosting GmbH −12,34 €'));
		await stream.close();
	});
	/** @type {any} */ (libp2p.services.pubsub).subscribe(TOPIC);
	return libp2p;
}

/** Ask a node for the books. @param {any} from @param {any} to */
async function askBooks(from, to) {
	const stream = await from.dialProtocol(to.peerId, SECRET, { signal: AbortSignal.timeout(3000) });
	const answer = await lpStream(stream).read({ signal: AbortSignal.timeout(3000) });
	return new TextDecoder().decode(answer.subarray());
}

describe('deviceProof', () => {
	it('binds both peer ids and the key', async () => {
		const key = await deriveDeviceAuthKey(new Uint8Array(32).fill(1));
		const other = await deriveDeviceAuthKey(new Uint8Array(32).fill(2));
		const proof = await deviceProof(key, 'A', 'B');
		expect(await checkDeviceProof(key, proof, 'A', 'B')).toBe(true);
		expect(await checkDeviceProof(key, proof, 'B', 'A')).toBe(false);
		expect(await checkDeviceProof(key, proof, 'A', 'C')).toBe(false);
		expect(await checkDeviceProof(other, proof, 'A', 'B')).toBe(false);
		expect(await checkDeviceProof(key, proof.subarray(1), 'A', 'B')).toBe(false);
	});

	it('leaves only identify, the relay and the proof open', () => {
		expect(isOpenProtocol('/ipfs/id/1.0.0')).toBe(true);
		expect(isOpenProtocol('/ipfs/id/push/1.0.0')).toBe(true);
		expect(isOpenProtocol('/libp2p/circuit/relay/0.2.0/stop')).toBe(true);
		expect(isOpenProtocol('/belege/device-proof/1.0.0')).toBe(true);
		for (const p of [
			'/meshsub/1.1.0',
			'/ipfs/bitswap/1.2.0',
			'/orbitdb/heads/x',
			'/webrtc-signaling/0.0.1',
			'/uc/extension/belege-bridge/0.1.0'
		])
			expect(isOpenProtocol(p)).toBe(false);
	});
});

describe('device gate', () => {
	/** @type {any} */ let a;
	/** @type {any} */ let b;
	/** @type {any} */ let stranger;
	/** @type {any} */ let otherPasskey;
	/** @type {ReturnType<typeof createDeviceGate>} */ let gateA;
	/** @type {ReturnType<typeof createDeviceGate>} */ let gateB;

	beforeAll(async () => {
		const key = await deriveDeviceAuthKey(new Uint8Array(32).fill(7));
		gateA = createDeviceGate({ authKey: key, waitMs: 800 });
		gateB = createDeviceGate({ authKey: key, waitMs: 800 });
		const gateOther = createDeviceGate({
			authKey: await deriveDeviceAuthKey(new Uint8Array(32).fill(8)),
			waitMs: 800
		});
		a = await node('gate-a', gateA);
		b = await node('gate-b', gateB);
		stranger = await node('gate-stranger', null);
		otherPasskey = await node('gate-other', gateOther);
	});

	afterAll(async () => {
		await Promise.all([a, b, stranger, otherPasskey].map((n) => n?.stop()));
	});

	it('lets a device of the same passkey in: the books and gossipsub', async () => {
		await b.dial(multiaddr('/memory/gate-a'));
		await until(() => gateA.isProved(b.peerId.toString()) && gateB.isProved(a.peerId.toString()));
		expect(await askBooks(b, a)).toContain('Wolkenfabrik');
		expect(await askBooks(a, b)).toContain('Wolkenfabrik');
		await until(() =>
			b.services.pubsub.getSubscribers(TOPIC).some((/** @type {any} */ p) => p.equals(a.peerId))
		);
	});

	it('gives a stranger nothing: no books, no gossipsub, not even which topics', async () => {
		await stranger.dial(multiaddr('/memory/gate-a'));
		await expect(askBooks(stranger, a)).rejects.toThrow();
		await wait(1000);
		expect(gateA.isProved(stranger.peerId.toString())).toBe(false);
		expect(
			a.services.pubsub.getPeers().some((/** @type {any} */ p) => p.equals(stranger.peerId))
		).toBe(false);
		expect(stranger.services.pubsub.getSubscribers(TOPIC)).toHaveLength(0);
	});

	it('gives a device of another passkey nothing, dialling or dialled', async () => {
		await otherPasskey.dial(multiaddr('/memory/gate-a'));
		await expect(askBooks(otherPasskey, a)).rejects.toThrow();
		await a.dial(multiaddr('/memory/gate-other'));
		await expect(askBooks(otherPasskey, a)).rejects.toThrow();
		await wait(1000);
		expect(gateA.isProved(otherPasskey.peerId.toString())).toBe(false);
		expect(otherPasskey.services.pubsub.getSubscribers(TOPIC)).toHaveLength(0);
	});

	it('forgets a device, and proves again when asked (a first exchange that failed)', async () => {
		const peer = b.peerId.toString();
		gateA.forget(peer);
		expect(gateA.isProved(peer)).toBe(false);
		await gateA.proveTo(peer);
		expect(gateA.isProved(peer)).toBe(true);
		// A stranger is asked too, and stays one.
		await gateA.proveTo(stranger.peerId.toString());
		expect(gateA.isProved(stranger.peerId.toString())).toBe(false);
	});

	it('may refuse a right proof by the path it came over, on both sides', async () => {
		const key = await deriveDeviceAuthKey(new Uint8Array(32).fill(7));
		/** @type {Set<string>} */
		const allowed = new Set();
		const strict = createDeviceGate({
			authKey: key,
			waitMs: 800,
			admit: (peer) => allowed.has(peer)
		});
		const c = await node('gate-c', strict);
		try {
			// b holds the passkey, but c does not admit it (a new device over a public relay, say).
			await b.dial(multiaddr('/memory/gate-c'));
			await wait(1000);
			expect(strict.isProved(b.peerId.toString())).toBe(false);
			expect(gateB.isProved(c.peerId.toString())).toBe(false);
			await expect(askBooks(b, c)).rejects.toThrow();
			// Admitted now (its record is in the books): the next proof counts.
			allowed.add(b.peerId.toString());
			await strict.proveTo(b.peerId.toString());
			await until(() => strict.isProved(b.peerId.toString()));
			expect(await askBooks(b, c)).toContain('Wolkenfabrik');
		} finally {
			await c.stop();
		}
	});
});

describe('a peer that restarts while the other stays (#580)', () => {
	it('is proved to again on the new connection, and its protocols reach the one that stayed', async () => {
		const key = await deriveDeviceAuthKey(new Uint8Array(32).fill(7));
		const { generateKeyPair } = await import('@libp2p/crypto/keys');
		// The bridge's node keeps its key across a restart: the same peer id, a fresh gate.
		const bridgeKey = await generateKeyPair('Ed25519');
		/** @param {string} name */
		const bridgeRun = async (name) => {
			const gate = createDeviceGate({ authKey: key, waitMs: 800 });
			const libp2p = await createLibp2p({
				privateKey: bridgeKey,
				addresses: { listen: [`/memory/${name}`] },
				transports: [memory()],
				connectionEncrypters: [noise()],
				streamMuxers: [yamux()],
				services: { deviceGate: gate.service, identify: identify() }
			});
			await libp2p.handle(SECRET, async (stream) => {
				await lpStream(stream).write(new TextEncoder().encode('Stromwerk Test AG'));
				await stream.close();
			});
			return { gate, libp2p };
		};
		const pageGate = createDeviceGate({ authKey: key, waitMs: 800 });
		const page = await node('restart-page', pageGate);
		/** @type {string[]} */
		const provedTo = [];
		pageGate.onProved((peer) => provedTo.push(peer));
		const first = await bridgeRun('restart-bridge-1');
		const peer = first.libp2p.peerId.toString();
		try {
			await page.dial(multiaddr('/memory/restart-bridge-1'));
			await until(() => pageGate.isProved(peer) && first.gate.isProved(page.peerId.toString()));
			expect(await askBooks(page, first.libp2p)).toContain('Stromwerk');

			// `pnpm bridge` run anew, elsewhere: its gate knows nothing of the proof before.
			await first.libp2p.stop();
			await until(() => !pageGate.isProved(peer));
			const second = await bridgeRun('restart-bridge-2');
			try {
				await page.dial(multiaddr('/memory/restart-bridge-2'));
				await until(() => second.gate.isProved(page.peerId.toString()) && pageGate.isProved(peer));
				expect(await askBooks(page, second.libp2p)).toContain('Stromwerk');
				// Proved anew: whoever listens learns it again (identify asks for the full list).
				expect(provedTo).toEqual([peer, peer]);
			} finally {
				await second.libp2p.stop();
			}
		} finally {
			await page.stop();
			await Promise.resolve(first.libp2p.stop()).catch(() => {});
		}
	});
});

describe('the bridge’s own key (#575)', () => {
	it('proves the bridge as that one peer, with no books and no gossipsub; opens no device', async () => {
		const deviceKey = await deriveDeviceAuthKey(new Uint8Array(32).fill(7));
		const bridgeKey = new Uint8Array(32).fill(5);
		const bridgeGate = createDeviceGate({ authKey: bridgeKey, waitMs: 800 });
		const thiefGate = createDeviceGate({ authKey: bridgeKey, waitMs: 800 });
		const bridge = await node('gate-bridge', bridgeGate);
		const thief = await node('gate-thief', thiefGate);
		const bridgePeer = bridge.peerId.toString();
		// A device that knows its bridge: the bridge's key with that peer, the device key with all others.
		const deviceGate = createDeviceGate({
			keyFor: (peer) => (peer === bridgePeer ? bridgeKey : deviceKey),
			limited: (peer) => peer === bridgePeer,
			waitMs: 800
		});
		const d = await node('gate-d', deviceGate);
		const plain = createDeviceGate({ authKey: deviceKey, waitMs: 800 });
		const e = await node('gate-e', plain);
		try {
			// The device dials its bridge: both proved, with the bridge's key.
			await d.dial(multiaddr('/memory/gate-bridge'));
			await until(
				() => deviceGate.isProved(bridgePeer) && bridgeGate.isProved(d.peerId.toString())
			);
			// Proved, but limited: no books from the device, and not in its gossipsub.
			await expect(askBooks(bridge, d)).rejects.toThrow();
			await wait(1000);
			expect(
				d.services.pubsub.getPeers().some((/** @type {any} */ p) => p.equals(bridge.peerId))
			).toBe(false);
			// The bridge's key under another peer id: nothing.
			await thief.dial(multiaddr('/memory/gate-d'));
			await expect(askBooks(thief, d)).rejects.toThrow();
			await wait(1000);
			expect(deviceGate.isProved(thief.peerId.toString())).toBe(false);
			// The bridge's key on a device that does not name this bridge: nothing either.
			await bridge.dial(multiaddr('/memory/gate-e'));
			await expect(askBooks(bridge, e)).rejects.toThrow();
			await wait(1000);
			expect(plain.isProved(bridgePeer)).toBe(false);
		} finally {
			await Promise.all([bridge, thief, d, e].map((n) => n.stop()));
		}
	});
});

describe('what the bridge reaches all the same (#578)', () => {
	it('the protocol named in `reach`, and still not the books', async () => {
		const deviceKey = await deriveDeviceAuthKey(new Uint8Array(32).fill(7));
		const bridgeKey = new Uint8Array(32).fill(5);
		const BLOCKS = '/test/bridge-blocks/1.0.0';
		const bridgeGate = createDeviceGate({ authKey: bridgeKey, waitMs: 800 });
		const bridge = await node('reach-bridge', bridgeGate);
		const bridgePeer = bridge.peerId.toString();
		const deviceGate = createDeviceGate({
			keyFor: (peer) => (peer === bridgePeer ? bridgeKey : deviceKey),
			limited: (peer) => peer === bridgePeer,
			reach: ['/test/bridge-blocks/'],
			waitMs: 800
		});
		const d = await node('reach-d', deviceGate);
		/** @type {string[]} */
		const told = [];
		await d.register(BLOCKS, {
			onConnect: (/** @type {any} */ peer) => void told.push(peer.toString())
		});
		await d.handle(BLOCKS, async (/** @type {any} */ stream) => {
			await lpStream(stream).write(new TextEncoder().encode('a block'));
			await stream.close();
		});
		const stranger = await node('reach-stranger', null);
		/** @param {any} from */
		const askBlocks = async (from) => {
			const stream = await from.dialProtocol(d.peerId, BLOCKS, {
				signal: AbortSignal.timeout(3000)
			});
			const got = await lpStream(stream).read({ signal: AbortSignal.timeout(3000) });
			return new TextDecoder().decode(got.subarray());
		};
		await bridge.handle(BLOCKS, async (/** @type {any} */ stream) => stream.close());
		try {
			await d.dial(multiaddr('/memory/reach-bridge'));
			await until(() => deviceGate.isProved(bridgePeer));
			expect(await askBlocks(bridge)).toBe('a block');
			await expect(askBooks(bridge, d)).rejects.toThrow();
			// Its topology learns of the bridge (identify names the protocol to it).
			await until(() => told.includes(bridgePeer), 5000);
			// A stranger reaches neither.
			await stranger.dial(multiaddr('/memory/reach-d'));
			await expect(askBlocks(stranger)).rejects.toThrow();
		} finally {
			await Promise.all([bridge, d, stranger].map((n) => n.stop()));
		}
	});
});

describe('whom the proof is offered to', () => {
	it('not to a relay the node dials: the relay never sees the protocol’s name', async () => {
		const key = await deriveDeviceAuthKey(new Uint8Array(32).fill(9));
		// A relay that would notice: it has a handler for the proof's protocol.
		const relay = await createLibp2p({
			addresses: { listen: ['/memory/offer-relay'] },
			transports: [memory()],
			connectionEncrypters: [noise()],
			streamMuxers: [yamux()],
			services: { identify: identify() }
		});
		let offered = 0;
		await relay.handle(PROOF_PROTOCOL, (stream) => {
			offered++;
			stream.abort(new Error('no device'));
		});
		const relayId = relay.peerId.toString();
		const gate = createDeviceGate({
			authKey: key,
			waitMs: 800,
			offer: (peer) => peer !== relayId
		});
		const device = await node('offer-device', gate);
		const other = await node('offer-other', createDeviceGate({ authKey: key, waitMs: 800 }));
		try {
			await device.dial(multiaddr('/memory/offer-relay'));
			await device.dial(multiaddr('/memory/offer-other'));
			// The other device is offered the proof and let in …
			await until(() => gate.isProved(other.peerId.toString()));
			// … the relay was not asked, then or later.
			await wait(300);
			expect(offered).toBe(0);
			expect(gate.isProved(relayId)).toBe(false);
		} finally {
			await Promise.all([relay, device, other].map((n) => n.stop()));
		}
	});

	it('the control: without the rule the relay is offered it', async () => {
		const key = await deriveDeviceAuthKey(new Uint8Array(32).fill(9));
		const relay = await createLibp2p({
			addresses: { listen: ['/memory/offer-relay-2'] },
			transports: [memory()],
			connectionEncrypters: [noise()],
			streamMuxers: [yamux()],
			services: { identify: identify() }
		});
		let offered = 0;
		await relay.handle(PROOF_PROTOCOL, (stream) => {
			offered++;
			stream.abort(new Error('no device'));
		});
		const device = await node('offer-device-2', createDeviceGate({ authKey: key, waitMs: 800 }));
		try {
			await device.dial(multiaddr('/memory/offer-relay-2'));
			await until(() => offered > 0);
			expect(offered).toBe(1);
		} finally {
			await Promise.all([relay, device].map((n) => n.stop()));
		}
	});
});
