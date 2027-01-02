// "Rechnungen abgleichen" (issue #8): the paired invoicing app's issued
// invoices come into Belege as our own invoices, the matching links them to
// the payments that paid them, and the app learns which were paid, when and
// how much (Le-Space/ucep-spec, extensions/invoice.md 0.2.0: `list-issued`,
// `get-pdf`, `record-payment`).
//
// An invoice the app issued as XRechnung (invoice 0.4.0: `formats`,
// `get-xml`) keeps its XML beside the PDF as `xmlCid`, as a ZUGFeRD invoice
// keeps the XML it carries: for an e-invoice the XML is the original, the PDF
// a copy, and the export takes both (#515). An invoice taken over before
// gets its XML at the next sync.
//
// A cancelled invoice comes in like any other, and so does its cancellation
// document (Storno); the two are marked as a pair that cancels out (#1319,
// receipts/cancelled.js). Nothing is set aside, and no link is undone.
//
// The bank data stays here. The app is told only the day, the amount and the
// payment's id in Belege (the reference it keys the payment by) – never the
// account, the payer's IBAN or the purpose text. Who links a payment is the
// matching's rules or the person, as for every receipt; nothing is linked
// because the app said so.
//
// An invoice paid through its payment page – in USDC, in bitcoin – names the
// transaction that paid it (the payment's reference, system `payout-service`).
// It is kept on the receipt, and ties it to the booking that came in with that
// transaction on an own wallet, where there is one (matching/chain-payments.js).

import { chainPaymentsOf, isTransaction, paidOnPage } from '../matching/chain-payments.js';
import { isActive } from '../matching/engine.js';
import { confirmMatch } from '../matching/actions.js';
import { cancellationsOf } from '../receipts/cancelled.js';
import { importFile } from '../receipts/import.js';
import { INVOICE_EXTENSION, decimalFromUnits, reach } from './consumer.js';
import { t } from '../i18n/index.js';
import { categoryOf, sniffEInvoice } from '../receipts/einvoice.js';
import { sameValue } from '../same-value.js';
import { vatIdCountry } from '../vat/vat-kind.js';

/** The receipts' `source` for an issued invoice, and its `sourceRef` prefix. */
export const ISSUED_SOURCE = 'invoice-app';
/** What a payment is keyed by in the app: `{ system, id }` with the booking's id. */
export const REFERENCE_SYSTEM = 'belege';
/** The app's name for a payment its payment service confirmed: `id` is the transaction. */
export const PAGE_SYSTEM = 'payout-service';

/**
 * @typedef {{ value: string, currency: string }} Money
 * @typedef {{ paidOn: string, amount: Money, reference: { system: string, id: string } }} Payment
 * @typedef {object} IssuedInvoice as `list-issued` gives it
 * @property {string} documentId
 * @property {string} number
 * @property {'issued' | 'cancelled'} state
 * @property {string} issuedOn
 * @property {string} [dueOn]
 * @property {{ name: string, vatId?: string }} customer the VAT ID since invoice 0.3.0
 * @property {string[]} [formats] the files the app hands over (invoice 0.4.0): `pdf`, `xrechnung`
 * @property {{ documentId?: string, number?: string }} [cancels] on a Storno: the invoice it cancels
 *   (proposed for the invoice extension, #1319); absent: the app did not say
 * @property {Money} total
 * @property {Money} [net] the total without VAT (proposed for the invoice extension, #195)
 * @property {{ rate: string, category?: string, amount: Money }[]} [vat] the VAT per rate (percent as a
 *   decimal string) and its UNTDID 5305 category (invoice 0.3.0); absent: the app did not say;
 *   empty: no VAT charged (#195)
 * @property {Money} [paid]
 * @property {Payment[]} [payments]
 */

/**
 * A decimal string in whole units as cents, without floats: "119.5" → 11950.
 * Null for anything else.
 *
 * @param {unknown} value
 */
export function centsOf(value) {
	const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(value ?? '').trim());
	if (!m) return null;
	const cents = Number(m[2]) * 100 + Number((m[3] ?? '').padEnd(2, '0'));
	return m[1] ? -cents : cents;
}

