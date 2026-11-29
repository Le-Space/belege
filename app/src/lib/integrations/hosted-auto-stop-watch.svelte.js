// What the running hosted bridge says of its auto-stop (#1059), read while
// the app is open by HostedAutoStopWarning (in the layout) and shown by the
// card as well: for which VM, the kept setting, whether its image can stop
// itself, and the coming stop.

export const autoStopWatch = $state({
	/** @type {string | null} */
	instance: null,
	/** @type {import('./hosted-auto-stop.js').AutoStop | null} */
	setting: null,
	/** Whether the image says it can stop itself; null while unknown (the VM did not answer). @type {boolean | null} */
	knows: null,
	/** @type {import('./hosted-auto-stop.js').AutoStopState | null} */
	state: null
});

/**
 * @param {string | null} instance
 * @param {import('./hosted-auto-stop.js').AutoStop | null} setting
 * @param {{ knows: boolean, state: import('./hosted-auto-stop.js').AutoStopState | null } | null} said
 */
export function noteAutoStop(instance, setting, said) {
	autoStopWatch.instance = instance;
	autoStopWatch.setting = setting;
	autoStopWatch.knows = said ? said.knows : null;
	autoStopWatch.state = said?.state ?? null;
}

export const resetAutoStop = () => noteAutoStop(null, null, null);

/**
 * Ask once: the kept setting from the sealed settings, and – only with one –
 * the VM's status page.
 *
 * @param {string | null} instance the running VM these books unlocked
 */
export async function askAutoStop(instance) {
	if (!instance) return resetAutoStop();
	const [{ hostedAutoStop }, { fetchAutoStopStatus }] = await Promise.all([
		import('$lib/session.svelte.js'),
		import('./hosted-start.js')
	]);
	const setting = await hostedAutoStop().catch(() => null);
	const said = setting ? await fetchAutoStopStatus(instance) : null;
	noteAutoStop(instance, setting, said);
}
