// SPDX-License-Identifier: AGPL-3.0-or-later
// Akash as ledger entries, for an Eigenbeleg or a Kontoauszug (from the
// Eigenbeleg agent's readers/akash.js). What every Cosmos chain shares is
// cosmos-ledger.js: the node's `tx_search` for everything it still has, the
// fee to the network, the period. This file keeps what Akash reads
// differently: the Akash Console indexer for what the pruned node has
// forgotten, the burn-mint module's ledger for what a top-up or a swap back
// gave in a later block's end (akash-bme.js: a cancelled top-up's AKT paid
// back, the AKT ACT was burnt for), an escrow deposit as a kind of its own,
// only AKT priced. A node without that ledger leaves the entries as its
// transactions tell them.

import { cosmosKind, cosmosLedger } from './cosmos-ledger.js';
import { AKASH_CHAIN } from './cosmos-chains.js';
import { createAkashConsoleClient } from './akash-console.js';
import { applyBmeLedger, createAkashBmeClient } from './akash-bme.js';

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
	},
	refine: async ({ chain, account, fetch, endpoints, result, entries }) => {
		const h = result.history;
		const bme = createAkashBmeClient({ fetch });
		try {
			const records = await bme.ledger({ rest: endpoints.rest, address: account });
			// Below the node's window only what the indexer gave is there.
			const lowest = entries.reduce((n, e) => Math.min(n, e.height), Infinity);
			const floor = h.pruned ? Math.min(Number(h.earliestHeight) || 1, lowest) : 1;
			let applied = applyBmeLedger({ entries, records, address: account, chain, floor });
			if (applied.missingTimes.length && endpoints.indexer) {
				/** @type {Map<number, string>} */
				const times = new Map();
				for (const height of applied.missingTimes.slice(0, 200)) {
					const time = await bme.blockTime({ indexer: endpoints.indexer, height });
					if (time) times.set(height, time);
				}
				applied = applyBmeLedger({ entries, records, address: account, chain, floor, times });
			}
			return applied.entries;
		} catch {
			return entries;
		}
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
