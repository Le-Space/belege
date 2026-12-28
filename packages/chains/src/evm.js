// An EVM wallet (Ethereum, Base, Arbitrum, Optimism, Polygon), read only, by
// its address: ETH (or the chain's native coin) in and out, the ERC-20
// tokens listed in registry.js, and the gas it paid.
//
// Source: Blockscout's Etherscan-compatible API, no key needed, after its
// JSON-RPC proxy (`…/api/eth-rpc`, eth_chainId) has said it serves the chain:
//   module=account&action=txlist           normal transactions
//   module=account&action=txlistinternal   ETH a contract sent (a withdrawal
//                                          from an exchange's hot wallet contract, say)
//   module=account&action=tokentx          ERC-20 transfers
//   module=account&action=balance / tokenbalance
//   /api/v2/addresses/{address}/coin-balance-history   the native coin's
//                                          balance after each change, for the
//                                          month balances of a statement (#287)
// Lists come oldest first, 1000 a page. Blockscout refuses page × offset
// beyond 10 000, so paging goes on by `startblock`: the next request starts
// at the last block seen, and what was seen twice is dropped.
//
// How a transaction becomes entries:
//   - gas: every transaction this address sent costs gasUsed × gasPrice,
//     also a failed one; an entry of its own (type fee). On an OP Stack
//     rollup (Base, Optimism) the L1 data fee is added: Alchemy's receipt
//     gives it (`l1Fee`). Blockscout's list does not, nor does anything
//     here for Arbitrum, so read without Alchemy it is missing – see
//     docs/crypto.md#own-wallets.
//   - a failed transaction (isError 1 or txreceipt_status 0) moved nothing
//     but its gas.
//   - value out or in: an entry sent or received; to itself: none.
//   - ERC-20: the contracts listed for the chain, with the symbol and
//     decimals from the list, never from the token (anyone can deploy a
//     contract called "USDC"). An unlisted token is booked by its contract,
//     its symbol marked as its own claim, once this address sent it itself
//     or the caller names it (#115, #93), and its balance is read with the
//     others; never under a lookalike symbol. The rest – an airdrop never
//     touched, spam – is counted and left out, but a swap names it (below).
//   - a swap (issue #115): in one transaction the wallet gives one asset and
//     gets another – a token to a router and ETH back as an internal
//     transfer, say. Its booked legs become kind `swap` and carry what went
//     each way (`swap.gave`, `swap.got`: symbol, amount, and whether the
//     token is a listed one – an unlisted symbol is the token's own claim)
//     and the router it went through, and the gas it cost (the gas entry
//     stays a fee of its own and names the swap). Known routers and WETH are named
//     (evm-contracts.js, re-exported by registry.js).
//
// The log gets counts, never an address.
//
// With an Alchemy key (`pnpm setup:alchemy`) and no endpoint of the wallet's
// own, the lists come from Alchemy instead (alchemy.js), in the same shape,
// and become entries here in the same way.

import { isEvmAddress, toChecksumAddress } from './evm-address.js';
import { KNOWN_EVM_CONTRACTS } from './evm-contracts.js';
import { addressUrl, txUrl } from './explorer.js';
import { markSwaps } from './core.js';
import { FROM_THE_START } from './history-start.js';
import { createJsonFetcher, WalletError } from './http.js';
import { unitsToDecimal } from './cosmos.js';
import { alchemyBaseUrl, createAlchemyReader, isAlchemyKey, tokensMovedBy } from './alchemy.js';
import { derivedStatement, fromWalletEntry, sortEntries } from '@le-space/ledger';

/** Symbols an unlisted token may never be booked under: the big ones a fake would copy. */
const LOOKALIKE_GUARD = [
	'ETH',
	'WETH',
	'USDC',
	'USDT',
	'DAI',
	'WBTC',
	'BTC',
	'POL',
	'MATIC',
	'EURC'
];

const PAGE = 1000;

/** @param {unknown} v */
const bigintOf = (v) => (typeof v === 'string' && /^\d+$/.test(v) ? BigInt(v) : null);

/**
 * @param {unknown} seconds
 * @returns {string} ISO 8601
 */
function isoOf(seconds) {
	const n = Number(seconds);
	if (!Number.isFinite(n) || n <= 0)
		throw new WalletError('a transfer without a time', 'WALLET_DATA');
	return new Date(n * 1000).toISOString();
}

