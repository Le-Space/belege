// The engine against the store's own collection semantics (in memory):
// automatic matches, questions, links kept in step, idempotency, and respect
// for what a person decided.
import { beforeEach, describe, expect, it } from 'vitest';

import { memoryCollection } from '../bank/test-support.js';
import { setSetting } from '../store/settings.js';
import { receipt, tx } from './fixtures.js';
import {
	answerQuestion,
	clearScam,
	confirmMatch,
	rejectPairs,
	setNoReceipt,
	unlinkMatch
} from './actions.js';
import { runMatching } from './engine.js';

/** @type {Record<string, { collection: import('../store/repository.js').Collection, docs: Map<string, any> }>} */
let parts;
/** @type {import('./engine.js').MatchingStore} */
let store;
let puts = 0;

beforeEach(async () => {
	parts = {};
	for (const name of /** @type {const} */ ([
		'transactions',
		'receipts',
		'matches',
		'questions',
		'settings',
		'accounts'
	])) {
		const part = memoryCollection(name);
		const put = part.collection.put;
		part.collection.put = async (r) => {
			puts++;
			return put(r);
		};
		parts[name] = part;
	}
	store = /** @type {any} */ (
		Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v.collection]))
	);
	await setSetting(store.settings, 'matching', { companyNames: ['le space UG'] });
	puts = 0;
});

/** Put a synthetic record through the collection, keeping the fixture's fields (not its id). */
async function add(
	/** @type {'transactions' | 'receipts'} */ name,
	/** @type {Record<string, any>} */ record
) {
	const rest = { ...record };
	delete rest.id;
	return store[name].put(rest);
}

/** A month at a small company, synthetic. */
async function seedMonth() {
	const t = {
		sageAug: await add(
			'transactions',
			tx({
				bookedOn: '2026-08-20',
				amountCents: -747,
				counterparty: 'Abosoft Test GmbH',
				purpose: 'AS2026071501 Abo'
			})
		),
		sageSep: await add(
			'transactions',
			tx({
				bookedOn: '2026-09-17',
				amountCents: -747,
				counterparty: 'Abosoft Test GmbH',
				purpose: 'AS 2026 081301 Abo'
			})
		),
		strom: await add(
			'transactions',
			tx({
				bookedOn: '2026-08-22',
				amountCents: -5259,
				counterparty: 'Stromwerk Test AG',
				purpose: 'Abschlag August'
			})
		),
		fee: await add(
			'transactions',
			tx({
				bookedOn: '2026-08-31',
				amountCents: -1190,
				bookingType: 'Abschluss',
				purpose: 'Abschluss per 31.08.'
			})
		),
		own: await add(
			'transactions',
			tx({
				bookedOn: '2026-08-03',
				amountCents: -50000,
				counterparty: 'le space UG',
				purpose: 'Umbuchung'
			})
		),
		income: await add(
			'transactions',
			tx({
				bookedOn: '2026-09-22',
				amountCents: 143976,
				counterparty: 'Kundin Beispiel AG',
				purpose: 'Rechnung 2026-004',
				bookingType: 'Gutschrift'
			})
		),
		coffee: await add(
			'transactions',
			tx({ bookedOn: '2026-08-12', amountCents: -2242, counterparty: 'Kaffeerösterei Test' })
		)
	};
	const r = {
		sageAug: await add(
			'receipts',
			receipt({
				vendor: 'Abosoft Test GmbH',
				invoice_number: 'AS-2026-081301',
				invoice_date: '2026-08-13',
				due_or_debit_date: '2026-09-17',
				gross: 7.47
			})
		),
		sageJul: await add(
			'receipts',
			receipt({
				document_type: 'direct_debit_notice',
				vendor: 'Abosoft Test GmbH',
				invoice_number: 'AS-2026-071501',
				invoice_date: '2026-07-15',
				due_or_debit_date: '2026-08-20',
				gross: 7.47
			})
		),
		// Amount, vendor and date, but no reference: 70, a question.
		strom: await add(
			'receipts',
			receipt({ vendor: 'Stromwerk Test AG', invoice_date: '2026-08-18', gross: 52.59 })
		),
		ours: await add(
			'receipts',
			receipt(
				{
					vendor: 'le space UG',
					invoice_number: '2026-004',
					invoice_date: '2026-09-10',
					gross: 1439.76
				},
				{ outgoing: true }
			)
		),
		card: await add(
			'receipts',
			receipt({
				vendor: 'Sprachmodell Labs PBC',
				invoice_number: 'SLX-0002',
				invoice_date: '2026-08-05',
				gross: 21.42,
				currency: 'USD',
				payment: 'card'
			})
		),
		reminder: await add(
			'receipts',
			receipt({
				document_type: 'payment_reminder',
				vendor: 'Stromwerk Test AG',
				invoice_date: '2026-08-25',
				gross: 52.59
			})
		),
		unread: await add('receipts', {
			source: 'upload',
			status: 'neu',
			fileName: 'x.pdf',
			extraction: null,
			amountCents: null
		}),
		phish: await add('receipts', {
			source: 'mail',
			status: 'rückfrage',
			authVerdict: 'fail',
			outgoing: false,
			confirmedByUser: false,
			extraction: null
		})
	};
	return { t, r };
}

