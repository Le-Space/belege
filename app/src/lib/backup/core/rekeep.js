// "Aleph erneut beauftragen" (#1069): a new STORE for a backup Aleph refused
// or does not know. When Aleph takes it, the chain has to move exactly as the
// run would have moved it – else the books stay "nicht gesichert" for what
// Aleph now keeps, and the next backup ships all of it once more, under the
// same number.
//
// A run that did not get its backup kept leaves a note for that (`Resume`):
// where the chain stood, and where it stands with this backup. The retry
// moves the chain only while it still stands where the note says. An
// increment without such a note, or one the chain has moved past, is not
// kept again at all: its content goes up with the next backup anyway, and a
// second copy would only cost.

/**
 * @typedef {object} Resume
 * @property {string} cid the backup the note is for
 * @property {'full' | 'increment'} kind
 * @property {string | null} base an increment's: its full backup; a full backup's: the
 *   chain it was to replace (null: there was none)
 * @property {number} sequence the number the chain has with this backup (a full backup: 0)
 * @property {string | null} after an increment's: the backup the chain ended with before it
 * @property {Record<string, string[]>} heads every database's heads with this backup
 * @property {string[]} files the receipt files this backup carries (a full backup: all of them)
 */

/**
 * The note for a backup a run built on `continuing` (null: a full backup).
 *
 * @param {object} made
 * @param {string} made.cid
 * @param {{ base: string, sequence: number, previous: string | null } | null} made.continuing
 * @param {string | null} [made.replaces] a full backup's: the current chain's full backup
 * @param {Record<string, string[]>} made.heads
 * @param {string[]} made.files
 * @returns {Resume}
 */
export function resumeOf({ cid, continuing, replaces = null, heads, files }) {
	return continuing
		? {
				cid,
				kind: 'increment',
				base: continuing.base,
				sequence: continuing.sequence + 1,
				after: continuing.previous ?? null,
				heads,
				files
			}
		: { cid, kind: 'full', base: replaces, sequence: 0, after: null, heads, files };
}

/** @param {unknown} note @returns {note is Resume} */
export const isResume = (note) => {
	const r = /** @type {any} */ (note);
	return Boolean(
		r &&
			typeof r === 'object' &&
			typeof r.cid === 'string' &&
			(r.kind === 'full' || r.kind === 'increment') &&
			Number.isInteger(r.sequence) &&
			r.heads &&
			typeof r.heads === 'object' &&
			Array.isArray(r.files)
	);
};

/**
 * Whether the chain still stands where the note says: right before the
 * increment, or – a full backup – on the chain it was to replace.
 *
 * @param {{ base: string, sequence: number, previous: string | null } | null | undefined} chain
 * @param {Resume | null | undefined} resume
 */
export function resumes(chain, resume) {
	if (!resume) return false;
	if (resume.kind === 'full') return (chain?.base ?? null) === (resume.base ?? null);
	return Boolean(
		chain &&
			chain.base === resume.base &&
			chain.sequence === resume.sequence - 1 &&
			(chain.previous ?? null) === (resume.after ?? null)
	);
}

/**
 * What the row of a backup Aleph does not keep offers:
 *   - `retry`: "Aleph erneut beauftragen" – it can work, and the chain follows;
 *   - `never`: a new order would be refused again (the file is gone, the
 *     message is wrong);
 *   - `next-backup`: an increment the chain cannot take up any more – what is
 *     in it goes up with the next backup;
 *   - `none`: Aleph keeps it, or has not decided.
 *
 * Too few credits and a missing grant stay `retry`: the page says what to do
 * first, and whether it has been done only Aleph knows.
 *
 * @param {{ status?: string, kind?: string }} record
 * @param {object} [facts]
 * @param {import('./refusal.js').Refusal | null} [facts.refusal] why Aleph refused it
 * @param {{ base: string, sequence: number, previous: string | null } | null} [facts.chain]
 * @param {Resume | null} [facts.resume] the note for this backup
 * @returns {'retry' | 'never' | 'next-backup' | 'none'}
 */
export function rekeepOffer(record, { refusal = null, chain = null, resume = null } = {}) {
	if (record.status !== 'unknown' && record.status !== 'rejected') return 'none';
	if (refusal?.retry === 'no') return 'never';
	if (record.kind !== 'increment') return 'retry';
	return resumes(chain, resume) ? 'retry' : 'next-backup';
}

/**
 * The chain a full backup starts, from its note – as chain.js `chainFromBase`
 * makes it from the manifest.
 *
 * @param {Resume} resume
 */
export function chainOfFull(resume) {
	const { cid, heads, files } = resume;
	return {
		base: cid,
		sequence: 0,
		previous: null,
		heads,
		files: [...files],
		kept: { sequence: 0, previous: null, heads, files: files.length },
		pending: []
	};
}