/**
 * The three lists → entries of `address` (lower case).
 *
 * @param {object} lists
 * @param {any[]} lists.normal
 * @param {any[]} lists.internal
 * @param {any[]} lists.tokens
 * @param {Record<string, string>} [lists.senders] Alchemy: the sender of a transaction that moved
 *   this address's tokens out, where it was not this address (#162)
 * @param {object} context
 * @param {string} context.address lower case
 * @param {import('./registry.js').EvmChain} context.chain
 * @param {string[]} [context.tokens] unlisted token contracts (lower case) to book although this
 *   address only received them (#93); a lookalike symbol stays out all the same
 * @returns {{ entries: import('./cosmos.js').WalletEntry[], unknownTokens: string[], unlistedTokens: { contract: string, symbol: string, decimals: number }[] }}
 */
export function normalizeEvm(
	{ normal, internal, tokens, senders = {} },
	{ address, chain, tokens: wanted = [] }
) {
	// The transactions this address sent itself; a token that left in any other
	// was moved by someone else – a burn by the token's project (issue #162).
	/** @type {Set<string>} */
	const ownSent = new Set(
		normal
			.filter((/** @type {any} */ r) => String(r.from ?? '').toLowerCase() === address)
			.map((/** @type {any} */ r) => String(r.hash ?? '').toLowerCase())
	);
	/** @type {(import('./cosmos.js').WalletEntry & { order: string })[]} */
	const entries = [];
	/** @type {Set<string>} */
	const unknownTokens = new Set();
	const native = chain.native;
	/** @type {Map<string, number>} token transfers without a log index, counted per same transfer */
	const repeats = new Map();
	/** @type {Map<string, string>} hash → the contract the wallet called */
	const calledOf = new Map();
	/** @type {{ hash: string, asset: string, amount: string, listed: false }[]} own moves of unlisted tokens */
	const unlisted = [];
	/** @param {string} address @param {string} [fallback] */
	const known = (address, fallback = '') =>
		Object.hasOwn(KNOWN_EVM_CONTRACTS, address) ? KNOWN_EVM_CONTRACTS[address] : fallback;

	/**
	 * Ids stay what they are whatever else the lists hold (an internal
	 * transaction indexed late, a token listed later): the gas `<hash>:fee`,
	 * the value of the transaction `<hash>:value`, an internal transfer
	 * `<hash>:internal:<index>`, a token transfer `<hash>:log:<logIndex>` – or,
	 * where the API gives no log index (Blockscout's tokentx),
	 * `<hash>:erc20:<contract>:<from>:<to>:<value>:<n>`.
	 *
	 * @param {any} raw
	 * @param {string} hash
	 * @param {string} order sorts the entries: block, position, kind
	 * @param {string} id
	 * @param {Omit<import('./cosmos.js').WalletEntry, 'id' | 'hash' | 'height' | 'time' | 'date' | 'explorerUrl' | 'memo'>} e
	 */
	const push = (raw, hash, order, id, e) => {
		const time = isoOf(raw.timeStamp);
		entries.push({
			id,
			hash,
			height: Number(raw.blockNumber),
			time,
			date: time.slice(0, 10),
			memo: '',
			explorerUrl: txUrl(chain.explorer, hash),
			order,
			...e
		});
	};
	const hashOf = (/** @type {any} */ raw) => {
		const hash = String(raw?.hash ?? raw?.transactionHash ?? '').toLowerCase();
		if (!/^0x[0-9a-f]{64}$/.test(hash)) {
			throw new WalletError('a transaction without a hash', 'WALLET_DATA');
		}
		return hash;
	};
	const pad = (/** @type {unknown} */ n) => String(Number(n) || 0).padStart(12, '0');

	for (const raw of normal) {
		const hash = hashOf(raw);
		const from = String(raw.from ?? '').toLowerCase();
		const to = String(raw.to ?? '').toLowerCase();
		const failed = raw.isError === '1' || raw.txreceipt_status === '0';
		// Alchemy, a receipt from before Byzantium: no status, so no value; the gas was paid.
		const unknown = raw.statusUnknown === true;
		const order = `${pad(raw.blockNumber)}:${pad(raw.transactionIndex)}`;
		if (from === address && !failed && to) calledOf.set(hash, to);
		if (from === address) {
			const gasUsed = bigintOf(raw.gasUsed);
			const gasPrice = bigintOf(raw.gasPrice);
			if (gasUsed === null || gasPrice === null) {
				throw new WalletError('a transaction without gas figures', 'WALLET_DATA');
			}
			// A rollup's L1 data fee, where the source gives it (Alchemy's receipt, `l1Fee`).
			const l1Fee = raw.l1Fee === undefined ? 0n : bigintOf(raw.l1Fee);
			if (l1Fee === null)
				throw new WalletError('a transaction with an unreadable L1 fee', 'WALLET_DATA');
			const fee = gasUsed * gasPrice + l1Fee;
			if (fee > 0n) {
				push(raw, hash, `${order}:0`, `${hash}:fee`, {
					type: 'fee',
					kind: 'fee',
					asset: native.symbol,
					amount: unitsToDecimal(-fee, native.decimals),
					decimals: native.decimals,
					counterparty: '',
					counterpartyLabel: '',
					success: !failed
				});
			}
		}
		const value = bigintOf(raw.value) ?? 0n;
		if (failed || unknown || value === 0n || (from === address) === (to === address)) continue;
		const out = from === address;
		push(raw, hash, `${order}:1`, `${hash}:value`, {
			type: out ? 'sent' : 'received',
			kind: 'transfer',
			asset: native.symbol,
			amount: unitsToDecimal(out ? -value : value, native.decimals),
			decimals: native.decimals,
			counterparty: out ? to : from,
			counterpartyLabel: known(out ? to : from),
			success: true
		});
	}

	for (const raw of internal) {
		const hash = hashOf(raw);
		const from = String(raw.from ?? '').toLowerCase();
		const to = String(raw.to ?? '').toLowerCase();
		const value = bigintOf(raw.value) ?? 0n;
		if (raw.isError === '1' || value === 0n || (from === address) === (to === address)) continue;
		const out = from === address;
		const at = raw.index ?? raw.traceId;
		// Alchemy names an internal transfer by its trace address, which is not
		// Blockscout's index: a prefix of its own, so the two never collide.
		const internalId = raw.alchemyTrace
			? `${hash}:internal:trace:${raw.alchemyTrace}`
			: at !== undefined && at !== ''
				? `${hash}:internal:${at}`
				: `${hash}:internal:${from}:${to}:${value}`;
		push(
			raw,
			hash,
			`${pad(raw.blockNumber)}:${pad(raw.transactionIndex)}:2:${pad(at)}`,
			internalId,
			{
				type: out ? 'sent' : 'received',
				kind: 'transfer',
				asset: native.symbol,
				amount: unitsToDecimal(out ? -value : value, native.decimals),
				decimals: native.decimals,
				counterparty: out ? to : from,
				counterpartyLabel: known(out ? to : from, 'Vertrag (interne Transaktion)'),
				success: true
			}
		);
	}

	// Tokens not in the list (issue #115): booked in an account of their own
	// once the wallet has sent them itself, in a transaction it sent – an
	// airdrop it never touched, or a fake transfer a spam contract emits in
	// the wallet's name, is
	// not booked, unless the caller names its contract (#93). Never under a
	// symbol that is a listed asset's or another token's already (a contract
	// can call itself anything): those stay out.
	const named = new Set(wanted.map((c) => String(c).toLowerCase()));
	const reserved = new Set([
		native.symbol,
		...Object.values(chain.tokens).map((t) => t.symbol),
		...LOOKALIKE_GUARD
	]);
	/** @type {Map<string, { symbol: string, decimals: number }>} contract → how it is booked */
	const used = new Map();
	/** @type {Set<string>} */
	const takenSymbols = new Set();
	// Moved by the wallet itself (tokensMovedBy): not a transfer a spam contract emits in its name.
	const moved = tokensMovedBy(tokens, address, (h) => ownSent.has(h));
	for (const raw of tokens) {
		const contract = String(raw.contractAddress ?? '').toLowerCase();
		if (Object.hasOwn(chain.tokens, contract) || used.has(contract)) continue;
		const ownMove = moved.has(contract);
		if (!ownMove && !named.has(contract)) continue;
		const symbol = String(raw.tokenSymbol ?? '').toUpperCase();
		const decimals = Number(raw.tokenDecimal);
		if (
			!/^[A-Z0-9]{2,10}$/.test(symbol) ||
			reserved.has(symbol) ||
			takenSymbols.has(symbol) ||
			!Number.isInteger(decimals) ||
			decimals < 0 ||
			decimals > 36
		) {
			continue;
		}
		used.set(contract, { symbol, decimals });
		takenSymbols.add(symbol);
	}

	for (const raw of tokens) {
		const hash = hashOf(raw);
		const contract = String(raw.contractAddress ?? '').toLowerCase();
		const listedToken = Object.hasOwn(chain.tokens, contract) ? chain.tokens[contract] : null;
		const token = listedToken ?? used.get(contract) ?? null;
		if (!token) {
			unknownTokens.add(contract);
			// Not booked, but a swap names it: symbol and decimals as the token
			// says (unverified), only for a transfer from or to this wallet.
			const from = String(raw.from ?? '').toLowerCase();
			const to = String(raw.to ?? '').toLowerCase();
			const value = bigintOf(raw.value) ?? 0n;
			const decimals = Number(raw.tokenDecimal);
			const symbol = String(raw.tokenSymbol ?? '')
				.replace(/[^\p{L}\p{N}._-]/gu, '')
				.slice(0, 12);
			if (
				value !== 0n &&
				(from === address) !== (to === address) &&
				Number.isInteger(decimals) &&
				decimals >= 0 &&
				decimals <= 36
			) {
				unlisted.push({
					hash,
					asset: symbol || '?',
					amount: unitsToDecimal(from === address ? -value : value, decimals),
					listed: false
				});
			}
			continue;
		}
		const from = String(raw.from ?? '').toLowerCase();
		const to = String(raw.to ?? '').toLowerCase();
		const value = bigintOf(raw.value) ?? 0n;
		if (value === 0n || (from === address) === (to === address)) continue;
		const out = from === address;
		let tokenId;
		if (raw.logIndex !== undefined && raw.logIndex !== '') {
			tokenId = `${hash}:log:${raw.logIndex}`;
		} else {
			const same = `${hash}:erc20:${contract}:${from}:${to}:${value}`;
			const n = repeats.get(same) ?? 0;
			repeats.set(same, n + 1);
			tokenId = `${same}:${n}`;
		}
		push(
			raw,
			hash,
			`${pad(raw.blockNumber)}:${pad(raw.transactionIndex)}:3:${pad(raw.logIndex ?? raw.position)}`,
			tokenId,
			{
				type: out ? 'sent' : 'received',
				kind: 'transfer',
				asset: token.symbol,
				amount: unitsToDecimal(out ? -value : value, token.decimals),
				decimals: token.decimals,
				counterparty: out ? to : from,
				counterpartyLabel: known(out ? to : from),
				success: true,
				// Sent out in a transaction this address did not send: who did, where known.
				...(out && !ownSent.has(hash)
					? { byOther: true, ...(senders[hash] ? { txFrom: senders[hash] } : {}) }
					: {}),
				// Not in the list: priced by its contract, marked as the token's own claim.
				...(listedToken ? {} : { contract, listed: false })
			}
		);
	}

	markSwaps(entries, unlisted, (hash) => {
		const called = calledOf.get(hash) ?? '';
		return called ? known(called) : '';
	});

	entries.sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0));
	const result = entries.map(({ order: _order, ...e }) => e);
	return {
		entries: result,
		unknownTokens: [...unknownTokens],
		// Booked although not in the list, by contract: their balances belong to the statement.
		unlistedTokens: [...used]
			.map(([contract, t]) => ({ contract, ...t }))
			.sort((a, b) => (a.contract < b.contract ? -1 : a.contract > b.contract ? 1 : 0))
	};
}

