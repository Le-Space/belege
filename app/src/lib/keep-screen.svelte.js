// "Bildschirm wach halten" by hand, from the header (KeepScreenToggle.svelte).
// A backup, a restore or the move of the books hold the screen on by
// themselves (wake-lock.js); syncing with another device does not, and a
// phone that darkens its screen throttles the tab until the connection drops.
// The switch is one more holder of the same lock: off releases only this one,
// a run's own hold stays.
//
// Kept in memory only, for this session: locking the books reloads the page,
// and closing it ends it, so neither leaves the screen on. Nothing about it
// is written anywhere – it says nothing secret, but a switch that keeps a
// phone's screen on should not come back by itself after a reload.
import { canKeepAwake, keepAwake, screenHeld, watchAwake, awakeHolders } from './wake-lock.js';

export const keepScreen = $state({
	/** switched on by hand */
	manual: false,
	/** the browser holds the lock right now (for us or for a run) */
	held: false,
	/** holders other than the switch: a backup, a restore, a move */
	automatic: 0
});

/** @type {(() => void) | null} */
let letSleep = null;

function follow() {
	keepScreen.held = screenHeld();
	keepScreen.automatic = Math.max(0, awakeHolders() - (letSleep ? 1 : 0));
}
watchAwake(follow);

/** @param {boolean} on */
export function setKeepScreenOn(on) {
	if (on && !letSleep) {
		keepScreen.manual = true;
		letSleep = keepAwake();
	} else if (!on && letSleep) {
		const release = letSleep;
		letSleep = null;
		keepScreen.manual = false;
		release();
	}
	follow();
}

/**
 * Where the switch is offered: where the browser can hold the screen on, and
 * on a touch screen – a phone or tablet. A desktop browser neither darkens
 * the screen within minutes nor throws away a tab in front; its runs hold the
 * lock by themselves, and one more switch in the header is only clutter there.
 */
export function offerKeepScreen() {
	if (!canKeepAwake() || typeof window === 'undefined') return false;
	return Boolean(window.matchMedia?.('(pointer: coarse)').matches);
}
