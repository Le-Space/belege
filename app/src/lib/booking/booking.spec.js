// "Konto": the suggested contra account and BU key, the catalogue, the
// settings, and what confirming stores and teaches.
import { beforeEach, describe, expect, it } from 'vitest';

import { memoryCollection } from '../bank/test-support.js';
import { receipt, tx } from '../matching/fixtures.js';
import { setSetting } from '../store/settings.js';
import {
	acknowledgeImportChange,
	confirmBooking,
	confirmBookings,
	parseRateInput
} from './actions.js';
import {
	accountsInOrder,
	cleanDatevSettings,
	defaultDatevSettings,
	ledgerOf,
	suggestedLedgerAccount
} from './settings.js';
import { accountLabel, catalogueAccount, isAccountNumber, searchAccounts } from './skr03.js';
import { isBookingConfirmed, suggestBooking } from './suggest.js';
import { taxKeyFor, vatRates } from './tax-keys.js';

const KEYS = defaultDatevSettings().taxKeys;

describe('taxKeyFor: the BU key from the receipt', () => {
	const vat = (/** @type {any[]} */ v, extra = {}) => receipt({ vat: v, ...extra });

	it('expenses: 19 % → 9, 7 % → 8', () => {
		expect(taxKeyFor(vat([{ rate: 19, amount: 6.38 }]), { income: false })).toEqual({
			taxKey: '9',
			via: 'vat19',
			rate: 19
		});
		expect(taxKeyFor(vat([{ rate: 7, amount: 0.7 }]), { income: false }).taxKey).toBe('8');
	});
	it('income: 19 % → 3, 7 % → 2', () => {
		expect(taxKeyFor(vat([{ rate: 19, amount: 19 }]), { income: true }).taxKey).toBe('3');
		expect(taxKeyFor(vat([{ rate: 7, amount: 7 }]), { income: true }).taxKey).toBe('2');
	});
	it('reverse charge: the §13b key on an expense, none on income', () => {
		const rc = vat([], { reverse_charge: true });
		expect(taxKeyFor(rc, { income: false })).toEqual({ taxKey: '94', via: 'reverse-charge' });
		expect(taxKeyFor(rc, { income: true })).toEqual({
			taxKey: '',
			via: 'reverse-charge-income'
		});
	});
	it('reverse charge with its own 0 % or computed line keeps the §13b key', () => {
		const zero = vat([{ rate: 0, amount: 0, category: 'reverse_charge' }], {
			reverse_charge: true
		});
		expect(taxKeyFor(zero, { income: false }).via).toBe('reverse-charge');
		const computed = vat([{ rate: 19, amount: 3.8, category: 'reverse_charge' }], {
			reverse_charge: true
		});
		expect(taxKeyFor(computed, { income: false }).via).toBe('reverse-charge');
		const noAmount = vat([{ rate: 19, amount: null }], { reverse_charge: true });
		expect(taxKeyFor(noAmount, { income: false }).via).toBe('reverse-charge');
	});
	it('reverse charge next to a line that charges VAT: no single key (mixed)', () => {
		const both = vat(
			[
				{ rate: 0, amount: 0, category: 'reverse_charge' },
				{ rate: 19, amount: 1.9, category: 'standard' }
			],
			{ reverse_charge: true }
		);
		expect(taxKeyFor(both, { income: false })).toEqual({ taxKey: '', via: 'mixed' });
		expect(taxKeyFor(both, { income: true })).toEqual({ taxKey: '', via: 'mixed' });
	});
	it('no VAT, a foreign rate, several rates, no receipt: empty', () => {
		expect(taxKeyFor(vat([]), { income: false })).toEqual({ taxKey: '', via: 'no-vat' });
		expect(taxKeyFor(vat([{ rate: 20, amount: 2 }]), { income: false }).via).toBe('other-rate');
		expect(
			taxKeyFor(
				vat([
					{ rate: 19, amount: 1.9 },
					{ rate: 7, amount: 0.7 }
				]),
				{ income: false }
			).via
		).toBe('mixed');
		expect(taxKeyFor(null, { income: false })).toEqual({ taxKey: '', via: 'no-receipt' });
		// A rate with a zero amount does not count.
		expect(vatRates(vat([{ rate: 19, amount: 0 }]))).toEqual([]);
	});
	it('an Automatikkonto carries no key; overridden keys are used', () => {
		const r = vat([{ rate: 19, amount: 19 }]);
		expect(taxKeyFor(r, { income: true, account: '8400' })).toEqual({
			taxKey: '',
			via: 'automatic'
		});
		expect(taxKeyFor(r, { income: false, keys: { ...KEYS, input19: '90' } }).taxKey).toBe('90');
	});
});

