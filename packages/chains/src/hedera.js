// SPDX-License-Identifier: AGPL-3.0-or-later
// One own Hedera account, read only: what it paid, what it received and what
// the network charged, as ledger entries for an Eigenbeleg or a Kontoauszug.
//
// The history comes from a Hedera Mirror Node's REST API (the public one of
// the network by default, or the caller's own), `fetch` handed in, no key:
//   GET /api/v1/accounts/<id or 0x…>?transactions=false   the account's id and its HBAR balance now
//   GET /api/v1/accounts/<id>/tokens                      its token balances now, with decimals
//   GET /api/v1/transactions?account.id=<id>&order=asc&timestamp=gte:<s>
//                                                         every transaction that moved value of the account,
//                                                         from the period's start or the account's creation
//                                                         (`created_timestamp`), whichever is later
//   GET /api/v1/tokens/<id>                               decimals of a token the account no longer holds
// That API sees the account asked and the caller's IP address.
//
// Paging (checked against the public Mirror Node on 2026-12-05): 100
// transactions a page at most; `links.next` names the next page, and the
// server walks the time in windows of 60 days – a page can be empty and still
// have a next one. So the reader follows `links.next` until it is null, never
// stops at an empty page, and follows it on the same host only.
//
// A transaction becomes entries, seen from the account:
//   - the fee (`charged_tx_fee`), when the account paid for the transaction
//     (its id starts the transaction id): an entry of its own, kind `fee`,
//     also for a failed transaction, and for one that moves nothing else – a
//     message to a topic of the Consensus Service, the creation of a topic;
//   - a staking reward paid out with it (`staking_reward_transfers`): kind
//     `reward`;
//   - what is left of its HBAR in the transfer list: sent or received;
//   - each fungible token (HTS) of its token transfers: sent or received.
//     USDC (Circle's token, by its id per network) is valued as USDC; any
//     other token is named by its id, never by the symbol it claims, and has
//     no value.
// The creation of the account and a faucet's funding are transfers received.
// NFTs, the inside of a contract call and the content of a topic message are
// not read.
//
// The Mirror Node gives amounts as JSON numbers in the smallest unit: exact up
// to 2^53 tinybars, about 90 million HBAR in one transfer or balance.

import { derivedStatement, entry, fromBase64, fromUnits, sortEntries } from '@le-space/ledger';

import { createJsonFetcher, WalletError } from './http.js';

export const NETWORKS = {
	mainnet: {
		api: 'https://mainnet.mirrornode.hedera.com',
		explorer: 'https://hashscan.io/mainnet/transaction/'
	},
	testnet: {
		api: 'https://testnet.mirrornode.hedera.com',
		explorer: 'https://hashscan.io/testnet/transaction/'
	}
};

/** HBAR's smallest unit is the tinybar: 10^-8. */
export const HBAR_DECIMALS = 8;
/** Who receives a fee: the network's nodes and accounts; no one issues an invoice. */
export const NETWORK_COUNTERPARTY = { address: 'hedera', label: 'Hedera-Netzwerk' };
/** Where staking rewards are paid from. */
export const REWARD_ACCOUNT = '0.0.800';

/**
 * Tokens with a trusted market price, by token id. USDC: Circle's list of
 * USDC addresses (checked 2026-12-05) and the Mirror Node's own answer for
 * both ids (symbol USDC, 6 decimals).
 */
export const TOKENS =
	/** @type {Record<string, Record<string, { symbol: string, priceAs: string, decimals: number }>>} */ ({
		mainnet: { '0.0.456858': { symbol: 'USDC', priceAs: 'USDC', decimals: 6 } },
		testnet: { '0.0.429274': { symbol: 'USDC', priceAs: 'USDC', decimals: 6 } }
	});

/**
 * The accounts a transaction's fee is split between besides its node: the
 * fee collection, the staking and node reward accounts. A payment's other
 * side is looked for among the rest.
 */
const FEE_ACCOUNTS = new Set(['0.0.98', '0.0.800', '0.0.801', '0.0.802']);

const PAGE = 100;
/** 200 000 transactions, or as many 60-day windows: more is no person's account. */
const MAX_PAGES = 2000;
/** Tokens the account moved but no longer holds: their decimals are asked one by one. */
const MAX_TOKEN_LOOKUPS = 25;

const ACCOUNT_ID = /^0\.0\.[1-9]\d{0,17}$/;
const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** A Hedera account id, `0.0.<number>`. @param {unknown} id */
export const isAccountId = (id) => typeof id === 'string' && ACCOUNT_ID.test(id);

