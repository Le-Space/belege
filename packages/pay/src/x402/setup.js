// SPDX-License-Identifier: AGPL-3.0-or-later
// The server's side of x402 `exact` in dollars on one or more networks: which facilitator verifies and
// settles a payment, who pays its gas, and the x402 resource server that knows all of them. What is sold,
// at which price and under which route is the caller's; `accept` turns a price into an offer of the 402.
//
//   - near:mainnet / near:testnet: this server is its own facilitator. The client signs a NEP-366 delegate
//     action for one USDC ft_transfer; a relayer account submits it, so the payer needs no NEAR for gas.
//     (x402 spec: specs/schemes/exact/scheme_exact_near.md)
//   - eip155:8453 (Base), eip155:1 (Ethereum): the client signs an EIP-3009 transferWithAuthorization of
//     USDC; this server's EVM relayer submits it and pays the gas, so the payer needs no ETH. With an API
//     key of Coinbase's, Base alone goes to their hosted facilitator instead (cdp.js).
//   - eip155:314 (Filecoin): the same with USDFC, Filecoin's dollar stablecoin, which implements EIP-3009
//     too; the relayer pays the gas in FIL. x402 knows no default asset there, so a dollar price is turned
//     into USDFC here (18 decimals, 1:1).
//   - hedera:mainnet / hedera:testnet: USDC. The client signs a TransferTransaction whose fee payer is the
//     facilitator's account; a hosted facilitator (Blocky402 unless told otherwise) verifies it, pays the
//     fee and submits it. This server holds no Hedera key.
//
// A setting that is wrong is an error at the start, not at the first payment. It names the setting by the
// environment variable Le Space's services read it from (PAY_TO_EVM, EVM_RELAYER_KEY, …), never its value.
//
// The libraries of a network are loaded only when it is configured, so a server that takes USDC on Base
// installs @x402/core, @x402/evm and viem, and neither NEAR's nor Hedera's.

import { x402Facilitator } from '@x402/core/facilitator';
import { HTTPFacilitatorClient, x402ResourceServer } from '@x402/core/server';

import { keepSecret } from '../redact.js';
import { NETWORKS, TEST_NETWORKS, toUnits } from '../stablecoins.js';
import { CDP_FACILITATOR_URL, CDP_NETWORK, cdpForBase, createCdpFacilitator } from './cdp.js';
import { guardFacilitator } from './guard.js';

export const HEDERA_MAINNET = 'hedera:mainnet';
/** Blocky402's hosted mainnet facilitator (GET /supported names hedera:mainnet and its fee payer). */
export const HEDERA_MAINNET_FACILITATOR = 'https://api.blocky402.com';
export const HEDERA_TESTNET = 'hedera:testnet';
/** Blocky402's hosted testnet facilitator: no API key, it pays the transaction fee (https://blocky402.com/docs/). */
export const HEDERA_TESTNET_FACILITATOR = 'https://api.testnet.blocky402.com';
/** A Hedera account as shard.realm.num; an alias is refused (the facilitator's default policy). */
const HEDERA_ACCOUNT = /^0\.0\.[1-9]\d{0,17}$/;
const TEST_HOST = /testnet|localhost|127\.0\.0\.1/i;

/** How long a payer's signed payment may hold, unless the caller says otherwise. */
export const DEFAULT_TIMEOUT_SECONDS = 300;

/** @type {Record<string, import('../stablecoins.js').PayNetwork>} */
const KNOWN = { ...NETWORKS, ...TEST_NETWORKS };

/**
 * A server's list of networks, each once; throws where it is empty or names one of no known family.
 * @param {string[]} given CAIP-2, e.g. ['near:mainnet', 'eip155:8453']
 * @param {{ testNetworks?: boolean }} [o] testNetworks: TEST_NETWORKS too
 * @returns {string[]}
 */
export function networksOf(given, { testNetworks = false } = {}) {
	if (!given.length)
		throw new Error(
			'PAY_NETWORKS: name the networks to take USDC on, e.g. near:mainnet,eip155:8453'
		);
	const networks = [...new Set(given)];
	for (const n of networks)
		if (!Object.hasOwn(testNetworks ? KNOWN : NETWORKS, n))
			throw new Error(
				`PAY_NETWORKS: unknown network ${n}; known: ${Object.keys(NETWORKS).join(', ')}`
			);
	return networks;
}

/**
 * @typedef {object} Offer
 * @property {string} network
 * @property {string} payTo
 *
 * @typedef {string | { amount: string, asset: string, extra?: Record<string, unknown> }} Price a dollar
 *   price ("$0.005"), or units of a token (stablecoins.js, assetAmount)
 */

