// "Eigenbeleg erstellen": numbers, the document, the PDF (PDF/A-2b, from
// @le-space/eigenbeleg), the link. All made up.
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryBlockstore } from 'blockstore-core/memory';
import { extractText, getDocumentProxy } from 'unpdf';

import { memoryCollection } from '../bank/test-support.js';
import { createBlobStore } from './blob-store.js';
import { nextSelfNumber } from '@le-space/eigenbeleg/booking';
import { pdfaStructure } from '@le-space/pdf/testing/pdfa-structure';
import { setAsideReceipt } from '../matching/actions.js';
import {
	activeEigenbeleg,
	attachRemoteEigenbeleg,
	chainDetails,
	createEigenbeleg,
	eigenbelegDocument,
	eigenbelegDraft,
	eigenbelegOutdated,
	eigenbelegReason
} from './self-receipt.js';

/** @type {any} */
let store;
/** @type {import('./blob-store.js').BlobStore} */
let blobs;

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

/** A lease payment on a made-up wallet: crypto out, no invoice from anyone. */
async function leasePayment() {
	const account = await store.accounts.put({
		source: 'akash',
		sourceAccountId: 'wallet-1',
		ibanLast4: '',
		name: 'Wallet AKT',
		currency: 'EUR',
		kind: 'wallet',
		asset: 'AKT',
		decimals: 6
	});
	const tx = await store.transactions.put({
		accountId: account.id,
		source: 'akash',
		bookedOn: '2026-09-01',
		amountCents: -1234,
		currency: 'EUR',
		counterparty: 'Stromwerk Test AG',
		purpose: 'Lease-Zahlung',
		movement: 'transfer',
		txRef: 'ABC123',
		asset: 'AKT',
		quantity: '-4200000',
		decimals: 6,
		valuation: {
			rate: '2.938095',
			currency: 'EUR',
			source: 'coingecko',
			at: '2026-09-01T00:00:00Z'
		}
	});
	return { account, tx };
}

const pdfText = async (/** @type {Uint8Array} */ bytes) =>
	(await extractText(await getDocumentProxy(bytes.slice()), { mergePages: true })).text.replace(
		/\s+/g,
		' '
	);

