import { describe, expect, it } from 'vitest';
import {
	bridgeStatusRows,
	expectedBridge,
	hostedBridgeOf,
	hostedNotUp,
	hostedVmRunning,
	llmAttested,
	offersLocalBesideHosted
} from './bridge-status.js';

const HASH = 'a'.repeat(64);
/** @param {ReturnType<typeof bridgeStatusRows>} rows */
const states = (rows) => rows.map((r) => `${r.id}:${r.kind}:${r.state}`);

describe('bridgeStatusRows', () => {
	it('nothing anywhere: three quiet lines, none an error', () => {
		const rows = bridgeStatusRows({ local: { state: 'offline', paired: false } });
		expect(states(rows)).toEqual(['local:idle:none', 'aleph:idle:none', 'near:idle:none']);
	});

	it('the paired bridge on the computer answers over HTTP', () => {
		const rows = bridgeStatusRows({ local: { state: 'online', route: 'local', paired: true } });
		expect(states(rows)[0]).toBe('local:ok:answers');
		expect(rows.filter((r) => r.answers).map((r) => r.id)).toEqual(['local']);
	});

	it('a paired bridge on the computer that is silent is the only error', () => {
		const rows = bridgeStatusRows({ local: { state: 'offline', paired: true } });
		expect(states(rows)).toEqual(['local:err:silent', 'aleph:idle:none', 'near:idle:none']);
	});

	it('a VM Aleph has but this browser has not unlocked: running, locked', () => {
		const rows = bridgeStatusRows({
			local: { state: 'offline', paired: false },
			aleph: { vm: { instance: HASH }, kept: null }
		});
		expect(states(rows)).toEqual(['local:idle:none', 'aleph:warn:locked', 'near:idle:none']);
	});

	it('an unlocked VM that answers over the stream: Aleph answers, the computer has none', () => {
		const rows = bridgeStatusRows({
			local: { state: 'online', route: 'stream', paired: true, peerId: 'peer-vm' },
			aleph: { vm: { instance: HASH }, kept: { instance: HASH, peerId: 'peer-vm' } }
		});
		expect(states(rows)).toEqual(['local:idle:none', 'aleph:ok:answers', 'near:idle:none']);
	});

	it('an unlocked VM that does not answer is the error, not the computer', () => {
		const rows = bridgeStatusRows({
			local: { state: 'offline', paired: true, peerId: 'peer-vm' },
			aleph: { vm: { instance: HASH }, kept: { instance: HASH, peerId: 'peer-vm' } }
		});
		expect(states(rows)).toEqual(['local:idle:none', 'aleph:err:silent', 'near:idle:none']);
	});

	it('an unlocked VM whose bridge is still starting, as the VM says: starting, not an error', () => {
		const unlocked = { vm: { instance: HASH }, kept: { instance: HASH, peerId: 'peer-vm' } };
		for (const local of [
			{ state: 'offline', paired: true, peerId: 'peer-vm' },
			{ state: 'checking', paired: true, peerId: 'peer-vm' },
			{ state: 'offline', paired: false }
		]) {
			const rows = bridgeStatusRows({ local, aleph: { ...unlocked, startHint: 'starting' } });
			expect(states(rows)).toEqual(['local:idle:none', 'aleph:warn:starting', 'near:idle:none']);
		}
	});

	it('an unlocked VM that did not come up: said as that, not as "unlocked"', () => {
		const unlocked = { vm: { instance: HASH }, kept: { instance: HASH, peerId: 'peer-vm' } };
		const local = { state: 'offline', paired: false };
		for (const more of [{ startHint: 'nodeStuck' }, { startHint: 'noRelay' }, { notUp: true }]) {
			const rows = bridgeStatusRows({
				local,
				aleph: { ...unlocked, .../** @type {any} */ (more) }
			});
			expect(states(rows)[1]).toBe('aleph:err:notUp');
		}
	});

	it('a VM that answers is answering, whatever was read about its start before', () => {
		const rows = bridgeStatusRows({
			local: { state: 'online', route: 'stream', paired: true, peerId: 'peer-vm' },
			aleph: {
				vm: { instance: HASH },
				kept: { instance: HASH, peerId: 'peer-vm' },
				startHint: 'starting',
				notUp: true
			}
		});
		expect(states(rows)[1]).toBe('aleph:ok:answers');
	});

	it('what a VM said about its start does not show for a locked or a stopped one', () => {
		const said = /** @type {const} */ ({ startHint: 'starting', notUp: true });
		const local = { state: 'offline', paired: false };
		expect(
			states(bridgeStatusRows({ local, aleph: { vm: { instance: HASH }, kept: null, ...said } }))[1]
		).toBe('aleph:warn:locked');
		expect(
			states(
				bridgeStatusRows({
					local,
					aleph: {
						vm: { instance: HASH, stoppedAt: '2026-01-01T00:00:00Z' },
						kept: { instance: HASH, peerId: 'peer-vm' },
						...said
					}
				})
			)[1]
		).toBe('aleph:idle:stopped');
	});

	it('a stopped VM is stopped, even with the record of its unlock', () => {
		const rows = bridgeStatusRows({
			local: { state: 'offline', paired: false },
			aleph: {
				vm: { instance: HASH, stoppedAt: '2026-01-02T00:00:00Z' },
				kept: { instance: HASH, peerId: 'peer-vm' }
			}
		});
		expect(states(rows)[1]).toBe('aleph:idle:stopped');
	});

	it("the computer's own node over the stream is the computer, beside an unlocked VM", () => {
		const rows = bridgeStatusRows({
			local: { state: 'online', route: 'stream', paired: true, peerId: 'peer-mac' },
			aleph: { vm: { instance: HASH }, kept: { instance: HASH, peerId: 'peer-vm' } }
		});
		expect(states(rows)).toEqual(['local:ok:answers', 'aleph:ok:unlocked', 'near:idle:none']);
	});

	it('the bridge on Phala: pending, then answering', () => {
		const pending = bridgeStatusRows({
			local: { state: 'offline', paired: false },
			near: { running: false, pending: 'start' }
		});
		expect(states(pending)[2]).toBe('near:warn:pending');
		const answering = bridgeStatusRows({
			local: { state: 'online', route: 'stream', paired: true, peerId: 'peer-near' },
			near: { running: true, peerId: 'peer-near' }
		});
		expect(states(answering)).toEqual(['local:idle:none', 'aleph:idle:none', 'near:ok:answers']);
	});

	it('the computer’s HTTP answers, its node the books know is not connected: not “answers”', () => {
		const down = bridgeStatusRows({
			local: { state: 'online', route: 'local', paired: true, peerId: 'peer-mac', streamUp: false }
		});
		expect(states(down)[0]).toBe('local:warn:nodeDown');
		const again = bridgeStatusRows({
			local: {
				state: 'online',
				route: 'local',
				paired: true,
				peerId: 'peer-mac',
				streamUp: false,
				reconnecting: true
			}
		});
		expect(states(again)[0]).toBe('local:warn:reconnecting');
		// A route left over from the last call does not make it answer either.
		const stale = bridgeStatusRows({
			local: { state: 'online', route: 'stream', paired: true, peerId: 'peer-mac', streamUp: false }
		});
		expect(states(stale)[0]).toBe('local:warn:nodeDown');
		const up = bridgeStatusRows({
			local: { state: 'online', route: 'stream', paired: true, peerId: 'peer-mac', streamUp: true }
		});
		expect(states(up)[0]).toBe('local:ok:answers');
	});

	it('a phone using the computer’s bridge: the computer answers, through a device', () => {
		const rows = bridgeStatusRows({ local: { state: 'online', route: 'device', paired: true } });
		expect(states(rows)[0]).toBe('local:ok:viaDevice');
	});
});

