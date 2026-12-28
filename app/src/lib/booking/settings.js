// What the DATEV export needs to know about the books, stored sealed under
// the settings key `datev`: the header values of a Buchungsstapel (consultant
// and client number, start of the fiscal year, length of the ledger
// accounts) and the BU keys the tax-key suggestion uses (tax-keys.js).
//
// The ledger account of each bank account ("Sachkonto" in the bookkeeping) lives
// on its `accounts` record as `ledgerAccount`, so a new bank account starts
// without one. Pure.

import { CLOUD_CREDITS_ACCOUNT, REWARD_ACCOUNT, isAccountNumber } from './skr03.js';
import { cleanYearEndAccounts } from '../holdings/year-end-accounts.js';
import { cleanLoanAccounts } from '../loans/accounts.js';
import { changedFields } from '../store/settings.js';

/**
 * @typedef {object} TaxKeys the BU keys per case; '' leaves the field empty
 * @property {string} input19 input tax 19 % (expenses)
 * @property {string} input7 input tax 7 % (expenses)
 * @property {string} output19 VAT 19 % (income)
 * @property {string} output7 VAT 7 % (income)
 * @property {string} reverseCharge §13b UStG, the recipient owes the VAT
 */

/**
 * @typedef {object} DatevSettings
 * @property {string} consultantNumber Beraternummer, 1001–9999999
 * @property {string} clientNumber Mandantennummer, 1–99999
 * @property {number} fiscalYearStartMonth 1–12; the fiscal year starts on the 1st of it
 * @property {number} accountLength Sachkontenlänge, 4–8
 * @property {'' | '03' | '04'} accountChart the chart of accounts the books use, for the DATEV
 *   header's field "Sachkontenrahmen" (#1241); '' not named: the field stays empty
 * @property {TaxKeys} taxKeys
 * @property {{ account: string, landline: number, mobile: number }} privateShare the private share of
 *   telecommunication bills in percent (private-share.js); 0: none
 * @property {LegalForm} legalForm how private payments are booked (issue #172); '' not said yet
 * @property {string} shareholderAccount a UG/GmbH's shareholder clearing account, '' until set
 * @property {'month' | 'quarter'} vatPeriod how the VAT figures are grouped (issue #195)
 * @property {string} ownVatId our own USt-IdNr (DE…), '' until set: tells our own invoices among the receipts (#354)
 * @property {'ist' | 'soll'} vatBasis when output VAT counts: when paid (Ist, the default) or on the invoice date (Soll)
 * @property {boolean} smallBusiness Kleinunternehmer (§19 UStG): no VAT charged, none deducted
 * @property {string} suspenseAccount where bookings without a confirmed account may go in the
 *   export (#323), '' until set; Belege suggests none – it is the tax adviser's to name
 * @property {string} rewardAccount where staking, earn and mining rewards are suggested (suggest.js);
 *   SKR 03 2700 unless set
 * @property {string} cloudCreditsAccount where a purchase of Aleph credits is suggested (suggest.js);
 *   SKR 03 4960 unless set
 * @property {boolean} invoiceBookings an invoice that comes before its payment is exported as two
 *   bookings, the invoice on its date and the payment on its day (#934, export/invoice-bookings.js);
 *   off by default: one line per payment, as always
 * @property {string} creditorAccount the suppliers' personal account for those bookings; one
 *   collective account, 70000 "Diverse Kreditoren", unless the tax adviser names another. A
 *   personal account has exactly one digit more than the Sachkontenlänge (`personalAccount`)
 * @property {string} debtorAccount the customers' personal account; 10000 "Diverse Debitoren" unless set
 * @property {'' | 'fifo' | 'average'} cryptoCostMethod the acquisition cost of crypto disposals (#1224):
 *   FIFO or the moving weighted average; '' not chosen here yet (holdings/settings.js `costMethodOf`
 *   then takes an earlier choice of the Bestandsliste, else FIFO)
 * @property {string} cryptoGainAccount where a realised gain went before #1230; read only to move
 *   it into `yearEndAccounts` (holdings/year-end-accounts.js)
 * @property {string} cryptoLossAccount where a realised loss went before #1230; as cryptoGainAccount
 * @property {import('../holdings/year-end-accounts.js').YearEndAccounts | null} yearEndAccounts the
 *   accounts of the realised result, the write-down/write-up and the exchange difference (#1230):
 *   a kind is booked only once saved; null until the settings page saved them once
 * @property {import('../loans/accounts.js').LoanAccounts | null} loanAccounts the accounts of a
 *   loan to the company (#1258): the liability, the interest expense, where accrued interest
 *   stands; null until the settings page saved a loan account
 */

