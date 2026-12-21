// The chains an own wallet can be on, as the app needs them without asking
// the bridge: names for accounts and the Verlauf, the kind of address, the
// native asset. Endpoints and explorers come from the bridge (GET /chains,
// packages/chains/src/registry.js); wallets.spec.js checks both tables agree.
//
// A wallet's accounts carry the chain's id as their `source` (`nyx`,
// `ethereum`, …), one account per asset.

import { isEthStyle, toFilecoinAddress } from './filecoin-address.js';

/**
 * @typedef {object} WalletChain
 * @property {string} id
 * @property {'cosmos' | 'evm' | 'bitcoin' | 'filecoin' | 'near' | 'solana' | 'hedera' | 'monero'} kind
 * @property {string} name
 * @property {string} shortName
 * @property {string} nativeSymbol
 * @property {string} caip2 the chain as CAIP-2, as the bridge's registry names it
 * @property {number | null} nativeSlip44 the native asset's SLIP-44 coin type, for its CAIP-19 id
 *   (`<caip2>/slip44:<n>`); null where no such id is established (Cosmos denoms, Monero)
 * @property {Readonly<Record<string, string>>} [tokens] evm, filecoin (FEVM), near (NEP-141), solana (SPL) and
 *   hedera (HTS, `0.0.<number>`): symbol → contract, lower case except a Solana mint (base58 is case-sensitive)
 *   of the tokens the bridge books there (registry.js `tokens`)
 * @property {string} [evmCaip2] filecoin only: the FEVM's CAIP-2, for its tokens' CAIP-19
 * @property {string} [bech32Prefix] cosmos only
 */

/** @type {Readonly<Record<string, WalletChain>>} */
export const WALLET_CHAINS = Object.freeze({
	nyx: {
		id: 'nyx',
		kind: 'cosmos',
		name: 'Nym (Nyx)',
		shortName: 'Nyx',
		nativeSymbol: 'NYM',
		caip2: 'cosmos:nyx',
		nativeSlip44: null,
		bech32Prefix: 'n'
	},
	akash: {
		id: 'akash',
		kind: 'cosmos',
		name: 'Akash',
		shortName: 'Akash',
		nativeSymbol: 'AKT',
		caip2: 'cosmos:akashnet-2',
		nativeSlip44: null,
		bech32Prefix: 'akash'
	},
	ethereum: {
		id: 'ethereum',
		kind: 'evm',
		name: 'Ethereum',
		shortName: 'Ethereum',
		nativeSymbol: 'ETH',
		caip2: 'eip155:1',
		nativeSlip44: 60,
		tokens: {
			USDC: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
			ALEPH: '0x27702a26126e0b3702af63ee09ac4d1a084ef628'
		}
	},
	base: {
		id: 'base',
		kind: 'evm',
		name: 'Base',
		shortName: 'Base',
		nativeSymbol: 'ETH',
		caip2: 'eip155:8453',
		nativeSlip44: 60,
		tokens: {
			USDC: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
			ALEPH: '0xc0fbc4967259786c743361a5885ef49380473dcf'
		}
	},
	arbitrum: {
		id: 'arbitrum',
		kind: 'evm',
		name: 'Arbitrum One',
		shortName: 'Arbitrum',
		nativeSymbol: 'ETH',
		caip2: 'eip155:42161',
		nativeSlip44: 60,
		tokens: { USDC: '0xaf88d065e77c8cc2239327c5edb3a432268e5831' }
	},
	optimism: {
		id: 'optimism',
		kind: 'evm',
		name: 'OP Mainnet',
		shortName: 'Optimism',
		nativeSymbol: 'ETH',
		caip2: 'eip155:10',
		nativeSlip44: 60,
		tokens: { USDC: '0x0b2c639c533813f4aa9d7837caf62653d097ff85' }
	},
	polygon: {
		id: 'polygon',
		kind: 'evm',
		name: 'Polygon PoS',
		shortName: 'Polygon',
		nativeSymbol: 'POL',
		caip2: 'eip155:137',
		nativeSlip44: 966,
		tokens: { USDC: '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359' }
	},
	// The key stays in the bridge's keychain; the app knows the wallet by the
	// key's fingerprint (`btc-…`), taken from the bridge (packages/chains/src/bitcoin.js).
	bitcoin: {
		id: 'bitcoin',
		kind: 'bitcoin',
		name: 'Bitcoin',
		shortName: 'Bitcoin',
		nativeSymbol: 'BTC',
		caip2: 'bip122:000000000019d6689c085ae165831e93',
		nativeSlip44: 0
	},
	// Read by address through Filfox; a message CID is the hash, the same an
	// exchange reports for a deposit (packages/chains/src/filecoin.js).
	filecoin: {
		id: 'filecoin',
		kind: 'filecoin',
		name: 'Filecoin',
		shortName: 'Filecoin',
		nativeSymbol: 'FIL',
		caip2: 'fil:f',
		nativeSlip44: 461,
		// FEVM tokens, by contract (#301); their CAIP-19 is on the FEVM's chain id.
		tokens: { USDFC: '0x80b98d3aa09ffff255c3ba4a241111ff1262f045' },
		evmCaip2: 'eip155:314'
	},
	// Read by the account id through NearBlocks, the balance from an archival
	// RPC; a transaction hash is base58, the same an exchange names for a
	// withdrawal (packages/chains/src/near-wallet.js).
	near: {
		id: 'near',
		kind: 'near',
		name: 'NEAR',
		shortName: 'NEAR',
		nativeSymbol: 'NEAR',
		caip2: 'near:mainnet',
		nativeSlip44: 397,
		// Circle's USDC on NEAR, by its contract.
		tokens: { USDC: '17208628f84f5d6ad33f0da3bbbeb27ffcb398eac501a31bd6ad2011e36133a1' }
	},
	// Read by the address through Solana's JSON-RPC (the public node, or Helius
	// with a key in the bridge's keychain); a transaction's signature is base58,
	// 87–88 characters (packages/chains/src/solana-wallet.js).
	solana: {
		id: 'solana',
		kind: 'solana',
		name: 'Solana',
		shortName: 'Solana',
		nativeSymbol: 'SOL',
		caip2: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
		nativeSlip44: 501,
		// Circle's mints.
		tokens: {
			EURC: 'HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr',
			USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
		}
	},
	// Read by the account id (`0.0.<number>`) or its EVM address through the
	// network's Mirror Node; a transaction is known by its id,
	// `0.0.<payer>@<seconds>.<nanoseconds>` (packages/chains/src/hedera-wallet.js).
	hedera: {
		id: 'hedera',
		kind: 'hedera',
		// Mainnet only: the same id names another account on the testnet.
		name: 'Hedera (Mainnet)',
		shortName: 'Hedera',
		nativeSymbol: 'HBAR',
		caip2: 'hedera:mainnet',
		nativeSlip44: 3030,
		// Circle's USDC on Hedera, by its token id.
		tokens: { USDC: '0.0.456858' }
	},
	// Not read by address: Monero hides amounts and parties on its chain. The
	// wallet's own export is imported in the browser (monero-import.js); the
	// address names the account.
	monero: {
		id: 'monero',
		kind: 'monero',
		name: 'Monero',
		shortName: 'Monero',
		nativeSymbol: 'XMR',
		caip2: 'monero:418015bb9ae982a1975da7d79277c270',
		nativeSlip44: null
	}
});

