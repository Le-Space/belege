import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryBlockstore } from 'blockstore-core/memory';
import { memoryCollection } from '../bank/test-support.js';
import { createBlobStore } from '../receipts/blob-store.js';
import { runMatching } from '../matching/engine.js';
import { restoreReceipt, setAsideReceipt, unlinkMatch } from '../matching/actions.js';
import { cancellationOf, cancellationsOf } from '../receipts/cancelled.js';
import { receiptFacts } from '../matching/score.js';
import { vatCase } from '../vat/vat-kind.js';
import { CII_XRECHNUNG, UBL_INVOICE } from '../receipts/einvoice.fixtures.js';
import {
	centsOf,
	extractionOf,
	paymentPlan,
	receiptFieldsOf,
	sourceRefOf,
	syncIssuedInvoices
} from './issued.js';

const PDF = (/** @type {string} */ n) => new TextEncoder().encode(`%PDF-1.4\n% ${n}\n%%EOF\n`);
const b64 = (/** @type {Uint8Array} */ bytes) => btoa(String.fromCharCode(...bytes));
const hex = async (/** @type {Uint8Array} */ bytes) =>
	Array.from(
		new Uint8Array(await crypto.subtle.digest('SHA-256', /** @type {BufferSource} */ (bytes))),
		(b) => b.toString(16).padStart(2, '0')
	).join('');

/** @returns {import('./issued.js').IssuedInvoice} */
const invoice = (over = {}) => ({
	documentId: 'doc-4',
	number: 'RE-2026-0004',
	state: 'issued',
	issuedOn: '2026-09-01',
	dueOn: '2026-09-15',
	customer: { name: 'Beispiel Kunde GmbH' },
	total: { value: '119.00', currency: 'EUR' },
	paid: { value: '0.00', currency: 'EUR' },
	payments: [],
	...over
});

const XML = new TextEncoder().encode(CII_XRECHNUNG);

/**
 * The invoicing app as strict as the spec: scopes, cancelled invoices,
 * currency, a PDF only over a direct connection, and since 0.4.0 an
 * XRechnung inline while it fits the relay (`options.xmlInline`).
 */
function fakeApp({ direct = true, scopes = true, xmlInline = true } = {}) {
	const options = { xmlInline };
	/** @type {Map<string, any>} */
	const docs = new Map();
	/** @type {any[]} */
	const calls = [];
	const consumer = {
		addProvider: async () => ({ reachable: true }),
		/** @param {string} _peer @param {string} ext @param {string} cmd @param {any} args */
		async call(_peer, ext, cmd, args) {
			calls.push({ ext, cmd, args });
			if (!scopes && cmd !== 'help') throw Object.assign(new Error(cmd), { code: 'SCOPE_MISSING' });
			if (cmd === 'list-issued') {
				return { invoices: [...docs.values()].map((d) => structuredClone(d.inv)), next: null };
			}
			const d = docs.get(args.documentId);
			if (!d) throw Object.assign(new Error('documentId'), { code: 'INVALID_ARGUMENTS' });
			if (cmd === 'get-pdf') {
				return {
					mime: 'application/pdf',
					sha256: await hex(d.pdf),
					...(direct ? { base64: b64(d.pdf) } : {})
				};
			}
			if (cmd === 'get-xml') {
				if (!d.xml) throw Object.assign(new Error('no XRechnung'), { code: 'INVALID_ARGUMENTS' });
				return {
					mime: 'application/xml',
					sha256: d.xmlSha256 ?? (await hex(d.xml)),
					...(options.xmlInline ? { base64: b64(d.xml) } : {})
				};
			}
			if (cmd === 'record-payment') {
				if (d.inv.state === 'cancelled')
					throw Object.assign(new Error('x'), { code: 'INVALID_ARGUMENTS' });
				const others = d.inv.payments.filter(
					(/** @type {any} */ p) => p.reference.id !== args.reference.id
				);
				if (args.paidOn !== null) {
					if (args.amount.currency !== d.inv.total.currency) {
						throw Object.assign(new Error('currency'), { code: 'INVALID_ARGUMENTS' });
					}
					others.push({ paidOn: args.paidOn, amount: args.amount, reference: args.reference });
				}
				d.inv.payments = others;
				const paid = others.reduce(
					(/** @type {number} */ s, /** @type {any} */ p) =>
						s + /** @type {number} */ (centsOf(p.amount.value)),
					0
				);
				const total = /** @type {number} */ (centsOf(d.inv.total.value));
				d.inv.paid = { value: (paid / 100).toFixed(2), currency: 'EUR' };
				return {
					documentId: args.documentId,
					state:
						paid === 0
							? 'open'
							: paid < total
								? 'partially-paid'
								: paid === total
									? 'paid'
									: 'overpaid'
				};
			}
			throw Object.assign(new Error(cmd), { code: 'UNKNOWN_COMMAND' });
		}
	};
	return {
		consumer,
		calls,
		options,
		/**
		 * @param {import('./issued.js').IssuedInvoice} inv
		 * @param {{ xml?: Uint8Array, xmlSha256?: string }} [files] an XRechnung, and the hash the app states for it
		 */
		add: (inv, files = {}) => docs.set(inv.documentId, { inv, pdf: PDF(inv.number), ...files }),
		/** @param {string} id */
		get: (id) => docs.get(id).inv
	};
}