describe('suggestBooking', () => {
	it('an own transfer: 1360 without key; a bank fee: 4970 without key', () => {
		const t = tx({ amountCents: -50000 });
		expect(
			suggestBooking(t, { classification: { kind: 'own-transfer', account: '1360' } })
		).toMatchObject({ account: '1360', taxKey: '', source: 'transfer' });
		expect(suggestBooking(t, { classification: { kind: 'bank-fee' } })).toMatchObject({
			account: '4970',
			taxKey: '',
			source: 'fee'
		});
	});
	it('a learned vendor: its account, the key from this receipt', () => {
		const partners = [
			{
				id: 'P1',
				name: 'Wolkenfabrik GmbH',
				aliases: ['wolkenfabrik'],
				account: '4806',
				taxKey: '9'
			}
		];
		const r = receipt({ vendor: 'Wolkenfabrik GmbH', vat: [{ rate: 7, amount: 1 }] });
		const t = tx({ amountCents: -1500, counterparty: 'Anderer Name' });
		expect(suggestBooking(t, { receipts: [r], partners })).toMatchObject({
			account: '4806',
			taxKey: '8',
			source: 'learned',
			taxVia: 'vat7',
			vendor: 'Wolkenfabrik GmbH'
		});
		// No receipt: found by the counterparty, with the vendor's learned key.
		const byAlias = tx({ amountCents: -1500, counterparty: 'WOLKENFABRIK 4711' });
		expect(suggestBooking(byAlias, { partners })).toMatchObject({
			account: '4806',
			taxKey: '9',
			source: 'learned',
			taxVia: 'learned'
		});
	});
	it('nothing known: no account, the key still from the receipt', () => {
		const r = receipt({ vendor: 'Neu GmbH', vat: [{ rate: 19, amount: 1.9 }] });
		expect(suggestBooking(tx({ amountCents: -1190 }), { receipts: [r] })).toMatchObject({
			account: null,
			taxKey: '9',
			source: null
		});
		expect(
			suggestBooking(tx({ amountCents: 11900 }), { receipts: [r] }).taxKey,
			'income 19 %'
		).toBe('3');
	});
	it('a confirmed booking wins over every rule', () => {
		const t = tx({
			amountCents: -990,
			booking: { account: '4900', taxKey: '', confirmedAt: '2026-09-01T10:00:00Z' }
		});
		expect(isBookingConfirmed(t)).toBe(true);
		expect(suggestBooking(t, { classification: { kind: 'bank-fee' } })).toMatchObject({
			account: '4900',
			source: 'confirmed'
		});
		expect(isBookingConfirmed(tx({ booking: { account: '12', confirmedAt: 'x' } }))).toBe(false);
		expect(isBookingConfirmed(tx({}))).toBe(false);
	});
});

