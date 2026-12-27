// What an export contained, and the plan compared with it (#1238). Made-up
// books: one exchange account in FIL, made-up amounts and rates; no real data.

import { beforeEach, describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';

import { memoryCollection } from '../bank/test-support.js';
import { defaultDatevSettings } from '../booking/settings.js';
import { realisedResults } from '../holdings/realised.js';
import { transferCosts } from '../holdings/transfers.js';
import { encodeWindows1252 } from './cp1252.js';
import { runMonthExport } from './build.js';
import { planMonth } from './plan.js';
import { compareWithRecord, exportHistory, lastExport, recordLines } from './record.js';

const SETTINGS = defaultDatevSettings();
const EXPORTED = new Date('2026-04-02T08:30:15.123Z');
const LATER = new Date('2026-05-20T09:00:00.000Z');

/** `1.5` FIL → its smallest unit (18 decimals). @param {string} amount */
const fil = (amount) => {
	const neg = amount.startsWith('-');
	const [i, f = ''] = amount.replace(/^-/, '').split('.');
	const v = BigInt(i + f.padEnd(18, '0'));
	return (neg ? -v : v).toString();
};

const ACCOUNTS = [
	{
		id: 'acc-ex',
		kind: 'exchange',
		source: 'kraken',
		name: 'Konto A',
		asset: 'FIL',
		decimals: 18,
		ledgerAccount: '1340'
	}
];

/**
 * A confirmed crypto booking, in the books since before the export.
 *
 * @param {string} id
 * @param {string} amount signed FIL
 * @param {number} cents signed euro value at its day
 * @param {string} at ISO instant
 * @param {Record<string, any>} [more]
 */
const tx = (id, amount, cents, at, more = {}) => ({
	id,
	accountId: 'acc-ex',
	bookedAt: at,
	bookedOn: at.slice(0, 10),
	createdAt: '2026-04-01T00:00:00.000Z',
	asset: 'FIL',
	decimals: 18,
	quantity: fil(amount),
	amountCents: cents,
	currency: 'EUR',
	counterparty: 'Wolkenfabrik Hosting GmbH',
	booking: { account: '4900', taxKey: '', confirmedAt: '2026-04-01T00:00:00Z' },
	...more
});

// 10 FIL for 40,00 in February; 5 of them sold for 35,00 in March: +15,00 under FIFO.
const BUY = tx('tx-buy', '10', 4000, '2026-02-01T10:00:00Z');
const SALE = tx('tx-sale', '-5', -3500, '2026-03-10T10:00:00Z', {
	valuation: { rate: '7', currency: 'EUR', source: 'kraken' }
});

/** @param {any[]} transactions @param {'fifo' | 'average'} [method] */
function march(transactions, method = 'fifo') {
	const books = { transactions, accounts: ACCOUNTS, classifications: {} };
	return {
		plan: planMonth({
			month: '2026-03',
			...books,
			receipts: [],
			matches: [],
			withStatements: false,
			realised: { results: realisedResults(books, { method }), gain: '2660', loss: '2150' }
		}),
		shape: { method, realised: '2660/2150' }
	};
}

/** @type {{ receipts: any, events: import('../store/repository.js').Collection }} */
let store;
const blobs = { get: async () => new Uint8Array() };

beforeEach(() => {
	store = {
		receipts: { get: async () => null, put: async () => null },
		events: memoryCollection('events').collection
	};
});

/** @param {ReturnType<typeof march>} m @param {Date} [at] @param {Record<string, any>} [more] */
const exportIt = (m, at = EXPORTED, more = {}) =>
	runMonthExport({
		store,
		blobs,
		plan: m.plan,
		settings: SETTINGS,
		accounts: ACCOUNTS,
		classifications: {},
		shape: m.shape,
		now: () => at,
		...more
	});

/** The plan against the month's last export. @param {ReturnType<typeof march>} m @param {any[]} transactions */
async function compare(m, transactions) {
	const last = lastExport(await store.events.list(), '2026-03');
	if (!last?.record) throw new Error('no export on record');
	return compareWithRecord({
		record: last.record,
		at: last.at,
		lines: recordLines(m.plan.lines),
		shape: m.shape,
		transactions
	});
}

describe('what an export contained is kept with its event', () => {
	it('the lines with their values, the settings and the digest – no text, no file', async () => {
		const { csv } = await exportIt(march([BUY, SALE]));
		const [event] = await store.events.list();
		expect(event).toMatchObject({ kind: 'export', month: '2026-03', at: EXPORTED.toISOString() });
		const { record } = event;
		expect(record.v).toBe(1);
		expect(record.shape).toMatchObject({ scope: 'all', method: 'fifo', realised: '2660/2150' });
		expect(record.lines).toEqual([
			{
				id: 'tx:tx-sale',
				kind: 'booking',
				date: '2026-03-10',
				amountCents: -3500,
				account: '1340',
				contra: '4900',
				taxKey: '',
				receipt: '',
				rest: expect.stringMatching(/^[0-9a-f]{8}$/),
				tx: 'tx-sale',
				rate: '7'
			},
			{
				id: 'tx:tx-sale/result',
				kind: 'result',
				date: '2026-03-10',
				amountCents: 1500,
				account: '1340',
				contra: '2660',
				taxKey: '',
				receipt: '',
				rest: expect.stringMatching(/^[0-9a-f]{8}$/),
				tx: 'tx-sale'
			}
		]);
		// The digest is the file's, as it lies in the ZIP.
		const bytes = encodeWindows1252(csv);
		const digest = await crypto.subtle.digest('SHA-256', /** @type {BufferSource} */ (bytes));
		expect(record.file).toBe(
			[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
		);
		// Small: neither the Buchungstext nor a name is kept a second time.
		expect(JSON.stringify(record)).not.toContain('Wolkenfabrik');
		expect(JSON.stringify(record)).not.toContain('Kursgewinn');
	});

	it('unchanged books: no difference, and the same file byte for byte', async () => {
		const first = await exportIt(march([BUY, SALE]));
		expect(await compare(march([BUY, SALE]), [BUY, SALE])).toMatchObject({
			same: true,
			differences: [],
			settings: []
		});
		const again = await exportIt(march([BUY, SALE]));
		expect(again.csv).toBe(first.csv);
		expect(again.record.file).toBe(first.record.file);
		// At another moment only the header's time differs: the content's digest stays.
		const later = await exportIt(march([BUY, SALE]), LATER);
		expect(later.record.file).not.toBe(first.record.file);
		expect(later.record.content).toBe(first.record.content);
	});

	it('every export stays: a history, newest first, nothing replaced', async () => {
		await exportIt(march([BUY, SALE]));
		const changed = { ...SALE, amountCents: -3300 };
		await exportIt(march([BUY, changed]), LATER);
		const history = exportHistory(await store.events.list(), '2026-03');
		expect(history.map((h) => h.at)).toEqual([LATER.toISOString(), EXPORTED.toISOString()]);
		expect(history.map((h) => h.record?.lines[0].amountCents)).toEqual([-3300, -3500]);
		expect(exportHistory(await store.events.list(), '2026-02')).toEqual([]);
	});

	it('an export whose record cannot be written is not handed out', async () => {
		store.events = /** @type {any} */ ({
			put: async () => {
				throw new Error('disk full');
			}
		});
		await expect(exportIt(march([BUY, SALE]))).rejects.toThrow(/festgehalten|recorded/);
	});

	it('an export before records were kept is in the history, without lines to compare', async () => {
		await store.events.put({
			kind: 'export',
			at: '2026-04-01T00:00:00.000Z',
			month: '2026-03',
			bookings: 2
		});
		const events = await store.events.list();
		expect(exportHistory(events, '2026-03')).toMatchObject([{ lines: 2, record: null }]);
		expect(lastExport(events, '2026-03')).toBeNull();
	});

	it('only like is compared with like: a crypto package is no record of all bookings', async () => {
		const m = march([BUY, SALE]);
		await exportIt({ ...m, plan: { ...m.plan, scope: 'crypto' } });
		const events = await store.events.list();
		expect(lastExport(events, '2026-03')).toBeNull();
		expect(lastExport(events, '2026-03', { scope: 'crypto' })?.record).toBeTruthy();
	});
});

describe('the plan against the last export', () => {
	it('a booking found later with an earlier date changes the result: 15,00 → 9,00', async () => {
		await exportIt(march([BUY, SALE]));
		// A wallet added in May whose purchase lies in January: 10 FIL for 52,00.
		const earlier = tx('tx-jan', '10', 5200, '2026-01-15T10:00:00Z', {
			createdAt: '2026-05-10T12:00:00.000Z'
		});
		const books = [earlier, BUY, SALE];
		const { differences, same } = await compare(march(books), books);
		expect(same).toBe(false);
		expect(differences).toMatchObject([
			{
				what: 'changed',
				fields: ['amountCents'],
				reason: 'earlier',
				old: { id: 'tx:tx-sale/result', amountCents: 1500 },
				now: { id: 'tx:tx-sale/result', amountCents: 900 }
			}
		]);
	});

	it('another cost method: the result line changes, and the setting is named', async () => {
		// A second purchase at another price, so the two methods differ: FIFO +15,00, average +10,00.
		const second = tx('tx-buy-2', '10', 6000, '2026-03-01T10:00:00Z');
		const books = [BUY, second, SALE];
		await exportIt(march(books, 'fifo'));
		const { differences, settings } = await compare(march(books, 'average'), books);
		expect(settings).toEqual(['method']);
		expect(differences).toMatchObject([
			{
				what: 'changed',
				reason: 'method',
				old: { amountCents: 1500 },
				now: { amountCents: 1000 }
			}
		]);
		// The posting text names the method too: seen, though the text is not kept.
		expect(differences[0].fields).toEqual(['amountCents', 'rest']);
	});

	it('a rate valued again: the booking’s amount changes, and its result with it', async () => {
		await exportIt(march([BUY, SALE]));
		const revalued = {
			...SALE,
			amountCents: -3300,
			valuation: { rate: '6.6', currency: 'EUR', source: 'kraken' }
		};
		const { differences } = await compare(march([BUY, revalued]), [BUY, revalued]);
		expect(differences).toMatchObject([
			{
				what: 'changed',
				fields: ['amountCents'],
				reason: 'rate',
				old: { id: 'tx:tx-sale', amountCents: -3500 },
				now: { amountCents: -3300 }
			},
			{
				what: 'changed',
				reason: 'valuation',
				old: { id: 'tx:tx-sale/result', amountCents: 1500 },
				now: { amountCents: 1300 }
			}
		]);
	});

	it('a booking added to the month and one deleted: a line more, a line gone', async () => {
		const fee = tx('tx-fee', '-1', -700, '2026-03-12T10:00:00Z');
		await exportIt(march([BUY, SALE, fee]));
		const added = tx('tx-new', '2', 1400, '2026-03-20T10:00:00Z', {
			createdAt: '2026-05-10T12:00:00.000Z'
		});
		const books = [BUY, SALE, { ...fee, deleted: true }, added];
		const { differences } = await compare(march(books), books);
		expect(differences.map((d) => [d.what, (d.now ?? d.old)?.id, d.reason])).toEqual([
			['removed', 'tx:tx-fee', 'bookingDeleted'],
			['removed', 'tx:tx-fee/result', 'valuation'],
			['added', 'tx:tx-new', 'bookingAdded']
		]);
	});

	it('another account on a booking: only the accounts differ', async () => {
		await exportIt(march([BUY, SALE]));
		const moved = { ...SALE, booking: { ...SALE.booking, account: '4930' } };
		const { differences } = await compare(march([BUY, moved]), [BUY, moved]);
		expect(differences).toMatchObject([
			{
				what: 'changed',
				fields: ['contra'],
				reason: 'accounts',
				old: { contra: '4900' },
				now: { contra: '4930' }
			}
		]);
	});

	it('only the posting text changed: named as such, without a value', async () => {
		await exportIt(march([BUY, SALE]));
		const renamed = { ...SALE, counterparty: 'Stromwerk Test AG' };
		const { differences } = await compare(march([BUY, renamed]), [BUY, renamed]);
		expect(differences).toMatchObject([
			{ what: 'changed', fields: ['rest'], old: { id: 'tx:tx-sale' } }
		]);
	});

	it('the lines of the balance-sheet date are compared once they are computed', async () => {
		/** @param {number} cents */
		const yearEnd = (cents) => [
			{
				key: 'BL-2026-03-31/1',
				line: {
					amountCents: cents,
					currency: 'EUR',
					account: '1340',
					contra: '4880',
					taxKey: '',
					date: '2026-03-31',
					receiptNumber: 'BL-2026-03-31/1',
					text: 'Abschreibung FIL 31.03.2026 BL Z. 1'
				}
			}
		];
		const m = march([BUY, SALE]);
		await exportIt(m, EXPORTED, { yearEndLines: yearEnd(-800) });
		const last = lastExport(await store.events.list(), '2026-03');
		const base = {
			record: /** @type {any} */ (last?.record),
			at: String(last?.at),
			shape: m.shape,
			transactions: [BUY, SALE]
		};
		// On the page, before the closing rates are asked for: left out on both sides.
		expect(compareWithRecord({ ...base, lines: recordLines(m.plan.lines) }).same).toBe(true);
		// At the download: the write-down is another one now.
		const now = compareWithRecord({
			...base,
			lines: recordLines(m.plan.lines, yearEnd(-1100)),
			yearEnd: true
		});
		expect(now.differences).toMatchObject([
			{
				what: 'changed',
				fields: ['amountCents'],
				reason: 'valuation',
				old: { id: 'ye:BL-2026-03-31/1', kind: 'yearEnd', amountCents: -800 },
				now: { amountCents: -1100 }
			}
		]);
		expect(
			compareWithRecord({
				...base,
				lines: recordLines(m.plan.lines, yearEnd(-800)),
				yearEnd: true
			}).same
		).toBe(true);
	});

	it('the year’s interest on a loan (#1258): its document in the ZIP, its own reason when it changes', async () => {
		/** @param {number} cents */
		const interest = (cents) => [
			{
				key: 'loan:L1:2025-26',
				line: {
					amountCents: cents,
					account: '2114',
					contra: '1665',
					taxKey: '',
					date: '2026-03-31',
					receiptNumber: 'DK-2025-26-1',
					text: 'Zinsen Darlehen Erika Mustermann 2025-26'
				}
			}
		];
		const m = march([BUY, SALE]);
		const path = 'Darlehen/Darlehenskonto_DK-2025-26-1.pdf';
		const { zip } = await exportIt(m, EXPORTED, {
			yearEndLines: interest(3200),
			documents: [{ path, bytes: new Uint8Array([37, 80, 68, 70]) }]
		});
		const files = unzipSync(zip);
		expect([...files[path]]).toEqual([37, 80, 68, 70]);
		const csv = new TextDecoder('windows-1252').decode(
			files['DATEV/EXTF_Buchungsstapel_2026-03.csv']
		);
		expect(csv).toContain('"DK-2025-26-1"');
		const last = lastExport(await store.events.list(), '2026-03');
		// Another payout came into the books: the interest is another one now.
		const now = compareWithRecord({
			record: /** @type {any} */ (last?.record),
			at: String(last?.at),
			shape: m.shape,
			transactions: [BUY, SALE],
			lines: recordLines(m.plan.lines, interest(4100)),
			yearEnd: true
		});
		expect(now.differences).toMatchObject([
			{
				what: 'changed',
				fields: ['amountCents'],
				reason: 'loan',
				old: { id: 'ye:loan:L1:2025-26', kind: 'yearEnd', amountCents: 3200 }
			}
		]);
	});
});

describe('an own crypto transfer exported at its day’s value before, at cost now (#1234)', () => {
	const WALLET = {
		id: 'acc-wallet',
		kind: 'wallet',
		source: 'filecoin',
		name: 'Konto B',
		asset: 'FIL',
		decimals: 18,
		ledgerAccount: '1341'
	};
	const BOTH = [...ACCOUNTS, WALLET];
	const onTransit = { account: '1360', taxKey: '', confirmedAt: '2026-04-01T00:00:00Z' };
	// 10 FIL bought for 40,00 and 10 for 60,00; 5 sent on, worth 90,00 that day.
	const SECOND = tx('tx-buy-2', '10', 6000, '2026-02-10T10:00:00Z');
	const OUT = tx('tx-out', '-5', -9000, '2026-03-10T10:00:00Z', {
		counterparty: '',
		booking: onTransit
	});
	/** The receiving side, valued at `cents`. @param {number} cents */
	const received = (cents) =>
		tx('tx-in', '5', cents, '2026-03-10T10:05:00Z', {
			accountId: 'acc-wallet',
			counterparty: '',
			booking: onTransit
		});
	const classifications = {
		'tx-out': { kind: 'own-transfer', counterBookingId: 'tx-in' },
		'tx-in': { kind: 'own-transfer', counterBookingId: 'tx-out' }
	};

	/**
	 * March, as it was planned before transfers went at cost (`atCost` false) or as now.
	 *
	 * @param {any[]} transactions @param {boolean} atCost @param {'fifo' | 'average'} [method]
	 */
	function planned(transactions, atCost, method = 'fifo') {
		const books = { transactions, accounts: BOTH, classifications };
		return {
			plan: planMonth({
				month: '2026-03',
				...books,
				receipts: [],
				matches: [],
				withStatements: false,
				realised: { results: realisedResults(books, { method }), gain: '2660', loss: '2150' },
				transfers: atCost ? transferCosts(books, { method }) : null
			}),
			shape: { method, realised: '2660/2150' }
		};
	}
	const exported = (/** @type {ReturnType<typeof planned>} */ m) =>
		exportIt(m, EXPORTED, { accounts: BOTH, classifications });
	const shown = (/** @type {import('./record.js').Comparison} */ c) =>
		c.differences.map((d) => [d.what, (d.now ?? d.old)?.id, d.fields, d.reason]);

	it('one line before and now: changed, with its reason – not removed and added', async () => {
		const books = [BUY, SECOND, OUT, received(9000)];
		await exported(planned(books, false));
		const now = planned(books, true);
		const c = await compare(now, books);
		expect(shown(c)).toEqual([['changed', 'tx:tx-out', ['amountCents', 'rest'], 'transferCost']]);
		expect([c.differences[0].old?.amountCents, c.differences[0].now?.amountCents]).toEqual([
			-9000, -2000
		]);
		expect(c.differences[0].now).toMatchObject({ cost: 'fifo', with: 'tx-in' });
	});

	it('two sides valued apart, each on Geldtransit before: one changed, the other in its line now', async () => {
		const books = [BUY, SECOND, OUT, received(9200)];
		const before = await exported(planned(books, false));
		expect(before.record.lines.map((l) => [l.id, l.amountCents, l.contra])).toEqual([
			['tx:tx-in', 9200, '1360'],
			['tx:tx-out', -9000, '1360']
		]);
		const c = await compare(planned(books, true), books);
		expect(shown(c)).toEqual([
			['changed', 'tx:tx-out', ['amountCents', 'contra', 'rest'], 'transferCost'],
			['removed', 'tx:tx-in', [], 'transferCost']
		]);
	});

	it('exported at cost: nothing differs, and a second export is byte for byte the same', async () => {
		const books = [BUY, SECOND, OUT, received(9200)];
		const first = await exported(planned(books, true));
		expect(await compare(planned(books, true), books)).toMatchObject({ same: true });
		const again = await exported(planned(books, true));
		expect(again.csv).toBe(first.csv);
		expect(again.record.file).toBe(first.record.file);
		expect(again.record.lines).toEqual(first.record.lines);
	});

	it('at cost before and now, another method: the cost moves, and the method is the reason', async () => {
		const books = [BUY, SECOND, OUT, received(9000)];
		await exported(planned(books, true));
		const c = await compare(planned(books, true, 'average'), books);
		expect(shown(c)).toEqual([['changed', 'tx:tx-out', ['amountCents', 'rest'], 'method']]);
		expect(c.differences[0].now?.amountCents).toBe(-2500);
	});
});
