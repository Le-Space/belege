// Where a rate entered by hand comes from: what is taken, what is refused, and
// where it shows. Made-up bookings, rates and names; no real data.
import { beforeEach, describe, expect, it } from 'vitest';
import { extractText, getDocumentProxy } from 'unpdf';

import { describeEvent } from '../activity/view.js';
import { importTransactions } from '../bank/import.js';
import { memoryCollection } from '../bank/test-support.js';
import { setManualRate, setRateOrigin } from '../booking/actions.js';
import { accountStatement } from '../export/account-statement.js';
import { cryptoLedger } from '../export/crypto-ledger.js';
import { planMonth } from '../export/plan.js';
import { compareWithRecord, exportRecord, recordLines } from '../export/record.js';
import { rateLegend, rateSources, statementPdf } from '../export/statement-pdf.js';
import { eigenbelegDocument } from '../receipts/self-receipt.js';
import {
	LINK_MAX,
	NOTE_MAX,
	lacksRateOrigin,
	parseRateOrigin,
	rateOriginOf,
	rateOriginText
} from './rate-origin.js';
import { valuationText } from './valuation.js';

const ORIGIN = Object.freeze({
	from: 'exchange',
	note: 'Musterbörse, ABC/EUR',
	kind: 'close',
	link: 'https://example.com/abc'
});
const LINE = 'Börse: Musterbörse, ABC/EUR · Tagesschluss';

const ACCOUNT = {
	id: 'acc-a',
	kind: 'exchange',
	source: 'kraken',
	name: 'Konto A',
	asset: 'ABC',
	decimals: 2,
	ledgerAccount: '1340'
};

/** 2 ABC paid at a rate by hand of 6,17. @param {Record<string, any>} [more] @param {Record<string, any>} [valuation] */
const paid = (more = {}, valuation = {}) => ({
	id: 'tx-a',
	accountId: 'acc-a',
	bookedOn: '2026-03-10',
	bookedAt: '2026-03-10T10:00:00Z',
	createdAt: '2026-04-01T00:00:00.000Z',
	asset: 'ABC',
	decimals: 2,
	quantity: '-200',
	amountCents: -1234,
	currency: 'EUR',
	counterparty: 'Wolkenfabrik Hosting GmbH',
	booking: { account: '4900', taxKey: '', confirmedAt: '2026-04-01T00:00:00Z' },
	valuation: {
		rate: '6.17',
		currency: 'EUR',
		source: 'manual',
		at: '2026-04-01T00:00:00.000Z',
		...valuation
	},
	...more
});

const march = (/** @type {any[]} */ transactions) =>
	planMonth({
		month: '2026-03',
		transactions,
		accounts: [ACCOUNT],
		classifications: {},
		receipts: [],
		matches: []
	});

describe('what a person types', () => {
	it('is kept, trimmed to one line; the kind and the link are optional', () => {
		expect(parseRateOrigin({ ...ORIGIN, note: '  Musterbörse,\n ABC/EUR ' })).toEqual(ORIGIN);
		expect(parseRateOrigin({ from: 'other', note: 'x', kind: '', link: ' ' })).toEqual({
			from: 'other',
			note: 'x'
		});
	});

	it('needs what kind of source and which one, no longer than the limit', () => {
		expect(() => parseRateOrigin(undefined)).toThrow('auswählen');
		expect(() => parseRateOrigin({ from: 'made-up', note: 'x' })).toThrow('auswählen');
		expect(() => parseRateOrigin({ from: 'trade', note: ' \u200b ' })).toThrow('woher der Kurs');
		expect(parseRateOrigin({ from: 'trade', note: 'x'.repeat(NOTE_MAX) }).note).toHaveLength(200);
		expect(() => parseRateOrigin({ from: 'trade', note: 'x'.repeat(NOTE_MAX + 1) })).toThrow('200');
	});

	it.each([
		'http://example.com/',
		'javascript:alert(1)',
		'data:text/html,x',
		'//example.com',
		'example.com',
		'https://name:word@example.com/',
		`https://example.com/${'x'.repeat(LINK_MAX)}`
	])('refuses as a link: %s', (link) => {
		expect(() => parseRateOrigin({ ...ORIGIN, link })).toThrow('https://');
	});
});

