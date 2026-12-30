// What a device tells the others of itself (announce.js), and that identify
// between two devices goes through – on real libp2p nodes over the in-memory
// transport, with the addresses two relays give a device. Every name and
// address here is made up (documentation ranges, example.com).
import { afterEach, describe, expect, it } from 'vitest';
import { createLibp2p } from 'libp2p';
import { memory } from '@libp2p/memory';
import { noise } from '@chainsafe/libp2p-noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { identify, identifyPush } from '@libp2p/identify';
import { gossipsub } from '@libp2p/gossipsub';
import { generateKeyPair } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';
import { multiaddr } from '@multiformats/multiaddr';

import { deriveDeviceAuthKey } from '../database-keys.js';
import { createDeviceGate } from './device-gate.js';
import { gatedIdentify } from './quiet-identify.js';
import { announcedAddrs } from './announce.js';
import { syncLibp2pConfig } from './device-sync.js';

const PRF = new Uint8Array(32).fill(7);
const wait = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));
/** @param {() => boolean | Promise<boolean>} ok */
async function until(ok, ms = 6000) {
	const end = Date.now() + ms;
	while (!(await ok())) {
		if (Date.now() > end) throw new Error('timed out');
		await wait(25);
	}
}
const newPeerId = async () => String(peerIdFromPrivateKey(await generateKeyPair('Ed25519')));

/**
 * A relay as the books are configured with it, and the twelve addresses such
 * a relay announces: its name, its IPv4 and IPv6 address, for TCP, WebSocket
 * and QUIC, and the names of its own certificate.
 *
 * @param {number} n
 */
async function relay(n) {
	const id = await newPeerId();
	const name = `relay-${n}.example.com`;
	const cert = `k51example${n}`.padEnd(62, 'x');
	const v4 = `192.0.2.${n}`;
	const v6 = `2001:db8::${n}`;
	const hosts = [
		`/dns4/${name}/tcp/443/tls/ws`,
		`/dns6/${name}/tcp/443/tls/ws`,
		`/ip4/${v4}/tcp/9091`,
		`/ip6/${v6}/tcp/9091`,
		`/ip4/${v4}/tcp/9092/ws`,
		`/ip6/${v6}/tcp/9092/ws`,
		`/ip4/${v4}/udp/9094/quic-v1`,
		`/ip6/${v6}/udp/9094/quic-v1`,
		`/ip4/${v4}/tcp/9092/tls/sni/192-0-2-${n}.${cert}.libp2p.direct/ws`,
		`/dns4/192-0-2-${n}.${cert}.libp2p.direct/tcp/9092/tls/ws`,
		`/ip6/${v6}/tcp/9092/tls/sni/2001-db8--${n}.${cert}.libp2p.direct/ws`,
		`/dns6/2001-db8--${n}.${cert}.libp2p.direct/tcp/9092/tls/ws`
	];
	return {
		configured: `/dns4/${name}/tcp/443/tls/ws/p2p/${id}`,
		addrs: hosts.map((h) => `${h}/p2p/${id}`)
	};
}

/** A device's addresses at these relays, as libp2p makes them: a place, and the same for WebRTC. @param {{ addrs: string[] }[]} relays */
const places = (relays) =>
	relays.flatMap((r) => r.addrs.flatMap((a) => [`${a}/p2p-circuit/webrtc`, `${a}/p2p-circuit`]));

/** @type {any[]} */
let nodes = [];
afterEach(async () => {
	await Promise.all(nodes.map((n) => n.stop()));
	nodes = [];
});

/**
 * A node like the one that syncs the books (device-sync.js), which would
 * announce `addrs`.
 *
 * @param {string} name
 * @param {string[]} addrs
 * @param {string[] | null} relays the configured relays, to announce as the app does; null: everything
 */
async function booksNode(name, addrs, relays) {
	const gate = createDeviceGate({ authKey: await deriveDeviceAuthKey(PRF), waitMs: 1500 });
	const whoAmI = gatedIdentify(gate);
	gate.onProved((peer) => {
		whoAmI.learn(peer).catch(() => {});
	});
	const node = await createLibp2p({
		addresses: {
			listen: [`/memory/${name}`],
			announce: addrs,
			...(relays
				? { announceFilter: (/** @type {any[]} */ all) => announcedAddrs(all, relays) }
				: {})
		},
		transports: [memory()],
		connectionEncrypters: [noise()],
		streamMuxers: [yamux()],
		services: {
			deviceGate: gate.service,
			...whoAmI.services,
			pubsub: gossipsub({ emitSelf: false, allowPublishToZeroTopicPeers: true })
		}
	});
	nodes.push(node);
	return { node, gate };
}

/** What `from` knows of `of`: its protocols and where it listens. @param {any} from @param {any} of */
async function known(from, of) {
	const peer = await from.peerStore.get(of.peerId).catch(() => null);
	return {
		protocols: /** @type {string[]} */ (peer?.protocols ?? []),
		addrs: /** @type {string[]} */ (
			(peer?.addresses ?? []).map((/** @type {any} */ a) => String(a.multiaddr))
		)
	};
}

