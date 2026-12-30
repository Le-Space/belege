import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { multiaddr } from '@multiformats/multiaddr';
import { generateKeyPairFromSeed } from '@libp2p/crypto/keys';
import { peerIdFromPrivateKey } from '@libp2p/peer-id';

import { deriveDevicePeerSeed } from '../database-keys.js';
import { createCollection } from '../store/repository.js';
import {
	DEVICE_PREFIX,
	blocked,
	deviceCode,
	bridgeScopesOf,
	deviceRecords,
	isDirectAddr,
	isPeerId,
	knownDevices,
	parseDeviceCode,
	setSyncGateClosed,
	startDeviceSync,
	MUTE_MS,
	HANGUP_EVERY_MS,
	PULSE_REPORT_MS,
	REGOSSIP_SETTLE_MS,
	REGOSSIP_TRIES,
	RESYNC_STAGGER_MS,
	syncLibp2pConfig
} from './device-sync.js';

const PRF = new Uint8Array(32).fill(9);
const SALT_A = 'a'.repeat(32);
const SALT_B = 'b'.repeat(32);
const hex = (/** @type {Uint8Array} */ b) => Buffer.from(b).toString('hex');

/** @param {string} salt */
const peerOf = async (salt) =>
	peerIdFromPrivateKey(
		await generateKeyPairFromSeed('Ed25519', await deriveDevicePeerSeed(PRF, salt))
	).toString();

describe('device peer key', () => {
	it('is the same for one device and different for two devices of one passkey', async () => {
		expect(hex(await deriveDevicePeerSeed(PRF, SALT_A))).toBe(
			hex(await deriveDevicePeerSeed(Uint8Array.from(PRF), SALT_A))
		);
		const a = await peerOf(SALT_A);
		const b = await peerOf(SALT_B);
		expect(a).not.toBe(b);
		expect(isPeerId(a)).toBe(true);
	});

	it('refuses a salt that is not 16 bytes of hex', async () => {
		await expect(deriveDevicePeerSeed(PRF, 'short')).rejects.toThrow(/salt/);
		await expect(deriveDevicePeerSeed(PRF, 'G'.repeat(32))).rejects.toThrow(/salt/);
	});
});

describe('knownDevices', () => {
	it('reads device records, and nothing else', async () => {
		const id = await peerOf(SALT_A);
		const devices = knownDevices([
			{ key: `${DEVICE_PREFIX}${id}`, value: { label: 'Chrome auf Mac', addedAt: '2026-01-02' } },
			{ key: `${DEVICE_PREFIX}${await peerOf(SALT_B)}`, deleted: true, value: {} },
			{ key: `${DEVICE_PREFIX}not-a-peer`, value: { label: 'x' } },
			{ key: 'matching', value: {} }
		]);
		expect(devices).toMatchObject([{ peerId: id, label: 'Chrome auf Mac', addedAt: '2026-01-02' }]);
		expect(devices).toHaveLength(1);
	});
});

describe('isDirectAddr', () => {
	const RELAY = '12D3KooWNmFsNbztWUBmnaGf1xXyxABwMY1KiE41szzspFevFxqG';
	const PEER = '12D3KooWPjceQrSwdWXPyLLeABRXmuqt69Rg3sBYbU1Nft9HyQ6X';
	it('calls a connection without a circuit direct', () => {
		expect(isDirectAddr(`/ip4/192.0.2.7/udp/4001/quic-v1/p2p/${PEER}`)).toBe(true);
	});
	it('calls WebRTC signalled through a relay direct', () => {
		expect(
			isDirectAddr(`/dns4/relay.example/tcp/443/tls/ws/p2p/${RELAY}/p2p-circuit/webrtc/p2p/${PEER}`)
		).toBe(true);
	});
	it('never calls a circuit direct, also not through a relay reached over WebRTC-Direct', () => {
		expect(
			isDirectAddr(`/dns4/relay.example/tcp/443/tls/ws/p2p/${RELAY}/p2p-circuit/p2p/${PEER}`)
		).toBe(false);
		expect(
			isDirectAddr(
				`/ip4/192.168.10.23/udp/4990/webrtc-direct/certhash/uEiD3OphLir77I26uAdKgLdpMSBwo8PcLVg8IzkNU9XUteQ/p2p/${RELAY}/p2p-circuit/p2p/${PEER}`
			)
		).toBe(false);
	});
});

describe('isPeerId', () => {
	it('takes Ed25519 peer ids only', () => {
		expect(isPeerId('')).toBe(false);
		expect(isPeerId(undefined)).toBe(false);
		expect(isPeerId('12D3KooW' + '0'.repeat(44))).toBe(false); // 0 is not base58
		expect(isPeerId('QmYyQSo1c1Ym7orWxLYvCrM2EmxFTANf8wXmmE7DWjhx5N')).toBe(false);
	});
});

