// Bookings that need no receipt: rules, bank fees, own transfers, loans.
import { describe, expect, it } from 'vitest';

import { ibanKey } from '../bank/fingerprint.js';
import { ACCOUNTS, tx } from './fixtures.js';
import { buildMatchingContext } from './context.js';
import {
	classifyTransaction,
	cleanMatchingSettings,
	feeKey,
	isOwnName,
	transferQuestionOf,
	transferPairKey
} from './classify.js';

/** @param {Partial<import('./classify.js').ClassifyContext>} [over] */
const ctx = (over = {}) => ({
	companyNames: ['le space UG'],
	ownIbans: new Set(),
	ownLast4: new Map(),
	rules: [],
	...over
});

describe('isOwnName', () => {
	it('finds the company’s words in order, legal form dropped', () => {
		expect(isOwnName('LE SPACE UG (HAFTUNGSBESCHRAENKT)', 'le space UG')).toBe(true);
		expect(isOwnName('Le Space', 'le space UG')).toBe(true);
		expect(isOwnName('Nico Test Le Space', 'le space UG')).toBe(true);
		expect(isOwnName('Space Cafe GmbH', 'le space UG')).toBe(false);
		expect(isOwnName('Lespace Immobilien', 'le space UG')).toBe(false);
		expect(isOwnName('Irgendwer', '')).toBe(false);
		expect(isOwnName('UG', 'UG')).toBe(false);
	});
});

