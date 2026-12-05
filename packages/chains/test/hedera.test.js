// SPDX-License-Identifier: AGPL-3.0-or-later
// One Hedera account read through a Mirror Node (a fake, in memory): which
// accounts it takes, a receipt, a payment with its fee, the fee of a topic
// message, USDC and a token outside the list, a staking reward, a failed
// transaction, the walk through empty 60-day windows, the month's statement,
// errors that name no account. Every account, token and amount is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
	TOKENS,
	canonical,
	isAccountId,
	isAddress,
	mapRaw,
	probe,
	readHedera,
	statementHedera
} from '../src/hedera.js';
import { fakeMirror, hederaTx } from './support/fake-hedera.js';

const OURS = '0.0.700001';
const OURS_EVM = '0x00000000000000000000000000000000000aae61';
const FAUCET = '0.0.700002';
const SHOP = '0.0.700003';
const CUSTOMER = '0.0.700004';
const TOPIC = '0.0.700010';
const USDC = '0.0.429274'; // testnet, from TOKENS
const OTHER_TOKEN = '0.0.700020';
const GONE_TOKEN = '0.0.700021';

const HBAR = 100_000_000;

/** @param {{ page?: number }} [o] */
function sample(o = {}) {
	const txs = [
		// September: the account is created and funded with 100 HBAR by a faucet
		hederaTx({
			day: '2026-09-10',
			payer: FAUCET,
			name: 'CRYPTOCREATEACCOUNT',
			entity: OURS,
			transfers: [
				[FAUCET, -100 * HBAR],
				[OURS, 100 * HBAR]
			]
		}),
		// October: pays a shop 12.5 HBAR, fee 0.001
		hederaTx({
			day: '2026-10-02',
			payer: OURS,
			memo: 'Bestellung 1',
			transfers: [
				[OURS, -12.5 * HBAR],
				[SHOP, 12.5 * HBAR]
			]
		}),
		// creates a topic and submits a message: nothing but the fee
		hederaTx({
			day: '2026-10-03',
			payer: OURS,
			name: 'CONSENSUSCREATETOPIC',
			fee: 1_000_000,
			entity: TOPIC
		}),
		hederaTx({
			day: '2026-10-03',
			payer: OURS,
			name: 'CONSENSUSSUBMITMESSAGE',
			fee: 50_000,
			entity: TOPIC
		}),
		// a customer pays 2.50 USDC, and pays the fee
		hederaTx({
			day: '2026-10-04',
			payer: CUSTOMER,
			tokens: [
				[USDC, CUSTOMER, -2_500_000],
				[USDC, OURS, 2_500_000]
			]
		}),
		// sends 1.00 USDC on, and a staking reward of 0.3 HBAR is paid out with it
		hederaTx({
			day: '2026-10-05',
			payer: OURS,
			tokens: [
				[USDC, OURS, -1_000_000],
				[USDC, SHOP, 1_000_000]
			],
			rewards: [[OURS, 0.3 * HBAR]]
		}),
		// a payment that fails: only the fee is charged
		hederaTx({
			day: '2026-10-06',
			payer: OURS,
			result: 'INSUFFICIENT_ACCOUNT_BALANCE',
			transfers: [
				[OURS, -5000 * HBAR],
				[SHOP, 5000 * HBAR]
			]
		}),
		// the same transaction reached a second node: the payer is charged nothing
		hederaTx({ day: '2026-10-06', payer: OURS, result: 'DUPLICATE_TRANSACTION', nodePays: true }),
		// tokens outside the list: one still held, one sent on in full
		hederaTx({
			day: '2026-10-07',
			payer: CUSTOMER,
			tokens: [
				[OTHER_TOKEN, CUSTOMER, -300],
				[OTHER_TOKEN, OURS, 300],
				[GONE_TOKEN, CUSTOMER, -70],
				[GONE_TOKEN, OURS, 70]
			]
		}),
		// November: sends the second of those tokens on in full, and receives 1 HBAR
		hederaTx({
			day: '2026-11-12',
			payer: OURS,
			tokens: [
				[GONE_TOKEN, OURS, -70],
				[GONE_TOKEN, SHOP, 70]
			]
		}),
		hederaTx({
			day: '2026-11-20',
			payer: CUSTOMER,
			transfers: [
				[CUSTOMER, -1 * HBAR],
				[OURS, 1 * HBAR]
			]
		})
	];
	// 100 − 12.5 − fees (0.001 + 0.01 + 0.0005 + 0.001 + 0.001 + 0.001) + 0.3 + 1
	const hbar = 100 * HBAR - 12.5 * HBAR - 1_450_000 + 0.3 * HBAR + 1 * HBAR;
	return fakeMirror({
		txs,
		accounts: {
			[OURS]: { hbar, evm: OURS_EVM, tokens: { [USDC]: [1_500_000, 6], [OTHER_TOKEN]: [300, 2] } }
		},
		tokens: { [GONE_TOKEN]: { decimals: 0 } },
		...o
	});
}

