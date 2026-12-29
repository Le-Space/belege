// SPDX-License-Identifier: AGPL-3.0-or-later
// Akash as ledger entries: what a document books of what the Cosmos reader
// gives. Made-up entries in the shape the reader gives (WalletEntry).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { moduleAddress } from '../src/bech32.js';
import { AKASH_CHAIN } from '../src/cosmos-chains.js';
import * as akash from '../src/akash.js';

const account = moduleAddress('akash', 'wolkenfabrik-example');
const we = (/** @type {any} */ over) => ({
	id: 'H:fee',
	hash: 'H',
	height: 1,
	time: '2026-10-05T10:00:00.000Z',
	date: '2026-10-05',
	type: 'fee',
	kind: 'fee',
	asset: 'AKT',
	amount: '-0.005',
	decimals: 6,
	counterparty: '',
	counterpartyLabel: '',
	memo: '',
	success: false,
	explorerUrl: 'https://www.mintscan.io/akash/transactions/H',
	...over
});

test('a fee goes to the network, also for a failed transaction', () => {
	const e = akash.toLedger(we({}), { chain: AKASH_CHAIN, account });
	assert.deepEqual(
		[e.type, e.kind, e.counterparty, e.counterpartyLabel, e.priceAs, e.success, e.schema],
		[
			'fee',
			'fee',
			'akash',
			'Akash-Netzwerk (Gebühr an Validatoren)',
			'AKT',
			true,
			'le-space.ledger/1'
		]
	);
	assert.equal(e.id, `akash:${account}:H:fee`);
});

test('escrow, IBC and unlisted denoms', () => {
	const c = { chain: AKASH_CHAIN, account };
	const escrow = akash.toLedger(
		we({
			id: 'H:m0:e1.0:AKT',
			type: 'sent',
			kind: 'transfer',
			amount: '-5',
			counterpartyLabel: 'Akash-Escrow (Deployment)',
			success: true
		}),
		c
	);
	assert.equal(escrow.kind, 'escrow');
	const ibc = akash.toLedger(
		we({ id: 'H:m0:e2.0:AKT', type: 'sent', kind: 'ibc', amount: '-1', success: true }),
		c
	);
	assert.equal(ibc.kind, 'transfer');
	const act = akash.toLedger(
		we({
			id: 'H:m0:e3.0:ACT',
			type: 'received',
			kind: 'swap',
			asset: 'ACT',
			amount: '2',
			listed: false,
			contract: 'uact',
			success: true
		}),
		c
	);
	assert.deepEqual([act.kind, act.priceAs, act.contract], ['swap', '', 'uact']);
	const reward = akash.toLedger(
		we({ id: 'H:m0:e4.0:AKT', type: 'received', kind: 'reward', amount: '0.1', success: true }),
		c
	);
	assert.equal(reward.kind, 'reward');
});

test('addresses are checked by their bech32 checksum before anything is fetched', async () => {
	assert.ok(akash.isAddress(account));
	assert.ok(!akash.isAddress('akash1notreal'));
	assert.ok(!akash.isAddress(moduleAddress('n', 'x')));
	let asked = 0;
	const fetch = /** @type {typeof globalThis.fetch} */ (
		async () => {
			asked++;
			return new Response('{}', { status: 503 });
		}
	);
	await assert.rejects(
		akash.readAkash({ account: 'akash1notreal', from: '2026-10-01', to: '2026-10-31', fetch }),
		/not a valid Akash address/
	);
	assert.equal(asked, 0);
});

test('endpoints can be handed in; a browser reads through its own proxy', async () => {
	/** @type {string[]} */
	const asked = [];
	const fetch = /** @type {typeof globalThis.fetch} */ (
		async (/** @type {any} */ url) => {
			asked.push(String(url));
			return new Response('{}', { status: 503 });
		}
	);
	await assert.rejects(
		akash.statementAkash({
			account,
			from: '2026-10-01',
			to: '2026-10-31',
			fetch,
			endpoints: {
				rpc: 'https://proxy.example/akash-rpc',
				rest: 'https://proxy.example/akash-rest'
			}
		})
	);
	assert.ok(asked.length > 0);
	for (const u of asked) assert.ok(u.startsWith('https://proxy.example/'), u);
	assert.equal(AKASH_CHAIN.endpoints.rpc, 'https://akash-rpc.publicnode.com', 'the defaults stay');
});

