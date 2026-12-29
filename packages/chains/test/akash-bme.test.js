// Akash's burn-mint ledger (akash-bme.js) and a closed deployment's escrow
// refund (akash-deployments.js `escrowRefund`): what the chain's state tells
// where no transaction does. Every address, hash, height and amount is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
	applyBmeLedger,
	BME_CANCELED_LABEL,
	BME_LABEL,
	createAkashBmeClient,
	normalizeBmeRecord
} from '../src/akash-bme.js';
import { escrowRefund } from '../src/akash-deployments.js';
import { normalizeConsoleTx } from '../src/akash-console.js';
import { moduleAddress } from '../src/bech32.js';
import { AKASH_CHAIN } from '../src/cosmos-chains.js';
import { bmeRecord, consoleTx, fakeCosmosAddress, fakeHash } from './support/fake-cosmos.js';

const wallet = fakeCosmosAddress('bme wallet', 'akash');
const other = fakeCosmosAddress('bme other', 'akash');
const pool = moduleAddress('akash', 'bme');

/** A top-up as the indexer reads it: the fee and the AKT leg, a swap without its ACT. */
const topUp = (
	/** @type {string} */ seed,
	/** @type {number} */ height,
	/** @type {string} */ uakt
) =>
	normalizeConsoleTx(
		consoleTx({
			seed,
			height,
			signers: [wallet],
			fee: 5000,
			messages: [
				{
					type: 'MsgMintACT',
					data: { owner: wallet, to: wallet, coins_to_burn: { denom: 'uakt', amount: uakt } }
				}
			]
		}),
		{ address: wallet, chain: AKASH_CHAIN }
	).entries;

const records = (/** @type {any[]} */ raw) => raw.map(normalizeBmeRecord).filter((r) => r !== null);
const rows = (/** @type {any[]} */ entries) =>
	entries.map((e) => [e.id.replace(/^[0-9A-F]{64}:/, ''), e.type, e.kind, e.amount]);

test('a record as the node hands it out: what was given, what came, less the spread', () => {
	assert.deepEqual(
		normalizeBmeRecord(
			bmeRecord({ source: wallet, height: 900, gave: '20000000', got: '10000000', spread: '25000' })
		),
		{
			height: 900,
			sequence: 1,
			source: wallet,
			to: wallet,
			status: 'executed',
			gave: { denom: 'uakt', amount: 20000000n },
			got: { denom: 'uact', amount: 9975000n },
			reason: ''
		}
	);
	const canceled = normalizeBmeRecord(
		bmeRecord({ source: wallet, height: 901, status: 'canceled', gave: '3000000' })
	);
	assert.equal(canceled?.status, 'canceled');
	assert.deepEqual(canceled?.gave, { denom: 'uakt', amount: 3000000n });
	assert.equal(canceled?.got, null);
	assert.equal(canceled?.reason, 'minimum_mint');
	assert.equal(
		normalizeBmeRecord(bmeRecord({ source: wallet, height: 902, status: 'pending', gave: '1' }))
			?.status,
		'pending'
	);
	// Without a block, or with a coin that is not the one the id names: not read.
	assert.equal(
		normalizeBmeRecord({ id: { denom: 'uakt', to_denom: 'uact', source: wallet } }),
		null
	);
	const odd = bmeRecord({ source: wallet, height: 903, gave: '5', got: '5' });
	odd.id.denom = 'uother';
	assert.equal(normalizeBmeRecord(odd), null);
});

test('an executed top-up is a swap with the ACT it gave; the fee names it', () => {
	const entries = topUp('executed', 900, '20000000');
	const { entries: out, stats } = applyBmeLedger({
		entries,
		records: records([
			bmeRecord({ source: wallet, height: 900, gave: '20000000', got: '10000000', spread: '25000' })
		]),
		address: wallet,
		chain: AKASH_CHAIN
	});
	assert.deepEqual(rows(out), [
		['fee', 'fee', 'fee', '-0.005'],
		['c0.0:AKT', 'sent', 'swap', '-20']
	]);
	const swap = /** @type {any} */ (out[1]).swap;
	assert.deepEqual(swap.got, [{ asset: 'ACT', amount: '9.975', listed: false }]);
	assert.deepEqual(swap.fee, { asset: 'AKT', amount: '0.005' });
	assert.equal(/** @type {any} */ (out[0]).swap, swap);
	assert.deepEqual(stats, { minted: 1, canceled: 0, pending: 0, burnt: 0, unmatched: 0 });
	// The entries handed in are left as they were.
	assert.deepEqual(/** @type {any} */ (entries[1]).swap.got, [
		{ asset: 'ACT', amount: '', listed: false }
	]);
});

