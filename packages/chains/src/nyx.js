// SPDX-License-Identifier: AGPL-3.0-or-later
// Nym's Nyx chain as ledger entries, for an Eigenbeleg or a Kontoauszug. The
// reading is cosmos.js through cosmos-ledger.js, as for Akash: the node's
// `tx_search` by transfer.sender and transfer.recipient, REST for the
// balance; the fee an entry of its own, to the network, also for a failed
// transaction.
//
// Two assets: NYM (unym, 6 decimals) and NYX (unyx, 6 decimals), as in
// cosmos-chains.js. Only NYM has a market price (@le-space/rates: CoinGecko
// `nym`, Kraken `NYMEUR`); NYX is not traded, so its entries carry no
// `priceAs` and a document says "no rate" rather than inventing one.
//
// Nym's own node (rpc.nymtech.net) keeps only the recent part of the chain
// (since February 2025, checked 2026-12-17). A period that begins before its
// oldest block is read again from a node with the whole chain: Nodes Guru's
// (from the first block, 2022), or `endpoints.fullRpc`/`fullRest`. If that
// is pruned too, the read fails instead of giving an empty period. Every
// one of these nodes answers a browser (CORS `*`), so no proxy is needed.

import { cosmosLedger } from './cosmos-ledger.js';
import { NYX_CHAIN } from './cosmos-chains.js';

const reader = cosmosLedger({
	chain: NYX_CHAIN,
	priceAs: { NYM: 'NYM' },
	networkLabel: 'Nyx-Netzwerk (Gebühr an Validatoren)',
	fullNode: true
});

/** A WalletEntry → the ledger entry a document books. */
export const toLedger = reader.toLedger;

/** Ledger entries for an account (n1…) and period; `endpoints` instead of the chain's own. */
export const readNyx = reader.read;

/** For a Kontoauszug: the period's bookings and the derived balances before and after it. */
export const statementNyx = reader.statement;

/** The public node must answer for the chain id `nyx`. */
export const probe = reader.probe;

/** An n1… bech32 address with a valid checksum. */
export const isAddress = reader.isAddress;
