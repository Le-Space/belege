// SPDX-License-Identifier: AGPL-3.0-or-later
// The server's side of x402 per network (src/x402/setup.js), behind a server on node:http. No network, no
// money: keys are made for the test, addresses are made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ed25519 } from '@noble/curves/ed25519.js';
import { base58 } from '@scure/base';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

import { createQuote } from '../../src/quote.js';
import { redact } from '../../src/redact.js';
import { TOKENS, USDFC, assetAmount } from '../../src/stablecoins.js';
import {
	HEDERA_MAINNET_FACILITATOR,
	HEDERA_TESTNET_FACILITATOR,
	createX402,
	networksOf
} from '../../src/x402/index.js';
import { facilitatorStub, offline, paying, payment, required, serve, settlement } from './serve.js';

const EVM = '0x1111111111111111111111111111111111111111';
/** A NEAR key as near-cli writes it: ed25519:, base58 of seed and public key. */
const nearKey = () => {
	const { secretKey, publicKey } = ed25519.keygen();
	return `ed25519:${base58.encode(Uint8Array.from([...secretKey, ...publicKey]))}`;
};
const near = (/** @type {any} */ o = {}) => ({
	payTo: 'wolkenfabrik.near',
	relayerId: 'relayer.near',
	relayerKey: nearKey(),
	...o
});
/** Hedera's hosted facilitator: it names its fee payer in GET /supported. */
const blocky = (/** @type {string} */ network = 'hedera:mainnet') =>
	facilitatorStub({
		kinds: [{ x402Version: 2, scheme: 'exact', network, extra: { feePayer: '0.0.10571514' } }]
	});
/** What x402 asks of a server's scheme besides its price: how the payment runs. */
const FLOWS = {
	defaultAssetTransferMethod: 'default',
	paymentFlows: { default: { supported: ['authorization'], default: 'authorization' } }
};
/**
 * A stand-in for @x402/hedera's server scheme, which this workspace does not install (92 packages come with
 * it): a dollar price in USDC, and the facilitator's fee payer in every offer. Eigenbeleg's API tests the
 * real one through this package.
 */
const hederaScheme = {
	scheme: 'exact',
	...FLOWS,
	parsePrice: async (/** @type {any} */ price, /** @type {string} */ network) => ({
		amount: String(Math.round(Number(String(price).replace('$', '')) * 1e6)),
		asset: TOKENS[network].asset,
		extra: {}
	}),
	enhancePaymentRequirements: async (/** @type {any} */ r, /** @type {any} */ kind) => ({
		...r,
		extra: { ...r.extra, feePayer: kind.extra.feePayer }
	})
};