describe('hostedBridgeOf', () => {
	const peers = { aleph: 'peer-aleph', near: 'peer-near' };

	it('the books’ bridge is a hosted one when its node is a VM’s', () => {
		expect(hostedBridgeOf('peer-aleph', peers)).toBe('aleph');
		expect(hostedBridgeOf('peer-near', peers)).toBe('near');
	});

	it('the bridge on a computer, or none, is not hosted', () => {
		expect(hostedBridgeOf('peer-mac', peers)).toBe(null);
		expect(hostedBridgeOf(null, peers)).toBe(null);
		expect(hostedBridgeOf('peer-mac', null)).toBe(null);
		// No VM known and no bridge paired: nothing equals nothing, and that is not a hosted bridge.
		expect(hostedBridgeOf(null, { aleph: null, near: null })).toBe(null);
		expect(hostedBridgeOf(undefined, {})).toBe(null);
	});
});

describe('hostedVmRunning', () => {
	it('a VM on Aleph that was not stopped, or a bridge the contract holds', () => {
		expect(hostedVmRunning({ aleph: { vm: { instance: HASH } } })).toBe(true);
		expect(hostedVmRunning({ near: { running: true } })).toBe(true);
	});

	it('none, or a stopped one', () => {
		expect(hostedVmRunning({})).toBe(false);
		expect(hostedVmRunning({ aleph: { vm: null }, near: null })).toBe(false);
		expect(
			hostedVmRunning({ aleph: { vm: { instance: HASH, stoppedAt: '2026-01-01T00:00:00Z' } } })
		).toBe(false);
		expect(hostedVmRunning({ near: { running: false } })).toBe(false);
	});
});