describe('what a device announces', () => {
	it('of 48 addresses at two relays, the four through the relays’ configured address', async () => {
		const relays = [await relay(1), await relay(2)];
		const self = await newPeerId();
		const all = places(relays).map((a) => `${a}/p2p/${self}`);
		expect(all).toHaveLength(48);
		const told = announcedAddrs(
			all,
			relays.map((r) => r.configured)
		);
		expect(told.sort()).toEqual(
			relays
				.flatMap((r) => [
					`${r.configured}/p2p-circuit/p2p/${self}`,
					`${r.configured}/p2p-circuit/webrtc/p2p/${self}`
				])
				.sort()
		);
	});

	it('the node that syncs the books announces like this', async () => {
		const relays = [await relay(1), await relay(2)];
		const gate = createDeviceGate({ authKey: await deriveDeviceAuthKey(PRF) });
		const config = syncLibp2pConfig({
			privateKey: await generateKeyPair('Ed25519'),
			relays: relays.map((r) => r.configured),
			gate
		});
		const filter = /** @type {any} */ (config.addresses).announceFilter;
		expect(filter(places(relays).map((a) => multiaddr(a)))).toHaveLength(4);
	});

	it('an address that is no place at a relay stays, and so does a place without its own peer id', async () => {
		const [one] = [await relay(1)];
		const all = [
			'/ip4/127.0.0.1/tcp/8765/ws',
			`${one.configured}/p2p-circuit`,
			`${one.addrs[2]}/p2p-circuit`
		];
		expect(announcedAddrs(all, [one.configured])).toEqual(all.slice(0, 2));
	});

	it('a relay that announces nothing as it is configured keeps all its places', async () => {
		const [one, two] = [await relay(1), await relay(2)];
		const all = places([one, two]);
		// The second relay was configured by an address it does not announce.
		const told = announcedAddrs(all, [
			one.configured,
			`/dns4/other.example.com/tcp/443/tls/ws/p2p/${await newPeerId()}`
		]);
		expect(told).toHaveLength(2 + 24);
	});

	it('takes multiaddrs as libp2p hands them over, and hands the same ones back', async () => {
		const [one] = [await relay(1)];
		const all = places([one]).map((a) => multiaddr(a));
		const told = announcedAddrs(all, [one.configured]);
		expect(told).toHaveLength(2);
		expect(all).toEqual(expect.arrayContaining(told));
	});
});

describe('identify between two devices with a place at two relays', () => {
	it('announced as the app does, each learns the other’s protocols and where it listens', async () => {
		const relays = [await relay(1), await relay(2)];
		const configured = relays.map((r) => r.configured);
		const a = await booksNode('announce-a', places(relays), configured);
		const b = await booksNode('announce-b', places(relays), configured);
		await b.node.dial(multiaddr('/memory/announce-a'));
		await until(async () => (await known(b.node, a.node)).protocols.includes('/meshsub/1.2.0'));
		await until(async () => (await known(a.node, b.node)).protocols.includes('/meshsub/1.2.0'));
		const { addrs } = await known(a.node, b.node);
		expect(addrs).toEqual(expect.arrayContaining(configured.map((r) => `${r}/p2p-circuit/webrtc`)));
		expect(addrs.filter((x) => x.includes('/p2p-circuit'))).toHaveLength(4);
	});

	it('a device that still announces all 48 is understood all the same', async () => {
		const relays = [await relay(1), await relay(2)];
		const old = await booksNode('announce-old', places(relays), null);
		const now = await booksNode(
			'announce-now',
			places(relays),
			relays.map((r) => r.configured)
		);
		await now.node.dial(multiaddr('/memory/announce-old'));
		await until(async () => (await known(now.node, old.node)).protocols.includes('/meshsub/1.2.0'));
		expect((await known(now.node, old.node)).addrs.length).toBeGreaterThanOrEqual(48);
	});

	it('the control: libp2p’s own identify throws the answer with 48 addresses away', async () => {
		const relays = [await relay(1), await relay(2)];
		const loud = await booksNode('announce-loud', places(relays), null);
		const asker = await createLibp2p({
			transports: [memory()],
			connectionEncrypters: [noise()],
			streamMuxers: [yamux()],
			services: { identify: identify(), identifyPush: identifyPush() }
		});
		nodes.push(asker);
		const connection = await asker.dial(multiaddr('/memory/announce-loud'));
		// The identify libp2p runs by itself on a new connection has failed by now.
		await wait(400);
		expect((await known(asker, loud.node)).addrs.filter((x) => x.includes('/p2p-circuit'))).toEqual(
			[]
		);
		await expect(/** @type {any} */ (asker.services.identify).identify(connection)).rejects.toThrow(
			/length|size|long/i
		);
	});

	it('and reads the answer of a device that announces as the app does', async () => {
		const relays = [await relay(1), await relay(2)];
		const quiet = await booksNode(
			'announce-quiet',
			places(relays),
			relays.map((r) => r.configured)
		);
		const asker = await createLibp2p({
			transports: [memory()],
			connectionEncrypters: [noise()],
			streamMuxers: [yamux()],
			services: { identify: identify(), identifyPush: identifyPush() }
		});
		nodes.push(asker);
		await asker.dial(multiaddr('/memory/announce-quiet'));
		await until(
			async () =>
				(await known(asker, quiet.node)).addrs.filter((x) => x.includes('/p2p-circuit')).length ===
				4
		);
	});
});