/**
 * The balances a reader read → the balances of a result: the native coin, the
 * listed tokens in the list's order, then the unlisted tokens booked, by
 * contract, each marked as such. An unlisted token read but not booked is left
 * out, as its entries are.
 *
 * @param {import('./registry.js').EvmChain} chain
 * @param {Map<string, bigint>} read contract (lower case) or `native` → units
 * @param {{ contract: string, symbol: string, decimals: number }[]} unlistedTokens
 * @returns {{ asset: string, amount: string, decimals: number, contract?: string, listed?: false }[]}
 */
function balancesOf(chain, read, unlistedTokens) {
	/** @type {{ asset: string, amount: string, decimals: number, contract?: string, listed?: false }[]} */
	const out = [];
	const native = read.get('native');
	if (native !== undefined) {
		out.push({
			asset: chain.native.symbol,
			amount: unitsToDecimal(native, chain.native.decimals),
			decimals: chain.native.decimals
		});
	}
	for (const [contract, token] of Object.entries(chain.tokens)) {
		const units = read.get(contract);
		if (units === undefined) continue;
		out.push({
			asset: token.symbol,
			amount: unitsToDecimal(units, token.decimals),
			decimals: token.decimals
		});
	}
	for (const t of unlistedTokens) {
		const units = read.get(t.contract);
		if (units === undefined) continue;
		out.push({
			asset: t.symbol,
			amount: unitsToDecimal(units, t.decimals),
			decimals: t.decimals,
			contract: t.contract,
			listed: false
		});
	}
	return out;
}

