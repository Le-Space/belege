// SPDX-License-Identifier: AGPL-3.0-or-later
// A Cosmos chain as ledger entries, for an Eigenbeleg or a Kontoauszug: what
// akash.js and nyx.js share. The reading is cosmos.js (the node's
// `tx_search`, REST for the balance); this file turns its WalletEntry records
// into LedgerEntry records – the fee goes to the network and is an entry of
// its own, a failed transaction still pays it – and cuts out the period. A
// chain adds what it reads differently: its own kinds (Akash's escrow), the
// assets that have a market price, older history from elsewhere.

import { derivedStatement, fromWalletEntry, sortEntries } from '@le-space/ledger';
import { createCosmosClient } from './cosmos.js';
import { isCosmosAddress } from './bech32.js';

/**
 * @typedef {import('@le-space/ledger/wallet-entry').WalletEntry} WalletEntry
 * @typedef {import('./cosmos-chains.js').CosmosChain} CosmosChain
 * @typedef {import('@le-space/ledger').EntryKind} EntryKind
 */

/**
 * The kind a document books, for what every Cosmos chain has: fee, IBC,
 * swap, reward, stake, else a transfer.
 *
 * @param {WalletEntry} e
 * @returns {EntryKind}
 */
export function cosmosKind(e) {
	if (e.type === 'fee') return 'fee';
	if (e.kind === 'ibc') return 'transfer';
	if (e.kind === 'swap') return 'swap';
	if (e.kind === 'reward' || e.kind === 'stake') return e.kind;
	return 'transfer';
}

/**
 * @param {object} o
 * @param {CosmosChain} o.chain
 * @param {Record<string, string>} o.priceAs asset → the market price it is booked at; an asset
 *   not named here has none (`priceAs: ''`), and the document says "no rate" instead of inventing one
 * @param {string} o.networkLabel who a fee goes to
 * @param {(e: WalletEntry) => EntryKind} [o.kind] the chain's own kinds; `cosmosKind` otherwise
 * @param {(p: { chain: CosmosChain, account: string, from: string, fetch: typeof fetch,
 *   endpoints: Record<string, string>, result: any }) => Promise<WalletEntry[]>} [o.older]
 *   what the pruned node no longer has, from elsewhere (Akash: its Console indexer)
 * @param {(p: { chain: CosmosChain, account: string, fetch: typeof fetch, endpoints: Record<string, string>,
 *   result: any, entries: WalletEntry[] }) => Promise<WalletEntry[]>} [o.refine]
 *   the entries of both, read better from elsewhere (Akash: what its burn-mint module did in a block's end)
 * @param {boolean} [o.fullNode] when the node is pruned and the period begins before its oldest
 *   block, read again from a node with the whole chain – `endpoints.fullRpc`/`fullRest`, else the
 *   chain's first alternatives (Nyx: Nodes Guru) – and fail if that one is pruned too, rather than
 *   give a period that looks empty
 */