describe('classifyTransaction', () => {
	it('bank fees: the statement is the receipt', () => {
		for (const bookingType of ['Abschluss', 'Entgelt', 'Mehrwertsteuerbelastung']) {
			expect(classifyTransaction(tx({ amountCents: -1190, bookingType }), ctx())).toEqual({
				kind: 'bank-fee',
				via: 'booking-type',
				bookingType
			});
		}
		expect(
			classifyTransaction(tx({ amountCents: -1190, bookingType: 'Basislastschrift' }), ctx())
		).toBeNull();
	});

	it('bank fees by the bank transaction code (CAMT): CHRG, FEES, COMM', () => {
		expect(
			classifyTransaction(tx({ amountCents: -1000, bankCode: 'ACMT/MDOP/CHRG' }), ctx())
		).toEqual({ kind: 'bank-fee', via: 'bank-code', bankCode: 'ACMT/MDOP/CHRG' });
		expect(
			classifyTransaction(tx({ amountCents: -1000, bankCode: 'PMNT/CCRD/POSD' }), ctx())
		).toBeNull();
	});

	it('bank fees by the words of the purpose, when only the bank is on the other side', () => {
		// The Revolut plan fee: no counterparty, "Gebühr" in the purpose.
		const revolut = tx({
			amountCents: -1000,
			counterparty: '',
			purpose: 'Gebühr für Revolut Business • Gebühr für das Basic-Abo',
			bookingType: 'TRANSFER'
		});
		expect(classifyTransaction(revolut, ctx())).toEqual({
			kind: 'bank-fee',
			via: 'fee-words',
			feeWord: 'Gebühr'
		});
		// Where the bank itself types the entry as a fee (Revolut, Wise #218), that says it.
		expect(classifyTransaction({ ...revolut, bookingType: 'FEE' }, ctx())).toEqual({
			kind: 'bank-fee',
			via: 'booking-type',
			bookingType: 'FEE'
		});
		// The bank as counterparty counts as none.
		expect(
			classifyTransaction(
				tx({
					amountCents: -250,
					counterparty: 'GLS Gemeinschaftsbank eG',
					purpose: 'Entgelt Girocard'
				}),
				ctx()
			)?.via
		).toBe('fee-words');
		// A vendor's "Servicegebühr" needs its receipt; so does money coming in.
		expect(
			classifyTransaction(
				tx({ amountCents: -500, counterparty: 'Ticketshop Test GmbH', purpose: 'Servicegebühr' }),
				ctx()
			)
		).toBeNull();
		expect(
			classifyTransaction(
				tx({ amountCents: 500, counterparty: '', purpose: 'Gebühr erstattet' }),
				ctx()
			)
		).toBeNull();
	});

	it('bank fees a person taught: same account, same purpose words', () => {
		const porto = tx({
			accountId: 'ACC-REV',
			amountCents: -390,
			counterparty: '',
			purpose: 'Porto 09/2026'
		});
		expect(classifyTransaction(porto, ctx())).toBeNull();
		const taught = ctx({ feeKeys: new Set([feeKey(porto)]) });
		const next = { ...porto, purpose: 'Porto 10/2026' };
		expect(feeKey(next)).toBe('ACC-REV|porto');
		expect(classifyTransaction(next, taught)).toEqual({ kind: 'bank-fee', via: 'learned' });
		expect(classifyTransaction({ ...next, accountId: 'ACC-GLS' }, taught)).toBeNull();
		expect(feeKey(tx({ purpose: '2026 0815' }))).toBe('');
	});

	describe('own transfer by its counter-booking on our other account (#29)', () => {
		const out = tx({
			id: 'T-GLS-OUT',
			accountId: 'ACC-GLS',
			bookedOn: '2026-09-17',
			amountCents: -20000,
			counterparty: 'LE SPACE UG (HAFTUNGSBESCHRAENKT)',
			purpose: 'Umbuchung'
		});
		const into = tx({
			id: 'T-REV-IN',
			accountId: 'ACC-REV',
			bookedOn: '2026-09-18',
			amountCents: 20000,
			counterparty: 'LE SPACE UG (HAFTUNGSBESCHRAENKT)',
			purpose: 'Umbuchung'
		});
		/** @param {Record<string, any>[]} transactions @param {any} [settings] */
		const context = (transactions, settings = { companyNames: [] }) =>
			buildMatchingContext({ accounts: ACCOUNTS, transactions, settings });

		it('both sides, without a company name or an IBAN', async () => {
			const c = await context([out, into]);
			expect(classifyTransaction(into, c)).toEqual({
				kind: 'own-transfer',
				account: '1360',
				via: 'counter-booking',
				counterBookingId: 'T-GLS-OUT',
				counterAccountId: 'ACC-GLS',
				counterDay: '2026-09-17',
				sign: 'Umbuchung'
			});
			expect(classifyTransaction(out, c)?.counterBookingId).toBe('T-REV-IN');
		});

		it('a purpose that gives the reason, not "Umbuchung": the same name on both sides alone is no sign', async () => {
			const why = { ...into, purpose: 'Claude Code (KI)' };
			const away = { ...out, purpose: 'Claude Code (KI)' };
			expect(classifyTransaction(why, await context([away, why]))).toBeNull();
			// With the company name set up, it is one.
			const c = await context([away, why], { companyNames: ['le space UG'] });
			expect(classifyTransaction(why, c)?.via).toBe('counter-booking');
		});

		it('the other side names this account as its counterparty account: the sign', async () => {
			const why = { ...into, purpose: 'Claude Code (KI)', counterparty: '' };
			// GLS paid to the Revolut account (···0001 is ACC-REV's last four).
			const away = {
				...out,
				purpose: 'Claude Code (KI)',
				counterparty: 'Irgendein Name',
				counterpartyIban: 'LT000000000000000001'
			};
			const c = await context([away, why]);
			expect(classifyTransaction(why, c)).toMatchObject({
				via: 'counter-booking',
				sign: 'eigenes Konto'
			});
		});

		it('only one side imported: no counter-booking, no guess – "Umbuchung vermutet"', async () => {
			const c = await context([into]);
			expect(classifyTransaction(into, c)).toBeNull();
			expect(transferQuestionOf(into, c)).toEqual({ kind: 'transfer-unpaired', sign: 'Umbuchung' });
			// Once the other side arrives, the counter-booking pairs it: nothing to ask.
			const both = await context([out, into]);
			expect(classifyTransaction(into, both)?.via).toBe('counter-booking');
		});

		it('two equal transfers in the window: no guess, a question with both', async () => {
			const twin = { ...out, id: 'T-GLS-OUT-2', bookedOn: '2026-09-19' };
			const c = await context([out, twin, into]);
			expect(classifyTransaction(into, c)).toBeNull();
			expect(transferQuestionOf(into, c)).toMatchObject({ kind: 'transfer-candidates' });
			expect(
				/** @type {any} */ (transferQuestionOf(into, c)).candidates.map(
					(/** @type {any} */ o) => o.id
				)
			).toEqual(['T-GLS-OUT', 'T-GLS-OUT-2']);
		});

		it('two candidates and our company as counterparty: still a question, not covered by the name (#29)', async () => {
			const twin = { ...out, id: 'T-GLS-OUT-2', bookedOn: '2026-09-19' };
			const c = await context([out, twin, into], { companyNames: ['le space UG'] });
			expect(classifyTransaction(into, c)).toBeNull();
			expect(transferQuestionOf(into, c)?.kind).toBe('transfer-candidates');
			// One refused: the other is the counter-booking.
			const left = await context([out, twin, into], {
				companyNames: ['le space UG'],
				notTransfers: [transferPairKey('T-REV-IN', 'T-GLS-OUT-2')]
			});
			expect(classifyTransaction(into, left)?.counterBookingId).toBe('T-GLS-OUT');
		});

		it('"Transfer" or "Top-up" alone, without a counter-booking, is asked about as a missing receipt', async () => {
			const topUp = { ...into, purpose: 'Top-up', counterparty: 'Prepaid Test Ltd' };
			const c = await context([topUp]);
			expect(classifyTransaction(topUp, c)).toBeNull();
			expect(transferQuestionOf(topUp, c)).toBeNull();
		});

		it('a vendor refund of the same amount on another account is no transfer (no sign)', async () => {
			const payment = tx({
				id: 'T-GLS-PAY',
				accountId: 'ACC-GLS',
				bookedOn: '2026-09-10',
				amountCents: -4999,
				counterparty: 'Versand Test GmbH',
				purpose: 'Bestellung 4711'
			});
			const refund = tx({
				id: 'T-REV-REF',
				accountId: 'ACC-REV',
				bookedOn: '2026-09-12',
				amountCents: 4999,
				counterparty: 'Versand Test GmbH',
				purpose: 'Erstattung Bestellung 4711'
			});
			// No own transfer – it is the vendor's refund (refunds.js, #119).
			const c = classifyTransaction(refund, await context([payment, refund]));
			expect(c?.kind).not.toBe('own-transfer');
			expect(c).toMatchObject({ kind: 'refund', role: 'refund', counterBookingId: 'T-GLS-PAY' });
		});

		it('too far apart, the same account, or marked "keine Umbuchung": not paired', async () => {
			const late = { ...out, bookedOn: '2026-09-25' };
			expect(classifyTransaction(into, await context([late, into]))).toBeNull();
			const sameAccount = { ...out, accountId: 'ACC-REV' };
			expect(classifyTransaction(into, await context([sameAccount, into]))).toBeNull();
			const c = await context([out, into], {
				companyNames: [],
				notTransfers: [transferPairKey('T-REV-IN', 'T-GLS-OUT')]
			});
			expect(classifyTransaction(into, c)).toBeNull();
		});
	});

	it('own transfer by company name: neutral account 1360', () => {
		const t = tx({
			amountCents: -50000,
			counterparty: 'le space UG',
			bookingType: 'Überweisungsauftrag',
			purpose: 'Umbuchung Revolut'
		});
		// No other side in the books (#29): asked about, not covered by itself.
		expect(classifyTransaction(t, ctx())).toBeNull();
		expect(transferQuestionOf(t, ctx())).toEqual({
			kind: 'transfer-unpaired',
			sign: 'le space UG',
			company: 'le space UG'
		});
		// Confirmed by a person: no receipt, 1360, the other side missing.
		expect(classifyTransaction(t, ctx({ oneSided: new Set([t.id]) }))).toEqual({
			kind: 'own-transfer',
			account: '1360',
			via: 'one-sided',
			counterMissing: true,
			sign: 'le space UG',
			company: 'le space UG'
		});
		// "Umbuchung" alone says it too; refused, it is a booking like any other.
		expect(transferQuestionOf(t, ctx({ companyNames: [] }))).toEqual({
			kind: 'transfer-unpaired',
			sign: 'Umbuchung'
		});
		expect(transferQuestionOf(t, ctx({ notOneSided: new Set([t.id]) }))).toBeNull();
		expect(classifyTransaction(t, ctx({ notOneSided: new Set([t.id]) }))).toBeNull();
	});

	it('own transfer by one of our full IBANs', () => {
		const t = tx({
			amountCents: -20000,
			counterparty: 'Revolut Bank UAB',
			counterpartyIban: 'LT00 0000 0000 0000 0001'
		});
		expect(classifyTransaction(t, ctx({ ownIbans: new Set(['LT000000000000000001']) }))?.kind).toBe(
			'own-transfer'
		);
	});

	it('four digits of our IBAN count only with the counter-booking on that account', () => {
		const t = tx({
			amountCents: -20000,
			counterparty: 'Revolut',
			counterpartyIban: 'LT000000000000000001',
			bookedOn: '2026-08-03'
		});
		const ownLast4 = new Map([['0001', ['ACC-REV']]]);
		expect(classifyTransaction(t, ctx({ ownLast4, mirrored: () => false }))).toBeNull();
		expect(classifyTransaction(t, ctx({ ownLast4, mirrored: () => true }))?.kind).toBe(
			'own-transfer'
		);
	});

	it('a shareholder loan: the contract is the receipt', () => {
		const t = tx({
			amountCents: 300000,
			counterparty: 'Gesellschafter Test',
			purpose: 'Gesellschafterdarlehen Tranche 2'
		});
		expect(classifyTransaction(t, ctx())).toEqual({ kind: 'loan' });
	});

	it('a loan by other words: "Kredit von …", "Tilgung" – not a credit card (#232)', () => {
		const loan = (/** @type {string} */ purpose) =>
			classifyTransaction(tx({ amountCents: 150000, purpose }), ctx());
		expect(loan('Kredit von Erika Mustermann an Beispiel UG')).toEqual({ kind: 'loan' });
		expect(loan('Tilgung Rate 3')).toEqual({ kind: 'loan' });
		expect(loan('Kreditkartenabrechnung 03/2026')).toBeNull();
		expect(loan('Rückzahlung')).toBeNull();
	});

	it('a lender set up by the person: a word of repayment is enough, and the lender is named (#1258)', () => {
		/** @type {import('../loans/lenders.js').Lender} */
		const lender = {
			id: 'L1',
			number: 1,
			name: 'Erika Mustermann',
			ibans: [],
			addresses: [],
			rates: [],
			dayCount: 'act/act'
		};
		const known = ctx({ lenderOf: () => lender });
		const back = tx({
			amountCents: -100000,
			counterparty: 'Mustermann, Erika',
			purpose: 'Rückzahlung'
		});
		expect(classifyTransaction(back, known)).toEqual({
			kind: 'loan',
			via: 'lender',
			lenderId: 'L1',
			lender: 'Erika Mustermann'
		});
		// The same person paid for something else: nothing says loan.
		expect(classifyTransaction({ ...back, purpose: 'Auslagen März' }, known)).toBeNull();
	});

	it('money out to a lender that names interest pays interest, not the loan back (#1258)', () => {
		/** @type {any} */
		const lender = { id: 'L1', number: 1, name: 'Erika Mustermann', ibans: [], addresses: [] };
		const known = ctx({ lenderOf: () => lender, lenderName: () => lender.name });
		const paid = tx({
			amountCents: -2406,
			counterparty: 'Erika Mustermann',
			purpose: 'Zinsen 2026'
		});
		const interest = {
			kind: 'loan',
			via: 'lender',
			lenderId: 'L1',
			lender: 'Erika Mustermann',
			part: 'interest'
		};
		expect(classifyTransaction(paid, known)).toEqual(interest);
		expect(classifyTransaction({ ...paid, purpose: 'Darlehenszinsen' }, known)).toEqual(interest);
		// Both named: it stays a repayment until a person says otherwise.
		for (const purpose of [
			'Tilgung und Zinsen',
			'Rückzahlung inkl. Zinsen',
			'Rückzahlung zinsloses Darlehen'
		])
			expect(classifyTransaction({ ...paid, purpose }, known)).not.toHaveProperty('part');
		// Money in is never interest paid; nor is a payment to somebody else.
		expect(classifyTransaction({ ...paid, amountCents: 2406 }, known)).toBeNull();
		expect(classifyTransaction(paid, ctx({}))).toBeNull();
		// A person's mark holds, whatever the purpose says.
		const marked = {
			...paid,
			purpose: 'wie besprochen',
			loan: { lenderId: 'L1', part: 'interest' }
		};
		expect(classifyTransaction(marked, known)).toEqual({ ...interest, via: 'manual' });
	});

	it('a booking a person marked as a loan is one, before every rule (#1258)', () => {
		const rules = cleanMatchingSettings({
			rules: [{ id: 'r1', contains: 'wallet', action: 'private', reason: 'privat', field: 'any' }]
		}).rules;
		const t = tx({ amountCents: 60000, purpose: 'wallet', loan: { lenderId: 'L1' } });
		expect(classifyTransaction(t, ctx({ rules, lenderName: () => 'Erika Mustermann' }))).toEqual({
			kind: 'loan',
			via: 'manual',
			lenderId: 'L1',
			lender: 'Erika Mustermann'
		});
	});

	it('the person’s own rules come first: ignore with a reason, or private', () => {
		const rules = cleanMatchingSettings({
			rules: [
				{
					id: 'r1',
					field: 'counterparty',
					contains: 'Finanzamt',
					action: 'ignore',
					reason: 'Steuerbescheid liegt vor'
				},
				{ id: 'r2', field: 'purpose', contains: 'Taschengeld', action: 'private' },
				{ id: 'r3', field: 'any', contains: 'Abschluss', action: 'ignore', reason: 'eigene Regel' }
			]
		}).rules;
		expect(
			classifyTransaction(
				tx({ amountCents: -100, counterparty: 'FINANZAMT BEISPIEL' }),
				ctx({ rules })
			)
		).toEqual({
			kind: 'rule-ignore',
			reason: 'Steuerbescheid liegt vor',
			ruleId: 'r1',
			ruleField: 'counterparty',
			ruleContains: 'Finanzamt'
		});
		expect(
			classifyTransaction(tx({ amountCents: -100, purpose: 'Taschengeld Oktober' }), ctx({ rules }))
		).toEqual({
			kind: 'rule-private',
			reason: 'Taschengeld',
			ruleId: 'r2',
			ruleField: 'purpose',
			ruleContains: 'Taschengeld'
		});
		// The rule wins over the bank-fee default.
		expect(
			classifyTransaction(
				tx({ amountCents: -100, bookingType: 'Abschluss', purpose: 'Abschluss Q3' }),
				ctx({ rules })
			)?.kind
		).toBe('rule-ignore');
	});

	it('an ordinary debit needs a receipt', () => {
		expect(
			classifyTransaction(tx({ amountCents: -5259, counterparty: 'Stromwerk Test AG' }), ctx())
		).toBeNull();
	});
});

