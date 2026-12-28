// What kinds of amount an Akash wallet's older transactions still lack
// (@le-space/chains akash-console.js `unknownKinds`), in the order the card
// names them, and what the chain's state added instead (akash-bme.js, the
// escrow refund). Pure.

/** The kinds, the commonest first. */
export const UNREAD_KINDS = /** @type {const} */ ([
	'staking',
	'escrow',
	'market',
	'bme',
	'authz',
	'ibc'
]);

/**
 * @param {{ unknownKinds?: Record<string, number> } | null | undefined} history a sync's
 * @returns {{ kind: typeof UNREAD_KINDS[number], count: number }[]} empty when the bridge names none
 */
export function unreadKinds(history) {
	const kinds = history?.unknownKinds;
	if (!kinds || typeof kinds !== 'object') return [];
	return UNREAD_KINDS.map((kind) => ({ kind, count: Number(kinds[kind]) || 0 })).filter(
		(k) => k.count > 0
	);
}

/**
 * What the chain's state added to the bookings, where it added anything.
 *
 * @param {{ bme?: { canceled?: number, burnt?: number }, escrowRefunds?: number } | null | undefined} history
 * @returns {{ canceled: number, burnt: number, refunds: number } | null}
 */
export function stateAdded(history) {
	const added = {
		canceled: Number(history?.bme?.canceled) || 0,
		burnt: Number(history?.bme?.burnt) || 0,
		refunds: Number(history?.escrowRefunds) || 0
	};
	return added.canceled + added.burnt + added.refunds > 0 ? added : null;
}
