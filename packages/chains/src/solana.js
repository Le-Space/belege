// SPDX-License-Identifier: AGPL-3.0-or-later
// One own Solana wallet, read only: what it paid, what it received and what
// the network charged, in SOL and in SPL tokens (EURC, USDC, …), as ledger
// entries for an Eigenbeleg or a Kontoauszug.
//
// The history comes from a Solana RPC node's JSON-RPC (the public one of the
// network by default, or the caller's own, e.g. one with a key), `fetch`
// handed in:
//   getBalance                     the wallet's SOL now
//   getTokenAccountsByOwner        its token accounts now (Token and Token-2022
//                                  program), with mint, amount and decimals
//   getSignaturesForAddress        the transactions of an address, newest first,
//                                  1000 a page, paged with `before`
//   getTransaction                 one transaction, `jsonParsed`, versioned ones too
// That node sees the addresses asked and the caller's IP address.
//
// Which transactions: those of the wallet's address AND those of its token
// accounts of the mints booked (listed, named, or sent by the wallet – a send
// needs the wallet's signature, so its own transactions show them). A
// transfer into an existing token account names that account, not its
// owner – reading the wallet's address alone misses most tokens received. The
// token accounts of a mint never sent (airdrops, spam) are not read: their
// movements outside the wallet's own transactions are not counted in
// `unlisted` either. A token account that was closed before the read is not
// found by its owner any more; what moved through it is missing (named in
// docs/crypto.md).
//
// A transaction becomes entries, seen from the wallet:
//   - the fee (`meta.fee`, base fee and priority fee) when the wallet paid it
//     (it is the first account, the fee payer): an entry of its own, kind
//     `fee`, `<signature>:fee`, also for a failed transaction;
//   - the SOL it moved besides the fee: post − pre balance of the wallet, the
//     fee added back. Rent the wallet put into a token account it opened is an
//     entry of its own (`:rent`, sent to that account), and so is rent that
//     came back when one was closed;
//   - each token: post − pre of the token balances whose owner is the wallet,
//     summed by mint. A listed mint (TOKENS, by its address – anyone can name
//     a token "USDC") is booked under its symbol. Any other mint is booked by
//     its address, without a value, once the wallet sent it itself or the
//     caller names it (`tokens`), as on EVM chains (#93); the rest – an
//     airdrop never touched, spam – is counted and left out.
// Wrapped SOL is its own asset (wSOL), priced as SOL. NFTs (0 decimals,
// amount 1) are tokens like any other and stay out unless named. The inside
// of a swap or a program call is not read beyond the balances it changed.
//
// Amounts are exact: lamports and token units come as JSON numbers up to
// 2^53 (9 million SOL) or as strings (`uiTokenAmount.amount`).

import { base58 } from '@scure/base';
import { derivedStatement, entry, fromUnits, sortEntries } from '@le-space/ledger';

import { createJsonFetcher, WalletError } from './http.js';

export const NETWORKS = {
	mainnet: {
		rpc: 'https://api.mainnet-beta.solana.com',
		explorer: 'https://explorer.solana.com/tx/{tx}'
	},
	devnet: {
		rpc: 'https://api.devnet.solana.com',
		explorer: 'https://explorer.solana.com/tx/{tx}?cluster=devnet'
	}
};

/** SOL's smallest unit is the lamport: 10^-9. */
export const SOL_DECIMALS = 9;
/** Who receives a fee: the validators and the burn; no one issues an invoice. */
export const NETWORK_COUNTERPARTY = { address: 'solana', label: 'Solana-Netzwerk' };

// Program ids asked from mainnet on 2026-12-08 (the owner of a mint of each).
export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
export const WRAPPED_SOL = 'So11111111111111111111111111111111111111112';

/**
 * Mints with a trusted market price, by mint address. EURC and USDC: Circle's
 * mints; asked on 2026-12-08 from the network's RPC (owner the Token program,
 * 6 decimals) and, for mainnet, matched against CoinGecko's `euro-coin` and
 * `usd-coin` (platform `solana`).
 */