/** What the reader takes: an account id, or the account's EVM address (0x…), which the Mirror Node resolves. @param {unknown} a */
export const isAddress = (a) => isAccountId(a) || (typeof a === 'string' && EVM_ADDRESS.test(a));

/** One spelling per account: an EVM address in lower case. @param {string} a */
export const canonical = (a) => {
	const text = String(a ?? '').trim();
	return EVM_ADDRESS.test(text) ? text.toLowerCase() : text;
};

/**
 * The network's endpoints, with the caller's own in place of any.
 *
 * @param {string} network
 * @param {Partial<{ api: string, explorer: string }>} [own]
 */
export function endpointsOf(network, own = {}) {
	const net = NETWORKS[/** @type {keyof typeof NETWORKS} */ (network)];
	if (!net) throw new Error(`unknown network ${network}`);
	const merged = { ...net, ...own };
	return { ...merged, api: merged.api.replace(/\/+$/, '') };
}

/**
 * @typedef {object} MirrorTransaction what the reader uses of a Mirror Node transaction
 * @property {string} consensus_timestamp `<seconds>.<nanoseconds>`
 * @property {string} [transaction_id] `<payer>-<seconds>-<nanoseconds>`
 * @property {string} [name] `CRYPTOTRANSFER`, `CONSENSUSSUBMITMESSAGE`, …
 * @property {string} [result] `SUCCESS`, or why it failed
 * @property {number | string} [charged_tx_fee] tinybars
 * @property {string | null} [entity_id] the topic, token, account … the transaction is about
 * @property {string} [memo_base64]
 * @property {string} [node]
 * @property {{ account: string, amount: number | string }[]} [transfers] tinybars
 * @property {{ token_id: string, account: string, amount: number | string }[]} [token_transfers]
 * @property {{ account: string, amount: number | string }[]} [staking_reward_transfers]
 */

/**
 * @typedef {object} ReadOptions
 * @property {string} account the own account: `0.0.<number>`, or its EVM address
 * @property {'mainnet' | 'testnet'} [network]
 * @property {string} from YYYY-MM-DD
 * @property {string} to YYYY-MM-DD
 * @property {typeof fetch} [fetch]
 * @property {Partial<{ api: string, explorer: string }>} [endpoints] instead of the public Mirror Node and HashScan
 * @property {(ms: number) => Promise<void>} [sleep]
 * @property {number} [maxPages]
 */

/** @param {string} day YYYY-MM-DD @param {number} [plus] days */
const secondsOf = (day, plus = 0) => {
	const at = Date.parse(`${day}T00:00:00Z`);
	if (Number.isNaN(at)) throw new WalletError(`bad day ${day}`, 'WALLET_PERIOD', 400);
	return Math.floor(at / 1000) + plus * 86400;
};

/**
 * Where the transactions are read from: the day asked, or the account's
 * creation when that is later – the Mirror Node walks the time in windows of
 * 60 days, and every window before the account exists is a request for
 * nothing.
 *
 * @param {string} day YYYY-MM-DD
 * @param {unknown} created the account's `created_timestamp`, `<seconds>.<nanoseconds>`
 */
function startOf(day, created) {
	const from = secondsOf(day);
	const m = /^(\d{1,12})\.\d{1,9}$/.exec(String(created ?? ''));
	return m && Number(m[1]) > from ? `${m[1]}.000000000` : `${from}.000000000`;
}

/**
 * The account, its balances now and its transactions from a day on (up to
 * the day after `until`, when given), as the Mirror Node answers.
 *
 * @param {Omit<ReadOptions, 'from' | 'to'> & { from: string, until?: string }} p
 */
