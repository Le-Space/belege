// Akash's older history from the Akash Console indexer (issue #105, part 4).
//
// Every public Akash node is pruned: it knows a few weeks or months of
// transactions. The indexer behind console.akash.network (run by the Akash
// team, open source: akash-network/console) knows every transaction since
// mainnet-2 (March 2021), without a key:
//   - `/v1/addresses/<address>/transactions/<skip>/<limit>`: the address's
//     transactions, newest first, with `hasMore` (since October 2026; before,
//     with `count` – both are read);
//   - `/v1/transactions/<hash>`: one transaction with its decoded messages,
//     its signers and its fee (in uakt).
// It is used only for what the node no longer has: transactions below the
// node's lowest height (cosmos.js `history.earliestHeight`). The node stays
// the source for everything it knows, since its events are exact.
//
// What the indexer does not have are events, and so no amount that only an
// event carries: the rewards a withdrawal pays (the message has none), the
// rewards a delegation, undelegation or redelegation withdraws on the way,
// escrow refunds and lease payouts, whatever an authz MsgExec does. Those
// transactions are counted (`unknownAmounts`) and named (`withoutAmounts`,
// each with the kinds of amount it lacks – `kinds` – and the deployments it
// closed – `closes`). wallets.js fills in what the chain's state still
// tells: what the BME module paid out (akash-bme.js) and what a closed
// deployment's escrow paid back (akash-deployments.js `escrowRefund`). With
// an archive node it reads the rest from its blocks (cosmos.js `archived`,
// #1029); without, they are not booked and the balance check on the wallet
// card shows the gap. An undelegation is named too
// (`unbondings`), for the tokens that come back when it ends. What is booked comes from the
// message: sends, multi-sends, IBC transfers out and in, delegations, escrow
// deposits from the balance, governance deposits – and the fee of every
// transaction the address signed first.
//
// Entry ids: the fee `<hash>:fee`, as cosmos.js; a message
// `<hash>:c<message>.<part>:<asset>`. When the node's window moves on, a
// transaction first read from the node is later read from here; the app
// keeps the id it was booked under (wallet-sync.js reconcileSourceIds).
//
// An IBC packet may be delivered twice: two relayers each sign a
// MsgRecvPacket for it, both transactions succeed, only the first moves
// anything. The messages do not tell which; the entries name their packet
// (`packet`), and only the earliest delivery is kept (`oncePerPacket`).
//
// The log gets counts, never an address.

import { fromBase64, fromUtf8 } from '@le-space/ledger/bytes';
import { moduleAddress } from './bech32.js';
import { cleanArrivals, findArrivals } from './akash-arrivals.js';
import { createJsonFetcher, txUrl, WalletError } from './core.js';
import { unitsToDecimal } from './cosmos.js';

const PER_PAGE = 100;
const HASH = /^[0-9A-F]{64}$/;

/**
 * @typedef {'staking' | 'escrow' | 'market' | 'bme' | 'authz' | 'ibc'} UnknownKind what kind of amount a
 *   transaction lacks here: staking rewards; a closed deployment's escrow paid back; a lease's or a bid's
 *   payout or deposit; AKT the BME module paid out; whatever an authz MsgExec did; an IBC transfer refunded
 */

/** Messages whose effect on the balance only events tell, and what kind of amount that is. */
const AMOUNT_IN_EVENTS = /** @type {Map<string, UnknownKind>} */ (
	new Map([
		['MsgWithdrawDelegatorReward', 'staking'],
		['MsgWithdrawValidatorCommission', 'staking'],
		['MsgUndelegate', 'staking'],
		['MsgBeginRedelegate', 'staking'],
		['MsgCancelUnbondingDelegation', 'staking'],
		['MsgExec', 'authz'],
		// ACT burnt for AKT: the AKT is paid out in a later block's end.
		['MsgBurnACT', 'bme'],
		['MsgCloseGroup', 'market'],
		['MsgCloseLease', 'market'],
		['MsgWithdrawLease', 'market'],
		['MsgCreateBid', 'market'],
		['MsgCloseBid', 'market'],
		['MsgAcknowledgement', 'ibc'],
		['MsgTimeout', 'ibc']
	])
);