/**
 * @param {object} c
 * @param {string[]} c.networks the networks to take dollars on (keys of NETWORKS and TEST_NETWORKS)
 * @param {object} [c.near]
 * @param {string} [c.near.payTo] PAY_TO: the NEAR account that receives the USDC
 * @param {string} [c.near.relayerId] RELAYER_ACCOUNT_ID: the account that submits the delegate action and pays its gas
 * @param {string | ((network: 'mainnet' | 'testnet') => string | Promise<string>)} [c.near.relayerKey] its secret
 *   key (ed25519:…), or a function that reads it
 * @param {string} [c.near.rpcUrl] a NEAR RPC instead of the default
 * @param {object} [c.evm]
 * @param {string} [c.evm.payTo] PAY_TO_EVM: the 0x address that receives the USDC (on Filecoin the USDFC)
 * @param {string} [c.evm.relayerKey] EVM_RELAYER_KEY: 0x private key of the account that submits the transfers and pays their gas
 * @param {Record<string, string>} [c.evm.rpcUrls] per network, the relayer's RPC URL; else Alchemy with alchemyKey, else the
 *   chain's public RPC
 * @param {string} [c.evm.alchemyKey] the relayer's Alchemy key
 * @param {typeof fetch} [c.evm.fetch] what the relayer's RPC is asked with
 * @param {object} [c.hedera]
 * @param {string} [c.hedera.payTo] HEDERA_PAY_TO: the Hedera account (0.0.x) that receives the USDC; it must be associated with USDC
 * @param {string} [c.hedera.facilitatorUrl] HEDERA_FACILITATOR_URL; default Blocky402's
 * @param {string} [c.hedera.apiKey] HEDERA_FACILITATOR_API_KEY: sent as X-Api-Key, where the facilitator asks for one
 * @param {any} [c.hedera.facilitator] a facilitator client instead of the HTTP one (a test's)
 * @param {any} [c.hedera.scheme] the server's scheme instead of ExactHederaScheme of x402's Hedera package (a test's)
 * @param {object} [c.cdp] Coinbase's hosted facilitator for eip155:8453 (cdp.js); without both values of its key: off, and
 *   Base is settled by this server's relayer like the other EVM networks
 * @param {string} [c.cdp.keyId] CDP_API_KEY_ID
 * @param {string} [c.cdp.keySecret] CDP_API_KEY_SECRET; signs each request to the facilitator, never sent or logged
 * @param {any} [c.cdp.facilitator] a facilitator client instead of the HTTP one (a test's)
 * @param {Iterable<string>} [c.reasons] refusals of the caller's own schemes, handed on to the payer as they are (guard.js)
 * @param {number} [c.timeoutSeconds] how far ahead the payer's signed payment may expire; browser wallets sign with up to 200 NEAR blocks
 * @param {(line: string) => void} [c.log] where a failed verification or settlement is told, without keys; default stdout
 */
