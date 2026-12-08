// SPDX-License-Identifier: AGPL-3.0-or-later
// One Solana wallet read through an RPC node (a fake, in memory): which
// addresses it takes, EURC received into a token account the wallet's
// address is not named in, rent for a token account opened for a shop, SOL
// paid with its fee, a failed transaction, an airdrop left out, a token
// outside the list booked once the wallet sent it, paging with `before`, a
// node that limits requests, the month's statement. Every address, signature
// and amount is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
	TOKENS,
	endpointsOf,
	heliusRpc,
	isAddress,
	isHeliusKey,
	mapTransactions,
	probe,
	readSolana,
	statementSolana,
	txUrl
} from '../src/solana.js';
import { fakeAddress, fakeSolana, solanaTx } from './support/fake-solana.js';

const W = fakeAddress('wallet');
const FAUCET = fakeAddress('faucet');
const CUSTOMER = fakeAddress('customer');
const SHOP = fakeAddress('shop');
const SPAMMER = fakeAddress('spammer');
const FRIEND = fakeAddress('friend');
const EURC = Object.keys(TOKENS.mainnet).find((m) => TOKENS.mainnet[m].symbol === 'EURC') ?? '';
const OTHER = fakeAddress('mint-other');
const SPAM = fakeAddress('mint-spam');
const W_EURC = fakeAddress('ata-wallet-eurc');
const W_OTHER = fakeAddress('ata-wallet-other');
const W_SPAM = fakeAddress('ata-wallet-spam');
const C_EURC = fakeAddress('ata-customer-eurc');
const S_EURC = fakeAddress('ata-shop-eurc');
const F_OTHER = fakeAddress('ata-friend-other');
const X_SPAM = fakeAddress('ata-spammer-spam');

const SOL = 1_000_000_000;
const RENT = 2_039_280;
const ATA = 'spl-associated-token-account';

const ataCreate = (
	/** @type {string} */ source,
	/** @type {string} */ account,
	/** @type {string} */ wallet,
	/** @type {string} */ mint
) => ({
	program: ATA,
	parsed: { type: 'create', info: { source, account, wallet, mint } }
});