/** @type {any} */
let store;
/** @type {import('../receipts/blob-store.js').BlobStore} */
let blobs;
const paired = { peerId: 'app-peer', addrs: ['/memory/app'], pairedAt: '2026-09-01T00:00:00Z' };

beforeEach(async () => {
	store = {};
	for (const name of [
		'transactions',
		'receipts',
		'matches',
		'questions',
		'settings',
		'accounts',
		'events'
	]) {
		store[name] = memoryCollection(/** @type {any} */ (name)).collection;
	}
	blobs = await createBlobStore({
		blockstore: new MemoryBlockstore(),
		key: crypto.getRandomValues(new Uint8Array(32))
	});
});

/** An incoming payment on a made-up account. */
async function incoming(over = {}) {
	const account = await store.accounts.put({
		source: 'hibiscus',
		name: 'Konto A',
		currency: 'EUR'
	});
	return store.transactions.put({
		accountId: account.id,
		source: 'hibiscus',
		bookedOn: '2026-09-12',
		amountCents: 11900,
		currency: 'EUR',
		counterparty: 'Beispiel Kunde GmbH',
		purpose: 'Rechnung RE-2026-0004',
		...over
	});
}

const sync = (/** @type {any} */ app) =>
	syncIssuedInvoices({
		consumer: app.consumer,
		app: paired,
		store,
		blobs,
		match: () => runMatching({ store, now: new Date('2026-09-20T12:00:00Z') })
	});

describe('amounts and receipts of issued invoices', () => {
	it('decimal strings as cents, without floats', () => {
		expect(centsOf('119.00')).toBe(11900);
		expect(centsOf('0.1')).toBe(10);
		expect(centsOf('7')).toBe(700);
		expect(centsOf('-2.5')).toBe(-250);
		expect(centsOf('1.005')).toBeNull();
		expect(centsOf('abc')).toBeNull();
	});

	it('an issued invoice is ours, due when the app says, and names its customer', () => {
		const fields = receiptFieldsOf(invoice());
		expect(fields).toMatchObject({
			ownInvoice: true,
			invoiceNumber: 'RE-2026-0004',
			amountCents: 11900,
			dueOn: '2026-09-15',
			customer: 'Beispiel Kunde GmbH'
		});
		const facts = receiptFacts({ id: 'r', ...fields });
		expect(facts).toMatchObject({
			ours: true,
			direction: 'income',
			customer: 'Beispiel Kunde GmbH'
		});
	});
});

