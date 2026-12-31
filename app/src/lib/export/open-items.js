// What is open on a day (issue #934, step 4): invoices without a payment and
// payments without their invoice, as of a day and grouped by month. Pure,
// from the records the app already has; it books nothing and changes no
// export.
//
// As of a day D:
//   - an invoice is open when it is dated on or before D and no payment
//     booked on or before D is linked to it. Our own invoices (vat/own-invoice.js)
//     are receivables, the others liabilities. Not counted: advices
//     (matching/invoice-refs.js – they announce a payment, they are no
//     invoice), receipts set aside or not yet confirmed, the copy of another
//     receipt (receipts/duplicates.js), what Belege made itself (statements,
//     Eigenbelege), and documents that ask for no payment. An invoice of ours
//     that was cancelled unpaid and its Storno cancel out (#1319): the invoice is
//     open until the day before its Storno, neither is from then on;
//   - a payment is open when it is booked on or before D and has no invoice
//     dated on or before D: none linked, or only an advice, or one whose date
//     lies after D (paid before the invoice came). A booking that needs no
//     receipt (an own transfer, a fee, "Kein Beleg nötig") is never open, nor a
//     fake token's entry.
// A receipt without a date, a booking without a day: not placed, left out.

import { isActive } from '../matching/engine.js';
import { isTxCovered } from '../matching/view.js';
import { isAdvice } from '../matching/invoice-refs.js';
import { settledPairs } from '../receipts/cancelled.js';
import { findDuplicates } from '../receipts/duplicates.js';
import { needsConfirmation } from '../receipts/import.js';
import { receiptDate } from '../receipts/view.js';

/** @typedef {Record<string, any>} Rec */

/** Document kinds that are no invoice to be paid. */
const NOT_INVOICES = new Set(['none', 'credit_card_statement']);

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * @typedef {object} OpenInvoice
 * @property {Rec} receipt
 * @property {string} date YYYY-MM-DD, the invoice's date
 * @property {number} cents its amount, as the receipt says it
 * @property {string} currency
 * @property {boolean} own our own invoice: a receivable
 */

/**
 * @typedef {object} OpenPayment
 * @property {Rec} tx
 * @property {string} date YYYY-MM-DD, the booking day
 * @property {number} cents signed, from the bank account's view
 * @property {string} currency
 * @property {Rec | null} later the invoice linked to it, dated after the day
 * @property {boolean} advice only an advice is linked to it
 */

/**
 * @typedef {object} OpenMonth
 * @property {string} month YYYY-MM
 * @property {OpenInvoice[]} invoices
 * @property {OpenPayment[]} payments
 */

/**
 * A receipt that is an invoice someone has to pay (us or a customer).
 *
 * @param {Rec} r
 */
export function isPayableInvoice(r) {
	if (r.deleted || r.status === 'ignoriert' || r.selfReceipt) return false;
	if (needsConfirmation(r) || isAdvice(r)) return false;
	const e = r.extraction ?? {};
	if (NOT_INVOICES.has(String(e.document_type ?? ''))) return false;
	if (e.no_payment_request === true) return false;
	return typeof r.amountCents === 'number' && r.amountCents !== 0;
}

/**
 * @param {object} params
 * @param {string} params.asOf YYYY-MM-DD
 * @param {Rec[]} params.receipts
 * @param {Rec[]} params.transactions
 * @param {Rec[]} params.matches
 * @param {Record<string, any>} params.classifications
 * @param {(r: Rec) => boolean} [params.isOwn] our own invoices (vat/own-invoice.js)
 * @returns {{ asOf: string, invoices: OpenInvoice[], payments: OpenPayment[], months: OpenMonth[] }}
 */