/** @param {string} documentId */
export const sourceRefOf = (documentId) => `${ISSUED_SOURCE}:${documentId}`;

/**
 * Whether the app hands over an XRechnung of this invoice (invoice 0.4.0).
 * An older app names no `formats`, and is not asked.
 *
 * @param {IssuedInvoice} inv
 */
export const offersXRechnung = (inv) =>
	Array.isArray(inv.formats) && inv.formats.includes('xrechnung');

/**
 * The transactions an invoice's payment page was paid in, as the receipt keeps
 * them (matching/chain-payments.js). A payment the service confirmed without
 * one is named by something else, and left out.
 *
 * @param {IssuedInvoice} inv
 * @returns {import('../matching/chain-payments.js').ChainPayment[]}
 */
export function pagePaymentsOf(inv) {
	const currency = String(inv.total?.currency ?? 'EUR');
	return (inv.payments ?? []).flatMap((p) => {
		const tx = p.reference?.id;
		const cents = centsOf(p.amount?.value);
		return p.reference?.system === PAGE_SYSTEM &&
			isTransaction(tx) &&
			p.amount?.currency === currency &&
			cents !== null &&
			cents > 0
			? [{ tx: tx.toLowerCase(), cents }]
			: [];
	});
}

/**
 * What the receipt of an issued invoice carries: ours by where it came from,
 * the customer to compare with the payer, and the due date for the window.
 *
 * @param {IssuedInvoice} inv
 */
export function receiptFieldsOf(inv) {
	const chainPayments = pagePaymentsOf(inv);
	return {
		confirmedByUser: true,
		ownInvoice: true,
		// eslint-disable-next-line belege/no-german -- stored in the books, see the follow-up on #192
		vendor: 'Eigene Rechnung',
		customer: String(inv.customer?.name ?? ''),
		invoiceNumber: String(inv.number),
		documentDate: String(inv.issuedOn),
		...(inv.dueOn ? { dueOn: String(inv.dueOn) } : {}),
		amountCents: centsOf(inv.total?.value) ?? 0,
		currency: String(inv.total?.currency ?? 'EUR'),
		issuedBy: { documentId: inv.documentId, number: inv.number },
		...(chainPayments.length ? { chainPayments } : {})
	};
}

/**
 * The extraction of an issued invoice, from what the app said: the same keys
 * a model's reading has (receipts/extract.js), so the matching and the views
 * treat it like any read receipt.
 *
 * @param {IssuedInvoice} inv
 */
export function extractionOf(inv) {
	const cents = centsOf(inv.total?.value) ?? 0;
	return {
		// A Storno comes as an issued document with a negative total: our credit note.
		document_type: cents < 0 ? 'credit_note' : 'invoice',
		// eslint-disable-next-line belege/no-german -- stored in the books, see the follow-up on #192
		vendor: 'Eigene Rechnung',
		invoice_number: String(inv.number),
		invoice_date: String(inv.issuedOn),
		due_or_debit_date: inv.dueOn ? String(inv.dueOn) : null,
		gross: cents / 100,
		currency: String(inv.total?.currency ?? 'EUR'),
		from: 'invoice-app',
		// The VAT per rate, where the app says it (#195); absent stays absent – "not said", not zero.
		...vatOf(inv)
	};
}

/**
 * An issued invoice's net and VAT per rate, as the extraction keeps them.
 *
 * @param {IssuedInvoice} inv
 * @returns {{ net?: number, vat?: { rate: number, amount: number, category?: string }[], customer_vat_id?: string, customer_country?: string | null }}
 */