/** A deployment's sequence from a message's id: `{ dseq }`, or an escrow account's `{ scope, xid: '<owner>/<dseq>' }`. @param {any} id */
function dseqOf(id) {
	const dseq = str(id?.dseq) || (typeof id?.dseq === 'number' ? String(id.dseq) : '');
	if (/^\d+$/.test(dseq)) return dseq;
	const xid = str(id?.xid).split('/');
	return (!id?.scope || id.scope === 'deployment') && /^\d+$/.test(xid[1] ?? '') ? xid[1] : '';
}

/** @param {unknown} v */
const str = (v) => (typeof v === 'string' ? v : '');

/** A coin as the indexer decodes it; null unless its amount is an integer. @param {any} c */
function coin(c) {
	const amount = str(c?.amount);
	const denom = str(c?.denom);
	return /^\d+$/.test(amount) && denom ? { denom, amount: BigInt(amount) } : null;
}

/**
 * Which IBC packet a message delivers: `<destination channel>/<sequence>`;
 * '' where it does not say.
 *
 * @param {any} packet
 */
function packetId(packet) {
	const channel = str(packet?.destinationChannel ?? packet?.destination_channel);
	const raw = packet?.sequence;
	// A 64-bit number may come as text, a number or its two halves.
	const sequence =
		typeof raw?.low === 'number'
			? String((BigInt(raw.high >>> 0) << 32n) | BigInt(raw.low >>> 0))
			: String(raw ?? '');
	return /^channel-\d+$/.test(channel) && /^\d+$/.test(sequence) ? `${channel}/${sequence}` : '';
}

/**
 * Entries with every IBC packet counted once: of several transactions that
 * deliver the same one, the earliest, by height and then by its place in the
 * block. The others moved nothing.
 *
 * @template {import('@le-space/ledger/wallet-entry').WalletEntry} T
 * @param {T[]} entries
 * @param {(height: number) => Promise<string[]>} orderOf a block's transactions by hash, in its order;
 *   asked only where two deliveries are in one block
 * @returns {Promise<T[]>}
 */
export async function oncePerPacket(entries, orderOf) {
	/** @type {Map<string, T>} */
	const first = new Map();
	for (const e of entries) {
		if (!e.packet) continue;
		const other = first.get(e.packet);
		if (!other) {
			first.set(e.packet, e);
			continue;
		}
		if (other.hash === e.hash) continue;
		let earlier = e.height < other.height;
		if (e.height === other.height) {
			const order = await orderOf(e.height).catch(() => /** @type {string[]} */ ([]));
			const [a, b] = [order.indexOf(e.hash), order.indexOf(other.hash)];
			// Without the block's order still the same choice on every sync.
			earlier = a >= 0 && b >= 0 ? a < b : e.hash < other.hash;
		}
		if (earlier) first.set(e.packet, e);
	}
	return entries.filter((e) => !e.packet || first.get(e.packet) === e);
}

/** @param {any} list */
const coins = (list) => (Array.isArray(list) ? list : [list]).map(coin).filter((c) => c !== null);

/**
 * An IBC packet's fungible-token data: `{ denom, amount, sender, receiver }`.
 * A denom that starts with the packet's source port and channel is ours
 * coming home; any other is a voucher of another chain.
 *
 * @param {any} packet
 */
function packetTransfer(packet) {
	try {
		const data = JSON.parse(fromUtf8(fromBase64(str(packet?.data))));
		const prefix = `${str(packet?.sourcePort ?? packet?.source_port)}/${str(packet?.sourceChannel ?? packet?.source_channel)}/`;
		const denom = str(data?.denom);
		const amount = str(data?.amount);
		if (!denom || !/^\d+$/.test(amount)) return null;
		return {
			denom: denom.startsWith(prefix) ? denom.slice(prefix.length) : `ibc-voucher:${denom}`,
			amount: BigInt(amount),
			sender: str(data?.sender),
			receiver: str(data?.receiver)
		};
	} catch {
		return null;
	}
}