describe('syncLibp2pConfig', () => {
	const gate = { service: () => ({}), isProved: () => false, onProved: () => () => {} };
	it('listens on the relays and for WebRTC, and keeps gossipsub on limited connections', () => {
		const relay = '/dns4/relay.example/tcp/443/wss/p2p/12D3KooWExample';
		const config = syncLibp2pConfig({ privateKey: {}, relays: [relay], gate });
		expect(config.addresses?.listen).toEqual([`${relay}/p2p-circuit`, '/webrtc']);
		expect(config.transports).toHaveLength(3);
		// No local relay: libp2p's rule for a browser holds – private addresses and
		// insecure WebSockets are not dialled – except on this machine, where the
		// bridge's own node listens (#575) …
		const deny = /** @type {any} */ (config.connectionGater?.denyDialMultiaddr);
		expect(deny(multiaddr('/ip4/192.168.1.5/tcp/4001/ws'))).toBe(true);
		expect(deny(multiaddr('/dns4/relay.example/tcp/443/ws'))).toBe(true);
		expect(deny(multiaddr(relay))).toBe(false);
		// `/tls/ws` is WebSockets over TLS, as the Le Space relays announce it.
		expect(deny(multiaddr('/dns4/relay.example/tcp/443/tls/ws/p2p/12D3KooWExample'))).toBe(false);
		expect(deny(multiaddr('/dns4/relay.example/tcp/443/tls/sni/relay.example/ws'))).toBe(false);
		expect(deny(multiaddr('/ip4/127.0.0.1/tcp/4002/ws/p2p/12D3KooWExample'))).toBe(false);
		// … and refuses a removed device either way.
		blocked.add('12D3KooWremoved');
		expect(config.connectionGater?.denyDialPeer?.(/** @type {any} */ ('12D3KooWremoved'))).toBe(
			true
		);
		expect(
			config.connectionGater?.denyInboundEncryptedConnection?.(
				/** @type {any} */ ('12D3KooWother'),
				/** @type {any} */ ({})
			)
		).toBe(false);
		blocked.clear();
		// The header's network switch: while shut, nobody is dialled or let in.
		setSyncGateClosed(true);
		const any = /** @type {any} */ ('12D3KooWother');
		expect(config.connectionGater?.denyDialPeer?.(any)).toBe(true);
		expect(config.connectionGater?.denyInboundConnection?.(/** @type {any} */ ({}))).toBe(true);
		expect(config.connectionGater?.denyOutboundConnection?.(any, /** @type {any} */ ({}))).toBe(
			true
		);
		setSyncGateClosed(false);
		expect(config.connectionGater?.denyDialPeer?.(any)).toBe(false);
		expect(config.connectionGater?.denyInboundConnection?.(/** @type {any} */ ({}))).toBe(false);
		// The device gate first, so it wraps the registrar before the others register.
		expect(Object.keys(config.services ?? {})).toEqual([
			'deviceGate',
			'identify',
			'identifyPush',
			'identifyPushDevices',
			'pubsub'
		]);
	});

	it('without a relay ("per QR"): no listen address, the QR transport, and a WebSocket to this machine only', () => {
		const config = syncLibp2pConfig({ privateKey: {}, relays: [], gate, mode: 'qr' });
		expect(config.addresses?.listen).toEqual([]);
		expect(config.transports).toHaveLength(2);
		const transport = /** @type {any} */ (config.transports ?? [])[0]({
			upgrader: {},
			peerId: {},
			privateKey: {},
			logger: { forComponent: () => Object.assign(() => {}, { error() {}, trace() {} }) }
		});
		expect(String(transport[Symbol.toStringTag])).toMatch(/qr/i);
		// The WebSocket reaches the books' bridge's node on 127.0.0.1 (#961), nothing else.
		const peer = '12D3KooWNmFsNbztWUBmnaGf1xXyxABwMY1KiE41szzspFevFxqG';
		const deny = (/** @type {string} */ addr) =>
			config.connectionGater?.denyDialMultiaddr?.(/** @type {any} */ ({ toString: () => addr }));
		expect(deny(`/webrtc/p2p/${peer}`)).toBe(false);
		expect(deny(`/ip4/127.0.0.1/tcp/4990/ws/p2p/${peer}`)).toBe(false);
		expect(deny(`/ip6/::1/tcp/4990/ws/p2p/${peer}`)).toBe(false);
		for (const addr of [
			`/dns4/relay.example.com/tcp/443/tls/ws/p2p/${peer}`,
			`/ip4/203.0.113.7/tcp/443/wss/p2p/${peer}`,
			`/ip4/192.168.10.23/tcp/4990/ws/p2p/${peer}`,
			`/ip4/127.0.0.1/tcp/4990/p2p/${peer}`,
			`/ip4/192.168.10.23/udp/4990/webrtc-direct/p2p/${peer}`,
			`/dns4/relay.example.com/tcp/443/tls/ws/p2p/${peer}/p2p-circuit/webrtc/p2p/${peer}`
		])
			expect(deny(addr), addr).toBe(true);
		// The gate and the services as on the relay path.
		expect(Object.keys(config.services ?? {})[0]).toBe('deviceGate');
	});

	it('in the own network: WebRTC-Direct to the bridge, and its private address may be dialled', () => {
		const relay =
			'/ip4/192.168.10.23/udp/4990/webrtc-direct/certhash/uEiD3OphLir77I26uAdKgLdpMSBwo8PcLVg8IzkNU9XUteQ/p2p/12D3KooWNmFsNbztWUBmnaGf1xXyxABwMY1KiE41szzspFevFxqG';
		const config = syncLibp2pConfig({ privateKey: {}, relays: [relay], gate, mode: 'lan' });
		expect(config.addresses?.listen).toEqual([`${relay}/p2p-circuit`, '/webrtc']);
		expect(config.transports).toHaveLength(3);
		expect(config.connectionGater?.denyDialMultiaddr?.(/** @type {any} */ ({}))).toBe(false);
	});

	it('"Beides": codes, the bridge’s relay and the public ones at once', () => {
		const config = syncLibp2pConfig({
			privateKey: {},
			relays: ['/dns4/relay.example/tcp/443/wss/p2p/12D3KooWExample'],
			gate,
			mode: 'both'
		});
		expect(config.transports).toHaveLength(5);
		expect(config.connectionGater?.denyDialMultiaddr?.(/** @type {any} */ ({}))).toBe(false);
	});

	it('lets a local test relay be dialled', () => {
		const config = syncLibp2pConfig({
			privateKey: {},
			relays: ['/ip4/127.0.0.1/tcp/4413/ws/p2p/12D3KooWExample'],
			gate
		});
		expect(config.connectionGater?.denyDialMultiaddr?.(/** @type {any} */ ({}))).toBe(false);
	});
});

