// The hosted bridge's state, decided once (#1070, #1074 BR1): from what the
// books record – the VM they started (`bridge/hosted-vm`) and the VM unlocked
// last (`bridge/hosted`) –, what Aleph last said of it, what the VM says of
// its own start, and the time. The card, the status block and the connection
// state read "runs" and "unlocked" here instead of each working it out.
//
// Pure: facts in, plain data out.

/** How long a VM may take after the unlock before it counts as not come up. */
export const NOT_UP_AFTER_MS = 3 * 60_000;

/**
 * What an answer of Aleph about an INSTANCE means (`instanceStatus().status`):
 *
 * - `held`       Aleph holds it: processed (or still pending)
 * - `forgotten`  a FORGET ended it
 * - `gone`       Aleph does not hold it and no FORGET says when it ended: unknown to it (404),
 *                rejected, or removed
 *
 * @param {string} status
 * @returns {'held' | 'forgotten' | 'gone'}
 */
export function alephVerdict(status) {
	if (status === 'processed' || status === 'pending') return 'held';
	if (status === 'forgotten') return 'forgotten';
	return 'gone';
}

/**
 * @typedef {object} HostedFacts
 * @property {any} [vm] the VM the books started (`bridge/hosted-vm`), or none
 * @property {any} [kept] the VM unlocked last (`bridge/hosted`), or none
 * @property {{ instance: string, state: string } | null} [aleph] what Aleph last said, and of which
 *   VM: `running`, `gone`, `forgotten`, `unreachable`, … (reconcileHostedVm)
 * @property {'starting' | 'nodeStuck' | 'noRelay' | null} [startHint] what the unlocked VM says of
 *   its own start (hosted-start.js `hostedStartHint`)
 * @property {boolean} [reached] its node was connected to this device since the unlock
 * @property {number} now ms
 * @property {number} [notUpAfterMs]
 */

/**
 * @typedef {object} HostedState
 * @property {'none' | 'requested' | 'starting' | 'halfway' | 'running-locked' | 'running' | 'not-up'
 *   | 'stopped' | 'stopped-itself' | 'unknown-to-aleph'} state
 * @property {'start' | 'continue' | 'unlock' | 'stop' | null} primary
 * @property {string | null} instance the VM the state is about
 * @property {boolean} recorded that VM is the one the books started (not one unlocked by its hash)
 * @property {boolean} runs the books hold it as running, and Aleph has not said otherwise
 * @property {boolean} unlocked it runs and was unlocked from these books
 * @property {boolean} confirmed Aleph said it holds this VM
 * @property {string | null} since
 * @property {string | null} stoppedAt
 */

/** The record of an unlock that still stands: not ended (stopped from the list, or gone at Aleph). @param {any} kept */
const live = (kept) => Boolean(kept && typeof kept.instance === 'string' && !kept.stoppedAt);

/**
 * The VM the books hold as unlocked, or null. The record of the last unlock
 * counts unless it ended, its VM is recorded as stopped, or the books have
 * started another VM since that is not unlocked yet.
 *
 * @param {any} vm @param {any} kept
 * @returns {string | null} its INSTANCE hash
 */
export function unlockedInstance(vm, kept) {
	if (!live(kept)) return null;
	if (!vm) return kept.instance;
	if (vm.instance === kept.instance) return vm.stoppedAt ? null : kept.instance;
	// Another VM than the one started here: only once that one has ended.
	return vm.stoppedAt ? kept.instance : null;
}

/** The VM the books started is recorded as running. @param {any} vm */
export const recordedRunning = (vm) => Boolean(vm && !vm.stoppedAt);

/**
 * @param {HostedFacts} f
 * @returns {HostedState}
 */
export function hostedState(f) {
	const vm = f.vm ?? null;
	const kept = f.kept ?? null;
	const unlocked = unlockedInstance(vm, kept);
	const recorded = recordedRunning(vm);
	const instance = recorded ? vm.instance : unlocked;
	const said = f.aleph && instance && f.aleph.instance === instance ? f.aleph.state : '';
	/** @param {HostedState['state']} state @param {HostedState['primary']} primary @param {Partial<HostedState>} [more] */
	const is = (state, primary, more = {}) => ({
		state,
		primary,
		instance,
		recorded,
		runs: false,
		unlocked: false,
		confirmed: said === 'running',
		since: (recorded ? (vm.startedAt ?? vm.requestedAt) : kept?.attestedAt) ?? null,
		stoppedAt: null,
		...more
	});

	if (!instance) {
		if (!vm) return is('none', 'start', { since: null });
		return is(vm.stoppedItself ? 'stopped-itself' : 'stopped', 'start', {
			instance: vm.instance,
			since: vm.startedAt ?? null,
			stoppedAt: vm.stoppedAt ?? null
		});
	}
	// Aleph does not hold it and names no FORGET: neither running nor stopped at a known time.
	if (said === 'gone') return is('unknown-to-aleph', 'stop');
	// Its INSTANCE went out, Aleph's answer never reached the books (#1071).
	if (recorded && !vm.startedAt && vm.requestedAt)
		return is('requested', 'continue', { runs: false });
	if (!unlocked) {
		// Started here and never unlocked, or unlocked once and that unlock no longer stands.
		return is(vm.unlockedAt ? 'running-locked' : 'halfway', 'continue', { runs: true });
	}
	const up = { runs: true, unlocked: true };
	if (f.startHint === 'starting') return is('starting', 'stop', up);
	if (f.startHint) return is('not-up', 'unlock', up);
	const at = Date.parse(kept.attestedAt ?? '');
	const late = Number.isFinite(at) && f.now - at >= (f.notUpAfterMs ?? NOT_UP_AFTER_MS);
	// Only once Aleph confirmed it still holds the VM: until then nothing says it did not come up.
	if (!f.reached && late && said === 'running') return is('not-up', 'unlock', up);
	return is('running', 'stop', up);
}
