// The chains a wallet can be on, and what the bridge needs to read one:
// the kind of API, the address format, the assets it books, the default
// endpoints and the block explorer to link to.
//
// Three kinds:
//   cosmos   CometBFT RPC (tx_search, header, status) + the REST (LCD) API
//            for balances. Nym's Nyx and Akash.
//   evm      Blockscout's Etherscan-compatible API (`/api?module=account…`),
//            no key needed. Ethereum, Base, Arbitrum, Optimism, Polygon.
//            With an Alchemy key (`pnpm setup:alchemy`) Alchemy instead
//            (chains/alchemy.js); the network names are below.
//   bitcoin  an Esplora API (mempool.space), read by the addresses derived
//            from a zpub kept in the bridge's keychain (bitcoin.js).
//   filecoin Filfox's public API, by the address (filecoin.js); FIL and the
//            FEVM tokens listed for it.
//   near     NearBlocks' API for the history and an archival RPC for the
//            balance, by the account id (near.js, near-wallet.js); NEAR and
//            the NEP-141 tokens listed for it.
//   solana   a Solana RPC node's JSON-RPC, by the address (solana.js,
//            solana-wallet.js); SOL and the SPL mints listed for it.
//   hedera   a Hedera Mirror Node's REST API, by the account id or its EVM
//            address (hedera.js, hedera-wallet.js); HBAR and the HTS tokens
//            listed for it.
//
// Only assets listed here are booked. A Cosmos denom or an ERC-20 contract
// that is not listed is counted and left out: a token contract can name
// itself "USDC" and be worthless, so a symbol is never taken from the chain.
//
// Where each value comes from, and what was checked on 2026-09-26, is in
// docs/crypto.md ("Own wallets").

import { addressUrl, txUrl } from './explorer.js';
import { AKASH_CHAIN, NYX_CHAIN } from './cosmos-chains.js';
import { FILECOIN } from './filecoin-chain.js';
import { KNOWN_EVM_CONTRACTS } from './evm-contracts.js';
import { BITCOIN } from './bitcoin-chain.js';

/**
 * @typedef {object} ChainAsset
 * @property {string} symbol as in the app's assets/registry.js and the bridge's rates.js
 * @property {number} decimals
 */

/**
 * @typedef {object} Explorer
 * @property {string} name
 * @property {string} tx URL with `{tx}`
 * @property {string} address URL with `{address}`
 */

/** @typedef {import('./cosmos-chains.js').CosmosChain} CosmosChain */

/**
 * @typedef {object} EvmChain
 * @property {string} id
 * @property {'evm'} kind
 * @property {string} name
 * @property {string} shortName
 * @property {number} chainId
 * @property {string} caip2
 * @property {ChainAsset} native
 * @property {Record<string, ChainAsset>} tokens lower-case contract address → asset
 * @property {{ api: string }} endpoints Blockscout, …/api
 * @property {{ api: string[] }} alternatives
 * @property {Explorer} explorer
 * @property {AlchemyNetwork} [alchemy] read through Alchemy instead, when a key is set up
 */

/**
 * @typedef {object} AlchemyNetwork
 * @property {string} network the host's first label: `https://<network>.g.alchemy.com/v2/<key>`
 * @property {boolean} internal whether alchemy_getAssetTransfers offers the category `internal`
 *   there; where it does not, internal transactions still come from Blockscout
 */

/**
 * @typedef {object} BitcoinChain
 * @property {string} id
 * @property {'bitcoin'} kind
 * @property {string} name
 * @property {string} shortName
 * @property {string} caip2
 * @property {ChainAsset} native
 * @property {{ api: string }} endpoints an Esplora API, …/api
 * @property {{ api: string[] }} alternatives
 * @property {Explorer} explorer
 */

/** @typedef {import('./filecoin-chain.js').FilecoinChain} FilecoinChain */

/**
 * @typedef {object} MoneroChain imported from the wallet's export in the app, never read here
 * @property {string} id
 * @property {'monero'} kind
 * @property {string} name
 * @property {string} shortName
 * @property {string} caip2
 * @property {{ symbol: string, decimals: number }} native
 * @property {Record<string, string>} endpoints none
 * @property {Record<string, string[]>} alternatives none
 * @property {Explorer} explorer
 */

/**
 * @typedef {object} NearChain
 * @property {string} id
 * @property {'near'} kind
 * @property {string} name
 * @property {string} shortName
 * @property {string} caip2
 * @property {ChainAsset} native
 * @property {Record<string, ChainAsset>} tokens NEP-141 contract (an account id) → asset
 * @property {{ api: string, rpc: string }} endpoints NearBlocks' API and an archival RPC
 * @property {{ api: string[], rpc: string[] }} alternatives
 * @property {Explorer} explorer
 */

