// An own invoice paid on its payment page, in USDC on Base or in bitcoin, all
// the way: the wallet as the chain reader gives it, the exchange's ledger, the
// bank, the invoicing app's list, the matching, the export. Every address,
// hash, number, name and amount is made up.
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryBlockstore } from 'blockstore-core/memory';
import { normalizeEvm } from '@le-space/chains/evm';
import { chainOf } from '@le-space/chains/registry';
import { memoryCollection } from '../bank/test-support.js';
import { suggestBooking } from '../booking/suggest.js';
import { syncKraken } from '../exchanges/kraken-sync.js';
import { planMonth } from '../export/plan.js';
import { realisedResults } from '../holdings/realised.js';
import { transferCosts } from '../holdings/transfers.js';
import { unlinkMatch } from '../matching/actions.js';
import { classifyTransaction } from '../matching/classify.js';
import { buildMatchingContext } from '../matching/context.js';
import { runMatching } from '../matching/engine.js';
import { matchLine } from '../matching/explain.js';
import { settlement } from '../matching/instalments.js';
import { receiptChoices } from '../matching/view.js';
import { createBlobStore } from '../receipts/blob-store.js';
import { bookWalletHistory } from '../wallets/wallet-sync.js';
import { pagePaymentsOf, syncIssuedInvoices } from './issued.js';

const OURS = '0x1111111111111111111111111111111111111111';
const PAYER = '0x2222222222222222222222222222222222222222';
const DEPOSIT = '0x3333333333333333333333333333333333333333';
const PAID = `0x${'ab'.repeat(32)}`;
const SENT = `0x${'cd'.repeat(32)}`;
const TXID = 'ef'.repeat(32);
const AMOUNT = '1376811594';
const NOW = new Date('2026-10-05T12:00:00Z');

/** @type {any} */
let store;
/** @type {import('../receipts/blob-store.js').BlobStore} */
let blobs;
/** What USDC is worth when it arrives; the page asked for 1.190,00 €. */
let usdcRate = '0.8640';

beforeEach(async () => {
	store = {};
	for (const name of /** @type {const} */ ([
		'transactions',
		'receipts',
		'matches',
		'questions',
		'settings',
		'accounts',
		'events',
		'partners'
	])) {
		store[name] = memoryCollection(name).collection;
	}
	blobs = await createBlobStore({
		blockstore: new MemoryBlockstore(),
		key: crypto.getRandomValues(new Uint8Array(32))
	});
	usdcRate = '0.8640';
});

const client = /** @type {any} */ ({
	rate: async (/** @type {string} */ asset) => ({
		rate: { USDC: usdcRate, ETH: '3400', BTC: '90000' }[asset],
		currency: 'EUR',
		source: 'kraken',
		at: '2026-09-12T10:00:00Z'
	})
});

/**
 * The wallet as the reader gives it: the customer signs, the wallet submits the
 * payment itself and pays its gas; then everything goes on to the exchange.
 */
async function bookWallet() {
	const chain = /** @type {any} */ (chainOf('base'));
	const usdc = Object.keys(chain.tokens).find((c) => chain.tokens[c].symbol === 'USDC');
	const at = Date.parse('2026-09-12T10:00:00Z') / 1000;
	const sent = (/** @type {string} */ hash, /** @type {number} */ n) => ({
		hash,
		from: OURS,
		to: usdc,
		value: '0',
		gasUsed: '85000',
		gasPrice: '10000000',
		blockNumber: String(100 + n),
		transactionIndex: '1',
		timeStamp: String(at + n),
		isError: '0',
		txreceipt_status: '1'
	});
	const moved = (
		/** @type {string} */ hash,
		/** @type {number} */ n,
		/** @type {string} */ from,
		/** @type {string} */ to
	) => ({
		hash,
		contractAddress: usdc,
		from,
		to,
		value: AMOUNT,
		tokenSymbol: 'USDC',
		tokenDecimal: '6',
		blockNumber: String(100 + n),
		transactionIndex: '1',
		timeStamp: String(at + n),
		logIndex: '3'
	});
	const { entries } = normalizeEvm(
		{
			normal: [sent(PAID, 0), sent(SENT, 300)],
			internal: [],
			tokens: [moved(PAID, 0, PAYER, OURS), moved(SENT, 300, OURS, DEPOSIT)]
		},
		{ address: OURS, chain }
	);
	await bookWalletHistory({
		client,
		store,
		wallet: /** @type {any} */ ({ id: 'w', chain: 'base', address: OURS, label: 'Kasse' }),
		result: /** @type {any} */ ({
			entries,
			balances: [
				{ asset: 'ETH', amount: '0.004', decimals: 18 },
				{ asset: 'USDC', amount: '0', decimals: 6 }
			]
		}),
		now: NOW
	});
}

