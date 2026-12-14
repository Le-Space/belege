// The currency check of older readings, run by itself: only with the file
// here, each receipt tried once, nothing for a member who only reads, and
// matching again only when something changed. Made-up invoice and amounts.
import { describe, expect, it } from 'vitest';
import { MemoryBlockstore } from 'blockstore-core/memory';

import { memoryCollection } from '../bank/test-support.js';
import { createBlobStore } from './blob-store.js';
import {
	bindCurrencyRecheck,
	checkCurrenciesNow,
	currencyRecheck
} from './currency-recheck-run.svelte.js';

const TEXT = ['Wolkenfabrik Hosting GmbH', 'Total USD 1,234.56', 'Total EUR 1,111.11'].join('\n');
const MISREAD = { document_type: 'invoice', gross: 1234.56, currency: 'EUR' };

async function setup({ readOnly = false } = {}) {
	const { collection: receipts } = memoryCollection('receipts');
	const blobs = await createBlobStore({
		blockstore: new MemoryBlockstore(),
		key: crypto.getRandomValues(new Uint8Array(32))
	});
	const fileCid = await blobs.put(new TextEncoder().encode('%PDF-1.4 here'));
	const base = {
		mime: 'application/pdf',
		status: 'ausgelesen',
		extraction: MISREAD,
		amountCents: 123456,
		currency: 'EUR'
	};
	const here = await receipts.put({ ...base, fileCid });
	// Its file not (yet) on this device: left for a later look.
	const away = await receipts.put({
		...base,
		fileCid: 'bafyreigh2akiscaildc4vqnkqbsw7t3qkxshtwqfxxbozyy4kaq7wwbwdi'
	});
	/** @type {Record<string, any>[]} */
	let listed = await receipts.list();
	let afters = 0;
	/** @type {string[]} */ const read = [];
	bindCurrencyRecheck({
		receiptsCollection: () => receipts,
		blobs: () => blobs,
		receipts: () => listed,
		readOnly: () => readOnly,
		after: async () => {
			afters++;
		},
		pdfText: async () => {
			read.push('pdf');
			return { text: TEXT };
		}
	});
	return {
		here: String(here.id),
		away: String(away.id),
		receipts,
		read,
		afters: () => afters,
		relist: async () => (listed = await receipts.list())
	};
}

describe('checkCurrenciesNow', () => {
	it('checks the receipts whose file is here, once, and matches again', async () => {
		const s = await setup();
		await checkCurrenciesNow();
		expect(await s.receipts.get(s.here)).toMatchObject({ currency: 'USD', currencyChecked: 1 });
		expect(/** @type {any} */ (await s.receipts.get(s.away)).currencyChecked).toBeUndefined();
		expect(currencyRecheck.result).toMatchObject({ changed: 1 });
		expect(currencyRecheck.progress).toBeNull();
		expect(s.afters()).toBe(1);
		await s.relist();
		await checkCurrenciesNow();
		expect(s.read).toEqual(['pdf']);
		expect(s.afters()).toBe(1);
	});

	it('writes nothing for a member who only reads', async () => {
		const s = await setup({ readOnly: true });
		await checkCurrenciesNow();
		expect(await s.receipts.get(s.here)).toMatchObject({ currency: 'EUR' });
		expect(s.read).toEqual([]);
	});
});