/**
 * @typedef {object} SolanaChain
 * @property {string} id
 * @property {'solana'} kind
 * @property {string} name
 * @property {string} shortName
 * @property {string} caip2
 * @property {ChainAsset} native
 * @property {Record<string, ChainAsset>} tokens SPL mint (base58) → asset
 * @property {{ rpc: string }} endpoints a JSON-RPC node
 * @property {{ rpc: string[] }} alternatives
 * @property {Explorer} explorer
 */

/**
 * @typedef {object} HederaChain
 * @property {string} id
 * @property {'hedera'} kind
 * @property {string} name
 * @property {string} shortName
 * @property {string} caip2
 * @property {ChainAsset} native
 * @property {Record<string, ChainAsset>} tokens HTS token id (`0.0.<number>`) → asset
 * @property {{ api: string }} endpoints a Mirror Node
 * @property {{ api: string[] }} alternatives
 * @property {Explorer} explorer
 */

/** @typedef {CosmosChain | EvmChain | BitcoinChain | FilecoinChain | NearChain | SolanaChain | HederaChain | MoneroChain} Chain */

const USDC = { symbol: 'USDC', decimals: 6 };
const ETH = { symbol: 'ETH', decimals: 18 };
// Aleph Cloud's token (ALEPH), what Aleph's credits and storage are paid
// with: on Ethereum and Base. Checked 2026-11-06: CoinGecko's platform list
// for `aleph`, Blockscout's token page (Ethereum) and the contract's own
// symbol() and decimals() (Base).
const ALEPH = { symbol: 'ALEPH', decimals: 18 };

/** @param {string} base e.g. https://etherscan.io */
const etherscanLike = (/** @type {string} */ name, /** @type {string} */ base) => ({
	name,
	tx: `${base}/tx/{tx}`,
	address: `${base}/address/{address}`
});

