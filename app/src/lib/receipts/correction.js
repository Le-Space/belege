// A receipt's total and currency, corrected by hand.
//
// The model may read a total in the wrong currency (currency.js holds it
// against the text, but not every invoice labels its total). A person can
// set both in the receipt's view. The record keeps what was read before and
// when it was corrected (`correctedByHand: { amountCents, currency, at,
// before }`), and a new reading keeps the correction (extract.js
// `keepCorrection`) until it is taken back. The receipt's matching and its
// instalments are run again by the caller.

import { summaryFields } from './extract.js';

/** @typedef {import('../store/repository.js').Collection} Collection */

/** A currency code: three capitals. @param {unknown} v */
export const isCurrencyCode = (v) => typeof v === 'string' && /^[A-Z]{3}$/.test(v);

/**
 * `1.234,56`, `1,234.56`, `1234.5`, `-12,34` → cents; null when it is none.
 * A separator before the last one or two digits is the decimal one.
 *
 * @param {string} text
 */
export function parseAmount(text) {
	const s = String(text ?? '')
		.trim()
		.replace(/[\s\u00a0'’]/g, '');
	const m = /^(-?)(\d+(?:[.,]\d{3})*|\d+)(?:[.,](\d{1,2}))?$/.exec(s);
	if (!m) return null;
	const whole = Number(m[2].replace(/[.,]/g, ''));
	const cents = whole * 100 + (m[3] ? Number(m[3].padEnd(2, '0')) : 0);
	if (!Number.isSafeInteger(cents)) return null;
	return m[1] ? -cents : cents;
}

/**
 * Set a receipt's total and currency by hand.
 *
 * @param {Collection} receipts
 * @param {string} id
 * @param {{ amountCents: number, currency: string }} value
 * @param {{ now?: () => Date }} [options]
 */
export async function correctTotal(
	receipts,
	id,
	{ amountCents, currency },
	{ now = () => new Date() } = {}
) {
	if (!Number.isSafeInteger(amountCents) || amountCents === 0) throw new Error('No amount.');
	const code = String(currency ?? '').toUpperCase();
	if (!isCurrencyCode(code)) throw new Error('No currency code.');
	const latest = await receipts.get(id);
	if (!latest || latest.deleted) return null;
	const before = latest.correctedByHand?.before ?? {
		amountCents: typeof latest.amountCents === 'number' ? latest.amountCents : null,
		currency: isCurrencyCode(latest.currency) ? latest.currency : null
	};
	return receipts.put({
		...latest,
		amountCents,
		currency: code,
		correctedByHand: { amountCents, currency: code, at: now().toISOString(), before }
	});
}

/**
 * Take a correction back: the total and currency as the reading has them.
 *
 * @param {Collection} receipts
 * @param {string} id
 */
export async function undoCorrection(receipts, id) {
	const latest = await receipts.get(id);
	if (!latest || latest.deleted || !latest.correctedByHand) return latest ?? null;
	const read = latest.extraction ? summaryFields(latest.extraction) : null;
	const before = latest.correctedByHand.before ?? {};
	// `put` merges into the record: null takes the correction away.
	return receipts.put({
		...latest,
		correctedByHand: null,
		amountCents: read ? read.amountCents : (before.amountCents ?? null),
		currency: read ? read.currency : (before.currency ?? 'EUR')
	});
}