export const TOKENS =
	/** @type {Record<string, Record<string, { symbol: string, priceAs: string, decimals: number }>>} */ ({
		mainnet: {
			HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr: {
				symbol: 'EURC',
				priceAs: 'EURC',
				decimals: 6
			},
			EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: {
				symbol: 'USDC',
				priceAs: 'USDC',
				decimals: 6
			},
			[WRAPPED_SOL]: { symbol: 'wSOL', priceAs: 'SOL', decimals: 9 }
		},
		devnet: {
			HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr: {
				symbol: 'EURC',
				priceAs: 'EURC',
				decimals: 6
			},
			'4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU': {
				symbol: 'USDC',
				priceAs: 'USDC',
				decimals: 6
			},
			[WRAPPED_SOL]: { symbol: 'wSOL', priceAs: 'SOL', decimals: 9 }
		}
	});

const PAGE = 1000;
/**
 * The newest transaction version this reader maps. Version 1 is on mainnet
 * (seen on 2026-12-08); its `jsonParsed` form names the same account keys,
 * balances and token balances as version 0.
 */
export const MAX_TX_VERSION = 1;
/** 20 000 transactions over all the wallet's addresses: more is no person's wallet. */
const MAX_SIGNATURES = 20_000;
/** The public nodes allow about 40 calls of one method in 10 s from one address. */
const PUBLIC_INTERVAL_MS = 250;
const OWN_INTERVAL_MS = 50;

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** A Solana address: base58 of 32 bytes. @param {unknown} a */
export function isAddress(a) {
	if (typeof a !== 'string' || !BASE58.test(a)) return false;
	try {
		return base58.decode(a).length === 32;
	} catch {
		return false;
	}
}

/** One spelling per address: base58 is case-sensitive, so only trimmed. @param {string} a */
export const canonical = (a) => String(a ?? '').trim();

/**
 * The network's endpoints, with the caller's own in place of any.
 *
 * @param {string} network
 * @param {Partial<{ rpc: string, explorer: string }>} [own]
 */
export function endpointsOf(network, own = {}) {
	const net = NETWORKS[/** @type {keyof typeof NETWORKS} */ (network)];
	if (!net) throw new Error(`unknown network ${network}`);
	return { ...net, ...Object.fromEntries(Object.entries(own).filter(([, v]) => v)) };
}

/** A Helius API key: a UUID. @param {unknown} key */
export const isHeliusKey = (key) =>
	typeof key === 'string' &&
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);

/**
 * The RPC URL of Helius for a key: an endpoint of one's own, without the
 * public node's limits. The key is in the URL – never log the URL.
 *
 * @param {string} key @param {'mainnet' | 'devnet'} [network]
 */
export function heliusRpc(key, network = 'mainnet') {
	if (!isHeliusKey(key)) throw new WalletError('not a Helius API key', 'WALLET_KEY', 400);
	return `https://${network}.helius-rpc.com/?api-key=${encodeURIComponent(key)}`;
}

/** @param {string} template @param {string} tx */
export const txUrl = (template, tx) =>
	template.includes('{tx}') ? template.replace('{tx}', tx) : `${template}${tx}`;

/**
 * @typedef {object} ReadOptions
 * @property {string} account the wallet's address
 * @property {'mainnet' | 'devnet'} [network]
 * @property {string} from YYYY-MM-DD
 * @property {string} to YYYY-MM-DD
 * @property {typeof fetch} [fetch]
 * @property {Partial<{ rpc: string, explorer: string }>} [endpoints] instead of the public node and Solana Explorer
 * @property {string[]} [tokens] mints outside TOKENS to book although the wallet never sent them
 * @property {(ms: number) => Promise<void>} [sleep]
 * @property {number} [intervalMs] the pause between two calls; by default 250 ms on a public node, 50 ms on one's own
 * @property {number} [maxSignatures]
 */

