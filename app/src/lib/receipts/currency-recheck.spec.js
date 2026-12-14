// Receipts read before the currency check, held against their text once more.
// Made-up invoices, vendor and amounts.
import { describe, expect, it } from 'vitest';
import { MemoryBlockstore } from 'blockstore-core/memory';

import { memoryCollection } from '../bank/test-support.js';
import { createBlobStore } from './blob-store.js';
import { importFile } from './import.js';
import { CURRENCY_CHECK } from './currency.js';
import { needsCurrencyCheck, recheckCurrencies, recheckCurrency } from './currency-recheck.js';
import { correctTotal } from './correction.js';

const USD_TEXT = [
	'Wolkenfabrik Hosting GmbH',
	'Invoice 2099-001',
	'Total USD 1,234.56',
	'Total EUR 1,111.11'
].join('\n');

const EUR_TEXT = ['Stromwerk Test AG', 'Rechnung 2099-002', 'Gesamtbetrag 45,60 €'].join('\n');

/** As an older reading stored it: the dollar figure with the euro's code. */
const MISREAD = {
	document_type: 'invoice',
	vendor: 'Wolkenfabrik Hosting GmbH',
	invoice_number: '2099-001',
	invoice_date: '2099-01-15',
	gross: 1234.56,
	net: 1234.56,
	vat: [],
	currency: 'EUR'
};

async function setup() {
	const { collection: receipts } = memoryCollection('receipts');
	const blobs = await createBlobStore({
		blockstore: new MemoryBlockstore(),
		key: crypto.getRandomValues(new Uint8Array(32))
	});
	/** @type {Map<string, string>} the PDF text by file content */
	const texts = new Map();
	/**
	 * A receipt as an older reading left it.
	 *
	 * @param {string} name @param {string} text @param {Record<string, any>} extraction
	 */
	async function add(name, text, extraction) {
		const bytes = new TextEncoder().encode(`%PDF-1.4 ${name}`);
		texts.set(`%PDF-1.4 ${name}`, text);
		const { record } = await importFile({
			receipts,
			blobs,
			bytes,
			fileName: `${name}.pdf`,
			source: 'upload',
			sourceRef: name
		});
		return receipts.put({
			.../** @type {any} */ (record),
			extraction,
			amountCents: Math.round(extraction.gross * 100),
			currency: extraction.currency,
			status: 'ausgelesen',
			extractedAt: '2099-01-20T10:00:00.000Z'
		});
	}
	const pdfText = async (/** @type {Uint8Array} */ bytes) => ({
		text: texts.get(new TextDecoder().decode(bytes)) ?? ''
	});
	return { receipts, blobs, add, pdfText };
}

describe('recheckCurrency', () => {
	it('puts a misread USD invoice right and keeps the conversion apart', async () => {
		const { receipts, blobs, add, pdfText } = await setup();
		const record = await add('usd', USD_TEXT, MISREAD);
		expect(needsCurrencyCheck([record])).toHaveLength(1);
		expect(await recheckCurrency({ receipts, blobs, record, pdfText })).toBe(true);
		const now = /** @type {any} */ (await receipts.get(record.id));
		expect(now).toMatchObject({
			amountCents: 123456,
			currency: 'USD',
			currencyChecked: CURRENCY_CHECK
		});
		expect(now.extraction).toMatchObject({
			currency: 'USD',
			converted: { currency: 'EUR', amountCents: 111111 },
			currencyFixed: { from: 'EUR' }
		});
		expect(needsCurrencyCheck([now])).toEqual([]);
	});

	it('takes the invoice’s own total where the conversion was read as the total', async () => {
		const { receipts, blobs, add, pdfText } = await setup();
		const record = await add('conv', USD_TEXT, { ...MISREAD, gross: 1111.11, net: 1111.11 });
		expect(await recheckCurrency({ receipts, blobs, record, pdfText })).toBe(true);
		expect(await receipts.get(record.id)).toMatchObject({ amountCents: 123456, currency: 'USD' });
	});

	it('leaves a right reading as it is, only marked', async () => {
		const { receipts, blobs, add, pdfText } = await setup();
		const record = await add('eur', EUR_TEXT, {
			...MISREAD,
			vendor: 'Stromwerk Test AG',
			gross: 45.6,
			net: 38.32
		});
		expect(await recheckCurrency({ receipts, blobs, record, pdfText })).toBe(false);
		const now = /** @type {any} */ (await receipts.get(record.id));
		expect(now).toMatchObject({ amountCents: 4560, currency: 'EUR', currencyChecked: 1 });
		expect(now.extraction.currencyFixed).toBeUndefined();
	});

	it('never overrides a correction by hand', async () => {
		const { receipts, blobs, add, pdfText } = await setup();
		const record = await add('hand', USD_TEXT, MISREAD);
		await correctTotal(receipts, record.id, { amountCents: 120000, currency: 'CHF' });
		const corrected = /** @type {any} */ (await receipts.get(record.id));
		expect(needsCurrencyCheck([corrected])).toEqual([]);
		// Corrected while the check ran: the correction stays.
		expect(await recheckCurrency({ receipts, blobs, record, pdfText })).toBe(false);
		expect(await receipts.get(record.id)).toMatchObject({ amountCents: 120000, currency: 'CHF' });
	});

	it('skips what has nothing to check: unread, e-invoices, deleted, already checked', () => {
		const base = { id: 'x', mime: 'application/pdf', fileCid: 'cid', extraction: MISREAD };
		expect(
			needsCurrencyCheck([
				{ ...base, extraction: null },
				{ ...base, eInvoice: { syntax: 'cii' } },
				{ ...base, mime: 'application/xml' },
				{ ...base, deleted: true },
				{ ...base, currencyChecked: CURRENCY_CHECK },
				{ ...base, source: 'eigenbeleg' },
				{ ...base, mime: 'image/png' },
				{ ...base, extractionError: 'no-text' },
				// Nothing to hold it against: no file, no mail text.
				{ id: 'y', extraction: MISREAD }
			])
		).toEqual([]);
		expect(
			needsCurrencyCheck([{ id: 'm', source: 'mail', subject: 'Invoice', extraction: MISREAD }])
		).toHaveLength(1);
	});
});

describe('recheckCurrencies', () => {
	it('checks one after another, counts what changed and what could not be read', async () => {
		const { receipts, blobs, add, pdfText } = await setup();
		const usd = await add('usd', USD_TEXT, MISREAD);
		const eur = await add('eur', EUR_TEXT, { ...MISREAD, gross: 45.6, net: 38.32 });
		const broken = await add('broken', USD_TEXT, MISREAD);
		/** @type {number[]} */ const seen = [];
		const result = await recheckCurrencies({
			receipts,
			blobs,
			ids: [usd.id, eur.id, broken.id],
			pdfText: async (bytes) => {
				if (new TextDecoder().decode(bytes).includes('broken')) throw new Error('unreadable');
				return pdfText(bytes);
			},
			progress: (done) => seen.push(done)
		});
		expect(result).toEqual({ checked: 2, changed: 1, failed: 1 });
		expect(seen).toEqual([1, 2, 3]);
		expect(/** @type {any} */ (await receipts.get(broken.id)).currencyChecked).toBeUndefined();
	});
});