test('a cancelled top-up is no swap: the AKT goes to the module and comes back, the fee stays', () => {
	const { entries: out, stats } = applyBmeLedger({
		entries: topUp('canceled', 910, '3000000'),
		records: records([
			bmeRecord({ source: wallet, height: 910, status: 'canceled', gave: '3000000' })
		]),
		address: wallet,
		chain: AKASH_CHAIN
	});
	assert.deepEqual(rows(out), [
		['fee', 'fee', 'fee', '-0.005'],
		['c0.0:AKT', 'sent', 'transfer', '-3'],
		['bme:910.1:refund:AKT', 'received', 'transfer', '3']
	]);
	const [fee, leg, back] = /** @type {any[]} */ (out);
	assert.equal(fee.swap, undefined);
	assert.equal(leg.swap, undefined);
	assert.equal(leg.counterpartyLabel, BME_CANCELED_LABEL);
	assert.equal(back.counterparty, pool);
	assert.equal(back.counterpartyLabel, BME_CANCELED_LABEL);
	// The block it came back in is not kept: the request's transaction and time.
	assert.equal(back.hash, fakeHash('canceled'));
	assert.equal(back.time, leg.time);
	assert.equal(stats.canceled, 1);
	// Summed, only the fee is gone.
	const sum = out.reduce((n, e) => n + Math.round(Number(e.amount) * 1e6), 0);
	assert.equal(sum, -5000);
});

test('two top-ups of the same amount in one block: each record takes one leg', () => {
	const entries = [...topUp('twin a', 920, '4000000'), ...topUp('twin b', 920, '4000000')];
	const { entries: out, stats } = applyBmeLedger({
		entries,
		records: records([
			bmeRecord({ source: wallet, height: 920, sequence: 1, status: 'canceled', gave: '4000000' }),
			bmeRecord({ source: wallet, height: 920, sequence: 2, gave: '4000000', got: '2000000' })
		]),
		address: wallet,
		chain: AKASH_CHAIN
	});
	assert.equal(stats.canceled, 1);
	assert.equal(stats.minted, 1);
	assert.deepEqual(
		out
			.filter((e) => e.type !== 'fee')
			.map((e) => [e.hash === fakeHash('twin a'), e.kind, e.amount]),
		[
			[true, 'transfer', '-4'],
			[false, 'swap', '-4'],
			[true, 'transfer', '4']
		]
	);
});

test('a pending request and one whose transaction the history does not hold change nothing', () => {
	const entries = topUp('pending', 930, '5000000');
	const { entries: out, stats } = applyBmeLedger({
		entries,
		records: records([
			bmeRecord({ source: wallet, height: 930, status: 'pending', gave: '5000000' }),
			bmeRecord({ source: wallet, height: 100, status: 'canceled', gave: '7000000' }),
			// someone else's, should a node list it
			bmeRecord({ source: other, height: 930, status: 'canceled', gave: '5000000' })
		]),
		address: wallet,
		chain: AKASH_CHAIN
	});
	assert.deepEqual(out, entries);
	assert.deepEqual(stats, { minted: 0, canceled: 0, pending: 1, burnt: 0, unmatched: 1 });
});

