// A Cosmos SDK wallet, read only, by its address: every transfer in or out,
// the fees it paid, and its balance. Nyx (Nym) first; any chain in
// registry.js with kind `cosmos`.
//
// Where the data comes from:
//   - CometBFT RPC `tx_search` (JSON-RPC over POST), twice: once for
//     `transfer.sender='<address>'` and once for `transfer.recipient='…'`,
//     100 a page, oldest first, until `total_count`; merged by hash. A send,
//     a fee, a reward are `transfer` events; a delegation is not (see below),
//     but it pays its fee with one, so the first query finds it too. A failed
//     transaction still paid its fee.
//   - `header?height=` for the time of each block (cached per height).
//   - `status` for the oldest block the node still has: a pruned node does
//     not know older transactions, and the sync says so instead of
//     pretending the wallet was empty.
//   - REST `/cosmos/bank/v1beta1/balances/<address>` for the balance.
//   - the transaction's bytes for its memo (protobuf.js).
//
// How a transaction becomes entries:
//   - the fee: the `tx` event's `fee` and `fee_payer` (cosmos-sdk ≥ 0.46),
//     else the fee from the transaction's AuthInfo and the sender of the
//     transfer to the fee collector. It is an entry of its own, only when
//     this address paid it, and the transfer to the fee collector is not
//     counted a second time.
//   - a failed transaction (code ≠ 0) moved nothing but the fee.
//   - every other `transfer` event from or to the address, one entry per
//     coin, with the other side as counterparty. Several messages in one
//     transaction give several entries. A transfer to itself is none.
//     Events of cosmos-sdk < 0.47 that pack several transfers into one
//     event, and base64-encoded attributes (CometBFT 0.34), are read too.
//   - a delegation: the bank keeper's DelegateCoins spends from the address
//     and credits the bonded pool with `coin_spent` and `coin_received` but
//     no `transfer` (issue #135). Such a pair that no transfer follows is a
//     movement too. Chains older than cosmos-sdk 0.44 have no `coin_spent`;
//     there the `delegate` event says it, its amount maybe without a denom.
//   - the other side named when it is a module: rewards come from
//     `distribution`, a delegation goes to `bonded_tokens_pool`; an IBC
//     transfer names its receiver on the other chain.
// Denoms that are not in the chain's list (IBC vouchers `ibc/…`, factory
// tokens) are counted and left out.
//
// Tokens that come back when an unbonding ends are no transaction: the chain
// pays them out in the end-block of the first block at or after the
// undelegation's completion time, with a `complete_unbonding` event that
// names delegator, validator and amount (#1029). The completion time is in
// the undelegation's `unbond` event; the block is found by its time (a
// binary search over headers), and its `block_results` give the event. Such
// a return is an entry without a hash (`unbonding:<height>:<validator>:<asset>`).
// A node that no longer has that block cannot tell, and the return stays
// unread (counted).
//
// An archive node (`archive`, a CometBFT RPC that has every block) reads a
// transaction the node's window has lost by its height: `block` for its
// bytes (whose SHA-256 is its hash) and `block_results` for its events, in
// the same shape as tx_search – so it gives the same entries and ids. No
// transaction index is needed for that.
//
// Not seen: vesting. The balance shows it; the difference is for a person
// to look at.
//
// The log gets counts, never an address.

import { fromBase64, fromUtf8 } from '@le-space/ledger/bytes';
import { isCosmosAddress, moduleAddress } from './bech32.js';
import { decodeTx } from './protobuf.js';
import { addressUrl, createJsonFetcher, txUrl, unitsToDecimal, WalletError } from './core.js';
import { FROM_THE_START, startUnknown } from './history-start.js';

/** Module accounts a transfer may go to or come from, and how they are named. */
const MODULES = /** @type {const} */ ({
	fee_collector: 'Gebührensammler der Chain',
	distribution: 'Staking-Belohnungen (distribution)',
	bonded_tokens_pool: 'Staking (gebunden)',
	not_bonded_tokens_pool: 'Staking (ungebunden)',
	gov: 'Governance-Einlage',
	mint: 'Neu geprägt (mint)',
	// Akash: deployments' escrow, and burn-mint (BME) – AKT burnt for ACT, the
	// compute credit deployments are paid in, and back.
	escrow: 'Akash-Escrow (Deployment)',
	bme: 'Akash BME (AKT ↔ ACT)'
});

/** How an unlisted denom is named in a swap's text: `uact` → `ACT`. @param {string} denom */
export const denomLabel = (denom) =>
	/^u[a-z]{2,10}$/.test(denom) ? denom.slice(1).toUpperCase() : denom.slice(0, 20);