test('a 402 offers every network with its own price and recipient; this server is the facilitator, or a hosted one', async (t) => {
	const relayerKey = generatePrivateKey();
	const hedera = blocky();
	const x = await createX402({
		networks: ['eip155:314', 'near:mainnet', 'hedera:mainnet', 'eip155:8453', 'eip155:1'],
		near: near(),
		evm: { payTo: EVM, relayerKey, fetch: offline },
		hedera: { payTo: '0.0.1234', facilitator: hedera, scheme: hederaScheme },
		log: () => {}
	});
	const relayer = privateKeyToAccount(relayerKey).address;
	assert.deepEqual(x.offers, [
		{ network: 'hedera:mainnet', payTo: '0.0.1234' },
		{ network: 'near:mainnet', payTo: 'wolkenfabrik.near' },
		{ network: 'eip155:314', payTo: EVM },
		{ network: 'eip155:8453', payTo: EVM },
		{ network: 'eip155:1', payTo: EVM }
	]);
	assert.deepEqual(x.relayers, {
		'near:mainnet': 'relayer.near',
		'eip155:314': relayer,
		'eip155:8453': relayer,
		'eip155:1': relayer
	});
	assert.deepEqual(x.hosted, { 'hedera:mainnet': HEDERA_MAINNET_FACILITATOR });
	assert.deepEqual(
		x.gasRelayers.map((r) => [r.network, r.name, r.coin, r.address]),
		[
			['eip155:314', 'Filecoin', 'FIL', relayer],
			['eip155:8453', 'Base', 'ETH', relayer],
			['eip155:1', 'Ethereum', 'ETH', relayer]
		]
	);
	assert.equal(x.cdp, false);

	const price = (/** @type {string} */ n) => (n === 'eip155:1' ? '$0.10' : '$0.005');
	const { post } = await serve(t, [
		payment(x.server, {
			'POST /paid': { accepts: x.offers.map((o) => x.accept(o.network, price(o.network))) }
		}),
		() => ({ done: true })
	]);
	const unpaid = await post('/paid');
	assert.equal(unpaid.status, 402);
	const asked = required(unpaid);
	assert.deepEqual(
		asked.accepts.map((/** @type {any} */ a) => [a.scheme, a.network, a.asset, a.amount, a.payTo]),
		[
			['exact', 'hedera:mainnet', '0.0.456858', '5000', '0.0.1234'],
			['exact', 'near:mainnet', TOKENS['near:mainnet'].asset, '5000', 'wolkenfabrik.near'],
			['exact', 'eip155:314', USDFC.address, '5000000000000000', EVM],
			['exact', 'eip155:8453', TOKENS['eip155:8453'].asset, '5000', EVM],
			['exact', 'eip155:1', TOKENS['eip155:1'].asset, '100000', EVM]
		]
	);
	assert.deepEqual(
		asked.accepts.map((/** @type {any} */ a) => a.maxTimeoutSeconds),
		[300, 300, 300, 300, 300]
	);
	assert.deepEqual(asked.accepts[0].extra, { feePayer: '0.0.10571514' });
	assert.equal(asked.accepts[2].extra.name, USDFC.name);

	// paid on Hedera: the hosted facilitator verifies and settles, then the work's answer goes out
	const paid = await post('/paid', {}, paying(asked, asked.accepts[0], { transaction: 'AA==' }));
	assert.equal(paid.status, 200);
	assert.deepEqual(await paid.json(), { done: true });
	assert.equal(settlement(paid).network, 'hedera:mainnet');
	assert.deepEqual(
		hedera.seen.settled.map((s) => [s.requirements.network, s.requirements.amount]),
		[['hedera:mainnet', '5000']]
	);
	// … on Base with a signature that is none: refused by this server's own check, nothing settled
	const forged = await post('/paid', {}, paying(asked, asked.accepts[3]));
	assert.equal(forged.status, 402);
	assert.equal(hedera.seen.settled.length, 1);
});

test('USDC on Base alone, with an amount per request: an order in euro cents, at the rate of its moment', async (t) => {
	// What a payment service does: the order is made with a quote, and its 402 asks exactly the quoted units.
	const now = () => new Date('2026-11-06T10:00:00Z');
	const quote = (/** @type {number} */ cents) =>
		createQuote({ cents, rate: '0.92', decimals: 6, validSeconds: 900, source: 'made up', now });
	/** @type {Record<string, ReturnType<typeof createQuote>>} */
	const orders = { a1: quote(1190), b2: quote(5000) };
	const coinbase = facilitatorStub({
		kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453' }]
	});
	const x = await createX402({
		networks: ['eip155:8453'],
		evm: { payTo: EVM },
		cdp: { facilitator: coinbase },
		log: () => {}
	});
	const price = (/** @type {any} */ context) =>
		assetAmount('eip155:8453', orders[context.path.split('/').at(-1)].units);
	const { post } = await serve(t, [
		payment(x.server, { 'POST /pay/*': { accepts: [x.accept('eip155:8453', price)] } }),
		(req) => ({ order: req.path.split('/').at(-1), receipt: true })
	]);
	const amounts = [];
	for (const id of ['a1', 'b2']) amounts.push(required(await post(`/pay/${id}`)).accepts[0]);
	assert.deepEqual(
		amounts.map((a) => [a.amount, a.asset, a.extra.name, a.payTo]),
		[
			['12934783', TOKENS['eip155:8453'].asset, 'USD Coin', EVM],
			['54347827', TOKENS['eip155:8453'].asset, 'USD Coin', EVM]
		]
	);
	const asked = required(await post('/pay/a1'));
	// the payment of one order does not pay a dearer one
	assert.equal((await post('/pay/b2', {}, paying(asked, asked.accepts[0]))).status, 402);
	assert.equal(coinbase.seen.settled.length, 0);
	const paid = await post('/pay/a1', {}, paying(asked, asked.accepts[0]));
	assert.deepEqual(await paid.json(), { order: 'a1', receipt: true });
	assert.equal(settlement(paid).transaction, `0x${'ab'.repeat(32)}`);
	assert.equal(coinbase.seen.settled[0].requirements.amount, '12934783');
});