describe('Eigenbeleg', () => {
	it('numbers each year on its own: EB-YYYY-NNN', () => {
		const receipts = [
			{ selfNumber: 'EB-2026-001' },
			{ selfNumber: 'EB-2026-007' },
			{ selfNumber: 'EB-2025-012' },
			{ selfNumber: '2026-09-001' }
		];
		expect(nextSelfNumber(receipts, '2026')).toBe('EB-2026-008');
		expect(nextSelfNumber(receipts, '2027')).toBe('EB-2027-001');
	});

	it('starts a crypto payment with a reason; any other with none', async () => {
		const { tx } = await leasePayment();
		// A wallet booking says in words what moved, and to whom (#126).
		expect(eigenbelegDraft(tx)).toMatchObject({
			counterparty: 'Stromwerk Test AG',
			description: 'Gesendet: 4,2 AKT an Stromwerk Test AG',
			reason: expect.stringContaining('Blockchain')
		});
		expect(eigenbelegDraft({ counterparty: 'Konto B', purpose: 'Barauslage' }).reason).toBe('');
	});

	it('writes the PDF, stores it as a receipt and links it to the booking', async () => {
		const { account, tx } = await leasePayment();
		const { receipt, number } = await createEigenbeleg({
			store,
			blobs,
			tx,
			account,
			input: {
				counterparty: 'Stromwerk Test AG',
				description: 'Rechenzeit für einen Monat (Lease)',
				reason: 'Die Zahlung erfolgte auf der Blockchain; der Empfänger stellt keine Rechnung aus.'
			},
			issuer: 'Wolkenfabrik Hosting GmbH',
			createdBy: 'did:key:z6MkTest',
			now: () => new Date('2026-09-26T10:00:00Z')
		});

		expect(number).toBe('EB-2026-001');
		expect(receipt).toMatchObject({
			source: 'eigenbeleg',
			vendor: 'Eigenbeleg',
			selfNumber: 'EB-2026-001',
			amountCents: 1234,
			documentDate: '2026-09-01',
			confirmedByUser: true,
			status: 'zugeordnet'
		});
		const [match] = await store.matches.list();
		expect(match).toMatchObject({
			transactionId: tx.id,
			receiptId: receipt.id,
			state: 'confirmed'
		});
		expect(match.reasons).toEqual(['manual', 'eigenbeleg']);
		expect((await store.transactions.get(tx.id)).receiptId).toBe(receipt.id);
		const [event] = await store.events.list();
		expect(event).toMatchObject({ kind: 'decision', action: 'eigenbeleg', number: 'EB-2026-001' });

		const text = await pdfText(await blobs.get(receipt.fileCid));
		for (const part of [
			'Eigenbeleg',
			'EB-2026-001',
			'Wolkenfabrik Hosting GmbH',
			'Datum der Zahlung 01.09.2026',
			'Betrag −12,34 €',
			'Empfänger Stromwerk Test AG',
			'Konto Wallet AKT',
			'Menge −4,2 AKT',
			'Gesendet −4,2 AKT −12,34 EUR',
			'Kurs 2,938095 EUR je AKT · CoinGecko, 01.09.2026',
			'Transaktion ABC123',
			'Was wurde bezahlt Rechenzeit für einen Monat (Lease)',
			'Warum kein Fremdbeleg Die Zahlung erfolgte auf der Blockchain',
			'Erstellt 26.09.2026 von did:key:z6MkTest',
			'Unterschrift',
			'keine Rechnung'
		]) {
			expect(text).toContain(part);
		}
	});

	it('asks for what was paid and why, and makes only one per booking', async () => {
		const { account, tx } = await leasePayment();
		const input = { counterparty: '', description: 'Rechenzeit', reason: 'kurz' };
		await expect(createEigenbeleg({ store, blobs, tx, account, input })).rejects.toThrow(/Warum/);
		await expect(
			createEigenbeleg({ store, blobs, tx, account, input: { ...input, description: ' ' } })
		).rejects.toThrow(/Was wurde bezahlt/);

		const ok = { ...input, reason: 'Der Empfänger stellt keine Rechnung aus.' };
		await createEigenbeleg({ store, blobs, tx, account, input: ok });
		await expect(createEigenbeleg({ store, blobs, tx, account, input: ok })).rejects.toThrow(
			/schon den Eigenbeleg EB-2026-001/
		);
		expect(await store.receipts.list()).toHaveLength(1);
	});
});

describe('Eigenbeleg: which one stands for the booking', () => {
	const tx = { id: 'tx-1' };
	const eb = (/** @type {Record<string, any>} */ extra = {}) => ({
		id: 'r-1',
		source: 'eigenbeleg',
		sourceRef: 'eigenbeleg:tx-1',
		selfNumber: 'EB-2026-001',
		status: 'zugeordnet',
		...extra
	});
	const linked = [{ id: 'm-1', receiptId: 'r-1', transactionId: 'tx-1', state: 'confirmed' }];

	it('a linked one blocks a second', () => {
		expect(activeEigenbeleg([eb()], linked, tx)?.id).toBe('r-1');
	});

	it('one set aside, deleted, replaced or unlinked does not', () => {
		const setAside = eb({ status: 'ignoriert', setAside: { reason: 'not-needed' } });
		expect(activeEigenbeleg([setAside], linked, tx)).toBeNull();
		expect(activeEigenbeleg([eb({ deleted: true })], linked, tx)).toBeNull();
		expect(
			activeEigenbeleg([eb({ replacedBy: { number: 'EB-2026-002' } })], linked, tx)
		).toBeNull();
		expect(activeEigenbeleg([eb()], [{ ...linked[0], state: 'rejected' }], tx)).toBeNull();
		expect(activeEigenbeleg([eb()], [], tx)).toBeNull();
		// Another booking's Eigenbeleg is none of this one's business.
		expect(activeEigenbeleg([eb({ sourceRef: 'eigenbeleg:tx-2' })], linked, tx)).toBeNull();
	});

	it('says when its amount no longer matches the booking', () => {
		expect(eigenbelegOutdated(eb({ amountCents: 1234 }), { id: 'tx-1', amountCents: -1234 })).toBe(
			false
		);
		expect(eigenbelegOutdated(eb({ amountCents: 1234 }), { id: 'tx-1', amountCents: -1300 })).toBe(
			true
		);
		// An uploaded receipt is not an Eigenbeleg to make again.
		expect(
			eigenbelegOutdated({ source: 'upload', amountCents: 1 }, { id: 'tx-1', amountCents: 2 })
		).toBe(false);
	});
});

