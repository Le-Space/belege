// Receipts read before the currency check (currency.js) held against their
// own text once more, here in the browser: no bridge, no model, nothing
// leaves the machine. A USD invoice whose total the model took for euros, or
// whose euro conversion it took for the total, gets the currency its total is
// labelled with. A total corrected by hand stays (correction.js). Each
// receipt is checked once: `currencyChecked` says which check it had, and a
// new reading (extract.js) writes it too.

import { CURRENCY_CHECK, checkCurrency } from './currency.js';
import { ocrText, summaryFields } from './extract.js';

/** Fewer characters than this: a scan without a text layer (as extract.js). */
const MIN_TEXT = 20;

/**
 * The receipts still to check: read by the model (an extraction), not an
 * e-invoice (its XML names the currency), not corrected by hand, not
 * deleted, not one Belege made itself, and with a text to hold it against.
 *
 * @param {Record<string, any>[]} records
 */
export function needsCurrencyCheck(records) {
	return records.filter(
		(r) =>
			!r.deleted &&
			r.extraction &&
			typeof r.extraction === 'object' &&
			r.currencyChecked !== CURRENCY_CHECK &&
			!r.correctedByHand &&
			!r.eInvoice &&
			!r.xmlCid &&
			r.mime !== 'application/xml' &&
			r.source !== 'eigenbeleg' &&
			((r.fileCid && r.mime === 'application/pdf' && r.extractionError !== 'no-text') ||
				Boolean(ocrText(r)) ||
				(!r.fileCid && Boolean(r.subject || r.excerpt)))
	);
}

/**
 * The text the receipt was read from, as extract.js builds it: a PDF's text
 * layer (Paperless' OCR text where it has none), else the OCR text, else a
 * mail's subject and excerpt. '' when there is none.
 *
 * @param {Record<string, any>} record
 * @param {{ get: (cid: string) => Promise<Uint8Array> }} blobs
 * @param {(bytes: Uint8Array) => Promise<{ text: string }>} [pdfText]
 */
async function textOf(record, blobs, pdfText) {
	const ocr = ocrText(record);
	if (record.fileCid && record.mime === 'application/pdf') {
		const read = pdfText ?? (await import('./pdf.js')).extractPdfText;
		const text = (await read(await blobs.get(record.fileCid))).text;
		return text.replace(/\s+/g, '').length >= MIN_TEXT ? text : ocr;
	}
	if (ocr) return ocr;
	if (String(record.mime ?? '').startsWith('image/')) return '';
	return [record.subject, record.excerpt].filter(Boolean).join('\n\n');
}

/** @param {any} c */
const convertedKey = (c) => (c ? `${c.currency}:${c.amountCents ?? c.gross}` : '');

/**
 * One receipt checked and, where its currency or total was misread, put
 * right; marked as checked either way. Written on the receipt as it is now:
 * a deleted one stays as it is, a correction by hand wins.
 *
 * @param {object} params
 * @param {import('../store/repository.js').Collection} params.receipts
 * @param {{ get: (cid: string) => Promise<Uint8Array> }} params.blobs
 * @param {Record<string, any>} params.record
 * @param {(bytes: Uint8Array) => Promise<{ text: string }>} [params.pdfText]
 * @returns {Promise<boolean>} whether the currency or the total changed
 */
export async function recheckCurrency({ receipts, blobs, record, pdfText }) {
	const text = await textOf(record, blobs, pdfText);
	const x = record.extraction;
	const checked = text ? checkCurrency(x, text) : x;
	const changed =
		checked !== x &&
		(checked.currency !== x.currency ||
			checked.gross !== x.gross ||
			convertedKey(checked.converted) !== convertedKey(x.converted));
	const latest = (await receipts.get(record.id)) ?? record;
	if (latest.deleted) return false;
	if (!changed || latest.correctedByHand || latest.extractedAt !== record.extractedAt) {
		// Read anew meanwhile (that reading had the check) or corrected by hand: only marked.
		await receipts.put({ ...latest, currencyChecked: CURRENCY_CHECK });
		return false;
	}
	const { amountCents, currency } = summaryFields(checked);
	await receipts.put({
		...latest,
		extraction: checked,
		amountCents,
		currency,
		currencyChecked: CURRENCY_CHECK
	});
	return amountCents !== latest.amountCents || currency !== latest.currency;
}

/**
 * The receipts with these ids, one after another. A receipt whose file
 * cannot be read is left unchecked and counted apart.
 *
 * @param {object} params
 * @param {import('../store/repository.js').Collection} params.receipts
 * @param {{ get: (cid: string) => Promise<Uint8Array> }} params.blobs
 * @param {string[]} params.ids
 * @param {(bytes: Uint8Array) => Promise<{ text: string }>} [params.pdfText]
 * @param {(done: number, count: number) => void} [params.progress]
 */
export async function recheckCurrencies({ receipts, blobs, ids, pdfText, progress = () => {} }) {
	let changed = 0;
	let failed = 0;
	let done = 0;
	for (const id of ids) {
		const record = await receipts.get(id);
		if (record && needsCurrencyCheck([record]).length) {
			try {
				if (await recheckCurrency({ receipts, blobs, record, pdfText })) changed++;
			} catch {
				failed++;
			}
		}
		progress(++done, ids.length);
	}
	return { checked: ids.length - failed, changed, failed };
}