describe('the VAT of an issued invoice (#195)', () => {
	const inv = /** @type {any} */ ({
		documentId: 'd1',
		number: 'RE-2026-007',
		state: 'issued',
		issuedOn: '2026-09-01',
		customer: { name: 'Kundin Beispiel UG' },
		total: { value: '1190.00', currency: 'EUR' }
	});
	it('per rate where the app says it, none charged as an empty list, unsaid as absent', () => {
		expect(
			extractionOf({
				...inv,
				net: { value: '1000.00', currency: 'EUR' },
				vat: [{ rate: '19', amount: { value: '190.00', currency: 'EUR' } }]
			})
		).toMatchObject({ net: 1000, vat: [{ rate: 19, amount: 190 }], gross: 1190 });
		expect(extractionOf({ ...inv, vat: [] }).vat).toEqual([]);
		expect('vat' in extractionOf(inv)).toBe(false);
		// A line without a rate is not a 0 % line: it is left out.
		expect(
			extractionOf({
				...inv,
				vat: [
					{ rate: '', amount: { value: '19.00', currency: 'EUR' } },
					{ amount: { value: '7.00', currency: 'EUR' } },
					{ rate: '0', amount: { value: '0.00', currency: 'EUR' } }
				]
			}).vat
		).toEqual([{ rate: 0, amount: 0 }]);
	});

	it('invoice 0.3.0: the category of each line and the customer’s VAT ID, for the VAT cases (#354)', () => {
		const rc = extractionOf({
			...inv,
			customer: { name: 'Kunde Beispiel GmbH', vatId: 'atu 000 000 00' },
			total: { value: '1000.00', currency: 'EUR' },
			net: { value: '1000.00', currency: 'EUR' },
			vat: [{ rate: '0', category: 'AE', amount: { value: '0.00', currency: 'EUR' } }]
		});
		expect(rc).toMatchObject({
			customer_vat_id: 'ATU00000000',
			customer_country: 'AT',
			vat: [{ rate: 0, amount: 0, category: 'reverse_charge' }]
		});
		// Sorted as a §13b service to a business in another EU country: for the ZM.
		expect(
			vatCase({ id: 'R', ownInvoice: true, amountCents: 100000, extraction: rc }, true)
		).toMatchObject({
			kind: 'intraEu',
			vatId: 'ATU00000000',
			netCents: 100000
		});
		// A small business: E, at 0 – no VAT, and why.
		expect(
			extractionOf({
				...inv,
				vat: [{ rate: '0', category: 'E', amount: { value: '0.00', currency: 'EUR' } }]
			}).vat
		).toEqual([{ rate: 0, amount: 0, category: 'exempt' }]);
		// A VAT ID that is none is not taken.
		expect(
			'customer_vat_id' in extractionOf({ ...inv, customer: { name: 'X', vatId: 'keine' } })
		).toBe(false);
	});
});

describe('what the app is told', () => {
	const tx = { id: 'tx-1', bookedOn: '2026-09-12', amountCents: 11900, currency: 'EUR' };

	it('a new link is recorded; the same again is not; a gone one is removed', () => {
		expect(paymentPlan(invoice(), [{ tx, shared: false }]).record).toEqual([
			{
				paidOn: '2026-09-12',
				amount: { value: '119', currency: 'EUR' },
				reference: { system: 'belege', id: 'tx-1' }
			}
		]);
		const reported = invoice({
			payments: [
				{
					paidOn: '2026-09-12',
					amount: { value: '119.00', currency: 'EUR' },
					reference: { system: 'belege', id: 'tx-1' }
				},
				{
					paidOn: '2026-09-02',
					amount: { value: '5.00', currency: 'EUR' },
					reference: { system: 'other', id: 'x' }
				}
			]
		});
		expect(paymentPlan(reported, [{ tx, shared: false }])).toEqual({ record: [], remove: [] });
		// Only Belege's own references are Belege's to take back.
		expect(paymentPlan(reported, [])).toEqual({ record: [], remove: ['tx-1'] });
	});

	it('an outgoing booking, another currency or a transfer for several invoices', () => {
		expect(
			paymentPlan(invoice(), [{ tx: { ...tx, amountCents: -11900 }, shared: false }]).record
		).toEqual([]);
		expect(
			paymentPlan(invoice(), [{ tx: { ...tx, currency: 'USD' }, shared: false }]).record
		).toEqual([]);
		const big = { ...tx, amountCents: 30000 };
		expect(paymentPlan(invoice(), [{ tx: big, shared: true }]).record[0].amount.value).toBe('119');
		expect(paymentPlan(invoice(), [{ tx: big, shared: false }]).record[0].amount.value).toBe('300');
	});
});