/**
 * One transaction as `/v1/transactions/<hash>` hands it out → the entries of
 * `address`.
 *
 * @param {any} tx
 * @param {{ address: string, chain: import('./cosmos-chains.js').CosmosChain }} context
 * @returns {{ entries: import('./cosmos.js').WalletEntry[], unknownDenoms: string[], unknownAmount: boolean, unknownKinds: UnknownKind[], closes: { dseq: string, message: number }[], unbondings: { hash: string, height: number, validator: string, time: string }[] }}
 *   `unknownKinds`: what kinds of amount it lacks (empty unless `unknownAmount`); `closes`: the
 *   deployments of the address it closed
 */
export function normalizeConsoleTx(tx, { address, chain }) {
	const hash = str(tx?.hash).toUpperCase();
	if (!HASH.test(hash)) throw new WalletError('a transaction without a hash', 'WALLET_DATA');
	const height = Number(tx?.height);
	const ms = Date.parse(str(tx?.datetime));
	if (!Number.isSafeInteger(height) || height <= 0 || Number.isNaN(ms)) {
		throw new WalletError('a transaction without a height or time', 'WALLET_DATA');
	}
	const time = new Date(ms).toISOString();
	const date = time.slice(0, 10);
	const memo = str(tx?.memo);
	const explorerUrl = txUrl(chain.explorer, hash);
	const bonded = moduleAddress(chain.bech32Prefix, 'bonded_tokens_pool');
	/** @type {import('./cosmos.js').WalletEntry[]} */
	const entries = [];
	/** @type {string[]} */
	const unknownDenoms = [];
	/** @type {Set<UnknownKind>} */
	const lacks = new Set();
	/** @type {{ dseq: string, message: number }[]} */
	const closes = [];
	/** @type {{ hash: string, height: number, validator: string, time: string }[]} undelegations, without their completion time */
	const unbondings = [];
	const done = () => ({
		entries,
		unknownDenoms,
		unknownAmount: lacks.size > 0,
		unknownKinds: [...lacks].sort(),
		closes,
		unbondings
	});

	/** @param {{ denom: string, amount: bigint }} c */
	const assetOf = (c) => {
		const asset = Object.hasOwn(chain.denoms, c.denom) ? chain.denoms[c.denom] : null;
		if (!asset) unknownDenoms.push(c.denom);
		return asset;
	};

	/**
	 * @param {string} id
	 * @param {{ denom: string, amount: bigint }} c
	 * @param {{ out: boolean, kind: import('./cosmos.js').WalletEntry['kind'], counterparty: string, counterpartyLabel?: string, deployment?: string, packet?: string }} how
	 */
	const push = (
		id,
		c,
		{ out, kind, counterparty, counterpartyLabel = '', deployment = '', packet = '' }
	) => {
		const asset = assetOf(c);
		if (!asset || c.amount === 0n) return;
		entries.push({
			id: `${id}:${asset.symbol}`,
			hash,
			height,
			time,
			date,
			type: out ? 'sent' : 'received',
			kind,
			asset: asset.symbol,
			amount: unitsToDecimal(out ? -c.amount : c.amount, asset.decimals),
			decimals: asset.decimals,
			counterparty,
			counterpartyLabel,
			...(deployment ? { deployment } : {}),
			...(packet ? { packet } : {}),
			memo,
			success: true,
			explorerUrl
		});
	};

	// The fee: in uakt, paid by the first signer.
	const signers = Array.isArray(tx?.signers) ? tx.signers.map(str) : [];
	const fee = Number(tx?.fee);
	if (signers[0] === address && Number.isSafeInteger(fee) && fee > 0) {
		const asset = chain.denoms[chain.nativeDenom];
		entries.push({
			id: `${hash}:fee`,
			hash,
			height,
			time,
			date,
			type: 'fee',
			kind: 'fee',
			asset: asset.symbol,
			amount: unitsToDecimal(-BigInt(fee), asset.decimals),
			decimals: asset.decimals,
			counterparty: '',
			counterpartyLabel: '',
			memo,
			success: tx?.isSuccess !== false,
			explorerUrl
		});
	}
	if (tx?.isSuccess === false) return done();

	const messages = Array.isArray(tx?.messages) ? tx.messages : [];
	messages.forEach((/** @type {any} */ m, /** @type {number} */ index) => {
		const type = str(m?.type).split('.').pop() ?? '';
		const d = m?.data ?? {};
		const at = `${hash}:c${index}`;
		switch (type) {
			case 'MsgSend': {
				const from = str(d.from_address ?? d.fromAddress);
				const to = str(d.to_address ?? d.toAddress);
				if ((from === address) === (to === address)) return;
				coins(d.amount).forEach((c, part) =>
					push(`${at}.${part}`, c, {
						out: from === address,
						kind: 'transfer',
						counterparty: from === address ? to : from
					})
				);
				return;
			}
			case 'MsgMultiSend': {
				const inputs = Array.isArray(d.inputs) ? d.inputs : [];
				const outputs = Array.isArray(d.outputs) ? d.outputs : [];
				const only = (/** @type {any[]} */ list) =>
					list.length === 1 ? str(list[0]?.address) : '';
				let part = 0;
				for (const input of inputs) {
					if (str(input?.address) !== address) continue;
					for (const c of coins(input.coins))
						push(`${at}.${part++}`, c, {
							out: true,
							kind: 'transfer',
							counterparty: only(outputs)
						});
				}
				for (const output of outputs) {
					if (str(output?.address) !== address) continue;
					for (const c of coins(output.coins))
						push(`${at}.${part++}`, c, {
							out: false,
							kind: 'transfer',
							counterparty: only(inputs)
						});
				}
				return;
			}
			case 'MsgTransfer': {
				if (str(d.sender) !== address) return;
				const c = coin(d.token);
				if (c)
					push(`${at}.0`, c, {
						out: true,
						kind: 'ibc',
						counterparty: str(d.receiver),
						counterpartyLabel: 'IBC-Transfer'
					});
				return;
			}
			case 'MsgRecvPacket': {
				const t = packetTransfer(d.packet);
				if (!t || t.receiver !== address) return;
				push(`${at}.0`, t, {
					out: false,
					kind: 'transfer',
					counterparty: t.sender,
					counterpartyLabel: 'IBC-Transfer',
					packet: packetId(d.packet)
				});
				return;
			}
			case 'MsgDelegate': {
				if (str(d.delegator_address ?? d.delegatorAddress) !== address) return;
				const c = coin(d.amount);
				if (c)
					push(`${at}.0`, c, {
						out: true,
						kind: 'stake',
						counterparty: bonded,
						counterpartyLabel: 'Staking (gebunden)'
					});
				// Rewards withdrawn on the way are in the events only.
				lacks.add('staking');
				return;
			}
			case 'MsgUndelegate': {
				// The tokens come back when the unbonding ends, in a block's end
				// (cosmos.js unbondingReturns); rewards withdrawn on the way are in
				// the events only.
				if (str(d.delegator_address ?? d.delegatorAddress) !== address) return;
				const validator = str(d.validator_address ?? d.validatorAddress);
				if (validator) unbondings.push({ hash, height, validator, time });
				lacks.add('staking');
				return;
			}
			case 'MsgCreateDeployment':
			case 'MsgDepositDeployment': {
				const owner = str(d.depositor) || str(d.id?.owner);
				if (owner !== address) return;
				const c = coin(d.deposit ?? d.amount);
				if (c)
					push(`${at}.0`, c, {
						out: true,
						kind: 'transfer',
						counterparty: '',
						counterpartyLabel: 'Akash-Escrow (Deployment)',
						deployment: dseqOf(d.id)
					});
				return;
			}
			case 'MsgCloseDeployment': {
				// What the escrow paid back is in the events only; the deployment is
				// named, for what its escrow's state still tells (escrowRefund).
				if (str(d.id?.owner) !== address) return;
				const dseq = dseqOf(d.id);
				if (dseq) closes.push({ dseq, message: index });
				lacks.add('escrow');
				return;
			}
			case 'MsgAccountDeposit': {
				if (str(d.signer) !== address) return;
				const sources = Array.isArray(d.deposit?.sources) ? d.deposit.sources.map(str) : [];
				// From a grant, the granter paid; only a deposit from the balance is ours.
				if (sources.length && !sources.includes('balance')) return;
				const c = coin(d.deposit?.amount);
				if (c)
					push(`${at}.0`, c, {
						out: true,
						kind: 'transfer',
						counterparty: '',
						counterpartyLabel: 'Akash-Escrow (Deployment)',
						deployment: dseqOf(d.id)
					});
				return;
			}
			case 'MsgBurnMint':
			case 'MsgMintACT': {
				// AKT handed to the BME module for ACT: the AKT is in the message; the
				// ACT is minted in a later block's end, or the AKT paid back – a swap
				// whose other side has no amount here (akash-bme.js has it).
				if (str(d.owner) !== address) return;
				const c = coin(d.coins_to_burn ?? d.coinsToBurn);
				if (!c) return;
				// Another coin (ACT) for AKT: what is paid out is not in the message.
				if (c.denom !== chain.nativeDenom) {
					lacks.add('bme');
					return;
				}
				const before = entries.length;
				push(`${at}.0`, c, {
					out: true,
					kind: 'swap',
					counterparty: moduleAddress(chain.bech32Prefix, 'bme'),
					counterpartyLabel: 'Akash BME (AKT ↔ ACT)'
				});
				const leg = entries[before];
				if (!leg) return;
				const gas = entries.find((e) => e.type === 'fee');
				const swap = {
					gave: [{ asset: leg.asset, amount: leg.amount.replace(/^-/, ''), listed: true }],
					got: [{ asset: 'ACT', amount: '', listed: false }],
					via: 'Akash BME (AKT ↔ ACT)',
					...(gas ? { fee: { asset: gas.asset, amount: gas.amount.replace(/^-/, '') } } : {})
				};
				leg.swap = swap;
				if (gas) gas.swap = swap;
				return;
			}
			case 'MsgDeposit':
			case 'MsgSubmitProposal': {
				const who = str(d.depositor) || str(d.proposer);
				if (who !== address) return;
				coins(d.amount ?? d.initial_deposit ?? d.initialDeposit).forEach((c, part) =>
					push(`${at}.${part}`, c, {
						out: true,
						kind: 'transfer',
						counterparty: moduleAddress(chain.bech32Prefix, 'gov'),
						counterpartyLabel: 'Governance-Einlage'
					})
				);
				return;
			}
			default: {
				const kind = AMOUNT_IN_EVENTS.get(type);
				if (kind) lacks.add(kind);
			}
		}
	});
	return done();
}

