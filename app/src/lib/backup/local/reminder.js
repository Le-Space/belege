// "Letztes Backup vor 9 Tagen" (#1198): the header reminds the person when
// the newest backup of any kind – on Aleph, into a folder, downloaded, on any
// device of the books – is older than the days the books chose
// (`remindDays`; 0: no reminder). Books never backed up are reminded by the
// backup card, not the header: brand-new books would be nagged at once.

const DAY_MS = 86_400_000;

/**
 * The newest backup's time (ms), or null when there is none: those Aleph
 * keeps or has not decided on, and every file written into a folder or
 * downloaded.
 *
 * @param {{ aleph: { at: string, status: string }[], local: { at: string }[] }} backups
 * @returns {number | null}
 */
export function lastBackupAt({ aleph, local }) {
	const times = [
		...aleph.filter((b) => b.status === 'processed' || b.status === 'pending').map((b) => b.at),
		...local.map((b) => b.at)
	]
		.map((at) => Date.parse(at))
		.filter(Number.isFinite);
	return times.length ? Math.max(...times) : null;
}

/**
 * Whole days since the last backup when that is more than `days`, else null.
 *
 * @param {number | null} last ms
 * @param {number} days 0: never
 * @param {number} [now]
 */
export function overdueDays(last, days, now = Date.now()) {
	if (last === null || !(days > 0)) return null;
	const since = Math.floor((now - last) / DAY_MS);
	return now - last > days * DAY_MS ? since : null;
}
