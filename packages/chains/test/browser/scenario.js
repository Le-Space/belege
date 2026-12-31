// SPDX-License-Identifier: AGPL-3.0-or-later
// The chain readers in a browser: every place that used Node's Buffer or
// node:crypto before the move, a NEAR read (a fixture of public data) and an
// Aleph credit statement, each through a fetch that is handed in.
// browser.test.js runs this in Node and in Chromium and compares. Made-up keys and addresses otherwise.
import { HDKey } from '@scure/bip32';

import {
	accountKeyFingerprints,
	accountKeyProblem,
	decodeTx,
	deriveAddress,
	encodeTx,
	isCosmosAddress,
	keyFingerprint,
	moduleAddress,
	parseExtendedKey,
	readEvents,
	toChecksumAddress,
	toFilecoinAddress,
	firstAppearances
} from '../../src/index.js';
import { fetchRaw, mapRaw } from '../../src/near.js';
import { alephEntries, createAlephClient } from '../../src/aleph.js';
import { alephFetch } from '../support/aleph-fetch.js';
import { statementBitcoin } from '../../src/bitcoin-address.js';
import { btcTx, fakeBitcoinAddress, fakeEsplora } from '../support/fake-esplora.js';
import { ACCOUNT, VM, flatUsd, sampleBalance, sampleRows } from '../support/aleph-sample.js';
import day from '../fixtures/relay-aurora-2026-11-01.json' with { type: 'json' };
import { evmReader } from '../../src/evm.js';
import { CHAINS } from '../../src/registry.js';
import { TOKENS_WALLET, fakeAlchemyFetch } from '../support/fake-alchemy-fetch.js';
import { statementMonero } from '../../src/monero.js';
import { createWalletService } from '../../src/wallets.js';
import { fakeMirror, hederaTx } from '../support/fake-hedera.js';
import { MONERO_ADDRESS, SAMPLE_TRANSFERS, cliExport } from '../support/monero-export.js';
import { statementNyx } from '../../src/nyx.js';
import { NYX_SAMPLE, fakeNyxFetch } from '../support/fake-nyx-fetch.js';
import { answerScenarios } from '../support/answers.js';
import { applyBmeLedger, createAkashBmeClient } from '../../src/akash-bme.js';
import { normalizeConsoleTx } from '../../src/akash-console.js';
import { escrowRefund } from '../../src/akash-deployments.js';
import { AKASH_CHAIN } from '../../src/cosmos-chains.js';

/** A fetch that answers NearBlocks' two lists from the fixture, one page each. */
/** @type {typeof fetch} */
const nearBlocks = async (input) => {
	const url = new URL(String(input));
	const rows = url.pathname.endsWith('/ft-txns') ? day.ftTxns : day.txns;
	return new Response(JSON.stringify({ data: rows, meta: {} }), {
		headers: { 'content-type': 'application/json' }
	});
};

const b64 = (/** @type {string} */ s) => btoa(s);