describe('cleanMatchingSettings', () => {
	it('keeps what is usable, compacts IBANs, drops the rest', () => {
		expect(
			cleanMatchingSettings({
				companyNames: [' le space UG ', ''],
				ownIbans: ['DE00 1111 2222 3333 4444 55', 'kein iban'],
				rules: [
					{ contains: 'x', action: 'ignore' },
					{ contains: 'Finanzamt', action: 'delete' },
					{ id: 'ok', contains: ' Miete ', action: 'private', field: 'weird' }
				],
				extra: true
			})
		).toEqual({
			companyNames: ['le space UG'],
			ownNames: [],
			employees: [],
			ownIbans: ['DE00111122223333444455'],
			notOwnIbans: [],
			notCompanyNames: [],
			rules: [
				{ id: 'ok', field: 'counterparty', contains: 'Miete', action: 'private', reason: '' }
			],
			graceDays: 7,
			feeKeys: [],
			notTransfers: [],
			ownSwaps: [],
			swapValueFrom: {},
			notSwaps: [],
			migrations: [],
			ownTransfers: [],
			oneSidedTransfers: [],
			notOneSided: [],
			refundPairs: [],
			notRefunds: [],
			fakeTokens: [],
			prepaidVendors: [],
			keptTransferReceipts: [],
			networkFeeAccount: '',
			paymentAccountLedger: '1360'
		});
		// Which leg values a linked swap: only a pair key and one of its own ids (#1115).
		expect(
			cleanMatchingSettings({
				swapValueFrom: { 'a|b': 'a', 'a|c': 'x', nopair: 'nopair', 'a|d': 3 }
			}).swapValueFrom
		).toEqual({ 'a|b': 'a' });
		expect(cleanMatchingSettings(null)).toEqual({
			companyNames: [],
			ownNames: [],
			employees: [],
			ownIbans: [],
			notOwnIbans: [],
			notCompanyNames: [],
			rules: [],
			graceDays: 7,
			feeKeys: [],
			notTransfers: [],
			ownTransfers: [],
			oneSidedTransfers: [],
			notOneSided: [],
			ownSwaps: [],
			swapValueFrom: {},
			notSwaps: [],
			migrations: [],
			refundPairs: [],
			notRefunds: [],
			fakeTokens: [],
			prepaidVendors: [],
			keptTransferReceipts: [],
			networkFeeAccount: '',
			paymentAccountLedger: '1360'
		});
	});

	it('the grace period: whole days 0–90, from a form field too; anything else is the default', () => {
		expect(cleanMatchingSettings({ graceDays: 0 }).graceDays).toBe(0);
		expect(cleanMatchingSettings({ graceDays: 14 }).graceDays).toBe(14);
		expect(cleanMatchingSettings({ graceDays: '3' }).graceDays).toBe(3);
		expect(cleanMatchingSettings({ graceDays: 90 }).graceDays).toBe(90);
		for (const bad of [-1, 91, 2.5, '', 'bald', null]) {
			expect(cleanMatchingSettings({ graceDays: bad }).graceDays, String(bad)).toBe(7);
		}
	});
});

