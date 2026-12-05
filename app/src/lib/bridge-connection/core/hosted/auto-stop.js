// The hosted bridge's auto-stop has two holders (#1073): the setting the
// books keep – what the person wants – and what the running VM was handed at
// its unlock or at a later change. Only the second one stops the VM. The
// books therefore keep, with the record of the unlocked VM, what that VM was
// handed, and this module says whether the two agree.
//
// Headless: storage, the hand-over and the clock are handed in.

/**
 * @typedef {import('$lib/integrations/hosted-auto-stop.js').AutoStop} AutoStop
 * @typedef {object} Handed what the unlocked VM holds, kept in its record (`bridge/hosted`.autoStop)
 * @property {string} at when this was last settled with the VM
 * @property {AutoStop | null} setting the setting it holds; null: none, it runs until stopped
 * @property {'member' | 'limit'} [why] wanted at the unlock, but not handed: on a member's
 *   device (no key to sign the VM's FORGET with), or beyond what the guest takes in one hand-over
 */

/**
 * Whether an unlock hands the auto-stop over.
 *
 * @param {{ wanted: AutoStop | null, member: boolean, secrets: number, max: number }} p
 *   `secrets`: how many the unlock hands over besides; `max`: what the guest takes, the disk
 *   passphrase included
 * @returns {{ hand: true } | { hand: false, why: 'off' | 'member' | 'limit' }}
 */
export function handOverPlan({ wanted, member, secrets, max }) {
	if (!wanted) return { hand: false, why: 'off' };
	if (member) return { hand: false, why: 'member' };
	if (secrets + 1 >= max) return { hand: false, why: 'limit' };
	return { hand: true };
}

/**
 * What a VM holds after an unlock that followed `plan`.
 *
 * @param {ReturnType<typeof handOverPlan>} plan @param {AutoStop | null} wanted @param {string} at
 * @returns {Handed}
 */
export function handedAtUnlock(plan, wanted, at) {
	if (plan.hand) return { at, setting: wanted };
	return { at, setting: null, ...(plan.why === 'off' ? {} : { why: plan.why }) };
}

/** @param {AutoStop | null} a @param {AutoStop | null} b */
const same = (a, b) =>
	(a?.idleMinutes ?? null) === (b?.idleMinutes ?? null) &&
	(a?.dailyAt ?? null) === (b?.dailyAt ?? null) &&
	(a?.tz ?? null) === (b?.tz ?? null) &&
	(a?.postponeUntil ?? 0) === (b?.postponeUntil ?? 0);

/**
 * The auto-stop of the running, unlocked VM as it is, beside what the books want:
 *
 * - `off`         none wanted, none held
 * - `in-sync`     the VM holds what the books want
 * - `not-handed`  wanted, but the VM holds none: it runs until someone stops it (`why` from the unlock)
 * - `outdated`    the VM holds an earlier setting and stops by that one
 * - `still-on`    switched off in the books, but the VM still holds one and stops by it
 * - `unknown`     a VM unlocked before the books kept this (no `handed`): nothing is claimed
 *
 * `effective` is what stops this VM: the handed setting, or – while unknown – the wanted one.
 *
 * @param {{ wanted: AutoStop | null, handed: Handed | null | undefined }} p
 * @returns {{ code: 'off' | 'in-sync' | 'not-handed' | 'outdated' | 'still-on' | 'unknown', differs: boolean,
 *   why: 'member' | 'limit' | null, effective: AutoStop | null }}
 */
export function autoStopView({ wanted, handed }) {
	if (!handed || typeof handed !== 'object') {
		return { code: 'unknown', differs: false, why: null, effective: wanted };
	}
	const held = handed.setting ?? null;
	/** @param {'off' | 'in-sync' | 'not-handed' | 'outdated' | 'still-on'} code */
	const view = (code) => ({
		code,
		differs: code !== 'off' && code !== 'in-sync',
		why: code === 'not-handed' ? (handed.why ?? null) : null,
		effective: held
	});
	if (!wanted && !held) return view('off');
	if (wanted && !held) return view('not-handed');
	if (!wanted && held) return view('still-on');
	return view(same(wanted, held) ? 'in-sync' : 'outdated');
}

/**
 * Keep the wanted setting, hand it to the running VM, and record what the VM
 * holds only when it took it. A hand-over that fails leaves the handed record
 * as it was: the books then say that the VM still stops by the earlier
 * setting, or not at all.
 *
 * @param {AutoStop | null} setting
 * @param {object} deps
 * @param {(setting: AutoStop | null) => Promise<unknown>} deps.saveWanted
 * @param {(setting: AutoStop | null) => Promise<boolean>} deps.handOver attests the VM and hands
 *   `setting` over; false when no VM of these books runs unlocked; throws when it could not
 * @param {(handed: Handed) => Promise<unknown>} deps.noteHanded
 * @param {() => number} deps.now
 * @returns {Promise<{ setting: AutoStop | null, handedOver: boolean, error?: unknown }>}
 */
export async function keepAutoStop(setting, { saveWanted, handOver, noteHanded, now }) {
	await saveWanted(setting);
	let handedOver;
	try {
		handedOver = await handOver(setting);
	} catch (error) {
		return { setting, handedOver: false, error };
	}
	if (handedOver) await noteHanded({ at: new Date(now()).toISOString(), setting });
	return { setting, handedOver };
}
