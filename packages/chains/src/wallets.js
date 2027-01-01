// Own wallets, read only: which chains there are (GET /chains) and the
// history and balance of one address (POST /<chain>/wallet). The app keeps
// the list of wallets in its sealed store and names chain, address and,
// optionally, its own endpoints on every request; the bridge keeps nothing.
//
// No private key, no mnemonic, no signature: an address is public, and all
// the bridge does is ask a node about it. Bitcoin is read by an account's
// extended public key, which comes with the request (`accountKey`) or from the
// keychain (bitcoin.js). That node (Nym's RPC, Blockscout,
// Alchemy when an Alchemy API key is set up, or the one the person named)
// sees the address and this Mac's IP address – the consent screen says so.
// The Alchemy key stays in the bridge: GET /chains says only whether there
// is one.

import { chainOf, publicChains } from './registry.js';
import { createCosmosClient } from './cosmos.js';
import { createAkashConsoleClient } from './akash-console.js';
import { cleanArrivals } from './akash-arrivals.js';
import { createAkashDeploymentsClient, escrowRefund } from './akash-deployments.js';
import { applyBmeLedger, createAkashBmeClient } from './akash-bme.js';
import { isCosmosAddress, moduleAddress } from './bech32.js';
import { txUrl, unitsToDecimal } from './core.js';
import { createEvmClient } from './evm.js';
import { createBitcoinClient } from './bitcoin.js';
import { createFilecoinClient } from './filecoin.js';
import { createNearClient } from './near-wallet.js';
import { createSolanaClient } from './solana-wallet.js';
import { createHederaClient } from './hedera-wallet.js';
import { checkEndpoint, WalletError } from './http.js';
import { FROM_THE_START, startUnknown } from './history-start.js';

/**
 * @param {object} [options]
 * @param {typeof fetch} [options.fetch]
 * @param {boolean} [options.allowLoopback] endpoints on http://127.0.0.1 (tests only)
 * @param {number} [options.timeoutMs]
 * @param {(ms: number) => Promise<void>} [options.sleep]
 * @param {() => Promise<string | null>} [options.getZpub] the Bitcoin key's entry, with its look-ahead (`parseStoredKey`; the bridge: from its keychain)
 * @param {number} [options.bitcoinPauseMs] between Esplora requests (tests: 0)
 * @param {() => Promise<string | null>} [options.alchemyKey] the Alchemy API key, or null
 * @param {(network: string) => string} [options.alchemyBaseUrl] tests: a fake Alchemy
 * @param {() => Promise<string | null>} [options.heliusKey] a Helius API key for Solana, or null
 * @param {number} [options.solanaIntervalMs] the pause between Solana RPC calls (tests: 0)
 * @param {() => number} [options.now] the time in ms
 */
