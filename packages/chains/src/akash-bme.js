// SPDX-License-Identifier: AGPL-3.0-or-later
// Akash's burn-mint (BME) as the chain's own ledger tells it: what a top-up
// (AKT for ACT) or a swap back (ACT for AKT) really gave.
//
// A burn-mint has two steps. The transaction (MsgMintACT, MsgBurnACT,
// MsgBurnMint) only hands the coins to the BME module. A few blocks later, in
// a block's end, the module either mints the other coin to the owner or
// cancels the request and pays the coins back (below the minimum mint, or the
// oracle's price is out of bounds). That second step is no transaction: no
// transaction search finds it, the Akash Console indexer does not have it,
// and an archive node's `tx_search` would not either. So a cancelled top-up
// looked like AKT spent, and AKT from ACT never arrived in the books.
//
// The module keeps every request in the chain's state, whatever its age:
//   GET <rest>/akash/bme/v1/ledger?filters.source=<address>
//     id                { denom, to_denom, source, height, sequence } – the
//                       request's block
//     status            ledger_record_status_executed | _canceled | _pending
//     executed_record   burned / minted (one of them, with the coin), spread
//                       (kept by the module, in the minted denom),
//                       remint_credit_accrued (the AKT a mint burnt) or
//                       remint_credit_issued (the AKT a burn of ACT paid out)
//     canceled_record   coins_to_burn (paid back), cancel_reason
// Any node answers it, the pruned ones too: it is state, not history.
//
// `applyBmeLedger` puts that onto a wallet's entries:
//   - a top-up that was executed: the AKT leg is a swap, with the ACT it gave;
//   - a top-up that was cancelled: the AKT leg is a transfer to the module,
//     and the AKT paid back is an entry of its own (`bme:<height>.<sequence>:refund:<asset>`);
//   - ACT burnt for AKT: the AKT paid out is an entry (`bme:<height>.<sequence>:<asset>`).
// The ids come from the ledger record, not from where the request's
// transaction was read, so a later read from another source gives the same.
// The block the second step happened in is not kept; such an entry carries
// the request's block and time (a few blocks earlier) and its transaction.
//
// Not seen: a request by another address that mints to this one.
//
// The log gets counts, never an address.

import { moduleAddress } from './bech32.js';
import { createJsonFetcher, WalletError } from './core.js';
import { denomLabel, unitsToDecimal } from './cosmos.js';

const PER_PAGE = 200;
const MAX_PAGES = 50;

/** How the module is named on a swap, as cosmos.js names it. */
export const BME_LABEL = 'Akash BME (AKT ↔ ACT)';
/** …and on a top-up that was cancelled and paid back. */
export const BME_CANCELED_LABEL = 'Akash BME (Aufladung storniert)';

/** @param {unknown} v */
const str = (v) => (typeof v === 'string' ? v : '');

/** @param {any} c */
function coin(c) {
	const amount = str(c?.amount);
	const denom = str(c?.denom);
	return /^\d+$/.test(amount) && denom ? { denom, amount: BigInt(amount) } : null;
}

/**
 * @typedef {object} BmeRecord one request to the BME module
 * @property {number} height the block of the request's transaction
 * @property {number} sequence its number within that block
 * @property {string} source who asked
 * @property {string} to who gets what is minted (or the coins back)
 * @property {'executed' | 'canceled' | 'pending'} status
 * @property {{ denom: string, amount: bigint } | null} gave handed to the module
 * @property {{ denom: string, amount: bigint } | null} got minted to `to`, less the spread; null unless executed
 * @property {string} reason why it was cancelled, as the chain names it
 */

/**
 * A record as the node hands it out; null when it does not read.
 *
 * @param {any} raw
 * @returns {BmeRecord | null}
 */
export function normalizeBmeRecord(raw) {
	const id = raw?.id ?? {};
	const height = Number(id.height);
	const sequence = Number(id.sequence ?? 1);
	const from = str(id.denom);
	const into = str(id.to_denom);
	const source = str(id.source);
	if (!Number.isSafeInteger(height) || height <= 0 || !Number.isSafeInteger(sequence)) return null;
	if (!from || !into || !source) return null;
	const status = str(raw?.status).replace(/^ledger_record_status_/, '');
	if (status === 'executed') {
		const x = raw?.executed_record ?? {};
		const gave = coin(x.burned?.coin) ?? coin(x.remint_credit_accrued?.coin);
		const made = coin(x.minted?.coin) ?? coin(x.remint_credit_issued?.coin);
		if (!gave || !made || gave.denom !== from || made.denom !== into) return null;
		const spread = coin(x.spread);
		const net = spread && spread.denom === made.denom ? made.amount - spread.amount : made.amount;
		return {
			height,
			sequence,
			source,
			to: str(x.minted_to) || source,
			status,
			gave,
			got: { denom: into, amount: net < 0n ? 0n : net },
			reason: ''
		};
	}
	const x = raw?.canceled_record ?? raw?.pending_record ?? {};
	const gave = coin(x.coins_to_burn);
	if (gave && gave.denom !== from) return null;
	return {
		height,
		sequence,
		source,
		to: str(x.to) || source,
		status: status === 'canceled' ? 'canceled' : 'pending',
		gave,
		got: null,
		reason: str(x.cancel_reason).slice(0, 40)
	};
}