/** Credited, sold, paid out to the bank. */
async function bookExchangeAndBank() {
	const entry = (/** @type {any} */ e) => ({
		subtype: '',
		wallet: 'spot',
		fee: '0',
		decimals: e.asset === 'EUR' ? 4 : 8,
		date: e.time.slice(0, 10),
		...e
	});
	const entries = [
		entry({
			id: 'L1',
			refid: 'FTaaaaa-Beispiel1',
			type: 'deposit',
			asset: 'USDC',
			amount: '1376.81159400',
			time: '2026-09-12T10:20:00Z',
			transferRef: SENT,
			transferMethod: 'USDC - Base (Unified)'
		}),
		entry({
			id: 'L2',
			refid: 'TAAAAA-BBBBB-CCCCCC',
			type: 'trade',
			asset: 'USDC',
			amount: '-1376.81159400',
			time: '2026-09-12T10:21:00Z'
		}),
		entry({
			id: 'L3',
			refid: 'TAAAAA-BBBBB-CCCCCC',
			type: 'trade',
			asset: 'EUR',
			amount: '1188.0000',
			fee: '2.3800',
			time: '2026-09-12T10:21:00Z'
		}),
		entry({
			id: 'L4',
			refid: 'FTbbbbb-Beispiel2',
			type: 'withdrawal',
			asset: 'EUR',
			amount: '-1184.6200',
			fee: '1.0000',
			time: '2026-09-13T06:00:00Z'
		})
	];
	await syncKraken({
		client: /** @type {any} */ ({
			...client,
			krakenBalances: async () => ({ balances: [] }),
			krakenLedgers: async (/** @type {string} */ since) => ({ since, entries })
		}),
		store,
		now: NOW
	});
	await bankPayment({ bookedOn: '2026-09-14', amountCents: 118462, counterparty: 'Kraken' });
}

/** @param {Record<string, any>} over */
async function bankPayment(over) {
	const [known] = await store.accounts.list({
		where: (/** @type {any} */ a) => a.name === 'Konto A'
	});
	const account =
		known ??
		(await store.accounts.put({
			source: 'hibiscus',
			name: 'Konto A',
			currency: 'EUR',
			kind: 'bank',
			ledgerAccount: '1200'
		}));
	return store.transactions.put({
		accountId: account.id,
		source: 'hibiscus',
		currency: 'EUR',
		purpose: '',
		...over
	});
}

const pdf = new TextEncoder().encode('%PDF-1.4\n%%EOF\n');
const sha256 = async () =>
	Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', pdf)), (b) =>
		b.toString(16).padStart(2, '0')
	).join('');

/** What the app says the payment page was paid with. @param {string} id @param {string} [value] */
const pagePayment = (id, value = '1190.00') => ({
	paidOn: '2026-09-12',
	amount: { value, currency: 'EUR' },
	reference: { system: 'payout-service', id }
});

/** The invoicing app with one invoice. @param {any[]} payments */
function appWith(payments) {
	/** @type {any[]} */
	const told = [];
	const invoice = {
		documentId: 'doc-4',
		number: 'RE-2026-0004',
		state: 'issued',
		issuedOn: '2026-09-01',
		dueOn: '2026-09-15',
		customer: { name: 'Beispiel Kunde GmbH' },
		total: { value: '1190.00', currency: 'EUR' },
		net: { value: '1000.00', currency: 'EUR' },
		vat: [{ rate: '19', category: 'S', amount: { value: '190.00', currency: 'EUR' } }],
		payments
	};
	return {
		told,
		invoice,
		sync: () =>
			syncIssuedInvoices({
				consumer: {
					addProvider: async () => ({ reachable: true }),
					call: async (
						/** @type {string} */ _peer,
						/** @type {string} */ _ext,
						/** @type {string} */ cmd,
						/** @type {any} */ args
					) => {
						if (cmd === 'list-issued') return { invoices: [structuredClone(invoice)], next: null };
						if (cmd === 'get-pdf')
							return { sha256: await sha256(), base64: btoa(String.fromCharCode(...pdf)) };
						told.push(args);
						if (args.paidOn) invoice.payments.push(structuredClone(args));
						return { state: 'paid' };
					}
				},
				app: { peerId: 'app', addrs: ['/memory/app'], pairedAt: '2026-09-01T00:00:00Z' },
				store,
				blobs,
				match: () => runMatching({ store, now: NOW })
			})
	};
}