/** @param {string} day YYYY-MM-DD @param {number} [plus] days */
const secondsOf = (day, plus = 0) => {
	const at = Date.parse(`${day}T00:00:00Z`);
	if (Number.isNaN(at)) throw new WalletError(`bad day ${day}`, 'WALLET_PERIOD', 400);
	return Math.floor(at / 1000) + plus * 86400;
};

/**
 * A JSON-RPC client for one node: one call at a time, a pause between calls,
 * HTTP 429 and a node that is behind retried with a pause that grows.
 *
 * @param {{ url: string, fetch: typeof fetch, sleep?: (ms: number) => Promise<void>, intervalMs: number }} o
 */
export function createRpc({ url, fetch: f, sleep, intervalMs }) {
	const wait = sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
	const get = createJsonFetcher({ fetch: f, sleep: wait, retries: 4, timeoutMs: 30_000 });
	const host = new URL(url).host;
	let last = 0;
	let id = 0;
	/** @param {string} method @param {unknown[]} params */
	return async function rpc(method, params) {
		const due = last + intervalMs - Date.now();
		if (due > 0) await wait(due);
		last = Date.now();
		const body = await get(
			url,
			{
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params })
			},
			// Too many requests, or a node behind the cluster: asking again helps.
			{ retryIf: (b) => [429, -32005, -32004, -32014].includes(Number(b?.error?.code)) }
		);
		if (body?.error) {
			const error = /** @type {WalletError & { rpcCode?: number, txVersion?: number }} */ (
				new WalletError(
					`${host} refused ${method} (${Number(body.error.code) || 'error'})`,
					'WALLET_NODE'
				)
			);
			error.rpcCode = Number(body.error.code);
			// -32015: a transaction of a newer version than asked; the node names it.
			const version = /Transaction version \((\d+)\)/.exec(String(body.error.message ?? ''));
			if (version) error.txVersion = Number(version[1]);
			throw error;
		}
		if (!body || !('result' in body))
			throw new WalletError(`${host} answered ${method} without a result`, 'WALLET_NODE');
		return body.result;
	};
}

/**
 * @typedef {object} TokenAccount
 * @property {string} address the token account
 * @property {string} mint
 * @property {string} amount units now
 * @property {number} decimals
 */

/**
 * The wallet, its balances now and its transactions from a day on (up to the
 * day after `until`, when given), as the node answers.
 *
 * @param {Omit<ReadOptions, 'from' | 'to'> & { from: string, until?: string }} p
 */
