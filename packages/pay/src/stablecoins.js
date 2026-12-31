// SPDX-License-Identifier: AGPL-3.0-or-later
// The dollar tokens a payment can be made in, per network: what the token is
// called, its address, its decimals, and what a payer's wallet needs to sign
// a transfer of it. Networks are named as CAIP-2 does (`eip155:8453`), as
// x402 does too.
//
//   assetAmount('eip155:8453', 12_934_783n)
//   // { amount: '12934783', asset: '0x8335…2913', extra: { name: 'USD Coin', version: '2' } }
//
// That is a price as x402 takes it, for an amount set per request: the units
// come from unitsFor or a quote (quote.js).

/** USDFC on Filecoin mainnet (eip155:314): the token and its EIP-712 domain, for x402's EIP-3009 transfer. */
export const USDFC = Object.freeze({
	address: '0x80B98d3aa09ffff255c3ba4A241111Ff1262F045',
	decimals: 18,
	name: 'USD for Filecoin Community',
	version: '1'
});

/**
 * A dollar amount ("0.005") in a token's smallest units, exactly: "5000000000000000" for 18 decimals.
 * @param {string} amount decimal, as x402 hands it to a money parser
 * @param {number} decimals
 */
export function toUnits(amount, decimals) {
	if (!/^\d+(\.\d+)?$/.test(amount)) throw new Error(`not a decimal amount: ${amount}`);
	const [whole, frac = ''] = amount.split('.');
	if (frac.length > decimals) throw new Error(`${amount} has more than ${decimals} decimals`);
	return BigInt(whole + frac.padEnd(decimals, '0')).toString();
}

/**
 * @typedef {object} PayNetwork
 * @property {string} name what a person calls the network
 * @property {string} asset what the token is, in words
 * @property {'near' | 'evm' | 'hedera'} family how a payment on it is signed and settled
 * @property {true} [testnet]
 * @property {'base' | 'mainnet' | 'filecoin'} [chain] the chain's name in viem/chains
 * @property {string} [alchemy] the network's host name at Alchemy
 * @property {typeof USDFC} [token] where the dollar is another token than x402's default USDC
 */

/**
 * The networks a server can take dollars on. A payer picks one of those a server offers.
 * @type {Readonly<Record<'near:mainnet' | 'near:testnet' | 'eip155:8453' | 'eip155:1' | 'eip155:314' | 'hedera:mainnet', PayNetwork>>}
 */
export const NETWORKS = Object.freeze({
	'near:mainnet': { name: 'NEAR', asset: 'USDC (NEP-141)', family: 'near' },
	// Development and tests, and a route that sells test data only: testnet USDC has no value.
	'near:testnet': {
		name: 'NEAR testnet',
		asset: 'USDC (NEP-141, testnet)',
		family: 'near',
		testnet: true
	},
	'eip155:8453': {
		name: 'Base',
		asset: 'USDC (ERC-20, EIP-3009)',
		family: 'evm',
		chain: 'base',
		alchemy: 'base-mainnet'
	},
	'eip155:1': {
		name: 'Ethereum',
		asset: 'USDC (ERC-20, EIP-3009)',
		family: 'evm',
		chain: 'mainnet',
		alchemy: 'eth-mainnet'
	},
	// USDFC on the Filecoin EVM (eigenbeleg-agent#166). Its EIP-712 domain as the contract computes it
	// (domainSeparator(), checked on chain 2026-12-17).
	'eip155:314': {
		name: 'Filecoin',
		asset: 'USDFC (FEVM ERC-20, EIP-3009)',
		family: 'evm',
		chain: 'filecoin',
		token: USDFC
	},
	// USDC only: HBAR would need a market rate at the moment of payment.
	'hedera:mainnet': {
		name: 'Hedera',
		asset: 'USDC (HTS token 0.0.456858)',
		family: 'hedera'
	}
});

/**
 * Networks for test money only, apart from NETWORKS so that a server's list of networks does not
 * take one by accident: who wants it names it (x402/setup.js).
 * @type {Readonly<Record<'hedera:testnet', PayNetwork>>}
 */
export const TEST_NETWORKS = Object.freeze({
	'hedera:testnet': {
		name: 'Hedera testnet',
		asset: 'USDC (HTS token 0.0.429274, testnet)',
		family: 'hedera',
		testnet: true
	}
});

/**
 * @typedef {object} Token
 * @property {string} symbol
 * @property {string} asset its address (or account, or token id) on the network
 * @property {number} decimals
 * @property {Readonly<Record<string, string>>} [extra] what x402 puts beside the amount: the EIP-712
 *   domain a wallet signs under
 */

const usdc = (
	/** @type {string} */ asset,
	/** @type {Record<string, string> | undefined} */ extra = undefined
) =>
	Object.freeze({
		symbol: 'USDC',
		asset,
		decimals: 6,
		...(extra ? { extra: Object.freeze(extra) } : {})
	});
const EVM_USDC = { name: 'USD Coin', version: '2' };

/**
 * The dollar token of each network, as x402's own schemes default to it (a test holds this list
 * against them).
 * @type {Readonly<Record<string, Token>>}
 */
export const TOKENS = Object.freeze({
	'near:mainnet': usdc('17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1'),
	'near:testnet': usdc('3e2210e1184b45b64c8a434c0a7e7b23cc04ea7eb7a6c3c32520d03d4afcb8af'),
	'eip155:8453': usdc('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', EVM_USDC),
	'eip155:1': usdc('0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', EVM_USDC),
	'eip155:314': Object.freeze({
		symbol: 'USDFC',
		asset: USDFC.address,
		decimals: USDFC.decimals,
		extra: Object.freeze({ name: USDFC.name, version: USDFC.version })
	}),
	'hedera:mainnet': usdc('0.0.456858'),
	'hedera:testnet': usdc('0.0.429274')
});

/** @param {string} network CAIP-2 @returns {Token} */
export function tokenOf(network) {
	if (!Object.hasOwn(TOKENS, network))
		throw new Error(`no dollar token on ${network}; known: ${Object.keys(TOKENS).join(', ')}`);
	return TOKENS[network];
}

/**
 * An amount of a network's dollar token as a price for x402.
 *
 * @param {string} network CAIP-2, e.g. eip155:8453
 * @param {bigint} units the token's smallest unit, above zero
 * @returns {{ amount: string, asset: string, extra?: Record<string, string> }}
 */
export function assetAmount(network, units) {
	const token = tokenOf(network);
	if (typeof units !== 'bigint' || units <= 0n)
		throw new Error('the units are a bigint above zero');
	return {
		amount: units.toString(),
		asset: token.asset,
		...(token.extra ? { extra: { ...token.extra } } : {})
	};
}