describe('expectedBridge', () => {
	const peers = { aleph: 'peer-aleph', near: 'peer-near' };

	it('the hosted bridge that is the books’ bridge', () => {
		expect(expectedBridge({ peerId: 'peer-aleph', paired: true, peers })).toBe('aleph');
		expect(expectedBridge({ peerId: 'peer-near', paired: true, peers })).toBe('near');
	});

	it('the bridge on a computer when that is paired, whatever VM the books once started', () => {
		expect(expectedBridge({ peerId: 'peer-mac', paired: true, peers })).toBe('local');
		expect(expectedBridge({ peerId: null, paired: true, peers, alephVm: { instance: HASH } })).toBe(
			'local'
		);
	});

	it('nothing paired: a VM the books started and did not unlock yet, or stopped; else none', () => {
		expect(expectedBridge({ paired: false, alephVm: { instance: HASH } })).toBe('aleph');
		expect(
			expectedBridge({
				paired: false,
				alephVm: { instance: HASH, stoppedAt: '2026-01-01T00:00:00Z' }
			})
		).toBe('aleph');
		expect(expectedBridge({ paired: false })).toBe(null);
	});
});

describe('llmAttested', () => {
	const at = '2026-01-01T10:00:00.000Z';
	const tee = { itemHash: HASH, measurement: 'b'.repeat(96), verifiedAt: at, error: null };

	it('only what the bridge itself reports as checked', () => {
		expect(llmAttested({ configured: true, models: { primary: 'model-a' }, tee })).toEqual({
			model: 'model-a',
			verifiedAt: at
		});
	});

	it('not a pin that was not checked yet, a check that failed, or no model', () => {
		expect(llmAttested({ configured: true, tee: { ...tee, verifiedAt: null } })).toBe(null);
		expect(llmAttested({ configured: true, tee: { ...tee, error: 'measurement differs' } })).toBe(
			null
		);
		expect(llmAttested({ configured: false, tee })).toBe(null);
		expect(llmAttested({ configured: true, tee: null })).toBe(null);
		expect(llmAttested({ configured: true, tee: { ...tee, verifiedAt: 'yes' } })).toBe(null);
		expect(llmAttested(null)).toBe(null);
	});
});

