// "Auslesen": a receipt's text to the bridge, the bridge's answer onto the
// record.
//
// The browser extracts a PDF's text layer (pdf.js) and sends it with the
// mail's subject and sender as hints; the bridge redacts, asks the LLM and
// checks the answer (bridge/src/llm/). The file itself never leaves the
// browser. A mail without a file sends its text excerpt. Images have no text
// layer and no OCR yet: they are marked, not sent.
//
// A text too long for one request to the bridge (sync/bridge-limit.js: 64 KiB
// to a bridge from before, more to one that states it, never above the
// bridge's body limit) or for the model (MAX_TEXT characters) goes as its
// head and tail (text-budget.js, #975), and the record says so.

import { eventCalls } from '../stats/usage.js';
import { recordEvent, tokenCount } from '../activity/events.js';
import { isRateLimit, isRefusal } from '../jobs/queue.js';
import { needsConfirmation } from './import.js';
import { eInvoiceFields, pdfEInvoice } from './einvoice.js';
import { t } from '../i18n/index.js';
import { bridgeRequestLimit, jsonBudget } from '../sync/bridge-limit.js';
import { fitText } from './text-budget.js';
import { CURRENCY_CHECK, checkCurrency } from './currency.js';

/** Fewer characters than this: a scan without a text layer. */
const MIN_TEXT = 20;
/**
 * What the bridge client adds to the call (client.js `withTerms`, up to 20
 * terms of up to 200 characters) and the stream (`$accept`, the envelope of
 * the call), kept free of the text's budget.
 */
export const EXTRACT_RESERVE = 20 * 203 + 512;

export class NeedsConfirmationError extends Error {
	constructor() {
		super(t('messages.receipts.senderUnconfirmed'));
		this.name = 'NeedsConfirmationError';
	}
}

/**
 * The fields the list shows, from the bridge's answer.
 *
 * @param {any} x the extraction
 */
export function summaryFields(x) {
	const gross = typeof x?.gross === 'number' && Number.isFinite(x.gross) ? x.gross : null;
	return {
		vendor: typeof x?.vendor === 'string' && x.vendor.trim() ? x.vendor.trim() : null,
		amountCents: gross === null ? null : Math.round(gross * 100),
		currency: typeof x?.currency === 'string' && /^[A-Z]{3}$/.test(x.currency) ? x.currency : 'EUR',
		documentDate:
			typeof x?.invoice_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.invoice_date)
				? x.invoice_date
				: null,
		invoiceNumber: typeof x?.invoice_number === 'string' ? x.invoice_number : null
	};
}

/**
 * A total and currency a person corrected by hand (`correctedByHand`, see
 * correction.js) stay over what a new reading says.
 *
 * @param {Record<string, any>} latest the receipt as it is now
 * @param {Record<string, any>} fields what the reading would write
 */
export function keepCorrection(latest, fields) {
	const c = latest?.correctedByHand;
	if (!c || typeof c !== 'object') return fields;
	return {
		...fields,
		...(typeof c.amountCents === 'number' ? { amountCents: c.amountCents } : {}),
		...(typeof c.currency === 'string' ? { currency: c.currency } : {})
	};
}

