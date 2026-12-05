// The hosted bridge is a device of the books while its VM runs. Once the VM
// ended – stopped here, forgotten at Aleph, stopped by itself – its bridge
// leaves the devices. That removal can fail or be impossible at that moment
// (device sync not up yet right after the books were opened, a device that
// may not write), and the VM's record says "stopped" all the same. So the
// books keep, with the record of the VM unlocked last, whether its bridge
// left the devices, and it is tried again until it did.
//
// Headless: the records, the removal, the writer and the clock are handed in.

/**
 * @typedef {object} Kept the VM unlocked last (`bridge/hosted`), as far as this rule reads it
 * @property {string} instance
 * @property {string} [peerId] its bridge's node
 * @property {string} [stoppedAt] its unlock ended
 * @property {string} [deviceRemovedAt] its bridge left the devices
 */

/**
 * The node that still has to leave the devices: the bridge of the VM unlocked
 * last, when that VM ended and its removal is not recorded.
 *
 * @param {object} p
 * @param {Kept | null | undefined} p.kept
 * @param {{ instance?: string, stoppedAt?: string } | null | undefined} [p.vm] the VM the books started
 * @param {string | null} [p.ended] an instance known to have ended just now, whatever the records say yet
 * @returns {string | null}
 */
export function bridgeToRemove({ kept, vm, ended }) {
	if (!kept || typeof kept.instance !== 'string' || !kept.peerId || kept.deviceRemovedAt)
		return null;
	const over =
		Boolean(kept.stoppedAt) ||
		ended === kept.instance ||
		(vm?.instance === kept.instance && Boolean(vm?.stoppedAt));
	return over ? kept.peerId : null;
}

/**
 * Remove the ended VM's bridge from the devices and record that it left.
 * `removed`: it left now; `pending`: it has to and could not (no device sync,
 * or the removal failed) – the next call tries again; `none`: nothing to do.
 * A removal that worked while the record could not be written is tried again
 * too: removing a device that is gone changes nothing.
 *
 * @param {{ kept: Kept | null | undefined, vm?: any, ended?: string | null }} facts
 * @param {object} deps
 * @param {((peerId: string) => Promise<unknown>) | null} deps.remove null: device sync does not run
 * @param {(record: any) => Promise<unknown>} deps.write writes the whole `bridge/hosted` record
 * @param {() => string} deps.now ISO time
 * @returns {Promise<'removed' | 'pending' | 'none'>}
 */
export async function removeEndedBridge(facts, { remove, write, now }) {
	const peerId = bridgeToRemove(facts);
	if (!peerId) return 'none';
	if (!remove) return 'pending';
	try {
		await remove(peerId);
		await write({ .../** @type {Kept} */ (facts.kept), deviceRemovedAt: now() });
	} catch {
		return 'pending';
	}
	return 'removed';
}