export async function fetchRaw(p) {
	const network = p.network ?? 'mainnet';
	const account = canonical(p.account);
	if (!isAddress(account)) throw new WalletError('not a Solana address', 'WALLET_ADDRESS', 400);
	const { rpc: url } = endpointsOf(network, p.endpoints);
	const own = url.replace(/\/+$/, '') !== NETWORKS[network].rpc;
	const rpc = createRpc({
		url,
		fetch: p.fetch ?? globalThis.fetch,
		sleep: p.sleep,
		intervalMs: p.intervalMs ?? (own ? OWN_INTERVAL_MS : PUBLIC_INTERVAL_MS)
	});

	const sol = String(
		BigInt((await rpc('getBalance', [account, { commitment: 'confirmed' }]))?.value ?? 0)
	);

	/** @type {TokenAccount[]} */
	const tokenAccounts = [];
	for (const programId of [TOKEN_PROGRAM, TOKEN_2022_PROGRAM]) {
		const res = await rpc('getTokenAccountsByOwner', [
			account,
			{ programId },
			{ encoding: 'jsonParsed', commitment: 'confirmed' }
		]);
		for (const a of Array.isArray(res?.value) ? res.value : []) {
			const info = a?.account?.data?.parsed?.info;
			if (!info?.mint || !isAddress(String(a.pubkey))) continue;
			tokenAccounts.push({
				address: String(a.pubkey),
				mint: String(info.mint),
				amount: String(BigInt(info.tokenAmount?.amount ?? 0)),
				decimals: Number(info.tokenAmount?.decimals ?? 0)
			});
		}
	}

	const fromSec = secondsOf(p.from);
	const untilSec = p.until ? secondsOf(p.until, 1) : Infinity;
	const maxSignatures = p.maxSignatures ?? MAX_SIGNATURES;
	/** @type {Map<string, number>} signature → slot */
	const signatures = new Map();
	/** @param {string} address */
	const signaturesOf = async (address) => {
		let before = '';
		for (;;) {
			const page = await rpc('getSignaturesForAddress', [
				address,
				{ limit: PAGE, commitment: 'confirmed', ...(before ? { before } : {}) }
			]);
			const list = Array.isArray(page) ? page : [];
			let older = false;
			for (const s of list) {
				const time = s?.blockTime;
				// Without a time (very old slots on some nodes): kept, its transaction tells.
				if (typeof time === 'number' && time < fromSec) {
					older = true;
					break;
				}
				if (typeof time === 'number' && time >= untilSec) continue;
				signatures.set(String(s.signature), Number(s.slot ?? 0));
			}
			if (signatures.size > maxSignatures)
				throw new WalletError('more transactions than this reader takes', 'WALLET_TOO_LARGE', 413);
			// A node may cap a page below the limit asked: only an empty page ends the list.
			if (older || !list.length) return;
			before = String(list[list.length - 1].signature);
		}
	};

	/** @type {Map<string, any>} */
	const read = new Map();
	const versions = { max: 0 };
	const fetchNew = async () => {
		for (const signature of signatures.keys()) {
			if (read.has(signature)) continue;
			const tx = await getTransaction(rpc, signature, versions);
			if (!tx?.meta || !tx.transaction)
				throw new WalletError(
					`${new URL(url).host} did not return a transaction of this wallet`,
					'WALLET_NODE'
				);
			read.set(signature, tx);
		}
	};

	// First what the wallet's address is named in: everything it signed, so every token it sent.
	await signaturesOf(account);
	await fetchNew();
	// Then the token accounts of the mints booked: listed, named, or sent by the wallet. A token
	// account of a mint the wallet never sent (an airdrop, spam) is not read.
	const booked = bookedMints([...read.values()], account, TOKENS[network] ?? {}, p.tokens);
	for (const t of tokenAccounts)
		if (Object.hasOwn(TOKENS[network] ?? {}, t.mint) || booked.has(t.mint))
			await signaturesOf(t.address);
	await fetchNew();

	const transactions = [...read.values()]
		.filter(
			(tx) =>
				typeof tx.blockTime !== 'number' || (tx.blockTime >= fromSec && tx.blockTime < untilSec)
		)
		.sort((a, b) => Number(a.slot ?? 0) - Number(b.slot ?? 0));

	return { network, account, sol, tokenAccounts, transactions };
}

/**
 * One transaction, `jsonParsed`. Asked for version 0 first – what every node
 * knows; when the node says the transaction is newer, asked again for that
 * version, up to MAX_TX_VERSION, and from then on for it.
 *
 * @param {(method: string, params: unknown[]) => Promise<any>} rpc
 * @param {string} signature
 * @param {{ max: number }} versions shared by the calls of one read
 */
export async function getTransaction(rpc, signature, versions = { max: 0 }) {
	for (;;) {
		try {
			return await rpc('getTransaction', [
				signature,
				{
					encoding: 'jsonParsed',
					maxSupportedTransactionVersion: versions.max,
					commitment: 'confirmed'
				}
			]);
		} catch (/** @type {any} */ e) {
			const v = e?.rpcCode === -32015 ? Number(e.txVersion) : NaN;
			if (!(v > versions.max)) throw e;
			if (v > MAX_TX_VERSION)
				throw new WalletError(
					`a transaction of version ${v}: this reader maps up to version ${MAX_TX_VERSION}`,
					'WALLET_NODE'
				);
			versions.max = v;
		}
	}
}

/** @param {any} key */
const keyOf = (key) => String(typeof key === 'string' ? key : (key?.pubkey ?? ''));

