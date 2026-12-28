import { describe, expect, it } from 'vitest';

import { stateAdded, unreadKinds } from './unread-kinds.js';

describe('what an Akash wallet’s older transactions still lack', () => {
	it('names the kinds with their counts, in the card’s order', () => {
		expect(unreadKinds({ unknownKinds: { ibc: 1, staking: 12, escrow: 0, other: 3 } })).toEqual([
			{ kind: 'staking', count: 12 },
			{ kind: 'ibc', count: 1 }
		]);
	});

	it('an older bridge names none', () => {
		expect(unreadKinds({})).toEqual([]);
		expect(unreadKinds(null)).toEqual([]);
	});

	it('what the chain’s state added: only when it added something', () => {
		expect(stateAdded({ bme: { canceled: 2, burnt: 0 }, escrowRefunds: 1 })).toEqual({
			canceled: 2,
			burnt: 0,
			refunds: 1
		});
		expect(stateAdded({ bme: { canceled: 0, burnt: 0 } })).toBeNull();
		expect(stateAdded(undefined)).toBeNull();
	});
});