describe('deviceRecords', () => {
	it('takes the latest record of a device, so a removal and a later add both count', async () => {
		const id = await peerOf(SALT_A);
		const key = `${DEVICE_PREFIX}${id}`;
		const at = (/** @type {string} */ t) => `2026-01-0${t}T00:00:00.000Z`;
		const removed = deviceRecords([
			{ key, updatedAt: at('1'), value: { label: 'Mac' } },
			{ key, updatedAt: at('2'), deleted: true, value: { label: 'Mac' } }
		]);
		expect(removed).toMatchObject([{ peerId: id, removed: true, changedAt: at('2') }]);
		expect(knownDevices([{ key, updatedAt: at('2'), deleted: true }])).toEqual([]);
		const back = deviceRecords([
			{ key, updatedAt: at('2'), deleted: true },
			{ key, updatedAt: at('3'), value: { label: 'Mac' } }
		]);
		expect(back).toMatchObject([{ removed: false, label: 'Mac' }]);
		// Added on another device before the device's own record arrived: its own name stays.
		const named = deviceRecords([
			{ key, updatedAt: at('1'), value: { label: 'Chrome auf Mac' } },
			{ key, updatedAt: at('2'), value: { label: '' } }
		]);
		expect(named).toMatchObject([{ label: 'Chrome auf Mac' }]);
	});

	it('carries what a device was given at the bridge when added, names only (#579)', async () => {
		const id = await peerOf(SALT_A);
		const key = `${DEVICE_PREFIX}${id}`;
		const at = '2026-01-01T00:00:00.000Z';
		const [given] = deviceRecords([
			{
				key,
				updatedAt: at,
				value: { bridgeScopes: ['bridge:mail:read', 'bridge:llm', 'bridge:llm', '../x', 7] }
			}
		]);
		expect(given.bridgeScopes).toEqual(['bridge:llm', 'bridge:mail:read']);
		// None ticked is a choice too; no list at all is every scope, as before.
		expect(
			deviceRecords([{ key, updatedAt: at, value: { bridgeScopes: [] } }])[0].bridgeScopes
		).toEqual([]);
		expect(deviceRecords([{ key, updatedAt: at, value: {} }])[0].bridgeScopes).toBeNull();
		expect(bridgeScopesOf('bridge:llm')).toBeNull();
	});
});

describe('the QR code of a device', () => {
	it('carries the id with a prefix; a pasted bare id is fine, anything else is not', async () => {
		const id = await peerOf(SALT_A);
		expect(parseDeviceCode(deviceCode(id))).toBe(id);
		expect(parseDeviceCode(` ${id} `)).toBe(id);
		expect(parseDeviceCode('https://example.test/')).toBeNull();
		expect(parseDeviceCode('belege-device:nonsense')).toBeNull();
	});
});

/** A settings collection in memory, as the repository builds it on OrbitDB. */
function memorySettings(/** @type {() => Date} */ now) {
	/** @type {Map<string, any>} */
	const rows = new Map();
	/** @type {Set<() => void>} */
	const listeners = new Set();
	const db = {
		get: async (/** @type {string} */ id) => (rows.has(id) ? { value: rows.get(id) } : null),
		put: async (/** @type {any} */ r) => {
			rows.set(r.id, structuredClone(r));
			for (const l of listeners) l();
		},
		all: async () => [...rows.values()].map((value) => ({ value })),
		events: {
			on: (/** @type {string} */ _e, /** @type {() => void} */ l) => listeners.add(l),
			off: (/** @type {string} */ _e, /** @type {() => void} */ l) => listeners.delete(l)
		}
	};
	return createCollection(db, 'settings', { author: 'did:test', now });
}

/** A libp2p that knows its id and its connections, and dials nobody. */
function fakeLibp2p(/** @type {string} */ self) {
	/** @type {{ remotePeer: { toString(): string }, limited: boolean, close(): Promise<void> }[]} */
	const connections = [];
	return {
		peerId: { toString: () => self },
		connections,
		connect(/** @type {string} */ peerId) {
			const c = {
				remotePeer: { toString: () => peerId },
				limited: false,
				close: async () => {
					connections.splice(connections.indexOf(c), 1);
				}
			};
			connections.push(c);
		},
		getConnections: () => connections,
		getMultiaddrs: () => [],
		dial: async () => {
			throw new Error('offline in tests');
		},
		addEventListener: () => {}
	};
}