function sample(/** @type {{ page?: number, limitEvery?: number }} */ o = {}) {
	const txs = [
		// September: a faucet funds the wallet with 2 SOL
		solanaTx({
			day: '2026-09-10',
			payer: FAUCET,
			sol: [
				[FAUCET, -2 * SOL],
				[W, 2 * SOL]
			]
		}),
		// October: a friend sends 10 OTHER (2 decimals), opening the wallet's token account
		solanaTx({
			day: '2026-10-03',
			payer: FRIEND,
			sol: [
				[FRIEND, -RENT],
				[W_OTHER, RENT]
			],
			tokens: [
				{ mint: OTHER, account: F_OTHER, owner: FRIEND, pre: 5000, post: 4000, decimals: 2 },
				{ mint: OTHER, account: W_OTHER, owner: W, pre: null, post: 1000, decimals: 2 }
			],
			extra: [W],
			instructions: [ataCreate(FRIEND, W_OTHER, W, OTHER)]
		}),
		// a customer pays 12.34 EURC and opens the wallet's EURC account for it
		solanaTx({
			day: '2026-10-02',
			payer: CUSTOMER,
			sol: [
				[CUSTOMER, -RENT],
				[W_EURC, RENT]
			],
			tokens: [
				{ mint: EURC, account: C_EURC, owner: CUSTOMER, pre: 50_000_000, post: 37_660_000 },
				{ mint: EURC, account: W_EURC, owner: W, pre: null, post: 12_340_000 }
			],
			extra: [W],
			instructions: [ataCreate(CUSTOMER, W_EURC, W, EURC)]
		}),
		// the customer pays 5 EURC more: only the token account is named, not the wallet
		solanaTx({
			day: '2026-10-05',
			payer: CUSTOMER,
			tokens: [
				{ mint: EURC, account: C_EURC, owner: CUSTOMER, pre: 37_660_000, post: 32_660_000 },
				{ mint: EURC, account: W_EURC, owner: W, pre: 12_340_000, post: 17_340_000 }
			]
		}),
		// the wallet pays a shop 2 EURC and opens the shop's EURC account (rent)
		solanaTx({
			day: '2026-10-07',
			payer: W,
			memo: 'Rechnung 7',
			sol: [
				[W, -RENT],
				[S_EURC, RENT]
			],
			tokens: [
				{ mint: EURC, account: W_EURC, owner: W, pre: 17_340_000, post: 15_340_000 },
				{ mint: EURC, account: S_EURC, owner: SHOP, pre: null, post: 2_000_000 }
			],
			extra: [SHOP],
			instructions: [ataCreate(W, S_EURC, SHOP, EURC)]
		}),
		// pays the shop 0.1 SOL
		solanaTx({
			day: '2026-10-08',
			payer: W,
			sol: [
				[W, -0.1 * SOL],
				[SHOP, 0.1 * SOL]
			]
		}),
		// a transaction that failed: only its fee
		solanaTx({
			day: '2026-10-09',
			payer: W,
			failed: true,
			sol: [
				[W, -0.5 * SOL],
				[SHOP, 0.5 * SOL]
			]
		}),
		// an airdrop the wallet never touched
		solanaTx({
			day: '2026-10-10',
			payer: SPAMMER,
			tokens: [
				{ mint: SPAM, account: X_SPAM, owner: SPAMMER, pre: 1e9, post: 1e9 - 1000 },
				{ mint: SPAM, account: W_SPAM, owner: W, pre: 0, post: 1000 }
			]
		}),
		// sends 3 OTHER back to the friend
		solanaTx({
			day: '2026-10-12',
			payer: W,
			tokens: [
				{ mint: OTHER, account: W_OTHER, owner: W, pre: 1000, post: 700, decimals: 2 },
				{ mint: OTHER, account: F_OTHER, owner: FRIEND, pre: 4000, post: 4300, decimals: 2 }
			]
		}),
		// November: 1 EURC more, after the period
		solanaTx({
			day: '2026-11-03',
			payer: CUSTOMER,
			tokens: [
				{ mint: EURC, account: C_EURC, owner: CUSTOMER, pre: 32_660_000, post: 31_660_000 },
				{ mint: EURC, account: W_EURC, owner: W, pre: 15_340_000, post: 16_340_000 }
			]
		})
	];
	return fakeSolana({
		txs,
		balances: { [W]: 2 * SOL - RENT - 0.1 * SOL - 4 * 5000 },
		tokenAccounts: [
			{ owner: W, address: W_EURC, mint: EURC, amount: 16_340_000 },
			{ owner: W, address: W_OTHER, mint: OTHER, amount: 700, decimals: 2 },
			{ owner: W, address: W_SPAM, mint: SPAM, amount: 1000 }
		],
		...o
	});
}

const noSleep = async () => {};
const october = { account: W, from: '2026-10-01', to: '2026-10-31', sleep: noSleep, intervalMs: 0 };

test('addresses: base58 of 32 bytes, nothing else', () => {
	assert.equal(isAddress(W), true);
	assert.equal(isAddress(EURC), true);
	assert.equal(isAddress('11111111111111111111111111111111'), true);
	assert.equal(isAddress('0x00000000000000000000000000000000000aae61'), false);
	assert.equal(isAddress(`${W.slice(0, -1)}0`), false); // 0 is not base58
	assert.equal(isAddress(W.slice(0, 20)), false);
	assert.equal(isAddress(42), false);
});

