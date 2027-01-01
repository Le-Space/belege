// Two devices that meet through a relay only, never directly – one of them
// behind a symmetric NAT, say: the books' entries still reach both, a receipt
// file waits for a direct connection. Real libp2p nodes over a real relay with
// limited circuits, OrbitDB with the books' access lists; made-up data.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createLibp2p } from 'libp2p';
import { noise } from '@chainsafe/libp2p-noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { identify } from '@libp2p/identify';
import { webSockets } from '@libp2p/websockets';
import { circuitRelayServer, circuitRelayTransport } from '@libp2p/circuit-relay-v2';
import { gossipsub } from '@libp2p/gossipsub';
import { createHeliaLight } from 'helia';
import { withLibp2p } from '@helia/libp2p';
import { Identities, KeyStore, MemoryStorage, createOrbitDB } from '@orbitdb/core';
import * as dagCbor from '@ipld/dag-cbor';
import { multiaddr } from '@multiformats/multiaddr';
import { CID } from 'multiformats/cid';
import { base58btc } from 'multiformats/bases/base58';
import * as raw from 'multiformats/codecs/raw';
import { sha256 } from 'multiformats/hashes/sha2';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { sealedEncryption } from '../entry-encryption.js';
import { createBlobStore } from '../receipts/blob-store.js';
import { booksAccessController, sealAccessLists } from '../store/books-access.js';
import { retryLostHeads } from '../store/heads-retry.js';
import { passOnHeads } from '../store/pass-on-heads.js';
import SealedDocuments from '../store/sealed-documents.js';
import { askAgain, bitswapView, carriesFiles, withBooksBitswap } from './books-bitswap.js';

const cidOf = async (/** @type {any} */ codec, /** @type {Uint8Array} */ bytes) =>
	CID.createV1(codec.code, await sha256.digest(bytes));

describe('the books’ Bitswap on its connections', () => {
	const limited = () => ({ status: 'open', limits: { seconds: 60 }, newStream: vi.fn() });
	const direct = () => ({ status: 'open', newStream: vi.fn() });

	/** A message that asks for and sends one entry and one file chunk. */
	async function message() {
		const entry = await cidOf(dagCbor, new Uint8Array([1]));
		const chunk = await cidOf(raw, new Uint8Array([2]));
		const prefix = (/** @type {CID} */ c) => new Uint8Array([1, c.code, 0x12, 32]);
		const both = /** @type {[string, CID][]} */ ([
			['entry', entry],
			['chunk', chunk]
		]);
		return {
			wantlist: new Map(both.map(([k, c]) => [k, { cid: c.bytes }])),
			blocks: new Map(both.map(([k, c]) => [k, { prefix: prefix(c), data: new Uint8Array([0]) }]))
		};
	}

	const view = (/** @type {any[]} */ connections) => {
		const dialProtocol = vi.fn();
		return {
			dialProtocol,
			view: bitswapView({ getConnections: () => connections, dialProtocol, register: vi.fn() })
		};
	};

	it('takes file chunks out of what goes through a relay, asked for and sent', async () => {
		const connection = limited();
		const m = await message();
		const v = view([connection]);
		await v.view.dialProtocol('peer', '/ipfs/bitswap/1.2.0', { message: m });
		expect([...m.wantlist.keys()]).toEqual(['entry']);
		expect([...m.blocks.keys()]).toEqual(['entry']);
		expect(connection.newStream.mock.calls[0][1]).toMatchObject({ runOnLimitedConnection: true });
		// No new dial: it would try for a direct connection for longer than Bitswap waits.
		expect(v.dialProtocol).not.toHaveBeenCalled();
	});

	it('sends everything on a direct connection, and prefers that one', async () => {
		const [relayed, near] = [limited(), direct()];
		const m = await message();
		await view([relayed, near]).view.dialProtocol('peer', 'bitswap', { message: m });
		expect(m.wantlist.size).toBe(2);
		expect(m.blocks.size).toBe(2);
		expect(near.newStream).toHaveBeenCalledOnce();
		expect(relayed.newStream).not.toHaveBeenCalled();
	});

	it('takes the relay when the direct connection turns out dead, without the files', async () => {
		const [relayed, dead] = [limited(), direct()];
		dead.newStream.mockRejectedValue(new Error('closed by the other side'));
		const m = await message();
		await view([dead, relayed]).view.dialProtocol('peer', 'bitswap', { message: m });
		expect(relayed.newStream).toHaveBeenCalledOnce();
		expect([...m.blocks.keys()]).toEqual(['entry']);
	});

	it('asks again for an entry that does not come, not for a file, and stops when told', async () => {
		const never = (/** @type {any} */ _cid, /** @type {any} */ { signal }) =>
			new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
		const entry = await cidOf(dagCbor, new Uint8Array([1]));
		const chunk = await cidOf(raw, new Uint8Array([2]));
		const lostOnce = vi
			.fn()
			.mockImplementationOnce(never)
			.mockResolvedValue(new Uint8Array([1]));
		const signal = AbortSignal.timeout(5000);
		expect(await askAgain(lostOnce, 20)(entry, { signal })).toEqual(new Uint8Array([1]));
		expect(lostOnce).toHaveBeenCalledTimes(2);

		const file = vi.fn(never);
		await expect(
			askAgain(/** @type {any} */ (file), 20)(chunk, { signal: AbortSignal.timeout(100) })
		).rejects.toThrow();
		expect(file).toHaveBeenCalledOnce();

		const gone = vi.fn(never);
		await expect(
			askAgain(/** @type {any} */ (gone), 20)(entry, { signal: AbortSignal.timeout(100) })
		).rejects.toThrow();
	});

	it('sends nothing through a relay that it cannot look at', async () => {
		const connection = limited();
		await expect(view([connection]).view.dialProtocol('peer', 'bitswap', {})).rejects.toThrow();
		expect(connection.newStream).not.toHaveBeenCalled();
	});
});