const open = async () => (await store.questions.list()).filter((q) => q.state === 'open');
const active = async () =>
	(await store.matches.list()).filter((m) => m.state === 'auto' || m.state === 'confirmed');

describe('runMatching', () => {
	it('matches what is sure, asks about the rest, leaves the no-receipt bookings alone', async () => {
		const { t, r } = await seedMonth();
		const result = await runMatching({ store });

		const pairs = (await active()).map((m) => [m.receiptId, m.transactionId, m.state]);
		expect(pairs).toEqual(
			expect.arrayContaining([
				[r.sageAug.id, t.sageSep.id, 'auto'],
				[r.sageJul.id, t.sageAug.id, 'auto'],
				[r.ours.id, t.income.id, 'auto']
			])
		);
		expect(pairs).toHaveLength(3);
		expect(result.sure).toBe(3);

		const questions = await open();
		const byKind = (/** @type {string} */ k) => questions.filter((q) => q.kind === k);
		expect(byKind('unsure-match').map((q) => q.receiptId)).toEqual([r.strom.id]);
		expect(byKind('unsure-match')[0].candidates).toEqual([
			{ transactionId: t.strom.id, score: 70, reasons: ['amount', 'vendor', 'date'] }
		]);
		// The coffee has no receipt; the strom booking is already asked about; the fee needs none.
		expect(byKind('missing-receipt').map((q) => q.transactionId)).toEqual([t.coffee.id]);
		// The transfer to our company has no other side in the books (#29): asked, not covered.
		expect(byKind('transfer-unpaired').map((q) => q.transactionId)).toEqual([t.own.id]);
		expect(byKind('unknown-sender').map((q) => q.receiptId)).toEqual([r.phish.id]);
		expect(result.open).toBe(4);

		// Links in step: the booking knows its receipt, the receipt is "zugeordnet".
		expect((await store.transactions.get(t.sageSep.id))?.receiptId).toBe(r.sageAug.id);
		expect((await store.receipts.get(r.sageAug.id))?.status).toBe('zugeordnet');
		expect((await store.receipts.get(r.strom.id))?.status).toBe('ausgelesen');
		expect((await store.receipts.get(r.card.id))?.status).toBe('ausgelesen');
		expect((await store.receipts.get(r.reminder.id))?.status).toBe('ausgelesen');
		expect((await store.transactions.get(t.fee.id))?.receiptId ?? null).toBeNull();
	});

	it('a receipt that looks like a scam is asked about, not linked; "Ist in Ordnung" lets it link', async () => {
		const t = await add(
			'transactions',
			tx({
				bookedOn: '2026-08-20',
				amountCents: -11900,
				counterparty: 'Wolkenfabrik Hosting GmbH',
				purpose: 'Rechnung WF-2026-081'
			})
		);
		const r = await add(
			'receipts',
			receipt(
				{
					vendor: 'Wolkenfabrik Hosting GmbH',
					gross: 119,
					invoice_date: '2026-08-18',
					invoice_number: 'WF-2026-081'
				},
				// The sender check failed and the sender was not released: a strong sign.
				{ authVerdict: 'fail', confirmedByUser: true, from: 'x <rechnung@wolkenfabrik.example>' }
			)
		);
		// Released by a person, the failed check alone is no sign: linked as usual.
		await runMatching({ store });
		expect((await active()).map((m) => m.receiptId)).toEqual([r.id]);

		const r2 = await add(
			'receipts',
			receipt(
				{
					vendor: 'Wolkenfabrik Hosting GmbH',
					gross: 119,
					invoice_date: '2026-08-18',
					invoice_number: 'WF-2026-082'
				},
				{
					from: 'x <rechnung@gmx.de>',
					subject: 'Letzte Mahnung – sofort zahlen',
					extractionSent: '[LINK pay-now.example]'
				}
			)
		);
		const t2 = await add(
			'transactions',
			tx({
				bookedOn: '2026-08-21',
				amountCents: -11900,
				counterparty: 'Wolkenfabrik Hosting GmbH',
				purpose: 'Rechnung WF-2026-082'
			})
		);
		await runMatching({ store });
		expect((await active()).some((m) => m.receiptId === r2.id)).toBe(false);
		const asked = (await open()).find((q) => q.receiptId === r2.id);
		expect(asked?.kind).toBe('unsure-match');
		expect(asked?.candidates.map((/** @type {any} */ c) => c.transactionId)).toContain(t2.id);

		await clearScam(store, r2.id);
		await runMatching({ store });
		expect((await active()).some((m) => m.receiptId === r2.id)).toBe(true);
		expect(t.id).toBeTruthy();
	});

	it('a crypto payment is linked only to a receipt that names its hash, address or quantity', async () => {
		const HASH = 'ef'.repeat(32);
		const pay = await add(
			'transactions',
			tx({
				source: 'ethereum',
				movement: 'transfer',
				bookedOn: '2026-08-20',
				amountCents: -11900,
				counterparty: 'Wolkenfabrik Hosting GmbH',
				purpose: 'Rechnung WF-2026-090',
				asset: 'USDC',
				quantity: '-137000000',
				decimals: 6,
				txRef: `0x${HASH}`
			})
		);
		const fields = {
			vendor: 'Wolkenfabrik Hosting GmbH',
			gross: 119,
			invoice_date: '2026-08-18',
			invoice_number: 'WF-2026-090'
		};
		// Amount, number, vendor and date fit – but nothing names the payment.
		const plain = await add('receipts', receipt(fields));
		await runMatching({ store });
		expect((await active()).some((m) => m.transactionId === pay.id)).toBe(false);
		// The same invoice naming the transaction hash: linked.
		await store.receipts.put({ ...plain, extractionSent: `Paid with USDC, tx 0x${HASH}` });
		await runMatching({ store });
		expect((await active()).find((m) => m.transactionId === pay.id)?.receiptId).toBe(plain.id);
	});

	it('a link whose receipt is not here yet (another device, still syncing) stays; a deleted one goes', async () => {
		const t = await add('transactions', tx({ bookedOn: '2026-09-02', amountCents: -3999 }));
		const later = await store.matches.put({
			transactionId: t.id,
			receiptId: 'not-synced-yet',
			score: null,
			reasons: ['manual'],
			state: 'confirmed'
		});
		const r = await add('receipts', receipt({ vendor: 'Beispiel GmbH', gross: 1 }));
		const gone = await store.matches.put({
			transactionId: t.id,
			receiptId: r.id,
			score: null,
			reasons: ['manual'],
			state: 'confirmed'
		});
		await store.receipts.softDelete(r.id);
		await runMatching({ store });
		const byId = new Map(
			(await store.matches.list({ includeDeleted: true })).map((m) => [m.id, m])
		);
		expect(byId.get(later.id)?.deleted ?? false).toBe(false);
		expect(byId.get(later.id)?.state).toBe('confirmed');
		expect(byId.get(gone.id)?.deleted).toBe(true);
	});

	it('the same pair linked on two devices at once: one link stays, the same on both', async () => {
		const t = await add('transactions', tx({ bookedOn: '2026-09-02', amountCents: -3999 }));
		const r = await add('receipts', receipt({ vendor: 'Beispiel GmbH', gross: 39.99 }));
		const pair = { transactionId: t.id, receiptId: r.id, score: 100, reasons: ['amount'] };
		// As if each device had run the engine before it saw the other's link.
		const first = await store.matches.put({ ...pair, state: 'auto' });
		const second = await store.matches.put({ ...pair, state: 'auto' });
		await runMatching({ store });
		const active = (await store.matches.list()).filter(
			(m) => m.state === 'auto' || m.state === 'confirmed'
		);
		expect(active.map((m) => m.id)).toEqual([first.id < second.id ? first.id : second.id]);
		// A confirmed link wins over an automatic one, whichever came first.
		const manual = await store.matches.put({ ...pair, state: 'confirmed', reasons: ['manual'] });
		await runMatching({ store });
		const after = (await store.matches.list()).filter(
			(m) => m.state === 'auto' || m.state === 'confirmed'
		);
		expect(after.map((m) => m.id)).toEqual([manual.id]);
		// And then it is settled: nothing more to write.
		expect((await runMatching({ store })).writes).toBe(0);
	});

	it('is idempotent: a second run writes nothing', async () => {
		await seedMonth();
		await runMatching({ store });
		puts = 0;
		const again = await runMatching({ store });
		expect(again.writes).toBe(0);
		expect(puts).toBe(0);
		expect(again.sure).toBe(0);
	});

	it('never overrides a confirmed match or a rejected pair', async () => {
		const { t, r } = await seedMonth();
		await runMatching({ store });
		// The person links the Stromwerk receipt to the coffee booking (why not) …
		await confirmMatch(store, { receiptId: r.strom.id, transactionId: t.coffee.id });
		// … and undoes the automatic Sage match.
		const sage = (await active()).find((m) => m.receiptId === r.sageAug.id);
		await unlinkMatch(store, /** @type {any} */ (sage).id);
		await runMatching({ store });

		const now = await active();
		expect(now.find((m) => m.receiptId === r.strom.id)).toMatchObject({
			transactionId: t.coffee.id,
			state: 'confirmed'
		});
		expect(now.find((m) => m.receiptId === r.sageAug.id)).toBeUndefined();
		expect((await store.transactions.get(t.sageSep.id))?.receiptId).toBeNull();
		expect((await store.receipts.get(r.sageAug.id))?.status).toBe('ausgelesen');
		// Its question about the Stromwerk receipt resolved itself.
		const q = (await store.questions.list()).find(
			(x) => x.kind === 'unsure-match' && x.receiptId === r.strom.id
		);
		expect(q).toMatchObject({ state: 'answered', answer: { choice: 'auto', by: 'engine' } });
		// Idempotent after decisions too.
		puts = 0;
		expect((await runMatching({ store })).writes).toBe(0);
	});

	it('a pair undone and then linked by hand again counts as "Von Hand", not as a confirmed suggestion', async () => {
		const { r } = await seedMonth();
		await runMatching({ store });
		const sage = /** @type {any} */ ((await active()).find((m) => m.receiptId === r.sageAug.id));
		await unlinkMatch(store, sage.id);
		await confirmMatch(store, {
			receiptId: r.sageAug.id,
			transactionId: sage.transactionId,
			score: 40,
			reasons: ['amount', 'manual']
		});
		const again = (await active()).find((m) => m.receiptId === r.sageAug.id);
		expect(again).toMatchObject({ id: sage.id, state: 'confirmed', score: 40 });
		expect(again?.reasons).toContain('manual');
		// Confirming a suggestion without "manual" keeps its reasons and points.
		const strom = /** @type {any} */ (
			(await store.matches.list()).find((m) => m.receiptId === r.strom.id)
		);
		if (strom) {
			await confirmMatch(store, { receiptId: strom.receiptId, transactionId: strom.transactionId });
			const kept = await store.matches.get(strom.id);
			expect(kept?.reasons).toEqual(strom.reasons);
		}
	});

	it('an answered question stays answered; "none of these" reopens only for a new candidate', async () => {
		const { t, r } = await seedMonth();
		await runMatching({ store });
		const q = (await open()).find((x) => x.kind === 'unsure-match');
		await answerQuestion(store, /** @type {any} */ (q).id, { choice: 'none' });
		await runMatching({ store });
		expect((await store.questions.get(/** @type {any} */ (q).id))?.state).toBe('answered');
		// The pair it offered is rejected now.
		expect((await store.matches.list()).find((m) => m.receiptId === r.strom.id)).toMatchObject({
			transactionId: t.strom.id,
			state: 'rejected'
		});
		// A new booking that fits the receipt: the question comes back with it alone.
		const late = await add(
			'transactions',
			tx({ bookedOn: '2026-08-24', amountCents: -5259, counterparty: 'Stromwerk Test AG' })
		);
		await runMatching({ store });
		const back = await store.questions.get(/** @type {any} */ (q).id);
		expect(back?.state).toBe('open');
		expect(back?.candidates.map((/** @type {any} */ c) => c.transactionId)).toEqual([late.id]);
	});

	it('answers: pick a candidate, no receipt needed, confirm a sender, ignore', async () => {
		const { t, r } = await seedMonth();
		await runMatching({ store });
		const qs = await open();
		const unsure = /** @type {any} */ (qs.find((x) => x.kind === 'unsure-match'));
		const missing = /** @type {any} */ (qs.find((x) => x.kind === 'missing-receipt'));
		const sender = /** @type {any} */ (qs.find((x) => x.kind === 'unknown-sender'));

		// As the page sends it: the side the question already names is undefined.
		await answerQuestion(store, unsure.id, {
			choice: 'candidate',
			transactionId: t.strom.id,
			receiptId: undefined
		});
		expect((await store.transactions.get(t.strom.id))?.receiptId).toBe(r.strom.id);
		expect((await store.receipts.get(r.strom.id))?.status).toBe('zugeordnet');

		await answerQuestion(store, missing.id, {
			choice: 'no-receipt',
			reason: 'Bewirtung, Beleg verloren'
		});
		expect((await store.transactions.get(t.coffee.id))?.noReceipt).toMatchObject({
			reason: 'Bewirtung, Beleg verloren'
		});

		await answerQuestion(store, sender.id, { choice: 'confirm-sender' });
		expect(await store.receipts.get(r.phish.id)).toMatchObject({
			confirmedByUser: true,
			status: 'neu'
		});

		// "Ja, Umbuchung" (#29): the other account is not in the books.
		const unpaired = /** @type {any} */ (qs.find((x) => x.kind === 'transfer-unpaired'));
		await answerQuestion(store, unpaired.id, { choice: 'own-transfer' });

		const result = await runMatching({ store });
		expect(result.open).toBe(0);
		const all = await store.questions.list();
		expect(all.every((q) => q.state === 'answered')).toBe(true);
	});

	it('ignoring an unknown sender sets the receipt aside', async () => {
		const { r } = await seedMonth();
		await runMatching({ store });
		const sender = /** @type {any} */ ((await open()).find((x) => x.kind === 'unknown-sender'));
		await answerQuestion(store, sender.id, { choice: 'ignore' });
		expect((await store.receipts.get(r.phish.id))?.status).toBe('ignoriert');
	});

	it('no receipt needed: undoes the booking’s match, and can be taken back', async () => {
		const { t, r } = await seedMonth();
		await runMatching({ store });
		await setNoReceipt(store, t.sageSep.id, 'doppelt gebucht');
		expect((await store.transactions.get(t.sageSep.id))?.receiptId).toBeNull();
		expect((await store.receipts.get(r.sageAug.id))?.status).toBe('ausgelesen');
		await runMatching({ store });
		expect((await active()).find((m) => m.transactionId === t.sageSep.id)).toBeUndefined();
		await setNoReceipt(store, t.sageSep.id, null);
		expect((await store.transactions.get(t.sageSep.id))?.noReceipt).toBeNull();
	});

	it('a confirmed link moves a receipt: its automatic match elsewhere is rejected', async () => {
		const { t, r } = await seedMonth();
		await runMatching({ store });
		await confirmMatch(store, { receiptId: r.sageAug.id, transactionId: t.sageAug.id });
		const mine = (await store.matches.list()).filter((m) => m.receiptId === r.sageAug.id);
		expect(mine.map((m) => [m.transactionId, m.state]).sort()).toEqual(
			[
				[t.sageAug.id, 'confirmed'],
				[t.sageSep.id, 'rejected']
			].sort()
		);
		// Two receipts on one booking now: it shows the first one linked.
		expect((await store.transactions.get(t.sageAug.id))?.receiptId).toBeTruthy();
	});

	it('drops matches whose receipt was deleted', async () => {
		const { t, r } = await seedMonth();
		await runMatching({ store });
		await store.receipts.softDelete(r.ours.id);
		await runMatching({ store });
		expect((await active()).find((m) => m.receiptId === r.ours.id)).toBeUndefined();
		expect((await store.transactions.get(t.income.id))?.receiptId).toBeNull();
	});

	it('rejectPairs is safe to repeat', async () => {
		const { t, r } = await seedMonth();
		await rejectPairs(store, [{ receiptId: r.card.id, transactionId: t.coffee.id }]);
		puts = 0;
		await rejectPairs(store, [{ receiptId: r.card.id, transactionId: t.coffee.id }]);
		expect(puts).toBe(0);
	});

	it('own rules from the settings take a booking out of matching', async () => {
		const { t } = await seedMonth();
		await setSetting(store.settings, 'matching', {
			companyNames: ['le space UG'],
			rules: [{ id: 'k', field: 'counterparty', contains: 'Kaffeerösterei', action: 'private' }]
		});
		await runMatching({ store });
		expect((await open()).find((q) => q.transactionId === t.coffee.id)).toBeUndefined();
	});
});

