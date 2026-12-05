// One row per state of the hosted bridge (#1070), and the combinations of
// records the page had no state for. Hashes and times are made up.
import { describe, expect, it } from 'vitest';

import { alephVerdict, hostedState, unlockedInstance } from './hosted-model.js';

const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const T0 = Date.parse('2026-01-01T10:00:00.000Z');
const iso = (/** @type {number} */ ms) => new Date(ms).toISOString();
const NOW = T0 + 60 * 60_000;

const started = (instance = A) => ({ instance, startedAt: iso(T0), creditsPerHour: 100 });
const unlockedVm = (instance = A) => ({ ...started(instance), unlockedAt: iso(T0 + 60_000) });
const stopped = (instance = A) => ({ ...unlockedVm(instance), stoppedAt: iso(T0 + 30 * 60_000) });
const kept = (instance = A, attestedAt = iso(T0 + 60_000)) => ({
	instance,
	host: 'vm.example.com',
	peerId: 'bridge-peer',
	attestedAt
});
const held = (instance = A) => ({ instance, state: 'running' });

describe('what Aleph’s answer means', () => {
	it('holds it only when processed (or pending); a FORGET ended it; anything else is gone', () => {
		expect(alephVerdict('processed')).toBe('held');
		expect(alephVerdict('pending')).toBe('held');
		expect(alephVerdict('forgotten')).toBe('forgotten');
		for (const status of ['unknown', 'rejected', 'removing', 'removed', '', 'something-new']) {
			expect(alephVerdict(status)).toBe('gone');
		}
	});
});

describe('hostedState', () => {
	/** @type {Array<[string, import('./hosted-model.js').HostedFacts, Partial<import('./hosted-model.js').HostedState>]>} */
	const rows = [
		['no record at all', { now: NOW }, { state: 'none', primary: 'start', runs: false }],
		[
			'started here, not unlocked yet',
			{ vm: started(), now: NOW },
			{ state: 'halfway', primary: 'continue', runs: true, unlocked: false, instance: A }
		],
		[
			'unlocked once, the unlock no longer stands',
			{ vm: unlockedVm(), kept: { ...kept(), stoppedAt: iso(NOW) }, now: NOW },
			{ state: 'running-locked', primary: 'continue', runs: true, unlocked: false }
		],
		[
			'requested, Aleph’s answer never arrived (#1071)',
			{ vm: { instance: A, requestedAt: iso(T0) }, now: NOW },
			{ state: 'requested', primary: 'continue', runs: false, unlocked: false }
		],
		[
			'unlocked and answering',
			{ vm: unlockedVm(), kept: kept(), aleph: held(), reached: true, now: NOW },
			{ state: 'running', primary: 'stop', runs: true, unlocked: true, confirmed: true }
		],
		[
			'unlocked, the VM says its bridge is still starting',
			{ vm: unlockedVm(), kept: kept(), aleph: held(), startHint: 'starting', now: NOW },
			{ state: 'starting', runs: true, unlocked: true }
		],
		[
			'unlocked, the VM says its node is stuck',
			{ vm: unlockedVm(), kept: kept(), aleph: held(), startHint: 'nodeStuck', now: NOW },
			{ state: 'not-up', primary: 'unlock', unlocked: true }
		],
		[
			'unlocked minutes ago, never reached this device, Aleph holds it',
			{ vm: unlockedVm(), kept: kept(), aleph: held(), reached: false, now: NOW },
			{ state: 'not-up', primary: 'unlock' }
		],
		[
			'the same before Aleph confirmed: nothing says it did not come up',
			{ vm: unlockedVm(), kept: kept(), reached: false, now: NOW },
			{ state: 'running', confirmed: false }
		],
		[
			'the same while Aleph does not answer',
			{
				vm: unlockedVm(),
				kept: kept(),
				aleph: { instance: A, state: 'unreachable' },
				reached: false,
				now: NOW
			},
			{ state: 'running', confirmed: false }
		],
		[
			'unlocked a moment ago',
			{ vm: unlockedVm(), kept: kept(A, iso(NOW - 30_000)), aleph: held(), now: NOW },
			{ state: 'running' }
		],
		[
			'stopped',
			{ vm: stopped(), kept: kept(), now: NOW },
			{ state: 'stopped', primary: 'start', runs: false, unlocked: false, instance: A }
		],
		[
			'stopped by itself',
			{ vm: { ...stopped(), stoppedItself: true }, kept: kept(), now: NOW },
			{ state: 'stopped-itself', primary: 'start', stoppedAt: iso(T0 + 30 * 60_000) }
		],
		[
			'recorded as running, Aleph does not know it',
			{ vm: unlockedVm(), kept: kept(), aleph: { instance: A, state: 'gone' }, now: NOW },
			{ state: 'unknown-to-aleph', primary: 'stop', runs: false, unlocked: false }
		],
		[
			'Aleph’s "gone" about another VM says nothing of this one',
			{
				vm: unlockedVm(),
				kept: kept(),
				aleph: { instance: B, state: 'gone' },
				reached: true,
				now: NOW
			},
			{ state: 'running', runs: true }
		]
	];
	for (const [name, facts, expected] of rows) {
		it(name, () => expect(hostedState(facts)).toMatchObject(expected));
	}
});

describe('the combinations the page had no state for', () => {
	it('A recorded and stopped, B unlocked by its hash: B runs unlocked', () => {
		const s = hostedState({
			vm: stopped(A),
			kept: kept(B),
			aleph: held(B),
			reached: true,
			now: NOW
		});
		expect(s).toMatchObject({
			state: 'running',
			instance: B,
			recorded: false,
			runs: true,
			unlocked: true,
			primary: 'stop'
		});
	});

	it('…and B stopped from the list: its unlock no longer stands, the page is back at A stopped', () => {
		const s = hostedState({
			vm: stopped(A),
			kept: { ...kept(B), stoppedAt: iso(NOW) },
			now: NOW
		});
		expect(s).toMatchObject({ state: 'stopped', instance: A, unlocked: false, runs: false });
	});

	it('no VM started here, B unlocked by its hash and then stopped from the list: none', () => {
		expect(hostedState({ kept: kept(B), reached: true, now: NOW })).toMatchObject({
			state: 'running',
			instance: B,
			recorded: false
		});
		expect(hostedState({ kept: { ...kept(B), stoppedAt: iso(NOW) }, now: NOW })).toMatchObject({
			state: 'none',
			unlocked: false
		});
	});

	it('B unlocked by its hash, Aleph does not hold it', () => {
		expect(
			hostedState({ kept: kept(B), aleph: { instance: B, state: 'gone' }, now: NOW })
		).toMatchObject({ state: 'unknown-to-aleph', instance: B, runs: false, unlocked: false });
	});

	it('A started here and still locked while B was unlocked before: A is the one', () => {
		expect(unlockedInstance(started(A), kept(B))).toBeNull();
		expect(hostedState({ vm: started(A), kept: kept(B), now: NOW })).toMatchObject({
			state: 'halfway',
			instance: A
		});
	});
});