export function createWalletService({
	fetch: f = fetch,
	allowLoopback = false,
	timeoutMs,
	sleep,
	getZpub = async () => null,
	bitcoinPauseMs,
	alchemyKey = async () => null,
	alchemyBaseUrl,
	heliusKey = async () => null,
	solanaIntervalMs,
	now = Date.now
} = {}) {
	const cosmos = createCosmosClient({ fetch: f, timeoutMs, sleep });
	const indexer = createAkashConsoleClient({ fetch: f, sleep });
	const evm = createEvmClient({
		fetch: f,
		timeoutMs,
		sleep,
		alchemy: { key: alchemyKey, baseUrl: alchemyBaseUrl }
	});
	const filecoin = createFilecoinClient({ fetch: f, timeoutMs, sleep });
	const near = createNearClient({ fetch: f, timeoutMs });
	const solana = createSolanaClient({
		fetch: f,
		timeoutMs,
		sleep,
		heliusKey,
		intervalMs: solanaIntervalMs
	});
	const hedera = createHederaClient({ fetch: f, sleep });
	const deployments = createAkashDeploymentsClient({ fetch: f, timeoutMs, sleep });
	const bme = createAkashBmeClient({ fetch: f, timeoutMs, sleep });

	/**
	 * What Akash's state still tells of a wallet's history where its
	 * transactions do not (akash-bme.js, akash-deployments.js `escrowRefund`):
	 * what the BME module minted, paid back or paid out in a block's end, and
	 * what a closed deployment's escrow paid back. `unread`: the transactions
	 * the indexer has no amount for, each with the kinds it lacks; those the
	 * state answers are taken off the count.
	 *
	 * @param {object} p
	 * @param {import('./cosmos-chains.js').CosmosChain} p.chain
	 * @param {string} p.address
	 * @param {Record<string, string>} p.endpoints
	 * @param {any} p.result
	 * @param {{ hash: string, height: number, time: string, kinds: string[], closes: { dseq: string, message: number }[] }[] | null} p.unread
	 *   null: the indexer was not read
	 */
	async function akashState({ chain, address, endpoints, result, unread }) {
		const history = /** @type {any} */ (result.history);
		const native = chain.denoms[chain.nativeDenom];
		/** @type {import('./cosmos.js').WalletEntry[]} */
		let entries = result.entries;
		/** @type {Record<string, unknown>} */
		const state = {};
		let bmeRead = false;
		try {
			const records = await bme.ledger({ rest: endpoints.rest, address });
			// Below the node's window nothing is booked unless the indexer gave it.
			const floor =
				history.pruned && history.completedBy !== 'indexer'
					? Math.max(Number(history.earliestHeight) || 1, 1)
					: 1;
			let applied = applyBmeLedger({ entries, records, address, chain, floor });
			if (applied.missingTimes.length && endpoints.indexer) {
				/** @type {Map<number, string>} */
				const times = new Map();
				for (const height of applied.missingTimes.slice(0, 200)) {
					const time = await bme.blockTime({ indexer: endpoints.indexer, height });
					if (time) times.set(height, time);
				}
				applied = applyBmeLedger({ entries, records, address, chain, floor, times });
			}
			entries = applied.entries;
			bmeRead = applied.missingTimes.length === 0;
			state.bme = { ...applied.stats, unread: applied.missingTimes.length };
		} catch (/** @type {any} */ error) {
			state.bmeError = String(error?.code ?? 'WALLET_BME');
		}

		/** @type {Set<string>} closing transactions whose escrow refund the state told */
		const refunded = new Set();
		const closing = (unread ?? []).filter((t) => t.closes.length && t.time);
		if (closing.length) {
			try {
				const escrows = await deployments.escrows({ address, rest: endpoints.rest });
				const units = (/** @type {string} */ amount) => {
					const m = /^-?(\d+)(?:\.(\d+))?$/.exec(amount);
					return m
						? BigInt(m[1] + (m[2] ?? '').slice(0, native.decimals).padEnd(native.decimals, '0'))
						: 0n;
				};
				let found = 0;
				for (const t of closing) {
					let all = true;
					for (const c of t.closes) {
						const escrow = escrows.get(c.dseq);
						const deposited = entries
							.filter(
								(e) => e.deployment === c.dseq && e.type === 'sent' && e.asset === native.symbol
							)
							.reduce((n, e) => n + units(e.amount), 0n);
						const refund = escrow
							? escrowRefund({
									escrow,
									owner: address,
									denom: chain.nativeDenom,
									deposited,
									closeHeight: t.height
								})
							: null;
						if (refund === null) {
							all = false;
							continue;
						}
						if (refund === 0n) continue;
						found++;
						// The id the indexer's reading gives a message's movement, so a later
						// read of the same transaction from a node's events keeps it
						// (wallet-sync.js reconcileSourceIds: transaction, kind, quantity).
						entries = [
							...entries,
							{
								id: `${t.hash}:c${c.message}.0:${native.symbol}`,
								hash: t.hash,
								height: t.height,
								time: t.time,
								date: t.time.slice(0, 10),
								type: 'received',
								kind: 'transfer',
								asset: native.symbol,
								amount: unitsToDecimal(refund, native.decimals),
								decimals: native.decimals,
								counterparty: moduleAddress(chain.bech32Prefix, 'escrow'),
								counterpartyLabel: 'Akash-Escrow (Deployment)',
								deployment: c.dseq,
								memo: '',
								success: true,
								explorerUrl: txUrl(chain.explorer, t.hash)
							}
						];
					}
					if (all) refunded.add(t.hash);
				}
				state.escrowRefunds = found;
			} catch (/** @type {any} */ error) {
				state.escrowError = String(error?.code ?? 'WALLET_ESCROW');
			}
		}

		// What is still without its amount, by kind.
		/** @type {Record<string, number>} */
		const unknownKinds = {};
		let unknownAmounts = 0;
		for (const t of unread ?? []) {
			const open = t.kinds.filter((k) =>
				k === 'bme' ? !bmeRead : k === 'escrow' ? !refunded.has(t.hash) : true
			);
			if (!open.length) continue;
			unknownAmounts++;
			for (const k of open) unknownKinds[k] = (unknownKinds[k] ?? 0) + 1;
		}
		return {
			...result,
			entries: [...entries].sort((a, b) => a.height - b.height),
			history: {
				...history,
				...(unread
					? {
							start: unknownAmounts ? startUnknown('unknown-amounts') : FROM_THE_START,
							unknownAmounts,
							unknownKinds
						}
					: {}),
				...state
			}
		};
	}
	const bitcoin = createBitcoinClient({
		fetch: f,
		getZpub,
		timeoutMs,
		sleep,
		pauseMs: bitcoinPauseMs
	});

	/**
	 * The endpoints a request asks for, each checked, or the chain's defaults.
	 *
	 * @param {import('./registry.js').Chain} chain
	 * @param {any} request
	 */
	function endpointsOf(chain, request) {
		const given = /** @type {Record<string, unknown>} */ (
			request?.endpoints && typeof request.endpoints === 'object' ? request.endpoints : {}
		);
		/** @type {Record<string, string>} */
		const endpoints = {};
		let ownEndpoint = false;
		for (const [name, fallback] of Object.entries(chain.endpoints)) {
			const value = given[name];
			if (value === undefined || value === null || value === '') {
				endpoints[name] = fallback;
				continue;
			}
			const checked = checkEndpoint(value, { allowLoopback });
			if (!checked) {
				throw new WalletError(
					`the ${name.toUpperCase()} endpoint must be an https:// URL without user, query or fragment`,
					'WALLET_ENDPOINT',
					400
				);
			}
			endpoints[name] = checked;
			ownEndpoint = true;
		}
		return { endpoints, ownEndpoint };
	}

	return {
		chains: publicChains,
		/** The fingerprint of the Bitcoin key in the keychain, or null. */
		bitcoinKey: () => bitcoin.fingerprint(),
		/** Whether an Alchemy key is set up; never the key. */
		alchemy: async () => Boolean(await alchemyKey().catch(() => null)),
		/** Whether a Helius key is set up (Solana is then read there); never the key. */
		helius: async () => Boolean(await heliusKey().catch(() => null)),
		/** @param {string} id */
		has: (id) => Boolean(chainOf(id)),

		/**
		 * @param {{ chain?: unknown, address?: unknown, endpoints?: unknown, hashes?: unknown, arrivals?: unknown, accountKey?: unknown }} request
		 *   `accountKey`: Bitcoin only, the wallet's own account key `{ key, type?, lookAhead? }`;
		 *   without it the key is `getZpub`'s. Used for this read, never kept or answered.
		 *   `hashes`: transactions another source names for this wallet (an exchange's
		 *   withdrawal), read from the indexer where the address's own reading lacks them.
		 *   `arrivals`: swaps sent from other chains to this wallet whose arrival is not
		 *   booked, `[{ sentAt, minAmount }]`; looked for in the indexer's blocks
		 *   (akash-arrivals.js), the outcome of each in `history.arrivals`, in their order
		 */
		async sync(request) {
			const chain = chainOf(String(request?.chain ?? ''));
			if (!chain) throw new WalletError('unknown chain', 'WALLET_CHAIN', 400);
			if (chain.kind === 'monero') {
				throw new WalletError(
					"Monero cannot be read by an address: import the wallet's export in the app",
					'WALLET_IMPORT_ONLY',
					400
				);
			}
			const address = typeof request?.address === 'string' ? request.address.trim() : '';
			if (request?.accountKey != null && chain.kind !== 'bitcoin') {
				throw new WalletError('an account key is for Bitcoin only', 'WALLET_KEY_INVALID', 400);
			}
			const { endpoints, ownEndpoint } = endpointsOf(chain, request);
			let result =
				chain.kind === 'hedera'
					? await hedera.history({
							chain,
							address,
							endpoints: /** @type {{ api: string }} */ (endpoints)
						})
					: chain.kind === 'solana'
						? await solana.history({
								chain,
								address,
								endpoints: /** @type {{ rpc: string }} */ (endpoints),
								ownEndpoint
							})
						: chain.kind === 'near'
							? await near.history({
									chain,
									address,
									endpoints: /** @type {{ api: string, rpc: string }} */ (endpoints)
								})
							: chain.kind === 'filecoin'
								? await filecoin.history({
										chain,
										address,
										endpoints: /** @type {{ api: string }} */ (endpoints)
									})
								: chain.kind === 'bitcoin'
									? await bitcoin.history({
											chain,
											address,
											endpoints: /** @type {{ api: string }} */ (endpoints),
											accountKey: request?.accountKey
										})
									: chain.kind === 'cosmos'
										? await cosmos.history({
												chain,
												address,
												endpoints: /** @type {{ rpc: string, rest: string }} */ (endpoints)
											})
										: await evm.history({
												chain,
												address,
												endpoints: /** @type {{ api: string }} */ (endpoints),
												ownEndpoint
											});
			// A pruned node: what it no longer knows, from the chain's indexer. If
			// that fails, the sync keeps what the node gave and says the history
			// is short, as without an indexer.
			/** @type {Parameters<typeof akashState>[0]['unread']} what the indexer has no amount for, still unread */
			let unread = null;
			if (chain.kind === 'cosmos' && endpoints.indexer && 'history' in result) {
				const history = /** @type {any} */ (result.history);
				if (history.pruned) {
					try {
						const older = await indexer.history({
							chain,
							address,
							indexer: endpoints.indexer,
							beforeHeight: history.earliestHeight
						});
						let olderEntries = older.entries;
						let unknownAmounts = older.unknownAmounts;
						let unknownAssets = older.unknownAssets;
						/** @type {{ hash: string, height: number, validator: string, completionTime?: string, time?: string }[]} */
						let unbondings = older.unbondings;
						unread = older.withoutAmounts;
						/** @type {Record<string, unknown>} */
						const archive = {};
						// What the indexer has no amount for, from an archive node's blocks
						// (#1029): in place of what the indexer read of the same transaction.
						if (endpoints.archive && older.withoutAmounts.length) {
							try {
								const got = await cosmos.archived({
									chain,
									address,
									rpc: endpoints.archive,
									txs: older.withoutAmounts
								});
								olderEntries = [
									...olderEntries.filter((e) => !got.read.has(e.hash)),
									...got.entries
								].sort((a, b) => a.height - b.height);
								unknownAmounts -= got.read.size;
								unread = older.withoutAmounts.filter((t) => !got.read.has(t.hash));
								unknownAssets += got.unknownAssets;
								unbondings = [
									...unbondings.filter((u) => !got.read.has(u.hash)),
									...got.unbondings
								];
								archive.archiveRead = got.read.size;
							} catch (/** @type {any} */ error) {
								archive.archiveError = String(error?.code ?? 'WALLET_ARCHIVE');
							}
						}
						// The tokens those undelegations gave back: from the archive node,
						// else from the node, whose window may still hold the block they ended in.
						const returned = await cosmos.unbondingReturns({
							chain,
							address,
							rpc: endpoints.archive || endpoints.rpc,
							rest: endpoints.rest,
							floor: endpoints.archive && !archive.archiveError ? 1 : history.earliestHeight,
							unbondings
						});
						const ids = new Set(result.entries.map((e) => e.id));
						const returns = returned.entries.filter((e) => !ids.has(e.id));
						const before = history.unbonding ?? { returned: 0, pending: 0, unread: 0 };
						result = {
							...result,
							entries: [...olderEntries, ...result.entries, ...returns].sort(
								(a, b) => a.height - b.height
							),
							transactions: result.transactions + older.transactions,
							unknownAssets: result.unknownAssets + unknownAssets,
							history: {
								...history,
								completedBy: 'indexer',
								// The indexer's list read to its end; a transaction it has no
								// amount for may be an asset's first.
								start: unknownAmounts ? startUnknown('unknown-amounts') : FROM_THE_START,
								unknownAmounts,
								indexerFrom: older.earliestTime,
								...archive,
								unbonding: {
									returned: before.returned + returns.length,
									pending: before.pending + returned.pending,
									unread: before.unread + returned.unread
								}
							}
						};
					} catch (/** @type {any} */ error) {
						unread = null;
						result = {
							...result,
							history: { ...history, indexerError: String(error?.code ?? 'WALLET_INDEXER') }
						};
					}
				}
			}
			// Akash: what the chain's state still tells where the transactions do not.
			if (chain.kind === 'cosmos' && chain.bme && 'history' in result) {
				result = await akashState({ chain, address, endpoints, result, unread });
			}
			// Transactions another source names for this wallet (an exchange's
			// withdrawal hash, #303): asked of the indexer where the address's
			// own reading has none of them – its listing can leave one out.
			const hashes = Array.isArray(request?.hashes)
				? [
						...new Set(
							request.hashes
								.map((/** @type {unknown} */ h) => String(h ?? '').toUpperCase())
								.filter((/** @type {string} */ h) => /^[0-9A-F]{64}$/.test(h))
						)
					].slice(0, 100)
				: [];
			if (chain.kind === 'cosmos' && endpoints.indexer && hashes.length) {
				const known = new Set(result.entries.map((e) => String(e.hash).toUpperCase()));
				const missing = hashes.filter((h) => !known.has(h));
				if (missing.length) {
					const named = await indexer.byHashes({
						chain,
						address,
						indexer: endpoints.indexer,
						hashes: missing
					});
					result = {
						...result,
						entries: [...named.entries, ...result.entries].sort((a, b) => a.height - b.height),
						transactions: result.transactions + named.found,
						history: { .../** @type {any} */ (result.history ?? {}), byHash: named.found }
					};
				}
			}
			// The arrivals of swaps across chains that no listing names. Only the
			// chain with this indexer, and only when its history could be read there.
			if (
				chain.kind === 'cosmos' &&
				endpoints.indexer &&
				Array.isArray(request?.arrivals) &&
				request.arrivals.length
			) {
				const history = /** @type {any} */ (result.history ?? {});
				const ms = Date.parse(history.earliestTime ?? '');
				if (history.indexerError || (history.pruned && Number.isNaN(ms))) {
					result = {
						...result,
						history: {
							...history,
							arrivals: cleanArrivals(request.arrivals).map((a) => ({
								status: a ? 'unread' : 'invalid'
							}))
						}
					};
				} else {
					const got = await indexer.arrivals({
						chain,
						address,
						indexer: endpoints.indexer,
						arrivals: request.arrivals,
						entries: result.entries,
						named: new Set(hashes),
						anchor: history.pruned ? { height: history.earliestHeight, ms } : null,
						now: now()
					});
					result = {
						...result,
						entries: [...got.entries, ...result.entries].sort((a, b) => a.height - b.height),
						transactions: result.transactions + got.found,
						history: { ...history, arrivals: got.results }
					};
				}
			}
			// A packet two relayers delivered, each transaction from another source.
			if (chain.kind === 'cosmos' && endpoints.indexer) {
				result = {
					...result,
					entries: await indexer.once({ indexer: endpoints.indexer, entries: result.entries })
				};
			}
			return { chain: chain.id, endpoints, ...result };
		},

		/**
		 * An Akash wallet's deployments with what each cost (#305), for the
		 * monthly usage statement.
		 *
		 * @param {{ address?: unknown, endpoints?: unknown }} request
		 */
		async akashDeployments(request) {
			const chain = chainOf('akash');
			if (!chain || chain.kind !== 'cosmos') throw new WalletError('no Akash', 'WALLET_CHAIN', 400);
			const address = typeof request?.address === 'string' ? request.address.trim() : '';
			if (!isCosmosAddress(address, chain.bech32Prefix)) {
				throw new WalletError('not an Akash address', 'WALLET_ADDRESS', 400);
			}
			const { endpoints } = endpointsOf(chain, request);
			return {
				deployments: await deployments.deployments({
					address,
					rest: endpoints.rest,
					indexer: endpoints.indexer
				}),
				actBalance: await deployments.actBalance({ address, rest: endpoints.rest })
			};
		}
	};
}