export async function fetchRaw(p) {
	const network = p.network ?? 'mainnet';
	const given = canonical(p.account);
	if (!isAddress(given))
		throw new WalletError('not a Hedera account (0.0.<number> or 0x…)', 'WALLET_ADDRESS', 400);
	const { api } = endpointsOf(network, p.endpoints);
	const host = new URL(api).host;
	const get = createJsonFetcher({ fetch: p.fetch ?? globalThis.fetch, sleep: p.sleep });
	/** @param {string} path */
	const ask = async (path) => {
		try {
			return await get(`${api}${path}`);
		} catch (/** @type {any} */ e) {
			if (e?.httpStatus === 404)
				throw new WalletError(`${host} does not know this account`, 'WALLET_ADDRESS', 404);
			throw e;
		}
	};

	const info = await ask(`/api/v1/accounts/${encodeURIComponent(given)}?transactions=false`);
	const id = String(info?.account ?? '');
	if (!isAccountId(id))
		throw new WalletError(`${host} answered without the account`, 'WALLET_NODE');

	/** @type {Map<string, { balance: string, decimals: number }>} */
	const held = new Map();
	for (let path = `/api/v1/accounts/${id}/tokens?limit=${PAGE}`, page = 0; path; page++) {
		if (page >= 20) break; // 2000 tokens: the rest is spam, and unlisted tokens have no value anyway
		const body = await ask(path);
		for (const t of Array.isArray(body?.tokens) ? body.tokens : [])
			held.set(String(t.token_id), {
				balance: String(BigInt(t.balance ?? 0)),
				decimals: Number(t.decimals ?? 0)
			});
		path = nextOf(body, '/api/v1/accounts/');
	}

	/** @type {Map<string, MirrorTransaction>} */
	const txs = new Map();
	const maxPages = p.maxPages ?? MAX_PAGES;
	let path =
		`/api/v1/transactions?account.id=${id}&limit=${PAGE}&order=asc` +
		`&timestamp=gte:${startOf(p.from, info?.created_timestamp)}` +
		(p.until ? `&timestamp=lt:${secondsOf(p.until, 1)}.000000000` : '');
	for (let page = 0; path; page++) {
		if (page >= maxPages)
			throw new WalletError('more transactions than this reader takes', 'WALLET_TOO_LARGE', 413);
		const body = await ask(path);
		for (const tx of Array.isArray(body?.transactions) ? body.transactions : [])
			if (tx?.consensus_timestamp) txs.set(String(tx.consensus_timestamp), tx);
		path = nextOf(body, '/api/v1/transactions?');
	}
	const transactions = [...txs.values()];

	// Decimals of the tokens moved: from the balances, else from the token itself.
	const listed = TOKENS[network] ?? {};
	/** @type {Record<string, number>} */
	const decimals = {};
	for (const [token, t] of held) decimals[token] = t.decimals;
	let lookups = 0;
	for (const tx of transactions)
		for (const t of tx.token_transfers ?? []) {
			const token = String(t.token_id);
			if (t.account !== id || token in decimals || Object.hasOwn(listed, token)) continue;
			if (lookups++ >= MAX_TOKEN_LOOKUPS) continue;
			const body = await get(`${api}/api/v1/tokens/${encodeURIComponent(token)}`).catch(() => null);
			// Only a fungible token has an amount with decimals; an NFT is not read.
			if (body?.type === 'FUNGIBLE_COMMON' && /^\d+$/.test(String(body.decimals)))
				decimals[token] = Number(body.decimals);
		}

	return {
		network,
		account: given,
		id,
		hbar: String(BigInt(info?.balance?.balance ?? 0)),
		// When the account was created, as the Mirror Node names it; null where it does not.
		created: createdAt(info?.created_timestamp),
		held,
		decimals,
		transactions
	};
}

/**
 * `<seconds>.<nanoseconds>` as ISO 8601, to the millisecond; null for anything else.
 *
 * @param {unknown} stamp
 * @returns {string | null}
 */
function createdAt(stamp) {
	const m = /^(\d{1,12})\.(\d{1,9})$/.exec(String(stamp ?? ''));
	if (!m) return null;
	const ms = Number(m[1]) * 1000 + Math.floor(Number(m[2].padEnd(9, '0')) / 1e6);
	return Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null;
}

/**
 * The next page's path, taken only when it stays on the listing asked.
 *
 * @param {any} body @param {string} prefix
 */
function nextOf(body, prefix) {
	const next = body?.links?.next;
	return typeof next === 'string' && next.startsWith(prefix) ? next : '';
}

/** @param {{ account: string, amount: number | string }[] | undefined} list @param {string} id */
const sumOf = (list, id) =>
	(list ?? []).reduce((s, t) => (t.account === id ? s + BigInt(t.amount) : s), 0n);

/**
 * The transaction id as Hedera's explorers write it, `<payer>@<seconds>.<nanoseconds>`, from the
 * Mirror Node's `<payer>-<seconds>-<nanoseconds>`: what a ledger entry carries as its `hash`. On
 * Hedera a transaction is known by this id, not by its hash (48 bytes, which fit no line of a
 * document); a scheduled transaction and the children of one share their parent's id.
 *
 * @param {unknown} id
 */
export function transactionId(id) {
	const m = /^(\d+\.\d+\.\d+)-(\d+)-(\d+)$/.exec(String(id ?? ''));
	return m ? `${m[1]}@${m[2]}.${m[3].padStart(9, '0')}` : '';
}

