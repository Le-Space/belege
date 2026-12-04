// What the hosted bridges' cards last read (HostedBridgeCard, NearBridgeCard),
// shared with the status block above them (BridgeStatus.svelte) so a start,
// an unlock or a stop on a card shows there at once.
import {
	hostedBridgeRecord,
	hostedVmRecord,
	keepHostedBankSessions,
	nearHostedRecord
} from '$lib/session.svelte.js';
import { bridge } from './bridge-state.svelte.js';
import { hostedBridgeOf } from './bridge-status.js';

export const hosted = $state({
	/**
	 * `said`: what Aleph last answered about it, and for which VM (the card asks, #1070).
	 * @type {{ vm: any, kept: any, said: { instance: string, state: string } | null }}
	 */
	aleph: { vm: null, kept: null, said: null },
	/** @type {{ running: boolean, pending: string | null, peerId: string | null, attestedAt: string | null } | null} */
	near: null,
	/** @type {{ aleph: string | null, near: string | null }} the hosted bridges' nodes, as the books keep them */
	peers: { aleph: null, near: null },
	/**
	 * What the unlocked VM on Aleph says about its own start, as its card last read it
	 * (HostedBridgeCard, hosted-start.js): for which instance, the sentence that fits, and
	 * whether it never came up. The status block says the same as the card.
	 * @type {{ instance: string | null, hint: 'starting' | 'nodeStuck' | 'noRelay' | null, notUp: boolean }}
	 */
	start: { instance: null, hint: null, notUp: false }
});

/**
 * @param {string | null} instance the unlocked VM
 * @param {'starting' | 'nodeStuck' | 'noRelay' | null} hint hosted-start.js `hostedStartHint`
 * @param {boolean} notUp unlocked for minutes, its node never reached this device (bridge-status.js `hostedNotUp`)
 */
export function noteAlephStart(instance, hint, notUp) {
	const s = hosted.start;
	if (s.instance === instance && s.hint === hint && s.notUp === notUp) return;
	hosted.start = { instance, hint, notUp };
}

/** The start of the VM unlocked last, for the status block: nothing of another VM's. */
export function alephStart() {
	const mine =
		Boolean(hosted.start.instance) && hosted.start.instance === hosted.aleph.kept?.instance;
	return { startHint: mine ? hosted.start.hint : null, notUp: mine && hosted.start.notUp };
}

/**
 * @param {any} kept the VM unlocked last (hostedBridgeRecord)
 * @param {any} vm the VM the books started (hostedVmRecord)
 * @param {{ instance: string, state: string } | null} [said] what Aleph answered; left as it is when not given
 */
export function noteAleph(kept, vm, said) {
	hosted.aleph = { kept, vm, said: said === undefined ? hosted.aleph.said : said };
	hosted.peers.aleph = kept?.peerId ?? null;
}

/** Read the Aleph records from the sealed settings (no network). */
export async function loadAleph() {
	const [kept, vm] = await Promise.all([hostedBridgeRecord(), hostedVmRecord()]);
	noteAleph(kept, vm);
}

/** @param {{ contract: any, kept: any } | null} status what nearBridgeStatus answered */
export function noteNear(status) {
	hosted.near = status
		? {
				running: Boolean(status.contract?.bridge?.valid),
				pending: status.contract?.request?.kind ?? null,
				peerId: status.kept?.peerId ?? null,
				attestedAt: status.kept?.attestedAt ?? null
			}
		: null;
	if (status) hosted.peers.near = status.kept?.peerId ?? null;
}

/** Read the hosted bridges' peer ids from the sealed settings (no network). */
export async function loadHostedPeers() {
	const [kept, near] = await Promise.all([hostedBridgeRecord(), nearHostedRecord()]);
	hosted.peers = { aleph: kept?.peerId ?? null, near: near?.peerId ?? null };
}

/** The books' bridge is a hosted one: what is asked over the stream goes to the VM. */
export const booksBridgeHosted = () => hostedBridgeOf(bridge.peerId, hosted.peers);

/**
 * After a bank was linked or unlinked: on a hosted bridge, which keeps it in
 * memory only, the books take the sealed file back (#1059). Never in the
 * way of the link itself.
 */
export async function keepBankSessionsIfHosted() {
	await loadHostedPeers().catch(() => {});
	if (!booksBridgeHosted()) return false;
	return keepHostedBankSessions().catch(() => false);
}