const active = async () =>
	(await store.matches.list()).filter((/** @type {any} */ m) => m.state !== 'rejected');
const arrival = async () =>
	(await store.transactions.list()).find(
		(/** @type {any} */ t) => t.txRef === PAID && t.movement === 'transfer'
	);
const openQuestions = async () =>
	(await store.questions.list()).filter((/** @type {any} */ q) => q.state === 'open');

describe('an invoice paid in USDC on its payment page', () => {
	it('is linked to what came in, and the forward, the sale and the payout need nothing', async () => {
		await bookWallet();
		await bookExchangeAndBank();
		const app = appWith([pagePayment(PAID)]);
		await app.sync();

		const tx = await arrival();
		const [receipt] = await store.receipts.list();
		const links = await active();
		expect(links).toMatchObject([
			{ transactionId: tx.id, receiptId: receipt.id, state: 'auto', score: 100 }
		]);
		expect(links[0].reasons).toEqual(['amount-value', 'crypto-payment', 'date']);
		expect(await openQuestions()).toEqual([]);

		// Worth 1.189,57 € when it came in: the booking keeps that, the invoice is paid all the same.
		expect(tx.amountCents).toBe(118957);
		const transactions = await store.transactions.list();
		expect(settlement(receipt, links, transactions)).toMatchObject({
			state: 'paid',
			paidCents: 119000,
			openCents: 0,
			overCents: 0,
			bases: { [tx.id]: { basis: 'page' } }
		});
		expect(matchLine(links[0], { tx, receipt })).toMatch(
			/1\.189,57\sEUR wert, bezahlt sind 1\.190,00\sEUR.*Bezahlseite/
		);

		// The app hears what the page asked for, not a value it would call short or over-paid.
		expect(app.told).toEqual([
			{
				documentId: 'doc-4',
				paidOn: '2026-09-12',
				amount: { value: '1190', currency: 'EUR' },
				reference: { system: 'belege', id: tx.id }
			}
		]);

		// Every other booking is what it is, without a receipt.
		const accounts = await store.accounts.list();
		const ctx = await buildMatchingContext({ accounts, transactions, settings: null });
		const kinds = transactions
			.filter((/** @type {any} */ t) => t.id !== tx.id)
			.map((/** @type {any} */ t) => classifyTransaction(t, ctx)?.kind);
		expect(kinds.filter((/** @type {any} */ k) => k === 'bank-fee')).toHaveLength(4);
		expect(kinds.filter((/** @type {any} */ k) => k === 'own-transfer')).toHaveLength(6);
		expect(kinds).toHaveLength(10);

		// Again: nothing written, nothing told twice.
		const before = JSON.stringify(await store.receipts.list());
		await app.sync();
		expect(app.told).toHaveLength(1);
		expect(JSON.stringify(await store.receipts.list())).toBe(before);
		expect(await runMatching({ store, now: NOW })).toMatchObject({ writes: 0 });
	});

	it('in the export: income at its value, the forward at cost, the sale with its result', async () => {
		await bookWallet();
		await bookExchangeAndBank();
		await appWith([pagePayment(PAID)]).sync();
		const ledger = /** @type {Record<string, string>} */ ({
			'base ETH': '1510',
			'base USDC': '1511',
			'kraken USDC': '1520',
			'kraken EUR': '1521'
		});
		for (const a of await store.accounts.list()) {
			if (!a.ledgerAccount)
				await store.accounts.put({ ...a, ledgerAccount: ledger[`${a.source} ${a.asset}`] });
		}
		const [transactions, accounts, receipts, matches] = await Promise.all(
			['transactions', 'accounts', 'receipts', 'matches'].map((n) => store[n].list())
		);
		const ctx = await buildMatchingContext({ accounts, transactions, settings: null });
		const classifications = Object.fromEntries(
			transactions.map((/** @type {any} */ t) => [t.id, classifyTransaction(t, ctx)])
		);
		for (const t of transactions) {
			const { account } = suggestBooking(t, { classification: classifications[t.id] });
			t.booking = { account: account ?? '8400', taxKey: '', confirmedAt: '2026-10-01T00:00:00Z' };
		}
		const books = { transactions, accounts, classifications };
		const plan = planMonth({
			month: '2026-09',
			...books,
			receipts,
			matches,
			transfers: transferCosts(books, { method: 'fifo' }),
			realised: {
				results: realisedResults(books, { method: 'fifo' }),
				gain: '2660',
				loss: '2150'
			}
		});
		const lines = plan.lines
			.filter((l) => l.line.amountCents !== 0)
			.map((l) => `${l.line.account} ${l.line.contra} ${l.line.amountCents}`);
		expect(lines.sort()).toEqual(
			[
				// Paid: 1.189,57 € against the revenue.
				'1511 8400 118957',
				// On to the exchange, at what it cost.
				'1511 1520 -118957',
				// Sold for 1.188,00 €, the loss of 1,57 €, the fee.
				'1520 1521 -118800',
				'1520 2150 -157',
				'1521 4970 -238',
				// Paid out, with its fee.
				'1521 4970 -100',
				'1200 1521 118462'
			].sort()
		);
		expect(plan.checks.missingReceipt).toEqual([]);
		expect(plan.checks.unlinkedReceipts).toEqual([]);
		// The invoice is the receipt of what came in.
		const income = plan.lines.find((l) => l.line.contra === '8400');
		expect(income?.receipts.map((r) => r.invoiceNumber)).toEqual(['RE-2026-0004']);
	});

	it('the invoice is here long before it is paid, and the app knows before the wallet was read', async () => {
		const app = appWith([]);
		await app.sync();
		expect((await store.receipts.list())[0]).not.toHaveProperty('chainPayments');

		app.invoice.payments.push(pagePayment(PAID));
		await app.sync();
		expect((await store.receipts.list())[0].chainPayments).toEqual([{ tx: PAID, cents: 119000 }]);
		// The app's word alone moves nothing.
		expect(await active()).toEqual([]);
		expect(app.told).toEqual([]);

		await bookWallet();
		await runMatching({ store, now: NOW });
		expect(await active()).toMatchObject([{ transactionId: (await arrival()).id }]);
		await app.sync();
		expect(app.told).toHaveLength(1);
	});

	it('a value far from what the page asked for is a question, not a link', async () => {
		usdcRate = '0.7000';
		await bookWallet();
		const app = appWith([pagePayment(PAID)]);
		await app.sync();
		expect(await active()).toEqual([]);
		const [receipt] = await store.receipts.list();
		const tx = await arrival();
		// (The forward has no other side here: the exchange was not read.)
		const unsure = (await openQuestions()).filter(
			(/** @type {any} */ q) => q.kind === 'unsure-match'
		);
		expect(unsure).toMatchObject([
			{
				kind: 'unsure-match',
				receiptId: receipt.id,
				candidates: [
					{ transactionId: tx.id, reasons: ['amount-differs', 'crypto-payment', 'date'] }
				]
			}
		]);
		// Linked by hand, it counts with its value: the rest stays open, and the app hears that.
		await store.matches.put({ transactionId: tx.id, receiptId: receipt.id, state: 'confirmed' });
		expect(settlement(receipt, await active(), await store.transactions.list())).toMatchObject({
			state: 'partial',
			paidCents: tx.amountCents
		});
		await app.sync();
		expect(app.told[0].amount.value).toBe('963.77');
	});

	it('paid by bank transfer as well: a person decides which', async () => {
		await bookWallet();
		const transfer = await bankPayment({
			bookedOn: '2026-09-13',
			amountCents: 119000,
			counterparty: 'Beispiel Kunde GmbH',
			purpose: 'Rechnung RE-2026-0004'
		});
		await appWith([pagePayment(PAID)]).sync();
		expect(await active()).toEqual([]);
		const [question] = (await openQuestions()).filter(
			(/** @type {any} */ q) => q.kind === 'unsure-match'
		);
		expect(question.candidates.map((/** @type {any} */ c) => c.transactionId).sort()).toEqual(
			[transfer.id, (await arrival()).id].sort()
		);
	});

	it('unlinked by a person stays unlinked', async () => {
		await bookWallet();
		const app = appWith([pagePayment(PAID)]);
		await app.sync();
		await unlinkMatch(store, (await active())[0].id);
		await app.sync();
		expect(await active()).toEqual([]);
		expect(app.told.at(-1)).toMatchObject({ paidOn: null });
	});

	it('paid long after it was due: the day is no sign against its own payment', async () => {
		const app = appWith([pagePayment(PAID)]);
		app.invoice.issuedOn = '2026-02-01';
		app.invoice.dueOn = '2026-02-15';
		await bookWallet();
		await app.sync();
		expect(await active()).toMatchObject([{ state: 'auto', score: 90 }]);
	});

	it('no rate yet: a question that says nothing of the amount, and the link once there is one', async () => {
		await bookWallet();
		const tx = await arrival();
		await store.transactions.put({ ...tx, amountCents: 0, rateMissing: { reason: 'none' } });
		await appWith([pagePayment(PAID)]).sync();
		expect(await active()).toEqual([]);
		const unsure = (await openQuestions()).filter(
			(/** @type {any} */ q) => q.kind === 'unsure-match'
		);
		expect(unsure[0].candidates[0].reasons).toEqual(['crypto-payment', 'date']);
		await store.transactions.put({ id: tx.id, amountCents: 118957, rateMissing: null });
		await runMatching({ store, now: NOW });
		expect(await active()).toMatchObject([{ transactionId: tx.id, state: 'auto' }]);
	});

	it('the transaction that took the money on to the exchange pays no invoice', async () => {
		await bookWallet();
		await appWith([pagePayment(SENT)]).sync();
		expect(await active()).toEqual([]);
	});

	it('under "Beleg zuordnen" the invoice is the suggestion, its reason named once', async () => {
		usdcRate = '0.7000';
		await bookWallet();
		await appWith([pagePayment(PAID)]).sync();
		const [choice] = receiptChoices(await arrival(), await store.receipts.list(), []);
		expect(choice).toMatchObject({ suggested: true, evidence: 'payment' });
		expect(choice.reasons.filter((r) => r === 'crypto-payment')).toHaveLength(1);
	});
});