describe('buildMatchingContext', () => {
	it('recognises a CAMT account by the hash of its IBAN', async () => {
		const accounts = [
			...ACCOUNTS.slice(0, 1),
			{
				id: 'ACC-CAMT',
				source: 'camt',
				sourceAccountId: await ibanKey('LT00 0000 0000 0000 0001'),
				ibanLast4: '0001'
			}
		];
		const transfer = tx({
			amountCents: -20000,
			counterparty: 'Revolut Bank UAB',
			counterpartyIban: 'LT000000000000000001'
		});
		const c = await buildMatchingContext({ accounts, transactions: [transfer], settings: null });
		expect(c.ownIbans.has('LT000000000000000001')).toBe(true);
		expect(classifyTransaction(transfer, c)?.kind).toBe('own-transfer');
	});

	it('pairs a Hibiscus account’s last four digits with the counter-booking', async () => {
		const out = tx({
			accountId: 'ACC-GLS',
			bookedOn: '2026-08-03',
			amountCents: -20000,
			counterparty: 'Revolut',
			counterpartyIban: 'LT000000000000000001'
		});
		const inn = tx({
			accountId: 'ACC-REV',
			bookedOn: '2026-08-05',
			amountCents: 20000,
			counterparty: 'Test'
		});
		const later = tx({ accountId: 'ACC-REV', bookedOn: '2026-08-20', amountCents: 20000 });
		const withMirror = await buildMatchingContext({
			accounts: ACCOUNTS,
			transactions: [out, inn],
			settings: null
		});
		expect(classifyTransaction(out, withMirror)?.kind).toBe('own-transfer');
		const without = await buildMatchingContext({
			accounts: ACCOUNTS,
			transactions: [out, later],
			settings: null
		});
		expect(classifyTransaction(out, without)).toBeNull();
	});

	it('takes company names and rules from the settings value', async () => {
		const c = await buildMatchingContext({
			accounts: [],
			transactions: [],
			settings: { companyNames: ['Beispiel UG'], rules: [{ contains: 'Kita', action: 'private' }] }
		});
		expect(c.companyNames).toEqual(['Beispiel UG']);
		expect(c.rules).toHaveLength(1);
	});
});