describe('two devices that meet through a relay only', () => {
	let relayPort = '';
	let directAllowed = false;
	/** @type {any} */ let relay;
	/** @type {any} */ let owner;
	/** @type {any} */ let member;
	/** @type {any} */ let encryption;

	const common = () => ({
		connectionEncrypters: [noise()],
		streamMuxers: [yamux()],
		connectionGater: {
			denyDialMultiaddr: (/** @type {any} */ a) =>
				!directAllowed && !String(a).includes(`/tcp/${relayPort}/`)
		}
	});

	/** @param {string} name */
	async function node(name) {
		const libp2p = await createLibp2p({
			...common(),
			addresses: {
				listen: [`${relay.getMultiaddrs()[0]}/p2p-circuit`, '/ip4/127.0.0.1/tcp/0/ws']
			},
			transports: [webSockets(), circuitRelayTransport()],
			services: {
				identify: identify(),
				pubsub: gossipsub({
					emitSelf: false,
					allowPublishToZeroTopicPeers: true,
					runOnLimitedConnection: true
				})
			}
		});
		const helia = await withBooksBitswap(
			withLibp2p(createHeliaLight({ codecs: [dagCbor] }), libp2p)
		).start();
		const directory = await mkdtemp(join(tmpdir(), `belege-relayed-${name}-`));
		const orbitdb = await createOrbitDB({
			ipfs: helia,
			// @ts-expect-error `identities` is a documented option the bundled types omit
			identities: await Identities({
				ipfs: helia,
				keystore: await KeyStore({ storage: await MemoryStorage() })
			}),
			id: name,
			directory
		});
		const blobs = await createBlobStore({
			blockstore: helia.blockstore,
			key: new Uint8Array(32).fill(9),
			online: true,
			reachable: () => libp2p.getConnections().some((c) => carriesFiles(c) && !isRelay(c))
		});
		return { libp2p, helia, orbitdb, blobs, directory };
	}
	const isRelay = (/** @type {any} */ c) => c.remotePeer.equals(relay.peerId);

	/** @param {any} n @param {string} name */
	async function open(n, name) {
		const db = await n.orbitdb.open(name, {
			type: SealedDocuments.type,
			Database: SealedDocuments({ indexBy: 'id' }),
			AccessController: booksAccessController(owner.orbitdb.identity.id),
			encryption
		});
		// As repository.js opens a collection.
		for (const one of [db, db.access.listDatabase()]) {
			retryLostHeads(one);
			passOnHeads(one);
		}
		return db;
	}

	/** @param {() => Promise<boolean>} ok @param {string} what */
	async function until(ok, what, ms = 25_000) {
		const end = Date.now() + ms;
		while (!(await ok())) {
			if (Date.now() > end) throw new Error(`timed out: ${what}`);
			await new Promise((r) => setTimeout(r, 100));
		}
	}

	beforeAll(async () => {
		relay = await createLibp2p({
			...common(),
			addresses: { listen: ['/ip4/127.0.0.1/tcp/0/ws'] },
			transports: [webSockets()],
			services: {
				identify: identify(),
				relay: circuitRelayServer({ reservations: { defaultDataLimit: BigInt(1 << 24) } })
			}
		});
		relayPort = /\/tcp\/(\d+)/.exec(String(relay.getMultiaddrs()[0]))?.[1] ?? '';
		encryption = await sealedEncryption(new Uint8Array(32).fill(7), new Uint8Array(32).fill(8));
		sealAccessLists(encryption);
		owner = await node('owner');
		member = await node('member');
	}, 30_000);

	afterAll(async () => {
		for (const n of [owner, member]) {
			await n?.orbitdb.stop();
			await n?.helia.stop();
			if (n?.directory) await rm(n.directory, { recursive: true, force: true });
		}
		await relay?.stop();
		sealAccessLists(null);
	});

	it('the entries reach both, a file waits for a direct connection', async () => {
		const ownerBooks = await open(owner, 'relayed-books');
		for (const id of ['01A', '01B', '01C', '01D'])
			await ownerBooks.put({ id, partner: 'Wolkenfabrik Hosting GmbH', amountCents: -1234 });
		await ownerBooks.access.grant('write', member.orbitdb.identity.id);
		const file = new Uint8Array(4096).fill(0x20);
		const fileCid = await owner.blobs.put(file);

		// The member has the books' identity from its bundle; the owner has
		// never seen the member's.
		const { hash, bytes } = owner.orbitdb.identity;
		await member.helia.blockstore.put(CID.parse(hash, base58btc), bytes);
		const memberBooks = await open(member, 'relayed-books');
		expect(String(memberBooks.address)).toBe(String(ownerBooks.address));

		await member.libp2p.dial(
			multiaddr(`${relay.getMultiaddrs()[0]}/p2p-circuit/p2p/${owner.libp2p.peerId}`)
		);
		// The entries behind the head, which only Bitswap brings.
		await until(
			async () => Boolean((await memberBooks.get('01A')) && (await memberBooks.get('01D'))),
			'the member has every entry'
		);
		await until(
			async () => (await memberBooks.access.get('write')).has(member.orbitdb.identity.id),
			'the member may write'
		);
		// An entry of a writer whose identity the owner has to fetch.
		await memberBooks.put({ id: '01E', partner: 'Stromwerk Test AG', amountCents: 5678 });
		await until(
			async () => Boolean(await ownerBooks.get('01E')),
			'the owner has the member’s entry'
		);

		const links = () => member.libp2p.getConnections(owner.libp2p.peerId);
		expect(links().length).toBeGreaterThan(0);
		expect(links().some(carriesFiles)).toBe(false);

		// The file: not asked for, and not sent to who asks all the same.
		expect(member.blobs.canAsk()).toBe(false);
		await expect(member.blobs.fetch(fileCid)).rejects.toThrow('not on this device');
		const root = /** @type {any} */ (
			dagCbor.decode(await collect(owner.helia.blockstore.get(CID.parse(fileCid))))
		);
		await expect(
			collect(member.helia.blockstore.get(root.chunks[0], { signal: AbortSignal.timeout(2000) }))
		).rejects.toThrow();

		// Directly connected: it comes.
		directAllowed = true;
		const address = owner.libp2p
			.getMultiaddrs()
			.find((/** @type {any} */ a) => !String(a).includes('/p2p-circuit'));
		await member.libp2p.dial(address, { force: true });
		await until(async () => member.blobs.canAsk(), 'a connection that carries files');
		expect(await member.blobs.fetch(fileCid, { blockMs: 10_000 })).toBe('fetched');
		expect(await member.blobs.get(fileCid)).toEqual(file);
	}, 90_000);
});

/** @param {any} got */
async function collect(got) {
	/** @type {number[]} */
	const out = [];
	for await (const part of got) out.push(...part);
	return new Uint8Array(out);
}