/** Every parsed instruction of a transaction, the inner ones too. @param {any} tx */
function instructionsOf(tx) {
	const outer = tx?.transaction?.message?.instructions ?? [];
	const inner = (tx?.meta?.innerInstructions ?? []).flatMap(
		(/** @type {any} */ i) => i?.instructions ?? []
	);
	return [...outer, ...inner];
}

/** A memo of the Memo program, if the transaction carries one. @param {any} tx */
function memoOf(tx) {
	for (const i of instructionsOf(tx))
		if (i?.program === 'spl-memo' && typeof i.parsed === 'string') return i.parsed;
	return '';
}

/** What the transaction did, as its top-level instructions name it. @param {any} tx */
function methodOf(tx) {
	const names = (tx?.transaction?.message?.instructions ?? [])
		.map((/** @type {any} */ i) => (i?.parsed?.type ? String(i.parsed.type) : ''))
		.filter((/** @type {string} */ n) => n && !/^(setComputeUnit|requestHeapFrame)/.test(n));
	return [...new Set(names)].join(' ');
}

/**
 * The other side of a movement: among the given deltas with the other sign,
 * the largest.
 *
 * @param {{ who: string, delta: bigint }[]} others @param {boolean} received
 */
function otherSide(others, received) {
	let best = { who: '', size: 0n };
	for (const o of others) {
		if (received ? o.delta >= 0n : o.delta <= 0n) continue;
		const size = o.delta < 0n ? -o.delta : o.delta;
		if (size > best.size) best = { who: o.who, size };
	}
	return best.who;
}

/**
 * The token balances of a transaction by owner and mint: post − pre.
 *
 * @param {any} tx @param {string[]} keys
 * @returns {{ owner: string, mint: string, address: string, delta: bigint, decimals: number }[]}
 */
function tokenDeltas(tx, keys) {
	/** @type {Map<number, { owner: string, mint: string, address: string, delta: bigint, decimals: number }>} */
	const byIndex = new Map();
	for (const [list, sign] of /** @type {const} */ ([
		[tx?.meta?.preTokenBalances, -1n],
		[tx?.meta?.postTokenBalances, 1n]
	]))
		for (const b of list ?? []) {
			const index = Number(b?.accountIndex);
			const row = byIndex.get(index) ?? {
				owner: String(b?.owner ?? ''),
				mint: String(b?.mint ?? ''),
				address: keys[index] ?? '',
				delta: 0n,
				decimals: Number(b?.uiTokenAmount?.decimals ?? 0)
			};
			if (!row.owner && b?.owner) row.owner = String(b.owner);
			row.delta += sign * BigInt(b?.uiTokenAmount?.amount ?? 0);
			byIndex.set(index, row);
		}
	return [...byIndex.values()];
}

/**
 * Rent the wallet moved with token accounts in a transaction: lamports it put
 * into accounts it opened (Associated Token Account program, `create`) and
 * lamports that came back to it from one closed (`closeAccount`).
 *
 * @param {any} tx @param {string[]} keys @param {string} account
 * @returns {{ address: string, delta: bigint }[]} negative: paid in, positive: back
 */
function rentOf(tx, keys, account) {
	const pre = tx.meta.preBalances ?? [];
	const post = tx.meta.postBalances ?? [];
	/** @type {{ address: string, delta: bigint }[]} */
	const out = [];
	for (const i of instructionsOf(tx)) {
		const info = i?.parsed?.info;
		const type = i?.parsed?.type;
		if (!info) continue;
		let address = '';
		let delta = 0n;
		if (
			i.program === 'spl-associated-token-account' &&
			(type === 'create' || type === 'createIdempotent') &&
			info.source === account
		) {
			address = String(info.account ?? '');
			const at = keys.indexOf(address);
			if (at >= 0 && BigInt(pre[at] ?? 0) === 0n) delta = -BigInt(post[at] ?? 0);
		} else if (
			(i.program === 'spl-token' || i.program === 'spl-token-2022') &&
			type === 'closeAccount' &&
			info.destination === account
		) {
			address = String(info.account ?? '');
			const at = keys.indexOf(address);
			if (at >= 0 && BigInt(post[at] ?? 0) === 0n) delta = BigInt(pre[at] ?? 0);
		}
		if (address && delta !== 0n && !out.some((r) => r.address === address))
			out.push({ address, delta });
	}
	return out;
}

