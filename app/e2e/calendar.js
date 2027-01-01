// Days for specs whose made-up mails and invoices are dated back from today.
// The pages show one year at a time, so early in a year such a set would lie
// in two years and a spec would find only part of it. These keep the whole set
// in one year, on any day the suite runs: in the first days or weeks of a year
// it lies at the end of the one before.

const DAY = 864e5;

/**
 * @param {number} ago days before today
 * @param {(base: Date) => number} oldestYear the year of the set's oldest day, from its newest
 */
function withinOneYear(ago, oldestYear) {
	const base = new Date(Date.now() - ago * DAY);
	const year = base.getUTCFullYear();
	return oldestYear(base) === year ? base : new Date(Date.UTC(year - 1, 11, 31, 12));
}

/** `base` for sampleMailbox: its receipts lie 1–5 days before it, in this month or the last. */
export const mailboxBase = () =>
	withinOneYear(2, (base) => new Date(base.getTime() - 5 * DAY).getUTCFullYear());

/** The day before yesterday, in the year of the sample books, which lie in the month before today's. */
export const dayBesideSample = () =>
	withinOneYear(2, () => {
		const now = new Date();
		return new Date(now.getFullYear(), now.getMonth() - 1, 15).getFullYear();
	})
		.toISOString()
		.slice(0, 10);

/** `base` for sampleInvoices: one on the 3rd of its month and of each of the two before. */
export const invoicesBase = () =>
	withinOneYear(10, (base) =>
		new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() - 2, 3)).getUTCFullYear()
	);