/** `<seconds>.<nanoseconds>` → ISO 8601. @param {string} stamp */
function timeOf(stamp) {
	const [s, n = '0'] = String(stamp).split('.');
	return new Date(Number(s) * 1000 + Number(n.padEnd(9, '0').slice(0, 3))).toISOString();
}

/** @param {string | undefined} b64 */
function textOf(b64) {
	if (!b64) return '';
	try {
		return new TextDecoder().decode(fromBase64(b64));
	} catch {
		return '';
	}
}

/**
 * The other side of a movement: among the accounts whose amount has the
 * other sign, the one with the most.
 *
 * @param {{ account: string, amount: number | string }[]} others
 * @param {boolean} received
 * @param {Set<string>} [skip] accounts that only took the fee
 */
function otherSide(others, received, skip = new Set()) {
	const side = others.filter((t) => (received ? BigInt(t.amount) < 0n : BigInt(t.amount) > 0n));
	const pick = (/** @type {typeof side} */ list) =>
		list.reduce((best, t) => {
			const size = BigInt(t.amount) < 0n ? -BigInt(t.amount) : BigInt(t.amount);
			return !best || size > best.size ? { account: t.account, size } : best;
		}, /** @type {{ account: string, size: bigint } | null} */ (null));
	return (pick(side.filter((t) => !skip.has(t.account))) ?? pick(side))?.account ?? '';
}

/**
 * Mirror Node transactions → ledger entries, oldest first.
 *
 * @param {object} p
 * @param {string} p.account what the entries name as the own account (as the caller gave it)
 * @param {string} [p.id] the account's id, when `account` is its EVM address
 * @param {'mainnet' | 'testnet'} [p.network]
 * @param {MirrorTransaction[]} p.transactions
 * @param {Record<string, number>} [p.decimals] decimals of tokens not in TOKENS, by token id; one without is left out
 * @param {string} [p.explorer] the URL a consensus timestamp is appended to
 */