const read = (
	/** @type {ReturnType<typeof fakeMirror>} */ api,
	from = '2026-10-01',
	to = '2026-10-31',
	account = OURS
) =>
	readHedera({
		account,
		network: 'testnet',
		from,
		to,
		fetch: api.fetch,
		endpoints: { api: api.url },
		sleep: async () => {}
	});

test('an account id or an EVM address, nothing else', () => {
	assert.ok(isAccountId(OURS) && isAddress(OURS) && isAddress(OURS_EVM));
	for (const no of ['', '0.0.0', '1.2.3', '0.0.12a', 'alice.near', '0x1234', `${OURS} `, null])
		assert.equal(isAddress(no), false, String(no));
	assert.equal(canonical(' 0x00000000000000000000000000000000000AAE61 '), OURS_EVM);
	assert.equal(TOKENS.mainnet['0.0.456858'].symbol, 'USDC');
});

test('a month: payments, fees of their own, tokens, a reward', async () => {
	const api = sample();
	const entries = await read(api);
	const brief = entries.map((e) => `${e.date} ${e.type} ${e.kind} ${e.amount} ${e.asset}`);
	assert.deepEqual(brief, [
		'2026-10-02 sent transfer -12.5 HBAR',
		'2026-10-02 fee fee -0.001 HBAR',
		'2026-10-03 fee fee -0.01 HBAR',
		'2026-10-03 fee fee -0.0005 HBAR',
		'2026-10-04 received transfer 2.5 USDC',
		'2026-10-05 sent transfer -1 USDC',
		'2026-10-05 received reward 0.3 HBAR',
		'2026-10-05 fee fee -0.001 HBAR',
		'2026-10-06 fee fee -0.001 HBAR',
		`2026-10-07 received transfer 3 ${OTHER_TOKEN}`,
		`2026-10-07 received transfer 70 ${GONE_TOKEN}`
	]);

	const [paid, paidFee, topicFee, messageFee, usdc] = entries;
	assert.equal(paid.counterparty, SHOP);
	assert.equal(paid.memo, 'Bestellung 1');
	assert.equal(paid.priceAs, 'HBAR');
	// the transaction id as the explorers write it, short enough for a document's line
	assert.match(paid.hash, /^0\.0\.700001@\d{10}\.\d{9}$/);
	assert.match(paid.explorerUrl, /^https:\/\/hashscan\.io\/testnet\/transaction\/\d+\.\d{9}$/);
	assert.deepEqual(
		[paidFee.counterparty, paidFee.counterpartyLabel, paidFee.hash],
		['hedera', 'Hedera-Netzwerk', paid.hash]
	);
	assert.equal(topicFee.memo, `CONSENSUSCREATETOPIC ${TOPIC}`);
	assert.deepEqual(
		[messageFee.method, messageFee.memo],
		['CONSENSUSSUBMITMESSAGE', `CONSENSUSSUBMITMESSAGE ${TOPIC}`]
	);
	assert.deepEqual(
		[usdc.contract, usdc.priceAs, usdc.counterparty, usdc.decimals],
		[USDC, 'USDC', CUSTOMER, 6]
	);

	// a failed transaction's fee counts; a token outside the list has its id for a name and no price
	const failed = entries.find((e) => e.date === '2026-10-06');
	assert.equal(failed?.success, true);
	const other = entries.find((e) => e.asset === OTHER_TOKEN);
	assert.deepEqual([other?.priceAs, other?.listed, other?.contract], ['', false, OTHER_TOKEN]);
	assert.equal(new Set(entries.map((e) => e.id)).size, entries.length);
	assert.ok(
		entries.every((e) => e.chain === 'hedera' && e.network === 'testnet' && e.account === OURS)
	);
});

test('the creation and funding of the account is a transfer received', async () => {
	const [funded, ...rest] = await read(sample(), '2026-09-01', '2026-09-30');
	assert.equal(rest.length, 0);
	assert.deepEqual(
		[funded.type, funded.kind, funded.amount, funded.counterparty],
		['received', 'transfer', '100', FAUCET]
	);
});

