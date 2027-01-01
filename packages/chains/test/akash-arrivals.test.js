// The arrival of a swap across chains on Akash: found in the indexer's blocks,
// counted once however many relayers delivered it. Made-up addresses, hashes
// and amounts.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { cleanArrivals } from '../src/akash-arrivals.js';
import { oncePerPacket } from '../src/akash-console.js';
import { normalizeCosmosTx } from '../src/cosmos.js';
import { AKASH_CHAIN } from '../src/cosmos-chains.js';
import { createWalletService } from '../src/wallets.js';
import {
	blockTime,
	consoleTx,
	cosmosTx,
	fakeCosmosAddress,
	fakeHash,
	startFakeAkashConsole,
	startFakeCosmos
} from './support/fake-cosmos.js';

const wallet = fakeCosmosAddress('swap wallet', 'akash');
const other = fakeCosmosAddress('someone else', 'akash');
const relayer = fakeCosmosAddress('relayer one', 'akash');
const b64 = (/** @type {unknown} */ v) => btoa(JSON.stringify(v));
const LOWEST = 100_000;
/** Six seconds a block up to the node's window. */
const sixSeconds = (/** @type {number} */ height) =>
	new Date(Date.parse('2026-06-01T00:00:00Z') + (height - LOWEST) * 6000).toISOString();

/**
 * @param {string} seed
 * @param {number} height
 * @param {{ sequence?: string, amount?: string, receiver?: string, success?: boolean, denom?: string, snake?: boolean }} [o]
 */
const relayed = (
	seed,
	height,
	{
		sequence = '77',
		amount = '15200000',
		receiver = wallet,
		success = true,
		denom = 'transfer/channel-1/uakt',
		snake = false
	} = {}
) => {
	const data = b64({ denom, amount, sender: 'osmo1exampleexampleexample', receiver });
	return {
		...consoleTx({
			seed,
			height,
			signers: [relayer],
			fee: 4000,
			success,
			messages: [
				{ type: 'MsgUpdateClient', data: {} },
				{
					type: 'MsgRecvPacket',
					data: {
						packet: snake
							? {
									sequence: Number(sequence),
									source_port: 'transfer',
									source_channel: 'channel-1',
									destination_channel: 'channel-9',
									data
								}
							: {
									sequence,
									sourcePort: 'transfer',
									sourceChannel: 'channel-1',
									destinationChannel: 'channel-9',
									data
								}
					}
				}
			]
		}),
		datetime: sixSeconds(height)
	};
};

const SENT = 60_000;
const swap = (height = SENT, minAmount = '15000000') => ({
	sentAt: new Date(Date.parse(sixSeconds(height)) - 2000).toISOString(),
	minAmount
});

/**
 * @param {ReturnType<typeof relayed>[]} txs
 * @param {Record<string, unknown>} request
 * @param {{ node?: Record<string, unknown>, timeOf?: (height: number) => string }} [o]
 */
async function sync(txs, request, { node: nodeOptions = {}, timeOf = sixSeconds } = {}) {
	const node = await startFakeCosmos({
		network: 'akashnet-2',
		earliestHeight: LOWEST,
		txs: [],
		balances: { [wallet]: [] },
		...nodeOptions
	});
	const indexer = await startFakeAkashConsole({
		txs,
		unlisted: txs.map((t) => t.hash),
		timeOf
	});
	try {
		// The service's own fetch, with the node's lowest block at its time here.
		const service = createWalletService({
			allowLoopback: true,
			sleep: async () => {},
			fetch: async (url, init) => {
				const res = await fetch(url, init);
				if (!String(url).startsWith(node.url)) return res;
				const text = (await res.text()).replaceAll(
					blockTime(LOWEST).slice(0, 19),
					timeOf(LOWEST).slice(0, 19)
				);
				return new Response(text, { status: res.status, headers: res.headers });
			}
		});
		const result = /** @type {any} */ (
			await service.sync({
				chain: 'akash',
				address: wallet,
				endpoints: { ...node.endpoints, indexer: indexer.url },
				...request
			})
		);
		return { result, calls: indexer.calls };
	} finally {
		await node.close();
		await indexer.close();
	}
}
const moved = (/** @type {any} */ result) =>
	result.entries.map((/** @type {any} */ e) => [e.hash, e.type, e.amount]);

