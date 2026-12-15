// An invoice and the documents around it (issue #934): the invoice number a
// payment's purpose names, the advices that announce a payment (a direct
// debit advice, a reminder, an order confirmation, a pro-forma) and the
// invoice each of them names. Pure: no store, no clock.
//
// An advice is evidence for the link between an invoice and its payment,
// never the payment's receipt: it shows no service and usually no tax. It
// hangs on the invoice whose number it carries.

import { normalizeRef, sameVendor } from './normalize.js';

/** Document kinds that announce or chase a payment and are no invoice. */
export const ADVICE_KINDS = Object.freeze(
	new Set(['direct_debit_notice', 'payment_reminder', 'order_confirmation', 'pro_forma'])
);

/** A shorter reference matches too much by chance. */
export const MIN_NAMED_REF = 4;

/** @param {Record<string, any> | null | undefined} r a receipts record */
export const isAdvice = (r) => ADVICE_KINDS.has(String(r?.extraction?.document_type ?? ''));

/**
 * The words that put an invoice number in a purpose: "Rechnung 1001",
 * "Rechnungsnr. RE-2026-17", "RG-Nr: 4711", "Re.Nr. 4711", "Invoice no.
 * INV-0042", "Inv #0042", "Faktura 17". A bare "RE" counts only right before
 * a number with a digit in it.
 */
const NAMED =
	/(?:^|[^a-z0-9])(?:rechnungs?(?:nummer|nr\.?|-nr\.?)?|rg\.?\s*-?\s*nr\.?|re\.?\s*-?\s*nr\.?|re|invoice(?:\s*(?:no\.?|number|nr\.?|#))?|inv\.?(?:\s*(?:no\.?|#))?|faktura|facture|fattura)(?![a-z])\s*[:.#]?\s*(?:nr\.?|no\.?)?\s*[:.#]?\s*([a-z0-9][a-z0-9\-/_.]*[a-z0-9]|[0-9])/gi;

const DATE = /^\d{1,4}[./-]\d{1,2}[./-]\d{1,4}$/;

/**
 * The invoice numbers a payment's purpose names, normalised (normalize.js),
 * in the order they stand. Only references with a digit and of at least
 * MIN_NAMED_REF characters: "Rechnung vom" names nothing.
 *
 * @param {string | null | undefined} purpose
 * @returns {string[]}
 */
export function purposeInvoiceRefs(purpose) {
	return namedInvoices(purpose).map((n) => n.ref);
}

/**
 * The same, each with the number as the purpose writes it.
 *
 * @param {string | null | undefined} purpose
 * @returns {{ ref: string, text: string }[]}
 */
export function namedInvoices(purpose) {
	/** @type {{ ref: string, text: string }[]} */
	const out = [];
	for (const m of String(purpose ?? '').matchAll(NAMED)) {
		const ref = normalizeRef(m[1]);
		// "Rechnung 01.10.2026" names a date, not a number.
		if (DATE.test(m[1])) continue;
		if (ref.length < MIN_NAMED_REF || !/\d/.test(ref) || out.some((n) => n.ref === ref)) continue;
		out.push({ ref, text: m[1] });
	}
	return out;
}

/**
 * Whether an invoice number (normalised) is one a purpose names: the same,
 * or one ending in the other ("RE-2026-1001" and "1001" are one number to a
 * bank that drops the prefix).
 *
 * @param {string} invoiceNumber normalised
 * @param {string[]} refs normalised, from purposeInvoiceRefs
 */
export function namesInvoice(invoiceNumber, refs) {
	if (invoiceNumber.length < MIN_NAMED_REF) return false;
	return refs.some(
		(ref) => ref === invoiceNumber || ref.endsWith(invoiceNumber) || invoiceNumber.endsWith(ref)
	);
}

/** @param {Record<string, any>} r */
const numberOf = (r) => normalizeRef(r.invoiceNumber ?? r.extraction?.invoice_number);
/** @param {Record<string, any>} r */
const vendorOf = (r) => String(r.vendor ?? r.extraction?.vendor ?? '');

/**
 * The invoices of the books that carry a number, by that number.
 *
 * @template {Record<string, any>} R
 * @param {R[]} receipts
 * @returns {Map<string, R[]>}
 */
function invoicesByNumber(receipts) {
	/** @type {Map<string, R[]>} */
	const by = new Map();
	for (const r of receipts) {
		if (r.deleted || isAdvice(r)) continue;
		const n = numberOf(r);
		if (n.length < MIN_NAMED_REF) continue;
		by.set(n, [...(by.get(n) ?? []), r]);
	}
	return by;
}

/**
 * The invoice an advice names: same number, and the same vendor where both
 * say one. Null when the books do not have it (or `r` is no advice).
 *
 * @template {Record<string, any>} R
 * @param {Record<string, any>} advice
 * @param {R[]} receipts
 * @returns {R | null}
 */
export function adviceInvoice(advice, receipts) {
	if (!isAdvice(advice)) return null;
	const n = numberOf(advice);
	if (n.length < MIN_NAMED_REF) return null;
	const vendor = vendorOf(advice);
	const same = (invoicesByNumber(receipts).get(n) ?? []).filter(
		(r) => r.id !== advice.id && (!vendor || !vendorOf(r) || sameVendor(vendor, vendorOf(r)))
	);
	return same[0] ?? null;
}

/**
 * The advices that name an invoice, oldest first.
 *
 * @template {Record<string, any>} R
 * @param {Record<string, any>} invoice
 * @param {R[]} receipts
 * @returns {R[]}
 */
export function advicesOf(invoice, receipts) {
	if (isAdvice(invoice) || numberOf(invoice).length < MIN_NAMED_REF) return [];
	return receipts
		.filter((r) => !r.deleted && isAdvice(r) && adviceInvoice(r, receipts)?.id === invoice.id)
		.sort((a, b) => String(a.receivedAt ?? '').localeCompare(String(b.receivedAt ?? '')));
}

/**
 * What a booking's purpose says about invoices, against the books:
 *   - `named`: the numbers it names, as the purpose writes them;
 *   - `missing`: those no invoice in the books carries ("names invoice 1001,
 *     which is not in the books"), as the purpose writes them;
 *   - `other`: the linked receipt is an invoice whose number the purpose does
 *     not name, although it names one;
 *   - `advice`: the linked receipt is an advice, not the invoice.
 *
 * @param {Record<string, any>} tx a transactions record
 * @param {Record<string, any>[]} receipts
 * @param {Record<string, any> | null} [linked] the receipt linked to it
 * @returns {{ named: string[], missing: string[], other: boolean, advice: boolean }}
 */
export function purposeFindings(tx, receipts, linked = null) {
	const found = namedInvoices(tx?.purpose);
	const named = found.map((n) => n.ref);
	const numbers = [...invoicesByNumber(receipts).keys()];
	const missing = found
		.filter((n) => !numbers.some((number) => namesInvoice(number, [n.ref])))
		.map((n) => n.text);
	const linkedNumber = linked ? numberOf(linked) : '';
	return {
		named: found.map((n) => n.text),
		missing,
		other:
			Boolean(linked) &&
			!isAdvice(linked) &&
			named.length > 0 &&
			linkedNumber.length >= MIN_NAMED_REF &&
			!namesInvoice(linkedNumber, named),
		advice: Boolean(linked) && isAdvice(linked)
	};
}
