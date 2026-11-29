// The hosted bridge stops itself (#1059, docs/hosted-auto-stop.md): after a
// quiet time without a command from a device, or daily at an hour in the
// person's time zone. The setting lives in the books' sealed settings
// (`bridge/hosted-auto-stop`), so it follows the books to every device. The
// VM gets it as the secret `auto_stop` (bridge/rootfs/files/
// belege-bridge-auto-stop), together with a FORGET of exactly this VM that
// this browser signed with the key that pays for it: when a stop is due, the
// VM sends that FORGET itself. It holds no key, only that one message.
//
// Off by default until the paid round trip on a real node has passed.

/** The sealed settings record. */
export const AUTO_STOP_SETTING = 'bridge/hosted-auto-stop';

/** The quiet times the form offers, in minutes; another value from MIN_IDLE to MAX_IDLE. */
export const IDLE_CHOICES = Object.freeze([30, 60, 120]);
export const MIN_IDLE = 15;
export const MAX_IDLE = 1440;
/** While the app is open, it warns this long before a stop. */
export const WARN_MINUTES = 10;
/** "1 Stunde später" moves the stop by this much. */
export const POSTPONE_MINUTES = 60;
/** The reason the VM's own FORGET carries: how the app knows it at the next opening. */
export const SELF_STOP_REASON = 'belege: hosted bridge stopped itself';
/** What the guest's attestation agent takes in one hand-over, the disk passphrase included. */
export const MAX_GUEST_SECRETS = 16;

/**
 * @typedef {{ idleMinutes: number | null, dailyAt: string | null, tz: string | null, postponeUntil: number }} AutoStop
 * postponeUntil: Unix seconds, 0 for none.
 */

const DAILY = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const ZONE = /^[A-Za-z0-9_+/-]{1,64}$/;

/** The browser's own IANA time zone, or null. */
export function ownZone() {
	try {
		const z = Intl.DateTimeFormat().resolvedOptions().timeZone;
		return typeof z === 'string' && ZONE.test(z) ? z : null;
	} catch {
		return null;
	}
}

/**
 * The kept setting as the VM takes it, or null when auto-stop is off
 * (nothing set, or nothing valid).
 *
 * @param {unknown} raw
 * @returns {AutoStop | null}
 */
export function autoStopSetting(raw) {
	const r = /** @type {any} */ (raw);
	if (!r || typeof r !== 'object') return null;
	const idle =
		Number.isInteger(r.idleMinutes) && r.idleMinutes >= MIN_IDLE && r.idleMinutes <= MAX_IDLE
			? r.idleMinutes
			: null;
	const daily = typeof r.dailyAt === 'string' && DAILY.test(r.dailyAt) ? r.dailyAt : null;
	if (idle === null && daily === null) return null;
	const tz = typeof r.tz === 'string' && ZONE.test(r.tz) ? r.tz : null;
	const postponeUntil =
		Number.isInteger(r.postponeUntil) && r.postponeUntil > 0 ? r.postponeUntil : 0;
	return { idleMinutes: idle, dailyAt: daily, tz, postponeUntil };
}

/**
 * The UTC offset of `tz` at `now`, in minutes (Berlin in winter: 60), from
 * the browser's own clock when the zone is unknown: the VM's fallback when
 * its tzdata does not know the zone.
 *
 * @param {string | null} tz @param {number} now ms
 */
export function utcOffsetMinutes(tz, now) {
	if (tz) {
		try {
			const name =
				new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' })
					.formatToParts(new Date(now))
					.find((p) => p.type === 'timeZoneName')?.value ?? '';
			if (name === 'GMT') return 0;
			const m = /^GMT([+-])(\d{2}):(\d{2})$/.exec(name);
			if (m) return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
		} catch {
			// the browser's own
		}
	}
	return -new Date(now).getTimezoneOffset();
}

/**
 * The secret `auto_stop`: the setting and the signed FORGET with the API to
 * send it to. With no setting (or no FORGET), the "off" value, which a VM
 * holding a setting takes as off.
 *
 * @param {AutoStop | null} setting
 * @param {{ now?: number, forget?: { api: string, message: any } | null }} [o]
 */
export function autoStopSecret(setting, { now = Date.now(), forget = null } = {}) {
	if (!setting || !forget) return JSON.stringify({ v: 1, idleMinutes: null, dailyAt: null });
	return JSON.stringify({
		v: 1,
		idleMinutes: setting.idleMinutes,
		dailyAt: setting.dailyAt,
		tz: setting.tz,
		utcOffsetMinutes: utcOffsetMinutes(setting.tz, now),
		postponeUntil: setting.postponeUntil ?? 0,
		forget
	});
}

/**
 * @typedef {{ reason: 'idle' | 'schedule', at: number, stopping: boolean }} AutoStopState
 * at: ms – when the stop is due, or (stopping) when the VM sent its FORGET.
 */

/**
 * What the VM's status page says of its auto-stop (belege-bridge-status):
 * the reason and a time, nothing else. Data from outside: it only picks a
 * sentence and a time to show.
 *
 * @param {unknown} raw the status page
 * @returns {AutoStopState | null}
 */
export function autoStopOf(raw) {
	const a = /** @type {any} */ (raw)?.autoStop;
	if (!a || typeof a !== 'object') return null;
	if (a.reason !== 'idle' && a.reason !== 'schedule') return null;
	if (!Number.isSafeInteger(a.at) || a.at <= 0) return null;
	return { reason: a.reason, at: a.at * 1000, stopping: a.stopping === true };
}

/** Whether the VM's image can stop itself. @param {unknown} raw the status page */
export const imageKnowsAutoStop = (raw) =>
	Number(/** @type {any} */ (raw)?.capabilities?.autoStop) >= 1;

/**
 * The warning while the app is open: the coming stop when it is
 * WARN_MINUTES away or less, else null.
 *
 * @param {AutoStopState | null} state @param {number} [now] ms
 */
export function autoStopWarning(state, now = Date.now()) {
	if (!state || state.stopping) return null;
	return state.at - now <= WARN_MINUTES * 60_000 ? state : null;
}

/**
 * The setting with its stop moved POSTPONE_MINUTES past the coming one (or
 * from now, when none is known).
 *
 * @param {AutoStop} setting @param {AutoStopState | null} state @param {number} [now] ms
 * @returns {AutoStop}
 */
export function postponed(setting, state, now = Date.now()) {
	const from = Math.max(now, state && !state.stopping ? state.at : now);
	return { ...setting, postponeUntil: Math.floor((from + POSTPONE_MINUTES * 60_000) / 1000) };
}

/**
 * Among the FORGETs that forgot the VM, the one it sent itself: its reason
 * is ours and it names this VM. Its `at` is when Aleph received it – its own
 * `time` is when it was signed, at the unlock or a change.
 *
 * @param {{ hash: string, reason: string | null, hashes: string[], at: string | null }[]} forgets
 * @param {string} instance
 */
export const selfForgetOf = (forgets, instance) =>
	forgets.find((f) => f.reason === SELF_STOP_REASON && f.hashes.includes(instance)) ?? null;