test('ACT burnt for AKT: the AKT paid out is an entry, with the transaction that asked for it', () => {
	const burn = normalizeConsoleTx(
		consoleTx({
			seed: 'burn',
			height: 940,
			signers: [wallet],
			fee: 4000,
			messages: [
				{
					type: 'MsgBurnMint',
					data: {
						owner: wallet,
						to: wallet,
						coins_to_burn: { denom: 'uact', amount: '6000000' },
						denom_to_mint: 'uakt'
					}
				}
			]
		}),
		{ address: wallet, chain: AKASH_CHAIN }
	);
	assert.deepEqual(burn.unknownKinds, ['bme']);
	const ledger = records([
		bmeRecord({
			source: wallet,
			height: 940,
			from: 'uact',
			to: 'uakt',
			gave: '6000000',
			got: '12500000'
		}),
		// a payout whose request left no entry: needs the block's time
		bmeRecord({
			source: wallet,
			height: 950,
			from: 'uact',
			to: 'uakt',
			gave: '1000000',
			got: '2000000'
		}),
		// below what the history covers
		bmeRecord({
			source: wallet,
			height: 50,
			from: 'uact',
			to: 'uakt',
			gave: '1000000',
			got: '2000000'
		}),
		// a cancelled burn gives the ACT back: nothing in AKT
		bmeRecord({
			source: wallet,
			height: 945,
			from: 'uact',
			to: 'uakt',
			status: 'canceled',
			gave: '9'
		})
	]);
	const first = applyBmeLedger({
		entries: burn.entries,
		records: ledger,
		address: wallet,
		chain: AKASH_CHAIN,
		floor: 500
	});
	assert.deepEqual(rows(first.entries), [
		['fee', 'fee', 'fee', '-0.004'],
		['bme:940.1:AKT', 'received', 'swap', '12.5']
	]);
	const paid = /** @type {any} */ (first.entries[1]);
	assert.equal(paid.hash, fakeHash('burn'));
	assert.deepEqual(paid.swap.gave, [{ asset: 'ACT', amount: '6', listed: false }]);
	assert.deepEqual(paid.swap.got, [{ asset: 'AKT', amount: '12.5', listed: true }]);
	assert.equal(paid.swap.via, BME_LABEL);
	assert.equal(/** @type {any} */ (first.entries[0]).swap, paid.swap);
	assert.deepEqual(first.missingTimes, [950]);
	assert.deepEqual(first.stats, { minted: 0, canceled: 0, pending: 0, burnt: 1, unmatched: 1 });

	const second = applyBmeLedger({
		entries: burn.entries,
		records: ledger,
		address: wallet,
		chain: AKASH_CHAIN,
		floor: 500,
		times: new Map([[950, '2026-03-04T05:06:07.000Z']])
	});
	const late = /** @type {any} */ (second.entries.at(-1));
	assert.equal(late.id, 'bme:950.1:AKT');
	assert.equal(late.hash, '');
	assert.equal(late.date, '2026-03-04');
	assert.deepEqual(second.missingTimes, []);
});

test('the client reads every page, and only the address’s own records', async () => {
	const all = [
		bmeRecord({ source: wallet, height: 1, gave: '1', got: '1' }),
		bmeRecord({ source: other, height: 2, gave: '2', got: '2' }),
		bmeRecord({ source: wallet, height: 3, status: 'canceled', gave: '3' })
	];
	/** @type {string[]} */
	const asked = [];
	/** @type {typeof fetch} */
	const f = async (input) => {
		const url = new URL(String(input));
		asked.push(`${url.pathname}?${url.searchParams}`);
		assert.equal(url.searchParams.get('filters.source'), wallet);
		const from = Number(url.searchParams.get('pagination.key') ?? 0);
		// A node that ignores the filter: everyone's, two a page.
		return new Response(
			JSON.stringify({
				records: all.slice(from, from + 2),
				pagination: { next_key: from + 2 < all.length ? String(from + 2) : null }
			}),
			{ headers: { 'content-type': 'application/json' } }
		);
	};
	const client = createAkashBmeClient({ fetch: f, sleep: async () => {} });
	const got = await client.ledger({ rest: 'https://rest.example', address: wallet });
	assert.deepEqual(
		got.map((r) => [r.height, r.status]),
		[
			[1, 'executed'],
			[3, 'canceled']
		]
	);
	assert.equal(asked.length, 2);
	assert.ok(asked.every((a) => a.startsWith('/akash/bme/v1/ledger?')));

	/** @type {typeof fetch} */
	const none = async () =>
		new Response(JSON.stringify({ code: 12, message: 'Not Implemented' }), {
			headers: { 'content-type': 'application/json' }
		});
	await assert.rejects(
		createAkashBmeClient({ fetch: none }).ledger({ rest: 'https://rest.example', address: wallet }),
		/BME ledger/
	);
});