describe('the arrival of a swap across chains', () => {
	test('found by its time, whatever spelling the packet has', async () => {
		for (const snake of [false, true]) {
			const tx = relayed('arrival', SENT + 6, { snake });
			const { result, calls } = await sync([tx], { arrivals: [swap()] });
			assert.deepEqual(result.history.arrivals, [{ status: 'found', hash: tx.hash }]);
			assert.deepEqual(moved(result), [[tx.hash, 'received', '15.2']]);
			assert.equal(result.entries[0].id, `${tx.hash}:c1.0:AKT`);
			assert.equal(result.entries[0].packet, 'channel-9/77');
			assert.equal(result.entries[0].kind, 'transfer');
			assert.ok(calls.filter((c) => c.startsWith('/v1/blocks/')).length < 45, 'bounded');
		}
	});

	test('the same packet relayed twice counts once: the first in the block', async () => {
		const pair = [relayed('first', SENT + 5), relayed('second', SENT + 5)];
		for (const txs of [pair, [...pair].reverse()]) {
			const { result } = await sync(txs, { arrivals: [swap()] });
			assert.deepEqual(moved(result), [[txs[0].hash, 'received', '15.2']]);
			// …and when both come in by their hash, in either order.
			for (const hashes of [txs.map((t) => t.hash), txs.map((t) => t.hash).reverse()]) {
				const named = await sync(txs, { hashes });
				assert.deepEqual(moved(named.result), [[txs[0].hash, 'received', '15.2']]);
			}
		}
		const late = [relayed('late', SENT + 6), relayed('early', SENT + 5)];
		const { result } = await sync(late, { hashes: late.map((t) => t.hash) });
		assert.deepEqual(moved(result), [[late[1].hash, 'received', '15.2']]);
	});

	test('another receiver, too little, too much, another coin, a failed one: none', async () => {
		const wrong = [
			relayed('receiver', SENT + 2, { receiver: other, sequence: '1' }),
			relayed('little', SENT + 3, { amount: '14999999', sequence: '2' }),
			relayed('much', SENT + 3, { amount: '30000001', sequence: '3' }),
			relayed('coin', SENT + 4, { denom: 'uosmo', sequence: '4' }),
			relayed('failed', SENT + 5, { success: false, sequence: '5' }),
			relayed('before', SENT - 3, { sequence: '6' }),
			relayed('too late', SENT + 150, { sequence: '7' })
		];
		const { result, calls } = await sync(wrong, { arrivals: [swap()] });
		assert.deepEqual(result.history.arrivals, [{ status: 'none' }]);
		assert.deepEqual(result.entries, []);
		assert.ok(calls.filter((c) => c.startsWith('/v1/blocks/')).length <= 150, 'bounded');
		// A right one among them is still found.
		const right = relayed('right', SENT + 9, { sequence: '8' });
		const again = await sync([...wrong, right], { arrivals: [swap()] });
		assert.deepEqual(again.result.history.arrivals, [{ status: 'found', hash: right.hash }]);
	});

	test('two swaps close together each get their own arrival', async () => {
		const a = relayed('a', SENT + 12, { sequence: '1', amount: '15100000' });
		const b = relayed('b', SENT + 14, { sequence: '2', amount: '15300000' });
		const { result } = await sync([a, b], { arrivals: [swap(SENT + 3), swap()] });
		assert.deepEqual(
			result.history.arrivals.map((/** @type {any} */ x) => x.hash),
			[b.hash, a.hash],
			'in the order asked'
		);
		assert.equal(result.entries.length, 2);
		// One of them known by its hash already: the open swap gets the other.
		const one = await sync([a, b], { hashes: [a.hash], arrivals: [swap()] });
		assert.deepEqual(one.result.history.arrivals, [{ status: 'found', hash: b.hash }]);
		assert.equal(one.result.entries.length, 2);
	});

	test('the search is bounded: what is not reached is for later', async () => {
		const many = Array.from({ length: 30 }, (_, i) => swap(SENT - i * 1000));
		const { result, calls } = await sync([], { arrivals: many });
		const states = result.history.arrivals.map((/** @type {any} */ a) => a.status);
		assert.equal(states.length, 20);
		assert.ok(states.includes('none') && states.includes('later'));
		assert.ok(calls.filter((c) => c.startsWith('/v1/blocks/')).length <= 600);
	});

	test('a chain that stood still, and blocks of another pace, are found too', async () => {
		const halted = (/** @type {number} */ h) =>
			h >= SENT + 4 ? sixSeconds(h) : new Date(Date.parse(sixSeconds(h)) - 9e7).toISOString();
		const tx = { ...relayed('after', SENT + 6), datetime: halted(SENT + 6) };
		const sentAt = new Date(Date.parse(halted(SENT + 4)) - 1000).toISOString();
		const { result } = await sync([tx], { arrivals: [{ ...swap(), sentAt }] }, { timeOf: halted });
		assert.equal(result.history.arrivals[0].status, 'found');
	});

	test('the indexer failing is no "not found", and a request without swaps asks no block', async () => {
		const { result } = await sync(
			[],
			{ arrivals: [swap(), { sentAt: 'x', minAmount: '1' }] },
			{
				timeOf: (h) => (h === LOWEST ? sixSeconds(h) : 'no time')
			}
		);
		assert.deepEqual(result.history.arrivals, [{ status: 'unread' }, { status: 'invalid' }]);
		const plain = await sync([relayed('arrival', SENT + 6)], {});
		assert.equal(plain.result.history.arrivals, undefined);
		assert.equal(plain.calls.filter((c) => c.startsWith('/v1/blocks/')).length, 0);
	});

	test('what the request may ask', () => {
		assert.deepEqual(cleanArrivals('x'), []);
		assert.deepEqual(
			cleanArrivals([
				null,
				{ sentAt: '2026-05-01', minAmount: '5' },
				{ ...swap(), minAmount: '0' }
			]),
			[null, null, null]
		);
		assert.equal(cleanArrivals([swap()])[0]?.least, 15000000n);
	});

	test('the node’s reading of an arrival: the same kind, and the same packet', async () => {
		const raw = /** @type {any} */ (
			cosmosTx({
				seed: 'node arrival',
				height: 1200,
				fee: { payer: relayer, amount: '4000uakt' },
				transfers: [{ sender: other, recipient: wallet, amount: '15200000uakt' }]
			})
		);
		const at = raw.tx_result.events.findLastIndex((/** @type {any} */ e) => e.type === 'transfer');
		const msg = raw.tx_result.events[at].attributes.filter(
			(/** @type {any} */ a) => a.key === 'msg_index'
		);
		raw.tx_result.events.splice(Math.max(at - 2, 0), 0, {
			type: 'recv_packet',
			attributes: [
				{ key: 'packet_sequence', value: '77' },
				{ key: 'packet_dst_channel', value: 'channel-9' },
				...msg
			]
		});
		const [fromNode] = normalizeCosmosTx(raw, {
			address: wallet,
			chain: AKASH_CHAIN,
			time: blockTime(1200)
		}).entries;
		assert.deepEqual(
			[fromNode.type, fromNode.kind, fromNode.asset, fromNode.amount, fromNode.packet],
			['received', 'transfer', 'AKT', '15.2', 'channel-9/77']
		);
		// Delivered again later, read from the indexer: once.
		const again = { ...fromNode, hash: fakeHash('again'), id: 'again', height: 1201 };
		assert.deepEqual(await oncePerPacket([again, fromNode], async () => []), [fromNode]);
	});
});