export function vatOf(inv) {
	// The customer's VAT ID (invoice 0.3.0): with its country, what tells an intra-EU supply (#354).
	const vatId = String(inv.customer?.vatId ?? '')
		.replace(/[\s.-]+/g, '')
		.toUpperCase();
	const customer = /^[A-Z]{2}(?=[A-Z0-9]*\d)[A-Z0-9]{2,13}$/.test(vatId)
		? { customer_vat_id: vatId, customer_country: vatIdCountry(vatId) }
		: {};
	if (!Array.isArray(inv.vat)) return customer;
	const vat = inv.vat.flatMap((v) => {
		// A rate not said is not 0 %: `Number('')` would make it one.
		const said = String(v?.rate ?? '').trim();
		const rate = said ? Number(said) : NaN;
		const amount = centsOf(v?.amount?.value);
		if (!Number.isFinite(rate) || amount === null) return [];
		// The category says why a line is at 0 % (reverse charge, a small business, …).
		const category = v?.category ? categoryOf(String(v.category), rate) : null;
		return [{ rate, amount: amount / 100, ...(category ? { category } : {}) }];
	});
	const net = centsOf(inv.net?.value);
	return { ...customer, vat, ...(net === null ? {} : { net: net / 100 }) };
}

/**
 * What to tell the app about one invoice: the payments linked to its receipt
 * now, against those Belege reported before. A payment that paid several
 * invoices at once counts each invoice's total, not the whole transfer. One
 * the app named itself (its payment page was paid) is told with the amount the
 * app has for it: its booking is worth a few cents more or less, and the app
 * would call the invoice over-paid by them.
 *
 * @param {IssuedInvoice} inv
 * @param {{ tx: Record<string, any>, shared: boolean }[]} linked the receipt's active links
 * @returns {{ record: Payment[], remove: string[] }} payments to record, references to remove
 */
export function paymentPlan(inv, linked) {
	const currency = String(inv.total?.currency ?? 'EUR');
	const total = centsOf(inv.total?.value) ?? 0;
	// The app takes no payment for a Storno or an invoice over nothing: none is sent.
	if (total <= 0) return { record: [], remove: [] };
	/** @type {Map<string, Payment>} */
	const wanted = new Map();
	const page = { chainPayments: pagePaymentsOf(inv) };
	for (const { tx, shared } of linked) {
		const cents = Number(tx.amountCents ?? 0);
		if (cents <= 0 || String(tx.currency ?? 'EUR') !== currency) continue;
		const amount = paidOnPage(page, tx, currency) ?? (shared ? Math.min(cents, total) : cents);
		wanted.set(String(tx.id), {
			paidOn: String(tx.bookedOn),
			amount: { value: decimalFromUnits(amount, 2), currency },
			reference: { system: REFERENCE_SYSTEM, id: String(tx.id) }
		});
	}
	const reported = new Map(
		(inv.payments ?? [])
			.filter((p) => p.reference?.system === REFERENCE_SYSTEM)
			.map((p) => [String(p.reference.id), p])
	);
	const record = [...wanted.values()].filter((p) => {
		const before = reported.get(p.reference.id);
		return (
			!before ||
			before.paidOn !== p.paidOn ||
			centsOf(before.amount?.value) !== centsOf(p.amount.value)
		);
	});
	const remove = [...reported.keys()].filter((id) => !wanted.has(id));
	return { record, remove };
}

/**
 * Every issued invoice, page by page.
 *
 * @param {any} consumer
 * @param {string} peerId
 * @param {{ since?: string }} [options]
 * @returns {Promise<IssuedInvoice[]>}
 */
export async function listIssued(consumer, peerId, { since } = {}) {
	/** @type {IssuedInvoice[]} */
	const all = [];
	/** @type {string | null} */
	let cursor = null;
	do {
		/** @type {{ invoices?: IssuedInvoice[], next?: string | null }} */
		const page = await consumer.call(peerId, INVOICE_EXTENSION, 'list-issued', {
			...(since ? { since } : {}),
			...(cursor ? { cursor } : {}),
			limit: 200
		});
		all.push(...(page?.invoices ?? []));
		cursor = page?.next ?? null;
	} while (cursor);
	return all;
}

/** @param {string} value */
function fromBase64(value) {
	return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}

