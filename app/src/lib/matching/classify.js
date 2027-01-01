// Transactions that need no receipt. Pure; configurable through the
// "Eigene Anweisungen" (settings key `matching`).
//
// In this order:
//   1. the person's own rules: counterparty or purpose contains a text →
//      ignore (with the reason given) or private
//   2. bank fees: booking type Abschluss, Entgelt, Mehrwertsteuerbelastung –
//      the account statement is the receipt
//   3. own transfers: the counterparty IBAN is one of our own accounts (or ends
//      like one and that account shows the counter-booking), or the
//      counterparty is our own company – neutral account 1360, no receipt
//   4. loans: a person's mark (loans/mark.js) first of all; else "Darlehen",
//      "Kredit" or "Tilgung" in the purpose, or a lender the person set up on
//      the other side and a word of repayment (#232, #1258) – the contract is
//      the receipt
// An exchange's own bookings (exchanges/kraken-sync.js) come with a
// `movement`: its fees are fees, its staking and earn rewards need no receipt
// (the statement is the receipt), and the two legs of one trade or transfer
// share a reference (`txRef`) and are an own transfer.
// An own wallet's bookings (wallets/wallet-sync.js) come with the other
// side's address: when that address is one of our own wallets, the transfer
// is an own transfer; the two legs of one transaction between our wallets
// share the hash as `txRef`. Tokens delegated to staking (movement `stake`)
// stay ours: no receipt, a kind of their own (`crypto-stake`), not 1360.
// Dust – an incoming transfer worth less than a cent – needs no receipt
// (`crypto-dust`); when its sender's address looks like one the person deals
// with, it is likely address poisoning, and the classification names that one.
// (docs/phase-0.md, "Matching"; docs/crypto.md, "Own wallets").

import { knownContract } from '../wallets/known-contracts.js';
import { payrollAccount, payrollKind } from './payroll.js';
import { mutualTwin } from './twins.js';
import { cleanPrepaidVendors } from './vendor-account.js';
import { counterpartyKey } from './partners.js';
import { compactIban, normalizeRef } from './normalize.js';
import { cosmosChainOf, normalizeAddress, walletChain } from '../wallets/chains.js';
import { isDust, isSpoofedToken } from './dust.js';
import { loanMark } from '../loans/lenders.js';
import { cleanTokenKeys } from '../wallets/fake-tokens.js';
import { isTakeoverBooking } from '../takeover/rule.js';
import { t } from '../i18n/index.js';

/** Legal forms dropped before two company names are compared. */
const LEGAL_FORMS = new Set([
	'gmbh',
	'mbh',
	'ag',
	'se',
	'ug',
	'kg',
	'ohg',
	'gbr',
	'eg',
	'ev',
	'co',
	'haftungsbeschrankt',
	'haftungsbeschraenkt',
	'ltd',
	'inc',
	'llc'
]);

/** @param {unknown} s */
function nameWords(s) {
	return String(s ?? '')
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.split(/[^a-z0-9]+/)
		.filter((w) => w && !LEGAL_FORMS.has(w));
}

/**
 * Whether `name` names our company `company`: the company's words (legal form
 * dropped), in order, inside the name. "LE SPACE UG (HAFTUNGSBESCHRAENKT)"
 * and "Le Space" are "le space UG"; "Space Cafe GmbH" is not.
 *
 * @param {unknown} name
 * @param {unknown} company
 */
export function isOwnName(name, company) {
	const needle = nameWords(company);
	const hay = nameWords(name);
	if (!needle.length || normalizeRef(needle.join('')).length < 4) return false;
	for (let i = 0; i + needle.length <= hay.length; i++) {
		if (needle.every((w, j) => hay[i + j] === w)) return true;
	}
	return false;
}

/**
 * @typedef {object} Rule a person's own instruction
 * @property {string} id
 * @property {'counterparty' | 'purpose' | 'any'} field
 * @property {string} contains
 * @property {'ignore' | 'private'} action
 * @property {string} [reason]
 */

/**
 * @typedef {object} MatchingSettings stored under the settings key `matching`
 * @property {string[]} companyNames
 * @property {string[]} ownNames the people behind the company: owners, shareholders (#231); never searched for
 * @property {string[]} employees people the company pays wages to (#233): a payment to one is a wage
 * @property {string[]} ownIbans full IBANs the person typed in
 * @property {string[]} notOwnIbans IBANs a person said are not an own account (own-iban.js, #256): not offered again
 * @property {string[]} notCompanyNames account holders a person said are not their company (holder-names.js, #29): not offered again
 * @property {Rule[]} rules
 * @property {number} graceDays a booking without a receipt is asked about only once it is older than this (0: at once)
 * @property {string[]} feeKeys bookings a person called a bank fee (`feeKey`)
 * @property {string[]} notTransfers pairs of booking ids a person said are no transfer (`transferPairKey`)
 * @property {string[]} ownTransfers pairs a person linked as the two sides of an own transfer (`transferPairKey`)
 * @property {string[]} oneSidedTransfers bookings a person confirmed as an own transfer whose other side is not in the books (#29)
 * @property {string[]} notOneSided bookings a person said are no own transfer, though their counterparty or purpose says so (#29)
 * @property {string[]} ownSwaps pairs a person linked as the two sides of a swap (`transferPairKey`, issue #170)
 * @property {Record<string, string>} swapValueFrom pair key (`ownSwaps`) → the leg a person chose to value the swap (issue #1115)
 * @property {string[]} notSwaps pairs a person said are no swap: not suggested again (swap-suggest.js, issue #1115)
 * @property {string[]} migrations a token burned by its project and its replacement, linked by a person (`transferPairKey`, issue #162)
 * @property {string[]} refundPairs `refundPairKey`: a charge and its refund a person linked (refunds.js)
 * @property {string[]} notRefunds pairs a person said are no refund
 * @property {{ name: string, openings: Record<string, number> }[]} prepaidVendors vendors a person keeps as a prepaid account, with opening balances per year (vendor-account.js)
 * @property {string[]} keptTransferReceipts `<transaction id>|<receipt id>`: an own transfer whose receipt a person said is right
 * @property {string[]} fakeTokens tokens a person marked as fake, `<chain>:<contract>` (wallets/fake-tokens.js)
 * @property {string} networkFeeAccount the account every wallet network fee takes (#305); '' = none
 * @property {string} paymentAccountLedger the account a deposit into an own balance in a payment contract
 *   (Filecoin Pay, wallets/known-contracts.js) goes on; SKR 03 1360 unless the books keep another
 */