test('October: EURC received into a token account, rent, SOL, fees, the failed transaction', async () => {
	const node = sample();
	const entries = await readSolana({ ...october, fetch: node.fetch, endpoints: { rpc: node.url } });
	const rows = entries.map((e) => `${e.date} ${e.type} ${e.kind} ${e.asset} ${e.amount}`);
	assert.deepEqual(rows, [
		'2026-10-02 received transfer EURC 12.34',
		`2026-10-03 received transfer ${OTHER} 10`,
		'2026-10-05 received transfer EURC 5',
		'2026-10-07 sent transfer EURC -2',
		'2026-10-07 sent transfer SOL -0.00203928',
		'2026-10-07 fee fee SOL -0.000005',
		'2026-10-08 sent transfer SOL -0.1',
		'2026-10-08 fee fee SOL -0.000005',
		'2026-10-09 fee fee SOL -0.000005',
		`2026-10-12 sent transfer ${OTHER} -3`,
		'2026-10-12 fee fee SOL -0.000005'
	]);

	const eurc = entries.filter((e) => e.asset === 'EURC');
	assert.deepEqual(
		eurc.map((e) => [e.counterparty, e.priceAs, e.contract]),
		[
			[CUSTOMER, 'EURC', EURC],
			[CUSTOMER, 'EURC', EURC],
			[SHOP, 'EURC', EURC]
		]
	);
	const paid = eurc[2];
	assert.equal(paid.memo, 'Rechnung 7');
	assert.match(paid.explorerUrl, /^https:\/\/explorer\.solana\.com\/tx\/[1-9A-HJ-NP-Za-km-z]+$/);

	const rent = entries.find((e) => e.id.includes(':rent:'));
	assert.equal(rent?.counterparty, S_EURC);
	assert.match(rent?.counterpartyLabel ?? '', /Token-Konto/);

	const fees = entries.filter((e) => e.type === 'fee');
	assert.ok(fees.every((e) => e.id.endsWith(':fee') && e.counterparty === 'solana' && e.success));
	assert.equal(
		entries.find((e) => e.date === '2026-10-08' && e.kind === 'transfer')?.counterparty,
		SHOP
	);

	// Not the shop's 0.5 SOL of the failed transaction, not the airdrop.
	assert.ok(!entries.some((e) => e.amount === '-0.5'));
	assert.ok(!entries.some((e) => e.asset === SPAM));

	// The unlisted token is named by its mint, without a value.
	const other = entries.find((e) => e.asset === OTHER);
	assert.equal(other?.priceAs, '');
	assert.equal(other?.listed, false);
});

test('the statement: balances before and after derived from today, the airdrop not even read', async () => {
	const node = sample();
	const st = await statementSolana({ ...october, fetch: node.fetch, endpoints: { rpc: node.url } });
	assert.equal(st.method, 'derived');
	assert.deepEqual(st.opening, { SOL: '2', EURC: '0', [OTHER]: '0' });
	assert.deepEqual(st.closing, { SOL: '1.89794072', EURC: '15.34', [OTHER]: '7' });
	assert.deepEqual(st.unlisted, {});
	// The airdrop's token account: its mint was never sent, so its history is not asked.
	const asked = node.calls
		.filter((c) => c.method === 'getSignaturesForAddress')
		.map((c) => c.params[0]);
	assert.ok(asked.includes(W_EURC) && asked.includes(W_OTHER));
	assert.ok(!asked.includes(W_SPAM));
	assert.ok(!st.entries.some((e) => e.date > '2026-10-31'));
});

test('a mint the caller names is booked although the wallet never sent it', async () => {
	const node = sample();
	const entries = await readSolana({
		...october,
		tokens: [SPAM],
		fetch: node.fetch,
		endpoints: { rpc: node.url }
	});
	const spam = entries.filter((e) => e.asset === SPAM);
	assert.deepEqual(
		spam.map((e) => e.amount),
		['0.001']
	);
});

test('pages of signatures are followed with `before`, a node that limits is asked again', async () => {
	const node = sample({ page: 2, limitEvery: 4 });
	const entries = await readSolana({ ...october, fetch: node.fetch, endpoints: { rpc: node.url } });
	assert.equal(entries.length, 11);
	const befores = node.calls.filter(
		(c) => c.method === 'getSignaturesForAddress' && c.params[1]?.before
	);
	assert.ok(befores.length > 0);
	// Every transaction is asked once, though several addresses list it.
	const asked = node.calls.filter((c) => c.method === 'getTransaction').map((c) => c.params[0]);
	assert.equal(new Set(asked).size, asked.length);
});