/**
 * @param {object} [options]
 * @param {typeof fetch} [options.fetch]
 * @param {number} [options.timeoutMs] the indexer is slow for long histories
 * @param {number} [options.maxTransactions] beyond that the older history is not read
 * @param {(ms: number) => Promise<void>} [options.sleep]
 */
export function createAkashConsoleClient({
	fetch: f = fetch,
	timeoutMs = 45_000,
	maxTransactions = 5000,
	sleep
} = {}) {
	const getJson = createJsonFetcher({ fetch: f, timeoutMs, sleep });

	/** @param {string} indexer */
	const orderIn = (indexer) => async (/** @type {number} */ height) => {
		const block = await getJson(`${indexer}/v1/blocks/${height}`);
		return (Array.isArray(block?.transactions) ? block.transactions : []).map(
			(/** @type {any} */ t) => str(t?.hash).toUpperCase()
		);
	};

	return {
		/**
		 * Every IBC packet once, whatever the entries were read from.
		 *
		 * @param {{ indexer: string, entries: import('./cosmos.js').WalletEntry[] }} p
		 */
		once: ({ indexer, entries }) => oncePerPacket(entries, orderIn(indexer)),

		/**
		 * The arrivals of swaps across chains that no listing has
		 * (akash-arrivals.js).
		 *
		 * @param {Omit<Parameters<typeof findArrivals>[0], 'getJson' | 'normalize' | 'wanted'> & { address: string, arrivals: unknown }} p
		 */
		arrivals: ({ address, arrivals, ...p }) =>
			findArrivals({
				...p,
				getJson,
				normalize: (tx) => normalizeConsoleTx(tx, { address, chain: p.chain }).entries,
				wanted: cleanArrivals(arrivals)
			}),

		/**
		 * The address's transactions below `beforeHeight`, as entries.
		 *
		 * @param {object} p
		 * @param {import('./cosmos-chains.js').CosmosChain} p.chain
		 * @param {string} p.address checked by cosmos.js already
		 * @param {string} p.indexer base URL, checked
		 * @param {number} p.beforeHeight the node's lowest height
		 */
		async history({ chain, address, indexer, beforeHeight }) {
			const base = `${indexer}/v1`;
			/** @type {{ hash: string, height: number }[]} */
			const older = [];
			for (let skip = 0; ; skip += PER_PAGE) {
				const page = await getJson(
					`${base}/addresses/${encodeURIComponent(address)}/transactions/${skip}/${PER_PAGE}`
				);
				// More to read: `hasMore` (the indexer since October 2026), or
				// the total `count` it gave before.
				const counted = Number.isSafeInteger(page?.count);
				if (!Array.isArray(page?.results) || (!counted && typeof page?.hasMore !== 'boolean')) {
					throw new WalletError('the indexer answered without transactions', 'WALLET_INDEXER');
				}
				const known = counted ? page.count : skip + page.results.length;
				if (known > maxTransactions) {
					throw new WalletError(
						`more than ${maxTransactions} transactions in the indexer; older history not read`,
						'WALLET_TOO_MANY'
					);
				}
				for (const r of page.results) {
					const hash = str(r?.hash).toUpperCase();
					const height = Number(r?.height);
					if (HASH.test(hash) && height < beforeHeight) older.push({ hash, height });
				}
				const more = counted ? skip + PER_PAGE < page.count : page.hasMore;
				if (!page.results.length || !more) break;
			}

			/** @type {import('./cosmos.js').WalletEntry[]} */
			const entries = [];
			/** @type {Set<string>} */
			const unknown = new Set();
			let unknownAmounts = 0;
			/** @type {{ hash: string, height: number, time: string, kinds: UnknownKind[], closes: { dseq: string, message: number }[] }[]} the transactions counted in `unknownAmounts` */
			const withoutAmounts = [];
			/** @type {ReturnType<typeof normalizeConsoleTx>['unbondings']} */
			const unbondings = [];
			/** @type {Set<string>} */
			const seen = new Set();
			older.sort((a, b) => a.height - b.height);
			for (const { hash } of older) {
				if (seen.has(hash)) continue;
				seen.add(hash);
				const tx = await getJson(`${base}/transactions/${hash}`);
				const result = normalizeConsoleTx(tx, { address, chain });
				entries.push(...result.entries);
				for (const d of result.unknownDenoms) unknown.add(d);
				unbondings.push(...result.unbondings);
				if (result.unknownAmount) {
					unknownAmounts++;
					const ms = Date.parse(str(tx?.datetime));
					withoutAmounts.push({
						hash,
						height: Number(tx?.height),
						time: Number.isNaN(ms) ? '' : new Date(ms).toISOString(),
						kinds: result.unknownKinds,
						closes: result.closes
					});
				}
			}
			return {
				entries: await oncePerPacket(entries, orderIn(indexer)),
				transactions: seen.size,
				unknownAssets: unknown.size,
				unknownAmounts,
				withoutAmounts,
				unbondings,
				earliestTime: entries[0]?.time ?? null
			};
		},

		/**
		 * Transactions by their hash, for the address: the ones another source
		 * names – an exchange's withdrawal to this wallet – that the address's
		 * own listing leaves out. Only those that move something of the
		 * address's count; the others are left out.
		 *
		 * @param {object} p
		 * @param {import('./cosmos-chains.js').CosmosChain} p.chain
		 * @param {string} p.address
		 * @param {string} p.indexer base URL, checked
		 * @param {string[]} p.hashes upper-case, checked
		 */
		async byHashes({ chain, address, indexer, hashes }) {
			/** @type {import('./cosmos.js').WalletEntry[]} */
			const entries = [];
			let found = 0;
			for (const hash of hashes) {
				const tx = await getJson(`${indexer}/v1/transactions/${hash}`).catch(() => null);
				if (!tx) continue;
				let result;
				try {
					result = normalizeConsoleTx(tx, { address, chain });
				} catch {
					continue;
				}
				// Only a transaction that moves something of the address's.
				if (!result.entries.some((e) => e.type !== 'fee')) continue;
				found++;
				entries.push(...result.entries);
			}
			return { entries, found };
		}
	};
}
