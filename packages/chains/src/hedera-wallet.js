// SPDX-License-Identifier: AGPL-3.0-or-later
// A Hedera account as an own wallet, read only, by its account id
// (`0.0.<number>`) or its EVM address (0x…): the reader from Eigenbeleg
// (hedera.js) read from the start and handed out as WalletEntry records, like
// every other chain of the wallet service (wallets.js).
//
// The Mirror Node (the network's public one, or the wallet's own `api`) sees
// the account and this machine's IP address – the consent screen says so. No
// key.
//
// Booked: HBAR and the tokens listed for the chain (registry.js: Circle's
// USDC). The fee of a transaction the account paid is an entry of its own,
// a staking reward an entry `reward`. Any other HTS token is counted and left
// out: its symbol is its own claim. The hash is Hedera's transaction id
// (`0.0.<payer>@<seconds>.<nanoseconds>`), as HashScan and an exchange write it.
//
// Error messages name a host at most, never the account: the bridge logs them.

import { canonical, fetchRaw, isAddress, mapRaw } from './hedera.js';
import { addressUrl, unitsToDecimal, WalletError } from './core.js';
import { FROM_THE_START } from './history-start.js';

/**
 * Before Hedera's open access began (September 2019): where the reading starts
 * when the Mirror Node names no creation for the account; otherwise it starts
 * at the account's creation (hedera.js), not years of empty windows before it.
 */
const FROM = '2019-09-01';

/**
 * @param {object} options
 * @param {typeof fetch} options.fetch
 * @param {(ms: number) => Promise<void>} [options.sleep]
 */
export function createHederaClient({ fetch: f, sleep }) {
	return {
		/**
		 * @param {{ chain: import('./registry.js').HederaChain, address: string, endpoints: { api: string } }} params
		 */
		async history({ chain, address, endpoints }) {
			const account = canonical(address);
			if (!isAddress(account)) {
				throw new WalletError(
					'not a Hedera account (0.0.<number>, or its 0x… address)',
					'WALLET_ADDRESS',
					400
				);
			}
			const raw = await fetchRaw({
				account,
				network: 'mainnet',
				from: FROM,
				fetch: f,
				sleep,
				endpoints: { api: endpoints.api }
			});
			const explorer = chain.explorer.tx.replace('{tx}', '');
			const ledger = mapRaw({ ...raw, explorer });

			/** @type {Set<string>} */
			const unknown = new Set();
			/** @type {import('@le-space/ledger/wallet-entry').WalletEntry[]} */
			const entries = [];
			const prefix = `hedera:${raw.account}:`;
			for (const e of ledger) {
				const token = e.contract === 'native' ? null : chain.tokens[e.contract];
				if (e.contract !== 'native' && !token) {
					unknown.add(e.contract);
					continue;
				}
				entries.push({
					// `<consensus timestamp>:hbar`, `…:fee`, `…:reward`, `…:<token id>`
					id: e.id.slice(prefix.length),
					hash: e.hash,
					height: 0,
					time: e.time,
					date: e.date,
					type: /** @type {'sent' | 'received' | 'fee'} */ (e.type),
					kind: e.kind === 'fee' ? 'fee' : e.kind === 'reward' ? 'reward' : 'transfer',
					asset: token?.symbol ?? chain.native.symbol,
					amount: e.amount,
					decimals: token?.decimals ?? chain.native.decimals,
					counterparty: e.type === 'fee' ? '' : e.counterparty,
					counterpartyLabel: e.type === 'fee' ? '' : e.counterpartyLabel,
					memo: e.type === 'fee' ? '' : e.memo,
					success: e.success,
					explorerUrl: e.explorerUrl
				});
			}
			// The consensus timestamp orders them: it starts every id.
			entries.sort((x, y) =>
				x.time === y.time ? (x.id < y.id ? -1 : 1) : x.time < y.time ? -1 : 1
			);

			/** @type {{ asset: string, amount: string, decimals: number }[]} */
			const balances = [
				{
					asset: chain.native.symbol,
					amount: unitsToDecimal(BigInt(raw.hbar), chain.native.decimals),
					decimals: chain.native.decimals
				}
			];
			for (const [id, t] of Object.entries(chain.tokens)) {
				const held = raw.held.get(id);
				if (held || entries.some((e) => e.asset === t.symbol))
					balances.push({
						asset: t.symbol,
						amount: unitsToDecimal(BigInt(held?.balance ?? '0'), t.decimals),
						decimals: t.decimals
					});
			}
			return {
				entries,
				balances,
				transactions: new Set(entries.map((e) => e.hash)).size,
				unknownAssets: unknown.size,
				superseded: [],
				history: {
					earliestHeight: 0,
					earliestTime: null,
					pruned: false,
					// Read from the account's creation on, which the Mirror Node names.
					start: { ...FROM_THE_START, ...(raw.created ? { created: raw.created } : {}) }
				},
				// The account's page by its id, also when it was named by its EVM address.
				addressUrl: addressUrl(chain.explorer, raw.id)
			};
		}
	};
}