/**
 * Which mints outside TOKENS are booked: those the wallet sent itself in the
 * transactions read, and those the caller names.
 *
 * @param {any[]} transactions @param {string} account @param {Record<string, unknown>} listed @param {string[]} named
 */
export function bookedMints(transactions, account, listed, named = []) {
	const out = new Set(named.filter(isAddress));
	for (const tx of transactions) {
		if (tx?.meta?.err) continue;
		const keys = /** @type {string[]} */ ((tx?.transaction?.message?.accountKeys ?? []).map(keyOf));
		for (const t of tokenDeltas(tx, keys))
			if (t.owner === account && t.delta < 0n && !Object.hasOwn(listed, t.mint)) out.add(t.mint);
	}
	return out;
}

/**
 * Node transactions → ledger entries, oldest first.
 *
 * @param {object} p
 * @param {string} p.account the wallet's address
 * @param {'mainnet' | 'devnet'} [p.network]
 * @param {any[]} p.transactions as getTransaction answers, jsonParsed
 * @param {string[]} [p.tokens] mints outside TOKENS to book although the wallet never sent them
 * @param {string} [p.explorer] a URL with `{tx}`
 * @returns {{ entries: import('@le-space/ledger').LedgerEntry[], unlisted: Record<string, number>, booked: string[] }}
 *   `unlisted`: mints left out → the number of their movements
 */
