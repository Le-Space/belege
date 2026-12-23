// The names of the backup files written into a folder or downloaded (#1198).
//
// A name says when, which chain and which file of it – nothing about whose
// books they are: no company, no person, no account. The folder may well sit
// in a cloud drive, where names are listed in the clear.
//
//   Belege-Backup_2026-12-23_k7f3q2ab.belege        the full backup of chain k7f3q2ab
//   Belege-Backup_2026-12-24_k7f3q2ab_1.belege      its first increment
//
// The chain's part is the end of the full backup's root CID: short, and the
// same for every file of a chain. The restore does not trust it – it checks
// every increment against the full backup's root (archive.js ROOT_OF_FULL);
// the name only sorts the files and tells the person which belong together.

export const PREFIX = 'Belege-Backup';
export const EXTENSION = '.belege';
/** Characters of the root CID in a name. */
const CHAIN_CHARS = 8;

const NAME = /^Belege-Backup_(\d{4}-\d{2}-\d{2})_([a-z2-7]{8})(?:_(\d+))?\.belege$/;

/** The chain's part of a name, from the full backup's root CID. @param {string} root */
export const chainIdOf = (root) => String(root).slice(-CHAIN_CHARS);

/**
 * A day as YYYY-MM-DD, in UTC: the same on every device.
 * @param {Date} at
 */
const dayOf = (at) => at.toISOString().slice(0, 10);

/**
 * The file's name.
 *
 * @param {{ at: Date, root: string, sequence: number }} params `sequence` 0: the full backup
 */
export function backupFileName({ at, root, sequence }) {
	const chain = chainIdOf(root);
	return `${PREFIX}_${dayOf(at)}_${chain}${sequence > 0 ? `_${sequence}` : ''}${EXTENSION}`;
}

/**
 * What a name says, or null for a name that is not one of ours.
 *
 * @param {string} name
 * @returns {{ day: string, chain: string, sequence: number } | null}
 */
export function parseBackupName(name) {
	const m = NAME.exec(String(name));
	return m ? { day: m[1], chain: m[2], sequence: m[3] ? Number(m[3]) : 0 } : null;
}

/**
 * The files to delete so that only the newest `keep` chains stay: a chain is
 * as new as its full backup (its day, then its name). Files of a chain whose
 * full backup is not in the folder go with the oldest – they restore nothing.
 * Names that are not ours are never touched.
 *
 * @param {string[]} names what the folder holds
 * @param {number} keep chains to keep, at least 1
 * @param {string} [current] the chain being written now: always kept
 * @returns {string[]}
 */
export function namesToDelete(names, keep, current) {
	/** @type {Map<string, { day: string, files: string[], full: boolean }>} */
	const chains = new Map();
	for (const name of names) {
		const parsed = parseBackupName(name);
		if (!parsed) continue;
		const c = chains.get(parsed.chain) ?? { day: '', files: [], full: false };
		c.files.push(name);
		if (parsed.sequence === 0) {
			c.full = true;
			c.day = parsed.day;
		}
		chains.set(parsed.chain, c);
	}
	const ordered = [...chains.entries()]
		.filter(([id, c]) => c.full || id === current)
		.sort(([a, x], [b, y]) =>
			a === current ? -1 : b === current ? 1 : y.day.localeCompare(x.day) || b.localeCompare(a)
		);
	const kept = new Set(ordered.slice(0, Math.max(1, keep)).map(([id]) => id));
	if (current) kept.add(current);
	return [...chains.entries()].filter(([id]) => !kept.has(id)).flatMap(([, c]) => c.files);
}

/**
 * The files of a restore in the order it wants them: full backups first, the
 * newest first, then the increments by number. A name changed by hand is not
 * ours: it goes after them, and the restore finds out what it is by opening
 * it.
 *
 * @template {{ name: string }} F
 * @param {F[]} files
 * @returns {F[]}
 */
export function restoreOrder(files) {
	/** @param {F} f */
	const rank = (f) => {
		const p = parseBackupName(f.name);
		return p ? (p.sequence === 0 ? 0 : 1) : 2;
	};
	return [...files].sort((a, b) => {
		const ra = rank(a);
		const rb = rank(b);
		if (ra !== rb) return ra - rb;
		const pa = parseBackupName(a.name);
		const pb = parseBackupName(b.name);
		if (ra === 0 && pa && pb) return pb.day.localeCompare(pa.day);
		if (ra === 1 && pa && pb) return pa.sequence - pb.sequence;
		return a.name.localeCompare(b.name);
	});
}