describe('Rechnungen abgleichen', () => {
	it('the invoice comes in, the matching links its payment, the app learns it is paid', async () => {
		const app = fakeApp();
		app.add(invoice());
		const tx = await incoming();
		const first = await sync(app);
		expect(first).toMatchObject({ invoices: 1, added: 1, reported: 1, paid: 1 });
		const receipts = await store.receipts.list();
		expect(receipts).toHaveLength(1);
		expect(receipts[0]).toMatchObject({ source: 'invoice-app', sourceRef: sourceRefOf('doc-4') });
		expect(app.get('doc-4').payments).toEqual([
			{
				paidOn: '2026-09-12',
				amount: { value: '119', currency: 'EUR' },
				reference: { system: 'belege', id: tx.id }
			}
		]);
		// What goes to the app: never the purpose, the payer or an account.
		const sent = JSON.stringify(app.calls.filter((c) => c.cmd === 'record-payment'));
		expect(sent).not.toMatch(/Beispiel Kunde|RE-2026-0004|Konto|purpose/);

		// Again: nothing new, nothing sent twice.
		expect(await sync(app)).toMatchObject({ added: 0, reported: 0, removed: 0, paid: 1 });

		// The person unlinks it: the app hears that too.
		const match = (await store.matches.list()).find(
			(/** @type {any} */ m) => m.state !== 'rejected'
		);
		await unlinkMatch(store, match.id);
		expect(await sync(app)).toMatchObject({ removed: 1, paid: 0 });
		expect(app.get('doc-4').payments).toEqual([]);
	});

	it('a PDF only over a direct connection: that invoice comes next time', async () => {
		const app = fakeApp({ direct: false });
		app.add(invoice());
		expect(await sync(app)).toMatchObject({ invoices: 1, added: 0, pdfLater: 1 });
		expect(await store.receipts.list()).toHaveLength(0);
	});

	it('an XRechnung comes beside its PDF, as the original (invoice 0.4.0)', async () => {
		const app = fakeApp();
		app.add(invoice({ formats: ['pdf', 'xrechnung'] }), { xml: XML });
		expect(await sync(app)).toMatchObject({ added: 1, xml: 1, xmlLater: 0 });
		const [receipt] = await store.receipts.list();
		// The PDF stays the file every preview opens; the XML lies beside it.
		expect(receipt).toMatchObject({ mime: 'application/pdf', status: 'ausgelesen' });
		expect(await blobs.get(receipt.xmlCid)).toEqual(XML);
		expect(new TextDecoder().decode(await blobs.get(receipt.fileCid))).toMatch(/^%PDF-/);
		// Taken: not asked again.
		await sync(app);
		expect(app.calls.filter((c) => c.cmd === 'get-xml')).toHaveLength(1);
	});

	it('an app before 0.4.0 names no formats and is not asked for XML', async () => {
		const app = fakeApp();
		app.add(invoice(), { xml: XML });
		expect(await sync(app)).toMatchObject({ added: 1, xml: 0, xmlLater: 0 });
		expect(app.calls.some((c) => c.cmd === 'get-xml')).toBe(false);
		expect((await store.receipts.list())[0].xmlCid).toBeUndefined();
	});

	it('an XRechnung too large for the relay comes at a later sync, onto the receipt taken over', async () => {
		const app = fakeApp({ xmlInline: false });
		app.add(invoice({ formats: ['pdf', 'xrechnung'] }), { xml: XML });
		expect(await sync(app)).toMatchObject({ added: 1, xml: 0, xmlLater: 1 });
		const [before] = await store.receipts.list();
		expect(before.xmlCid).toBeUndefined();

		app.options.xmlInline = true;
		expect(await sync(app)).toMatchObject({ added: 0, xml: 1, xmlLater: 0 });
		const [after] = await store.receipts.list();
		expect(await blobs.get(after.xmlCid)).toEqual(XML);
		// Nothing else of the receipt changes.
		expect({ ...after, xmlCid: undefined, updatedAt: undefined }).toEqual({
			...before,
			xmlCid: undefined,
			updatedAt: undefined
		});
	});

	it('refuses an XRechnung that is not what the app states, or no CII e-invoice', async () => {
		const wrongHash = fakeApp();
		wrongHash.add(invoice({ formats: ['pdf', 'xrechnung'] }), {
			xml: XML,
			xmlSha256: '0'.repeat(64)
		});
		await expect(sync(wrongHash)).rejects.toThrow(/XRechnung der Rechnung RE-2026-0004/);
		// Nothing half taken over: the next sync tries the whole invoice again.
		expect(await store.receipts.list()).toHaveLength(0);

		const ubl = fakeApp();
		ubl.add(invoice({ formats: ['pdf', 'xrechnung'] }), {
			xml: new TextEncoder().encode(UBL_INVOICE)
		});
		await expect(sync(ubl)).rejects.toThrow(/XRechnung der Rechnung/);
		expect(await store.receipts.list()).toHaveLength(0);
	});

	it('a known invoice whose XRechnung keeps failing does not stop the sync', async () => {
		// Taken over while the app sent no XML; then the app offers one it gets wrong.
		const app = fakeApp();
		app.add(invoice({ formats: ['pdf'] }));
		expect(await sync(app)).toMatchObject({ added: 1 });
		app.add(invoice({ formats: ['pdf', 'xrechnung'] }), { xml: XML, xmlSha256: '0'.repeat(64) });
		app.add(invoice({ documentId: 'doc-5', number: 'RE-2026-0005', formats: ['pdf'] }));
		const tx = await incoming();
		// No throw: the second invoice comes in, the matching runs, the app hears of the payment.
		const result = await sync(app);
		expect(result).toMatchObject({ added: 1, xml: 0, xmlLater: 0, xmlRefused: 1, reported: 1 });
		expect(await store.receipts.list()).toHaveLength(2);
		expect(app.get('doc-4').payments).toHaveLength(1);
		expect(app.get('doc-4').payments[0].reference.id).toBe(tx.id);
		// Asked again next time, still without the receipt's XML.
		expect((await sync(app)).xmlRefused).toBe(1);
		expect((await store.receipts.list()).every((/** @type {any} */ r) => !r.xmlCid)).toBe(true);
	});

	it('a pairing from before 0.2.0 says to pair again', async () => {
		const app = fakeApp({ scopes: false });
		await expect(sync(app)).rejects.toThrow(/neu koppeln/);
	});
});