/**
 * The collective personal accounts (#934; decided 2026-12-14 until the tax adviser decides),
 * as they are with four-digit ledger accounts.
 */
export const DEFAULT_CREDITOR_ACCOUNT = '70000';
export const DEFAULT_DEBTOR_ACCOUNT = '10000';

/**
 * A personal account for a Sachkontenlänge (#1241). DATEV: "Die Personenkontenlänge darf nur
 * 1 Stelle länger sein als die definierte Sachkontennummernlänge" – with four-digit ledger
 * accounts 10000–69999 are debtors and 70000–99999 creditors, with five digits 100000–699999
 * and 700000–999999.
 *
 * - None or a bad number: the default, with zeros at its end to that length, as DATEV
 *   lengthens account numbers (70000 → 700000). The default itself, stored from before with a
 *   longer Sachkontenlänge, is lengthened the same way: it was never a ledger account.
 * - A number with one digit more than the ledger accounts: kept.
 * - Another number as long as the ledger accounts or shorter: kept – the books put a ledger
 *   account there (a collective payables account, on the tax adviser's word).
 * - A number with more digits than a personal account can have: the default.
 *
 * @param {unknown} value
 * @param {number} accountLength 4–8
 * @param {string} fallback the default with four-digit ledger accounts
 */
export function personalAccount(value, accountLength, fallback) {
	const digits = accountLength + 1;
	const s = String(value ?? '').trim();
	if (!/^\d{4,9}$/.test(s) || s.length > digits || s === fallback) {
		return fallback.padEnd(digits, '0');
	}
	return s;
}

/**
 * SKR 03 keys as DATEV documents them; 94 for §13b is the usual key for a
 * service from abroad at 19 %, but which one applies is the tax adviser's
 * call (docs/export.md).
 *
 * @type {Readonly<TaxKeys>}
 */
export const DEFAULT_TAX_KEYS = Object.freeze({
	input19: '9',
	input7: '8',
	output19: '3',
	output7: '2',
	reverseCharge: '94'
});

/**
 * The legal form, for how a private payment from the business account is
 * booked (issue #172): a sole proprietor or partnership withdraws privately
 * (1800) and deposits (1890); a UG or GmbH has no private withdrawals – it
 * paid for its shareholder, a claim on the shareholder clearing account.
 *
 * @typedef {'' | 'sole' | 'partnership' | 'corporation'} LegalForm
 */
export const LEGAL_FORMS = /** @type {const} */ (['sole', 'partnership', 'corporation']);

/**
 * The accounts a private payment and its repayment go on, and whether it
 * must be settled; null accounts where the person has to name one.
 *
 * @param {DatevSettings} settings cleaned
 * @returns {{ payment: string | null, repayment: string | null, settle: boolean }}
 */
export function privateAccounts(settings) {
	if (settings.legalForm === 'sole' || settings.legalForm === 'partnership') {
		return { payment: '1800', repayment: '1890', settle: false };
	}
	// A UG/GmbH, or not said yet: the claim is settled by the repayment.
	const clearing =
		settings.legalForm === 'corporation' ? settings.shareholderAccount || null : null;
	return { payment: clearing, repayment: clearing, settle: true };
}