export function openItems({
	asOf,
	receipts,
	transactions,
	matches,
	classifications,
	isOwn = () => false
}) {
	if (!DAY.test(asOf)) throw new Error(`Not a day: ${asOf}`);
	const day = (/** @type {unknown} */ d) => {
		const s = String(d ?? '').slice(0, 10);
		return DAY.test(s) ? s : null;
	};
	const txById = new Map(transactions.filter((t) => !t.deleted).map((t) => [t.id, t]));
	const receiptById = new Map(receipts.filter((r) => !r.deleted).map((r) => [r.id, r]));
	const active = matches.filter(
		(m) => isActive(m) && txById.has(m.transactionId) && receiptById.has(m.receiptId)
	);
	/** @type {Map<string, Rec[]>} receipt id → the bookings linked to it */
	const paymentsOf = new Map();
	/** @type {Map<string, Rec[]>} booking id → the receipts linked to it */
	const receiptsOf = new Map();
	for (const m of active) {
		const t = /** @type {Rec} */ (txById.get(m.transactionId));
		const r = /** @type {Rec} */ (receiptById.get(m.receiptId));
		paymentsOf.set(r.id, [...(paymentsOf.get(r.id) ?? []), t]);
		receiptsOf.set(t.id, [...(receiptsOf.get(t.id) ?? []), r]);
	}
	// A copy of another receipt is not a second open invoice: its twin counts.
	const copies = findDuplicates(receipts, (id) => (paymentsOf.has(id) ? { id } : null));

	const cancelled = settledPairs([...receiptById.values()], (id) => paymentsOf.has(id));

	/** @type {OpenInvoice[]} */
	const invoices = [];
	for (const r of receiptById.values()) {
		if (copies.has(r.id) || !isPayableInvoice(r)) continue;
		const date = receiptDate(/** @type {any} */ (r));
		if (!date || date > asOf) continue;
		const partner = cancelled.get(r.id);
		if (partner && (receiptDate(/** @type {any} */ (partner)) ?? '') <= asOf) continue;
		const paid = (paymentsOf.get(r.id) ?? []).some((t) => {
			const d = day(t.bookedOn);
			return d !== null && d <= asOf;
		});
		if (paid) continue;
		invoices.push({
			receipt: r,
			date,
			cents: Number(r.amountCents),
			currency: String(r.currency ?? 'EUR'),
			own: isOwn(r)
		});
	}

	/** @type {OpenPayment[]} */
	const payments = [];
	for (const t of txById.values()) {
		const date = day(t.bookedOn);
		if (!date || date > asOf) continue;
		if (['token-spam', 'before-takeover'].includes(classifications[t.id]?.kind)) continue;
		const linked = receiptsOf.get(t.id) ?? [];
		const invoicesLinked = linked.filter((r) => !isAdvice(r));
		if (!linked.length) {
			if (isTxCovered(/** @type {any} */ (t), classifications)) continue;
		} else {
			// Linked to an invoice dated on or before the day (or one without a date): not open.
			const covered = invoicesLinked.some((r) => {
				const d = receiptDate(/** @type {any} */ (r));
				return d === null || d <= asOf;
			});
			if (covered) continue;
			// Only an advice, but the booking needs no receipt anyway (a fee, …).
			if (!invoicesLinked.length && classifications[t.id]) continue;
		}
		payments.push({
			tx: t,
			date,
			cents: Number(t.amountCents ?? 0),
			currency: String(t.currency ?? 'EUR'),
			later: invoicesLinked[0] ?? null,
			advice: linked.length > 0 && invoicesLinked.length === 0
		});
	}

	const byDate = (/** @type {{ date: string }} */ a, /** @type {{ date: string }} */ b) =>
		a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
	invoices.sort(byDate);
	payments.sort(byDate);

	/** @type {Map<string, OpenMonth>} */
	const months = new Map();
	const monthOf = (/** @type {string} */ m) => {
		let g = months.get(m);
		if (!g) months.set(m, (g = { month: m, invoices: [], payments: [] }));
		return g;
	};
	for (const i of invoices) monthOf(i.date.slice(0, 7)).invoices.push(i);
	for (const p of payments) monthOf(p.date.slice(0, 7)).payments.push(p);
	return {
		asOf,
		invoices,
		payments,
		months: [...months.values()].sort((a, b) => (a.month < b.month ? 1 : -1))
	};
}

/**
 * Sums in euro cents per kind (other currencies are not added to euros):
 * what we owe, what customers owe us, and payments still without invoice.
 *
 * @param {{ invoices: OpenInvoice[], payments: OpenPayment[] }} items
 */
export function openSums({ invoices, payments }) {
	const eur = (/** @type {{ currency: string }} */ x) => x.currency === 'EUR';
	const sum = (/** @type {{ cents: number }[]} */ xs) =>
		xs.reduce((n, x) => n + Math.abs(x.cents), 0);
	return {
		payable: sum(invoices.filter((i) => !i.own && eur(i))),
		receivable: sum(invoices.filter((i) => i.own && eur(i))),
		paymentsOut: sum(payments.filter((p) => p.cents < 0 && eur(p))),
		paymentsIn: sum(payments.filter((p) => p.cents > 0 && eur(p)))
	};
}

/**
 * The last day of a month, `2026-02` → `2026-02-28`.
 *
 * @param {string} month YYYY-MM
 */
export function monthEnd(month) {
	const [y, m] = month.split('-').map(Number);
	return `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`;
}
