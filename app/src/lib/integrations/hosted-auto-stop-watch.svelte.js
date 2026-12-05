// What the running hosted bridge says of its auto-stop (#1059), read while
// the app is open by HostedAutoStopWarning (in the layout) and shown by the
// card as well: for which VM, the kept setting, what that VM was handed of it
// (#1073), whether its image can stop itself, and the coming stop.

import { autoStopView } from '$lib/bridge-connection/core/hosted/auto-stop.js';

export const autoStopWatch = $state({
	/** @type {string | null} */
	instance: null,
	/** What the books want. @type {import('./hosted-auto-stop.js').AutoStop | null} */
	setting: null,
	/**
	 * What the VM holds beside it (core/hosted/auto-stop.js `autoStopView`); null without a VM.
	 * @type {ReturnType<typeof autoStopView> | null}
	 */
	view: null,
	/** Whether the image says it can stop itself; null while unknown (the VM did not answer). @type {boolean | null} */
	knows: null,
	/** @type {import('./hosted-auto-stop.js').AutoStopState | null} */
	state: null
});

/**
 * @param {string | null} instance
 * @param {import('./hosted-auto-stop.js').AutoStop | null} setting
 * @param {{ knows: boolean, state: import('./hosted-auto-stop.js').AutoStopState | null } | null} said
 * @param {ReturnType<typeof autoStopView> | null} [view]
 */
export function noteAutoStop(instance, setting, said, view = null) {
	autoStopWatch.instance = instance;
	autoStopWatch.setting = setting;
	autoStopWatch.view = view;
	autoStopWatch.knows = said ? said.knows : null;
	autoStopWatch.state = said?.state ?? null;
}

export const resetAutoStop = () => noteAutoStop(null, null, null);

/**
 * Ask once: the kept setting and what the VM was handed, from the sealed
 * settings, and – when the VM holds a setting, whatever the books want by
 * now – the VM's status page.
 *
 * @param {string | null} instance the running VM these books unlocked
 */
export async function askAutoStop(instance) {
	if (!instance) return resetAutoStop();
	const [{ hostedAutoStop, hostedBridgeRecord }, { fetchAutoStopStatus }] = await Promise.all([
		import('$lib/session.svelte.js'),
		import('./hosted-start.js')
	]);
	const [setting, kept] = await Promise.all([
		hostedAutoStop().catch(() => null),
		hostedBridgeRecord().catch(() => null)
	]);
	const view = autoStopView({
		wanted: setting,
		handed: kept?.instance === instance ? kept.autoStop : undefined
	});
	// What stops this VM is what it holds: asked also when the books say "off" by now.
	const said = setting || view.effective ? await fetchAutoStopStatus(instance) : null;
	noteAutoStop(instance, setting, said, view);
}
