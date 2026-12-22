// SPDX-License-Identifier: AGPL-3.0-or-later
// The contracts a wallet meets that are known for what they are, by chain:
// a swap router, a wrapped token, a bridge, an own balance in a payment
// contract, a protocol that sells a service. The data is in
// known-contracts/<chain>.json under MIT (its own LICENSE), so that any tool
// can take it; each entry names where its address was read (the project's
// own documentation or deployment file, never an explorer's labels) and when.

import ethereum from '../known-contracts/ethereum.json' with { type: 'json' };
import base from '../known-contracts/base.json' with { type: 'json' };
import near from '../known-contracts/near.json' with { type: 'json' };
import filecoin from '../known-contracts/filecoin.json' with { type: 'json' };

/**
 * What a payment to the contract is:
 * - `swap`: a router or exchange – an exchange of assets, documented by the statement;
 * - `wrap`: a wrapped native token – the same value in another form;
 * - `bridge`: to the same owner on another chain – an own transfer;
 * - `payment-account`: the payer's own balance in a payment contract (Filecoin Pay) – a prepayment,
 *   consumed later;
 * - `service`: a protocol that sells a service (a name registration) – consumption, nobody invoices.
 *
 * @typedef {'swap' | 'wrap' | 'bridge' | 'payment-account' | 'service'} ContractKind
 */

/** @type {readonly ContractKind[]} */
export const CONTRACT_KINDS = Object.freeze([
	'swap',
	'wrap',
	'bridge',
	'payment-account',
	'service'
]);

/**
 * @typedef {object} KnownContract
 * @property {string} address as the chain writes it; EVM in lower case
 * @property {string} name what it is called, e.g. `Uniswap (Universal Router)`
 * @property {ContractKind} kind
 * @property {string} project the project's own site
 * @property {string} source where the address was read: the project's documentation or deployment file
 * @property {string} checked YYYY-MM-DD, when it was read there
 */

/**
 * @typedef {object} KnownContractList one chain's file
 * @property {string} chain the chain's id, as in `@le-space/chains` (`ethereum`, `base`, `near`, `filecoin`)
 * @property {string} [network] `mainnet` unless said
 * @property {KnownContract[]} contracts
 */

/** @type {Readonly<Record<string, KnownContractList>>} */
export const KNOWN_CONTRACT_LISTS = Object.freeze({
	ethereum: /** @type {KnownContractList} */ (ethereum),
	base: /** @type {KnownContractList} */ (base),
	near: /** @type {KnownContractList} */ (near),
	filecoin: /** @type {KnownContractList} */ (filecoin)
});

/** @type {Map<string, Map<string, KnownContract>>} */
const BY_CHAIN = new Map(
	Object.entries(KNOWN_CONTRACT_LISTS).map(([chain, list]) => [
		chain,
		new Map(list.contracts.map((c) => [addressKey(chain, c.address), Object.freeze({ ...c })]))
	])
);

/**
 * One spelling per address, for comparing: an EVM address (0x…) and a NEAR account in lower case,
 * anything else as written.
 *
 * @param {string} chain
 * @param {unknown} address
 */
export function addressKey(chain, address) {
	const a = String(address ?? '').trim();
	return /^0x[0-9a-fA-F]{40}$/.test(a) || chain === 'near' ? a.toLowerCase() : a;
}

/**
 * The known contract at an address, or null. Only mainnet lists so far: another network knows none.
 *
 * @param {string} chain e.g. `ethereum`, `base`, `near`, `filecoin`
 * @param {unknown} address
 * @param {string} [network] `mainnet` (the default)
 * @returns {KnownContract | null}
 */
export function knownContract(chain, address, network = 'mainnet') {
	const list = KNOWN_CONTRACT_LISTS[chain];
	if (!list || (list.network ?? 'mainnet') !== network) return null;
	return BY_CHAIN.get(chain)?.get(addressKey(chain, address)) ?? null;
}