/**
 * A swap with the BME module (Akash burn-mint): what the wallet gave and got
 * in one transaction, one side a listed asset and the other usually ACT,
 * which is not listed. The listed legs become kind `swap`, as on the EVM
 * chains (evm.js markSwaps), and the fee names it. Changes the entries in place.
 *
 * @param {WalletEntry[]} entries one transaction's
 * @param {{ asset: string, amount: string, listed: false }[]} unlisted its unlisted moves, signed
 * @param {string} via
 */
export function markBmeSwap(entries, unlisted, via) {
	const legs = entries.filter((e) => e.kind === 'transfer');
	const side = (/** @type {boolean} */ out) => [
		...legs
			.filter((e) => e.amount.startsWith('-') === out)
			.map((e) => ({ asset: e.asset, amount: e.amount.replace(/^-/, ''), listed: true })),
		...unlisted
			.filter((u) => u.amount.startsWith('-') === out)
			.map((u) => ({ asset: u.asset, amount: u.amount.replace(/^-/, ''), listed: false }))
	];
	const gave = side(true);
	const got = side(false);
	if (!legs.length || !gave.length || !got.length) return;
	if (got.every((g) => gave.some((x) => x.asset === g.asset))) return;
	const gas = entries.find((e) => e.type === 'fee');
	const swap = {
		gave,
		got,
		via,
		...(gas ? { fee: { asset: gas.asset, amount: gas.amount.replace(/^-/, '') } } : {})
	};
	for (const e of legs) {
		e.kind = 'swap';
		e.swap = swap;
	}
	if (gas) gas.swap = swap;
}

const PER_PAGE = 100;
const COIN = /^(\d+)([a-zA-Z][a-zA-Z0-9/:._-]{1,127})$/;

/** @typedef {import('@le-space/ledger/wallet-entry').WalletEntry} WalletEntry */

/**
 * `1500unym,20unyx` → coins; null when it does not parse.
 *
 * @param {string} text
 * @returns {{ denom: string, amount: bigint }[] | null}
 */
export function parseCoins(text) {
	if (typeof text !== 'string') return null;
	if (!text.trim()) return [];
	/** @type {{ denom: string, amount: bigint }[]} */
	const coins = [];
	for (const part of text.split(',')) {
		const m = COIN.exec(part.trim());
		if (!m) return null;
		coins.push({ denom: m[2], amount: BigInt(m[1]) });
	}
	return coins;
}

export { unitsToDecimal };

/**
 * CometBFT 0.34 hands out event keys and values in base64; 0.37 and later
 * as text. Keys are short lower-case words, so text keys tell.
 *
 * @param {any[]} events
 * @returns {{ type: string, attributes: { key: string, value: string }[] }[]}
 */
export function readEvents(events) {
	const list = Array.isArray(events) ? events : [];
	const keys = list.flatMap((e) => (Array.isArray(e?.attributes) ? e.attributes : []));
	const plain = keys.every((a) => typeof a?.key === 'string' && /^[a-z_.]+$/.test(a.key));
	const read = (/** @type {unknown} */ v) =>
		typeof v !== 'string' ? '' : plain ? v : fromUtf8(fromBase64(v));
	return list.map((e) => ({
		type: String(e?.type ?? ''),
		attributes: (Array.isArray(e?.attributes) ? e.attributes : []).map((/** @type {any} */ a) => ({
			key: read(a?.key),
			value: read(a?.value)
		}))
	}));
}

/**
 * The transfers of a transaction's events: `{ sender, recipient, amount }`,
 * with where they stand – the event's index in the transaction and the
 * triple's within the event – so an entry keeps its id however the rest of
 * the transaction is read. One event may hold several (cosmos-sdk < 0.47); a
 * triple ends with its amount.
 *
 * @param {ReturnType<typeof readEvents>} events
 */
export function transfersOf(events) {
	/** @type {{ sender: string, recipient: string, amount: string, msgIndex: string | null, event: number, part: number }[]} */
	const out = [];
	events.forEach((event, index) => {
		if (event.type !== 'transfer') return;
		/** @type {Record<string, string>} */
		let current = {};
		let part = 0;
		const msgIndex = event.attributes.find((a) => a.key === 'msg_index')?.value ?? null;
		for (const { key, value } of event.attributes) {
			if (key === 'recipient' || key === 'sender') current[key] = value;
			if (key === 'amount') {
				out.push({
					sender: current.sender ?? '',
					recipient: current.recipient ?? '',
					amount: value,
					msgIndex,
					event: index,
					part: part++
				});
				current = {};
			}
		}
	});
	return out;
}

/**
 * Movements the bank keeper made without a `transfer` event – a delegation
 * (DelegateCoins) – in the same shape as `transfersOf`: a `coin_spent`
 * followed by a `coin_received` of the same amount, and then no `transfer`
 * (a send, a fee, a reward are followed by theirs). Without any `coin_spent`
 * in the transaction (cosmos-sdk < 0.44) the `delegate` events instead, the
 * delegator named in the event or as the staking message's only sender.
 *
 * @param {ReturnType<typeof readEvents>} events
 * @param {{ nativeDenom: string, bonded: string }} chain
 */