export function mapTransactions({
	account,
	network = 'mainnet',
	transactions,
	tokens = [],
	explorer
}) {
	const template = explorer ?? endpointsOf(network).explorer;
	const listed = TOKENS[network] ?? {};
	const booked = bookedMints(transactions, account, listed, tokens);
	/** @type {Record<string, number>} */
	const unlisted = {};
	/** @type {import('@le-space/ledger').LedgerEntry[]} */
	const out = [];
	const sol = (/** @type {bigint} */ units) => fromUnits(units.toString(), SOL_DECIMALS);

	for (const tx of transactions) {
		const signature = String(tx?.transaction?.signatures?.[0] ?? '');
		if (!signature || !tx.meta) continue;
		const keys = /** @type {string[]} */ ((tx.transaction.message?.accountKeys ?? []).map(keyOf));
		const success = tx.meta.err == null;
		const time = typeof tx.blockTime === 'number' ? tx.blockTime * 1000 : NaN;
		if (Number.isNaN(time)) continue;
		const common = {
			chain: 'solana',
			network,
			account,
			hash: signature,
			height: Number(tx.slot ?? 0),
			time: new Date(time).toISOString(),
			explorerUrl: txUrl(template, signature)
		};
		const memo = memoOf(tx);
		const method = methodOf(tx);
		const pre = tx.meta.preBalances ?? [];
		const post = tx.meta.postBalances ?? [];
		const at = keys.indexOf(account);
		const payer = keys[0] === account;
		const fee = payer ? BigInt(tx.meta.fee ?? 0) : 0n;

		// SOL besides the fee, and of it the rent of token accounts opened or closed.
		let moved = at >= 0 ? BigInt(post[at] ?? 0) - BigInt(pre[at] ?? 0) + fee : 0n;
		const rents = success ? rentOf(tx, keys, account) : [];
		for (const r of rents) moved -= r.delta;
		if (moved !== 0n) {
			const others = keys
				.map((who, i) => ({ who, delta: BigInt(post[i] ?? 0) - BigInt(pre[i] ?? 0) }))
				.filter((o, i) => i !== at && !rents.some((r) => r.address === o.who));
			out.push(
				entry({
					...common,
					id: `solana:${account}:${signature}:sol`,
					type: moved > 0n ? 'received' : 'sent',
					kind: 'transfer',
					asset: 'SOL',
					contract: 'native',
					decimals: SOL_DECIMALS,
					amount: sol(moved),
					counterparty: otherSide(others, moved > 0n),
					counterpartyLabel: '',
					method,
					memo,
					success,
					priceAs: 'SOL'
				})
			);
		}
		for (const r of rents)
			out.push(
				entry({
					...common,
					id: `solana:${account}:${signature}:rent:${r.address}`,
					type: r.delta > 0n ? 'received' : 'sent',
					kind: 'transfer',
					asset: 'SOL',
					contract: 'native',
					decimals: SOL_DECIMALS,
					amount: sol(r.delta),
					counterparty: r.address,
					counterpartyLabel:
						r.delta < 0n
							? 'Rent für ein Token-Konto'
							: 'Rent zurück aus einem geschlossenen Token-Konto',
					method,
					memo,
					success,
					priceAs: 'SOL'
				})
			);

		// Tokens, by mint, of the token accounts the wallet owns.
		const deltas = tokenDeltas(tx, keys);
		/** @type {Map<string, { delta: bigint, decimals: number }>} */
		const own = new Map();
		for (const t of deltas) {
			if (t.owner !== account) continue;
			const row = own.get(t.mint) ?? { delta: 0n, decimals: t.decimals };
			row.delta += t.delta;
			own.set(t.mint, row);
		}
		for (const [mint, { delta, decimals }] of own) {
			if (delta === 0n) continue;
			const known = Object.hasOwn(listed, mint) ? listed[mint] : null;
			if (!known && !booked.has(mint)) {
				unlisted[mint] = (unlisted[mint] ?? 0) + 1;
				continue;
			}
			const places = known ? known.decimals : decimals;
			const others = deltas
				.filter((t) => t.mint === mint && t.owner !== account)
				.map((t) => ({ who: t.owner || t.address, delta: t.delta }));
			out.push(
				entry({
					...common,
					id: `solana:${account}:${signature}:${mint}`,
					type: delta > 0n ? 'received' : 'sent',
					kind: 'transfer',
					// A mint outside the list is named by its address: a token's name is its own claim.
					asset: known ? known.symbol : mint,
					contract: mint,
					decimals: places,
					amount: fromUnits(delta.toString(), places),
					counterparty: otherSide(others, delta > 0n),
					counterpartyLabel: '',
					method,
					memo,
					success,
					priceAs: known ? known.priceAs : '',
					...(known ? {} : { listed: false })
				})
			);
		}

		if (fee > 0n)
			out.push(
				entry({
					...common,
					id: `solana:${account}:${signature}:fee`,
					type: 'fee',
					kind: 'fee',
					asset: 'SOL',
					contract: 'native',
					decimals: SOL_DECIMALS,
					amount: sol(-fee),
					counterparty: NETWORK_COUNTERPARTY.address,
					counterpartyLabel: NETWORK_COUNTERPARTY.label,
					method,
					memo: method,
					// Charged also when the transaction failed.
					success: true,
					priceAs: 'SOL'
				})
			);
	}
	return { entries: sortEntries(out), unlisted, booked: [...booked] };
}

/**
 * Ledger entries for a wallet and period.
 *
 * @param {ReadOptions} p
 */
export async function readSolana(p) {
	const raw = await fetchRaw({ ...p, until: p.to });
	return mapTransactions({
		...raw,
		tokens: p.tokens,
		explorer: p.endpoints?.explorer
	}).entries.filter((e) => e.date >= p.from && e.date <= p.to);
}

/**
 * The balances now, per asset booked: SOL, each listed token the wallet holds
 * or moved, each other mint booked. Summed over all token accounts of a mint.
 *
 * @param {{ network: string, sol: string, tokenAccounts: TokenAccount[] }} raw
 * @param {import('@le-space/ledger').LedgerEntry[]} entries
 * @param {string[]} booked
 */
