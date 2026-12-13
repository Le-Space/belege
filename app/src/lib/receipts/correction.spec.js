// A receipt's total and currency corrected by hand, kept over a new reading;
// the reading itself holds the currency against the labelled total. Made-up
// invoice, vendor and amounts.
import { describe, expect, it } from 'vitest';
import { MemoryBlockstore } from 'blockstore-core/memory';

import { memoryCollection } from '../bank/test-support.js';
import { createBlobStore } from './blob-store.js';
import { importFile } from './import.js';
import { extractReceipt, keepCorrection } from './extract.js';
import { correctTotal, parseAmount, undoCorrection } from './correction.js';

const TEXT = [
	'Wolkenfabrik Hosting GmbH',
	'Invoice 2099-001',
	'Total USD 1,234.56',
	'Total EUR 1,111.11'
].join('\n');

/** The model takes the dollar figure with the euro's code. */
const ANSWER = {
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
	const client = {
		extract: async () => ({ extraction: ANSWER, model: 'test-model', usage: {}, attempts: [] })
	};
	const { record } = await importFile({
		receipts,
		blobs,
		bytes: new TextEncoder().encode('%PDF-1.4 fake'),
		fileName: 'invoice-2099-001.pdf',
		source: 'upload',
		sourceRef: 'upload-1'
	});
	const read = () =>
		extractReceipt({
			client,
			receipts,
			blobs,
			record: /** @type {any} */ (record),
			pdfText: async () => ({ text: TEXT })
		});
	return { receipts, record: /** @type {any} */ (record), read };
}

describe('parseAmount', () => {
	it('reads what a person types', () => {
		expect(parseAmount('1.234,56')).toBe(123456);
		expect(parseAmount('1,234.56')).toBe(123456);
		expect(parseAmount('1234,5')).toBe(123450);
		expect(parseAmount(' 99 ')).toBe(9900);
		expect(parseAmount('-12,34')).toBe(-1234);
		expect(parseAmount('12,3,4')).toBeNull();
		expect(parseAmount('')).toBeNull();
	});
});

describe('reading a USD invoice with an EUR conversion', () => {
	it('the record takes the label’s currency and keeps the conversion apart', async () => {
		const { read } = await setup();
		const r = await read();
		expect(r).toMatchObject({ amountCents: 123456, currency: 'USD' });
		expect(r.extraction).toMatchObject({
			currency: 'USD',
			converted: { currency: 'EUR', amountCents: 111111 },
			currencyFixed: { from: 'EUR' }
		});
	});
});

describe('correcting by hand', () => {
	it('sets total and currency, keeps what was read; a new reading keeps the correction; undo goes back to the reading', async () => {
		const { receipts, record, read } = await setup();
		await read();
		const at = new Date('2099-02-01T10:00:00Z');
		const corrected = await correctTotal(
			receipts,
			record.id,
			{ amountCents: 120000, currency: 'gbp' },
			{ now: () => at }
		);
		expect(corrected).toMatchObject({
			amountCents: 120000,
			currency: 'GBP',
			correctedByHand: {
				amountCents: 120000,
				currency: 'GBP',
				at: at.toISOString(),
				before: { amountCents: 123456, currency: 'USD' }
			}
		});
		// Read again: the model's answer does not overwrite the person's word.
		const again = await read();
		expect(again).toMatchObject({ amountCents: 120000, currency: 'GBP' });
		expect(again.extraction.currency).toBe('USD');
		// A second correction keeps the first reading as `before`.
		await correctTotal(receipts, record.id, { amountCents: 123400, currency: 'USD' });
		expect((await receipts.get(record.id))?.correctedByHand.before).toEqual({
			amountCents: 123456,
			currency: 'USD'
		});
		const undone = await undoCorrection(receipts, record.id);
		expect(undone).toMatchObject({ amountCents: 123456, currency: 'USD' });
		expect(undone?.correctedByHand ?? null).toBeNull();
	});

	it('refuses no amount or no currency code', async () => {
		const { receipts, record } = await setup();
		await expect(
			correctTotal(receipts, record.id, { amountCents: 0, currency: 'USD' })
		).rejects.toThrow();
		await expect(
			correctTotal(receipts, record.id, { amountCents: 100, currency: 'dollars' })
		).rejects.toThrow();
	});

	it('keepCorrection leaves a reading as it is without one', () => {
		expect(keepCorrection({}, { amountCents: 1, currency: 'EUR' })).toEqual({
			amountCents: 1,
			currency: 'EUR'
		});
		expect(
			keepCorrection(
				{ correctedByHand: { amountCents: 5, currency: 'USD' } },
				{ amountCents: 1, currency: 'EUR', vendor: 'X' }
			)
		).toEqual({ amountCents: 5, currency: 'USD', vendor: 'X' });
	});
});