export function untransferredOf(events, { nativeDenom, bonded }) {
	/** @type {ReturnType<typeof transfersOf>} */
	const out = [];
	const value = (/** @type {typeof events[number] | undefined} */ e, /** @type {string} */ key) =>
		e?.attributes.find((a) => a.key === key)?.value;
	if (events.some((e) => e.type === 'coin_spent')) {
		events.forEach((spent, index) => {
			const received = events[index + 1];
			if (spent.type !== 'coin_spent' || received?.type !== 'coin_received') return;
			if (events[index + 2]?.type === 'transfer') return;
			const amount = value(spent, 'amount') ?? '';
			if (!amount || value(received, 'amount') !== amount) return;
			out.push({
				sender: value(spent, 'spender') ?? '',
				recipient: value(received, 'receiver') ?? '',
				amount,
				msgIndex: value(spent, 'msg_index') ?? null,
				event: index,
				part: 0
			});
		});
		return out;
	}
	const stakingSenders = [
		...new Set(
			events
				.filter((e) => e.type === 'message' && value(e, 'module') === 'staking')
				.flatMap((e) => e.attributes.filter((a) => a.key === 'sender').map((a) => a.value))
		)
	];
	events.forEach((e, index) => {
		if (e.type !== 'delegate') return;
		const delegator =
			value(e, 'delegator') ?? (stakingSenders.length === 1 ? stakingSenders[0] : '');
		const raw = value(e, 'amount') ?? '';
		if (!delegator || !raw) return;
		out.push({
			sender: delegator,
			recipient: bonded,
			amount: /^\d+$/.test(raw) ? `${raw}${nativeDenom}` : raw,
			msgIndex: value(e, 'msg_index') ?? null,
			event: index,
			part: 0
		});
	});
	return out;
}

/**
 * The undelegations of `address` in a transaction's events: the validator,
 * and when the tokens come back (`unbond.completion_time`). The delegator is
 * named in the event (cosmos-sdk ≥ 0.50), else it is the messages' only sender.
 *
 * @param {ReturnType<typeof readEvents>} events
 * @param {string} address
 * @returns {{ validator: string, completionTime: string }[]}
 */
export function unbondingsOf(events, address) {
	const value = (/** @type {typeof events[number]} */ e, /** @type {string} */ key) =>
		e.attributes.find((a) => a.key === key)?.value;
	const senders = [
		...new Set(
			events
				.filter((e) => e.type === 'message')
				.flatMap((e) => e.attributes.filter((a) => a.key === 'sender').map((a) => a.value))
		)
	];
	/** @type {{ validator: string, completionTime: string }[]} */
	const out = [];
	for (const e of events) {
		if (e.type !== 'unbond') continue;
		const delegator = value(e, 'delegator') ?? (senders.length === 1 ? senders[0] : '');
		const validator = value(e, 'validator') ?? '';
		const at = Date.parse(value(e, 'completion_time') ?? '');
		if (delegator !== address || !validator || Number.isNaN(at)) continue;
		out.push({ validator, completionTime: new Date(at).toISOString() });
	}
	return out;
}

/**
 * The unbondings a block's end paid out to `address`: its
 * `complete_unbonding` events (amount with its denom; before cosmos-sdk
 * 0.45 maybe without, then the chain's own).
 *
 * @param {ReturnType<typeof readEvents>} events the block's end-block (finalize-block) events
 * @param {string} address
 * @param {string} nativeDenom
 * @returns {{ validator: string, coins: { denom: string, amount: bigint }[] }[]}
 */
export function completedUnbondingsOf(events, address, nativeDenom) {
	/** @type {{ validator: string, coins: { denom: string, amount: bigint }[] }[]} */
	const out = [];
	for (const e of events) {
		if (e.type !== 'complete_unbonding') continue;
		const value = (/** @type {string} */ key) => e.attributes.find((a) => a.key === key)?.value;
		if (value('delegator') !== address) continue;
		const raw = value('amount') ?? '';
		const coins = parseCoins(/^\d+$/.test(raw) ? `${raw}${nativeDenom}` : raw);
		const validator = value('validator') ?? '';
		if (coins && validator) out.push({ validator, coins });
	}
	return out;
}

/**
 * The IBC packet a movement belongs to, `<destination channel>/<sequence>`:
 * of the last `recv_packet` event before it, in the same message where the
 * events name theirs. '' for any other movement. A packet a second relayer
 * delivers again moves nothing and has no movement here.
 *
 * @param {ReturnType<typeof readEvents>} events
 * @param {{ event: number, msgIndex: string | null }} move
 */