describe('catalogue and settings', () => {
	it('knows the common SKR 03 accounts and takes any 4–8 digit number', () => {
		expect(accountLabel('4930')).toBe('4930 Bürobedarf');
		expect(accountLabel('4711')).toBe('4711');
		expect(catalogueAccount('8400')?.automatic).toBe(19);
		expect(isAccountNumber('1200')).toBe(true);
		expect(isAccountNumber('12345678')).toBe(true);
		expect(isAccountNumber('120')).toBe(false);
		expect(isAccountNumber('12a0')).toBe(false);
		expect(searchAccounts('büro').map((a) => a.number)).toEqual(['4930']);
		expect(searchAccounts('49').every((a) => a.number.startsWith('49'))).toBe(true);
		expect(searchAccounts('', { income: true })[0].kind).toBe('income');
	});
	it('cleans the DATEV settings and falls back to the defaults', () => {
		expect(cleanDatevSettings(null)).toEqual(defaultDatevSettings());
		expect(
			cleanDatevSettings({
				consultantNumber: '12345',
				clientNumber: '7',
				fiscalYearStartMonth: '7',
				accountLength: 5,
				taxKeys: { input19: '90', reverseCharge: '', output7: 'x' },
				privateShare: { account: ' 1390 ', landline: '50', mobile: 130 }
			})
		).toEqual({
			legalForm: '',
			shareholderAccount: '',
			vatPeriod: 'quarter',
			vatBasis: 'ist',
			ownVatId: '',
			smallBusiness: false,
			suspenseAccount: '',
			rewardAccount: '2700',
			cloudCreditsAccount: '4960',
			invoiceBookings: false,
			// One digit more than the ledger accounts (#1241).
			creditorAccount: '700000',
			debtorAccount: '100000',
			cryptoCostMethod: '',
			cryptoGainAccount: '',
			cryptoLossAccount: '',
			yearEndAccounts: null,
			loanAccounts: null,
			consultantNumber: '12345',
			clientNumber: '7',
			fiscalYearStartMonth: 7,
			accountLength: 5,
			accountChart: '',
			taxKeys: { input19: '90', input7: '8', output19: '3', output7: '2', reverseCharge: '' },
			// A percentage that cannot be falls back to none.
			privateShare: { account: '1390', landline: 50, mobile: 0 }
		});
		expect(cleanDatevSettings({ consultantNumber: '999', accountLength: 9 })).toMatchObject({
			consultantNumber: '1001',
			accountLength: 4
		});
		// The suspense account (#323): an account number, or nothing.
		expect(cleanDatevSettings({ suspenseAccount: ' 1590 ' }).suspenseAccount).toBe('1590');
		expect(cleanDatevSettings({ suspenseAccount: 'Ungeklärt' }).suspenseAccount).toBe('');
		// Our own VAT ID (#354): spaces and case do not matter; anything else is none.
		expect(cleanDatevSettings({ ownVatId: 'de 123 456 789' }).ownVatId).toBe('DE123456789');
		expect(cleanDatevSettings({ ownVatId: 'keine' }).ownVatId).toBe('');
	});
	it('suggests 1200, 1210 for the bank accounts, oldest first', () => {
		expect(suggestedLedgerAccount(0)).toBe('1200');
		expect(suggestedLedgerAccount(1)).toBe('1210');
		expect(accountsInOrder([{ id: 'B' }, { id: 'A' }, { id: 'C', deleted: true }])).toEqual([
			{ id: 'A' },
			{ id: 'B' }
		]);
		expect(ledgerOf({ ledgerAccount: '1234' })).toBe('1234');
		expect(ledgerOf({ ledgerAccount: '' })).toBeNull();
	});
});

describe('a booking changed on re-import', () => {
	it('"Geprüft" removes the mark; confirming the account again does too', async () => {
		const { collection: transactions } = memoryCollection('transactions');
		const store = /** @type {any} */ ({ transactions });
		const change = { at: '2026-09-26T12:00:00Z', fromCents: 100, toCents: -100, signFlipped: true };
		const a = await transactions.put({
			bookedOn: '2026-09-01',
			amountCents: -100,
			importChange: change
		});
		const b = await transactions.put({
			bookedOn: '2026-09-01',
			amountCents: -100,
			importChange: change
		});
		await acknowledgeImportChange(store, a.id);
		expect((await transactions.get(a.id))?.importChange).toBeNull();
		const matches = memoryCollection('matches').collection;
		await confirmBooking({ ...store, matches }, b.id, { account: '4900' }, { log: false });
		expect((await transactions.get(b.id))?.importChange).toBeNull();
	});
});

