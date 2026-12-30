import { describe, expect, it } from 'vitest';

import { memoryCollection } from '../bank/test-support.js';
import { classifyTransaction } from '../matching/classify.js';
import { buildMatchingContext } from '../matching/context.js';
import { planMonth } from '../export/plan.js';
import { movementsOf } from '../holdings/books.js';
import { holdingsSettings } from '../holdings/settings.js';
import { dailySettings, dayView } from '../holdings/daily.js';
import { loanInterest } from '../loans/interest.js';
import { cleanLoanSettings } from '../loans/lenders.js';
import { loanTimeline } from '../loans/timeline.js';
import { createLender } from '../loans/mark.js';
import { getSetting, setSetting } from '../store/settings.js';
import { saveTraveller, saveTrip, tripFigures } from '../travel/records.js';
import { cutoffAt, holdingsAt } from '@le-space/holdings';
import { sampleReceiptPdf } from './receipt-pdf.js';
import { addSample, hasSample, isSample, removeSample, sampleBooks } from './sample.js';

function memoryStore() {
	/** @type {Record<string, any>} */
	const store = {};
	for (const name of [
		'accounts',
		'transactions',
		'receipts',
		'matches',
		'questions',
		'events',
		'settings',
		'travel'
	]) {
		store[name] = memoryCollection(/** @type {any} */ (name)).collection;
	}
	return /** @type {any} */ (store);
}
/**
 * @param {any} store
 * @returns {Promise<{ accounts: Record<string, any>[], transactions: Record<string, any>[], receipts: Record<string, any>[] }>}
 */
const books = async (store) => ({
	accounts: await store.accounts.list(),
	transactions: await store.transactions.list(),
	receipts: await store.receipts.list()
});

describe('sample books (#200, step 3)', () => {
	it('bank, a second account, an exchange and a wallet, in the month before today', async () => {
		const store = memoryStore();
		expect(await addSample(store, '2026-03-15')).toEqual({
			accounts: 5,
			transactions: 18,
			receipts: 3
		});
		const b = await books(store);
		expect(b.accounts.map((a) => a.source).sort()).toEqual([
			'camt',
			'camt',
			'ethereum',
			'kraken',
			'kraken'
		]);
		expect(b.transactions.every((t) => String(t.bookedOn).startsWith('2026-02-'))).toBe(true);
		expect(b.accounts.every((a) => a.ledgerAccount)).toBe(true);
		// A crypto booking carries its quantity and a rate: 0.1 ETH at 2500 is 250 euros.
		const arrival = b.transactions.find((t) => t.sourceId === 'sample-10');
		expect(arrival).toMatchObject({
			amountCents: 250_00,
			asset: 'ETH',
			quantity: '100000000000000000'
		});
		expect(hasSample(b)).toBe(true);
	});

	it('every record is marked, and nothing real-looking is in it', async () => {
		const store = memoryStore();
		await addSample(store, '2026-03-15');
		const b = await books(store);
		for (const r of [
			...b.accounts,
			...b.transactions,
			...b.receipts,
			...(await store.travel.list()),
			...(await getSetting(store.settings, 'loans')).lenders
		])
			expect(isSample(r)).toBe(true);
		// IBANs with check digits 00, an address and hashes of one repeated byte.
		for (const t of b.transactions) {
			if (t.counterpartyIban) expect(t.counterpartyIban).toMatch(/^DE00/);
			if (t.counterpartyAddress) expect(t.counterpartyAddress).toMatch(/^0x(b0){20}$/);
		}
		for (const r of b.receipts) expect(r.excerpt).toMatch(/^BEISPIEL/);
	});

	it('January looks back into December', () => {
		const { accounts } = sampleBooks('2026-01-10');
		expect(accounts[0].incoming[0].date).toBe('2025-12-03');
	});

	it('adding twice adds nothing twice', async () => {
		const store = memoryStore();
		await addSample(store, '2026-03-15');
		await addSample(store, '2026-03-15');
		const b = await books(store);
		expect([b.accounts.length, b.transactions.length, b.receipts.length]).toEqual([5, 18, 3]);
		expect(await store.travel.list()).toHaveLength(2);
		expect((await getSetting(store.settings, 'loans')).lenders).toHaveLength(1);
	});

	it('removing takes out every marked record, its matches and questions, and nothing else', async () => {
		const store = memoryStore();
		const own = await store.transactions.put({ bookedOn: '2026-02-01', amountCents: -100 });
		await addSample(store, '2026-03-15');
		const [sampleTx] = await store.transactions.list({ where: isSample });
		const [sampleReceipt] = await store.receipts.list({ where: isSample });
		await store.matches.put({
			receiptId: sampleReceipt.id,
			transactionId: sampleTx.id,
			state: 'auto'
		});
		await store.questions.put({ kind: 'missing-receipt', transactionId: sampleTx.id });
		const keep = await store.questions.put({ kind: 'missing-receipt', transactionId: own.id });

		expect(await removeSample(store)).toBe(28);
		const b = await books(store);
		expect(hasSample(b)).toBe(false);
		expect(b.transactions.map((t) => t.id)).toEqual([own.id]);
		expect(b.accounts).toEqual([]);
		expect(await store.matches.list()).toEqual([]);
		expect((await store.questions.list()).map((/** @type {any} */ q) => q.id)).toEqual([keep.id]);
	});
});

