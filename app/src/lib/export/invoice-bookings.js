// An invoice that comes before its payment, as two bookings in the DATEV
// export (#934, step 3) – only when the books are set to it
// (booking/settings.js `invoiceBookings`, off by default). Pure.
//
//   - the invoice: Belegdatum = the invoice's date, Leistungsdatum = the end
//     of its service period where it has one, amount = the invoice's amount,
//     the expense (or revenue) with its BU key against the personal account –
//     a supplier against "Diverse Kreditoren" (70000), a customer against
//     "Diverse Debitoren" (10000), as the settings name them;
//   - the payment: Belegdatum = the booking day, amount = the payment's amount,
//     the personal account against the bank, no BU key;
//   - Belegfeld 1 on both: the invoice's own number (DATEV clears the open item
//     by it), cut to what the field takes; the receipt's number in the ZIP then
//     goes into Beleginfo 1. Without a usable invoice number both carry the
//     ZIP's number.
// A difference between the two amounts stays on the personal account, to be
// booked by someone (discount, fee, a rest still owed).
//
// Which receipts: an invoice (no advice, no till receipt), in euros, dated
// before the payment's day, paid neither by card nor PayPal nor marked as paid:
// a receipt whose payment happens on its own day stays the simple case, and a
// card slip a day before its booking is no invoice paid later.
//
// VAT: input VAT always goes on the invoice booking (its BU key). Our own
// invoices with `vatBasis` 'ist' carry "Abw. Versteuerungsart" I, so the
// output VAT counts when paid.

import { isAdvice } from '../matching/invoice-refs.js';
import { receiptDate } from '../receipts/view.js';
import { RECEIPT_FIELD } from './datev.js';

/** @typedef {Record<string, any>} Rec */

/**
 * @typedef {object} InvoiceBookings what the export needs for them
 * @property {string} creditor the suppliers' personal account
 * @property {string} debtor the customers' personal account
 * @property {'ist' | 'soll'} vatBasis
 * @property {(r: Rec) => boolean} isOwn our own invoices (vat/own-invoice.js)
 */

/** Payment ways that mean the money moved with the receipt. */
const PAID_AT_ONCE = new Set(['card', 'paypal', 'paid']);

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Whether a receipt is an invoice paid after its date by this booking.
 *
 * @param {Rec | null | undefined} r
 * @param {Rec} tx
 */
export function isInvoiceFirst(r, tx) {
	if (!r || r.deleted || isAdvice(r)) return false;
	const e = r.extraction ?? {};
	const kind = e.document_type ?? 'invoice';
	if (kind !== 'invoice' && r.ownInvoice !== true) return false;
	if (e.no_payment_request === true || PAID_AT_ONCE.has(String(e.payment ?? ''))) return false;
	if (typeof r.amountCents !== 'number' || r.amountCents === 0) return false;
	if (String(r.currency ?? 'EUR') !== 'EUR' || String(tx.currency ?? 'EUR') !== 'EUR') return false;
	if (tx.rateMissing) return false;
	const date = receiptDate(/** @type {any} */ (r));
	const booked = String(tx.bookedOn ?? '').slice(0, 10);
	return Boolean(date) && DAY.test(booked) && /** @type {string} */ (date) < booked;
}

/**
 * The end of the receipt's service period, if it has one.
 *
 * @param {Rec} r
 * @returns {string | undefined} YYYY-MM-DD
 */
export function serviceDateOf(r) {
	const to = r.extraction?.service_period?.to;
	return typeof to === 'string' && DAY.test(to) ? to : undefined;
}

/**
 * Belegfeld 1 for both lines: the invoice's number as far as DATEV takes it
 * (other characters become "-"), else the ZIP's number.
 *
 * @param {Rec} r
 * @param {string} zipNumber
 * @returns {{ field: string, info: string | undefined }}
 */
export function invoiceField(r, zipNumber) {
	const raw = String(r.invoiceNumber ?? r.extraction?.invoice_number ?? '');
	const field = raw
		.replace(/[^A-Za-z0-9$&%*+\-/]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 36)
		.replace(/-+$/, '');
	if (field.length < 2 || !RECEIPT_FIELD.test(field)) return { field: zipNumber, info: undefined };
	return { field, info: zipNumber && zipNumber !== field ? zipNumber : undefined };
}

/**
 * The invoice's amount, from the view of the personal account: the sign of
 * the payment (money out: the supplier is credited, H), the size of the
 * invoice.
 *
 * @param {Rec} r
 * @param {Rec} tx
 */