describe('confirmBooking', () => {
	/** @type {any} */
	let store;
	beforeEach(async () => {
		store = {};
		for (const name of /** @type {const} */ ([
			'transactions',
			'receipts',
			'matches',
			'questions',
			'settings',
			'accounts',
			'partners',
			'events'
		])) {
			store[name] = memoryCollection(name).collection;
		}
		await setSetting(store.settings, 'matching', { companyNames: ['Muster UG'] });
	});

	/** @param {Record<string, any>} r */
	const without = (r) => {
		const rest = { ...r };
		delete rest.id;
		return rest;
	};

	it('stores the booking, teaches the vendor, and the next booking gets it as learned', async () => {
		const r = await store.receipts.put(
			without(receipt({ vendor: 'Kabelnetz Beispiel GmbH', vat: [{ rate: 19, amount: 6.38 }] }))
		);
		const t = await store.transactions.put(
			without(tx({ amountCents: -3999, counterparty: 'KABELNETZ BEISPIEL' }))
		);
		await store.matches.put({
			transactionId: t.id,
			receiptId: r.id,
			state: 'confirmed',
			score: 100,
			reasons: []
		});
		await confirmBooking(store, t.id, { account: '4925', taxKey: '9' });
		const saved = await store.transactions.get(t.id);
		expect(saved.booking).toMatchObject({ account: '4925', taxKey: '9' });
		expect(typeof saved.booking.confirmedAt).toBe('string');
		const [partner] = await store.partners.list();
		expect(partner).toMatchObject({
			name: 'Kabelnetz Beispiel GmbH',
			account: '4925',
			taxKey: '9',
			aliases: ['kabelnetz beispiel']
		});
		const next = tx({ amountCents: -3999, counterparty: 'KABELNETZ BEISPIEL' });
		expect(suggestBooking(next, { partners: await store.partners.list() })).toMatchObject({
			account: '4925',
			taxKey: '9',
			source: 'learned'
		});
		const [event] = await store.events.list();
		expect(event).toMatchObject({ kind: 'decision', action: 'booking', learned: true });
	});

	it('a private share: kept on the booking, learned for the vendor, suggested next time (#935)', async () => {
		const r = await store.receipts.put(
			without(receipt({ vendor: 'Kabelnetz Beispiel GmbH', vat: [{ rate: 19, amount: 6.38 }] }))
		);
		const t = await store.transactions.put(
			without(
				tx({ amountCents: -3999, counterparty: 'KABELNETZ BEISPIEL', purpose: 'DSL 10/2026' })
			)
		);
		await store.matches.put({
			transactionId: t.id,
			receiptId: r.id,
			state: 'confirmed',
			score: 100,
			reasons: []
		});
		const rule = { account: '1390', landline: 50, mobile: 30 };
		// Before anything is confirmed: the books' rule, by the vendor's name.
		expect(
			suggestBooking(await store.transactions.get(t.id), { privateShareRule: rule })
		).toMatchObject({
			privateShare: { percent: 50, account: '1390' },
			privateShareVia: 'landline'
		});

		await confirmBooking(store, t.id, {
			account: '4920',
			taxKey: '9',
			privateShare: { percent: 40, account: '1390' }
		});
		const saved = await store.transactions.get(t.id);
		expect(saved.booking).toMatchObject({
			account: '4920',
			taxKey: '9',
			privateShare: { percent: 40, account: '1390' }
		});
		expect(suggestBooking(saved, {})).toMatchObject({
			source: 'confirmed',
			privateShare: { percent: 40, account: '1390' },
			privateShareVia: 'confirmed'
		});
		const partners = await store.partners.list();
		expect(partners[0]).toMatchObject({ privateShare: { percent: 40, account: '1390' } });
		const next = tx({ amountCents: -3999, counterparty: 'KABELNETZ BEISPIEL' });
		expect(suggestBooking(next, { partners, privateShareRule: rule })).toMatchObject({
			account: '4920',
			privateShare: { percent: 40, account: '1390' },
			privateShareVia: 'learned'
		});

		// Booked whole on purpose: the vendor stays whole, whatever the rule says.
		await confirmBooking(store, t.id, { account: '4920', taxKey: '9', privateShare: null });
		expect((await store.transactions.get(t.id)).booking.privateShare).toBeUndefined();
		expect(
			suggestBooking(next, { partners: await store.partners.list(), privateShareRule: rule })
		).toMatchObject({ account: '4920', privateShare: null });

		// A share that cannot be is refused, and one on the expense's own account.
		await expect(
			confirmBooking(store, t.id, {
				account: '4920',
				privateShare: { percent: 120, account: '1390' }
			})
		).rejects.toThrow(/Privatanteil/);
		await expect(
			confirmBooking(store, t.id, {
				account: '4920',
				privateShare: { percent: 30, account: '4920' }
			})
		).rejects.toThrow(/anderes Konto/);
	});

	it('a transfer, a fee and money that came in get no share', () => {
		const rule = { account: '1390', landline: 50, mobile: 30 };
		const dsl = { counterparty: 'Kabelnetz Beispiel GmbH', purpose: 'DSL 10/2026' };
		expect(
			suggestBooking(tx({ amountCents: -3999, ...dsl }), {
				classification: { kind: 'bank-fee' },
				privateShareRule: rule
			}).privateShare
		).toBeNull();
		expect(
			suggestBooking(tx({ amountCents: 3999, ...dsl }), { privateShareRule: rule }).privateShare
		).toBeNull();
		expect(
			suggestBooking(tx({ amountCents: -3999, ...dsl }), { privateShareRule: rule }).privateShare
		).toEqual({ percent: 50, account: '1390' });
	});

	it('learns nothing without a receipt or for our own invoices; refuses bad numbers', async () => {
		const t = await store.transactions.put(without(tx({ amountCents: -990 })));
		await confirmBooking(store, t.id, { account: '4970' });
		expect(await store.partners.list()).toEqual([]);
		expect((await store.transactions.get(t.id)).booking.taxKey).toBe('');

		const own = await store.receipts.put(without(receipt({ vendor: 'Muster UG' })));
		const income = await store.transactions.put(without(tx({ amountCents: 11900 })));
		await store.matches.put({
			transactionId: income.id,
			receiptId: own.id,
			state: 'confirmed',
			score: 100,
			reasons: []
		});
		await confirmBooking(store, income.id, { account: '8400' });
		expect(await store.partners.list()).toEqual([]);

		await expect(confirmBooking(store, t.id, { account: '12' })).rejects.toThrow('4 bis 8');
		await expect(confirmBooking(store, t.id, { account: '4970', taxKey: 'x' })).rejects.toThrow(
			'BU-Schlüssel'
		);
	});

	it('confirms several at once with one event', async () => {
		const a = await store.transactions.put(without(tx({ amountCents: -500 })));
		const b = await store.transactions.put(without(tx({ amountCents: -990 })));
		await confirmBookings(store, [
			{ transactionId: a.id, account: '1360', taxKey: '' },
			{ transactionId: b.id, account: '4970', taxKey: '' }
		]);
		expect(isBookingConfirmed(await store.transactions.get(a.id))).toBe(true);
		expect(isBookingConfirmed(await store.transactions.get(b.id))).toBe(true);
		const events = await store.events.list();
		expect(events).toHaveLength(1);
		expect(events[0]).toMatchObject({ action: 'bookings', count: 2 });
	});
});