/** @type {Readonly<Record<string, Chain>>} */
export const CHAINS = Object.freeze({
	nyx: NYX_CHAIN,
	akash: AKASH_CHAIN,
	ethereum: {
		id: 'ethereum',
		kind: 'evm',
		name: 'Ethereum',
		shortName: 'Ethereum',
		chainId: 1,
		caip2: 'eip155:1',
		native: ETH,
		tokens: {
			'0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48': USDC,
			'0x27702a26126e0b3702af63ee09ac4d1a084ef628': ALEPH
		},
		endpoints: { api: 'https://eth.blockscout.com/api' },
		alternatives: { api: [] },
		explorer: etherscanLike('Etherscan', 'https://etherscan.io'),
		alchemy: { network: 'eth-mainnet', internal: true }
	},
	base: {
		id: 'base',
		kind: 'evm',
		name: 'Base',
		shortName: 'Base',
		chainId: 8453,
		caip2: 'eip155:8453',
		native: ETH,
		tokens: {
			'0x833589fcd6edb6e08f4c7c32d4f71b54bda02913': USDC,
			'0xc0fbc4967259786c743361a5885ef49380473dcf': ALEPH
		},
		endpoints: { api: 'https://base.blockscout.com/api' },
		alternatives: { api: [] },
		explorer: etherscanLike('Basescan', 'https://basescan.org'),
		alchemy: { network: 'base-mainnet', internal: true }
	},
	arbitrum: {
		id: 'arbitrum',
		kind: 'evm',
		name: 'Arbitrum One',
		shortName: 'Arbitrum',
		chainId: 42161,
		caip2: 'eip155:42161',
		native: ETH,
		tokens: { '0xaf88d065e77c8cc2239327c5edb3a432268e5831': USDC },
		endpoints: { api: 'https://arbitrum.blockscout.com/api' },
		alternatives: { api: [] },
		explorer: etherscanLike('Arbiscan', 'https://arbiscan.io'),
		alchemy: { network: 'arb-mainnet', internal: false }
	},
	optimism: {
		id: 'optimism',
		kind: 'evm',
		name: 'OP Mainnet',
		shortName: 'Optimism',
		chainId: 10,
		caip2: 'eip155:10',
		native: ETH,
		tokens: { '0x0b2c639c533813f4aa9d7837caf62653d097ff85': USDC },
		endpoints: { api: 'https://explorer.optimism.io/api' },
		alternatives: { api: [] },
		explorer: etherscanLike('Optimistic Etherscan', 'https://optimistic.etherscan.io'),
		alchemy: { network: 'opt-mainnet', internal: false }
	},
	polygon: {
		id: 'polygon',
		kind: 'evm',
		name: 'Polygon PoS',
		shortName: 'Polygon',
		chainId: 137,
		caip2: 'eip155:137',
		native: { symbol: 'POL', decimals: 18 },
		tokens: { '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359': USDC },
		endpoints: { api: 'https://polygon.blockscout.com/api' },
		alternatives: { api: [] },
		explorer: etherscanLike('Polygonscan', 'https://polygonscan.com'),
		alchemy: { network: 'polygon-mainnet', internal: true }
	},
	bitcoin: BITCOIN,
	// Read through Filfox, by address; a message CID is the hash
	// (filecoin-chain.js holds this description).
	filecoin: FILECOIN,
	// Read through NearBlocks, by the account id; the balance from an archival
	// RPC (near-wallet.js). USDC is Circle's own contract on NEAR (near.js
	// TOKENS); wNEAR is booked as the NEAR it is (near-wallet.js); the bridged
	// USDC.e and USDT are counted and left out.
	near: {
		id: 'near',
		kind: 'near',
		name: 'NEAR',
		shortName: 'NEAR',
		caip2: 'near:mainnet',
		native: { symbol: 'NEAR', decimals: 24 },
		tokens: { '17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1': USDC },
		endpoints: {
			api: 'https://api.nearblocks.io',
			rpc: 'https://archival-rpc.mainnet.fastnear.com'
		},
		alternatives: { api: [], rpc: [] },
		explorer: {
			name: 'NearBlocks',
			tx: 'https://nearblocks.io/txns/{tx}',
			address: 'https://nearblocks.io/address/{address}'
		}
	},
	// Read through Solana's JSON-RPC, by the address (solana-wallet.js); with
	// a Helius key in the bridge's keychain (`pnpm setup:helius`) through
	// Helius. EURC and USDC are Circle's mints (solana.js TOKENS); wSOL is
	// booked as the SOL it is; any other mint the wallet sent is booked by
	// its address without a value.
	solana: {
		id: 'solana',
		kind: 'solana',
		name: 'Solana',
		shortName: 'Solana',
		caip2: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
		native: { symbol: 'SOL', decimals: 9 },
		tokens: {
			HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr: { symbol: 'EURC', decimals: 6 },
			EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: USDC
		},
		endpoints: { rpc: 'https://api.mainnet-beta.solana.com' },
		alternatives: { rpc: [] },
		explorer: {
			name: 'Solscan',
			tx: 'https://solscan.io/tx/{tx}',
			address: 'https://solscan.io/account/{address}'
		}
	},
	// Read through the network's public Mirror Node, by the account id or its
	// EVM address (hedera-wallet.js). USDC is Circle's HTS token on mainnet
	// (hedera.js TOKENS); any other token is counted and left out. HashScan
	// takes a transaction's consensus timestamp or its id.
	hedera: {
		id: 'hedera',
		kind: 'hedera',
		// Mainnet only: the same id names another account on the testnet.
		name: 'Hedera (Mainnet)',
		shortName: 'Hedera',
		caip2: 'hedera:mainnet',
		native: { symbol: 'HBAR', decimals: 8 },
		tokens: { '0.0.456858': USDC },
		endpoints: { api: 'https://mainnet.mirrornode.hedera.com' },
		alternatives: { api: [] },
		explorer: {
			name: 'HashScan',
			tx: 'https://hashscan.io/mainnet/transaction/{tx}',
			address: 'https://hashscan.io/mainnet/account/{address}'
		}
	},
	// Not read here: Monero hides amounts and parties on its chain. The app
	// imports the wallet's own export (app/src/lib/wallets/monero-import.js);
	// listed so both tables name the same chains, and for its explorer.
	monero: {
		id: 'monero',
		kind: 'monero',
		name: 'Monero',
		shortName: 'Monero',
		caip2: 'monero:418015bb9ae982a1975da7d79277c270',
		native: { symbol: 'XMR', decimals: 12 },
		endpoints: {},
		alternatives: {},
		explorer: {
			name: 'xmrchain.net',
			tx: 'https://xmrchain.net/tx/{tx}',
			address: ''
		}
	}
});

/** @param {string} id @returns {Chain | null} */
export function chainOf(id) {
	return typeof id === 'string' && Object.hasOwn(CHAINS, id) ? CHAINS[id] : null;
}

export { txUrl, addressUrl, KNOWN_EVM_CONTRACTS };

/**
 * What the app is told about the chains: everything but code.
 */
export function publicChains() {
	return Object.values(CHAINS).map((c) => ({
		id: c.id,
		kind: c.kind,
		name: c.name,
		shortName: c.shortName,
		caip2: c.caip2,
		...(c.kind === 'cosmos'
			? {
					bech32Prefix: c.bech32Prefix,
					assets: Object.values(c.denoms).map((a) => a.symbol),
					nativeSymbol: c.denoms[c.nativeDenom].symbol
				}
			: c.kind === 'evm' ||
				  c.kind === 'filecoin' ||
				  c.kind === 'near' ||
				  c.kind === 'solana' ||
				  c.kind === 'hedera'
				? {
						assets: [c.native.symbol, ...Object.values(c.tokens).map((a) => a.symbol)],
						nativeSymbol: c.native.symbol
					}
				: { assets: [c.native.symbol], nativeSymbol: c.native.symbol }),
		endpoints: c.endpoints,
		alternatives: c.alternatives,
		// Whether Alchemy reads this chain when a key is set up, and its internal transfers too.
		...(c.kind === 'evm'
			? { alchemySupported: Boolean(c.alchemy), alchemyInternal: Boolean(c.alchemy?.internal) }
			: {}),
		explorer: c.explorer
	}));
}