test('the live check wants the node of Akash’s own chain', async () => {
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
	const ok = await akash.probe({
		fetch: status(AKASH_CHAIN.chainId),
		endpoints: { rpc: 'https://node.example' }
	});
	assert.deepEqual(ok, { sample: 'https://node.example status', entries: 1 });
	await assert.rejects(akash.probe({ fetch: status('other-1') }), /belongs to another chain/);
});

test("an emptied wallet: the balance the node leaves out is zero, and the statement derives the period's from it (eigenbeleg-agent#64)", async () => {
	const { cosmosTx, fakeCosmosAddress, startFakeCosmos } = await import('./support/fake-cosmos.js');
	const wallet = fakeCosmosAddress('akash emptied', 'akash');
	const other = fakeCosmosAddress('akash someone', 'akash');
	// Height 1000 is 2026-09-01, a block a minute: 10 AKT come in on 1 September, all of it leaves on 4 October.
	const node = await startFakeCosmos({
		network: 'akashnet-2',
		txs: [
			cosmosTx({
				seed: 'in',
				height: 1100,
				prefix: 'akash',
				fee: { payer: other, amount: '2500uakt' },
				transfers: [{ sender: other, recipient: wallet, amount: '10000000uakt' }]
			}),
			cosmosTx({
				seed: 'out',
				height: 50_000,
				prefix: 'akash',
				fee: { payer: wallet, amount: '2500uakt' },
				transfers: [{ sender: wallet, recipient: other, amount: '9997500uakt' }]
			})
		],
		// The bank REST answers a zero balance by leaving the denom out.
		balances: { [wallet]: [] }
	});
	try {
		const september = await akash.statementAkash({
			account: wallet,
			from: '2026-09-01',
			to: '2026-09-30',
			endpoints: node.endpoints
		});
		assert.deepEqual([september.opening, september.closing], [{ AKT: '0' }, { AKT: '10' }]);
		const october = await akash.statementAkash({
			account: wallet,
			from: '2026-10-01',
			to: '2026-10-31',
			endpoints: node.endpoints
		});
		assert.deepEqual([october.opening, october.closing], [{ AKT: '10' }, { AKT: '0' }]);
	} finally {
		await node.close();
	}
});

test('a top-up the chain cancelled: the statement holds the AKT that came back, and the balances add up', async () => {
	const { bmeRecord, cosmosTx, fakeCosmosAddress, startFakeCosmos } = await import(
		'./support/fake-cosmos.js'
	);
	const wallet = fakeCosmosAddress('akash cancelled top-up', 'akash');
	const other = fakeCosmosAddress('akash someone', 'akash');
	const pool = moduleAddress('akash', 'bme');
	// 10 AKT come in, 3 AKT go to the burn-mint module for ACT; the module cancels and pays them back
	// in a later block's end, which is no transaction.
	const txs = [
		cosmosTx({
			seed: 'bme in',
			height: 1100,
			prefix: 'akash',
			fee: { payer: other, amount: '2500uakt' },
			transfers: [{ sender: other, recipient: wallet, amount: '10000000uakt' }]
		}),
		cosmosTx({
			seed: 'bme top-up',
			height: 1200,
			prefix: 'akash',
			fee: { payer: wallet, amount: '5000uakt' },
			transfers: [{ sender: wallet, recipient: pool, amount: '3000000uakt' }]
		})
	];
	const balances = { [wallet]: [{ denom: 'uakt', amount: '9995000' }] };
	const read = async (/** @type {any[] | null} */ bmeLedger) => {
		const node = await startFakeCosmos({ network: 'akashnet-2', txs, balances, bmeLedger });
		try {
			return await akash.statementAkash({
				account: wallet,
				from: '2026-09-01',
				to: '2026-09-30',
				endpoints: node.endpoints
			});
		} finally {
			await node.close();
		}
	};
	const withLedger = await read([
		bmeRecord({ source: wallet, height: 1200, status: 'canceled', gave: '3000000' })
	]);
	assert.deepEqual(
		withLedger.entries.map((e) => [e.kind, e.amount, e.counterpartyLabel]),
		[
			['transfer', '10', ''],
			['transfer', '-3', 'Akash BME (Aufladung storniert)'],
			['transfer', '3', 'Akash BME (Aufladung storniert)'],
			['fee', '-0.005', 'Akash-Netzwerk (Gebühr an Validatoren)']
		]
	);
	assert.deepEqual([withLedger.opening, withLedger.closing], [{ AKT: '0' }, { AKT: '9.995' }]);
	// A node without the ledger: as the transactions tell it – the opening is off by what came back.
	const without = await read(null);
	assert.equal(without.entries.length, 3);
	assert.deepEqual(without.opening, { AKT: '3' });
});