describe('a place at the relay', () => {
	it('lost with its connection, it is asked for again – waiting longer after each failure', async () => {
		let clock = Date.parse('2026-03-01T10:00:00.000Z');
		const now = () => new Date(clock).toISOString();
		const settings = memorySettings(() => new Date((clock += 1)));
		const relay = '/dns4/relay.example/tcp/443/tls/ws/p2p/12D3KooWExampleRelay';
		const node = /** @type {any} */ (fakeLibp2p(await peerOf(SALT_A)));
		/** @type {string[][]} */
		const listened = [];
		/** @type {string[]} */
		let addrs = [];
		node.getMultiaddrs = () => addrs;
		node.components = {
			transportManager: {
				listen: async (/** @type {any[]} */ mas) => {
					listened.push(mas.map(String));
					throw new Error('the relay does not answer');
				}
			}
		};
		await startDeviceSync({
			libp2p: node,
			store: { settings, resync: async () => {} },
			relays: [relay],
			label: 'Mac',
			now
		});
		// At start: no place, so it listens on the relay again.
		expect(listened).toEqual([[`${relay}/p2p-circuit`]]);
		const nextRound = async () => {
			await settings.put({ key: 'x', value: clock });
			await new Promise((r) => setTimeout(r, 20));
		};
		// Right after a failure: it waits.
		await nextRound();
		expect(listened).toHaveLength(1);
		// After the wait: again, then a longer wait.
		clock += 31_000;
		await nextRound();
		expect(listened).toHaveLength(2);
		clock += 31_000;
		await nextRound();
		expect(listened).toHaveLength(2);
		// With a place at the relay: nothing to do.
		addrs = [`${relay}/p2p-circuit/p2p/12D3KooWSelf`];
		clock += 10 * 60_000;
		await nextRound();
		expect(listened).toHaveLength(2);
	});
});

describe('removing a device', () => {
	it('deletes its record, hangs up and refuses it; the removed one switches itself off', async () => {
		let clock = Date.parse('2026-03-01T10:00:00.000Z');
		const now = () => new Date((clock += 1000));
		const settings = memorySettings(now);
		const store = { settings, resync: async () => {} };
		const mac = await peerOf(SALT_A);
		const phone = await peerOf(SALT_B);
		const common = { store, relays: [], now: () => now().toISOString() };

		// The phone was switched on first, then the Mac added it.
		const phoneNode = fakeLibp2p(phone);
		let phoneRemoved = 0;
		const onPhone = await startDeviceSync({
			...common,
			libp2p: phoneNode,
			label: 'Android',
			since: '2026-03-01T09:00:00.000Z',
			onRemoved: () => phoneRemoved++
		});
		const macNode = fakeLibp2p(mac);
		/** @type {any} */ let state = null;
		const onMac = await startDeviceSync({
			...common,
			libp2p: macNode,
			label: 'Mac',
			onState: (s) => (state = s)
		});
		await onMac.refresh();
		macNode.connect(phone);
		expect(
			knownDevices(await settings.list())
				.map((d) => d.label)
				.sort()
		).toEqual(['Android', 'Mac']);

		await onMac.removeDevice(phone);
		expect(macNode.connections).toHaveLength(0);
		expect(blocked.has(phone)).toBe(true);
		expect(state.devices).toEqual([]);
		// The settings replicate (here: they are shared); the phone learns and leaves.
		await new Promise((r) => setTimeout(r, 0));
		expect(phoneRemoved).toBe(1);
		await expect(onMac.removeDevice(mac)).rejects.toThrow();

		// Switched on again on the phone, after the removal: it writes itself back.
		const again = await startDeviceSync({
			...common,
			libp2p: fakeLibp2p(phone),
			label: 'Android',
			since: now().toISOString(),
			onRemoved: () => phoneRemoved++
		});
		expect(phoneRemoved).toBe(1);
		expect(knownDevices(await settings.list()).map((d) => d.peerId)).toContain(phone);
		// A device that never saw the removal and was switched on before it stays off.
		await onMac.removeDevice(phone);
		const stale = await startDeviceSync({
			...common,
			libp2p: fakeLibp2p(phone),
			label: 'Android',
			since: '2026-03-01T09:00:00.000Z',
			onRemoved: () => phoneRemoved++
		});
		expect(phoneRemoved).toBeGreaterThanOrEqual(2);
		expect(/** @type {any} */ (stale).removed).toBe(true);
		for (const s of [onPhone, onMac, again, stale]) await s.stop();
		blocked.clear();
	});
});