/**
 * Whether a chain is imported from the wallet's own export rather than read by
 * its address through the bridge.
 *
 * @param {WalletChain | null} chain
 */
export const importedChain = (chain) => chain?.kind === 'monero';

/** @param {unknown} id @returns {WalletChain | null} */
export function walletChain(id) {
	return typeof id === 'string' && Object.hasOwn(WALLET_CHAINS, id) ? WALLET_CHAINS[id] : null;
}

/**
 * The chains for a picker, by their names in the reader's language. The
 * table's own order stays as it is: `cosmosChainOf` tries the Cosmos
 * prefixes in it.
 *
 * @param {string} locale a BCP 47 tag, `intlLocale()` in the app
 * @returns {WalletChain[]}
 */
export const chainsByName = (locale) =>
	Object.values(WALLET_CHAINS).sort((a, b) =>
		a.name.localeCompare(b.name, locale, { sensitivity: 'base' })
	);

/** Whether an account or booking comes from an own wallet. @param {unknown} source */
export const isWalletSource = (source) => walletChain(source) !== null;

/**
 * An address as the app keeps and compares it: bech32 as it is (lower
 * case by definition), EVM in lower case (the checksum is only for typing).
 *
 * @param {WalletChain} chain
 * @param {string} address
 */
export function normalizeAddress(chain, address) {
	const a = String(address ?? '').trim();
	if (chain.kind === 'filecoin') return toFilecoinAddress(a);
	if (chain.kind === 'hedera') return /^0x/i.test(a) ? a.toLowerCase() : a;
	return chain.kind === 'evm' || chain.kind === 'near' ? a.toLowerCase() : a;
}

/**
 * A first check in the browser; the bridge checks the bech32 or EIP-55
 * checksum itself before it asks any node.
 *
 * @param {WalletChain} chain
 * @param {string} address
 */
