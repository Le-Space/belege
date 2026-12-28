// SPDX-License-Identifier: AGPL-3.0-or-later
// An own Solana wallet for Belege's wallet service: the Solana reader
// (solana.js) read from the start, its ledger entries handed out as
// WalletEntry records, its balances now.
//
// The endpoint: the registry's public RPC, the wallet's own (an https URL
// without a query), or – when neither is set and the bridge has a Helius key
// in its keychain – Helius. The key is put into the URL of those requests
// only; errors name the host.
//
// Booked: SOL, and the mints listed for the chain (EURC, USDC). Wrapped SOL
// is booked as the SOL it is, and its balance counts to SOL's (as wNEAR on
// NEAR). A mint outside the list that the wallet sent itself is
// booked by its contract under the first eight characters of its address
// (`listed: false`, no value); any other is counted and left out.

import { heliusRpc, readSolanaWallet, WRAPPED_SOL } from './solana.js';
import { sum } from '@le-space/ledger';
import { addressUrl, hostOf, WalletError } from './core.js';
import { startUnknown } from './history-start.js';

/** Before Solana's mainnet beta began (March 2020). */
const FROM = '2020-03-01';

/** An unlisted mint's name in the books: its address's start. @param {string} mint */
export const mintSymbol = (mint) => mint.slice(0, 8);

/**
 * @param {object} options
 * @param {typeof fetch} options.fetch
 * @param {number} [options.timeoutMs]
 * @param {(ms: number) => Promise<void>} [options.sleep]
 * @param {() => Promise<string | null>} [options.heliusKey] the bridge's Helius key, or null
 * @param {number} [options.intervalMs] the pause between calls (tests: 0)
 */
export function createSolanaClient({
	fetch: f,
	timeoutMs = 30_000,
	sleep,
	heliusKey = async () => null,
	intervalMs
}) {
	/** One request, with a timeout and no redirect followed. @type {typeof fetch} */
	const timed = (url, init = {}) =>
		f(url, { ...init, signal: AbortSignal.timeout(timeoutMs), redirect: 'error' });

	return {
		/**
		 * @param {{ chain: import('./registry.js').SolanaChain, address: string, endpoints: { rpc: string }, ownEndpoint?: boolean }} params
		 */
		async history({ chain, address, endpoints, ownEndpoint = false }) {
			const key = ownEndpoint ? null : await heliusKey().catch(() => null);
			const rpc = key ? heliusRpc(key, 'mainnet') : endpoints.rpc;
			const read = await readSolanaWallet({
				account: address,
				network: 'mainnet',
				from: FROM,
				fetch: timed,
				sleep,
				...(intervalMs !== undefined ? { intervalMs } : {}),
				endpoints: { rpc, explorer: chain.explorer.tx }
			}).catch((/** @type {any} */ error) => {
				throw error instanceof WalletError
					? error
					: new WalletError(`${hostOf(rpc)} could not be read`, 'WALLET_NODE');
			});

			/** @type {import('@le-space/ledger/wallet-entry').WalletEntry[]} */
			const entries = [];
			const prefix = `solana:${read.account}:`;
			for (const e of read.entries) {
				const wrapped = e.contract === WRAPPED_SOL;
				const listed =
					e.contract === 'native' || wrapped || Object.hasOwn(chain.tokens, e.contract);
				entries.push({
					id: e.id.slice(prefix.length),
					hash: e.hash,
					height: e.height,
					time: e.time,
					date: e.date,
					type: e.type,
					kind: e.kind === 'fee' ? 'fee' : 'transfer',
					asset: wrapped ? chain.native.symbol : listed ? e.asset : mintSymbol(e.contract),
					amount: e.amount,
					decimals: e.decimals,
					counterparty: e.type === 'fee' ? '' : e.counterparty,
					counterpartyLabel: e.counterpartyLabel,
					memo: e.memo,
					success: e.success,
					explorerUrl: e.explorerUrl,
					...(listed ? {} : { contract: e.contract, listed: false })
				});
			}
			entries.sort((x, y) =>
				x.height === y.height ? (x.id < y.id ? -1 : 1) : x.height - y.height
			);
			const native = chain.native.symbol;
			const wsol = read.balances.find((b) => b.asset === 'wSOL');
			/** @type {{ asset: string, amount: string, decimals: number, contract?: string, listed?: false }[]} */
			const balances = [];
			for (const b of read.balances) {
				if (b.asset === 'wSOL') continue;
				if (b.asset === native)
					balances.push({
						asset: native,
						amount: wsol ? sum([b.amount, wsol.amount]) : b.amount,
						decimals: b.decimals
					});
				else if (Object.values(chain.tokens).some((t) => t.symbol === b.asset))
					balances.push({ asset: b.asset, amount: b.amount, decimals: b.decimals });
				else
					balances.push({
						asset: mintSymbol(b.asset),
						amount: b.amount,
						decimals: b.decimals,
						contract: b.asset,
						listed: false
					});
			}
			return {
				entries,
				balances,
				transactions: new Set(entries.map((e) => e.hash)).size,
				unknownAssets: Object.keys(read.unlisted).length,
				superseded: [],
				history: {
					earliestHeight: 0,
					earliestTime: null,
					pruned: false,
					// Whether the node keeps the whole history is not asked, and a token
					// account closed before the read is not seen.
					start: startUnknown('node-history')
				},
				addressUrl: addressUrl(chain.explorer, read.account)
			};
		}
	};
}