/** Where money on the way between own accounts goes in SKR 03 (Geldtransit). */
export const DEFAULT_PAYMENT_ACCOUNT = '1360';

/** A receipt often arrives days after the debit: no question before then. */
export const DEFAULT_GRACE_DAYS = 7;
export const MAX_GRACE_DAYS = 90;

/** @param {unknown} v @returns {number} */
function graceDaysOf(v) {
	const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
	return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= MAX_GRACE_DAYS
		? n
		: DEFAULT_GRACE_DAYS;
}

/**
 * A stored value, cleaned: unknown fields dropped, bad entries left out.
 *
 * @param {any} value
 * @returns {MatchingSettings}
 */
export function cleanMatchingSettings(value) {
	const strings = (/** @type {unknown} */ v) =>
		Array.isArray(v) ? v.map((s) => String(s ?? '').trim()).filter(Boolean) : [];
	const rules = Array.isArray(value?.rules) ? value.rules : [];
	return {
		companyNames: strings(value?.companyNames),
		ownNames: strings(value?.ownNames),
		employees: strings(value?.employees),
		ownIbans: strings(value?.ownIbans)
			.map((s) => compactIban(s))
			.filter(Boolean),
		notOwnIbans: [
			...new Set(
				strings(value?.notOwnIbans)
					.map((s) => compactIban(s))
					.filter(Boolean)
			)
		].slice(-200),
		// Account holders a person said are not their company (#29): not offered again.
		notCompanyNames: [...new Set(strings(value?.notCompanyNames))].slice(-200),
		rules: rules
			.filter(
				(/** @type {any} */ r) =>
					r &&
					typeof r.contains === 'string' &&
					r.contains.trim().length >= 2 &&
					(r.action === 'ignore' || r.action === 'private')
			)
			.map((/** @type {any} */ r) => ({
				id: String(r.id ?? r.contains),
				field: r.field === 'purpose' || r.field === 'any' ? r.field : 'counterparty',
				contains: r.contains.trim(),
				action: r.action,
				reason: typeof r.reason === 'string' ? r.reason.trim() : ''
			})),
		graceDays: graceDaysOf(value?.graceDays),
		// Bookings a person called a bank fee (feeKey below): the next like it is one too.
		feeKeys: [...new Set(strings(value?.feeKeys))].slice(-200),
		// Counter-bookings a person said were no transfer (transferPairKey).
		notTransfers: [...new Set(strings(value?.notTransfers))].slice(-200),
		// Two bookings a person linked as one own transfer (issue #98): kept
		// through every run, whatever the rules find.
		ownTransfers: [...new Set(strings(value?.ownTransfers))].slice(-500),
		// An own transfer whose other account is not in the books, confirmed by a
		// person – or refused (#29): "Umbuchung vermutet" is not asked again.
		oneSidedTransfers: [...new Set(strings(value?.oneSidedTransfers))].slice(-2000),
		notOneSided: [...new Set(strings(value?.notOneSided))].slice(-2000),
		ownSwaps: [...new Set(strings(value?.ownSwaps))].slice(-500),
		// Which leg values a linked swap, where a person chose (swap-value.js, #1115).
		swapValueFrom: Object.fromEntries(
			Object.entries(
				value?.swapValueFrom && typeof value.swapValueFrom === 'object' ? value.swapValueFrom : {}
			)
				.filter(
					([k, v]) =>
						typeof v === 'string' &&
						/^[^|]{1,200}\|[^|]{1,200}$/.test(k) &&
						k.split('|').includes(v)
				)
				.slice(-500)
		),
		// Suggested swaps a person said are none (swap-suggest.js, #1115).
		notSwaps: [...new Set(strings(value?.notSwaps))].slice(-500),
		migrations: [...new Set(strings(value?.migrations))].slice(-500),
		// A charge and its refund, linked by hand, and pairs kept apart (refunds.js).
		refundPairs: [...new Set(strings(value?.refundPairs))].slice(-500),
		notRefunds: [...new Set(strings(value?.notRefunds))].slice(-500),
		prepaidVendors: cleanPrepaidVendors(value?.prepaidVendors),
		// An own transfer that keeps its receipt on purpose (Home, "Beleg ist richtig").
		keptTransferReceipts: [...new Set(strings(value?.keptTransferReceipts))].slice(-500),
		// Tokens a person marked as fake, by chain and contract.
		fakeTokens: cleanTokenKeys(value?.fakeTokens),
		// The account every wallet network fee takes, confirmed once (#305); '' = none.
		networkFeeAccount: /^\d{4,8}$/.test(String(value?.networkFeeAccount ?? '').trim())
			? String(value.networkFeeAccount).trim()
			: '',
		// Where a deposit into an own balance in a payment contract goes; 1360 unless said.
		paymentAccountLedger: /^\d{4,8}$/.test(String(value?.paymentAccountLedger ?? '').trim())
			? String(value.paymentAccountLedger).trim()
			: DEFAULT_PAYMENT_ACCOUNT
	};
}

/**
 * Two bookings as one key, whichever comes first.
 *
 * @param {string} a
 * @param {string} b
 */