test('the public node gets a pause between calls; an own endpoint a shorter one', async () => {
	/** @type {number[]} */
	const pauses = [];
	const node = sample();
	await readSolana({
		account: W,
		from: '2026-10-01',
		to: '2026-10-31',
		fetch: node.fetch,
		endpoints: { rpc: node.url },
		sleep: async (ms) => {
			pauses.push(ms);
		}
	});
	assert.ok(pauses.length > 0);
	assert.ok(pauses.every((ms) => ms <= 50));
});

test('errors name no address', async () => {
	await assert.rejects(
		readSolana({ ...october, account: 'not-an-address' }),
		(/** @type {any} */ e) => e.code === 'WALLET_ADDRESS' && !e.message.includes('not-an-address')
	);
	const refusing = /** @type {typeof fetch} */ (
		async () =>
			new Response(
				JSON.stringify({ jsonrpc: '2.0', id: 1, error: { code: -32602, message: `bad ${W}` } }),
				{
					status: 200
				}
			)
	);
	await assert.rejects(
		readSolana({ ...october, fetch: refusing, endpoints: { rpc: 'https://solana-rpc.example' } }),
		(/** @type {any} */ e) => e.code === 'WALLET_NODE' && !e.message.includes(W)
	);
});

test('mapTransactions alone: devnet explorer links, the fee only for the payer', () => {
	const tx = solanaTx({
		day: '2026-10-20',
		payer: FRIEND,
		sol: [
			[FRIEND, -SOL],
			[W, SOL]
		]
	});
	const { entries } = mapTransactions({ account: W, network: 'devnet', transactions: [tx] });
	assert.deepEqual(
		entries.map((e) => [e.type, e.amount]),
		[['received', '1']]
	);
	assert.match(entries[0].explorerUrl, /\?cluster=devnet$/);
	assert.equal(entries[0].counterparty, FRIEND);
});

test('endpoints, explorer, Helius', () => {
	assert.equal(endpointsOf('mainnet').rpc, 'https://api.mainnet-beta.solana.com');
	assert.equal(endpointsOf('mainnet', { rpc: 'https://own.example' }).rpc, 'https://own.example');
	assert.equal(txUrl('https://solscan.io/tx/', 'abc'), 'https://solscan.io/tx/abc');
	const key = '00000000-0000-4000-8000-000000000000';
	assert.equal(isHeliusKey(key), true);
	assert.equal(isHeliusKey('nope'), false);
	assert.equal(heliusRpc(key), `https://mainnet.helius-rpc.com/?api-key=${key}`);
	assert.throws(() => heliusRpc('nope'), /Helius/);
	assert.throws(() => endpointsOf('testnet'), /unknown network/);
});

test('probe: the newest Token-program transaction has the form read', async () => {
	const node = sample();
	assert.deepEqual(await probe({ fetch: node.fetch, endpoints: { rpc: node.url } }), {
		sample: 'Token program, newest transaction',
		entries: 1
	});
});

test('a transaction of version 1 is asked again with that version, and from then on', async () => {
	const txs = [
		solanaTx({
			day: '2026-10-20',
			payer: W,
			sol: [
				[W, -SOL],
				[SHOP, SOL]
			]
		}),
		solanaTx({
			day: '2026-10-21',
			payer: W,
			version: 1,
			sol: [
				[W, -SOL],
				[SHOP, SOL]
			]
		}),
		solanaTx({
			day: '2026-10-22',
			payer: W,
			version: 1,
			sol: [
				[W, -SOL],
				[SHOP, SOL]
			]
		})
	];
	const node = fakeSolana({ txs, balances: { [W]: SOL } });
	const entries = await readSolana({ ...october, fetch: node.fetch, endpoints: { rpc: node.url } });
	assert.equal(entries.filter((e) => e.kind === 'transfer').length, 3);
	const asked = node.calls
		.filter((c) => c.method === 'getTransaction')
		.map((c) => c.params[1].maxSupportedTransactionVersion);
	// Newest first: the first one refused at 0, every later one asked at 1.
	assert.deepEqual(asked, [0, 1, 1, 1]);
});