export function mapRaw({
	account,
	id = account,
	network = 'mainnet',
	transactions,
	decimals = {},
	explorer
}) {
	const base = explorer ?? endpointsOf(network).explorer;
	const listed = TOKENS[network] ?? {};
	/** @type {import('@le-space/ledger').LedgerEntry[]} */
	const out = [];
	for (const tx of transactions) {
		const stamp = String(tx.consensus_timestamp);
		const success = tx.result === 'SUCCESS';
		const hash = transactionId(tx.transaction_id) || stamp;
		const common = {
			chain: 'hedera',
			network,
			account,
			hash,
			// The Mirror Node's transaction names no block; the consensus timestamp orders them.
			height: 0,
			time: timeOf(stamp),
			explorerUrl: `${base}${stamp}`
		};
		const memo = textOf(tx.memo_base64);
		const name = String(tx.name ?? '');
		const hbar = (/** @type {bigint} */ units) => fromUnits(units.toString(), HBAR_DECIMALS);

		const reward = sumOf(tx.staking_reward_transfers, id);
		let moved = sumOf(tx.transfers, id) - reward;
		// The payer pays the fee; of a transaction that failed, what it was charged at most.
		const payer = String(tx.transaction_id ?? '').split('-')[0] === id;
		const charged = payer ? BigInt(tx.charged_tx_fee ?? 0) : 0n;
		const fee = success ? charged : moved < 0n ? (charged < -moved ? charged : -moved) : 0n;
		moved += fee;

		if (reward > 0n)
			out.push(
				entry({
					...common,
					id: `hedera:${account}:${stamp}:reward`,
					type: 'received',
					kind: 'reward',
					asset: 'HBAR',
					contract: 'native',
					decimals: HBAR_DECIMALS,
					amount: hbar(reward),
					counterparty: REWARD_ACCOUNT,
					counterpartyLabel: 'Hedera Staking-Rewards',
					method: '',
					memo: '',
					success: true,
					priceAs: 'HBAR'
				})
			);
		if (moved !== 0n) {
			const others = (tx.transfers ?? []).filter((t) => t.account !== id);
			const skip = new Set([...FEE_ACCOUNTS, String(tx.node ?? '')]);
			out.push(
				entry({
					...common,
					id: `hedera:${account}:${stamp}:hbar`,
					type: moved > 0n ? 'received' : 'sent',
					kind: 'transfer',
					asset: 'HBAR',
					contract: 'native',
					decimals: HBAR_DECIMALS,
					amount: hbar(moved),
					counterparty: otherSide(others, moved > 0n, skip),
					counterpartyLabel: '',
					method: name,
					memo,
					success,
					priceAs: 'HBAR'
				})
			);
		}

		/** @type {Map<string, bigint>} */
		const tokens = new Map();
		for (const t of tx.token_transfers ?? [])
			if (t.account === id)
				tokens.set(String(t.token_id), (tokens.get(String(t.token_id)) ?? 0n) + BigInt(t.amount));
		for (const [token, units] of tokens) {
			if (units === 0n) continue;
			const known = Object.hasOwn(listed, token) ? listed[token] : null;
			const places = known ? known.decimals : decimals[token];
			if (!Number.isInteger(places)) continue;
			const others = (tx.token_transfers ?? []).filter(
				(t) => String(t.token_id) === token && t.account !== id
			);
			out.push(
				entry({
					...common,
					id: `hedera:${account}:${stamp}:${token}`,
					type: units > 0n ? 'received' : 'sent',
					kind: 'transfer',
					// A token outside the list is named by its id: its symbol is its own claim.
					asset: known ? known.symbol : token,
					contract: token,
					decimals: places,
					amount: fromUnits(units.toString(), places),
					counterparty: otherSide(others, units > 0n),
					counterpartyLabel: '',
					method: name,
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
					id: `hedera:${account}:${stamp}:fee`,
					type: 'fee',
					kind: 'fee',
					asset: 'HBAR',
					contract: 'native',
					decimals: HBAR_DECIMALS,
					amount: hbar(-fee),
					counterparty: NETWORK_COUNTERPARTY.address,
					counterpartyLabel: NETWORK_COUNTERPARTY.label,
					method: name,
					// What the fee was for: the kind of transaction and what it was about (a topic, a token).
					memo: [name, tx.entity_id].filter(Boolean).join(' '),
					// Charged also when the transaction failed.
					success: true,
					priceAs: 'HBAR'
				})
			);
	}
	return sortEntries(out);
}

/**
 * Ledger entries for an account and period.
 *
 * @param {ReadOptions} p
 */
export async function readHedera(p) {
	const raw = await fetchRaw({ ...p, until: p.to });
	return mapRaw({ ...raw, explorer: p.endpoints?.explorer }).filter(
		(e) => e.date >= p.from && e.date <= p.to
	);
}

/**
 * For a Kontoauszug: the period's entries and the balances before and after,
 * derived from today's balances less the movements since – so everything from
 * the period's start to today is read, nothing older. One balance per asset
 * with a value: HBAR, and each listed token the account holds or moved. A
 * token outside the list has its entries, never a balance: as on NEAR, it is
 * listed and not valued.
 *
 * @param {ReadOptions} p
 */
export async function statementHedera(p) {
	const raw = await fetchRaw(p);
	const all = mapRaw({ ...raw, explorer: p.endpoints?.explorer });
	const balances = [{ asset: 'HBAR', amount: fromUnits(raw.hbar, HBAR_DECIMALS) }];
	for (const [token, t] of Object.entries(TOKENS[raw.network] ?? {})) {
		const held = raw.held.get(token);
		if (held || all.some((e) => e.contract === token))
			balances.push({ asset: t.symbol, amount: fromUnits(held?.balance ?? '0', t.decimals) });
	}
	return derivedStatement(all, balances, p.from, p.to);
}

/**
 * Does the Mirror Node answer? Its newest transaction must have the form
 * this reader maps.
 *
 * @param {{ fetch?: typeof fetch, network?: 'mainnet' | 'testnet', endpoints?: Partial<{ api: string }> }} [o]
 */
export async function probe({ fetch = globalThis.fetch, network = 'mainnet', endpoints } = {}) {
	const { api } = endpointsOf(network, endpoints);
	const host = new URL(api).host;
	const res = await fetch(`${api}/api/v1/transactions?limit=1&order=desc`, {
		headers: { accept: 'application/json' },
		signal: AbortSignal.timeout(20_000),
		redirect: 'error'
	}).catch(() => null);
	if (!res) throw new Error(`${host} is not reachable`);
	const body = res.ok ? await res.json().catch(() => null) : null;
	const tx = body?.transactions?.[0];
	if (
		!/^\d+\.\d{9}$/.test(String(tx?.consensus_timestamp)) ||
		!Array.isArray(tx.transfers) ||
		!Number.isFinite(Number(tx.charged_tx_fee))
	)
		throw new Error(`${host} answered without a transaction: the data source may have changed`);
	return { sample: 'Mirror Node, newest transaction', entries: 1 };
}