export function transferPairKey(a, b) {
	return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/**
 * Whether a booking may be a bank fee learned from another (#320): nobody but
 * the bank on the other side, and no invoice, customer or contract in its
 * purpose. A vendor's monthly direct debit is neither, whatever its words.
 *
 * @param {Record<string, any>} tx
 */
export function looksLikeBankFee(tx) {
	const counterparty = String(tx.counterparty ?? '');
	const onlyBank = !counterparty.trim() || BANK_NAME.test(counterparty);
	return onlyBank && !INVOICE_WORDS.test(String(tx.purpose ?? ''));
}

/**
 * Learned bank fees that went wrong (#320): keys learned before the check
 * from a vendor's debit or an invoice, and the bookings they reach that do
 * not look like a fee. Those bookings ask for a receipt again by themselves;
 * a key that reaches nothing but such bookings is one to forget.
 *
 * @param {Record<string, any>[]} transactions
 * @param {string[]} feeKeys
 * @returns {{ bookings: Record<string, any>[], keys: string[] }}
 */
export function wrongFeeKeys(transactions, feeKeys) {
	const learned = new Set(feeKeys);
	/** @type {Map<string, { fee: number, other: Record<string, any>[] }>} */
	const byKey = new Map();
	for (const tx of transactions) {
		if (tx.deleted) continue;
		const key = feeKey(tx);
		if (!key || !learned.has(key)) continue;
		const entry = byKey.get(key) ?? { fee: 0, other: [] };
		if (looksLikeBankFee(tx)) entry.fee++;
		else entry.other.push(tx);
		byKey.set(key, entry);
	}
	const bookings = [...byKey.values()].flatMap((e) => e.other);
	const keys = [...byKey.entries()]
		.filter(([, e]) => e.other.length > 0 && e.fee === 0)
		.map(([k]) => k);
	return { bookings, keys };
}

/**
 * What makes two bank fees "the same" for learning: the account and the
 * purpose's words, without digits (dates and numbers change every month).
 *
 * @param {Record<string, any>} tx
 * @returns {string} '' when the purpose has no words to go by
 */
export function feeKey(tx) {
	const words = counterpartyKey(tx.purpose);
	return words ? `${tx.accountId ?? ''}|${words}` : '';
}

/**
 * @typedef {object} ClassifyContext
 * @property {string[]} companyNames
 * @property {string[]} [employees] names on the employees list (Einstellungen, #233)
 * @property {Set<string>} ownIbans compact IBANs: typed in, or resolved from the accounts
 * @property {Map<string, string[]>} ownLast4 last four digits → ids of our accounts whose full IBAN we do not keep (Hibiscus hands out only those)
 * @property {(tx: Record<string, any>, accountIds: string[]) => boolean} [mirrored] whether one of those accounts booked the same amount the other way within a few days
 * @property {Rule[]} rules
 * @property {number} [graceDays] see grace.js
 * @property {Set<string>} [feeKeys] learned bank fees (feeKey)
 * @property {string} [paymentAccountLedger] the account of a deposit into a payment contract (settings); 1360 without
 * @property {(tx: Record<string, any>) => Record<string, any>[]} [counterBookings] bookings on our other accounts with the opposite amount within a few days
 * @property {(tx: Record<string, any>) => { account: Record<string, any>, other: Record<string, any> | null } | null} [cardOf]
 *   a bank debit that settles one of our credit cards (#382): the card's account, and its settlement line where it has one
 * @property {(tx: Record<string, any>) => Record<string, any>[]} [sameReference] bookings on our other accounts with the same reference or transaction hash, the other way (context.js)
 * @property {Set<string>} [notTransfers] pairs a person said are no transfer (transferPairKey)
 * @property {Set<string>} [oneSided] bookings a person confirmed as an own transfer whose other side is not in the books (#29)
 * @property {Set<string>} [notOneSided] bookings a person said are no own transfer (#29)
 * @property {(tx: Record<string, any>) => { other: Record<string, any>, role: 'charge' | 'refund', full: boolean, manual: boolean } | null} [refundOf] a charge's refund or a refund's charge (refunds.js)
 * @property {(r: Record<string, any>) => boolean} [prepaidReceipt] a statement of a confirmed prepaid vendor: covered by its account
 * @property {(tx: Record<string, any>) => { address: string, credits: number } | null} [alephPurchaseOf] the purchase of Aleph credits this booking paid, by its transaction (aleph/aleph.js)
 * @property {(tx: Record<string, any>) => string | null} [prepaidVendorOf] the confirmed prepaid vendor a payment tops up (vendor-account.js)
 * @property {(tx: Record<string, any>) => Record<string, any> | null} [linkedTransfer] the booking a person linked as this one's other side (context.js)
 * @property {(tx: Record<string, any>) => Record<string, any>[]} [bridgeCounterparts] the other side of a bridge transfer on another own wallet (context.js)
 * @property {(tx: Record<string, any>) => Record<string, any> | null} [ibanCounterpart] the other side of an own transfer by IBAN, on the account that IBAN names (context.js, #176)
 * @property {(tx: Record<string, any>) => boolean} [ibanCounterpartMissing] that account is in the books, and no booking there fits
 * @property {(tx: Record<string, any>) => Record<string, any> | null} [linkedMigration] a burned token's replacement, or the burn a replacement is for (#162)
 * @property {(tx: Record<string, any>) => Record<string, any> | null} [linkedSwap] the booking a person linked as this one's other side of a swap (context.js)
 * @property {(tx: Record<string, any>) => import('./context.js').CrossSwapSide | null} [crossSwapOf] a swap across chains this booking is a side of (context.js, issue #170)
 * @property {Map<string, Map<string, string>>} [ownAddresses] `<chain>:<address>` (normalised) of our own wallets → their accounts by asset ('' = the first)
 * @property {(tx: Record<string, any>) => string | null} [lookalikeOf] a known address the booking's other side looks like, but is not
 * @property {(tx: Record<string, any>) => { kind: string, name: string, alias: string } | null} [addressKindOf] what a person said the booking's address is (partners.js)
 * @property {(tx: Record<string, any>) => boolean} [fakeToken] a transfer of a token a person marked as fake (wallets/fake-tokens.js)
 * @property {(id: string) => string | null} [lenderName] a lender's name by id
 * @property {(tx: Record<string, any>) => boolean} [beforeTakeover] moved before its account was taken over (takeover/takeover.js)
 * @property {(tx: Record<string, any>) => import('../loans/lenders.js').Lender | null} [lenderOf] the lender on the booking's other side (loans/lenders.js)
 */

/**
 * @typedef {object} Classification
 * @property {'rule-ignore' | 'rule-private' | 'bank-fee' | 'own-transfer' | 'loan' | 'wage' | 'payroll-tax' | 'social-security' | 'tax-payment' | 'crypto-reward' | 'crypto-stake' | 'crypto-dust' | 'token-spam' | 'crypto-swap' | 'token-burn' | 'token-migration' | 'refund' | 'prepaid-topup' | 'before-takeover' | 'takeover'} kind
 *   `before-takeover`: moved before the account was taken over – not the company's, out of the books;
 *   `takeover`: what a taken-over account held, come in at that moment (takeover/takeover.js)
 *   `token-burn`: tokens burned in the token project's transaction, not the person's (#162);
 *   `token-migration`: such a burn and its replacement, linked by a person
 *   `token-spam`: a fake token's transfer on an own wallet – address poisoning (dust.js `isSpoofedToken`),
 *   or a token a person marked as fake (`via` manual);
 *   `crypto-dust`: an incoming wallet transfer worth less than a cent
 *   `crypto-stake`: tokens delegated to staking (or back); no receipt, and not
 *   on 1360: the return at the end of an unbonding is no transaction, so a
 *   transit account would never balance
 * @property {string} [reason] the person's own words, for a rule
 * @property {string} [account] SKR 03 account, where one is known
 * @property {string} [ruleId]
 * @property {'counterparty' | 'purpose' | 'any'} [ruleField] what the rule looked at
 * @property {string} [ruleContains] the rule's text
 * @property {'swap' | 'transfer' | 'receipt' | 'own'} [storage] a wallet's network fee that is a NEAR storage
 *   deposit: what it was for (the explanation says so)
 * @property {'iban' | 'mirrored' | 'company' | 'one-sided' | 'counter-booking' | 'reference' | 'own-address' | 'address' | 'custodian' | 'payment-contract' | 'aleph-purchase' | 'bridge' | 'cross-chain' | 'manual' | 'card' | 'card-settlement' | 'booking-type' | 'bank-code' | 'fee-words' | 'learned' | 'exchange-fee' | 'network-fee' | 'employee' | 'wage-words' | 'tax-office' | 'tax-number' | 'municipality' | 'insurer' | 'lender'} [via] how an own transfer, a bank fee or a loan was recognised
 * @property {string} [lender] for a loan: the lender's name
 * @property {'interest'} [part] for a loan: money out that pays interest, not the loan back (#1258)
 * @property {number} [interestCents] for a loan: the part of a payment that is interest, in cents,
 *   while the rest pays the loan back – a person's word (loans/mark.js)
 * @property {string} [lenderId] for a loan: the lender, where a person marked it or the other side is one (loans/lenders.js)
 * @property {string} [address] our own wallet's address, for via 'own-address'
 * @property {string} [vendor] the prepaid vendor, for kind 'prepaid-topup'
 * @property {number} [credits] the Aleph credits bought, for a 'prepaid-topup' via 'aleph-purchase'
 * @property {import('./payroll.js').TaxKind} [tax] which tax, for 'tax-payment' and 'payroll-tax' (#233)
 * @property {string | null} [period] the period a wage, tax or contribution is for: `2025-12`, `2025-Q4`, `2024`
 * @property {string} [employee] for a wage: the name on the employees list
 * @property {string} [insurer] for contributions: who receives them
 * @property {'charge' | 'refund' | 'send' | 'arrival'} [role] which side this is: of a refund pair, or of a swap across chains
 * @property {string} [chain] the other wallet's chain: an IBC receiver's (via 'own-address'), a bridge's other side (via 'bridge')
 * @property {string} [lookalike] for dust: the known address its sender's looks like
 * @property {string} [receiver] for a swap across chains: where its result goes
 * @property {boolean} [targetMissing] for a swap across chains: the receiver is ours, but not in the books
 * @property {string} [searchedOn] for a swap across chains: the day its arrival was looked for and not found
 * @property {number} [candidates] for a swap across chains: how many arrivals fit
 * @property {string} [counterBookingId] the other side of a transfer, for via 'counter-booking'
 * @property {string} [counterAccountId]
 * @property {string} [counterDay] YYYY-MM-DD
 * @property {string} [sign] what besides the amount says transfer: a word from the purpose, or our company name
 * @property {string} [ibanLast4] the counterparty account's last four, for an own transfer by IBAN
 * @property {boolean} [counterMissing] an own transfer by IBAN whose account is in the books, but no booking there fits
 * @property {string} [company] our company name the counterparty matched
 * @property {string} [bookingType] for a bank fee
 * @property {string} [bankCode] for a bank fee by its ISO 20022 code
 * @property {string} [feeWord] for a bank fee by the words of its purpose
 */

// `FEE`: the kind of a Wise entry's code (bank/camt.js, issue #218).
const BANK_FEE = /abschluss|entgelt|mehrwertsteuerbelast|kontof(?:u|ü)hrung|^fee$/i;
/** ISO 20022 families and sub-families that mean a charge (BkTxCd, CAMT). */
const FEE_CODES = new Set(['CHRG', 'FEES', 'COMM']);
/** A fee in the purpose, when no one but the bank is on the other side. */
const FEE_WORDS =
	/geb(?:ü|ue)hr|entgelt|kontof(?:ü|ue|u)hrung|\bfees?\b|\bcharges?\b|\bplan fee\b|\bsubscription fee\b/i;
/** A counterparty that is a bank, not a vendor. */
/**
 * A purpose that names an invoice, a customer or a contract: a vendor's
 * bill, never the bank's own fee (#320). `Rechnung 02/2025`, `RE-123`,
 * `K-NR. 000000001`, `Kundennummer`, `Vertrag`, `Invoice`.
 */
const INVOICE_WORDS =
	/\b(rechnung|rg\.|re-?nr|re-\d|invoice|kundennr|kunden-?nr|kundennummer|k-?nr|vertrag|vertragsnr|mandat)/i;

const BANK_NAME =
	/\bbank\b|gemeinschaftsbank|revolut|sparkasse|volksbank|raiffeisen|\bgls\b|\bn26\b|qonto|commerzbank|postbank/i;
/**
 * A purpose that names a loan (#232): "Darlehen", "Gesellschafterdarlehen",
 * "Kredit von …", "Tilgung". Not "Kreditkarte" or "Kreditor".
 */
const LOAN = /darlehen|\bkredit\b|\btilgung\b|\bloan\b/i;
/**
 * Words that mean a loan only with a lender on the other side: a
 * "Rückzahlung" to anybody else is a refund.
 */
const LENDER_WORDS = /r(?:ü|ue)ckzahlung|r(?:ü|ue)ckf(?:ü|ue)hrung|\brepayment\b/i;
/**
 * Words that mean a payment of interest, with a lender on the other side:
 * "Zinsen", "Darlehenszinsen", "Zinszahlung", "interest" – not "zinslos" or
 * "zinsfrei".
 */
const LOAN_INTEREST = /zins(?!los|frei)|\binterest\b/i;
/** A purpose or name that says money moves between one's own accounts. */
const TRANSFER_WORDS =
	/umbuchung|übertrag|uebertrag|\btransfer\b|top.?up|aufladung|einzahlung|eigenes konto|own account/i;

/**
 * What besides the amount says a booking is a transfer: a transfer word in
 * its purpose or counterparty, or our company as counterparty.
 *
 * @param {Record<string, any>} tx
 * @param {string[]} companyNames
 * @returns {string | null}
 */
function transferSign(tx, companyNames) {
	// A deposit or withdrawal of euros on an exchange: money from or to a bank.
	if (tx.source === 'kraken' && tx.movement === 'transfer' && !tx.quantity) return 'Kraken';
	// A credit card's statement line that settles it from the bank (#382, bank/card-csv.js).
	if (tx.bookingType === 'Kartenausgleich') return 'Kartenausgleich';
	const text = `${tx.purpose ?? ''} ${tx.counterparty ?? ''}`;
	const word = TRANSFER_WORDS.exec(text)?.[0];
	if (word) return word;
	return companyNames.find((c) => isOwnName(String(tx.counterparty ?? ''), c)) ?? null;
}

/**
 * What the other side says: its counterparty account is this booking's
 * account (a full IBAN we know, or the last four digits of this account).
 * The same name on both sides is no sign on its own: a vendor who refunds
 * to the other account looks alike (see `ownNameCandidate` in view.js).
 *
 * @param {Record<string, any>} tx
 * @param {Record<string, any>} other
 * @param {ClassifyContext} ctx
 * @returns {string | null}
 */
function pairSign(tx, other, ctx) {
	const iban = compactIban(other.counterpartyIban);
	if (iban && ctx.ownIbans.has(iban)) return t('messages.classify.ownAccount');
	if (iban && (ctx.ownLast4.get(iban.slice(-4)) ?? []).includes(String(tx.accountId))) {
		return t('messages.classify.ownAccount');
	}
	return null;
}

/**
 * The bookings that could be this one's other side as an own transfer: the
 * same amount the other way on another account within days, not refused by
 * the person, and with a word or name that says transfer.
 *
 * @param {Record<string, any>} tx
 * @param {ClassifyContext} ctx
 * @returns {{ o: Record<string, any>, sign: string }[]}
 */
function signedCounterBookings(tx, ctx) {
	return (
		(ctx.counterBookings?.(tx) ?? [])
			.filter((o) => !ctx.notTransfers?.has(transferPairKey(String(tx.id), String(o.id))))
			// A booking has one other side: one linked by hand to another is taken (#29).
			.filter((o) => {
				const linked = ctx.linkedTransfer?.(o);
				return !linked || String(linked.id) === String(tx.id);
			})
			.map((o) => ({
				o,
				sign:
					transferSign(tx, ctx.companyNames) ??
					transferSign(o, ctx.companyNames) ??
					pairSign(tx, o, ctx)
			}))
			.filter((x) => Boolean(x.sign))
			.map((x) => /** @type {{ o: Record<string, any>, sign: string }} */ (x))
	);
}

/**
 * The counter-bookings with a sign, and the one twin both sides pick where
 * several fit (issue #176: told apart by purpose, then date).
 *
 * @param {Record<string, any>} tx
 * @param {ClassifyContext} ctx
 * @returns {{ signed: { o: Record<string, any>, sign: string }[], twin: Record<string, any> | null }}
 */
function counterBookingsOf(tx, ctx) {
	const signed = signedCounterBookings(tx, ctx);
	const twin =
		signed.length > 1
			? mutualTwin(
					tx,
					signed.map((x) => x.o),
					(o) => signedCounterBookings(o, ctx).map((x) => x.o)
				)
			: null;
	return { signed, twin };
}

/**
 * Words that say a booking moves money between one's own accounts and
 * nothing else. "Transfer", "Top-up", "Einzahlung" pair a counter-booking,
 * but alone they are as often a vendor's top-up or a customer's payment.
 */
const OWN_TRANSFER_WORDS = /umbuchung|übertrag|uebertrag|eigenes konto|own account/i;

/**
 * What says a booking with no counter-booking is an own transfer (#29): our
 * company as its counterparty, or "Umbuchung" in its purpose; null when a
 * person said it is none.
 *
 * @param {Record<string, any>} tx
 * @param {ClassifyContext} ctx
 * @returns {{ sign: string, company?: string } | null}
 */
function oneSidedSign(tx, ctx) {
	if (ctx.notOneSided?.has(String(tx.id))) return null;
	const company = ctx.companyNames.find((c) => isOwnName(String(tx.counterparty ?? ''), c));
	if (company) return { sign: company, company };
	const word = OWN_TRANSFER_WORDS.exec(`${tx.purpose ?? ''} ${tx.counterparty ?? ''}`)?.[0];
	return word ? { sign: word } : null;
}

/**
 * What the engine asks about a booking no rule covers, where it looks like
 * an own transfer (#29):
 *   - `transfer-candidates`: several bookings on our other accounts fit as its
 *     other side, and nothing tells them apart – which one is it?
 *   - `transfer-unpaired`: our company or "Umbuchung", but no other side in the
 *     books – "Umbuchung vermutet – Gegenkonto nicht importiert".
 * Only for a booking `classifyTransaction` left uncovered; null for one that
 * does not look like a transfer.
 *
 * @param {Record<string, any>} tx
 * @param {ClassifyContext} ctx
 * @returns {{ kind: 'transfer-candidates', candidates: Record<string, any>[] } | { kind: 'transfer-unpaired', sign: string, company?: string } | null}
 */
export function transferQuestionOf(tx, ctx) {
	const { signed, twin } = counterBookingsOf(tx, ctx);
	if (signed.length > 1 && !twin)
		return { kind: 'transfer-candidates', candidates: signed.map((x) => x.o) };
	if (signed.length) return null;
	const suspected = oneSidedSign(tx, ctx);
	return suspected ? { kind: 'transfer-unpaired', ...suspected } : null;
}

/** The zero address and the usual "dead" one, where tokens are destroyed. @param {unknown} a */
const isBurnTarget = (a) =>
	[`0x${'0'.repeat(40)}`, `0x${'0'.repeat(36)}dead`].includes(String(a ?? '').toLowerCase());

/**
 * Whether a transaction needs no receipt, and why; null when it needs one.
 *
 * @param {Record<string, any>} tx a transactions record
 * @param {ClassifyContext} ctx
 * @returns {Classification | null}
 */
export function classifyTransaction(tx, ctx) {
	const counterparty = String(tx.counterparty ?? '');
	const purpose = String(tx.purpose ?? '');
	// Moved before the account became the company's (takeover/takeover.js): not in
	// the books at all, whatever it looks like or was marked as.
	if (ctx.beforeTakeover?.(tx)) return { kind: 'before-takeover' };
	// A person said this booking belongs to a lender's loan (#1258): that holds.
	const marked = loanMark(tx);
	if (marked) {
		const name = ctx.lenderName?.(marked.lenderId);
		return {
			kind: 'loan',
			via: 'manual',
			lenderId: marked.lenderId,
			...(name ? { lender: name } : {}),
			...(marked.interest ? { part: /** @type {const} */ ('interest') } : {}),
			...(marked.interestCents ? { interestCents: marked.interestCents } : {})
		};
	}
	// What a taken-over account held, come in against a ledger account: an
	// acquisition at its value, never the other side of a transfer.
	if (isTakeoverBooking(tx)) return { kind: 'takeover' };
	// A person marked its token as fake, by chain and contract: that holds.
	if (ctx.fakeToken?.(tx)) {
		const lookalike = ctx.lookalikeOf?.(tx);
		return { kind: 'token-spam', via: 'manual', ...(lookalike ? { lookalike } : {}) };
	}
	for (const rule of ctx.rules) {
		const needle = rule.contains.toLowerCase();
		const inName = counterparty.toLowerCase().includes(needle);
		const inPurpose = purpose.toLowerCase().includes(needle);
		const hit =
			rule.field === 'counterparty'
				? inName
				: rule.field === 'purpose'
					? inPurpose
					: inName || inPurpose;
		if (hit) {
			return {
				kind: rule.action === 'private' ? 'rule-private' : 'rule-ignore',
				reason: rule.reason || rule.contains,
				ruleId: rule.id,
				ruleField: rule.field,
				ruleContains: rule.contains
			};
		}
	}
	// Linked by hand as the two sides of an own transfer: that holds.
	const linked = ctx.linkedTransfer?.(tx);
	if (linked) {
		return {
			kind: 'own-transfer',
			account: '1360',
			via: 'manual',
			counterBookingId: String(linked.id),
			counterAccountId: String(linked.accountId ?? ''),
			counterDay: String(linked.bookedOn ?? '')
		};
	}
	// A token burned by its project and its replacement, linked by a person (#162).
	const migrated = ctx.linkedMigration?.(tx);
	if (migrated) {
		return {
			kind: 'token-migration',
			via: 'manual',
			counterBookingId: String(migrated.id),
			counterAccountId: String(migrated.accountId ?? ''),
			counterDay: String(migrated.bookedOn ?? '')
		};
	}
	// Burned in the project's transaction, not the person's: no payment to anyone.
	if (tx.movedByOther && Number(tx.amountCents ?? 0) <= 0 && isBurnTarget(tx.counterpartyAddress)) {
		return { kind: 'token-burn' };
	}
	// Linked by hand as the two sides of a swap (issue #170).
	const swappedWith = ctx.linkedSwap?.(tx);
	if (swappedWith) {
		return {
			kind: 'crypto-swap',
			via: 'manual',
			counterBookingId: String(swappedWith.id),
			counterAccountId: String(swappedWith.accountId ?? ''),
			counterDay: String(swappedWith.bookedOn ?? '')
		};
	}
	// A swap across chains planned in an IBC memo, its result to an own wallet
	// (issue #170): a swap, not a payment; paired with its arrival where one fits.
	const cross = ctx.crossSwapOf?.(tx);
	if (cross) {
		return {
			kind: 'crypto-swap',
			via: 'cross-chain',
			role: cross.role,
			chain: cross.chain,
			receiver: cross.receiver,
			candidates: cross.candidates,
			...(cross.targetMissing ? { targetMissing: true } : {}),
			...(cross.searchedOn ? { searchedOn: cross.searchedOn } : {}),
			...(cross.other
				? {
						counterBookingId: String(cross.other.id),
						counterAccountId: String(cross.other.accountId ?? ''),
						counterDay: String(cross.other.bookedOn ?? '')
					}
				: {})
		};
	}
	// A charge and its refund (refunds.js): a full refund covers both; a
	// partial one covers the refund, and the charge still needs its receipt.
	const refund = ctx.refundOf?.(tx);
	if (refund && (refund.full || refund.role === 'refund')) {
		return {
			kind: 'refund',
			role: refund.role,
			via: refund.manual ? 'manual' : 'counter-booking',
			counterBookingId: String(refund.other.id),
			counterAccountId: String(refund.other.accountId ?? ''),
			counterDay: String(refund.other.bookedOn ?? '')
		};
	}
	// A top-up of a prepaid account the person keeps (vendor-account.js): the
	// vendor's statements of what the credit was used for are its receipts.
	const prepaid = ctx.prepaidVendorOf?.(tx);
	if (prepaid) return { kind: 'prepaid-topup', vendor: prepaid };
	const wallet = walletChain(tx.source);
	if (tx.movement === 'fee') {
		// A NEAR storage deposit says what it was for (wallets/wallet-sync.js storageOf).
		const storage = wallet ? storageFor(tx) : null;
		return {
			kind: 'bank-fee',
			via: wallet ? 'network-fee' : 'exchange-fee',
			...(storage ? { storage } : {})
		};
	}
	// The payment of a purchase of Aleph credits, known by the transaction Aleph
	// names for it. Aleph issues no invoice: the account's monthly statement
	// (aleph/aleph.js) is the document. Only what left the books pays.
	if (Number(tx.amountCents ?? 0) <= 0) {
		const bought = ctx.alephPurchaseOf?.(tx);
		if (bought) {
			return {
				kind: 'prepaid-topup',
				vendor: 'Aleph Cloud',
				via: 'aleph-purchase',
				address: bought.address,
				credits: bought.credits
			};
		}
	}
	if (tx.movement === 'reward') return { kind: 'crypto-reward' };
	if (wallet && tx.movement === 'stake') return { kind: 'crypto-stake' };
	if (BANK_FEE.test(String(tx.bookingType ?? ''))) {
		return { kind: 'bank-fee', via: 'booking-type', bookingType: String(tx.bookingType) };
	}
	const code = String(tx.bankCode ?? '');
	if (code && code.split('/').some((c) => FEE_CODES.has(c.toUpperCase()))) {
		return { kind: 'bank-fee', via: 'bank-code', bankCode: code };
	}
	const onlyBank = !counterparty.trim() || BANK_NAME.test(counterparty);
	// A learned fee only where the booking looks like one (#320): no vendor of
	// its own, no invoice in its purpose. Its purpose words alone, dates and
	// numbers dropped, made every month's invoice of one vendor a "fee".
	const key = feeKey(tx);
	if (key && ctx.feeKeys?.has(key) && looksLikeBankFee(tx)) {
		return { kind: 'bank-fee', via: 'learned' };
	}
	const word = Number(tx.amountCents ?? 0) < 0 && onlyBank ? FEE_WORDS.exec(purpose)?.[0] : null;
	if (word) return { kind: 'bank-fee', via: 'fee-words', feeWord: word };
	const iban = compactIban(tx.counterpartyIban);
	if (iban && ctx.ownIbans.has(iban)) {
		// Its other side on that account, where the books have it (issue #176).
		const other = ctx.ibanCounterpart?.(tx);
		return {
			kind: 'own-transfer',
			account: '1360',
			via: 'iban',
			ibanLast4: iban.slice(-4),
			...(other
				? {
						counterBookingId: String(other.id),
						counterAccountId: String(other.accountId ?? ''),
						counterDay: String(other.bookedOn ?? '')
					}
				: ctx.ibanCounterpartMissing?.(tx)
					? { counterMissing: true }
					: {})
		};
	}
	// The other side of an own transfer that names this account's IBAN – the
	// receiving bank often gives no IBAN of the sender (issue #176).
	const byIban = ctx.ibanCounterpart?.(tx);
	if (byIban && !ctx.notTransfers?.has(transferPairKey(String(tx.id), String(byIban.id)))) {
		return {
			kind: 'own-transfer',
			account: '1360',
			via: 'counter-booking',
			counterBookingId: String(byIban.id),
			counterAccountId: String(byIban.accountId ?? ''),
			counterDay: String(byIban.bookedOn ?? ''),
			sign: t('messages.classify.ibanOnOtherSide')
		};
	}
	// Four digits alone match a vendor's IBAN one time in 10 000: only with the
	// counter-booking on that account.
	const last4 = iban ? ctx.ownLast4.get(iban.slice(-4)) : undefined;
	if (last4?.length && ctx.mirrored?.(tx, last4)) {
		return { kind: 'own-transfer', account: '1360', via: 'mirrored', ibanLast4: iban.slice(-4) };
	}
	// The other side on one of our accounts: the same amount the other way within
	// a few days, and a word or name that says transfer on either side. Exactly
	// one such booking, or none is taken: two 200,00 in one week are a question.
	const unpaired = (/** @type {Record<string, any>} */ o) =>
		!ctx.notTransfers?.has(transferPairKey(String(tx.id), String(o.id)));
	// A swap on a DEX (issue #115): one asset given, another got, in one
	// transaction. The transaction in the block explorer is the receipt; the
	// legs, where both are booked, relate as Tausch by their hash.
	if (wallet && tx.movement === 'trade') return { kind: 'crypto-swap' };
	// The other side by reference, whatever the euro amounts: the other leg of a
	// trade (same refid), or the wallet that received a withdrawal (same hash).
	const sameRef = (ctx.sameReference?.(tx) ?? []).filter(unpaired);
	if (sameRef.length === 1) {
		const [o] = sameRef;
		return {
			kind: 'own-transfer',
			account: '1360',
			via: 'reference',
			counterBookingId: String(o.id),
			counterAccountId: String(o.accountId ?? ''),
			counterDay: String(o.bookedOn ?? ''),
			sign:
				tx.txRef && o.txRef && tx.txRef === o.txRef
					? `Ref. ${tx.txRef}`
					: 'gleicher Transaktions-Hash'
		};
	}
	// To or from one of our own wallets.
	const address =
		wallet && tx.counterpartyAddress ? normalizeAddress(wallet, tx.counterpartyAddress) : '';
	// By chain and address: an EVM address is the same on every EVM chain, and
	// being ours on Base says nothing about Ethereum.
	// The other side's account of the same asset: USDC goes to the USDC account.
	// An IBC transfer names its receiver on the other chain: looked up there,
	// by the address's bech32 prefix (issue #98).
	const ibc =
		wallet?.kind === 'cosmos' && tx.counterpartyAddress
			? cosmosChainOf(String(tx.counterpartyAddress))
			: null;
	const lookupChain = ibc && ibc.id !== tx.source ? ibc : null;
	const own = address
		? ctx.ownAddresses?.get(
				lookupChain
					? `${lookupChain.id}:${normalizeAddress(lookupChain, String(tx.counterpartyAddress))}`
					: `${tx.source}:${address}`
			)
		: undefined;
	const ownAccount = own ? (own.get(String(tx.asset ?? '')) ?? own.get('')) : undefined;
	if (ownAccount && ownAccount !== tx.accountId) {
		return {
			kind: 'own-transfer',
			account: '1360',
			via: 'own-address',
			address,
			counterAccountId: ownAccount,
			...(lookupChain ? { chain: lookupChain.id } : {})
		};
	}
	// Over a bridge to or from another own wallet: the same asset, the
	// quantity less the bridge's fee, within days (context.js bridgeCounterparts).
	const bridged = (ctx.bridgeCounterparts?.(tx) ?? []).filter(unpaired);
	if (bridged.length === 1) {
		const [o] = bridged;
		return {
			kind: 'own-transfer',
			account: '1360',
			via: 'bridge',
			counterBookingId: String(o.id),
			counterAccountId: String(o.accountId ?? ''),
			counterDay: String(o.bookedOn ?? ''),
			chain: String(o.source ?? '')
		};
	}
	// A fake token's transfer (address poisoning): no payment, and a warning.
	if (isSpoofedToken(tx)) {
		const lookalike = ctx.lookalikeOf?.(tx);
		return { kind: 'token-spam', ...(lookalike ? { lookalike } : {}) };
	}
	if (isDust(tx)) {
		const lookalike = ctx.lookalikeOf?.(tx);
		return { kind: 'crypto-dust', ...(lookalike ? { lookalike } : {}) };
	}
	const { signed, twin } = counterBookingsOf(tx, ctx);
	if (signed.length === 1 || twin) {
		const { o, sign } = twin
			? /** @type {{ o: Record<string, any>, sign: string }} */ (
					signed.find((x) => x.o.id === twin.id)
				)
			: signed[0];
		return {
			kind: 'own-transfer',
			account: '1360',
			via: 'counter-booking',
			counterBookingId: String(o.id),
			counterAccountId: String(o.accountId ?? ''),
			counterDay: String(o.bookedOn ?? ''),
			sign: /** @type {string} */ (sign)
		};
	}
	// The bank's debit that settles one of our credit cards (#382): the card's
	// number ends in it, and a card word says so – its settlement line linked
	// where the card's statement has one.
	const card = ctx.cardOf?.(tx);
	if (card) {
		return {
			kind: 'own-transfer',
			account: '1360',
			via: 'card',
			ibanLast4: String(card.account.ibanLast4 ?? ''),
			counterAccountId: String(card.account.id),
			...(card.other
				? { counterBookingId: String(card.other.id), counterDay: String(card.other.bookedOn ?? '') }
				: {})
		};
	}
	// A card's settlement line whose debit is not in the books: no receipt either.
	if (tx.bookingType === 'Kartenausgleich' && Number(tx.amountCents ?? 0) > 0) {
		return { kind: 'own-transfer', account: '1360', via: 'card-settlement' };
	}
	// Several counter-bookings fit and nothing tells them apart (#29): no
	// guess, and no other rule covers it – the engine asks which one it is.
	if (signed.length > 1) return null;
	// Our company or "Umbuchung", but no other side on any of our accounts
	// (#29): an own transfer is likely, the other account's statement is not in
	// the books. Not covered silently: once a person confirms it, or once its
	// other side arrives (then the counter-booking above takes it).
	const suspected = oneSidedSign(tx, ctx);
	if (suspected) {
		if (!ctx.oneSided?.has(String(tx.id))) return null;
		return {
			kind: 'own-transfer',
			account: '1360',
			via: 'one-sided',
			counterMissing: true,
			sign: suspected.sign,
			...(suspected.company ? { company: suspected.company } : {})
		};
	}
	// Wages, payroll taxes, contributions, tax payments (#233): the payroll's
	// or the tax office's documents are their receipts (payroll.js).
	const payroll = payrollKind(tx, { employees: ctx.employees ?? [] });
	if (payroll) {
		const account = payrollAccount(payroll, String(tx.bookedOn ?? ''));
		return { ...payroll, ...(account ? { account } : {}) };
	}
	// A loan by its purpose; with a lender the person set up on the other side
	// (#1258), also by a word of repayment, and the lender is named.
	const lender = ctx.lenderOf?.(tx);
	// Money out to a lender whose purpose names interest and no repayment pays
	// interest: it pays off no loan. One that names both stays a repayment – a
	// person splits it by marking.
	const interest =
		Boolean(lender) &&
		Number(tx.amountCents ?? 0) < 0 &&
		LOAN_INTEREST.test(purpose) &&
		!LENDER_WORDS.test(purpose) &&
		!/\btilgung\b/i.test(purpose);
	if (LOAN.test(purpose) || (lender && LENDER_WORDS.test(purpose)) || interest) {
		return {
			kind: 'loan',
			...(lender ? { via: 'lender', lenderId: lender.id, lender: lender.name } : {}),
			...(interest ? { part: /** @type {const} */ ('interest') } : {})
		};
	}
	// An address a person said is their own private one, or own money at an
	// exchange or custodian that is not in the books (partners.js ADDRESS_KINDS):
	// every transfer with it needs no receipt. Last, so that whatever the books
	// can see for themselves – an own wallet, a counter-booking – comes first.
	if (tx.movement === 'transfer') {
		const said = ctx.addressKindOf?.(tx);
		// A payment contract that keeps the payer's own balance (Filecoin Pay): what
		// is paid in is still ours until a service is settled from it, and comes
		// back the same way – an own transfer whose other side no wallet shows.
		// What a person said about the address comes first.
		const contract = said ? null : knownContract(tx);
		if (contract?.kind === 'payment-account') {
			return {
				kind: 'own-transfer',
				account: ctx.paymentAccountLedger || DEFAULT_PAYMENT_ACCOUNT,
				via: 'payment-contract',
				company: contract.name,
				address: contract.address
			};
		}
		const address = said ? said.alias.split(':').slice(2).join(':') : '';
		if (said?.kind === 'private') {
			return { kind: 'rule-private', via: 'address', reason: said.name, address };
		}
		if (said?.kind === 'custodian') {
			return {
				kind: 'own-transfer',
				account: '1360',
				via: 'custodian',
				company: said.name,
				address
			};
		}
	}
	return null;
}

/**
 * What a NEAR storage deposit booked as a network fee was for, as the wallet
 * sync stored it (`storageDeposit.for`); null for any other fee.
 *
 * @param {Record<string, any>} tx
 * @returns {'swap' | 'transfer' | 'receipt' | 'own' | null}
 */
function storageFor(tx) {
	const f = tx?.storageDeposit?.for;
	return f === 'swap' || f === 'transfer' || f === 'receipt' || f === 'own' ? f : null;
}