const num = (/** @type {unknown} */ v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/**
 * How the bridge read it, from its answer (bridge/README.md, POST /extract):
 * kept on the record, sealed like the rest. An older bridge that says less
 * leaves zeros and nulls, never `undefined` (dag-cbor has none).
 *
 * @param {any} result
 */
export function extractionInfo(result) {
	const r = result?.redactions;
	const counts =
		r && typeof r === 'object'
			? {
					terms: num(r.terms),
					iban: num(r.iban),
					email: num(r.email),
					street: num(r.street),
					postcode: num(r.postcode),
					link: num(r.link),
					phone: num(r.phone),
					id: num(r.id)
				}
			: null;
	const attempts = Array.isArray(result?.attempts) ? result.attempts : [];
	const fallbackUsed = result?.fallback ? result.fallback.used === true : attempts.length > 1;
	return {
		model: typeof result?.model === 'string' ? result.model : null,
		fallback: fallbackUsed,
		fallbackReason: fallbackUsed
			? String(result?.fallback?.reason ?? attempts[0]?.reason ?? '') || null
			: null,
		attempts: attempts.map((/** @type {any} */ a) => ({
			model: String(a?.model ?? ''),
			ok: a?.ok === true,
			reason: String(a?.reason ?? ''),
			ms: num(a?.ms)
		})),
		ms: typeof result?.ms === 'number' ? result.ms : null,
		usage: {
			prompt: num(result?.usage?.prompt),
			completion: num(result?.usage?.completion),
			reasoning: num(result?.usage?.reasoning)
		},
		// Every attempt's tokens: a failed first try is billed too.
		tokensTotal: attempts.some((/** @type {any} */ a) => a?.usage)
			? attempts.reduce(
					(/** @type {number} */ n, /** @type {any} */ a) => n + tokenCount(a?.usage),
					0
				)
			: tokenCount(result?.usage),
		redactions: counts
			? { ...counts, total: typeof r.total === 'number' ? r.total : sum(counts) }
			: typeof r === 'number'
				? {
						terms: 0,
						iban: 0,
						email: 0,
						street: 0,
						postcode: 0,
						link: 0,
						phone: 0,
						id: 0,
						total: r
					}
				: null
	};
}

/** @param {Record<string, number>} c */
const sum = (c) => Object.values(c).reduce((a, b) => a + b, 0);

/**
 * @param {object} params
 * @param {{ extract: (body: any) => Promise<any> }} params.client the bridge
 * @param {import('../store/repository.js').Collection} params.receipts
 * @param {import('./blob-store.js').BlobStore} params.blobs
 * @param {import('../store/repository.js').StoredRecord} params.record
 * @param {(bytes: Uint8Array) => Promise<{ text: string }>} [params.pdfText]
 * @param {() => Date} [params.now]
 * @param {import('../store/repository.js').Collection} [params.events] the Verlauf
 * @returns {Promise<import('../store/repository.js').StoredRecord>} the updated record
 */
export async function extractReceipt({
	client,
	receipts,
	blobs,
	record,
	pdfText,
	now = () => new Date(),
	events
}) {
	if (needsConfirmation(record)) throw new NeedsConfirmationError();

	/**
	 * Write onto the receipt as it is now, not as it was when this began: the
	 * model takes seconds, and meanwhile a person may have deleted the
	 * receipt, confirmed its sender or corrected it. A deleted one stays
	 * deleted and is not written.
	 *
	 * @param {(latest: import('../store/repository.js').StoredRecord) => Record<string, any>} fields
	 */
	async function writeOnLatest(fields) {
		const latest = (await receipts.get(record.id)) ?? record;
		if (latest.deleted) return latest;
		return receipts.put({ ...latest, ...keepCorrection(latest, fields(latest)) });
	}

	// An e-invoice is read from its XML, here, without the bridge or a model (#160).
	if (record.mime === 'application/xml' && record.fileCid) {
		const read = eInvoiceFields(await blobs.get(record.fileCid), { now });
		return writeOnLatest((latest) =>
			read
				? {
						...read,
						status: latest.status === 'zugeordnet' ? 'zugeordnet' : 'ausgelesen'
					}
				: { extractionError: 'no-einvoice' }
		);
	}

	// A scan or photo from Paperless-ngx: its OCR text stands in for the text
	// layer the file lacks (#318). It is read like any other text, never obeyed.
	const ocr = ocrText(record);
	if (record.mime?.startsWith('image/') && !ocr) {
		return writeOnLatest(() => ({ extractionError: 'image' }));
	}

	let text = '';
	if (record.fileCid && record.mime === 'application/pdf') {
		const pdf = await blobs.get(record.fileCid);
		// A ZUGFeRD / Factur-X PDF: its embedded XML, read without a model (#160).
		const embedded = await pdfEInvoice(pdf, { now });
		if (embedded) {
			const xmlCid = record.xmlCid ?? (await blobs.put(embedded.xml));
			return writeOnLatest((latest) => ({
				...embedded.fields,
				xmlCid,
				status: latest.status === 'zugeordnet' ? 'zugeordnet' : 'ausgelesen'
			}));
		}
		const read = pdfText ?? (await import('./pdf.js')).extractPdfText;
		text = (await read(pdf)).text;
		if (text.replace(/\s+/g, '').length < MIN_TEXT) {
			if (!ocr) return writeOnLatest(() => ({ extractionError: 'no-text' }));
			text = ocr;
		}
	} else if (ocr) {
		text = ocr;
	} else {
		text = [record.subject, record.excerpt].filter(Boolean).join('\n\n');
	}

	/** @type {Record<string, string>} */
	const hints = {};
	if (record.subject) hints.subject = record.subject;
	if (record.from) hints.from = record.from;
	if (record.fileName) hints.fileName = record.fileName;
	if (record.receivedAt) hints.receivedAt = String(record.receivedAt).slice(0, 10);

	const fields = {
		hints,
		...(record.source === 'mail' && record.mailId ? { source: { mailId: record.mailId } } : {}),
		...(record.confirmedByUser === true ? { confirmedByUser: true } : {})
	};
	const budget =
		jsonBudget(bridgeRequestLimit()) -
		EXTRACT_RESERVE -
		new TextEncoder().encode(JSON.stringify({ ...fields, text: '' })).length;
	const fitted = fitText(text, { maxBytes: budget });
	// What was left out, for the record: null when the text went whole (dag-cbor has no undefined).
	const shortened = fitted.shortened ? { chars: text.length, sent: fitted.text.length } : null;

	let result;
	try {
		result = await client.extract({ text: fitted.text, ...fields });
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		// Refused by the provider or the bridge (#417), or rate-limited: this receipt
		// was not read at all, and stays waiting as it is.
		if (isRefusal(error) || isRateLimit(error)) throw error;
		await writeOnLatest(() => ({ extractionError: message }));
		await recordEvent(events, 'extract', { receiptId: record.id, ok: false, error: message });
		throw error;
	}
	const info = { ...extractionInfo(result), shortened };
	// The currency its total is labelled with, a conversion below kept apart (currency.js).
	const extraction = checkCurrency(result.extraction, text);
	const updated = await writeOnLatest((latest) => ({
		...summaryFields(extraction),
		extraction,
		currencyChecked: CURRENCY_CHECK,
		extractionModel: result.model,
		extractionInfo: info,
		// What left this machine, as the bridge sent it: redacted. Sealed like the rest.
		extractionSent: typeof result.sentText === 'string' ? result.sentText : null,
		extractionError: null,
		extractedAt: now().toISOString(),
		// No receipt at all (a sign-in link, a newsletter): out of the matching.
		status:
			latest.status === 'zugeordnet'
				? 'zugeordnet'
				: result.extraction?.document_type === 'none'
					? 'ignoriert'
					: 'ausgelesen'
	}));
	await recordEvent(events, 'extract', {
		receiptId: record.id,
		ok: true,
		model: info.model,
		fallback: info.fallback,
		fallbackReason: info.fallbackReason,
		ms: info.ms,
		tokens: info.usage,
		tokensTotal: info.tokensTotal,
		// Each attempt with its model and tokens: the cost (stats/usage.js).
		calls: eventCalls(
			Array.isArray(result.attempts) && result.attempts.some((/** @type {any} */ a) => a?.usage)
				? result.attempts
				: [{ model: result.model, usage: result.usage }]
		),
		redactions: info.redactions
	});
	return updated;
}

/**
 * Paperless' OCR text of a receipt, when it has enough to read (#318); else ''.
 *
 * @param {Record<string, any>} record
 */
export function ocrText(record) {
	const text = record.source === 'paperless' ? String(record.paperlessContent ?? '') : '';
	return text.replace(/\s+/g, '').length >= MIN_TEXT ? text : '';
}

/**
 * The receipts that can be read again ("Erneut auslesen", a trip's receipts at
 * once): not deleted, not waiting for a yes, not one Belege made itself (an
 * Eigenbeleg, a travel statement), and with something to read – a text layer,
 * a mail's text, an e-invoice's XML or Paperless' OCR text.
 *
 * @param {import('../store/repository.js').StoredRecord[]} records
 */
export function rereadable(records) {
	return records.filter(
		(r) =>
			!r.deleted &&
			r.source !== 'eigenbeleg' &&
			!needsConfirmation(r) &&
			((!String(r.mime ?? '').startsWith('image/') && r.extractionError !== 'no-text') ||
				Boolean(ocrText(r)))
	);
}

/**
 * The receipts "Alle neuen auslesen" takes: new, not waiting for a yes, not an
 * image or a PDF without text – unless Paperless' OCR text stands in.
 *
 * @param {import('../store/repository.js').StoredRecord[]} records
 */
export function extractable(records) {
	return records.filter(
		(r) =>
			r.status === 'neu' &&
			!r.extraction &&
			!needsConfirmation(r) &&
			((!String(r.mime ?? '').startsWith('image/') && r.extractionError !== 'no-text') ||
				Boolean(ocrText(r)))
	);
}