/**
 * The BME ledger put onto a wallet's entries (see above). Pure; the entries
 * given are not changed.
 *
 * @param {object} p
 * @param {import('./cosmos.js').WalletEntry[]} p.entries
 * @param {BmeRecord[]} p.records of `address`
 * @param {string} p.address
 * @param {import('./cosmos-chains.js').CosmosChain} p.chain
 * @param {number} [p.floor] the lowest height the entries cover; a payout below it is left out, as
 *   everything else below it is
 * @param {Map<number, string>} [p.times] block height → ISO time, for a payout whose request left no entry
 * @returns {{
 *   entries: import('./cosmos.js').WalletEntry[],
 *   stats: { minted: number, canceled: number, pending: number, burnt: number, unmatched: number },
 *   missingTimes: number[]
 * }} `unmatched`: requests whose transaction is not among the entries (below the history read);
 *   `missingTimes`: heights of payouts left out for want of a time – hand them in as `times`
 */
export function applyBmeLedger({ entries, records, address, chain, floor = 1, times = new Map() }) {
	const native = chain.nativeDenom;
	const asset = chain.denoms[native];
	const pool = moduleAddress(chain.bech32Prefix, 'bme');
	const out = entries.map((e) => ({ ...e }));
	/** @type {import('./cosmos.js').WalletEntry[]} */
	const added = [];
	/** @type {Set<unknown>} */
	const taken = new Set();
	/** @type {Set<string>} transactions with an executed swap: their fee names it */
	const swapped = new Set();
	/** @type {Set<string>} transactions with a cancelled request */
	const canceled = new Set();
	const stats = { minted: 0, canceled: 0, pending: 0, burnt: 0, unmatched: 0 };
	/** @type {number[]} */
	const missingTimes = [];
	const dec = (/** @type {bigint} */ units) => unitsToDecimal(units, asset.decimals);
	const feeOf = (/** @type {import('./cosmos.js').WalletEntry | undefined} */ gas) =>
		gas ? { fee: { asset: gas.asset, amount: gas.amount.replace(/^-/, '') } } : {};

	const sorted = records
		.filter((r) => r.source === address)
		.sort((a, b) => a.height - b.height || a.sequence - b.sequence);
	for (const r of sorted) {
		if (r.gave?.denom === native) {
			// A top-up: the wallet's AKT handed to the module in that block.
			const amount = dec(-r.gave.amount);
			const leg = out.find(
				(e) =>
					!taken.has(e) &&
					e.height === r.height &&
					e.type === 'sent' &&
					e.asset === asset.symbol &&
					e.amount === amount &&
					(e.counterparty === pool || e.swap?.via === BME_LABEL)
			);
			if (!leg) {
				stats.unmatched++;
				continue;
			}
			taken.add(leg);
			const gas = out.find((e) => e.hash === leg.hash && e.type === 'fee');
			if (r.status === 'executed' && r.got) {
				const swap = {
					gave: [{ asset: leg.asset, amount: leg.amount.replace(/^-/, ''), listed: true }],
					got: [
						{
							asset: denomLabel(r.got.denom),
							amount: unitsToDecimal(r.got.amount, 6),
							listed: false
						}
					],
					via: BME_LABEL,
					...feeOf(gas)
				};
				leg.kind = 'swap';
				leg.swap = swap;
				leg.counterparty = pool;
				leg.counterpartyLabel = BME_LABEL;
				if (gas) gas.swap = swap;
				swapped.add(leg.hash);
				stats.minted++;
			} else if (r.status === 'canceled') {
				leg.kind = 'transfer';
				delete leg.swap;
				leg.counterparty = pool;
				leg.counterpartyLabel = BME_CANCELED_LABEL;
				canceled.add(leg.hash);
				added.push({
					id: `bme:${r.height}.${r.sequence}:refund:${asset.symbol}`,
					hash: leg.hash,
					height: leg.height,
					time: leg.time,
					date: leg.date,
					type: 'received',
					kind: 'transfer',
					asset: asset.symbol,
					amount: dec(r.gave.amount),
					decimals: asset.decimals,
					counterparty: pool,
					counterpartyLabel: BME_CANCELED_LABEL,
					memo: '',
					success: true,
					explorerUrl: leg.explorerUrl
				});
				stats.canceled++;
			} else {
				stats.pending++;
			}
			continue;
		}
		// ACT (or another coin) for AKT: what the module paid out.
		if (r.status !== 'executed' || r.got?.denom !== native || !r.gave) continue;
		if (r.to !== address || r.got.amount === 0n) continue;
		if (r.height < floor) {
			stats.unmatched++;
			continue;
		}
		const fees = out.filter((e) => e.height === r.height && e.type === 'fee');
		const gas = new Set(fees.map((e) => e.hash)).size === 1 ? fees[0] : undefined;
		const time = gas?.time ?? out.find((e) => e.height === r.height)?.time ?? times.get(r.height);
		if (!time) {
			missingTimes.push(r.height);
			continue;
		}
		const swap = {
			gave: [
				{ asset: denomLabel(r.gave.denom), amount: unitsToDecimal(r.gave.amount, 6), listed: false }
			],
			got: [{ asset: asset.symbol, amount: dec(r.got.amount), listed: true }],
			via: BME_LABEL,
			...feeOf(gas)
		};
		added.push({
			id: `bme:${r.height}.${r.sequence}:${asset.symbol}`,
			hash: gas?.hash ?? '',
			height: r.height,
			time,
			date: time.slice(0, 10),
			type: 'received',
			kind: 'swap',
			swap,
			asset: asset.symbol,
			amount: dec(r.got.amount),
			decimals: asset.decimals,
			counterparty: pool,
			counterpartyLabel: BME_LABEL,
			memo: '',
			success: true,
			explorerUrl: gas?.explorerUrl ?? ''
		});
		if (gas) {
			gas.swap = swap;
			swapped.add(gas.hash);
		}
		stats.burnt++;
	}
	// The fee of a transaction whose only request was cancelled paid for no swap.
	for (const e of out) {
		if (e.type === 'fee' && e.swap && canceled.has(e.hash) && !swapped.has(e.hash)) delete e.swap;
	}
	return {
		entries: [...out, ...added].sort((a, b) => a.height - b.height),
		stats,
		missingTimes: [...new Set(missingTimes)]
	};
}

