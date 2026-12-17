// SPDX-License-Identifier: AGPL-3.0-or-later
// Nym's Nyx as ledger entries, read from a fake Nyx node: NYM and NYX, the
// fee its own entry to the network, only NYM priced. Every address, hash and
// amount is made up (fake-cosmos.js).
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { moduleAddress } from '../src/bech32.js';
import { NYX_CHAIN } from '../src/cosmos-chains.js';
import * as nyx from '../src/nyx.js';
import { NYX, fakeCosmosAddress, startFakeCosmos } from './support/fake-cosmos.js';

describe('Nyx against a fake node', () => {
	/** @type {Awaited<ReturnType<typeof startFakeCosmos>>} */ let node;
	before(async () => {
		node = await startFakeCosmos();
	});
	after(() => node?.close());

	const period = { from: '2026-09-01', to: '2026-09-30' };

	test('NYM and NYX as ledger entries; fees to the network; only NYM priced', async () => {
		const entries = await nyx.readNyx({
			account: NYX.wallet,
			...period,
			endpoints: node.endpoints
		});
		assert.ok(entries.length > 0);
		for (const e of entries) {
			assert.equal(e.schema, 'le-space.ledger/1');
			assert.equal(e.chain, 'nyx');
			assert.equal(e.account, NYX.wallet);
			assert.ok(e.id.startsWith(`nyx:${NYX.wallet}:`), e.id);
		}
		const fees = entries.filter((e) => e.type === 'fee');
		assert.ok(fees.length >= 6, 'every fee the wallet paid');
		for (const f of fees) {
			assert.deepEqual(
				[f.kind, f.counterparty, f.counterpartyLabel, f.success, f.asset, f.priceAs],
				['fee', 'nyx', 'Nyx-Netzwerk (Gebühr an Validatoren)', true, 'NYM', 'NYM']
			);
		}
		// The failed send moved nothing but its fee.
		assert.ok(!entries.some((e) => e.type !== 'fee' && e.amount === '-999'));
		const nyxIn = entries.find((e) => e.asset === 'NYX');
		assert.ok(nyxIn, 'NYX arrives next to the IBC voucher');
		assert.deepEqual([nyxIn.amount, nyxIn.priceAs], ['2', ''], 'NYX has no market price');
		assert.ok(!entries.some((e) => String(e.asset).startsWith('ibc/')), 'vouchers left out');
		const reward = entries.find((e) => e.kind === 'reward');
		assert.equal(reward?.amount, '1.234567');
		const send = entries.find((e) => e.memo === 'Rechnung Test 1' && e.type !== 'fee');
		assert.deepEqual([send?.amount, send?.counterparty], ['-12.5', NYX.friend]);
	});

	test('a statement derives the balances from today’s', async () => {
		const s = await nyx.statementNyx({ account: NYX.wallet, ...period, endpoints: node.endpoints });
		assert.equal(s.method, 'derived');
		assert.ok(s.entries.length > 0);
		assert.ok(s.closing.NYM, 'a NYM balance');
		assert.equal(s.closing.NYX, '2');
	});

	test('the period cuts', async () => {
		const none = await nyx.readNyx({
			account: NYX.wallet,
			from: '2026-10-01',
			to: '2026-10-31',
			endpoints: node.endpoints
		});
		assert.deepEqual(none, []);
	});
});

test('addresses are checked by their bech32 checksum before anything is fetched', async () => {
	const account = fakeCosmosAddress('wolkenfabrik');
	assert.ok(nyx.isAddress(account));
	assert.ok(account.startsWith('n1'));
	assert.ok(!nyx.isAddress('n1notreal'));
	assert.ok(!nyx.isAddress(moduleAddress('akash', 'x')));
	let asked = 0;
	const fetch = /** @type {typeof globalThis.fetch} */ (
		async () => {
			asked++;
			return new Response('{}', { status: 503 });
		}
	);
	await assert.rejects(
		nyx.readNyx({ account: 'n1notreal', from: '2026-10-01', to: '2026-10-31', fetch }),
		/not a valid Nym \(Nyx\) address/
	);
	assert.equal(asked, 0);
});

test('endpoints can be handed in; the defaults stay', async () => {
	/** @type {string[]} */
	const asked = [];
	const fetch = /** @type {typeof globalThis.fetch} */ (
		async (/** @type {any} */ url) => {
			asked.push(String(url));
			return new Response('{}', { status: 503 });
		}
	);
	await assert.rejects(
		nyx.statementNyx({
			account: fakeCosmosAddress('wolkenfabrik'),
			from: '2026-10-01',
			to: '2026-10-31',
			fetch,
			endpoints: { rpc: 'https://proxy.example/nyx-rpc', rest: 'https://proxy.example/nyx-rest' }
		})
	);
	assert.ok(asked.length > 0);
	for (const u of asked) assert.ok(u.startsWith('https://proxy.example/'), u);
	assert.equal(NYX_CHAIN.endpoints.rpc, 'https://rpc.nymtech.net');
});

test('the live check wants the node of the chain `nyx`', async () => {
	const status = (/** @type {string} */ network) =>
		/** @type {typeof globalThis.fetch} */ (
			async () =>
				new Response(
					JSON.stringify({
						result: { node_info: { network }, sync_info: { latest_block_height: '1200' } }
					}),
					{ status: 200 }
				)
		);
	assert.deepEqual(
		await nyx.probe({ fetch: status('nyx'), endpoints: { rpc: 'https://node.example' } }),
		{ sample: 'https://node.example status', entries: 1 }
	);
	await assert.rejects(nyx.probe({ fetch: status('akashnet-2') }), /belongs to another chain/);
});

describe('a pruned node and a node with the whole chain', () => {
	/** @type {Awaited<ReturnType<typeof startFakeCosmos>>} */ let pruned;
	/** @type {Awaited<ReturnType<typeof startFakeCosmos>>} */ let full;
	before(async () => {
		pruned = await startFakeCosmos({ earliestHeight: 2050 });
		full = await startFakeCosmos();
	});
	after(async () => {
		await pruned?.close();
		await full?.close();
	});

	test('a period before the pruned node’s oldest block is read from the full node', async () => {
		const entries = await nyx.readNyx({
			account: NYX.wallet,
			from: '2026-09-01',
			to: '2026-09-30',
			endpoints: { ...pruned.endpoints, fullRpc: full.url, fullRest: full.url }
		});
		assert.ok(
			entries.some((e) => e.memo === 'Test-Memo Auszahlung'),
			'the oldest transaction'
		);
		assert.ok(full.calls.some((c) => c.method === 'tx_search'));
	});

	test('a period the pruned node has needs no other node', async () => {
		const before = full.calls.length;
		await nyx.readNyx({
			account: NYX.wallet,
			from: '2026-09-03',
			to: '2026-09-30',
			endpoints: { ...pruned.endpoints, fullRpc: full.url, fullRest: full.url }
		});
		assert.equal(full.calls.length, before);
	});

	test('if no node has the period, the read fails rather than look empty', async () => {
		await assert.rejects(
			nyx.statementNyx({
				account: NYX.wallet,
				from: '2026-09-01',
				to: '2026-09-30',
				endpoints: { ...pruned.endpoints, fullRpc: pruned.url, fullRest: pruned.url }
			}),
			/keeps blocks only from 2026-09-01; the period begins earlier/
		);
	});
});
