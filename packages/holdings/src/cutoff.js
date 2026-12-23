// SPDX-License-Identifier: AGPL-3.0-or-later
// The balance-sheet date as one instant: a date, a cut-off time and the
// books' time zone (an IANA name). Which movements count up to the date, the
// chain's last block and the closing rate are all taken at this instant.
// Intl only: runs the same in a browser and in Node.

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

/** @type {Map<string, Intl.DateTimeFormat>} */
const formats = new Map();

/** @param {string} timeZone */
function wallClock(timeZone) {
	let f = formats.get(timeZone);
	if (!f) {
		f = new Intl.DateTimeFormat('en-US', {
			timeZone,
			hourCycle: 'h23',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit'
		});
		formats.set(timeZone, f);
	}
	return f;
}

/**
 * Whether the name is a time zone this runtime knows.
 *
 * @param {string} timeZone
 */
export function isTimeZone(timeZone) {
	if (typeof timeZone !== 'string' || !timeZone) return false;
	try {
		wallClock(timeZone);
		return true;
	} catch {
		return false;
	}
}

/**
 * The wall clock of an instant in a time zone, as milliseconds of a UTC date
 * with the same fields.
 *
 * @param {number} ms
 * @param {string} timeZone
 */
function wallMs(ms, timeZone) {
	/** @type {Record<string, number>} */
	const p = {};
	for (const part of wallClock(timeZone).formatToParts(ms)) {
		if (part.type !== 'literal') p[part.type] = Number(part.value);
	}
	return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

/**
 * The calendar day of an instant in a time zone: `YYYY-MM-DD`.
 *
 * @param {number | string | Date} instant
 * @param {string} timeZone
 */
export function localDay(instant, timeZone) {
	const ms =
		typeof instant === 'number'
			? instant
			: instant instanceof Date
				? instant.getTime()
				: Date.parse(String(instant));
	return new Date(wallMs(ms, timeZone)).toISOString().slice(0, 10);
}

/**
 * @typedef {object} Cutoff
 * @property {string} date YYYY-MM-DD, the balance-sheet date in the books' time zone
 * @property {string} time HH:MM:SS, the cut-off time on it
 * @property {string} timeZone IANA name
 * @property {string} instant the cut-off as UTC, ISO 8601 (`2026-12-31T22:59:59Z`)
 * @property {number} ms the last millisecond that still counts
 */

/**
 * The balance-sheet date as an instant.
 *
 * A wall time that does not exist (a clock moved forward) is read with the
 * offset before the change; one that exists twice, with the earlier.
 *
 * @param {object} p
 * @param {string} p.date YYYY-MM-DD
 * @param {string} [p.time] HH:MM or HH:MM:SS; the end of the day by default
 * @param {string} [p.timeZone] IANA name; Europe/Berlin by default
 * @returns {Cutoff}
 */
export function cutoffAt({ date, time = '23:59:59', timeZone = 'Europe/Berlin' }) {
	if (!DATE.test(String(date))) throw new Error(`bad date ${date}`);
	const t = TIME.exec(String(time));
	if (!t) throw new Error(`bad time ${time}`);
	if (!isTimeZone(timeZone)) throw new Error(`unknown time zone ${timeZone}`);
	const [y, m, d] = date.split('-').map(Number);
	const wall = Date.UTC(y, m - 1, d, Number(t[1]), Number(t[2]), Number(t[3] ?? 0));
	if (new Date(wall).toISOString().slice(0, 10) !== date) throw new Error(`bad date ${date}`);
	const offsetAt = (/** @type {number} */ ms) => wallMs(ms, timeZone) - ms;
	const before = wall - offsetAt(wall - 86_400_000);
	const after = wall - offsetAt(wall + 86_400_000);
	const fits = [before, after].filter((c) => wallMs(c, timeZone) === wall);
	// twice (the clock moved back): the earlier; never (moved forward): the offset before
	const start = fits.length ? Math.min(...fits) : before;
	const seconds = t[3] !== undefined;
	const hh = t[1];
	const mm = t[2];
	const ss = t[3] ?? '00';
	return {
		date,
		time: `${hh}:${mm}:${ss}`,
		timeZone,
		instant: new Date(start).toISOString().replace('.000Z', 'Z'),
		ms: start + (seconds ? 999 : 59_999)
	};
}

/**
 * Whether a movement counts up to the cut-off: by its instant where it has
 * one, else by its day (a bank booking's day is already the books' day).
 *
 * @param {{ at?: string, day?: string }} m
 * @param {Cutoff} cutoff
 */
export function countsBy(m, cutoff) {
	if (typeof m.at === 'string' && m.at.includes('T')) {
		const ms = Date.parse(m.at);
		if (Number.isFinite(ms)) return ms <= cutoff.ms;
	}
	const day = String(m.day ?? m.at ?? '').slice(0, 10);
	return DATE.test(day) && day <= cutoff.date;
}

/**
 * The balance-sheet dates of the years before, for a fiscal year ending on
 * the same month and day: `2026-06-30` → `2025-06-30`, `2024-06-30`, … down
 * to the year given. 29 Feb falls back to 28 Feb in other years.
 *
 * @param {string} date YYYY-MM-DD
 * @param {number} fromYear the first year to include
 */
export function earlierDates(date, fromYear) {
	if (!DATE.test(date)) throw new Error(`bad date ${date}`);
	const [y, m, d] = date.split('-').map(Number);
	const out = [];
	for (let year = y - 1; year >= fromYear; year--) {
		const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
		out.push(`${year}-${String(m).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`);
	}
	return out;
}