/**
 * @param {object} [options]
 * @param {typeof fetch} [options.fetch]
 * @param {number} [options.timeoutMs]
 * @param {number} [options.maxPages] per list
 * @param {(ms: number) => Promise<void>} [options.sleep]
 * @param {object} [options.alchemy]
 * @param {() => Promise<string | null>} options.alchemy.key the key, or null when none is set up
 * @param {(network: string) => string} [options.alchemy.baseUrl] tests: a fake on 127.0.0.1
 * @param {number} [options.alchemy.maxHiddenBlocks]
 * @param {number} [options.alchemy.computeUnitsPerSecond]
 * @param {() => number} [options.alchemy.now] tests: a clock that `sleep` moves
 */
export function createEvmClient({
	fetch: f = fetch,
	timeoutMs,
	maxPages = 50,
	sleep,
	alchemy
} = {}) {
	const alchemyReader = createAlchemyReader({
		fetch: f,
		timeoutMs,
		sleep,
		maxPages,
		maxHiddenBlocks: alchemy?.maxHiddenBlocks,
		computeUnitsPerSecond: alchemy?.computeUnitsPerSecond,
		now: alchemy?.now
	});
	const getJson = createJsonFetcher({
		fetch: f,
		timeoutMs,
		sleep,
		retries: 3
	});
	/** Blockscout says "rate limit" in a 200 as well. */
	const limited = (/** @type {any} */ b) =>
		b?.status === '0' && /rate limit|too many/i.test(`${b?.message ?? ''} ${b?.result ?? ''}`);

	/**
	 * @param {string} api
	 * @param {Record<string, string>} params
	 */
	async function call(api, params) {
		const body = await getJson(`${api}?${new URLSearchParams(params)}`, {}, { retryIf: limited });
		if (body?.status === '1' || body?.status === '2') return body.result;
		const message = String(body?.message ?? '');
		if (/no (transactions|token transfers|internal transactions|records) found/i.test(message))
			return [];
		if (/invalid address/i.test(message)) {
			throw new WalletError('the API refused the address', 'WALLET_ADDRESS', 400);
		}
		// Only the API's words: no address or hash (0x…) goes into a message, which the bridge logs.
		const words = message.replace(/0x[0-9a-fA-F]{8,}/g, '0x…').slice(0, 80);
		throw new WalletError(`the API answered: ${words || 'no result'}`, 'WALLET_NODE');
	}

	/**
	 * The API belongs to the chain it is meant for: Blockscout's JSON-RPC
	 * proxy (`…/api/eth-rpc`) names its chain id, as a Cosmos node names its
	 * network. Another chain, or no answer to that question, and nothing is read.
	 *
	 * @param {string} api
	 * @param {import('./registry.js').EvmChain} chain
	 */
	async function checkChain(api, chain) {
		let body;
		try {
			body = await getJson(`${api}/eth-rpc`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] })
			});
		} catch (/** @type {any} */ error) {
			if (error?.code !== 'WALLET_NODE' && error?.code !== 'WALLET_NOT_JSON') throw error;
			body = null;
		}
		const id =
			typeof body?.result === 'string' && /^0x[0-9a-f]+$/i.test(body.result)
				? BigInt(body.result)
				: null;
		if (id === null) {
			throw new WalletError(
				'the API does not say which chain it serves (no eth_chainId at …/api/eth-rpc)',
				'WALLET_CHAIN_UNVERIFIED'
			);
		}
		if (id !== BigInt(chain.chainId)) {
			throw new WalletError(
				`the API serves chain ${id}, not ${chain.name} (${chain.chainId})`,
				'WALLET_WRONG_CHAIN',
				400
			);
		}
	}

	/**
	 * @param {string} api
	 * @param {string} action
	 * @param {string} address
	 * @param {(raw: any, counts: Map<string, number>) => string} keyOf `counts` is per page:
	 *   pages overlap by a block, and what repeats there must get the same key
	 */
	async function list(api, action, address, keyOf) {
		/** @type {Map<string, any>} */
		const seen = new Map();
		let startblock = 0;
		for (let page = 0; ; page++) {
			if (page >= maxPages) {
				throw new WalletError(`more than ${maxPages * PAGE} ${action} entries`, 'WALLET_TOO_MANY');
			}
			const batch = await call(api, {
				module: 'account',
				action,
				address,
				startblock: String(startblock),
				endblock: '999999999',
				page: '1',
				offset: String(PAGE),
				sort: 'asc'
			});
			if (!Array.isArray(batch)) throw new WalletError(`${action} without a list`, 'WALLET_NODE');
			const before = seen.size;
			/** @type {Map<string, number>} */
			const counts = new Map();
			for (const raw of batch) seen.set(keyOf(raw, counts), raw);
			if (batch.length < PAGE) break;
			const last = Number(batch[batch.length - 1]?.blockNumber);
			// A full page that brought nothing new: one block holds more than a page.
			if (seen.size === before || !Number.isSafeInteger(last)) {
				throw new WalletError(
					`${action}: more entries in one block than a page`,
					'WALLET_TOO_MANY'
				);
			}
			startblock = last;
		}
		return [...seen.values()];
	}

	/**
	 * The native coin's balance after each change (#287), from Blockscout's own
	 * API (`/api/v2/addresses/{address}/coin-balance-history`), newest first,
	 * paged by `next_page_params`. A source of its own, independent of the
	 * transaction lists: it carries what they lack, a rollup's L1 data fee
	 * say. Where the API has no such endpoint or refuses, there is none – not
	 * an error.
	 *
	 * @param {string} api the Etherscan-compatible base, `…/api`
	 * @param {string} address lower case
	 * @returns {Promise<{ time: string, value: string }[] | null>} oldest first; value in units
	 */
	async function coinBalanceHistory(api, address) {
		/** @type {{ time: string, value: string }[]} */
		const points = [];
		/** @type {Record<string, string> | null} */
		let next = {};
		try {
			for (let page = 0; next; page++) {
				if (page >= maxPages) return null;
				const query = new URLSearchParams(next).toString();
				/** @type {any} */
				const body = await getJson(
					`${api.replace(/\/+$/, '')}/v2/addresses/${address}/coin-balance-history${query ? `?${query}` : ''}`
				);
				if (!Array.isArray(body?.items)) return null;
				for (const item of body.items) {
					const value = String(item?.value ?? '');
					const time = String(item?.block_timestamp ?? '');
					if (!/^\d+$/.test(value) || Number.isNaN(Date.parse(time))) return null;
					points.push({ time: new Date(time).toISOString(), value });
				}
				next =
					body.next_page_params && typeof body.next_page_params === 'object'
						? Object.fromEntries(
								Object.entries(body.next_page_params).map(([k, v]) => [k, String(v)])
							)
						: null;
			}
		} catch {
			return null;
		}
		return points.sort((a, b) => a.time.localeCompare(b.time));
	}

	/** @param {any} r */
	const internalKey = (r) =>
		`${String(r.transactionHash ?? r.hash).toLowerCase()}:${r.index ?? r.traceId ?? ''}:${r.from}:${r.to}:${r.value}`;

	return {
		/**
		 * @param {object} params
		 * @param {import('./registry.js').EvmChain} params.chain
		 * @param {string} params.address
		 * @param {{ api: string }} params.endpoints already checked
		 * @param {boolean} [params.ownEndpoint] the wallet names its own API: that one is asked,
		 *   never Alchemy
		 * @param {string[]} [params.tokens] unlisted token contracts to book although only
		 *   received (#93)
		 */
		async history({ chain, address, endpoints, ownEndpoint = false, tokens: named = [] }) {
			if (!isEvmAddress(address)) {
				throw new WalletError(
					'not an EVM address (0x and 40 hex digits; mixed case must match its EIP-55 checksum)',
					'WALLET_ADDRESS',
					400
				);
			}
			const lower = address.toLowerCase();
			const wanted = [
				...new Set(
					(Array.isArray(named) ? named : [])
						.map((c) => String(c).toLowerCase())
						.filter((c) => /^0x[0-9a-f]{40}$/.test(c) && !Object.hasOwn(chain.tokens, c))
				)
			];
			const key = chain.alchemy && !ownEndpoint && alchemy ? await alchemy.key() : null;
			if (key) {
				const network = /** @type {import('./registry.js').AlchemyNetwork} */ (chain.alchemy);
				const read = await alchemyReader.read({
					chain,
					address: lower,
					key,
					baseUrl: (alchemy?.baseUrl ?? alchemyBaseUrl)(network.network),
					// Arbitrum and Optimism: Alchemy has no internal transfers there.
					blockscoutInternal: network.internal
						? undefined
						: async () => {
								await checkChain(endpoints.api, chain);
								return list(endpoints.api, 'txlistinternal', lower, internalKey);
							},
					tokens: wanted
				});
				const { entries, unknownTokens, unlistedTokens } = normalizeEvm(read, {
					address: lower,
					chain,
					tokens: wanted
				});
				const balances = balancesOf(chain, read.balances, unlistedTokens);
				return {
					source: /** @type {const} */ ('alchemy'),
					internalSource: network.internal ? 'alchemy' : 'blockscout',
					entries,
					balances,
					transactions: new Set(entries.map((e) => e.hash)).size,
					unknownAssets: unknownTokens.length,
					// transactions whose receipt has no status (before Byzantium): gas booked, value not
					unknownStatus: read.unknownStatus,
					history: {
						earliestHeight: 0,
						earliestTime: null,
						pruned: false,
						// Value moved before receipts had a status is not booked: the coin's
						// first movement may be among it.
						start: read.unknownStatus
							? { native: false, tokens: true, reason: 'unknown-status' }
							: FROM_THE_START
					},
					addressUrl: addressUrl(chain.explorer, address)
				};
			}
			await checkChain(endpoints.api, chain);
			const normal = await list(endpoints.api, 'txlist', lower, (r) =>
				String(r.hash).toLowerCase()
			);
			const internal = await list(endpoints.api, 'txlistinternal', lower, internalKey);
			const tokens = await list(endpoints.api, 'tokentx', lower, (r, occurrences) => {
				if (r.logIndex !== undefined && r.logIndex !== '') {
					return `${String(r.hash).toLowerCase()}:${r.logIndex}`;
				}
				// No log index in this API's answer: the same transfer twice in one
				// transaction is told apart by its order.
				const base = `${String(r.hash).toLowerCase()}:${r.contractAddress}:${r.from}:${r.to}:${r.value}`;
				const n = occurrences.get(base) ?? 0;
				occurrences.set(base, n + 1);
				return `${base}:${n}`;
			});
			const { entries, unknownTokens, unlistedTokens } = normalizeEvm(
				{ normal, internal, tokens },
				{ address: lower, chain, tokens: wanted }
			);

			/** @type {Map<string, bigint>} */
			const read = new Map();
			const nativeBalance = bigintOf(
				await call(endpoints.api, { module: 'account', action: 'balance', address: lower })
			);
			if (nativeBalance !== null) read.set('native', nativeBalance);
			// The listed tokens, and the unlisted ones booked (#93): one request each.
			for (const contract of [
				...Object.keys(chain.tokens),
				...unlistedTokens.map((t) => t.contract)
			]) {
				const amount = bigintOf(
					await call(endpoints.api, {
						module: 'account',
						action: 'tokenbalance',
						contractaddress: contract,
						address: lower
					})
				);
				if (amount !== null) read.set(contract, amount);
			}
			const balances = balancesOf(chain, read, unlistedTokens);
			const history = await coinBalanceHistory(endpoints.api, lower);
			return {
				source: /** @type {const} */ ('blockscout'),
				entries,
				balances,
				// The native coin's balance after each change, from the explorer (#287).
				...(history
					? {
							balanceHistory: [
								{ asset: chain.native.symbol, decimals: chain.native.decimals, points: history }
							]
						}
					: {}),
				transactions: new Set(entries.map((e) => e.hash)).size,
				unknownAssets: unknownTokens.length,
				history: { earliestHeight: 0, earliestTime: null, pruned: false, start: FROM_THE_START },
				addressUrl: addressUrl(chain.explorer, address)
			};
		}
	};
}