describe('Eigenbeleg after it was set aside or the payment valued again', () => {
	const input = {
		counterparty: 'Stromwerk Test AG',
		description: 'Rechenzeit für einen Monat (Lease)',
		reason: 'Die Zahlung erfolgte auf der Blockchain; der Empfänger stellt keine Rechnung aus.'
	};

	it('a set-aside Eigenbeleg does not block a new one, and stays stored', async () => {
		const { account, tx } = await leasePayment();
		const first = await createEigenbeleg({ store, blobs, tx, account, input });
		await setAsideReceipt(store, first.receipt.id);

		const second = await createEigenbeleg({ store, blobs, tx, account, input });
		expect(second.number).toBe('EB-2026-002');
		const old = await store.receipts.get(first.receipt.id);
		expect(old).toMatchObject({ status: 'ignoriert', selfNumber: 'EB-2026-001' });
		expect(old.deleted).toBeFalsy();
		expect((await store.transactions.get(tx.id)).receiptId).toBe(second.receipt.id);
	});

	it('re-valued: the error offers to replace, and replacing keeps the old one, marked', async () => {
		const { account, tx } = await leasePayment();
		const first = await createEigenbeleg({ store, blobs, tx, account, input });
		// The day's rate was taken again: the booking's EUR amount changed.
		const revalued = await store.transactions.put({
			...(await store.transactions.get(tx.id)),
			amountCents: -1300,
			valuation: { ...tx.valuation, rate: '3.095238' }
		});
		expect(eigenbelegOutdated(first.receipt, revalued)).toBe(true);

		const refused = await createEigenbeleg({ store, blobs, tx: revalued, account, input }).catch(
			(e) => e
		);
		expect(refused).toMatchObject({
			code: 'eigenbeleg-exists',
			number: 'EB-2026-001',
			receiptId: first.receipt.id
		});
		expect(refused.message).toMatch(/Eigenbeleg neu erstellen/);

		const next = await createEigenbeleg({
			store,
			blobs,
			tx: revalued,
			account,
			input,
			replace: true
		});
		expect(next.number).toBe('EB-2026-002');
		expect(next.receipt).toMatchObject({
			amountCents: 1300,
			selfReceipt: { replaces: { number: 'EB-2026-001', receiptId: first.receipt.id } }
		});
		expect(eigenbelegOutdated(next.receipt, revalued)).toBe(false);

		const old = await store.receipts.get(first.receipt.id);
		expect(old).toMatchObject({
			status: 'ignoriert',
			replacedBy: { number: 'EB-2026-002', receiptId: next.receipt.id },
			setAside: { reason: 'replaced', of: next.receipt.id }
		});
		expect(old.deleted).toBeFalsy();
		expect(old.fileCid).toBe(first.receipt.fileCid);

		const matches = await store.matches.list();
		expect(matches.find((/** @type {any} */ m) => m.receiptId === first.receipt.id)?.state).toBe(
			'rejected'
		);
		expect(matches.find((/** @type {any} */ m) => m.receiptId === next.receipt.id)?.state).toBe(
			'confirmed'
		);
		expect((await store.transactions.get(tx.id)).receiptId).toBe(next.receipt.id);
		const events = await store.events.list();
		expect(events.find((/** @type {any} */ e) => e.action === 'eigenbeleg-replace')).toMatchObject({
			number: 'EB-2026-002',
			replaces: 'EB-2026-001'
		});

		const text = await pdfText(await blobs.get(next.receipt.fileCid));
		expect(text).toContain('Betrag −13,00 €');
		expect(text).toContain('Ersetzt Eigenbeleg EB-2026-001');
	});

	it('replacing when there is nothing in force says so', async () => {
		const { account, tx } = await leasePayment();
		await expect(
			createEigenbeleg({ store, blobs, tx, account, input, replace: true })
		).rejects.toThrow(/keinen zugeordneten Eigenbeleg/);
	});

	it('the invoicing app path is guarded and replaces the same way', async () => {
		const { account, tx } = await leasePayment();
		const first = await createEigenbeleg({ store, blobs, tx, account, input });
		const { bookingPdf } = await import('@le-space/eigenbeleg/booking-pdf');
		const bytes = await bookingPdf(
			eigenbelegDocument({
				tx,
				account,
				input,
				number: 'RE-EB-7',
				issuer: 'Wolkenfabrik Hosting GmbH',
				createdBy: 'Rechnungs-App',
				now: new Date('2026-09-27T10:00:00Z'),
				replaces: 'EB-2026-001'
			})
		);
		const made = { number: 'RE-EB-7', documentId: 'doc-1', bytes, sha256: 'x' };
		await expect(
			attachRemoteEigenbeleg({ store, blobs, tx, input, made, appPeerId: 'peer-1' })
		).rejects.toMatchObject({ code: 'eigenbeleg-exists' });

		const next = await attachRemoteEigenbeleg({
			store,
			blobs,
			tx,
			input,
			made,
			appPeerId: 'peer-1',
			replace: true
		});
		expect(next.receipt.selfReceipt).toMatchObject({
			createdBy: 'Rechnungs-App',
			replaces: { number: 'EB-2026-001' }
		});
		expect((await store.receipts.get(first.receipt.id)).replacedBy?.number).toBe('RE-EB-7');
	});
});