describe('own transfers the rules cannot pair (#29)', () => {
	/** @param {Record<string, any>} t */
	const transfer = (t) =>
		add('transactions', tx({ purpose: 'Umbuchung', counterparty: 'Konto B', ...t }));

	it('two equal transfers in one window: a question with the candidates, then the rest pairs itself', async () => {
		const out1 = await transfer({
			accountId: 'ACC-GLS',
			bookedOn: '2026-09-17',
			amountCents: -20000
		});
		const out2 = await transfer({
			accountId: 'ACC-GLS',
			bookedOn: '2026-09-19',
			amountCents: -20000
		});
		const in1 = await transfer({
			accountId: 'ACC-REV',
			bookedOn: '2026-09-18',
			amountCents: 20000
		});
		const in2 = await transfer({
			accountId: 'ACC-REV',
			bookedOn: '2026-09-20',
			amountCents: 20000
		});
		await runMatching({ store });
		const qs = await open();
		expect(qs.every((q) => q.kind === 'transfer-candidates')).toBe(true);
		const q = /** @type {any} */ (qs.find((x) => x.transactionId === in1.id));
		expect(q.candidates).toHaveLength(2);
		expect(q.candidates).toEqual(
			expect.arrayContaining([{ transactionId: out1.id }, { transactionId: out2.id }])
		);
		// No guess, and no missing-receipt question beside it.
		expect(qs.some((x) => x.kind === 'missing-receipt')).toBe(false);

		await answerQuestion(store, q.id, { choice: 'candidate', transactionId: out1.id });
		const result = await runMatching({ store });
		// The pair is linked; the other two have only each other left: paired, nothing open.
		expect(result.open).toBe(0);
		expect(await open()).toEqual([]);
		void in2;
	});

	it('"none of these" keeps the pairs apart: the booking needs a receipt again', async () => {
		const out1 = await transfer({
			accountId: 'ACC-GLS',
			bookedOn: '2026-09-17',
			amountCents: -20000
		});
		const out2 = await transfer({
			accountId: 'ACC-GLS',
			bookedOn: '2026-09-19',
			amountCents: -20000
		});
		const in1 = await transfer({
			accountId: 'ACC-REV',
			bookedOn: '2026-09-18',
			amountCents: 20000,
			purpose: 'Eingang',
			counterparty: 'Kundin Test AG'
		});
		await runMatching({ store });
		const q = /** @type {any} */ ((await open()).find((x) => x.transactionId === in1.id));
		expect(q.kind).toBe('transfer-candidates');
		await answerQuestion(store, q.id, { choice: 'none' });
		await runMatching({ store });
		const after = (await open()).filter((x) => x.transactionId === in1.id);
		expect(after.map((x) => x.kind)).toEqual(['missing-receipt']);
		void out1;
		void out2;
	});

	it('inside the grace days the question waits: a counter-booking may still come', async () => {
		await transfer({ accountId: 'ACC-GLS', bookedOn: '2026-09-17', amountCents: -20000 });
		await transfer({ accountId: 'ACC-GLS', bookedOn: '2026-09-19', amountCents: -20000 });
		await transfer({ accountId: 'ACC-REV', bookedOn: '2026-09-18', amountCents: 20000 });
		const result = await runMatching({ store, now: new Date('2026-09-20T12:00:00') });
		expect(result.open).toBe(0);
		expect(result.waiting).toBeGreaterThan(0);
	});

	it('only one side in the books: "Umbuchung vermutet", resolved when the other side arrives', async () => {
		const into = await transfer({
			accountId: 'ACC-REV',
			bookedOn: '2026-09-18',
			amountCents: 20000
		});
		await runMatching({ store });
		const [q] = await open();
		expect(q).toMatchObject({
			kind: 'transfer-unpaired',
			transactionId: into.id,
			sign: 'Umbuchung'
		});

		await transfer({ accountId: 'ACC-GLS', bookedOn: '2026-09-17', amountCents: -20000 });
		const result = await runMatching({ store });
		expect(result.open).toBe(0);
		expect((await store.questions.get(/** @type {any} */ (q).id))?.answer).toMatchObject({
			choice: 'auto'
		});
	});

	it('"Keine Umbuchung": a booking like any other, asked about for its receipt', async () => {
		const into = await transfer({
			accountId: 'ACC-REV',
			bookedOn: '2026-09-18',
			amountCents: 20000
		});
		await runMatching({ store });
		const [q] = await open();
		await answerQuestion(store, /** @type {any} */ (q).id, { choice: 'not-transfer' });
		await runMatching({ store });
		expect((await open()).map((x) => [x.kind, x.transactionId])).toEqual([
			['missing-receipt', into.id]
		]);
	});
});