describe('an invoice paid in bitcoin on its payment page', () => {
	it('is linked the same way, by its transaction', async () => {
		const account = await store.accounts.put({
			source: 'bitcoin',
			name: 'Wallet BTC',
			kind: 'wallet',
			currency: 'EUR',
			asset: 'BTC',
			decimals: 8
		});
		const tx = await store.transactions.put({
			accountId: account.id,
			source: 'bitcoin',
			bookedOn: '2026-09-12',
			amountCents: 117300,
			currency: 'EUR',
			movement: 'transfer',
			asset: 'BTC',
			quantity: '1303333',
			decimals: 8,
			txRef: TXID,
			counterparty: '',
			purpose: 'Empfangen'
		});
		const app = appWith([pagePayment(TXID.toUpperCase())]);
		await app.sync();
		expect(await active()).toMatchObject([{ transactionId: tx.id, state: 'auto' }]);
		expect(app.told[0].amount.value).toBe('1190');
	});
});

describe('what the app says paid an invoice', () => {
	const of = (/** @type {any[]} */ payments) =>
		pagePaymentsOf(/** @type {any} */ (appWith(payments).invoice));

	it('only a payment of its payment page, and only with a transaction', () => {
		expect(of([pagePayment(PAID)])).toEqual([{ tx: PAID, cents: 119000 }]);
		expect(of([pagePayment(TXID)])).toEqual([{ tx: TXID, cents: 119000 }]);
		// Confirmed without a transaction: named by the page's token, which is nobody's business here.
		expect(of([pagePayment('made-up-token_0123456789')])).toEqual([]);
		for (const system of ['belege', 'by-hand', 'invoice']) {
			expect(of([{ ...pagePayment(PAID), reference: { system, id: PAID } }])).toEqual([]);
		}
	});

	it('not in another currency, nor without an amount', () => {
		expect(of([{ ...pagePayment(PAID), amount: { value: '5', currency: 'USD' } }])).toEqual([]);
		expect(of([pagePayment(PAID, '0.00')])).toEqual([]);
		expect(of([pagePayment(PAID, 'viel')])).toEqual([]);
		expect(pagePaymentsOf(/** @type {any} */ ({ total: { value: '1', currency: 'EUR' } }))).toEqual(
			[]
		);
	});
});