describe('Eigenbeleg for an incoming payment', () => {
	const incoming = {
		id: 'tx-in',
		amountCents: 5000,
		asset: 'FIL',
		quantity: '1234000000000000000',
		decimals: 18
	};

	it('speaks of the paying side, not of a recipient who issues no invoice', () => {
		const reason = eigenbelegDraft(incoming).reason;
		expect(reason).toContain('zahlende Seite');
		expect(reason).not.toContain('Empfänger');
		// Outgoing stays as it was.
		expect(eigenbelegReason({ ...incoming, amountCents: -5000, quantity: '-1' })).toContain(
			'der Empfänger stellt dafür keine Rechnung aus'
		);
	});

	it('the kind of income gives a fitting reason', () => {
		expect(eigenbelegReason(incoming, 'prize')).toMatch(/^Preisgeld eines Wettbewerbs/);
		expect(eigenbelegReason(incoming, 'grant')).toMatch(/^Fördermittel/);
		expect(eigenbelegReason(incoming, 'donation')).toMatch(/Spende/);
		// A bank payment coming in, kind picked: the reason is there too.
		expect(eigenbelegReason({ amountCents: 5000 }, 'prize')).toMatch(/Preisgeld/);
		expect(eigenbelegReason({ amountCents: 5000 })).toBe('');
	});
});

