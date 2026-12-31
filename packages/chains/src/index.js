// SPDX-License-Identifier: AGPL-3.0-or-later
// @le-space/chains: own wallets on public chains, read only, by their
// address – as @le-space/ledger WalletEntry records (NEAR: LedgerEntry).
// Runs in a browser and in Node: `fetch`, endpoints and keys (an Alchemy key,
// a NearBlocks key, a Bitcoin zpub) are handed in by the caller; nothing is
// read from disk, a keychain or the environment.
//
//   createWalletService   every chain behind one call (Belege's bridge)
//   cosmos                Nym's Nyx, Akash (CometBFT RPC + REST, the Akash
//                         Console indexer, deployments)
//   evm                   Ethereum, Base, Polygon, … (Blockscout, Alchemy)
//   bitcoin               Esplora, addresses from a zpub/xpub
//   bitcoin-address       one Bitcoin address through Esplora, no key;
//                         `bitcoinAddress` here, or `/bitcoin-address`
//   filecoin              Filfox; `readFilecoin`/`statementFilecoin` give
//                         LedgerEntry for the documents
//   akash, nyx            Akash and Nym's Nyx as LedgerEntry (`akash`, `nyx`
//                         here, or `/akash`, `/nyx`; shared: `/cosmos-ledger`);
//                         `evmReader(chain)` the same for Ethereum and Base
//   near                  NearBlocks + an archival RPC (from Eigenbeleg);
//                         `near` here, or `@le-space/chains/near`
//   aleph                 Aleph Cloud credits (no chain: Aleph's API, by the
//                         Ethereum address); `aleph` here, or `/aleph`
//   doichain              a Doichain address through ElectrumX over WebSocket,
//                         name operations included; `doichain` here, or
//                         `/doichain`
//   hedera                one Hedera account through a Mirror Node: HBAR, the
//                         fee of every transaction it paid for (also a topic
//                         message's), HTS tokens; `hedera` here, or `/hedera`
//   solana                one Solana wallet through JSON-RPC: SOL, the fee of
//                         every transaction it paid for, SPL tokens (EURC,
//                         USDC listed); `solana` here, or `/solana`

export * from './core.js';
export { CHAINS, KNOWN_EVM_CONTRACTS, chainOf, publicChains } from './registry.js';
export { createWalletService } from './wallets.js';
export { FROM_THE_START, firstAppearances, startUnknown } from './history-start.js';

export { AKASH_CHAIN, NYX_CHAIN } from './cosmos-chains.js';
export {
	createCosmosClient,
	denomLabel,
	normalizeCosmosTx,
	parseCoins,
	readEvents,
	transfersOf,
	untransferredOf,
	markBmeSwap
} from './cosmos.js';
export { bech32Decode, bech32Encode, isCosmosAddress, moduleAddress } from './bech32.js';
export { decodeTx, encodeTx } from './protobuf.js';
export { createAkashConsoleClient, normalizeConsoleTx } from './akash-console.js';
export { createAkashDeploymentsClient, decUnits, escrowRefund } from './akash-deployments.js';
export { applyBmeLedger, createAkashBmeClient, normalizeBmeRecord } from './akash-bme.js';
export * as akash from './akash.js';
export * as nyx from './nyx.js';
export { cosmosLedger, cosmosKind } from './cosmos-ledger.js';

export {
	createEvmClient,
	evmReader,
	isEvmAddress,
	normalizeEvm,
	toChecksumAddress
} from './evm.js';
export { alchemyBaseUrl, computeUnitsOf, createAlchemyReader, isAlchemyKey } from './alchemy.js';

export {
	ADDRESS_TYPES,
	accountKeyFingerprints,
	accountKeyProblem,
	createBitcoinClient,
	deriveAddress,
	keyFingerprint,
	normalizeBitcoin,
	txMagnitude,
	utxoShape,
	parseAccountKey,
	parseExtendedKey,
	parseStoredKey
} from './bitcoin.js';

export { FILECOIN } from './filecoin-chain.js';
export {
	createFilecoinClient,
	isFilecoinAddress,
	normalizeFilecoin,
	normalizeFilecoinTokens,
	readFilecoin,
	statementFilecoin,
	toFilecoinAddress
} from './filecoin.js';

/** @typedef {import('./cosmos-chains.js').CosmosChain} CosmosChain */
/** @typedef {import('./filecoin-chain.js').FilecoinChain} FilecoinChain */
/** @typedef {import('./registry.js').Chain} Chain */
/** @typedef {import('@le-space/ledger/wallet-entry').WalletEntry} WalletEntry */
export * as near from './near.js';
export * as aleph from './aleph.js';
export * as doichain from './doichain.js';
export * as bitcoinAddress from './bitcoin-address.js';
export * as hedera from './hedera.js';
export * as solana from './solana.js';