test('settings are checked at the start, each named, none quoted', async () => {
	const key = generatePrivateKey();
	const evm = { payTo: EVM, relayerKey: key };
	const hedera = { payTo: '0.0.1234', facilitator: blocky(), scheme: hederaScheme };
	const secret = 'ed25519:not-a-key-but-a-long-secret-text';
	/** @type {[any, RegExp][]} */
	const cases = [
		[{ networks: [] }, /PAY_NETWORKS: name the networks/],
		[{ networks: ['eip155:137'], evm }, /unknown network eip155:137; known: near:mainnet/],
		[{ networks: ['constructor'] }, /unknown network constructor/],
		[{ networks: ['near:mainnet'], near: near({ payTo: '' }) }, /near:mainnet needs PAY_TO/],
		[{ networks: ['near:mainnet'], near: near({ relayerId: '' }) }, /needs RELAYER_ACCOUNT_ID/],
		[{ networks: ['near:mainnet'], near: near({ relayerKey: undefined }) }, /needs the secret key/],
		[{ networks: ['eip155:8453'], evm: { ...evm, payTo: 'wolke.near' } }, /need PAY_TO_EVM/],
		[{ networks: ['eip155:8453'] }, /eip155:8453 need PAY_TO_EVM/],
		[
			{ networks: ['eip155:8453', 'eip155:1'], evm: { payTo: EVM } },
			/eip155:8453, eip155:1 need EVM_RELAYER_KEY/
		],
		[
			{ networks: ['eip155:8453'], evm: { payTo: EVM, relayerKey: secret } },
			/need EVM_RELAYER_KEY/
		],
		[{ networks: ['hedera:mainnet'], hedera: { payTo: EVM } }, /needs HEDERA_PAY_TO/],
		[
			{
				networks: ['hedera:mainnet'],
				hedera: { ...hedera, facilitatorUrl: HEDERA_TESTNET_FACILITATOR }
			},
			/must be a mainnet facilitator/
		],
		[
			{
				networks: ['hedera:testnet'],
				hedera: { ...hedera, facilitatorUrl: HEDERA_MAINNET_FACILITATOR }
			},
			/must be a testnet facilitator/
		],
		[{ networks: ['hedera:mainnet', 'hedera:testnet'], hedera }, /test money or money, not both/]
	];
	for (const [settings, message] of cases)
		await assert.rejects(
			createX402({ log: () => {}, ...settings }),
			(/** @type {Error} */ e) => message.test(e.message) && !e.message.includes(secret),
			String(message)
		);
	// a test network is not one of a server that takes money, unless it says so
	assert.throws(() => networksOf(['hedera:testnet']), /unknown network hedera:testnet/);
	assert.deepEqual(networksOf(['hedera:testnet'], { testNetworks: true }), ['hedera:testnet']);
	assert.deepEqual(networksOf(['eip155:1', 'eip155:8453', 'eip155:1']), [
		'eip155:1',
		'eip155:8453'
	]);
	const x = await createX402({ networks: ['eip155:8453'], evm });
	assert.throws(() => x.accept('eip155:1', '$1'), /eip155:1 is not configured/);
});