/** @returns {DatevSettings} */
export function defaultDatevSettings() {
	return {
		legalForm: /** @type {LegalForm} */ (''),
		shareholderAccount: '',
		vatPeriod: /** @type {'month' | 'quarter'} */ ('quarter'),
		vatBasis: /** @type {'ist' | 'soll'} */ ('ist'),
		ownVatId: '',
		smallBusiness: false,
		suspenseAccount: '',
		// The accounts two rules suggest (suggest.js): to be checked with the tax adviser.
		rewardAccount: REWARD_ACCOUNT,
		cloudCreditsAccount: CLOUD_CREDITS_ACCOUNT,
		// Two bookings for an invoice before its payment (#934): off until the books say so.
		invoiceBookings: false,
		creditorAccount: DEFAULT_CREDITOR_ACCOUNT,
		debtorAccount: DEFAULT_DEBTOR_ACCOUNT,
		// Crypto disposals (#1224): the method and the accounts of the realised result.
		cryptoCostMethod: /** @type {'' | 'fifo' | 'average'} */ (''),
		cryptoGainAccount: '',
		cryptoLossAccount: '',
		// The accounts of the lines for the annual accounts (#1230): none booked until saved once.
		yearEndAccounts: null,
		// The accounts of a loan to the company (#1258, loans/accounts.js): none booked until saved.
		loanAccounts: null,
		// The usual numbers for a company doing its own books; check what the bookkeeping expects.
		consultantNumber: '1001',
		clientNumber: '1',
		fiscalYearStartMonth: 1,
		accountLength: 4,
		// The chart of accounts, for the DATEV header (#1241): not named until the books say so.
		accountChart: /** @type {'' | '03' | '04'} */ (''),
		taxKeys: { ...DEFAULT_TAX_KEYS },
		// The private share of telecommunication bills (private-share.js): off
		// until an account and a percentage are set.
		privateShare: { account: '', landline: 0, mobile: 0 }
	};
}

/**
 * @param {unknown} v
 * @param {number} min
 * @param {number} max
 * @param {number} fallback
 */