describe('parseRateInput: a typed rate, never off by a factor of 1000', () => {
	it('reads decimals with either mark', () => {
		expect(parseRateInput('0,0042')).toBe('0.0042');
		expect(parseRateInput('0.0042')).toBe('0.0042');
		expect(parseRateInput('1,5')).toBe('1.5');
		expect(parseRateInput('0,123')).toBe('0.123');
		expect(parseRateInput('58123,45')).toBe('58123.45');
		expect(parseRateInput('2,3450')).toBe('2.3450');
		expect(parseRateInput(' 58123 ')).toBe('58123');
		expect(parseRateInput('0')).toBe('0');
	});

	it('reads thousands separators, German and English, as the app shows them', () => {
		expect(parseRateInput('60.123,40')).toBe('60123.40');
		expect(parseRateInput('60,123.40')).toBe('60123.40');
		expect(parseRateInput('1.234.567')).toBe('1234567');
		expect(parseRateInput('1,234,567')).toBe('1234567');
		expect(parseRateInput('1.234.567,5')).toBe('1234567.5');
		expect(parseRateInput('60 123,40')).toBe('60123.40');
		expect(parseRateInput('60\u00a0123,40')).toBe('60123.40');
	});

	it("reads the locale's decimal mark before exactly three digits as decimals", () => {
		expect(parseRateInput('1,313', 'de-DE')).toBe('1.313');
		expect(parseRateInput('999,999', 'de-DE')).toBe('999.999');
		expect(parseRateInput('1.313', 'en-GB')).toBe('1.313');
		expect(parseRateInput('58.123', 'en-US')).toBe('58.123');
	});

	it("refuses the locale's thousands mark before exactly three digits: 58123 or 58.123", () => {
		for (const text of ['58.123', '1.500', '1.313']) {
			expect(() => parseRateInput(text, 'de-DE'), text).toThrow(text);
		}
		for (const text of ['58,123', '1,500', '1,313']) {
			expect(() => parseRateInput(text, 'en-GB'), text).toThrow(text);
		}
	});

	it('reads everything else the same in German and English', () => {
		for (const locale of ['de-DE', 'en-GB']) {
			expect(parseRateInput('60.123,40', locale)).toBe('60123.40');
			expect(parseRateInput('60,123.40', locale)).toBe('60123.40');
			expect(parseRateInput('1.234.567', locale)).toBe('1234567');
			expect(parseRateInput('1,234,567', locale)).toBe('1234567');
			expect(parseRateInput('0,123', locale)).toBe('0.123');
			expect(parseRateInput('0.123', locale)).toBe('0.123');
			expect(parseRateInput('1,5', locale)).toBe('1.5');
			expect(parseRateInput('2.3450', locale)).toBe('2.3450');
			expect(parseRateInput('58123,456', locale)).toBe('58123.456');
			expect(parseRateInput('58123', locale)).toBe('58123');
			expect(parseRateInput('0', locale)).toBe('0');
			expect(parseRateInput('0,000000000000000001', locale)).toBe('0.000000000000000001');
			expect(() => parseRateInput('0,0000000000000000001', locale)).toThrow();
			expect(() => parseRateInput('1,23.4', locale)).toThrow();
		}
	});

	it('refuses what is not a rate', () => {
		for (const text of [
			'',
			'abc',
			'-1',
			'1,2,3',
			'12.34.5',
			'1.234,5,6',
			'1,23.4',
			',5',
			'5,',
			'1e3'
		]) {
			expect(() => parseRateInput(text), text).toThrow('Zahl ab 0');
		}
	});
});