export function balancesOf(raw, entries, booked) {
	/** @type {Map<string, { amount: bigint, decimals: number }>} */
	const held = new Map();
	for (const t of raw.tokenAccounts) {
		const row = held.get(t.mint) ?? { amount: 0n, decimals: t.decimals };
		row.amount += BigInt(t.amount);
		held.set(t.mint, row);
	}
	const balances = [{ asset: 'SOL', amount: fromUnits(raw.sol, SOL_DECIMALS) }];
	for (const [mint, t] of Object.entries(TOKENS[raw.network] ?? {}))
		if (held.has(mint) || entries.some((e) => e.contract === mint))
			balances.push({
				asset: t.symbol,
				amount: fromUnits(String(held.get(mint)?.amount ?? 0n), t.decimals)
			});
	for (const mint of booked) {
		const h = held.get(mint);
		const decimals = h?.decimals ?? entries.find((e) => e.contract === mint)?.decimals ?? 0;
		balances.push({ asset: mint, amount: fromUnits(String(h?.amount ?? 0n), decimals) });
	}
	return balances;
}

/**
 * For a Kontoauszug: the period's entries and the balances before and after,
 * derived from today's balances less the movements since – so everything from
 * the period's start to today is read, nothing older. `unlisted` counts the
 * movements of mints left out, by mint.
 *
 * @param {ReadOptions} p
 */
export async function statementSolana(p) {
	const raw = await fetchRaw(p);
	const { entries, unlisted, booked } = mapTransactions({
		...raw,
		tokens: p.tokens,
		explorer: p.endpoints?.explorer
	});
	return {
		...derivedStatement(entries, balancesOf(raw, entries, booked), p.from, p.to),
		unlisted
	};
}

/**
 * A wallet's whole reading for Belege's wallet service: every entry from a
 * day on (its first, for an own wallet), the balances now with their
 * decimals – an unlisted mint booked by its address – and the mints left out.
 *
 * @param {Omit<ReadOptions, 'to'>} p
 */
export async function readSolanaWallet(p) {
	const raw = await fetchRaw(p);
	const { entries, unlisted, booked } = mapTransactions({
		...raw,
		tokens: p.tokens,
		explorer: p.endpoints?.explorer
	});
	const decimalsOf = (/** @type {string} */ asset) =>
		asset === 'SOL'
			? SOL_DECIMALS
			: (Object.values(TOKENS[raw.network] ?? {}).find((t) => t.symbol === asset)?.decimals ??
				raw.tokenAccounts.find((t) => t.mint === asset)?.decimals ??
				entries.find((e) => e.contract === asset)?.decimals ??
				0);
	return {
		account: raw.account,
		entries,
		balances: balancesOf(raw, entries, booked).map((b) => ({
			...b,
			decimals: decimalsOf(b.asset)
		})),
		unlisted
	};
}

/**
 * Does the node answer? The newest transaction of the Token program must have
 * the form this reader maps.
 *
 * @param {{ fetch?: typeof fetch, network?: 'mainnet' | 'devnet', endpoints?: Partial<{ rpc: string }> }} [o]
 */
export async function probe({ fetch = globalThis.fetch, network = 'mainnet', endpoints } = {}) {
	const { rpc: url } = endpointsOf(network, endpoints);
	const host = new URL(url).host;
	const rpc = createRpc({ url, fetch, intervalMs: PUBLIC_INTERVAL_MS });
	const list = await rpc('getSignaturesForAddress', [TOKEN_PROGRAM, { limit: 1 }]);
	const signature = list?.[0]?.signature;
	if (!signature)
		throw new Error(`${host} answered without a signature: the data source may have changed`);
	const tx = await getTransaction(rpc, signature);
	if (
		!Array.isArray(tx?.meta?.preBalances) ||
		!Array.isArray(tx?.meta?.postTokenBalances) ||
		!Array.isArray(tx?.transaction?.message?.accountKeys) ||
		!Number.isFinite(Number(tx.meta.fee))
	)
		throw new Error(`${host} answered without a transaction: the data source may have changed`);
	return { sample: 'Token program, newest transaction', entries: 1 };
}