function packetOf(events, { event, msgIndex }) {
	for (let i = event - 1; i >= 0; i--) {
		if (events[i].type !== 'recv_packet') continue;
		const value = (/** @type {string} */ key) =>
			events[i].attributes.find((a) => a.key === key)?.value ?? '';
		if (msgIndex !== null && value('msg_index') && value('msg_index') !== msgIndex) return '';
		const channel = value('packet_dst_channel');
		const sequence = value('packet_sequence');
		return /^channel-\d+$/.test(channel) && /^\d+$/.test(sequence) ? `${channel}/${sequence}` : '';
	}
	return '';
}

/**
 * One transaction from tx_search → the entries of `address`.
 *
 * @param {any} raw an item of `result.txs`
 * @param {object} context
 * @param {string} context.address
 * @param {import('./cosmos-chains.js').CosmosChain} context.chain
 * @param {string} context.time ISO 8601 of its block
 * @returns {{ entries: WalletEntry[], unknownDenoms: string[], unbondings: { hash: string, height: number, validator: string, completionTime: string }[] }}
 */
export function normalizeCosmosTx(raw, { address, chain, time }) {
	const hash = String(raw?.hash ?? '').toUpperCase();
	if (!/^[0-9A-F]{64}$/.test(hash))
		throw new WalletError('a transaction without a hash', 'WALLET_DATA');
	const height = Number(raw?.height);
	const code = Number(raw?.tx_result?.code ?? 0);
	const events = readEvents(raw?.tx_result?.events);
	const decoded = decodeTx(raw?.tx);
	const memo = decoded?.memo ?? '';
	const feeCollector = moduleAddress(chain.bech32Prefix, 'fee_collector');
	/** @type {Map<string, string>} */
	const modules = new Map(
		Object.entries(MODULES).map(([name, label]) => [moduleAddress(chain.bech32Prefix, name), label])
	);
	const pools = {
		distribution: moduleAddress(chain.bech32Prefix, 'distribution'),
		bonded: moduleAddress(chain.bech32Prefix, 'bonded_tokens_pool'),
		notBonded: moduleAddress(chain.bech32Prefix, 'not_bonded_tokens_pool')
	};
	const explorerUrl = txUrl(chain.explorer, hash);
	const date = time.slice(0, 10);
	/** @type {WalletEntry[]} */
	const entries = [];
	/** @type {string[]} */
	const unknownDenoms = [];
	/** @type {{ asset: string, amount: string, listed: false }[]} moves of unlisted denoms (a BME swap's ACT) */
	const unlisted = [];
	const bme = moduleAddress(chain.bech32Prefix, 'bme');
	let withBme = false;

	const txEvent = (/** @type {string} */ key) =>
		events
			.find((e) => e.type === 'tx' && e.attributes.some((a) => a.key === key))
			?.attributes.find((a) => a.key === key)?.value;

	let transfers = transfersOf(events);
	// The fee and who paid it. The fee transfer is the ante handler's: to the
	// fee collector, outside any message (no msg_index), from the payer the
	// `tx` event names – recognised by where it stands, not by its amount
	// text, which need not be spelt as the fee is.
	const namedPayer = txEvent('fee_payer') ?? null;
	const feeTransfer = transfers.find(
		(t) =>
			t.recipient === feeCollector &&
			t.msgIndex === null &&
			(namedPayer === null || t.sender === namedPayer)
	);
	const payer = namedPayer ?? feeTransfer?.sender ?? '';
	if (feeTransfer) transfers = transfers.filter((t) => t !== feeTransfer);
	const feeText =
		txEvent('fee') ??
		((decoded?.fee ?? []).map((c) => `${c.amount}${c.denom}`).join(',') ||
			feeTransfer?.amount ||
			'');
	const feeCoins = parseCoins(feeText) ?? [];

	/**
	 * Ids that stay what they are when the rest of the transaction is read
	 * differently (a denom listed later, another entry found): the fee
	 * `<hash>:fee` (in another denom than the chain's own `<hash>:fee:<asset>`),
	 * a transfer `<hash>:m<msg_index>:e<event>.<triple>:<asset>`.
	 *
	 * @param {string} id
	 * @param {Omit<WalletEntry, 'id' | 'hash' | 'height' | 'time' | 'date' | 'explorerUrl' | 'memo'>} e
	 */
	const push = (id, e) => {
		entries.push({ id, hash, height, time, date, memo, explorerUrl, ...e });
	};

	/** @param {{ denom: string, amount: bigint }} coin */
	const assetOf = (coin) => {
		const asset = Object.hasOwn(chain.denoms, coin.denom) ? chain.denoms[coin.denom] : null;
		if (!asset) unknownDenoms.push(coin.denom);
		return asset;
	};

	if (payer === address) {
		for (const coin of feeCoins) {
			const asset = assetOf(coin);
			if (!asset || coin.amount === 0n) continue;
			push(coin.denom === chain.nativeDenom ? `${hash}:fee` : `${hash}:fee:${asset.symbol}`, {
				type: 'fee',
				kind: 'fee',
				asset: asset.symbol,
				amount: unitsToDecimal(-coin.amount, asset.decimals),
				decimals: asset.decimals,
				counterparty: '',
				counterpartyLabel: '',
				success: code === 0
			});
		}
	}
	if (code !== 0) return { entries, unknownDenoms, unbondings: [] };

	const ibcEvent = events.find((e) => e.type === 'ibc_transfer');
	const ibcReceiver = ibcEvent?.attributes.find((a) => a.key === 'receiver')?.value ?? '';
	// The IBC message's own memo (MsgTransfer.memo, in the event too) – where a
	// wallet's swap puts its plan; the transaction's memo stays empty (#170).
	const ibcMemo = ibcEvent?.attributes.find((a) => a.key === 'memo')?.value ?? '';
	for (const t of [
		...transfers,
		...untransferredOf(events, { nativeDenom: chain.nativeDenom, bonded: pools.bonded })
	]) {
		const out = t.sender === address;
		const into = t.recipient === address;
		if (out === into) continue; // not ours, or to itself
		const other = out ? t.recipient : t.sender;
		const label = modules.get(other) ?? '';
		const coins = parseCoins(t.amount);
		if (!coins) throw new WalletError('a transfer amount that does not parse', 'WALLET_DATA');
		const kind =
			!out && other === pools.distribution
				? 'reward'
				: other === pools.bonded || other === pools.notBonded
					? 'stake'
					: out && ibcReceiver && !label
						? 'ibc'
						: 'transfer';
		if (other === bme) withBme = true;
		const packet = into && kind === 'transfer' ? packetOf(events, t) : '';
		for (const coin of coins) {
			const asset = assetOf(coin);
			if (!asset && coin.amount > 0n) {
				unlisted.push({
					asset: denomLabel(coin.denom),
					amount: unitsToDecimal(out ? -coin.amount : coin.amount, 6),
					listed: false
				});
			}
			if (!asset || coin.amount === 0n) continue;
			push(`${hash}:m${t.msgIndex ?? 'x'}:e${t.event}.${t.part}:${asset.symbol}`, {
				type: out ? 'sent' : 'received',
				kind,
				asset: asset.symbol,
				amount: unitsToDecimal(out ? -coin.amount : coin.amount, asset.decimals),
				decimals: asset.decimals,
				counterparty: kind === 'ibc' ? ibcReceiver : other,
				counterpartyLabel: kind === 'ibc' ? 'IBC-Transfer' : label,
				...(packet ? { packet } : {}),
				...(kind === 'ibc' && ibcMemo ? { ibcMemo: ibcMemo.slice(0, 20_000) } : {}),
				success: true
			});
		}
	}
	if (withBme) markBmeSwap(entries, unlisted, MODULES.bme);
	const unbondings = unbondingsOf(events, address).map((u) => ({ hash, height, ...u }));
	return { entries, unknownDenoms, unbondings };
}