describe('an invoice asked for afterwards (#1179)', () => {
	it('comes back linked to its booking, in place of the Eigenbeleg, and nothing more is reported', async () => {
		const app = fakeApp();
		// A made-up crypto income nothing in the purpose ties to an invoice.
		const tx = await incoming({
			amountCents: 123400,
			counterparty: '',
			purpose: '',
			invoiceRequest: { documentId: 'doc-9', requestedAt: '2026-11-02T09:00:00Z' },
			incomeKind: 'service'
		});
		const eigenbeleg = await store.receipts.put({ source: 'eigenbeleg', status: 'ausgelesen' });
		await store.matches.put({
			transactionId: tx.id,
			receiptId: eigenbeleg.id,
			state: 'confirmed',
			reasons: ['manual', 'eigenbeleg']
		});
		// Issued in the app from Belege's proposal: paid already, under the booking's id.
		const payment = {
			paidOn: '2026-09-12',
			amount: { value: '1234.00', currency: 'EUR' },
			reference: { system: 'belege', id: tx.id }
		};
		app.add(
			invoice({
				documentId: 'doc-9',
				number: 'RE-2026-0009',
				issuedOn: '2026-11-02',
				dueOn: undefined,
				customer: { name: 'Beispiel Kunde GmbH' },
				total: { value: '1234.00', currency: 'EUR' },
				paid: { value: '1234.00', currency: 'EUR' },
				payments: [payment]
			})
		);

		const result = await sync(app);
		expect(result).toMatchObject({ added: 1, requested: 1, reported: 0, removed: 0, paid: 1 });
		const receipt = (await store.receipts.list()).find(
			(/** @type {any} */ r) => r.source === 'invoice-app'
		);
		const active = (await store.matches.list()).filter(
			(/** @type {any} */ m) => m.state !== 'rejected'
		);
		expect(active.map((/** @type {any} */ m) => [m.transactionId, m.receiptId])).toEqual([
			[tx.id, receipt.id]
		]);
		expect(active[0].reasons).toEqual(['manual', 'invoice-afterwards']);
		// The Eigenbeleg stays stored, unlinked.
		expect(await store.receipts.get(eigenbeleg.id)).toBeTruthy();
		expect(app.get('doc-9').payments).toEqual([payment]);

		// Again: already linked, nothing to do.
		expect(await sync(app)).toMatchObject({ added: 0, requested: 0, reported: 0 });
	});

	it('leaves a booking the person linked to a receipt of its own since', async () => {
		const app = fakeApp();
		const tx = await incoming({
			invoiceRequest: { documentId: 'doc-9', requestedAt: '2026-11-02T09:00:00Z' }
		});
		const upload = await store.receipts.put({ source: 'upload', status: 'ausgelesen' });
		await store.matches.put({
			transactionId: tx.id,
			receiptId: upload.id,
			state: 'confirmed',
			reasons: ['manual']
		});
		app.add(invoice({ documentId: 'doc-9', number: 'RE-2026-0009', customer: { name: 'X' } }));
		expect(await sync(app)).toMatchObject({ requested: 0 });
		const forTx = (await store.matches.list()).filter(
			(/** @type {any} */ m) => m.transactionId === tx.id && m.state !== 'rejected'
		);
		expect(forTx.map((/** @type {any} */ m) => m.receiptId)).toContain(upload.id);
	});
});

