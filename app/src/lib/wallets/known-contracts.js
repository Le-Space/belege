// Contracts a wallet pays into that are known for what they are – so that the
// books can say what such a payment was without asking. The list is
// @le-space/classify's (packages/classify/known-contracts, MIT), shared with
// the Eigenbeleg: only contracts whose address comes from their makers' own
// published documents, each with where it was read; an address there is
// public, like a bank's BIC. Pure.

import { knownContract as known } from '@le-space/classify/known-contracts';
import { normalizeAddress, walletChain } from './chains.js';

/**
 * @typedef {import('@le-space/classify/known-contracts').KnownContract} KnownContract
 *   kind `payment-account`: the payer's own balance in a payment contract. What is paid in stays
 *   the payer's (and can be taken out again) until a service is settled from it: paying in is an own
 *   transfer, not an expense. `swap`, `wrap`, `bridge`, `service`: named, the booking unchanged.
 */

/**
 * The known contract on the other side of a wallet booking, or null.
 *
 * @param {{ source?: unknown, counterpartyAddress?: unknown }} tx
 * @returns {KnownContract | null}
 */
export function knownContract(tx) {
	const chain = walletChain(String(tx.source ?? ''));
	const address = String(tx.counterpartyAddress ?? '');
	if (!chain || !address) return null;
	const found = known(chain.id, normalizeAddress(chain, address).toLowerCase());
	return found ? { ...found, address } : null;
}