export function looksLikeAddress(chain, address) {
	const a = String(address ?? '').trim();
	if (chain.kind === 'evm') return /^0x[0-9a-fA-F]{40}$/.test(a);
	if (chain.kind === 'bitcoin') return /^btc-[0-9a-f]{8}$/.test(a);
	if (chain.kind === 'filecoin') {
		return isEthStyle(a) || /^f(0\d{1,20}|1[a-z2-7]{39}|3[a-z2-7]{84}|410f[a-z2-7]{39})$/.test(a);
	}
	// A named account (`name.near`) or an implicit one (64 hex), lower case.
	if (chain.kind === 'near') return isNearAccountId(a.toLowerCase());
	// base58 of 32 bytes; the bridge decodes it before it asks a node.
	if (chain.kind === 'solana') return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
	// An account id `0.0.<number>`, or the account's EVM address.
	if (chain.kind === 'hedera')
		return /^0\.0\.[1-9]\d{0,17}$/.test(a) || /^0x[0-9a-fA-F]{40}$/.test(a);
	// A primary address (4…) or a subaddress (8…), base58, 95 characters.
	if (chain.kind === 'monero') return /^[48][1-9A-HJ-NP-Za-km-z]{94}$/.test(a);
	const prefix = chain.bech32Prefix ?? '';
	return new RegExp(`^${prefix}1[02-9ac-hj-np-z]{38,58}$`).test(a);
}

/**
 * A NEAR account id: 2–64 characters, lower-case letters and digits in parts
 * joined by `.`, `-` or `_` – or the 64 hex characters of an implicit account.
 *
 * @param {string} id
 */
export const isNearAccountId = (id) =>
	/^(?=.{2,64}$)(([a-z\d]+[-_])*[a-z\d]+\.)*([a-z\d]+[-_])*[a-z\d]+$/.test(id);

/**
 * The Cosmos chain an address belongs to, by its bech32 prefix: an IBC
 * transfer names its receiver on the other chain. Null when none in the list.
 *
 * @param {string} address
 * @returns {WalletChain | null}
 */
export function cosmosChainOf(address) {
	return (
		Object.values(WALLET_CHAINS).find((c) => c.kind === 'cosmos' && looksLikeAddress(c, address)) ??
		null
	);
}

/** The last six characters, for names: `···trw6d0y`. @param {string} address */
export const addressTail = (address) => String(address ?? '').slice(-6);

/**
 * `Wallet NYM ···w6d0y`, `Wallet USDC (Base) ···81efcf`: an EVM address is
 * the same on every EVM chain, so the chain is named there. A named NEAR
 * account is short and says who it is: `Wallet NEAR wolkenfabrik.near`.
 *
 * @param {WalletChain} chain
 * @param {string} asset
 * @param {string} address
 */
export function walletAccountName(chain, asset, address) {
	const where = chain.kind === 'evm' ? ` (${chain.shortName})` : '';
	const a = String(address ?? '');
	if (chain.kind === 'near' && a.length <= 32) return `Wallet ${asset} ${a}`;
	// An account id is short and is how Hedera names an account: `Wallet HBAR 0.0.1234567`.
	if (chain.kind === 'hedera' && a.startsWith('0.0.')) return `Wallet ${asset} ${a}`;
	return `Wallet ${asset}${where} ···${addressTail(address)}`;
}

/**
 * The explorer's page of an address, from the booking's link to its
 * transaction: the same explorer, `/address/<address>` where the link has
 * `/tx/<hash>`, `/message/<hash>` (Filfox) or `/txns/<hash>` (NearBlocks); on
 * Solscan `/account/<address>`. HashScan links a transaction by its consensus
 * timestamp, not its hash: its account page is `/<network>/account/<address>`.
 * Null when the link has none of them.
 *
 * @param {unknown} explorerUrl
 * @param {unknown} hash
 * @param {unknown} address
 */
export function addressExplorerUrl(explorerUrl, hash, address) {
	const url = safeExplorerUrl(explorerUrl);
	const h = String(hash ?? '');
	const a = String(address ?? '').trim();
	// Letters and digits; a NEAR account id also has `.`, `-` and `_`.
	if (!url || !h || !a || !/^[A-Za-z0-9]+([._-][A-Za-z0-9]+)*$/.test(a)) return null;
	const hashscan = /^(https:\/\/hashscan\.io\/(mainnet|testnet))\/transaction\//.exec(url);
	if (hashscan) return `${hashscan[1]}/account/${a}`;
	for (const kind of ['tx', 'message', 'txns']) {
		const at = url.indexOf(`/${kind}/${h}`);
		// Solscan names an address's page `/account/`.
		const page = /^https:\/\/solscan\.io\//.test(url) ? 'account' : 'address';
		if (at > 0) return `${url.slice(0, at)}/${page}/${a}`;
	}
	return null;
}

/** Only an https link is shown as a link. @param {unknown} url */
export function safeExplorerUrl(url) {
	if (typeof url !== 'string') return null;
	try {
		return new URL(url).protocol === 'https:' ? url : null;
	} catch {
		return null;
	}
}