describe('a device that is connected while gossipsub stays silent', () => {
	const RELAY = '/ip4/127.0.0.1/tcp/4001/p2p/12D3KooWRelayForTheSpec';
	const MESHSUB = '/meshsub/1.2.0';

	/** A node whose connections carry whatever protocols the test gives them. */
	function nodeWith(/** @type {string} */ self) {
		/** @type {any[]} */
		const connections = [];
		/** @type {string[]} */
		const dialled = [];
		const node = {
			peerId: { toString: () => self },
			connections,
			dialled,
			/** @param {string} peerId @param {string[]} [protocols] */
			connect(peerId, protocols = [MESHSUB]) {
				/** @type {any} */
				const c = {
					remotePeer: { toString: () => peerId },
					remoteAddr: { toString: () => `${RELAY}/p2p-circuit/p2p/${peerId}` },
					limited: false,
					streams: protocols.map((protocol) => ({ protocol })),
					close: async () => void connections.splice(connections.indexOf(c), 1)
				};
				connections.push(c);
			},
			getConnections: () => connections,
			getMultiaddrs: () => [],
			/** @param {any} addr */
			async dial(addr) {
				dialled.push(String(addr));
				// What a fresh circuit buys: a connection gossipsub actually uses.
				node.connect(String(String(addr).split('/p2p/').pop()));
			},
			/** @type {Record<string, ((e: any) => void)[]>} */
			listeners: {},
			/** @param {string} type @param {(e: any) => void} listener */
			addEventListener(type, listener) {
				(node.listeners[type] ??= []).push(listener);
			},
			/** The device goes away: every connection closes, as libp2p tells it. @param {string} peerId */
			async drop(peerId) {
				for (const c of connections.filter((x) => x.remotePeer.toString() === peerId)) {
					await c.close();
					for (const l of node.listeners['connection:close'] ?? []) l({ detail: c });
				}
			}
		};
		return node;
	}

	it('is hung up and dialled again, while a talking one is left alone', async () => {
		let ms = Date.parse('2026-03-01T10:00:00.000Z');
		let tick = 0;
		const settings = memorySettings(
			() => new Date(Date.parse('2026-03-01T09:00:00.000Z') + tick++)
		);
		const store = { settings, resync: async () => {} };
		const mac = await peerOf(SALT_A);
		const phone = await peerOf(SALT_B);
		const node = nodeWith(mac);
		const sync = await startDeviceSync({
			store,
			relays: [RELAY],
			libp2p: /** @type {any} */ (node),
			label: 'Mac',
			now: () => new Date(ms).toISOString()
		});
		const look = () => sync.addDevice(phone, 'Android');

		// Talking: nothing happens to it, however long it is watched.
		node.connect(phone, [MESHSUB]);
		await look();
		ms += 10 * 60_000;
		await look();
		expect(node.dialled).toEqual([]);
		expect(node.connections).toHaveLength(1);

		// Mute from here on: the first look only starts the clock …
		node.connections[0].streams = [{ protocol: '/ipfs/id/1.0.0' }];
		await look();
		expect(node.dialled).toEqual([]);

		// … and a connection that could still be settling is left alone …
		ms += MUTE_MS - 1000;
		await look();
		expect(node.dialled).toEqual([]);
		expect(node.connections).toHaveLength(1);

		// … but a mute one past MUTE_MS goes, and a new one is dialled in its place.
		ms += 2000;
		await look();
		expect(node.dialled).toEqual([`${RELAY}/p2p-circuit/p2p/${phone}`]);
		expect(node.connections).toHaveLength(1);
		expect(node.connections[0].streams).toEqual([{ protocol: MESHSUB }]);

		// A second alarm right away is ignored: a wrong guess must not loop.
		node.connections[0].streams = [{ protocol: '/ipfs/id/1.0.0' }];
		await look();
		ms += MUTE_MS + 1000;
		await look();
		expect(node.dialled).toHaveLength(1);

		// Past the rate limit it fires again.
		ms += HANGUP_EVERY_MS;
		await look();
		expect(node.dialled).toHaveLength(2);

		await sync.stop();
	});

	it('is not hung up where it cannot be dialled again (QR mode); gossipsub is put back on it instead', async () => {
		let ms = Date.parse('2026-03-01T10:00:00.000Z');
		let tick = 0;
		const settings = memorySettings(
			() => new Date(Date.parse('2026-03-01T09:00:00.000Z') + tick++)
		);
		const mac = await peerOf(SALT_A);
		const phone = await peerOf(SALT_B);
		const node = /** @type {any} */ (nodeWith(mac));
		/** @type {string[]} */
		const told = [];
		node.services = { pubsub: { protocols: [MESHSUB] } };
		node.components = {
			registrar: {
				getTopologies: () => [{ onConnect: (/** @type {any} */ p) => told.push(String(p)) }]
			}
		};
		// The mode "Ohne Relay, per QR": no relays, and the connection two codes built.
		const sync = await startDeviceSync({
			store: { settings, resync: async () => {} },
			relays: [],
			libp2p: node,
			label: 'Mac',
			now: () => new Date(ms).toISOString()
		});
		node.connect(phone, ['/ipfs/id/1.0.0']);
		const look = () => sync.addDevice(phone, 'Android');
		await look();
		ms += MUTE_MS + 1000;
		await look();
		ms += HANGUP_EVERY_MS + MUTE_MS;
		await look();
		// Still there: hanging it up would lose the device until the codes are scanned again.
		expect(node.connections).toHaveLength(1);
		expect(node.dialled).toEqual([]);
		expect(told).toContain(phone);
		await sync.stop();
	});

	it('that went away and comes back later gets the settling time a new connection gets', async () => {
		let ms = Date.parse('2026-03-01T10:00:00.000Z');
		let tick = 0;
		const settings = memorySettings(
			() => new Date(Date.parse('2026-03-01T09:00:00.000Z') + tick++)
		);
		const mac = await peerOf(SALT_A);
		const phone = await peerOf(SALT_B);
		const node = nodeWith(mac);
		const sync = await startDeviceSync({
			store: { settings, resync: async () => {} },
			relays: [RELAY],
			libp2p: /** @type {any} */ (node),
			label: 'Mac',
			now: () => new Date(ms).toISOString()
		});
		const look = () => sync.addDevice(phone, 'Android');
		// Mute, seen once: the clock runs …
		node.connect(phone, ['/ipfs/id/1.0.0']);
		await look();
		// … then it is gone, and minutes later back, its streams not open yet.
		await node.drop(phone);
		ms += 10 * 60_000;
		node.connect(phone, ['/ipfs/id/1.0.0']);
		await look();
		expect(node.dialled).toEqual([]);
		expect(node.connections).toHaveLength(1);
		await sync.stop();
	});

	it('tells every ping as a pulse, but the state once for the pings that came together', async () => {
		let tick = 0;
		const settings = memorySettings(
			() => new Date(Date.parse('2026-03-01T09:00:00.000Z') + tick++)
		);
		const mac = await peerOf(SALT_A);
		const phone = await peerOf(SALT_B);
		const node = nodeWith(mac);
		let states = 0;
		/** @type {any[]} */
		const pulses = [];
		const sync = await startDeviceSync({
			store: { settings, resync: async () => {} },
			relays: [RELAY],
			libp2p: /** @type {any} */ (node),
			label: 'Mac',
			onState: () => states++,
			onPulse: (p) => pulses.push(p)
		});
		node.connect(phone, [MESHSUB]);
		await sync.addDevice(phone, 'Android');
		await new Promise((r) => setTimeout(r, 20));
		const before = states;
		// The connection monitor writes each ping's round trip to `conn.rtt`.
		for (const rtt of [12, 14, 11, 13, 12]) node.connections[0].rtt = rtt;
		expect(pulses.map((p) => p.rtt)).toEqual([12, 14, 11, 13, 12]);
		expect(states).toBe(before);
		await new Promise((r) => setTimeout(r, PULSE_REPORT_MS + 100));
		expect(states).toBe(before + 1);
		await sync.stop();
	});
});