/** @param {Uint8Array} bytes */
async function sha256Hex(bytes) {
	const digest = new Uint8Array(
		await crypto.subtle.digest('SHA-256', /** @type {BufferSource} */ (bytes))
	);
	return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * The XRechnung of an issued invoice, checked: its bytes, or null while it
 * comes only over a direct connection. Bytes that differ from what the app
 * states, or are no CII e-invoice, are refused.
 *
 * @param {any} consumer
 * @param {import('./consumer.js').PairedApp} app
 * @param {IssuedInvoice} inv
 * @returns {Promise<Uint8Array | null>}
 */
async function fetchXRechnung(consumer, app, inv) {
	const xml = await consumer.call(app.peerId, INVOICE_EXTENSION, 'get-xml', {
		documentId: inv.documentId
	});
	if (!xml?.base64) return null;
	const bytes = fromBase64(xml.base64);
	if ((await sha256Hex(bytes)) !== xml.sha256 || sniffEInvoice(bytes) !== 'cii') {
		throw new Error(t('messages.ucep.invoiceXmlMismatch', { number: inv.number }));
	}
	return bytes;
}

/**
 * @typedef {object} IssuedSyncResult
 * @property {number} invoices issued invoices the app listed
 * @property {number} added new receipts
 * @property {number} pdfLater invoices whose PDF comes only over a direct connection
 * @property {number} xml XRechnungen kept beside their PDF this time
 * @property {number} xmlLater XRechnungen too large for the relay: they come over a direct connection
 * @property {number} xmlRefused XRechnungen for receipts taken over earlier that the app did not deliver, or delivered wrong
 * @property {number} reported payments recorded in the app
 * @property {number} removed payments taken back in the app
 * @property {number} paid invoices the app now counts as paid
 * @property {number} pairs cancelled invoices paired with their Storno this time (#1319)
 * @property {number} pairsSetAside of these, invoices set aside before: they stay so
 * @property {number} unpaired cancelled invoices whose Storno is not clear
 * @property {number} requested invoices Belege asked for afterwards, linked to their booking now
 */

/**
 * "Rechnungen abgleichen": fetch the issued invoices, keep the new ones as
 * receipts, let the matching run, and tell the app what is paid.
 *
 * @param {object} params
 * @param {any} params.consumer
 * @param {import('./consumer.js').PairedApp} params.app
 * @param {import('../matching/engine.js').MatchingStore} params.store
 * @param {import('../receipts/blob-store.js').BlobStore} params.blobs
 * @param {() => Promise<unknown>} params.match runs the matching over the books
 * @returns {Promise<IssuedSyncResult>}
 */
export async function syncIssuedInvoices({ consumer, app, store, blobs, match }) {
	if (!(await reach(consumer, app.addrs))) {
		throw new Error(t('messages.ucep.unreachable'));
	}
	const invoices = await listIssued(consumer, app.peerId).catch((/** @type {any} */ e) => {
		if (e?.code === 'UNKNOWN_COMMAND') {
			throw new Error(t('messages.ucep.oldVersion'));
		}
		if (e?.code === 'SCOPE_MISSING' || e?.code === 'PAIRING_REQUIRED') {
			throw new Error(t('messages.ucep.scopeMissing'));
		}
		throw e;
	});
	/** @type {IssuedSyncResult} */
	const result = {
		invoices: invoices.length,
		added: 0,
		pdfLater: 0,
		xml: 0,
		xmlLater: 0,
		xmlRefused: 0,
		reported: 0,
		removed: 0,
		paid: 0,
		pairs: 0,
		pairsSetAside: 0,
		unpaired: 0,
		requested: 0
	};

	const receipts = await store.receipts.list({ includeDeleted: true });
	const byRef = new Map(
		receipts.filter((r) => r.source === ISSUED_SOURCE).map((r) => [String(r.sourceRef), r])
	);

	for (const inv of invoices) {
		const known = byRef.get(sourceRefOf(inv.documentId));
		if (known) {
			// Most often the invoice is here long before it is paid: what paid it comes now.
			const chainPayments = pagePaymentsOf(inv);
			if (!known.deleted && !sameValue(chainPaymentsOf(known), chainPayments)) {
				const put = await store.receipts.put({ id: known.id, chainPayments });
				byRef.set(sourceRefOf(inv.documentId), put);
			}
			// Taken over before the app sent XRechnungen, or before this one came
			// through. The receipt is there either way: an XML the app cannot
			// deliver, or delivers wrong, is counted and asked for next time, and
			// the sync goes on to the other invoices and the payment notices.
			if (!known.deleted && !known.xmlCid && offersXRechnung(inv)) {
				/** @type {Uint8Array | null | undefined} */
				let xml;
				try {
					xml = await fetchXRechnung(consumer, app, inv);
				} catch {
					result.xmlRefused++;
				}
				if (xml) {
					const xmlCid = await blobs.put(xml);
					byRef.set(
						sourceRefOf(inv.documentId),
						await store.receipts.put({ id: known.id, xmlCid })
					);
					result.xml++;
				} else if (xml === null) {
					result.xmlLater++;
				}
			}
			continue;
		}
		const pdf = await consumer.call(app.peerId, INVOICE_EXTENSION, 'get-pdf', {
			documentId: inv.documentId
		});
		if (!pdf?.base64) {
			result.pdfLater++;
			continue;
		}
		const bytes = fromBase64(pdf.base64);
		if ((await sha256Hex(bytes)) !== pdf.sha256) {
			throw new Error(t('messages.ucep.invoicePdfMismatch', { number: inv.number }));
		}
		// Before the receipt exists: an XML refused leaves nothing half taken over.
		const xml = offersXRechnung(inv) ? await fetchXRechnung(consumer, app, inv) : null;
		const { record } = await importFile({
			receipts: store.receipts,
			blobs,
			bytes,
			fileName: `${inv.number}.pdf`,
			source: ISSUED_SOURCE,
			sourceRef: sourceRefOf(inv.documentId),
			fields: receiptFieldsOf(inv)
		});
		if (record) {
			const xmlCid = xml ? await blobs.put(xml) : null;
			// Read already: the app said what is on it, no model needs to (the matching takes read receipts only).
			const read = await store.receipts.put({
				...record,
				extraction: extractionOf(inv),
				status: 'ausgelesen',
				...(xmlCid ? { xmlCid } : {})
			});
			byRef.set(sourceRefOf(inv.documentId), read);
			result.added++;
			if (xmlCid) result.xml++;
			else if (offersXRechnung(inv)) result.xmlLater++;
		}
	}

	// Before the matching: a pair that cancels out is not offered to a payment.
	Object.assign(result, await markCancelled(store, byRef, invoices));
	result.requested = await linkRequested(store, byRef);
	await match();

	const matches = (await store.matches.list()).filter(isActive);
	/** @type {Map<string, number>} links per transaction: a transfer paying several invoices */
	const perTx = new Map();
	for (const m of matches) perTx.set(m.transactionId, (perTx.get(m.transactionId) ?? 0) + 1);
	for (const inv of invoices) {
		if (inv.state !== 'issued') continue;
		const receipt = byRef.get(sourceRefOf(inv.documentId));
		if (!receipt && !(inv.payments ?? []).length) continue;
		/** @type {{ tx: Record<string, any>, shared: boolean }[]} */
		const linked = [];
		for (const m of matches.filter((x) => receipt && x.receiptId === receipt.id)) {
			const tx = await store.transactions.get(m.transactionId);
			if (tx && !tx.deleted) linked.push({ tx, shared: (perTx.get(m.transactionId) ?? 0) > 1 });
		}
		const plan = paymentPlan(inv, linked);
		let state = null;
		for (const p of plan.record) {
			state = await consumer.call(app.peerId, INVOICE_EXTENSION, 'record-payment', {
				documentId: inv.documentId,
				...p
			});
			result.reported++;
		}
		for (const id of plan.remove) {
			state = await consumer.call(app.peerId, INVOICE_EXTENSION, 'record-payment', {
				documentId: inv.documentId,
				paidOn: null,
				reference: { system: REFERENCE_SYSTEM, id }
			});
			result.removed++;
		}
		const paidNow = state ? state.state : null;
		const paidBefore =
			(centsOf(inv.paid?.value) ?? 0) >= (centsOf(inv.total?.value) ?? 0) &&
			(centsOf(inv.total?.value) ?? 0) > 0;
		if (paidNow === 'paid' || paidNow === 'overpaid' || (paidNow === null && paidBefore)) {
			result.paid++;
		}
	}
	return result;
}

/**
 * Keep on each receipt which one it cancels, or is cancelled by (#1319).
 * Writes only what changed; an invoice set aside stays set aside – whether by
 * an earlier sync or by the person, the record does not tell.
 *
 * @param {import('../matching/engine.js').MatchingStore} store
 * @param {Map<string, Record<string, any>>} byRef the documents' receipts by source ref
 * @param {IssuedInvoice[]} invoices all the app listed
 * @returns {Promise<{ pairs: number, pairsSetAside: number, unpaired: number }>}
 */
export async function markCancelled(store, byRef, invoices) {
	const counts = { pairs: 0, pairsSetAside: 0, unpaired: 0 };
	const cancellations = cancellationsOf(invoices);
	const receiptOf = (/** @type {string} */ documentId) => {
		const r = byRef.get(sourceRefOf(documentId));
		return r && !r.deleted ? r : null;
	};
	for (const inv of invoices) {
		const receipt = receiptOf(inv.documentId);
		if (!receipt) continue;
		const c = cancellations.get(inv.documentId);
		const partner = c?.with ? receiptOf(c.with) : null;
		const why = partner ? null : c?.with ? 'pending' : c?.why;
		const wanted = c
			? { role: c.role, with: partner?.id ?? null, number: c.number, ...(why ? { why } : {}) }
			: null;
		if (c?.role === 'invoice' && !c.with) counts.unpaired++;
		const before = receipt.cancellation ?? null;
		if (
			(before?.role ?? null) === (wanted?.role ?? null) &&
			(before?.with ?? null) === (wanted?.with ?? null) &&
			(before?.number ?? null) === (wanted?.number ?? null) &&
			(before?.why ?? null) === (wanted?.why ?? null)
		)
			continue;
		byRef.set(
			sourceRefOf(inv.documentId),
			// This field only: the record may have changed while the documents came in.
			await store.receipts.put({ id: receipt.id, cancellation: wanted })
		);
		if (wanted?.role === 'invoice' && wanted.with) {
			counts.pairs++;
			if (receipt.setAside) counts.pairsSetAside++;
		}
	}
	return counts;
}

/**
 * The invoices Belege asked for afterwards (#1179, receipts/invoice-afterwards.js),
 * linked to the booking they were asked for. Not because the app says so:
 * the booking names the app's draft (`invoiceRequest.documentId`) since the
 * person proposed it from there, and the invoice the app issued from that
 * draft is the receipt the person asked for. An Eigenbeleg that stood in for
 * it is unlinked (it stays stored); a booking the person linked to something
 * else since is left alone.
 *
 * @param {import('../matching/engine.js').MatchingStore} store
 * @param {Map<string, Record<string, any>>} byRef the invoices' receipts by source ref
 * @returns {Promise<number>} links made
 */
export async function linkRequested(store, byRef) {
	const requested = await store.transactions.list({
		where: (tx) => Boolean(tx.invoiceRequest?.documentId)
	});
	if (requested.length === 0) return 0;
	const matches = (await store.matches.list()).filter(isActive);
	let linked = 0;
	for (const tx of requested) {
		const receipt = byRef.get(sourceRefOf(String(tx.invoiceRequest.documentId)));
		if (!receipt || receipt.deleted || receipt.setAside) continue;
		// Cancelled since: no receipt for the payment it was asked for.
		if (receipt.cancellation?.role === 'invoice') continue;
		if (matches.some((m) => m.receiptId === receipt.id)) continue;
		const others = matches.filter((m) => m.transactionId === tx.id);
		const receipts = await Promise.all(others.map((m) => store.receipts.get(m.receiptId)));
		if (receipts.some((r) => r && r.source !== 'eigenbeleg')) continue;
		for (const m of others) await store.matches.put({ ...m, state: 'rejected' });
		await confirmMatch(store, {
			receiptId: receipt.id,
			transactionId: String(tx.id),
			reasons: ['manual', 'invoice-afterwards']
		});
		linked++;
	}
	return linked;
}