describe('hostedNotUp', () => {
	const attestedAt = '2026-01-01T10:00:00.000Z';
	const kept = { instance: HASH, attestedAt };
	const vm = { instance: HASH, stoppedAt: null };
	const at = (/** @type {number} */ minutes) => Date.parse(attestedAt) + minutes * 60_000;

	it('unlocked, never reached, three minutes on: did not come up', () => {
		expect(hostedNotUp({ kept, vm, reached: false, now: at(3) })).toBe(true);
		expect(hostedNotUp({ kept, vm: null, reached: false, now: at(10) })).toBe(true);
	});

	it('still booting, or reached once: no such notice', () => {
		expect(hostedNotUp({ kept, vm, reached: false, now: at(2) })).toBe(false);
		expect(hostedNotUp({ kept, vm, reached: true, now: at(30) })).toBe(false);
	});

	it('another VM, a stopped one, or none unlocked: nothing to say', () => {
		expect(
			hostedNotUp({ kept, vm: { instance: 'b'.repeat(64) }, reached: false, now: at(9) })
		).toBe(false);
		expect(
			hostedNotUp({ kept, vm: { ...vm, stoppedAt: attestedAt }, reached: false, now: at(9) })
		).toBe(false);
		expect(hostedNotUp({ kept: null, vm, reached: false, now: at(9) })).toBe(false);
		expect(hostedNotUp({ kept: { instance: HASH }, vm, reached: false, now: at(9) })).toBe(false);
	});
});

describe('offersLocalBesideHosted', () => {
	const stopped = { hosted: 'aleph', token: null, state: 'online', route: 'local', here: true };

	it('a stopped hosted bridge and one answering on this computer: offered', () => {
		expect(offersLocalBesideHosted(stopped)).toBe(true);
		expect(offersLocalBesideHosted({ ...stopped, hosted: 'near' })).toBe(true);
	});

	it('not when the books’ bridge is the one here, or one is paired here by code already', () => {
		expect(offersLocalBesideHosted({ ...stopped, hosted: null })).toBe(false);
		expect(offersLocalBesideHosted({ ...stopped, token: 'tok' })).toBe(false);
	});

	it('not when what answers is the hosted bridge over its stream, or another device’s', () => {
		expect(offersLocalBesideHosted({ ...stopped, route: 'stream' })).toBe(false);
		expect(offersLocalBesideHosted({ ...stopped, route: 'device' })).toBe(false);
	});

	it('not when nothing answers here, or on a phone', () => {
		expect(offersLocalBesideHosted({ ...stopped, state: 'offline' })).toBe(false);
		expect(offersLocalBesideHosted({ ...stopped, state: 'checking' })).toBe(false);
		expect(offersLocalBesideHosted({ ...stopped, here: false })).toBe(false);
	});
});

describe('the Aleph row reads the hosted model (#1070)', () => {
	const OTHER = 'b'.repeat(64);
	const local = { state: 'offline', paired: false };
	const started = '2026-01-01T10:00:00.000Z';
	const vm = { instance: HASH, startedAt: started };
	const kept = { instance: HASH, peerId: 'bridge-peer', attestedAt: started };
	/** @param {any} aleph */
	const row = (aleph) => states(bridgeStatusRows({ local, aleph }))[1];

	it('a VM Aleph does not hold is neither running nor unlocked', () => {
		expect(row({ vm, kept, said: { instance: HASH, state: 'gone' } })).toBe('aleph:err:gone');
		// What Aleph said of another VM says nothing of this one.
		expect(row({ vm, kept, said: { instance: OTHER, state: 'gone' } })).toBe('aleph:ok:unlocked');
	});

	it('an unlock that ended is not "unlocked", with or without a VM started here', () => {
		const ended = { ...kept, instance: OTHER, stoppedAt: started };
		expect(row({ vm: null, kept: ended })).toBe('aleph:idle:none');
		expect(row({ vm: { ...vm, stoppedAt: started }, kept: ended })).toBe('aleph:idle:stopped');
		expect(
			hostedNotUp({ kept: ended, vm: null, reached: false, now: Date.parse(started) + 1e7 })
		).toBe(false);
		expect(hostedVmRunning({ aleph: { vm: null, kept: ended } })).toBe(false);
	});

	it('a VM unlocked by its hash counts while the one started here is stopped', () => {
		const byHash = { ...kept, instance: OTHER };
		expect(row({ vm: { ...vm, stoppedAt: started }, kept: byHash })).toBe('aleph:ok:unlocked');
		expect(hostedVmRunning({ aleph: { vm: null, kept: byHash } })).toBe(true);
	});
});