export function cosmosLedger({
	chain,
	priceAs,
	networkLabel,
	kind = cosmosKind,
	older,
	refine,
	fullNode = false
}) {
	/**
	 * A WalletEntry → the ledger entry a document books.
	 *
	 * @param {WalletEntry} e
	 * @param {{ chain: CosmosChain, account: string }} c
	 */
	function toLedger(e, { chain: c, account }) {
		const fee = e.type === 'fee';
		return fromWalletEntry(
			e,
			{
				chain: c.id,
				network: 'mainnet',
				account,
				priceAs: priceAs[String(e.asset)] ?? ''
			},
			{
				kind: kind(e),
				counterparty: fee ? c.id : String(e.counterparty ?? ''),
				counterpartyLabel: fee ? networkLabel : String(e.counterpartyLabel ?? ''),
				memo: String(e.memo ?? ''),
				// A failed transaction still pays its fee: the fee is a real payment.
				success: fee ? true : e.success !== false
			}
		);
	}

	/**
	 * @param {object} p
	 * @param {string} p.account bech32 address
	 * @param {string} [p.network] mainnet only
	 * @param {string} p.from YYYY-MM-DD
	 * @param {string} p.to YYYY-MM-DD
	 * @param {typeof fetch} [p.fetch]
	 * @param {Record<string, string>} [p.endpoints] instead of the chain's own, e.g. behind a CORS proxy in a browser
	 */
	async function history({ account, from, fetch = globalThis.fetch, endpoints: own }) {
		if (!isCosmosAddress(account, chain.bech32Prefix))
			throw new Error(`not a valid ${chain.name} address`);
		/** @type {{ rpc: string, rest: string } & Record<string, string>} */
		const endpoints = { ...chain.endpoints, ...own };
		const node = createCosmosClient({ fetch });
		/** @param {any} h */
		const misses = (h) => h.pruned && h.earliestTime && h.earliestTime > `${from}T00:00:00`;
		let result = await node.history({ chain, address: account, endpoints });
		if (fullNode && misses(result.history)) {
			const full = {
				...endpoints,
				rpc: endpoints.fullRpc ?? chain.alternatives.rpc[0],
				rest: endpoints.fullRest ?? chain.alternatives.rest[0]
			};
			if (full.rpc && full.rpc !== endpoints.rpc)
				result = await node.history({ chain, address: account, endpoints: full });
			if (misses(result.history))
				throw new Error(
					`the ${chain.name} node keeps blocks only from ${String(result.history.earliestTime).slice(0, 10)}; ` +
						`the period begins earlier – name a node with the whole chain`
				);
		}
		const before = older ? await older({ chain, account, from, fetch, endpoints, result }) : [];
		const merged = [...before, ...result.entries];
		const entries = refine
			? await refine({ chain, account, fetch, endpoints, result, entries: merged })
			: merged;
		return {
			all: sortEntries(entries.map((e) => toLedger(e, { chain, account }))),
			balances: result.balances
		};
	}

	/** Ledger entries for an account and period. @param {Parameters<typeof history>[0]} p */
	async function read(p) {
		const { all } = await history(p);
		return all.filter((e) => e.date >= p.from && e.date <= p.to);
	}

	/**
	 * For a Kontoauszug: the bookings of the period, and the balances before
	 * and after it, derived from today's balance less every movement since.
	 * (Pruned nodes keep no old balances.) What the reader cannot see –
	 * vesting, an unbonding whose end the node no longer has – shifts the
	 * derived balances; the statement says how they were made.
	 *
	 * @param {Parameters<typeof history>[0]} p
	 */
	async function statement(p) {
		const { all, balances } = await history(p);
		// The bank REST leaves a zero balance out: an asset the account moved and holds none of today is at zero
		// now, and its balances before and after the period are derived from that (eigenbeleg-agent#64). Without
		// it, an emptied wallet's statement had no opening or closing balance at all, and nothing said so.
		const held = new Set(balances.map((/** @type {{ asset: string }} */ b) => b.asset));
		const emptied = [...new Set(all.map((e) => e.asset))]
			.filter((asset) => !held.has(asset))
			.map((asset) => ({ asset, amount: '0' }));
		return derivedStatement(all, [...balances, ...emptied], p.from, p.to);
	}

	/** The public node must answer for the chain's own id. @param {{ fetch?: typeof fetch, endpoints?: { rpc?: string } }} [o] */
	async function probe({ fetch = globalThis.fetch, endpoints } = {}) {
		const rpc = endpoints?.rpc ?? chain.endpoints.rpc;
		const res = await fetch(`${rpc}/status`);
		if (!res.ok) throw new Error(`${chain.name} RPC answered ${res.status}`);
		const body = await res.json();
		if (body?.result?.node_info?.network !== chain.chainId)
			throw new Error(`the ${chain.name} RPC belongs to another chain`);
		return {
			sample: `${rpc} status`,
			entries: Number(body.result.sync_info?.latest_block_height ?? 0) > 0 ? 1 : 0
		};
	}

	/** @param {string} a */
	const isAddress = (a) => isCosmosAddress(a, chain.bech32Prefix);

	return { toLedger, read, statement, probe, isAddress };
}
