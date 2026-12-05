// The ended VM's bridge leaves the devices, and that is tried until it did.
// Every hash and node id is made up.
import { describe, expect, it, vi } from 'vitest';

import { bridgeToRemove, removeEndedBridge } from './device.js';

const VM = 'a'.repeat(64);
const OTHER_VM = 'b'.repeat(64);
const NOW = '2026-01-02T10:00:00.000Z';
const kept = { instance: VM, peerId: 'bridge-peer', host: 'vm.example.com' };

describe('which bridge still has to leave the devices', () => {
	it('none while its VM runs', () => {
		expect(bridgeToRemove({ kept, vm: { instance: VM } })).toBeNull();
		expect(bridgeToRemove({ kept, vm: null })).toBeNull();
		expect(bridgeToRemove({ kept: null, vm: { instance: VM, stoppedAt: NOW } })).toBeNull();
	});

	it('the one of a VM recorded as stopped', () => {
		expect(bridgeToRemove({ kept, vm: { instance: VM, stoppedAt: NOW } })).toBe('bridge-peer');
	});

	it('the one whose unlock ended, whatever the started VM is', () => {
		const ended = { ...kept, stoppedAt: NOW };
		expect(bridgeToRemove({ kept: ended, vm: { instance: OTHER_VM } })).toBe('bridge-peer');
	});

	it('the one of a VM that ended just now, before a record says so', () => {
		expect(bridgeToRemove({ kept, vm: { instance: VM }, ended: VM })).toBe('bridge-peer');
		expect(bridgeToRemove({ kept, vm: { instance: VM }, ended: OTHER_VM })).toBeNull();
	});

	it('not the one of another VM that stopped', () => {
		expect(bridgeToRemove({ kept, vm: { instance: OTHER_VM, stoppedAt: NOW } })).toBeNull();
	});

	it('none once its removal is recorded, and none without a node', () => {
		const vm = { instance: VM, stoppedAt: NOW };
		expect(bridgeToRemove({ kept: { ...kept, deviceRemovedAt: NOW }, vm })).toBeNull();
		expect(bridgeToRemove({ kept: { instance: VM }, vm })).toBeNull();
	});
});

describe('removing it', () => {
	const vm = { instance: VM, stoppedAt: NOW };
	const deps = () => ({
		remove: vi.fn(async () => {}),
		write: vi.fn(async () => {}),
		now: () => NOW
	});

	it('removes the device and records that it left', async () => {
		const d = deps();
		expect(await removeEndedBridge({ kept, vm }, d)).toBe('removed');
		expect(d.remove).toHaveBeenCalledWith('bridge-peer');
		expect(d.write).toHaveBeenCalledWith({ ...kept, deviceRemovedAt: NOW });
	});

	it('does nothing while the VM runs', async () => {
		const d = deps();
		expect(await removeEndedBridge({ kept, vm: { instance: VM } }, d)).toBe('none');
		expect(d.remove).not.toHaveBeenCalled();
		expect(d.write).not.toHaveBeenCalled();
	});

	it('without device sync it stays open, and the next call removes it', async () => {
		const d = deps();
		expect(await removeEndedBridge({ kept, vm }, { ...d, remove: null })).toBe('pending');
		expect(d.write).not.toHaveBeenCalled();
		expect(await removeEndedBridge({ kept, vm }, d)).toBe('removed');
	});

	it('a removal that fails stays open and records nothing', async () => {
		const d = deps();
		d.remove.mockRejectedValueOnce(new Error('made up'));
		expect(await removeEndedBridge({ kept, vm }, d)).toBe('pending');
		expect(d.write).not.toHaveBeenCalled();
		expect(await removeEndedBridge({ kept, vm }, d)).toBe('removed');
	});

	it('a record that cannot be written leaves it open: removed again next time', async () => {
		const d = deps();
		d.write.mockRejectedValueOnce(new Error('made up'));
		expect(await removeEndedBridge({ kept, vm }, d)).toBe('pending');
		expect(await removeEndedBridge({ kept, vm }, d)).toBe('removed');
		expect(d.remove).toHaveBeenCalledTimes(2);
	});

	it('is done once: a recorded removal is not repeated', async () => {
		const d = deps();
		const left = { ...kept, deviceRemovedAt: NOW };
		expect(await removeEndedBridge({ kept: left, vm }, d)).toBe('none');
		expect(d.remove).not.toHaveBeenCalled();
	});
});