export { markSwaps };
// The address helpers live in evm-address.js (no reader, no Alchemy); here as before.
export { isEvmAddress, toChecksumAddress };

// ---- as ledger entries, for an Eigenbeleg or a Kontoauszug (from the
// Eigenbeleg agent's readers/evm.js): what an own address paid and received
// – the native coin and the tokens the chain lists – and the gas of every
// transaction it sent, also a failed one's; and the period. Through Alchemy
// only: the key is handed to each read (never kept, never in an answer or a
// log). Without a key the client would fall back to Blockscout, which answers
// only a few requests per half hour and IP; the reader refuses instead.

/** Market prices for the assets the chains list (ETH, USDC, ALEPH). */
const LEDGER_PRICE_AS = /** @type {Record<string, string>} */ ({
	ETH: 'ETH',
	USDC: 'USDC',
	ALEPH: 'ALEPH'
});

/** @param {unknown} key @returns {string} */
function needKey(key) {
	if (!isAlchemyKey(key)) throw new Error('this reader needs an Alchemy key');
	return /** @type {string} */ (key);
}

/**
 * The ledger reader for one EVM chain of the registry that Alchemy serves
 * (`CHAINS.ethereum`, `CHAINS.base`). The chain is handed in, so this module
 * stays free of the registry.
 *
 * @param {import('./registry.js').EvmChain} chain
 * @param {{ baseUrl?: (network: string) => string }} [o] tests: a fake Alchemy on 127.0.0.1
 */