export const invoiceCents = (r, tx) =>
	(Number(tx.amountCents ?? 0) < 0 ? -1 : 1) * Math.abs(Number(r.amountCents));

/**
 * The lines of an invoice paid after its date, from the line the payment
 * would have had alone (plan.js): the invoice's line – two, the business part
 * with the key and the private part without, when part of it is private use –
 * and the payment's line. `withInvoice` / `withPayment`: which of them belong
 * in this month's stack.
 *
 * @param {object} p
 * @param {import('./plan.js').PlannedLine} p.planned the payment's single line
 * @param {Rec} p.receipt the invoice
 * @param {{ percent: number, account: string } | null} p.share private use of the payment
 * @param {InvoiceBookings} p.settings
 * @param {string} p.zipNumber the receipt's number in the ZIP
 * @param {boolean} p.withInvoice
 * @param {boolean} p.withPayment
 * @returns {import('./plan.js').PlannedLine[]}
 */
export function invoicePlannedLines({
	planned,
	receipt,
	share,
	settings,
	zipNumber,
	withInvoice,
	withPayment
}) {
	const own = settings.isOwn(receipt);
	const personal = own ? settings.debtor : settings.creditor;
	const { field, info } = invoiceField(receipt, zipNumber);
	const base = planned.line;
	/** @type {import('./plan.js').PlannedLine[]} */
	const out = [];
	if (withInvoice) {
		const cents = invoiceCents(receipt, planned.tx);
		const invoiceDay = /** @type {string} */ (receiptDate(/** @type {any} */ (receipt)));
		const serviceDay = serviceDateOf(receipt);
		const invoiceLine = {
			amountCents: cents,
			currency: 'EUR',
			account: personal,
			contra: base.contra,
			taxKey: base.taxKey,
			date: invoiceDay,
			receiptNumber: field,
			text: base.text,
			costCentre: base.costCentre ?? '',
			// DATEV takes a Leistungsdatum only with the day that decides the VAT period (#1241):
			// for an own invoice the day of the supply; for a supplier's the later of the supply
			// and the invoice – input VAT needs both. To confirm with the tax adviser.
			...(serviceDay
				? {
						serviceDate: serviceDay,
						taxPeriodDate: own || serviceDay > invoiceDay ? serviceDay : invoiceDay
					}
				: {}),
			...(own && settings.vatBasis === 'ist' ? { vatMethod: 'I' } : {}),
			...(info ? { receiptInfo: info } : {})
		};
		const privateCents = share ? Math.round((cents * share.percent) / 100) : 0;
		if (share && privateCents && privateCents !== cents) {
			const tag = (/** @type {string} */ what, /** @type {number} */ percent) => {
				const suffix = ` ${percent}% ${what}`;
				return `${base.text.slice(0, 60 - suffix.length)}${suffix}`;
			};
			out.push(
				{
					...planned,
					invoice: 'invoice',
					share: { part: 'business', percent: 100 - share.percent },
					line: {
						...invoiceLine,
						amountCents: cents - privateCents,
						text: tag('betriebl.', 100 - share.percent)
					}
				},
				{
					...planned,
					invoice: 'invoice',
					share: { part: 'private', percent: share.percent },
					line: {
						...invoiceLine,
						amountCents: privateCents,
						contra: share.account,
						taxKey: '',
						text: tag('privat', share.percent)
					}
				}
			);
		} else {
			out.push({ ...planned, invoice: 'invoice', line: invoiceLine });
		}
	}
	if (withPayment) {
		out.push({
			...planned,
			invoice: 'payment',
			line: {
				amountCents: base.amountCents,
				currency: base.currency,
				account: base.account,
				contra: personal,
				taxKey: '',
				date: base.date,
				receiptNumber: field,
				text: base.text,
				costCentre: '',
				...(info ? { receiptInfo: info } : {})
			}
		});
	}
	return out;
}

/**
 * What the export takes from the settings: null while the books are not set to
 * two bookings – then the export is what it always was.
 *
 * @param {import('../booking/settings.js').DatevSettings} settings cleaned
 * @param {(r: Rec) => boolean} isOwn
 * @returns {InvoiceBookings | null}
 */
export function invoiceBookingsOf(settings, isOwn) {
	if (settings.invoiceBookings !== true) return null;
	return {
		creditor: settings.creditorAccount,
		debtor: settings.debtorAccount,
		vatBasis: settings.vatBasis,
		isOwn
	};
}