function int(v, min, max, fallback) {
	const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
	return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

/** A BU key: one to four digits, or empty. @param {unknown} v @param {string} fallback */
function key(v, fallback) {
	if (v === '' || v === null) return '';
	const s = String(v ?? '').trim();
	return /^\d{1,4}$/.test(s) ? s : fallback;
}

/** An account number, or the default for none or a bad one. @param {unknown} v @param {string} fallback */
function accountOr(v, fallback) {
	const s = String(v ?? '').trim();
	return /^\d{4,8}$/.test(s) ? s : fallback;
}

/**
 * A stored value, cleaned: bad entries fall back to the defaults.
 *
 * @param {any} value
 * @returns {DatevSettings}
 */
export function cleanDatevSettings(value) {
	const d = defaultDatevSettings();
	const keys = value?.taxKeys ?? {};
	const accountLength = int(value?.accountLength, 4, 8, d.accountLength);
	return {
		legalForm: LEGAL_FORMS.includes(value?.legalForm) ? value.legalForm : '',
		shareholderAccount: /^\d{4,8}$/.test(String(value?.shareholderAccount ?? '').trim())
			? String(value.shareholderAccount).trim()
			: '',
		vatPeriod: value?.vatPeriod === 'month' ? 'month' : 'quarter',
		vatBasis: value?.vatBasis === 'soll' ? 'soll' : 'ist',
		ownVatId: (() => {
			const id = String(value?.ownVatId ?? '')
				.replace(/[\s.-]+/g, '')
				.toUpperCase();
			// Two letters for the country, then at least one digit: a word is no VAT ID.
			return /^[A-Z]{2}(?=[A-Z0-9]*\d)[A-Z0-9]{2,13}$/.test(id) ? id : '';
		})(),
		smallBusiness: value?.smallBusiness === true,
		suspenseAccount: /^\d{4,8}$/.test(String(value?.suspenseAccount ?? '').trim())
			? String(value.suspenseAccount).trim()
			: '',
		rewardAccount: accountOr(value?.rewardAccount, REWARD_ACCOUNT),
		cloudCreditsAccount: accountOr(value?.cloudCreditsAccount, CLOUD_CREDITS_ACCOUNT),
		invoiceBookings: value?.invoiceBookings === true,
		// One digit more than the ledger accounts (#1241).
		creditorAccount: personalAccount(
			value?.creditorAccount,
			accountLength,
			DEFAULT_CREDITOR_ACCOUNT
		),
		debtorAccount: personalAccount(value?.debtorAccount, accountLength, DEFAULT_DEBTOR_ACCOUNT),
		cryptoCostMethod:
			value?.cryptoCostMethod === 'fifo' || value?.cryptoCostMethod === 'average'
				? value.cryptoCostMethod
				: '',
		cryptoGainAccount: accountOr(value?.cryptoGainAccount, ''),
		cryptoLossAccount: accountOr(value?.cryptoLossAccount, ''),
		yearEndAccounts: cleanYearEndAccounts(value?.yearEndAccounts),
		loanAccounts: cleanLoanAccounts(value?.loanAccounts),
		consultantNumber: String(int(value?.consultantNumber, 1001, 9999999, 1001)),
		clientNumber: String(int(value?.clientNumber, 1, 99999, 1)),
		fiscalYearStartMonth: int(value?.fiscalYearStartMonth, 1, 12, d.fiscalYearStartMonth),
		accountLength,
		accountChart:
			value?.accountChart === '03' || value?.accountChart === '04' ? value.accountChart : '',
		taxKeys: {
			input19: key(keys.input19, d.taxKeys.input19),
			input7: key(keys.input7, d.taxKeys.input7),
			output19: key(keys.output19, d.taxKeys.output19),
			output7: key(keys.output7, d.taxKeys.output7),
			reverseCharge: key(keys.reverseCharge, d.taxKeys.reverseCharge)
		},
		privateShare: {
			account: /^\d{4,8}$/.test(String(value?.privateShare?.account ?? '').trim())
				? String(value.privateShare.account).trim()
				: '',
			landline: int(value?.privateShare?.landline, 0, 99, 0),
			mobile: int(value?.privateShare?.mobile, 0, 99, 0)
		}
	};
}

/** The two groups that are null until saved once, as groups of empty fields: so one field can be told from another. */
const NO_YEAR_END = Object.freeze({ realised: null, valuation: null, fx: null });
const NO_LOAN_ACCOUNTS = Object.freeze({ loan: '', interest: '', accrued: '' });

/**
 * What a form changed of the DATEV settings: the fields of `after` that
 * differ from `before`, the settings as the form read them – of the tax
 * keys, the private share, the loan accounts and each kind of the year-end
 * accounts only the fields changed. A writer lays these over the stored
 * record (save-settings.js) instead of writing everything it has in memory.
 *
 * @param {DatevSettings} before cleaned, as the form read them
 * @param {DatevSettings} after cleaned, as the form has them now
 * @returns {Record<string, any>} empty when nothing changed
 */
export function datevChanges(before, after) {
	/** @param {DatevSettings} d */
	const groups = (d) => ({
		...d,
		yearEndAccounts: d.yearEndAccounts ?? NO_YEAR_END,
		loanAccounts: d.loanAccounts ?? NO_LOAN_ACCOUNTS
	});
	return changedFields(groups(before), groups(after));
}

/**
 * The ledger account suggested for the n-th bank account (by creation):
 * SKR 03 1200, 1210, 1220, … – a placeholder only; the person enters the
 * number their books use.
 *
 * @param {number} index 0-based
 */
export function suggestedLedgerAccount(index) {
	return String(1200 + 10 * Math.max(0, Math.min(index, 9)));
}

/**
 * The bank accounts in the order the suggestion counts them (oldest first).
 *
 * @template {{ id: string, deleted?: boolean }} A
 * @param {A[]} accounts
 * @returns {A[]}
 */
export function accountsInOrder(accounts) {
	return accounts.filter((a) => !a.deleted).sort((a, b) => (a.id < b.id ? -1 : 1));
}

/**
 * The ledger account a bank account has, or null.
 *
 * @param {Record<string, any> | null | undefined} account
 * @returns {string | null}
 */
export function ledgerOf(account) {
	return account && isAccountNumber(account.ledgerAccount) ? String(account.ledgerAccount) : null;
}
