// May a backup run by itself now, and if not, why (#1068, #1074 BK5) – as
// two pure questions the adapter (auto.svelte.js) asks, with the facts it
// gathered: `autoPlan` when the books changed or a run ended ("is a run
// planned, and for when"), `autoDecision` when the planned time has come
// ("does it start").
//
// An automatic run that failed is not tried again after the usual quiet
// time: every try packs and uploads everything since the last backup Aleph
// keeps, and writes a row into the history that syncs to every device. It
// waits longer each time, and after AUTO_MAX_FAILURES in a row it waits for
// a person, as after a refusal. And it does not start while the chain's
// newest increment is one Aleph refused or does not know: the cheap way out
// is on that row, or a backup by hand.

/** After this many automatic runs that failed in a row, no more by itself. */
export const AUTO_MAX_FAILURES = 3;

/**
 * How long a failed run waits before the next, in quiet times (five minutes
 * each): after the first failure 30 minutes, after the second 2 hours.
 */
export const AUTO_RETRY_QUIET_TIMES = Object.freeze([1, 6, 24]);

/**
 * @typedef {'paused' | 'chain' | 'key' | 'credits' | 'refused' | 'unknown' | 'retrying' | 'error'} AutoBlocked
 *   why it does not run by itself, as the header says it: the network is
 *   paused; the next backup is a full one; nothing may keep it; the credits
 *   would not last; Aleph refused the newest increment; Aleph does not know
 *   it; the last run failed and it tries again later; it failed for good and
 *   waits for a person
 * @typedef {{ count: number, at: number, blocked: AutoBlocked }} AutoFailures
 *   the automatic runs that failed in a row, when the last one did (ms), and
 *   what the header says since
 */

/**
 * The chain's newest increment, when Aleph refused it or does not know it –
 * after the run that shipped it, or during it. A later row for the same
 * chain that Aleph keeps or is still deciding on ends that.
 *
 * @param {{ kind?: string, base?: string, at: string, sequence?: number, status: string }[]} backups
 * @param {string | null | undefined} base the chain's full backup's CID
 * @returns {'refused' | 'unknown' | null}
 */
export function stalledIncrement(backups, base) {
	if (!base) return null;
	const newest = backups
		.filter((b) => b.kind === 'increment' && b.base === base)
		.sort((a, b) =>
			a.at === b.at ? (b.sequence ?? 0) - (a.sequence ?? 0) : a.at < b.at ? 1 : -1
		)[0];
	return newest?.status === 'rejected'
		? 'refused'
		: newest?.status === 'unknown'
			? 'unknown'
			: null;
}

/**
 * The failures after one more automatic run did not make its backup.
 *
 * @param {AutoFailures | null} before
 * @param {object} run
 * @param {number} run.now ms
 * @param {boolean} [run.final] a failure another try cannot mend (an older
 *   bridge that keeps increments without their chain): no more by itself at once
 * @param {'credits'} [run.held] not failed, but stopped before the upload
 *   because the credits would not last: paced the same, and said as that
 * @returns {AutoFailures}
 */
export function failuresAfter(before, { now, final = false, held }) {
	const count = final ? AUTO_MAX_FAILURES : Math.min(AUTO_MAX_FAILURES, (before?.count ?? 0) + 1);
	return {
		count,
		at: now,
		blocked: held ?? (count >= AUTO_MAX_FAILURES ? 'error' : 'retrying')
	};
}

/** @param {unknown} kept what the adapter read back @returns {AutoFailures | null} */
export function failuresFrom(kept) {
	const f = /** @type {any} */ (kept);
	if (!f || typeof f !== 'object') return null;
	if (!Number.isInteger(f.count) || f.count < 1 || !Number.isFinite(f.at)) return null;
	const count = Math.min(AUTO_MAX_FAILURES, f.count);
	return {
		count,
		at: Number(f.at),
		blocked: f.blocked === 'credits' ? 'credits' : count >= AUTO_MAX_FAILURES ? 'error' : 'retrying'
	};
}

/**
 * Whether an automatic run is planned, and for when.
 *
 * @param {object} facts
 * @param {boolean} facts.auto automatic backup is on, on this device
 * @param {number} facts.unsaved collections the last backup does not have
 * @param {boolean} facts.running a backup is under way
 * @param {boolean} [facts.reader] who only reads backs nothing up (#641)
 * @param {'refused' | 'unknown' | null} [facts.stalled] the chain's newest increment (`stalledIncrement`)
 * @param {AutoFailures | null} [facts.failures]
 * @param {number} facts.delay the quiet time, ms
 * @param {number} facts.now ms
 * @returns {{ at: number | null, blocked: AutoBlocked | '' }} `at`: when it starts, null: nothing planned;
 *   `blocked`: what stands in its way as far as this question knows, '' when nothing does
 */
export function autoPlan({
	auto,
	unsaved,
	running,
	reader = false,
	stalled = null,
	failures = null,
	delay,
	now
}) {
	if (!auto) return { at: null, blocked: '' };
	const blocked = stalled ?? failures?.blocked ?? '';
	if (!unsaved || running || reader || stalled) return { at: null, blocked };
	if (!failures) return { at: now + delay, blocked: '' };
	if (failures.count >= AUTO_MAX_FAILURES) return { at: null, blocked };
	// A write restarts the quiet time, but never brings the next try forward.
	const wait = delay * AUTO_RETRY_QUIET_TIMES[failures.count];
	return { at: Math.max(now + delay, failures.at + wait), blocked };
}

/**
 * Whether the run planned starts now.
 *
 * @param {object} facts
 * @param {boolean} facts.auto
 * @param {number} facts.unsaved
 * @param {boolean} facts.running
 * @param {boolean} [facts.reader]
 * @param {boolean} facts.paused the network is paused
 * @param {boolean} facts.chainUsable there is a chain this device can go on with
 * @param {'refused' | 'unknown' | null} facts.stalled
 * @param {boolean} facts.canKeep this browser's key is granted, or a bridge signs
 * @returns {{ run: true } | { run: false, blocked: AutoBlocked | 'reader' | 'nothing' }}
 */
export function autoDecision({
	auto,
	unsaved,
	running,
	reader = false,
	paused,
	chainUsable,
	stalled,
	canKeep
}) {
	if (!auto || !unsaved || running) return { run: false, blocked: 'nothing' };
	if (reader) return { run: false, blocked: 'reader' };
	if (paused) return { run: false, blocked: 'paused' };
	if (!chainUsable) return { run: false, blocked: 'chain' };
	if (stalled) return { run: false, blocked: stalled };
	if (!canKeep) return { run: false, blocked: 'key' };
	return { run: true };
}