describe('what the sample books show', () => {
	/** @param {string} today */
	async function open(today) {
		const store = memoryStore();
		await addSample(store, today);
		const b = await books(store);
		const matches = /** @type {any[]} */ ([]);
		const loans = cleanLoanSettings(await getSetting(store.settings, 'loans'));
		// As the app classifies them (session/refresh.js).
		const ctx = await buildMatchingContext({
			accounts: b.accounts,
			transactions: b.transactions,
			settings: null,
			partners: [],
			loans
		});
		/** @type {Record<string, any>} */
		const classifications = {};
		for (const tx of b.transactions) {
			const c = classifyTransaction(tx, ctx);
			if (c) classifications[tx.id] = c;
		}
		return { store, ...b, matches, loans, classifications };
	}

	it('a crypto holding that adds up: bought before it goes out, at its cost, as the source reports it', async () => {
		const b = await open('2026-03-15');
		const { rows, warnings } = holdingsAt({
			movements: movementsOf(b),
			cutoff: cutoffAt({ date: '2026-12-31' })
		});
		expect(warnings).toEqual([]);
		expect(rows).toHaveLength(2);
		for (const a of b.accounts.filter((a) => a.asset === 'ETH')) {
			const units = b.transactions
				.filter((t) => t.accountId === a.id)
				.reduce((n, t) => n + BigInt(t.quantity), 0n);
			expect(Number(units) / 1e18).toBeCloseTo(Number(a.balance), 12);
			expect(a.balanceOn).toBe('2026-02-28');
		}
		const { manualRates } = holdingsSettings(await getSetting(b.store.settings, 'holdings'));
		expect(manualRates['2026-12-31'].ETH.rate).toBe('2600.00');
		// The daily balances have a value on a later day too, without a bridge.
		const day = dayView({
			...b,
			movements: movementsOf(b),
			settings: dailySettings(null),
			date: '2026-03-14',
			timeZone: 'Europe/Berlin'
		});
		expect([day.complete, day.totalCents]).toEqual([true, 573_75]);
	});

	it('in January, a closing rate for the year the bookings are in and for the new one', async () => {
		const b = await open('2027-01-10');
		const { manualRates } = holdingsSettings(await getSetting(b.store.settings, 'holdings'));
		expect(Object.keys(manualRates).sort()).toEqual(['2026-12-31', '2027-12-31']);
	});

	it('a loan paid out, partly paid back with interest, and the interest of the year', async () => {
		const { transactions, classifications, loans } = await open('2026-03-15');
		const [lender] = loans.lenders;
		const year = { from: '2026-01-01', to: '2026-12-31' };
		const account = loanTimeline({
			transactions,
			classifications,
			lenderId: lender.id,
			opening: null,
			...year
		});
		expect(account).toMatchObject({
			paidOutCents: 10_000_00,
			repaidCents: 1000_00,
			interestPaidCents: 25_00,
			closingCents: 9000_00
		});
		const interest = loanInterest({
			transactions,
			classifications,
			lender,
			defaultPercent: null,
			...year
		});
		expect(JSON.stringify(interest)).not.toContain('NaN');
		expect(interest.lines.length).toBeGreaterThan(0);
	});

	it('a trip with nothing missing: meal allowance, mileage and a hotel bill', async () => {
		const { store, receipts } = await open('2026-03-15');
		const [trip] = await store.travel.list({ where: (/** @type {any} */ r) => r.kind === 'trip' });
		expect((await saveTrip(store, trip)).problems).toEqual([]);
		const figures = tripFigures(trip, [trip]);
		// Two days of coming and going at 14 euros, 240 km at 30 cents.
		expect([figures.allowanceCents, figures.mileageCents]).toEqual([28_00, 72_00]);
		expect(receipts.filter((r) => r.travel?.tripId === trip.id).map((r) => r.amountCents)).toEqual([
			107_00
		]);
	});

	it('the receipts have a PDF each, in the language of the books', async () => {
		for (const lang of ['de', 'en']) {
			const store = memoryStore();
			/** @type {Uint8Array[]} */
			const files = [];
			const blobs = {
				/** @param {Uint8Array} bytes */
				put: async (bytes) => `cid-${files.push(bytes)}`
			};
			await addSample(store, '2026-03-15', lang, blobs);
			const { receipts } = await books(store);
			expect(receipts.map((r) => r.fileCid).sort()).toEqual(['cid-1', 'cid-2', 'cid-3']);
			for (const r of receipts) {
				expect(r).toMatchObject({ mime: 'application/pdf', sha256: expect.any(String) });
			}
			for (const f of files) expect(new TextDecoder('latin1').decode(f)).toMatch(/^%PDF-/);
		}
		// The same receipt is the same file.
		const [r] = sampleBooks('2026-03-15').receipts;
		expect(await sampleReceiptPdf(r)).toEqual(await sampleReceiptPdf(r));
	});

	it('beside sample data no month with a real booking is exported, whichever month it is', async () => {
		const b = await open('2026-03-15');
		const real = {
			id: 'real',
			accountId: b.accounts[0].id,
			bookedOn: '2026-12-05',
			amountCents: -10_00,
			currency: 'EUR'
		};
		const plan = (/** @type {string} */ month, /** @type {any[]} */ transactions) =>
			planMonth({ month, ...b, transactions });
		expect(plan('2026-02', b.transactions).sample).toBe('all');
		// The year's last month carries the loan's interest and the holdings: not with the sample's.
		const december = plan('2026-12', [...b.transactions, real]);
		expect([december.sample, december.blocked]).toEqual(['mixed', true]);
		expect(plan('2026-12', [real]).sample).toBe('none');
	});
});