describe('what another device wrote', () => {
	it('is read within the same limits; what does not fit is left out', () => {
		const read = rateOriginOf({
			source: 'manual',
			origin: {
				from: 'new-kind',
				note: `a\u202eb\n${'x'.repeat(5000)}`,
				kind: 'median',
				link: 'javascript:alert(1)'
			}
		});
		expect(read).toEqual({ from: 'other', note: `ab ${'x'.repeat(NOTE_MAX - 3)}` });
	});

	it.each([null, undefined, 'text', 7, [], {}, { note: 7 }, { note: { a: 1 } }])(
		'no origin, and nothing breaks: %j',
		(origin) => {
			expect(rateOriginOf({ source: 'manual', origin })).toBeNull();
			expect(lacksRateOrigin(paid({}, { origin }))).toBe(true);
		}
	);

	it('only a rate by hand has one, and only it can lack one', () => {
		expect(rateOriginOf({ source: 'kraken', origin: ORIGIN })).toBeNull();
		expect(lacksRateOrigin(paid({}, { source: 'kraken' }))).toBe(false);
		expect(lacksRateOrigin(paid({}, { origin: ORIGIN }))).toBe(false);
		expect(lacksRateOrigin(paid({ deleted: true }))).toBe(false);
	});

	it('the reason of a value by hand at a take-over says it already', () => {
		const tx = paid({}, { reason: 'Vertrag vom Beispieltag' });
		expect(lacksRateOrigin(tx)).toBe(false);
		expect(rateOriginText(/** @type {any} */ (rateOriginOf(tx.valuation)))).toBe(
			'Vertrag vom Beispieltag'
		);
	});
});

describe('entering it', () => {
	/** @type {any} */
	let store;
	beforeEach(() => {
		store = {
			transactions: memoryCollection('transactions').collection,
			events: memoryCollection('events').collection
		};
	});
	/** @param {any} tx */
	const put = async (tx) => store.transactions.put({ ...tx, id: undefined });

	it('a new rate needs it, a rate of 0 too; nothing is written without', async () => {
		const tx = await put(paid());
		for (const rate of ['7', '0']) {
			await expect(setManualRate(store, tx.id, rate, undefined)).rejects.toThrow('auswählen');
		}
		expect(await store.transactions.get(tx.id)).toEqual(tx);
		expect(await store.events.list()).toEqual([]);

		await setManualRate(store, tx.id, '0', { from: 'other', note: 'wird nicht mehr gehandelt' });
		expect(await store.transactions.get(tx.id)).toMatchObject({
			valuation: {
				rate: '0',
				source: 'manual',
				origin: { from: 'other', note: 'wird nicht mehr gehandelt' }
			}
		});
	});

	it('added later: the rate, its moment and the amount stay', async () => {
		const tx = await put(paid());
		await setRateOrigin(store, tx.id, ORIGIN);
		const after = await store.transactions.get(tx.id);
		expect(after).toEqual({
			...tx,
			updatedAt: after.updatedAt,
			valuation: { ...tx.valuation, origin: ORIGIN }
		});
		const [event] = await store.events.list();
		expect(event).toMatchObject({ action: 'manual-rate', origin: ORIGIN, originOnly: true });
		const shown = describeEvent(event, { transactions: [after] });
		expect(shown.title).toBe('Herkunft eines Kurses von Hand eingetragen');
		expect(shown.text).toContain(LINE);
	});

	it('a rate that was fetched takes none', async () => {
		const tx = await put(paid({}, { source: 'kraken' }));
		await expect(setRateOrigin(store, tx.id, ORIGIN)).rejects.toThrow('nicht von Hand');
	});

	it('an event of before, without an origin, reads as it did', () => {
		expect(
			describeEvent({ id: 'e', kind: 'decision', action: 'manual-rate', rate: '1' })
		).toMatchObject({ title: 'Kurs von Hand eingetragen', text: '' });
	});

	it('a later sync keeps it with the rate', async () => {
		const account = { id: 'acc-a', source: 'kraken', fingerprintAccount: 'a' };
		const incoming = [
			{
				sourceId: 'made-up-1',
				date: '2026-03-10',
				amountCents: -999,
				currency: 'EUR',
				crypto: {
					asset: 'ABC',
					quantity: '-200',
					decimals: 2,
					valuation: { rate: '5', currency: 'EUR', source: 'kraken', at: '2026-03-10T00:00:00Z' }
				}
			}
		];
		const sync = () => importTransactions(/** @type {any} */ ({ ...store, account, incoming }));
		await sync();
		const [tx] = await store.transactions.list();
		await setManualRate(store, tx.id, '6,17', ORIGIN);
		await sync();
		expect(await store.transactions.get(tx.id)).toMatchObject({
			amountCents: -1234,
			valuation: { rate: '6.17', source: 'manual', origin: ORIGIN }
		});
	});
});