describe('the bridge on this machine, started again', () => {
	it('is dialled where its node listens now, and the books keep that address', async () => {
		let tick = 0;
		const settings = memorySettings(
			() => new Date(Date.parse('2026-03-01T09:00:00.000Z') + tick++)
		);
		const mac = await peerOf(SALT_A);
		const bridge = await peerOf(SALT_B);
		/** @type {string[]} */
		const dialled = [];
		/** @type {any[]} */
		const connections = [];
		let port = 50001;
		const node = {
			peerId: { toString: () => mac },
			getConnections: () => connections,
			getMultiaddrs: () => [],
			/** Only the port the bridge's node has taken answers; it sits at no relay. @param {any} addr */
			async dial(addr) {
				dialled.push(String(addr));
				if (!String(addr).startsWith(`/ip4/127.0.0.1/tcp/${port}/ws`)) throw new Error('refused');
				// As libp2p does: a dial to a peer it is connected to opens no second connection
				// (adding a device dials it, and so does the round the new record starts).
				if (connections.some((c) => c.remotePeer.toString() === bridge)) return;
				connections.push({
					remotePeer: { toString: () => bridge },
					remoteAddr: { toString: () => String(addr) },
					limited: false,
					streams: [],
					close: async () => void connections.splice(0, 1)
				});
			},
			addEventListener: () => {}
		};
		const sync = await startDeviceSync({
			store: { settings, resync: async () => {} },
			relays: [],
			libp2p: /** @type {any} */ (node),
			label: 'Mac',
			now: () => new Date(Date.parse('2026-03-01T10:00:00.000Z') + tick++).toISOString()
		});
		// Paired while it listened on the first port.
		await sync.addDevice(bridge, 'Bridge', {
			bridge: true,
			addrs: [`/ip4/127.0.0.1/tcp/${port}/ws/p2p/${bridge}`]
		});
		expect(connections).toHaveLength(1);

		// The bridge is started again and takes another port: the old address is dead.
		connections.length = 0;
		port = 50002;
		dialled.length = 0;
		await sync.addDevice(bridge, 'Bridge', { bridge: true, addrs: [] }).catch(() => {});
		expect(connections).toHaveLength(0);

		// Its status names the port in use.
		expect(await sync.bridgeListensAt(bridge, '/ip4/127.0.0.1/tcp/50002/ws')).toBe(true);
		expect(connections).toHaveLength(1);
		expect(dialled.at(-1)).toBe(`/ip4/127.0.0.1/tcp/50002/ws/p2p/${bridge}`);
		const kept = knownDevices(await settings.list({ includeDeleted: true })).find(
			(d) => d.peerId === bridge
		);
		expect(kept?.addrs).toEqual([`/ip4/127.0.0.1/tcp/50002/ws/p2p/${bridge}`]);

		// Told the same again: nothing new, nothing written.
		expect(await sync.bridgeListensAt(bridge, `/ip4/127.0.0.1/tcp/50002/ws/p2p/${bridge}`)).toBe(
			false
		);
		// Not an address on this machine, or not the bridge: left alone.
		expect(await sync.bridgeListensAt(bridge, '/dns4/example.com/tcp/443/tls/ws')).toBe(false);
		expect(await sync.bridgeListensAt(mac, '/ip4/127.0.0.1/tcp/50002/ws')).toBe(false);
	});

	it('whose pairing was undone may be dialled again while it is paired anew', async () => {
		let tick = 0;
		const settings = memorySettings(
			() => new Date(Date.parse('2026-03-01T09:00:00.000Z') + tick++)
		);
		const mac = await peerOf(SALT_A);
		const bridge = await peerOf(SALT_B);
		const node = {
			peerId: { toString: () => mac },
			getConnections: () => [],
			getMultiaddrs: () => [],
			dial: async () => {
				throw new Error('offline in tests');
			},
			addEventListener: () => {}
		};
		const sync = await startDeviceSync({
			store: { settings, resync: async () => {} },
			relays: [],
			libp2p: /** @type {any} */ (node),
			label: 'Mac',
			now: () => new Date(Date.parse('2026-03-01T10:00:00.000Z') + tick++).toISOString()
		});
		await sync.addDevice(bridge, 'Bridge', { bridge: true, addrs: [] });
		expect(blocked.has(bridge)).toBe(false);

		// "Kopplung lösen": a removed device, never dialled.
		await sync.removeDevice(bridge);
		expect(blocked.has(bridge)).toBe(true);

		// Paired again: let through for the dial, also across a round that reads the books.
		sync.expectDevice(bridge);
		expect(blocked.has(bridge)).toBe(false);
		await settings.put({ key: 'anything', value: 1 });
		await new Promise((r) => setTimeout(r, 20));
		expect(blocked.has(bridge)).toBe(false);

		// The pairing failed: shut out again.
		sync.expectDevice(bridge, false);
		expect(blocked.has(bridge)).toBe(true);

		// It worked: a device of the books again.
		sync.expectDevice(bridge);
		await sync.addDevice(bridge, 'Bridge', { bridge: true, addrs: [] });
		expect(blocked.has(bridge)).toBe(false);
		expect(
			knownDevices(await settings.list({ includeDeleted: true })).find((d) => d.peerId === bridge)
				?.removed
		).toBe(false);
	});
});