describe('removing leaves nothing of the sample, and everything of a person’s own', () => {
	it('a lender, a rate and a real booking or receipt put on the sample stay, off it', async () => {
		const store = memoryStore();
		const own = await createLender(store, 'Darlehensgeberin Test');
		await setSetting(store.settings, 'holdings', {
			timeZone: 'Europe/Berlin',
			manualRates: { '2026-12-31': { ETH: { rate: '1', reason: 'mine' } } }
		});
		await addSample(store, '2026-03-15');
		const lenders = (await getSetting(store.settings, 'loans')).lenders;
		const sampleLender = lenders.find(isSample).id;
		const [trip] = await store.travel.list({ where: (/** @type {any} */ r) => r.kind === 'trip' });
		const tx = await store.transactions.put({
			bookedOn: '2026-02-01',
			amountCents: 100,
			loan: { lenderId: sampleLender }
		});
		const receipt = await store.receipts.put({ travel: { tripId: trip.id, paidBy: 'private' } });

		await removeSample(store);
		expect(
			(await getSetting(store.settings, 'loans')).lenders.map((/** @type {any} */ l) => l.id)
		).toEqual([own]);
		// The rate set by hand was never replaced.
		expect((await getSetting(store.settings, 'holdings')).manualRates).toEqual({
			'2026-12-31': { ETH: { rate: '1', reason: 'mine' } }
		});
		expect((await store.transactions.get(tx.id)).loan).toBeNull();
		expect((await store.receipts.get(receipt.id)).travel).toBeNull();
		expect(await store.travel.list()).toEqual([]);
	});

	it('the closing rate goes, and an edited lender, traveller and trip too', async () => {
		const store = memoryStore();
		await addSample(store, '2026-03-15');
		const travel = await store.travel.list();
		const trip = travel.find((/** @type {any} */ r) => r.kind === 'trip');
		const traveller = travel.find((/** @type {any} */ r) => r.kind === 'traveller');
		await saveTrip(store, { ...trip, destination: 'Teststadt', sample: undefined });
		await saveTraveller(store, { ...traveller, name: 'Test', sample: undefined });
		await removeSample(store);
		expect(await store.travel.list()).toEqual([]);
		expect((await getSetting(store.settings, 'loans')).lenders).toEqual([]);
		expect((await getSetting(store.settings, 'holdings')).manualRates).toEqual({});
	});

	it('what was made from sample data goes with it: an Eigenbeleg, an outlay, a statement and its booking', async () => {
		const store = memoryStore();
		await addSample(store, '2026-03-15');
		const [tx] = await store.transactions.list();
		const [receipt] = await store.receipts.list();
		const [traveller] = await store.travel.list({
			where: (/** @type {any} */ r) => r.kind === 'traveller'
		});
		await store.receipts.put({ source: 'eigenbeleg', sourceRef: `eigenbeleg:${tx.id}` });
		await store.transactions.put({ amountCents: -1, outlay: { receiptId: receipt.id } });
		const paper = await store.receipts.put({ sourceRef: 'travel-statement:RK-2026-001' });
		const statement = await store.travel.put({
			kind: 'statement',
			travellerId: traveller.id,
			receiptId: paper.id
		});
		await store.transactions.put({ amountCents: -1, travelLine: { statementId: statement.id } });
		await removeSample(store);
		const left = await books(store);
		expect([left.transactions, left.receipts, await store.travel.list()]).toEqual([[], [], []]);
	});

	it('a sample traveller with a trip of the person’s own stays, as theirs', async () => {
		const store = memoryStore();
		await addSample(store, '2026-03-15');
		const [traveller] = await store.travel.list({
			where: (/** @type {any} */ r) => r.kind === 'traveller'
		});
		const { trip } = await saveTrip(store, { travellerId: traveller.id, destination: 'Teststadt' });
		await removeSample(store);
		const left = await store.travel.list();
		expect(left.map((/** @type {any} */ r) => r.id).sort()).toEqual([traveller.id, trip.id].sort());
		expect(left.some(isSample)).toBe(false);
	});

	it('a person’s own lender of the sample’s name is left alone', async () => {
		const store = memoryStore();
		const own = await createLender(store, 'Erika Mustermann');
		await addSample(store, '2026-03-15');
		await removeSample(store);
		expect((await getSetting(store.settings, 'loans')).lenders).toMatchObject([{ id: own }]);
	});
});

describe('the sample books in English', () => {
	it('say nothing in German that a person reads – the bank’s booking codes aside', () => {
		const books = sampleBooks('2026-11-04', 'en');
		const read = JSON.stringify({
			accounts: books.accounts.map((a) => ({
				name: a.input.name,
				incoming: a.incoming.map(({ counterpartyName, purpose }) => ({ counterpartyName, purpose }))
			})),
			loan: books.lender.name,
			closing: books.closing,
			trip: books.travel,
			receipts: books.receipts.map((r) => ({
				fileName: r.fileName,
				excerpt: r.excerpt,
				summary: r.extraction?.summary
			}))
		});
		for (const word of [
			'Beispiel',
			'Rechnung',
			'Bestellung',
			'Umbuchung',
			'Kontoführung',
			'Auszahlung',
			'Netzwerkgebühr',
			'Abschlag',
			'Darlehen',
			'Einzahlung',
			'Büro',
			'Übernachtung',
			'netto',
			'brutto'
		]) {
			expect(read, word).not.toContain(word);
		}
		// The German default is unchanged.
		expect(JSON.stringify(sampleBooks('2026-11-04'))).toContain('Kontoführung');
	});
});