describe('where it shows', () => {
	const withOrigin = paid({}, { origin: ORIGIN });

	it('the full rate line; the short one stays short', () => {
		expect(valuationText(withOrigin)).toContain(`von Hand eingetragen (${LINE})`);
		expect(valuationText(withOrigin, { short: true })).toBe(valuationText(paid(), { short: true }));
	});

	it('the check list names a booking without one, and the export is not held up', () => {
		const without = march([paid()]);
		expect(without.checks.rateOrigin.map((t) => t.id)).toEqual(['tx-a']);
		expect(without.blocked).toBe(false);
		expect(march([withOrigin]).checks.rateOrigin).toEqual([]);
	});

	it('added after an export, that export does not count as changed', async () => {
		const at = '2026-04-02T08:00:00.000Z';
		const record = await exportRecord({ csv: 'head\r\nlines', planned: march([paid()]).lines });
		const later = paid({ updatedAt: '2026-05-01T00:00:00.000Z' }, { origin: ORIGIN });
		expect(
			compareWithRecord({
				record,
				at,
				lines: recordLines(march([later]).lines),
				transactions: [later],
				accounts: [ACCOUNT]
			})
		).toMatchObject({ same: true, differences: [] });
	});

	it('the crypto-ledger file is the same with and without', () => {
		const file = (/** @type {any} */ tx) =>
			cryptoLedger({ accounts: [ACCOUNT], transactions: [tx], now: new Date(0) });
		expect(file(withOrigin)).toEqual(file(paid()));
	});

	it('the Eigenbeleg names it, with the link', () => {
		const doc = (/** @type {any} */ tx) =>
			eigenbelegDocument({
				tx,
				account: ACCOUNT,
				input: { counterparty: '', description: 'Test', reason: 'Nur ein Test' },
				number: 'EB-2026-001',
				issuer: '',
				createdBy: '',
				now: new Date(0),
				books: {}
			});
		expect(doc(withOrigin).crypto?.source).toBe(
			`von Hand eingetragen (${LINE} · https://example.com/abc)`
		);
		expect(doc(paid()).crypto?.source).toBe('von Hand eingetragen');
	});

	it('the statement: each origin a source of its own', async () => {
		const other = paid({ id: 'tx-b' }, { origin: { from: 'other', note: 'W'.repeat(NOTE_MAX) } });
		const books = {
			transactions: [withOrigin, other, paid({ id: 'tx-c' })],
			accounts: [ACCOUNT],
			classifications: {}
		};
		const statement = accountStatement(
			/** @type {any} */ ({
				month: '2026-03',
				accountId: 'acc-a',
				...books,
				receipts: [],
				matches: []
			})
		);
		if (!statement) throw new Error('no statement');
		const { sources } = rateSources(statement.lines);
		expect(sources).toHaveLength(3);
		expect(rateLegend(sources)).toContain(`von Hand gesetzt: ${LINE}`);
		const bytes = await statementPdf(statement, { created: new Date(0) });
		const { text } = await extractText(await getDocumentProxy(new Uint8Array(bytes)), {
			mergePages: true
		});
		const flat = String(text).replace(/\s/g, '');
		expect(flat).toContain(LINE.replace(/\s/g, ''));
		// A word wider than the page is broken, not run off it.
		expect(flat).toContain('W'.repeat(NOTE_MAX));
	});

	it('the statement: more origins than a page holds go on over the next', async () => {
		const many = Array.from({ length: 60 }, (_, i) =>
			paid(
				{ id: `tx-${i}` },
				{ origin: { from: 'other', note: `Beispielquelle ${i} ${'wort '.repeat(36)}`.trim() } }
			)
		);
		const statement = accountStatement(
			/** @type {any} */ ({
				month: '2026-03',
				accountId: 'acc-a',
				transactions: many,
				accounts: [ACCOUNT],
				classifications: {},
				receipts: [],
				matches: []
			})
		);
		if (!statement) throw new Error('no statement');
		const bytes = await statementPdf(statement, { created: new Date(0) });
		const pdf = await getDocumentProxy(new Uint8Array(bytes));
		let text = '';
		for (let n = 1; n <= pdf.numPages; n++) {
			const { items } = await (await pdf.getPage(n)).getTextContent();
			for (const item of /** @type {any[]} */ (items)) {
				if (!item.str?.trim()) continue;
				expect(item.transform[5]).toBeGreaterThan(20);
				text += item.str;
			}
		}
		expect(text.replace(/\s/g, '')).toContain('Beispielquelle59wort');
	});
});
