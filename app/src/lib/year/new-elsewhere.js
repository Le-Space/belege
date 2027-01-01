// New receipts the year shown hides: in January a mail or an Eigenbeleg of
// December belongs to the year before, and Belege, already showing the new
// year, said nothing about it. Pure; the page offers their year.

/** @typedef {Record<string, any>} Rec */

/**
 * The receipts added since `since` that belong to other years only, counted
 * per year, newest first. One of two years counts once, in the newer.
 *
 * @param {Rec[]} receipts
 * @param {{ year: number, since: string, yearsOf: (r: Rec) => Set<number> }} p
 *   `yearsOf`: yearIndex's `receiptYears` (year.js)
 * @returns {{ year: number, count: number }[]}
 */
export function newElsewhere(receipts, { year, since, yearsOf }) {
	/** @type {Map<number, number>} */
	const counts = new Map();
	for (const r of receipts) {
		if (r.deleted || typeof r.createdAt !== 'string' || r.createdAt < since) continue;
		const years = yearsOf(r);
		if (!years.size || years.has(year)) continue;
		const newest = Math.max(...years);
		counts.set(newest, (counts.get(newest) ?? 0) + 1);
	}
	return [...counts].map(([y, count]) => ({ year: y, count })).sort((a, b) => b.year - a.year);
}