/**
 * @param {object} [options]
 * @param {typeof fetch} [options.fetch]
 * @param {number} [options.timeoutMs]
 * @param {(ms: number) => Promise<void>} [options.sleep]
 */
export function createAkashBmeClient({ fetch: f = fetch, timeoutMs, sleep } = {}) {
	const getJson = createJsonFetcher({ fetch: f, timeoutMs, sleep });
	return {
		/**
		 * Every request of `address` in the BME ledger.
		 *
		 * @param {{ rest: string, address: string }} p checked by the caller
		 * @returns {Promise<BmeRecord[]>}
		 */
		async ledger({ rest, address }) {
			/** @type {BmeRecord[]} */
			const records = [];
			let key = '';
			for (let page = 0; page < MAX_PAGES; page++) {
				const q = new URLSearchParams({
					'filters.source': address,
					'pagination.limit': String(PER_PAGE),
					...(key ? { 'pagination.key': key } : {})
				});
				const body = await getJson(`${rest}/akash/bme/v1/ledger?${q}`);
				if (!Array.isArray(body?.records)) {
					throw new WalletError('the node answered without a BME ledger', 'WALLET_DATA');
				}
				for (const raw of body.records) {
					const r = normalizeBmeRecord(raw);
					// A node that ignores the filter must not put another's requests here.
					if (r && r.source === address) records.push(r);
				}
				key = str(body?.pagination?.next_key);
				if (!key) return records;
			}
			throw new WalletError('the BME ledger has more pages than are read', 'WALLET_TOO_MANY');
		},

		/**
		 * A block's time from the Akash Console indexer, for a payout whose
		 * request left no entry; null when it does not answer.
		 *
		 * @param {{ indexer: string, height: number }} p
		 */
		async blockTime({ indexer, height }) {
			const block = await getJson(`${indexer}/v1/blocks/${height}`).catch(() => null);
			const ms = Date.parse(str(block?.datetime));
			return Number.isNaN(ms) ? null : new Date(ms).toISOString();
		}
	};
}