describe('a cancelled invoice and its Storno (#1319)', () => {
	const cancelledInvoice = (over = {}) =>
		invoice({
			documentId: 'doc-1',
			number: 'RE-1001',
			state: 'cancelled',
			customer: { name: 'Wolkenfabrik Hosting GmbH' },
			...over
		});
	const storno = (over = {}) =>
		invoice({
			documentId: 'doc-2',
			number: 'RE-1002',
			issuedOn: '2026-09-05',
			dueOn: undefined,
			customer: { name: 'Wolkenfabrik Hosting GmbH' },
			total: { value: '-119.00', currency: 'EUR' },
			...over
		});
	/** @param {string} documentId @returns {Promise<any>} */
	const kept = async (documentId) =>
		(await store.receipts.list()).find(
			(/** @type {any} */ r) => r.sourceRef === sourceRefOf(documentId)
		);
	/** The receipt's pair as the app shows it. @param {string} documentId */
	const shown = async (documentId) => {
		const receipts = await store.receipts.list();
		const linked = new Set(
			(await store.matches.list())
				.filter((/** @type {any} */ m) => m.state !== 'rejected')
				.map((/** @type {any} */ m) => m.receiptId)
		);
		return cancellationOf(await kept(documentId), {
			byId: new Map(receipts.map((/** @type {any} */ r) => [r.id, r])),
			isLinked: (id) => linked.has(id)
		});
	};

	it('both come in with their files, as a pair that cancels out; again adds nothing', async () => {
		const app = fakeApp();
		app.add(cancelledInvoice({ formats: ['pdf', 'xrechnung'] }), { xml: XML });
		app.add(storno());
		expect(await sync(app)).toMatchObject({ added: 2, xml: 1, pairs: 1, unpaired: 0 });
		const [inv, sto] = [await kept('doc-1'), await kept('doc-2')];
		expect(inv).toMatchObject({ status: 'ausgelesen', amountCents: 11900 });
		expect(await blobs.get(inv.xmlCid)).toEqual(XML);
		expect(new TextDecoder().decode(await blobs.get(inv.fileCid))).toMatch(/^%PDF-/);
		expect(await shown('doc-1')).toMatchObject({
			role: 'invoice',
			state: 'settled',
			number: 'RE-1002',
			partner: { id: sto.id }
		});
		expect(await shown('doc-2')).toMatchObject({
			role: 'storno',
			state: 'settled',
			number: 'RE-1001',
			partner: { id: inv.id }
		});

		const before = await store.receipts.list();
		expect(await sync(app)).toMatchObject({ added: 0, pairs: 0 });
		expect(await store.receipts.list()).toEqual(before);
	});

	it('neither is offered to a payment, nor reported to the app', async () => {
		const app = fakeApp();
		app.add(cancelledInvoice());
		app.add(storno());
		await incoming({ purpose: 'Rechnung RE-1001', counterparty: 'Wolkenfabrik Hosting GmbH' });
		await incoming({
			purpose: 'Storno RE-1002',
			counterparty: 'Wolkenfabrik Hosting GmbH',
			amountCents: -11900
		});
		expect(await sync(app)).toMatchObject({ reported: 0, removed: 0 });
		expect(await store.matches.list()).toEqual([]);
		expect(app.calls.some((c) => c.cmd === 'record-payment')).toBe(false);
	});

	it('an invoice taken over before is paired, not set aside', async () => {
		const app = fakeApp();
		app.add(cancelledInvoice({ state: 'issued' }));
		await sync(app);
		app.get('doc-1').state = 'cancelled';
		app.add(storno());
		expect(await sync(app)).toMatchObject({ added: 1, pairs: 1 });
		expect((await kept('doc-1')).setAside).toBeFalsy();
		expect((await shown('doc-1'))?.state).toBe('settled');
	});

	it('what was set aside stays so and is named; taken back, it is the pair', async () => {
		const app = fakeApp();
		app.add(cancelledInvoice({ state: 'issued' }));
		await sync(app);
		const { id } = await kept('doc-1');
		await setAsideReceipt(store, id);
		app.get('doc-1').state = 'cancelled';
		app.add(storno());
		expect(await sync(app)).toMatchObject({ pairs: 1, pairsSetAside: 1 });
		expect(await kept('doc-1')).toMatchObject({
			status: 'ignoriert',
			setAside: { reason: 'not-needed' }
		});
		expect((await shown('doc-2'))?.state).toBe('settled');
		// Said once, not at every sync.
		expect(await sync(app)).toMatchObject({ pairs: 0, pairsSetAside: 0 });
		await restoreReceipt(store, id);
		expect(await kept('doc-1')).toMatchObject({ status: 'ausgelesen' });
		expect((await shown('doc-1'))?.state).toBe('settled');
	});

	it('what the person changes while the documents come in is kept', async () => {
		const app = fakeApp();
		app.add(cancelledInvoice({ state: 'issued' }));
		await sync(app);
		const { id } = await kept('doc-1');
		app.get('doc-1').state = 'cancelled';
		app.add(storno());
		const call = app.consumer.call;
		app.consumer.call = async (peer, ext, cmd, args) => {
			// Set aside by hand while the Storno's PDF is on its way.
			if (cmd === 'get-pdf') await setAsideReceipt(store, id, { private: true });
			return call(peer, ext, cmd, args);
		};
		await sync(app);
		expect(await kept('doc-1')).toMatchObject({
			status: 'ignoriert',
			setAside: { reason: 'private' },
			cancellation: { role: 'invoice' }
		});
	});

	it('a linked payment stays linked: the pair is not settled', async () => {
		const app = fakeApp();
		app.add(cancelledInvoice({ state: 'issued' }));
		await incoming({ purpose: 'Rechnung RE-1001', counterparty: 'Wolkenfabrik Hosting GmbH' });
		expect(await sync(app)).toMatchObject({ reported: 1 });
		app.get('doc-1').state = 'cancelled';
		app.add(storno());
		const asked = app.calls.filter((c) => c.cmd === 'record-payment').length;
		await sync(app);
		const active = (await store.matches.list()).filter(
			(/** @type {any} */ m) => m.state !== 'rejected'
		);
		expect(active).toHaveLength(1);
		expect(active[0].receiptId).toBe((await kept('doc-1')).id);
		expect((await shown('doc-1'))?.state).toBe('paid');
		expect((await shown('doc-2'))?.state).toBe('paid');
		// The app takes no payment for a cancelled invoice or a Storno: none is sent.
		expect(app.calls.filter((c) => c.cmd === 'record-payment')).toHaveLength(asked);
	});

	it('two equal candidates are not guessed', async () => {
		const app = fakeApp();
		app.add(cancelledInvoice());
		app.add(cancelledInvoice({ documentId: 'doc-3', number: 'RE-1003' }));
		app.add(storno());
		expect(await sync(app)).toMatchObject({ added: 3, pairs: 0, unpaired: 2 });
		expect(await shown('doc-1')).toMatchObject({ state: 'open', why: 'ambiguous', partner: null });
		expect(await shown('doc-2')).toMatchObject({ role: 'storno', state: 'open', why: 'ambiguous' });
	});

	it('another amount, customer, currency or an earlier date is no pair', async () => {
		for (const over of [
			{ total: { value: '-50.00', currency: 'EUR' } },
			{ customer: { name: 'Stromwerk Test AG' } },
			{ total: { value: '-119.00', currency: 'USD' } },
			{ issuedOn: '2026-08-31' }
		]) {
			const pairs = cancellationsOf([cancelledInvoice(), storno(over)]);
			expect(pairs.get('doc-1')).toMatchObject({ with: null, why: 'none' });
			expect(pairs.has('doc-2')).toBe(false);
		}
	});

	it('an app that names the cancelled document decides, over equal candidates', () => {
		const list = [
			cancelledInvoice(),
			cancelledInvoice({ documentId: 'doc-3', number: 'RE-1003' }),
			storno({ cancels: { documentId: 'doc-3', number: 'RE-1003' } }),
			storno({
				documentId: 'doc-5',
				number: 'RE-1005',
				cancels: { documentId: 'doc-1', number: 'RE-1001' }
			})
		];
		const pairs = cancellationsOf(list);
		expect(pairs.get('doc-3')).toMatchObject({ role: 'invoice', with: 'doc-2' });
		expect(pairs.get('doc-1')).toMatchObject({ role: 'invoice', with: 'doc-5' });
		expect(pairs.get('doc-5')).toMatchObject({ role: 'storno', with: 'doc-1', number: 'RE-1001' });
		// Named, but over a part only: it does not cancel out.
		const part = cancellationsOf([
			cancelledInvoice(),
			storno({
				total: { value: '-50.00', currency: 'EUR' },
				cancels: { documentId: 'doc-1', number: 'RE-1001' }
			})
		]);
		expect(part.get('doc-1')).toMatchObject({ with: null, why: 'amount', number: 'RE-1002' });
		expect(part.get('doc-2')).toMatchObject({ with: null, why: 'amount', number: 'RE-1001' });
	});

	it('a Storno whose PDF is not here yet completes the pair at a later sync', async () => {
		const app = fakeApp();
		app.add(cancelledInvoice());
		await sync(app);
		expect(await shown('doc-1')).toMatchObject({ state: 'open', why: 'none' });
		app.add(storno());
		expect(await sync(app)).toMatchObject({ pairs: 1 });
		expect((await shown('doc-1'))?.state).toBe('settled');
	});

	it('a payment linked to a Storno is never reported: the app takes none', () => {
		const tx = { id: 'tx-9', bookedOn: '2026-09-12', amountCents: 11900, currency: 'EUR' };
		expect(paymentPlan(storno(), [{ tx, shared: true }])).toEqual({ record: [], remove: [] });
	});
});