describe('the relay closes its circuit beside a direct connection (#393)', () => {
	const RELAY = '/ip4/127.0.0.1/tcp/4001/ws/p2p/12D3KooWRelayForTheSpec';
	const MESHSUB = '/meshsub/1.2.0';
	// The waits of this part are the app's own timers: simulated, not sat through.
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());
	const wait = (/** @type {number} */ ms) => vi.advanceTimersByTimeAsync(ms);

	/**
	 * A node with events, and a gossipsub that – as the real one – opens its
	 * outbound stream on the connection it is told of, and only there.
	 */
	function nodeWith(/** @type {string} */ self) {
		/** @type {any[]} */
		const connections = [];
		/** @type {Map<string, Set<(e: any) => void>>} */
		const listeners = new Map();
		/** @type {any[]} */
		const told = [];
		const topology = {
			onConnect: (/** @type {any} */ _peer, /** @type {any} */ connection) => {
				told.push(connection);
				connection.streams.push({ protocol: MESHSUB, direction: 'outbound' });
			}
		};
		const node = {
			peerId: { toString: () => self },
			connections,
			told,
			services: { pubsub: { protocols: [MESHSUB] } },
			components: { registrar: { getTopologies: () => [topology] } },
			/** @param {string} peerId @param {'circuit' | 'webrtc'} kind @param {any[]} [streams] */
			connect(peerId, kind, streams = []) {
				const c = {
					remotePeer: { toString: () => peerId },
					remoteAddr: {
						toString: () =>
							`${RELAY}/p2p-circuit${kind === 'webrtc' ? '/webrtc' : ''}/p2p/${peerId}`
					},
					status: 'open',
					// As libp2p 3 marks a relay's circuit: `limits`, and no `limited`.
					...(kind === 'circuit' ? { limits: { seconds: 120 } } : {}),
					streams,
					close: async () => node.drop(c)
				};
				connections.push(c);
				node.emit('connection:open', c);
				return c;
			},
			/** @param {any} c */
			drop(c) {
				connections.splice(connections.indexOf(c), 1);
				c.status = 'closed';
				node.emit('connection:close', c);
			},
			/** @param {string} type @param {any} detail */
			emit(type, detail) {
				for (const l of listeners.get(type) ?? []) l({ detail });
			},
			getConnections: () => connections,
			getMultiaddrs: () => [],
			dial: async () => {
				throw new Error('offline in tests');
			},
			addEventListener: (/** @type {string} */ type, /** @type {(e: any) => void} */ l) => {
				if (!listeners.has(type)) listeners.set(type, new Set());
				listeners.get(type)?.add(l);
			}
		};
		return node;
	}

	async function twoDevices() {
		let tick = 0;
		const settings = memorySettings(
			() => new Date(Date.parse('2026-03-01T09:00:00.000Z') + tick++)
		);
		let resyncs = 0;
		const store = { settings, resync: async () => void resyncs++ };
		const mac = await peerOf(SALT_A);
		const phone = await peerOf(SALT_B);
		const node = nodeWith(mac);
		const sync = await startDeviceSync({
			store,
			relays: [],
			libp2p: /** @type {any} */ (node),
			label: 'Mac'
		});
		await sync.addDevice(phone, 'Android');
		// The device with the greater id takes its turn later.
		const turn = 1100 + (mac > phone ? RESYNC_STAGGER_MS : 0);
		return { node, sync, phone, turn, resyncs: () => resyncs };
	}

	const BOTH = () => [
		{ protocol: MESHSUB, direction: 'outbound' },
		{ protocol: MESHSUB, direction: 'inbound' }
	];

	it('puts gossipsub on the connection that is left, and exchanges heads again', async () => {
		const { node, sync, phone, turn, resyncs } = await twoDevices();
		// As two devices are after they met: gossipsub on the circuit, WebRTC beside it.
		const circuit = node.connect(phone, 'circuit', BOTH());
		const direct = node.connect(phone, 'webrtc');
		// The heads exchange of the direct connection (below); out of the way first.
		await wait(turn);
		const before = resyncs();

		node.drop(circuit);
		await wait(REGOSSIP_SETTLE_MS + 50);
		// Told of the direct connection, as of a new one; nothing was hung up.
		expect(node.told).toEqual([direct]);
		expect(node.connections).toEqual([direct]);
		// Once the stream is there, the databases exchange their heads once more.
		await wait(1000 + turn);
		expect(resyncs()).toBe(before + 1);
		expect(node.told).toHaveLength(1);
		await sync.stop();
	});

	it('leaves a device alone whose streams were not on the connection that closed', async () => {
		const { node, sync, phone } = await twoDevices();
		const circuit = node.connect(phone, 'circuit');
		node.connect(phone, 'webrtc', BOTH());
		node.drop(circuit);
		await wait(REGOSSIP_SETTLE_MS + 50);
		expect(node.told).toEqual([]);
		await sync.stop();
	});

	it('does nothing when no connection is left, or while the network is paused', async () => {
		const { node, sync, phone } = await twoDevices();
		node.drop(node.connect(phone, 'circuit', BOTH()));
		await wait(REGOSSIP_SETTLE_MS + 50);
		expect(node.told).toEqual([]);

		const circuit = node.connect(phone, 'circuit', BOTH());
		node.connect(phone, 'webrtc');
		setSyncGateClosed(true);
		try {
			node.drop(circuit);
			await wait(REGOSSIP_SETTLE_MS + 50);
			expect(node.told).toEqual([]);
		} finally {
			setSyncGateClosed(false);
		}
		await sync.stop();
	});

	it('gives up after a few tries when the stream does not come', async () => {
		const { node, sync, phone } = await twoDevices();
		const circuit = node.connect(phone, 'circuit', BOTH());
		const direct = node.connect(phone, 'webrtc');
		// A gossipsub that is told and opens nothing.
		node.components.registrar.getTopologies = () => [
			{ onConnect: (/** @type {any} */ _p, /** @type {any} */ c) => void node.told.push(c) }
		];
		node.drop(circuit);
		await wait(REGOSSIP_SETTLE_MS + 2300);
		expect(node.told.length).toBeGreaterThanOrEqual(2);
		expect(node.told.length).toBeLessThanOrEqual(REGOSSIP_TRIES);
		expect(node.connections).toEqual([direct]);
		await sync.stop();
	});

	it('exchanges heads when a connection without limits opens, not for the limited circuit', async () => {
		const { node, sync, phone, turn, resyncs } = await twoDevices();
		const before = resyncs();
		// The books leave a limited connection alone (their own rule, not OrbitDB's since 4.0.3).
		node.connect(phone, 'circuit', BOTH());
		await wait(turn);
		expect(resyncs()).toBe(before);
		// The direct connection it signalled: now, once.
		node.connect(phone, 'webrtc');
		await wait(turn);
		expect(resyncs()).toBe(before + 1);
		await sync.stop();
	});

	it('lets the device with the smaller id exchange heads first', async () => {
		const mac = await peerOf(SALT_A);
		const phone = await peerOf(SALT_B);
		const [first, second] = mac < phone ? [mac, phone] : [phone, mac];
		/** @param {string} self @param {string} other */
		const resyncedAfter = async (self, other) => {
			let tick = 0;
			const settings = memorySettings(
				() => new Date(Date.parse('2026-03-01T09:00:00.000Z') + tick++)
			);
			let resyncs = 0;
			const node = nodeWith(self);
			const sync = await startDeviceSync({
				store: { settings, resync: async () => void resyncs++ },
				relays: [],
				libp2p: /** @type {any} */ (node),
				label: 'Mac'
			});
			await sync.addDevice(other, 'Android');
			node.connect(other, 'webrtc', BOTH());
			await wait(1100);
			const early = resyncs;
			await wait(RESYNC_STAGGER_MS);
			await sync.stop();
			return [early, resyncs];
		};
		expect(await resyncedAfter(first, second)).toEqual([1, 1]);
		expect(await resyncedAfter(second, first)).toEqual([0, 1]);
	});
});