test("the relayer's RPC is the caller's: its own URL, else Alchemy with a key, asked with the caller's fetch", async () => {
	/** @type {string[]} */
	const urls = [];
	const fetchRpc = /** @type {any} */ (
		async (/** @type {any} */ input, /** @type {any} */ init) => {
			urls.push(String(input?.url ?? input));
			const { id, method } = JSON.parse(init.body);
			assert.equal(method, 'eth_getBalance');
			return Response.json({ jsonrpc: '2.0', id, result: '0x5' });
		}
	);
	const alchemyKey = 'MadeUpAlchemyKey0123456789abcdef';
	const x = await createX402({
		networks: ['eip155:8453', 'eip155:1'],
		evm: {
			payTo: EVM,
			relayerKey: generatePrivateKey(),
			rpcUrls: { 'eip155:1': 'https://rpc.example.org/eth' },
			alchemyKey,
			fetch: fetchRpc
		}
	});
	assert.deepEqual(await Promise.all(x.gasRelayers.map((r) => r.balance())), [5n, 5n]);
	assert.deepEqual(urls.map((u) => new URL(u).host).sort(), [
		'base-mainnet.g.alchemy.com',
		'rpc.example.org'
	]);
	// what was handed in as a secret leaves no log line from then on
	assert.ok(!redact(urls.join(' ')).includes(alchemyKey));
});

test("a relayer's key can be read when it is needed; a caller's own scheme stands beside the networks", async (t) => {
	const reads = /** @type {string[]} */ ([]);
	const x = await createX402({
		networks: ['near:testnet'],
		near: near({
			payTo: 'wolkenfabrik.testnet',
			relayerKey: async (/** @type {string} */ short) => (reads.push(short), nearKey())
		}),
		timeoutSeconds: 120,
		reasons: ['own_waiting: wait for the block'],
		log: () => {}
	});
	assert.deepEqual(reads, ['testnet']);
	const own = {
		scheme: 'exact',
		...FLOWS,
		parsePrice: async (/** @type {any} */ p) => p,
		enhancePaymentRequirements: async (/** @type {any} */ r) => r
	};
	x.server.register('bip122:000000000019d6689c085ae165831e93', /** @type {any} */ (own));
	x.facilitator.register(
		'bip122:000000000019d6689c085ae165831e93',
		/** @type {any} */ ({
			scheme: 'exact',
			caipFamily: 'bip122:*',
			getExtra: () => undefined,
			getSigners: () => [],
			verify: async () => ({ isValid: false, invalidReason: 'own_waiting: wait for the block' }),
			settle: async () => ({ success: false })
		})
	);
	const { post } = await serve(t, [
		payment(x.server, {
			'POST /paid': {
				accepts: [
					x.accept('near:testnet', '$0.01'),
					{
						scheme: 'exact',
						network: 'bip122:000000000019d6689c085ae165831e93',
						payTo: 'bc1qmadeup',
						price: { amount: '112', asset: 'BTC', extra: {} },
						maxTimeoutSeconds: 60
					}
				]
			}
		}),
		() => ({})
	]);
	const asked = required(await post('/paid'));
	assert.deepEqual(
		asked.accepts.map((/** @type {any} */ a) => [a.network, a.amount, a.maxTimeoutSeconds]),
		[
			['near:testnet', '10000', 120],
			['bip122:000000000019d6689c085ae165831e93', '112', 60]
		]
	);
	const waiting = await post('/paid', {}, paying(asked, asked.accepts[1]));
	assert.equal(required(waiting).error, 'own_waiting: wait for the block');
});