export default async function scenario() {
	const seed = Uint8Array.from({ length: 64 }, (_, i) => i);
	const zpub = HDKey.fromMasterSeed(seed, { private: 0x04b2430c, public: 0x04b24746 }).derive(
		"m/84'/0'/0'"
	).publicExtendedKey;
	const z = parseExtendedKey(zpub);
	const tx = encodeTx({
		memo: 'Rechnung 2026-001 Wolkenfabrik',
		messageTypes: ['/cosmos.bank.v1beta1.MsgSend'],
		fee: [{ denom: 'uakt', amount: '5000' }]
	});
	const raw = await fetchRaw({
		account: day.account,
		network: 'mainnet',
		from: '2026-11-01',
		to: '2026-11-01',
		fetch: nearBlocks,
		maxPages: 1,
		partial: true,
		endpoints: { api: 'https://nearblocks.example' }
	});
	const near = mapRaw({ ...raw, explorer: 'https://explorer.example/txns/' });
	const aleph = await createAlephClient({
		fetch: alephFetch({
			accounts: { [ACCOUNT]: { balance: sampleBalance(), rows: sampleRows() } },
			messages: { [VM]: { type: 'INSTANCE', name: 'test-relay' } }
		}),
		sleep: async () => {},
		rates: flatUsd,
		now: () => new Date('2026-09-10T00:00:00Z')
	}).statement({ address: ACCOUNT, month: '2026-08' });
	const own = fakeBitcoinAddress('own address');
	const esplora = fakeEsplora({
		txs: [btcTx('paid', 300, [[fakeBitcoinAddress('a customer'), 20_000]], [[own, 10_000]])]
	});
	const bitcoin = await statementBitcoin({
		account: own,
		from: '2026-01-01',
		to: '2027-12-31',
		fetch: esplora.fetch,
		endpoints: { api: esplora.url },
		sleep: async () => {}
	});
	// The same wallet by its zpub: the addresses derived in the browser.
	const walletEsplora = fakeEsplora({
		txs: [
			btcTx(
				'paid the wallet',
				300,
				[[fakeBitcoinAddress('a customer'), 20_000]],
				[[deriveAddress(z.account, z.type, 0, 2), 10_000]]
			)
		]
	});
	const btcWallet = await statementBitcoin({
		account: zpub,
		from: '2026-01-01',
		to: '2027-12-31',
		fetch: walletEsplora.fetch,
		endpoints: { api: walletEsplora.url },
		sleep: async () => {}
	});
	// The same through the wallet service, with the key sent along (#1203).
	const sentKey = await createWalletService({
		fetch: walletEsplora.fetch,
		bitcoinPauseMs: 0,
		sleep: async () => {}
	}).sync({
		chain: 'bitcoin',
		address: keyFingerprint(zpub),
		endpoints: { api: walletEsplora.url },
		accountKey: { key: zpub }
	});
	// Ethereum through a fake Alchemy: an unlisted token the wallet sent on gets its section (#93).
	const evm = await evmReader(
		/** @type {import('../../src/registry.js').EvmChain} */ (CHAINS.ethereum),
		{ baseUrl: () => 'https://alchemy.example/v2' }
	).statement({
		account: TOKENS_WALLET,
		from: '2026-10-01',
		to: '2026-10-31',
		alchemyKey: 'fakeAlchemyKey_0123456789abcdef',
		fetch: fakeAlchemyFetch().fetch
	});
	// Base through a fake Alchemy: the receipt's L1 data fee is in the gas (#93).
	const baseFees = (
		await evmReader(/** @type {import('../../src/registry.js').EvmChain} */ (CHAINS.base), {
			baseUrl: () => 'https://alchemy.example/v2'
		}).read({
			account: TOKENS_WALLET,
			from: '2026-10-01',
			to: '2026-10-31',
			alchemyKey: 'fakeAlchemyKey_0123456789abcdef',
			fetch: fakeAlchemyFetch({ l1Fee: 1_000_000_000_000n, chainId: 8453 }).fetch
		})
	)
		.filter((e) => e.type === 'fee')
		.map((e) => e.amount);
	const monero = statementMonero({
		account: MONERO_ADDRESS,
		history: cliExport(SAMPLE_TRANSFERS),
		from: '2025-05-01',
		to: '2025-05-31'
	});
	// An own Hedera account through the wallet service (hedera-wallet.js).
	const mirror = fakeMirror({
		txs: [
			hederaTx({
				day: '2026-10-01',
				payer: '0.0.1234568',
				transfers: [
					['0.0.1234568', -500_000_000],
					['0.0.1234567', 500_000_000]
				]
			})
		],
		accounts: { '0.0.1234567': { hbar: 500_000_000, created: '2026-09-15' } }
	});
	const hedera = await createWalletService({ fetch: mirror.fetch, sleep: async () => {} }).sync({
		chain: 'hedera',
		address: '0.0.1234567',
		endpoints: { api: mirror.url }
	});
	// Nym's Nyx as ledger entries, through a fake node handed in as fetch.
	const nyxNode = fakeNyxFetch();
	const nyx = await statementNyx({
		account: NYX_SAMPLE.wallet,
		from: '2026-09-01',
		to: '2026-09-30',
		fetch: nyxNode.fetch,
		endpoints: nyxNode.endpoints
	});
	const answers = await answerScenarios();
	// Akash's burn-mint ledger from the node's state, through a fetch handed in:
	// a cancelled top-up's AKT paid back, the AKT ACT was burnt for.
	const akashWallet = moduleAddress('akash', 'scenario-wallet');
	const bmeId = (
		/** @type {string} */ denom,
		/** @type {string} */ to,
		/** @type {number} */ h
	) => ({
		denom,
		to_denom: to,
		source: akashWallet,
		height: String(h),
		sequence: '1'
	});
	const bmeRecords = [
		{
			id: bmeId('uakt', 'uact', 900),
			status: 'ledger_record_status_canceled',
			canceled_record: {
				owner: akashWallet,
				to: akashWallet,
				coins_to_burn: { denom: 'uakt', amount: '3000000' },
				cancel_reason: 'minimum_mint'
			}
		},
		{
			id: bmeId('uact', 'uakt', 900),
			status: 'ledger_record_status_executed',
			executed_record: {
				minted_to: akashWallet,
				burned: { coin: { denom: 'uact', amount: '4000000' } },
				minted: null,
				spread: { denom: 'uakt', amount: '0' },
				remint_credit_issued: { coin: { denom: 'uakt', amount: '8000000' } }
			}
		}
	];
	const bmeClient = createAkashBmeClient({
		fetch: async () =>
			new Response(JSON.stringify({ records: bmeRecords, pagination: { next_key: null } }), {
				headers: { 'content-type': 'application/json' }
			}),
		sleep: async () => {}
	});
	const topUp = normalizeConsoleTx(
		{
			hash: 'AB'.repeat(32),
			height: 900,
			datetime: '2026-09-01T10:00:00.000Z',
			isSuccess: true,
			signers: [akashWallet],
			fee: 5000,
			memo: '',
			messages: [
				{
					type: '/akash.bme.v1.MsgMintACT',
					data: {
						owner: akashWallet,
						to: akashWallet,
						coins_to_burn: { denom: 'uakt', amount: '3000000' }
					}
				}
			]
		},
		{ address: akashWallet, chain: AKASH_CHAIN }
	);
	const bme = applyBmeLedger({
		entries: topUp.entries,
		records: await bmeClient.ledger({ rest: 'https://rest.example', address: akashWallet }),
		address: akashWallet,
		chain: AKASH_CHAIN
	});
	return {
		answers,
		akashBme: {
			entries: bme.entries.map((e) => `${e.type} ${e.kind} ${e.amount} ${e.asset}`),
			stats: bme.stats,
			refund: String(
				escrowRefund({
					escrow: {
						dseq: '700',
						state: 'closed',
						escrowState: 'closed',
						settledHeight: 800,
						transferred: [{ denom: 'uakt', amount: '250000.250000000000000000' }],
						funds: [{ denom: 'uakt', amount: '0.750000000000000000' }],
						deposits: []
					},
					owner: akashWallet,
					denom: 'uakt',
					deposited: 5_000_000n,
					closeHeight: 800
				})
			)
		},
		nyx: {
			closing: nyx.closing,
			entries: nyx.entries.map((e) => `${e.type} ${e.amount} ${e.asset} ${e.priceAs || '-'}`)
		},
		hedera: {
			entries: hedera.entries.map((e) => `${e.type} ${e.amount} ${e.asset}`),
			balance: hedera.balances[0],
			// When HBAR first appeared: the account's creation, which the read proves.
			first: firstAppearances(CHAINS.hedera, hedera),
			// A read that says nothing about its start proves none.
			unproven: firstAppearances(CHAINS.hedera, { entries: hedera.entries, history: {} })
		},
		monero: { closing: monero.closing.XMR, method: monero.method, entries: monero.entries.length },
		evm: {
			closing: evm.closing,
			entries: evm.entries.length,
			fees: evm.entries.filter((e) => e.type === 'fee').map((e) => e.amount)
		},
		baseFees,
		aleph: { statement: aleph, entries: alephEntries(aleph) },
		btcWallet: {
			closing: btcWallet.closing.BTC,
			entries: btcWallet.entries.length,
			account: btcWallet.entries[0]?.account === keyFingerprint(zpub)
		},
		bitcoin: { closing: bitcoin.closing.BTC, entries: bitcoin.entries.length },
		accountKey: {
			problems: [zpub, `${zpub.slice(0, -1)}1`, 'one two three'].map((k) => accountKeyProblem(k)),
			names: accountKeyFingerprints(zpub),
			keyFrom: sentKey.keyFrom,
			entries: sentKey.entries.length
		},
		feeCollector: moduleAddress('akash', 'fee_collector'),
		isCosmos: isCosmosAddress(moduleAddress('n', 'distribution'), 'n'),
		tx: decodeTx(tx),
		events: readEvents([
			{ type: 'transfer', attributes: [{ key: b64('recipient'), value: b64('akash1example') }] }
		]),
		f410f: toFilecoinAddress(`0x${'ab'.repeat(20)}`),
		checksum: toChecksumAddress(`0x${'ab'.repeat(20)}`),
		btc: [keyFingerprint(zpub), deriveAddress(z.account, z.type, 0, 0)],
		near: {
			count: near.length,
			first: near[0],
			explorer: near.every((e) => e.explorerUrl.startsWith('https://explorer.example/txns/'))
		}
	};
}