test('pages and empty 60-day windows are followed to the end, on the same host', async () => {
	// from March: three empty windows before the first transaction
	const api = sample();
	const entries = await read(api, '2026-03-01', '2026-11-30');
	assert.equal(entries[0].date, '2026-09-10');
	assert.equal(entries.at(-1)?.date, '2026-11-20');
	assert.ok(api.calls.filter((c) => c.includes('/transactions?')).length >= 4);
	assert.ok(api.calls.every((c) => c.startsWith(`${api.url}/api/v1/`)));
	// a period is asked up to its last day, not to today
	assert.ok(
		api.calls.filter((c) => c.includes('/transactions?')).every((c) => c.includes('timestamp=lt:'))
	);

	// two transactions a page give the same month
	const paged = sample({ page: 2 });
	assert.equal((await read(paged)).length, 11);
	assert.equal(paged.calls.filter((c) => c.includes('/transactions?')).length, 4);

	// more pages than the reader takes: refused, never a short history
	const short = await readHedera({
		account: OURS,
		network: 'testnet',
		from: '2026-10-01',
		to: '2026-10-31',
		fetch: paged.fetch,
		endpoints: { api: paged.url },
		maxPages: 2
	}).catch((e) => e);
	assert.equal(short.code, 'WALLET_TOO_LARGE');
});

test('the account by its EVM address: asked once, the entries name what was given', async () => {
	const api = sample();
	const entries = await read(
		api,
		'2026-10-01',
		'2026-10-31',
		OURS_EVM.toUpperCase().replace('0X', '0x')
	);
	assert.equal(entries.length, 11);
	assert.ok(entries.every((e) => e.account === OURS_EVM));
	assert.equal(entries[0].counterparty, SHOP);
});

test('the statement: opening plus bookings is closing, per asset', async () => {
	const api = sample();
	const st = await statementHedera({
		account: OURS,
		network: 'testnet',
		from: '2026-10-01',
		to: '2026-10-31',
		fetch: api.fetch,
		endpoints: { api: api.url }
	});
	assert.equal(st.method, 'derived');
	assert.equal(st.entries.length, 11);
	assert.deepEqual(st.opening, { HBAR: '100', USDC: '0' });
	// November's bookings lie after the period; a token outside the list has entries, no balance
	assert.deepEqual(st.closing, { HBAR: '87.7865', USDC: '1.5' });
	assert.equal('contracts' in st, false);
});

test('mapRaw: mainnet links, and a token without decimals is left out', () => {
	const tx = hederaTx({
		day: '2026-10-08',
		payer: CUSTOMER,
		tokens: [
			['0.0.456858', CUSTOMER, -1_000_000],
			['0.0.456858', OURS, 1_000_000],
			[OTHER_TOKEN, OURS, 5]
		]
	});
	const entries = mapRaw({ account: OURS, transactions: [tx] });
	assert.equal(entries.length, 1);
	assert.deepEqual(
		[entries[0].asset, entries[0].amount, entries[0].network],
		['USDC', '1', 'mainnet']
	);
	assert.ok(entries[0].explorerUrl.startsWith('https://hashscan.io/mainnet/transaction/'));
	// the testnet's USDC id is no USDC on mainnet
	assert.deepEqual(
		mapRaw({
			account: OURS,
			transactions: [hederaTx({ day: '2026-10-08', payer: CUSTOMER, tokens: [[USDC, OURS, 5]] })]
		}),
		[]
	);
});

test('errors name the host, never the account', async () => {
	const api = sample();
	const unknown = await read(api, '2026-10-01', '2026-10-31', '0.0.799999').catch((e) => e);
	assert.equal(unknown.code, 'WALLET_ADDRESS');
	assert.doesNotMatch(unknown.message, /799999/);
	const bad = await read(api, '2026-10-01', '2026-10-31', 'alice').catch((e) => e);
	assert.equal(bad.code, 'WALLET_ADDRESS');
	assert.equal(
		api.calls.some((c) => c.includes('alice')),
		false
	);
	const down = fakeMirror({ txs: [], down: true });
	const e = await read(down).catch((x) => x);
	assert.equal(e.code, 'WALLET_UNREACHABLE');
	assert.match(e.message, /mirror\.example\.com/);
});

test('probe: the newest transaction has the form the reader maps', async () => {
	const api = sample();
	assert.deepEqual(await probe({ fetch: api.fetch, endpoints: { api: api.url } }), {
		sample: 'Mirror Node, newest transaction',
		entries: 1
	});
	const empty = fakeMirror({ txs: [] });
	await assert.rejects(
		probe({ fetch: empty.fetch, endpoints: { api: empty.url } }),
		/data source may have changed/
	);
});