test('what a closed deployment’s escrow paid back: the deposits less what the providers got', () => {
	const escrow = {
		dseq: '700',
		state: 'closed',
		escrowState: 'closed',
		settledHeight: 800,
		transferred: [{ denom: 'uakt', amount: '250000.250000000000000000' }],
		funds: [{ denom: 'uakt', amount: '0.750000000000000000' }],
		deposits: [{ owner: wallet, source: 'balance' }]
	};
	const ask = (/** @type {Partial<typeof escrow>} */ change = {}, deposited = 5_000_000n) =>
		escrowRefund({
			escrow: { ...escrow, ...change },
			owner: wallet,
			denom: 'uakt',
			deposited,
			closeHeight: 800
		});
	// 5 AKT in, 0.250001 AKT to the provider and the fraction left: the rest came back.
	assert.equal(ask(), 4_749_999n);
	// Never leased: all of it.
	assert.equal(
		ask({
			transferred: [{ denom: 'uakt', amount: '0.000000000000000000' }],
			funds: [{ denom: 'uakt', amount: '0.000000000000000000' }],
			deposits: []
		}),
		5_000_000n
	);
	// Ran dry, or ran in another coin: nothing came back in AKT.
	assert.equal(ask({ escrowState: 'overdrawn' }), 0n);
	assert.equal(
		ask({
			transferred: [{ denom: 'uact', amount: '9.0' }],
			funds: [{ denom: 'uact', amount: '1.0' }]
		}),
		0n
	);
	// Where the state does not tell for sure: no amount.
	assert.equal(ask({ settledHeight: 799 }), null);
	assert.equal(ask({ state: 'active' }), null);
	assert.equal(ask({ escrowState: 'open' }), null);
	assert.equal(ask({ deposits: [{ owner: other, source: 'balance' }] }), null);
	assert.equal(ask({ deposits: [{ owner: wallet, source: 'grant' }] }), null);
	assert.equal(ask({ funds: [{ denom: 'uact', amount: '1.0' }] }), null);
	assert.equal(ask({ transferred: [], funds: [] }), null);
	assert.equal(ask({}, 0n), null);
	assert.equal(ask({}, 200_000n), null);
});

test('the indexer names the kinds of amount a transaction lacks, and the deployment it closed', () => {
	const read = (/** @type {{ type: string, data: Record<string, unknown> }[]} */ messages) =>
		normalizeConsoleTx(consoleTx({ seed: 'kinds', height: 600, signers: [wallet], messages }), {
			address: wallet,
			chain: AKASH_CHAIN
		});
	const close = read([
		{ type: 'MsgCloseDeployment', data: { id: { owner: wallet, dseq: '700' } } },
		{
			type: 'MsgWithdrawDelegatorReward',
			data: { delegator_address: wallet, validator_address: 'akashvaloper1example' }
		}
	]);
	assert.equal(close.unknownAmount, true);
	assert.deepEqual(close.unknownKinds, ['escrow', 'staking']);
	assert.deepEqual(close.closes, [{ dseq: '700', message: 0 }]);
	// Someone else's deployment is none of ours.
	const theirs = read([
		{ type: 'MsgCloseDeployment', data: { id: { owner: other, dseq: '701' } } }
	]);
	assert.equal(theirs.unknownAmount, false);
	assert.deepEqual(theirs.closes, []);
	// A deposit carries its deployment.
	const deposit = read([
		{
			type: 'MsgCreateDeployment',
			data: { id: { owner: wallet, dseq: '700' }, deposit: { denom: 'uakt', amount: '5000000' } }
		},
		{
			type: 'MsgAccountDeposit',
			data: {
				signer: wallet,
				id: { scope: 'deployment', xid: `${wallet}/702` },
				deposit: { amount: { denom: 'uakt', amount: '1000000' }, sources: ['balance'] }
			}
		}
	]);
	assert.deepEqual(
		deposit.entries.map((e) => [e.amount, /** @type {any} */ (e).deployment]),
		[
			['-5', '700'],
			['-1', '702']
		]
	);
	assert.equal(read([{ type: 'MsgExec', data: {} }]).unknownKinds[0], 'authz');
});