describe('Eigenbeleg for a wallet transaction in full (#126)', () => {
	const HASH = `0x${'05e61a'.repeat(10)}cc2d`;
	const ME = `0x${'a1'.repeat(20)}`;
	const ROUTER = `0x${'74'.repeat(20)}`;
	const accounts = [
		{
			id: 'acc-eth',
			source: 'ethereum',
			name: 'Ledger · ETH (Ethereum)',
			walletAddress: ME,
			asset: 'ETH'
		}
	];
	const got = {
		id: 'got',
		accountId: 'acc-eth',
		source: 'ethereum',
		bookedOn: '2026-07-19',
		bookedAt: '2026-07-19T08:35:00Z',
		amountCents: 23331,
		currency: 'EUR',
		counterparty: 'MetaMask Swap (Spender)',
		counterpartyAddress: ROUTER,
		movement: 'trade',
		txRef: HASH,
		explorerUrl: `https://etherscan.io/tx/${HASH}`,
		asset: 'ETH',
		quantity: '143000000000000000',
		decimals: 18,
		swap: {
			gave: [{ asset: 'XYZ', amount: '30000', listed: false }],
			got: [{ asset: 'ETH', amount: '0.143', listed: true }],
			via: 'MetaMask Swap (Router)',
			fee: { asset: 'ETH', amount: '0.00018' }
		}
	};
	const gas = {
		id: 'gas',
		accountId: 'acc-eth',
		source: 'ethereum',
		bookedOn: '2026-07-19',
		amountCents: -61,
		currency: 'EUR',
		movement: 'fee',
		txRef: HASH,
		asset: 'ETH',
		quantity: '-180000000000000',
		decimals: 18
	};

	it('the whole hash, both parties with full addresses, every movement with the gas', () => {
		const c = chainDetails(got, { accounts, transactions: [got, gas] });
		expect(c).toMatchObject({
			chain: 'Ethereum',
			hash: HASH,
			from: { label: 'MetaMask Swap (Spender)', address: ROUTER, own: false },
			to: { label: 'Ledger · ETH (Ethereum)', address: ME, own: true }
		});
		expect(c?.movements.map((m) => m.what)).toEqual([
			'Tausch – erhalten',
			'Gas (Netzwerkgebühr)',
			'Tausch – gegeben (nicht gebucht)'
		]);
		expect(c?.movements[1].quantity).toBe('−0,00018 ETH');
		const draft = eigenbelegDraft(got, { accounts, transactions: [got, gas] });
		expect(draft.counterparty).toBe(`MetaMask Swap (Spender) · ${ROUTER}`);
		expect(draft.description).toContain('Tausch: 30.000 XYZ (nicht gelistet) → 0,143 ETH');
	});

	it('a token leg the books hold is not listed again as "nicht gebucht"', () => {
		const tokenLeg = {
			...gas,
			id: 'xyz',
			movement: 'trade',
			amountCents: -300,
			asset: 'XYZ',
			quantity: '-30000000000000000000000',
			decimals: 18
		};
		const c = chainDetails(got, { accounts, transactions: [got, gas, tokenLeg] });
		expect(c?.movements.map((m) => m.what)).toEqual([
			'Tausch – erhalten',
			'Gas (Netzwerkgebühr)',
			'Tausch – gegeben'
		]);
	});

	it('the PDF prints the hash and the addresses whole', async () => {
		const { bookingPdf } = await import('@le-space/eigenbeleg/booking-pdf');
		const { eigenbelegDocument } = await import('./self-receipt.js');
		const doc = eigenbelegDocument({
			tx: got,
			account: accounts[0],
			input: {
				counterparty: 'MetaMask Swap',
				description: 'Tausch',
				reason: 'Tausch über eine DEX, keine Rechnung.'
			},
			number: 'EB-2026-002',
			issuer: '',
			createdBy: '',
			now: new Date('2026-09-27T10:00:00Z'),
			books: { accounts, transactions: [got, gas] }
		});
		const bytes = await bookingPdf(doc);
		const text = (await pdfText(bytes)).replace(/\s/g, '');
		for (const whole of [HASH, ROUTER, ME, 'Gas(Netzwerkgebühr)−0,00018ETH', 'Block-Explorer']) {
			expect(text, whole).toContain(whole);
		}
		// PDF/A-2b, made by Belege.
		const pdfa = pdfaStructure(bytes);
		expect(pdfa.pdfaid).toEqual({ part: '2', conformance: 'B' });
		expect(pdfa.xmp.creatorTool).toBe('Belege');
		expect(pdfa.standardFonts).toEqual([]);
	});
});