export async function createX402(c) {
	const near = c.near ?? {};
	const evm = c.evm ?? {};
	const hedera = c.hedera ?? {};
	const cdp = c.cdp ?? {};
	keepSecret(
		near.rpcUrl,
		...(typeof near.relayerKey === 'string' ? [near.relayerKey] : []),
		evm.relayerKey,
		evm.relayerKey?.replace(/^0x/, ''),
		evm.alchemyKey,
		...Object.values(evm.rpcUrls ?? {}),
		hedera.apiKey,
		cdp.keyId,
		cdp.keySecret
	);
	const log = c.log ?? ((/** @type {string} */ l) => console.log(l));
	const timeout = c.timeoutSeconds ?? DEFAULT_TIMEOUT_SECONDS;
	const networks = networksOf(c.networks, { testNetworks: true });
	const inFamily = (/** @type {string} */ family) =>
		networks.filter((n) => KNOWN[n].family === family);

	const facilitator = new x402Facilitator();
	/** This server as the facilitator (NEAR, EVM, a scheme of the caller's), a hosted one for Hedera, and with its key Coinbase's for Base. @type {any[]} */
	const facilitators = [
		{
			verify: (/** @type {any} */ p, /** @type {any} */ r) => facilitator.verify(p, r),
			settle: (/** @type {any} */ p, /** @type {any} */ r) => facilitator.settle(p, r),
			getSupported: async () => facilitator.getSupported()
		}
	];
	/** The networks and their recipients. @type {Offer[]} */
	const offers = [];
	/** Who pays the gas, per network this server settles. @type {Record<string, string>} */
	const relayers = {};
	/** The hosted facilitator per network, where it is not this server. @type {Record<string, string>} */
	const hosted = {};
	/** @type {[string, any][]} */
	const schemes = [];

	const onHedera = inFamily('hedera');
	if (onHedera.length > 1)
		throw new Error(`${onHedera.join(' and ')}: one server takes test money or money, not both`);
	for (const network of onHedera) {
		const payTo = hedera.payTo ?? '';
		const test = network === HEDERA_TESTNET;
		if (!HEDERA_ACCOUNT.test(payTo))
			throw new Error(
				test
					? 'TESTNET_HEDERA_PAY_TO must be a Hedera account id (0.0.x)'
					: `${network} needs HEDERA_PAY_TO, a Hedera account id (0.0.x) associated with USDC`
			);
		const url =
			hedera.facilitatorUrl ?? (test ? HEDERA_TESTNET_FACILITATOR : HEDERA_MAINNET_FACILITATOR);
		if (test && (!/^https?:\/\//.test(url) || !TEST_HOST.test(url)))
			throw new Error(
				'TESTNET_HEDERA_FACILITATOR_URL must be a testnet facilitator (its host names testnet)'
			);
		if (!test && (!/^https:\/\//.test(url) || TEST_HOST.test(url)))
			throw new Error(
				'HEDERA_FACILITATOR_URL must be a mainnet facilitator over https (its host names no testnet)'
			);
		const apiKey = hedera.apiKey;
		const auth = apiKey ? { 'X-Api-Key': apiKey } : null;
		facilitators.push(
			hedera.facilitator ??
				new HTTPFacilitatorClient({
					url,
					...(auth
						? { createAuthHeaders: async () => ({ verify: auth, settle: auth, supported: auth }) }
						: {})
				})
		);
		// "$0.005" becomes the network's default USD asset, USDC; the scheme adds the facilitator's fee payer
		// (GET /supported) to every offer.
		schemes.push([
			network,
			hedera.scheme ?? new (await import('@x402/hedera/exact/server')).ExactHederaScheme()
		]);
		offers.push({ network, payTo });
		hosted[network] = url;
	}

	// Base through Coinbase's facilitator (cdp.js): only with both values of its API key, and then for Base alone.
	// It is the one facilitator for Base while it is on; this server's relayer is not a second way (see the EVM block).
	const cdpKey = { id: cdp.keyId?.trim() ?? '', secret: cdp.keySecret?.trim() ?? '' };
	if (Boolean(cdpKey.id) !== Boolean(cdpKey.secret))
		throw new Error(
			"CDP_API_KEY_ID and CDP_API_KEY_SECRET go together: set both for Coinbase's facilitator on Base, or neither"
		);
	const cdpGiven = Boolean(cdp.facilitator) || Boolean(cdpKey.id);
	const cdpOn = cdpGiven && networks.includes(CDP_NETWORK);
	if (cdpGiven && !cdpOn)
		log(
			`CDP_API_KEY_ID is set, but ${CDP_NETWORK} (Base) is not in PAY_NETWORKS: Coinbase's facilitator settles nothing`
		);
	if (cdpOn) {
		facilitators.push(
			cdpForBase(
				cdp.facilitator ?? createCdpFacilitator({ keyId: cdpKey.id, keySecret: cdpKey.secret }),
				log
			)
		);
		hosted[CDP_NETWORK] = CDP_FACILITATOR_URL;
	}

	const server = new x402ResourceServer(
		facilitators.map((f) => guardFacilitator(f, log, { reasons: c.reasons }))
	);
	for (const [network, scheme] of schemes) server.register(/** @type {any} */ (network), scheme);

	const onNear = inFamily('near');
	const nearLibraries = onNear.length
		? await Promise.all([
				import('@x402/near'),
				import('@x402/near/exact/server'),
				import('@x402/near/exact/facilitator')
			])
		: null;
	for (const network of onNear) {
		if (!near.payTo)
			throw new Error(`${network} needs PAY_TO (the NEAR account that receives the USDC)`);
		if (!near.relayerId)
			throw new Error(`${network} needs RELAYER_ACCOUNT_ID (pays the gas of the payment)`);
		const short = /** @type {'mainnet' | 'testnet'} */ (network.split(':')[1]);
		const secretKey =
			typeof near.relayerKey === 'function' ? await near.relayerKey(short) : near.relayerKey;
		if (!secretKey) throw new Error(`${network} needs the secret key of its relayer account`);
		keepSecret(secretKey);
		const [
			{ createFacilitatorNearSigner },
			{ ExactNearScheme: NearServerScheme },
			{ ExactNearScheme: NearFacilitatorScheme }
		] = /** @type {any} */ (nearLibraries);
		const signer = createFacilitatorNearSigner({
			relayers: [{ accountId: near.relayerId, secretKey }],
			rpcUrls: near.rpcUrl ? { [network]: near.rpcUrl } : undefined
		});
		facilitator.register(/** @type {any} */ (network), new NearFacilitatorScheme(signer));
		server.register(/** @type {any} */ (network), new NearServerScheme());
		offers.push({ network, payTo: near.payTo });
		relayers[network] = near.relayerId;
	}

	/** The EVM relayer per network, for relayer-watch.js. @type {import('./relayer-watch.js').Relayer[]} */
	const gasRelayers = [];
	const onEvm = inFamily('evm');
	if (onEvm.length) {
		if (!evm.payTo || !/^0x[0-9a-fA-F]{40}$/.test(evm.payTo))
			throw new Error(
				`${onEvm.join(', ')} need PAY_TO_EVM (the 0x address that receives the USDC, on Filecoin the USDFC)`
			);
		// A network a hosted facilitator settles (Base with Coinbase's, cdp.js) needs no relayer here and gets none:
		// one payment has one facilitator, so a payment the hosted one declined is never settled by this server instead.
		const own = onEvm.filter((n) => !hosted[n]);
		if (own.length && (!evm.relayerKey || !/^0x[0-9a-fA-F]{64}$/.test(evm.relayerKey)))
			throw new Error(
				`${own.join(', ')} need EVM_RELAYER_KEY (0x private key of the account that pays the gas)`
			);
		const { ExactEvmScheme: EvmServerScheme } = await import('@x402/evm/exact/server');
		const [
			{ createWalletClient, http, publicActions },
			chains,
			{ privateKeyToAccount },
			{ toFacilitatorEvmSigner },
			{ ExactEvmScheme: EvmFacilitatorScheme }
		] = /** @type {any[]} */ (
			own.length
				? await Promise.all([
						import('viem'),
						import('viem/chains'),
						import('viem/accounts'),
						import('@x402/evm'),
						import('@x402/evm/exact/facilitator')
					])
				: [{}, {}, {}, {}, {}]
		);
		const account = own.length
			? privateKeyToAccount(/** @type {`0x${string}`} */ (evm.relayerKey))
			: null;
		for (const network of onEvm) {
			const meta = KNOWN[network];
			const scheme = new EvmServerScheme();
			// A network whose dollar is another token than x402's default USDC (Filecoin: USDFC, 1:1).
			const token = meta.token;
			if (token)
				scheme.registerMoneyParser(async (amount, n) =>
					n === network
						? {
								amount: toUnits(String(amount), token.decimals),
								asset: token.address,
								extra: { name: token.name, version: token.version }
							}
						: null
				);
			server.register(/** @type {any} */ (network), scheme);
			offers.push({ network, payTo: evm.payTo });
			if (!account || hosted[network]) continue;
			const rpc =
				evm.rpcUrls?.[network] ??
				(evm.alchemyKey && meta.alchemy
					? `https://${meta.alchemy}.g.alchemy.com/v2/${evm.alchemyKey}`
					: undefined);
			const client = createWalletClient({
				account,
				chain: chains[/** @type {string} */ (meta.chain)],
				transport: http(rpc, evm.fetch ? { fetchFn: evm.fetch } : undefined)
			}).extend(publicActions);
			facilitator.register(
				/** @type {any} */ (network),
				new EvmFacilitatorScheme(toFacilitatorEvmSigner(client))
			);
			relayers[network] = account.address;
			// Its gas, read by relayer-watch.js: the public address only, through the same RPC.
			gasRelayers.push({
				network,
				name: meta.name,
				coin: meta.chain === 'filecoin' ? 'FIL' : 'ETH',
				address: account.address,
				balance: () => client.getBalance({ address: account.address })
			});
		}
	}

	return {
		/** x402's resource server: for @x402/express's paymentMiddleware, or x402HTTPResourceServer of @x402/core. */
		server,
		/** This server as a facilitator: a scheme of the caller's own is registered here and in `server`. */
		facilitator,
		/** The networks and their recipients: Hedera, then NEAR, then the EVM networks, each as configured. */
		offers,
		relayers,
		hosted,
		gasRelayers,
		/** Whether Coinbase's facilitator settles Base. */
		cdp: cdpOn,
		/**
		 * One entry of a route's `accepts`.
		 * @param {string} network one of `offers`
		 * @param {Price | ((context: any) => Price | Promise<Price>)} price the price, or a function of the request
		 */
		accept(network, price) {
			const offer = offers.find((o) => o.network === network);
			if (!offer) throw new Error(`${network} is not configured`);
			return { scheme: 'exact', price, network, payTo: offer.payTo, maxTimeoutSeconds: timeout };
		}
	};
}
