// SPDX-License-Identifier: AGPL-3.0-or-later
// Akash as ledger entries, for an Eigenbeleg or a Kontoauszug (from the
// Eigenbeleg agent's readers/akash.js). What every Cosmos chain shares is
// cosmos-ledger.js: the node's `tx_search` for everything it still has, the
// fee to the network, the period. This file keeps what Akash reads
// differently: the Akash Console indexer for what the pruned node has
// forgotten, an escrow deposit as a kind of its own, only AKT priced.

import { cosmosKind, cosmosLedger } from './cosmos-ledger.js';
import { AKASH_CHAIN } from './cosmos-chains.js';
import { createAkashConsoleClient } from './akash-console.js';

const reader = cosmosLedger({
	chain: AKASH_CHAIN,
	priceAs: { AKT: 'AKT' },
	networkLabel: 'Akash-Netzwerk (Gebühr an Validatoren)',
	kind: (e) =>
		e.type !== 'fee' && e.kind !== 'ibc' && /Escrow/i.test(String(e.counterpartyLabel ?? ''))
			? 'escrow'
			: cosmosKind(e),
	older: async ({ chain, account, from, fetch, endpoints, result }) => {
		const h = result.history;
		if (!h.pruned || !endpoints.indexer || !h.earliestTime || h.earliestTime.slice(0, 10) <= from)
			return [];
		const older = await createAkashConsoleClient({ fetch }).history({
			chain,
			address: account,
			indexer: endpoints.indexer,
			beforeHeight: h.earliestHeight
		});
		return older.entries;
	}
});

/** A WalletEntry → the ledger entry a document books. */
export const toLedger = reader.toLedger;

/**
 * Ledger entries for an account and period. `endpoints` instead of the
 * chain's own, e.g. `indexer` behind a CORS proxy in a browser.
 */
export const readAkash = reader.read;

/** For a Kontoauszug: the period's bookings and the derived balances before and after it. */
export const statementAkash = reader.statement;

/** The public node must answer for Akash's own chain id. */
export const probe = reader.probe;

export const isAddress = reader.isAddress;