/** Upper-case hex SHA-256 of a transaction's bytes: its hash. @param {string} b64 */
async function txHash(b64) {
	const digest = await globalThis.crypto.subtle.digest('SHA-256', new Uint8Array(fromBase64(b64)));
	return [...new Uint8Array(digest)]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('')
		.toUpperCase();
}

/** `1814400s` → ms; null when it does not parse. @param {unknown} text */
function durationMs(text) {
	const m = /^(\d+)(?:\.(\d{1,9}))?s$/.exec(String(text ?? ''));
	return m ? Number(m[1]) * 1000 + Math.floor(Number(`0.${m[2] ?? '0'}`) * 1000) : null;
}

/**
 * @param {object} [options]
 * @param {typeof fetch} [options.fetch]
 * @param {number} [options.timeoutMs]
 * @param {number} [options.maxPages] per query; beyond that the sync stops with an error
 * @param {(ms: number) => Promise<void>} [options.sleep]
 */
export function createCosmosClient({ fetch: f = fetch, timeoutMs, maxPages = 200, sleep } = {}) {
	const getJson = createJsonFetcher({ fetch: f, timeoutMs, sleep });

	/**
	 * @param {string} rpc
	 * @param {string} method
	 * @param {Record<string, string | boolean>} params CometBFT: integers as strings, bools as bools
	 */
	async function rpcCall(rpc, method, params) {
		const body = await getJson(
			`${rpc}/`,
			{
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
			},
			// "Internal error" with a timeout inside is a busy node, not a bad question.
			{ retryIf: (b) => /timed out|timeout|too many/i.test(String(b?.error?.data ?? '')) }
		);
		if (body?.error) {
			// A message may quote the query, and with it the address: bech32 strings go.
			const detail = String(body.error.data ?? body.error.message ?? '')
				.replace(/[a-z]{1,20}1[02-9ac-hj-np-z]{20,}/gi, '…')
				.slice(0, 120);
			throw new WalletError(`the node refused ${method}: ${detail}`, 'WALLET_RPC');
		}
		if (!body || typeof body !== 'object' || !('result' in body)) {
			throw new WalletError(`the node answered ${method} without a result`, 'WALLET_RPC');
		}
		return body.result;
	}

	/**
	 * A node's block times, cached: `header`, else `block` (older nodes).
	 *
	 * @param {string} rpc
	 */
	function blockTimes(rpc) {
		/** @type {Map<number, string>} */
		const times = new Map();
		return async (/** @type {number} */ height) => {
			const known = times.get(height);
			if (known) return known;
			let header;
			try {
				header = (await rpcCall(rpc, 'header', { height: String(height) }))?.header;
			} catch {
				header = (await rpcCall(rpc, 'block', { height: String(height) }))?.block?.header;
			}
			const time = Date.parse(String(header?.time ?? ''));
			if (Number.isNaN(time)) {
				throw new WalletError(`no time for block ${height}`, 'WALLET_DATA');
			}
			const iso = new Date(time).toISOString();
			times.set(height, iso);
			return iso;
		};
	}

	/**
	 * What came back when undelegations ended (#1029): for each, the first
	 * block at or after its completion time, and in that block's end the
	 * `complete_unbonding` event for the address and its validator – one
	 * event, and one entry, for all of a validator's unbondings that end in
	 * the same block. Without a completion time (an undelegation the indexer
	 * read) it is the transaction's time plus the chain's unbonding period;
	 * only the event's amount is booked, so a wrong guess books nothing.
	 *
	 * @param {object} p
	 * @param {import('./cosmos-chains.js').CosmosChain} p.chain
	 * @param {string} p.address
	 * @param {string} p.rpc
	 * @param {string} [p.rest] for the unbonding period
	 * @param {number} [p.floor] the lowest block the node has
	 * @param {{ hash: string, height: number, validator: string, completionTime?: string, time?: string }[]} p.unbondings
	 * @returns {Promise<{ entries: WalletEntry[], pending: number, unread: number }>}
	 */
	async function unbondingReturns({ chain, address, rpc, rest, floor = 1, unbondings }) {
		/** @type {WalletEntry[]} */
		const entries = [];
		let pending = 0;
		let unread = 0;
		if (!unbondings.length) return { entries, pending, unread };
		const timeAt = blockTimes(rpc);
		const ms = async (/** @type {number} */ h) => Date.parse(await timeAt(h));
		let latest = 0;
		let latestMs = 0;
		try {
			const status = await rpcCall(rpc, 'status', {});
			latest = Number(status?.sync_info?.latest_block_height ?? 0);
			latestMs = await ms(latest);
		} catch {
			return { entries, pending, unread: unbondings.length };
		}
		/** @type {number | null | undefined} */
		let period;
		const periodMs = async () => {
			if (period === undefined) {
				period = rest
					? await getJson(`${rest}/cosmos/staking/v1beta1/params`)
							.then((b) => durationMs(b?.params?.unbonding_time))
							.catch(() => null)
					: null;
			}
			return period;
		};
		/** @type {Map<number, Set<string>>} completion height → validators */
		const byHeight = new Map();
		for (const u of unbondings) {
			let at = Date.parse(u.completionTime ?? '');
			if (Number.isNaN(at)) {
				const p = await periodMs();
				const t = Date.parse(u.time ?? '');
				if (p === null || Number.isNaN(t)) {
					unread++;
					continue;
				}
				at = t + p;
			}
			if (at > latestMs) {
				pending++; // still unbonding
				continue;
			}
			try {
				// The smallest height whose time is at or after `at`; the
				// undelegation's own block lies before it.
				let lo = Math.max(u.height, floor);
				if (lo > u.height && (await ms(lo)) >= at) throw new Error('before the node');
				let hi = latest;
				while (hi - lo > 1) {
					const mid = Math.floor((lo + hi) / 2);
					if ((await ms(mid)) >= at) hi = mid;
					else lo = mid;
				}
				const set = byHeight.get(hi) ?? new Set();
				set.add(u.validator);
				byHeight.set(hi, set);
			} catch {
				unread++;
			}
		}
		const notBonded = moduleAddress(chain.bech32Prefix, 'not_bonded_tokens_pool');
		for (const [height, validators] of [...byHeight].sort((a, b) => a[0] - b[0])) {
			let done;
			let time;
			try {
				const r = await rpcCall(rpc, 'block_results', { height: String(height) });
				done = completedUnbondingsOf(
					readEvents([...(r?.finalize_block_events ?? []), ...(r?.end_block_events ?? [])]),
					address,
					chain.nativeDenom
				);
				time = await timeAt(height);
			} catch {
				unread += validators.size;
				continue;
			}
			for (const validator of validators) {
				const found = done.find((d) => d.validator === validator);
				if (!found) {
					unread++;
					continue;
				}
				for (const coin of found.coins) {
					const asset = Object.hasOwn(chain.denoms, coin.denom) ? chain.denoms[coin.denom] : null;
					if (!asset || coin.amount === 0n) continue;
					entries.push({
						id: `unbonding:${height}:${validator}:${asset.symbol}`,
						hash: '',
						height,
						time,
						date: time.slice(0, 10),
						type: 'received',
						kind: 'stake',
						asset: asset.symbol,
						amount: unitsToDecimal(coin.amount, asset.decimals),
						decimals: asset.decimals,
						counterparty: notBonded,
						counterpartyLabel: MODULES.not_bonded_tokens_pool,
						memo: '',
						success: true,
						explorerUrl: ''
					});
				}
			}
		}
		return { entries, pending, unread };
	}

	return {
		unbondingReturns,

		/**
		 * Transactions the node's window has lost, read by their height from an
		 * archive node: `block` for the bytes, `block_results` for the events –
		 * the same entries and ids as tx_search would give. A height the node
		 * cannot answer is left out (`failed`), its transactions unread.
		 *
		 * @param {object} p
		 * @param {import('./cosmos-chains.js').CosmosChain} p.chain
		 * @param {string} p.address
		 * @param {string} p.rpc the archive node, checked
		 * @param {{ hash: string, height: number }[]} p.txs
		 */
		async archived({ chain, address, rpc, txs }) {
			const status = await rpcCall(rpc, 'status', {});
			if (String(status?.node_info?.network ?? '') !== chain.chainId) {
				throw new WalletError(
					'the archive node belongs to another chain',
					'WALLET_WRONG_CHAIN',
					400
				);
			}
			/** @type {Map<number, Set<string>>} */
			const byHeight = new Map();
			for (const t of txs) {
				const set = byHeight.get(t.height) ?? new Set();
				set.add(t.hash.toUpperCase());
				byHeight.set(t.height, set);
			}
			/** @type {WalletEntry[]} */
			const entries = [];
			/** @type {ReturnType<typeof normalizeCosmosTx>['unbondings']} */
			const unbondings = [];
			/** @type {Set<string>} */
			const read = new Set();
			/** @type {Set<string>} */
			const unknown = new Set();
			let failed = 0;
			for (const [height, wanted] of [...byHeight].sort((a, b) => a[0] - b[0])) {
				try {
					const block = (await rpcCall(rpc, 'block', { height: String(height) }))?.block;
					const results = (await rpcCall(rpc, 'block_results', { height: String(height) }))
						?.txs_results;
					const bytes = Array.isArray(block?.data?.txs) ? block.data.txs : [];
					const ms = Date.parse(String(block?.header?.time ?? ''));
					if (!Array.isArray(results) || results.length !== bytes.length || Number.isNaN(ms)) {
						throw new WalletError(`block ${height} without its results`, 'WALLET_DATA');
					}
					const time = new Date(ms).toISOString();
					for (let i = 0; i < bytes.length; i++) {
						const hash = await txHash(String(bytes[i]));
						if (!wanted.has(hash)) continue;
						const r = normalizeCosmosTx(
							{
								hash,
								height: String(height),
								tx: bytes[i],
								tx_result: { code: results[i]?.code ?? 0, events: results[i]?.events ?? [] }
							},
							{ address, chain, time }
						);
						entries.push(...r.entries);
						unbondings.push(...r.unbondings);
						for (const d of r.unknownDenoms) unknown.add(d);
						read.add(hash);
					}
				} catch {
					failed += wanted.size;
				}
			}
			return { entries, unbondings, read, unknownAssets: unknown.size, failed };
		},

		/**
		 * @param {object} params
		 * @param {import('./cosmos-chains.js').CosmosChain} params.chain
		 * @param {string} params.address
		 * @param {{ rpc: string, rest: string }} params.endpoints already checked
		 */
		async history({ chain, address, endpoints }) {
			if (!isCosmosAddress(address, chain.bech32Prefix)) {
				throw new WalletError(
					`not a ${chain.name} address (bech32, prefix ${chain.bech32Prefix}1…)`,
					'WALLET_ADDRESS',
					400
				);
			}
			const status = await rpcCall(endpoints.rpc, 'status', {});
			const network = String(status?.node_info?.network ?? '');
			if (network !== chain.chainId) {
				throw new WalletError(
					`the node belongs to chain "${network.slice(0, 40)}", not ${chain.chainId}`,
					'WALLET_WRONG_CHAIN',
					400
				);
			}
			// `/status` is not to be trusted here: a node restored from a snapshot
			// says 0 and still refuses old blocks. Asking for block 1 tells: "height 1
			// is not available, lowest height is N" (issue #105).
			let earliestHeight = Number(status?.sync_info?.earliest_block_height ?? 0);
			let earliestTime = String(status?.sync_info?.earliest_block_time ?? '') || null;
			// Whether the node gave block 1 itself: only then is its beginning the chain's.
			let fromGenesis = false;
			if (earliestHeight <= 1) {
				try {
					await rpcCall(endpoints.rpc, 'header', { height: '1' });
					earliestHeight = 1;
					fromGenesis = true;
				} catch (/** @type {any} */ error) {
					const lowest = /lowest height is (\d+)/.exec(String(error?.message ?? ''));
					if (lowest) {
						earliestHeight = Number(lowest[1]);
						earliestTime = null;
					}
				}
			}

			/** @type {Map<string, any>} */
			const txs = new Map();
			for (const key of ['transfer.sender', 'transfer.recipient']) {
				for (let page = 1; ; page++) {
					if (page > maxPages) {
						throw new WalletError(
							`more than ${maxPages * PER_PAGE} transactions; not synchronised`,
							'WALLET_TOO_MANY'
						);
					}
					const result = await rpcCall(endpoints.rpc, 'tx_search', {
						query: `${key}='${address}'`,
						// CometBFT's JSON-RPC takes integers as strings, but a bool must be a
						// JSON bool: "false" is refused ("cannot unmarshal string into Go
						// value of type bool").
						prove: false,
						page: String(page),
						per_page: String(PER_PAGE),
						order_by: 'asc'
					});
					const batch = Array.isArray(result?.txs) ? result.txs : [];
					for (const tx of batch) txs.set(String(tx.hash).toUpperCase(), tx);
					const total = Number(result?.total_count ?? 0);
					if (!batch.length || page * PER_PAGE >= total) break;
				}
			}

			const timeOf = blockTimes(endpoints.rpc);

			/** @type {WalletEntry[]} */
			const entries = [];
			/** @type {ReturnType<typeof normalizeCosmosTx>['unbondings']} */
			const unbondings = [];
			/** @type {Set<string>} */
			const unknown = new Set();
			const ordered = [...txs.values()].sort(
				(a, b) => Number(a.height) - Number(b.height) || Number(a.index ?? 0) - Number(b.index ?? 0)
			);
			for (const raw of ordered) {
				const height = Number(raw.height);
				if (!Number.isSafeInteger(height) || height <= 0) {
					throw new WalletError('a transaction without a height', 'WALLET_DATA');
				}
				const result = normalizeCosmosTx(raw, { address, chain, time: await timeOf(height) });
				entries.push(...result.entries);
				unbondings.push(...result.unbondings);
				for (const d of result.unknownDenoms) unknown.add(d);
			}
			// What the undelegations it read gave back when they ended (#1029).
			const returned = await unbondingReturns({
				chain,
				address,
				rpc: endpoints.rpc,
				rest: endpoints.rest,
				floor: Math.max(earliestHeight, 1),
				unbondings
			});
			entries.push(...returned.entries);
			entries.sort((a, b) => a.height - b.height);

			const bank = await getJson(
				`${endpoints.rest}/cosmos/bank/v1beta1/balances/${encodeURIComponent(address)}?pagination.limit=1000`
			);
			if (!Array.isArray(bank?.balances)) {
				throw new WalletError('the REST API answered the balance without balances', 'WALLET_NODE');
			}
			const balances = bank.balances.flatMap((/** @type {any} */ b) => {
				const asset = Object.hasOwn(chain.denoms, b?.denom) ? chain.denoms[b.denom] : null;
				if (!asset || !/^\d+$/.test(String(b.amount))) return [];
				return [
					{
						asset: asset.symbol,
						amount: unitsToDecimal(BigInt(b.amount), asset.decimals),
						decimals: asset.decimals
					}
				];
			});

			if (earliestHeight > 1 && !earliestTime) {
				earliestTime = await timeOf(earliestHeight).catch(() => null);
			}

			return {
				entries,
				balances,
				transactions: txs.size,
				unknownAssets: unknown.size,
				history: {
					earliestHeight,
					earliestTime,
					// A node that starts after block 1 has forgotten older transactions.
					pruned: earliestHeight > 1,
					// Block 1 asked for and not given, without the node naming its lowest:
					// not known to be pruned, and not proven to reach back either.
					start:
						earliestHeight > 1
							? startUnknown('pruned')
							: fromGenesis
								? FROM_THE_START
								: startUnknown('unverified'),
					// Undelegations whose tokens came back, are still unbonding, or
					// whose end the node cannot tell (#1029).
					unbonding: {
						returned: returned.entries.length,
						pending: returned.pending,
						unread: returned.unread
					}
				},
				addressUrl: addressUrl(chain.explorer, address)
			};
		}
	};
}