export function evmReader(chain, { baseUrl } = {}) {
	if (chain?.kind !== 'evm' || !chain.alchemy)
		throw new Error(`no EVM chain ${chain?.id} with Alchemy`);
	const network = `${chain.name}-Netzwerk (Gas)`;

	/**
	 * A WalletEntry → the ledger entry a document books; the gas goes to the network,
	 * and is paid also when the transaction failed.
	 *
	 * @param {import('@le-space/ledger/wallet-entry').WalletEntry} e
	 * @param {string} account
	 */
	const toLedger = (e, account) => {
		const fee = e.type === 'fee';
		return fromWalletEntry(
			e,
			{ chain: chain.id, network: 'mainnet', account, priceAs: LEDGER_PRICE_AS[e.asset] ?? '' },
			{
				counterparty: fee ? chain.id : String(e.counterparty ?? ''),
				counterpartyLabel: fee ? network : String(e.counterpartyLabel ?? ''),
				success: fee ? true : e.success !== false
			}
		);
	};

	/** @param {{ account: string, fetch?: typeof fetch, alchemyKey?: string, tokens?: string[] }} p */
	const history = async ({ account, fetch: f = globalThis.fetch, alchemyKey, tokens }) => {
		if (!isEvmAddress(account))
			throw new Error(`not an ${chain.name} address (0x and 40 hex digits)`);
		const key = needKey(alchemyKey);
		const client = createEvmClient({
			fetch: f,
			alchemy: { key: async () => key, ...(baseUrl ? { baseUrl } : {}) }
		});
		const r = await client.history({
			chain,
			address: account,
			endpoints: chain.endpoints,
			...(tokens ? { tokens } : {})
		});
		return { all: sortEntries(r.entries.map((e) => toLedger(e, account))), balances: r.balances };
	};

	return {
		chain,
		toLedger,
		/**
		 * Ledger entries for an account and period. `tokens`: unlisted contracts to book although
		 * only received (#93).
		 * @param {{ account: string, from: string, to: string, fetch?: typeof fetch, alchemyKey?: string, tokens?: string[] }} p
		 */
		read: async (p) => (await history(p)).all.filter((e) => e.date >= p.from && e.date <= p.to),
		/**
		 * For a Kontoauszug: balances derived from today's balance less the movements since, as for
		 * Akash; one per asset – the native coin, the listed tokens, then each unlisted token
		 * booked, by its own balance (#93). `contracts`: the contract of each unlisted token in the
		 * balances, by its asset – also of one without a booking in the period, whose entries are not
		 * in the answer.
		 * @param {{ account: string, from: string, to: string, fetch?: typeof fetch, alchemyKey?: string, tokens?: string[] }} p
		 */
		statement: async (p) => {
			const { all, balances } = await history(p);
			/** @type {Record<string, string>} */
			const contracts = {};
			for (const b of /** @type {{ asset: string, contract?: string, listed?: false }[]} */ (
				balances
			))
				if (b.listed === false && b.contract) contracts[b.asset] = b.contract;
			return { ...derivedStatement(all, balances, p.from, p.to), contracts };
		},
		/** Alchemy answers for the chain with this key. @param {{ fetch?: typeof fetch, alchemyKey?: string }} [p] */
		probe: async ({ fetch: f = globalThis.fetch, alchemyKey } = {}) => {
			const key = needKey(alchemyKey);
			const alchemyNetwork = /** @type {import('./registry.js').AlchemyNetwork} */ (chain.alchemy);
			// The key is in the URL: no message here names the URL or passes on fetch's own.
			const res = await f(`${(baseUrl ?? alchemyBaseUrl)(alchemyNetwork.network)}/${key}`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] })
			}).catch(() => null);
			if (!res) throw new Error('Alchemy is not reachable');
			if (!res.ok) throw new Error(`Alchemy answered ${res.status}`);
			const body = await res.json().catch(() => null);
			const served =
				typeof body?.result === 'string' && /^0x[0-9a-f]+$/i.test(body.result)
					? Number(BigInt(body.result))
					: null;
			if (served !== chain.chainId)
				throw new Error(`Alchemy does not serve ${chain.name} (${chain.chainId}) here`);
			return { sample: `${alchemyNetwork.network} eth_chainId`, entries: 1 };
		},
		isAddress: isEvmAddress,
		/** One spelling per account: the EIP-55 checksum. @param {string} a */
		canonical: (a) => toChecksumAddress(a)
	};
}
