// "Konto": which account a booking goes on (the contra account, DATEV
// "Gegenkonto") and its BU key. The app suggests, the person confirms; only
// a confirmed booking is exported (export/plan.js). Pure.
//
// In this order:
//   1. what the person confirmed (`tx.booking`)
//   2. an own transfer (classify.js): 1360 Geldtransit, no BU key; a swap of
//      one asset for another (`crypto-swap`: a DEX trade, a swap across chains,
//      two legs linked by hand) too – each leg on 1360, the two offset there
//   3. a bank fee: 4970 Nebenkosten des Geldverkehrs, no BU key
//   3a. a reward that came in – staking or earn on an exchange, a staking or
//      mining reward on an own wallet (classify.js `crypto-reward`): the
//      rewards' account of the settings (2700 Sonstige Erträge unless set);
//      a purchase of Aleph credits (`prepaid-topup` via `aleph-purchase`): the
//      cloud credits' account (4960 unless set). No BU key. Both have no
//      receipt to learn from, so confirming another account moves the rule's
//      account in the settings (actions.js `rule`).
//   (before both: a private payment or its repayment, by the legal form, #172)
//   3b. travel (#213): a line of a travel statement carries its account; its
//      payout goes on the clearing account, as a private repayment; a receipt
//      on a trip, or a hospitality bill, goes on the travel account of its
//      category, by the legal form (travel/accounts.js)
//   4. learned: the account the person gave this vendor last time
//      (partners.js `account`), found by the receipt's vendor or the
//      counterparty on the statement
//   5. nothing: the person picks from the catalogue (skr03.js) or types a number
// The BU key comes from the linked receipt (tax-keys.js); without one, a
// learned vendor's key.

import { findPartner, partnerOfTx } from '../matching/partners.js';
import {
	CLOUD_CREDITS_ACCOUNT,
	FEE_ACCOUNT,
	REWARD_ACCOUNT,
	TRANSFER_ACCOUNT,
	isAccountNumber
} from './skr03.js';
import { DEFAULT_TAX_KEYS } from './settings.js';
import { taxKeyFor } from './tax-keys.js';
import { privateKind } from '../matching/private-kind.js';
import { receiptCategory, travelAccount } from '../travel/accounts.js';
import { travelKind } from '../travel/view.js';
import { isStatementReceipt } from '../travel/payout.js';
import { cleanPrivateShare, suggestedShare } from './private-share.js';

/** @typedef {Record<string, any>} Rec */
/** @typedef {'confirmed' | 'transfer' | 'swap' | 'fee' | 'reward' | 'cloud-credits' | 'payroll' | 'learned' | 'private' | 'travel' | 'loan' | 'loan-interest' | null} SuggestionSource */
/** @typedef {'reward' | 'cloud-credits'} AccountRule a rule whose account the settings keep */

/**
 * The rule whose account the books' settings keep for this booking, if any:
 * a reward that came in, or the payment of Aleph credits.
 *
 * @param {Rec} tx
 * @param {import('../matching/classify.js').Classification | null | undefined} classification
 * @returns {AccountRule | null}
 */
export function accountRuleOf(tx, classification) {
	if (classification?.kind === 'crypto-reward' && Number(tx?.amountCents ?? 0) > 0) return 'reward';
	if (classification?.kind === 'prepaid-topup' && classification.via === 'aleph-purchase') {
		return 'cloud-credits';
	}
	return null;
}

/**
 * @typedef {object} Suggestion
 * @property {string | null} account
 * @property {string} taxKey '' for none
 * @property {SuggestionSource} source where the account comes from; null: none known
 * @property {import('./tax-keys.js').TaxVia | 'learned' | 'confirmed' | 'none'} taxVia where the key comes from
 * @property {string | null} [category] a travel cost's category (travel/accounts.js)
 * @property {string | null} vendor the learned vendor's name
 * @property {import('./private-share.js').PrivateShare | null} [privateShare] the part that is private use, on its own account (private-share.js)
 * @property {import('./private-share.js').PrivateShareVia | null} [privateShareVia] where that comes from
 */

/**
 * Whether a person confirmed an account for this booking.
 *
 * @param {Rec | null | undefined} tx
 */
export function isBookingConfirmed(tx) {
	return Boolean(tx?.booking?.confirmedAt) && isAccountNumber(tx?.booking?.account);
}

/**
 * The partner whose account applies: by the receipt's vendor, else by the
 * counterparty on the statement (an alias a link taught).
 *
 * @param {Rec[]} partners
 * @param {Rec | null} receipt
 * @param {Rec} tx
 * @returns {Rec | null}
 */
export function learnedPartner(partners, receipt, tx) {
	const vendor = String(receipt?.vendor ?? receipt?.extraction?.vendor ?? '').trim();
	const byVendor = vendor ? findPartner(partners, vendor) : null;
	if (byVendor && isAccountNumber(byVendor.account)) return byVendor;
	const byAlias = partnerOfTx(partners, tx);
	return byAlias && isAccountNumber(byAlias.account) ? byAlias : null;
}

/**
 * @param {Rec} tx
 * @param {object} context
 * @param {import('../matching/classify.js').Classification | null} [context.classification]
 * @param {Rec[]} [context.receipts] the booking's linked receipts, first one first
 * @param {Rec[]} [context.partners]
 * @param {import('./settings.js').TaxKeys} [context.keys]
 * @param {{ payment: string | null, repayment: string | null }} [context.privateAccounts]
 *   where a private payment and its repayment go, by the legal form (#172)
 * @param {import('../travel/accounts.js').TravelSet | ((receipt: Record<string, any>) => import('../travel/accounts.js').TravelSet) | null} [context.travelSet]
 *   the travel accounts' set (#213): one, or per receipt, by its trip's traveller (#380)
 * @param {((p: { travellerId?: string | null, receiptId?: string | null }) => string | null) | null} [context.travelClearing]
 *   a traveller's clearing account, for an advance (#381) and a statement's payout (travel/accounts.js clearingAccountOf)
 * @param {{ reward?: string, cloudCredits?: string }} [context.ruleAccounts]
 *   the settings' accounts for rewards and Aleph credits (settings.js); SKR 03 2700 and 4960 without
 * @param {string | null} [context.loanAccount]
 *   the saved account of a loan to the company (#1258, loans/accounts.js); none until saved
 * @param {string | null} [context.loanInterestAccount]
 *   the saved account of accrued interest on such loans: what a payment of interest pays off
 * @returns {Suggestion}
 */
function suggestCore(
	tx,
	{
		classification = null,
		receipts = [],
		partners = [],
		keys = DEFAULT_TAX_KEYS,
		privateAccounts = { payment: null, repayment: null },
		travelSet = null,
		travelClearing = null,
		ruleAccounts = {},
		loanAccount = null,
		loanInterestAccount = null
	}
) {
	if (isBookingConfirmed(tx)) {
		return {
			account: String(tx.booking.account),
			taxKey: String(tx.booking.taxKey ?? ''),
			source: 'confirmed',
			taxVia: 'confirmed',
			vendor: null
		};
	}
	// A private payment from the business account, or its repayment (#172): by the
	// legal form; null for a UG/GmbH until its shareholder clearing account is set.
	const priv = privateKind(tx);
	if (priv) {
		return {
			// By the money's way, not the kind: out of the business is a withdrawal,
			// in is a deposit – a private payment and its repayment, or private
			// money that came in by mistake and its pass-on.
			account:
				Number(tx.amountCents ?? 0) < 0 ? privateAccounts.payment : privateAccounts.repayment,
			taxKey: '',
			source: 'private',
			taxVia: 'none',
			vendor: null
		};
	}
	if (classification?.kind === 'own-transfer') {
		return {
			// A deposit into an own balance in a payment contract goes on the
			// account the settings name for it (1360 unless said, classify.js).
			account:
				classification.via === 'payment-contract' && isAccountNumber(classification.account)
					? String(classification.account)
					: TRANSFER_ACCOUNT,
			taxKey: '',
			source: 'transfer',
			taxVia: 'none',
			vendor: null
		};
	}
	// A swap (#115, #170): our own value changes its form, as in an own transfer.
	if (classification?.kind === 'crypto-swap') {
		return { account: TRANSFER_ACCOUNT, taxKey: '', source: 'swap', taxVia: 'none', vendor: null };
	}
	// Wages, wage tax, contributions, tax payments (#233): the account the
	// payroll or the tax office books them against, where one is known.
	if (
		classification &&
		['wage', 'payroll-tax', 'social-security', 'tax-payment'].includes(classification.kind) &&
		classification.account
	) {
		return {
			account: classification.account,
			taxKey: '',
			source: 'payroll',
			taxVia: 'none',
			vendor: null
		};
	}
	// Interest paid on a loan (#1258) pays off the interest the year-end lines
	// accrued, not the loan: against the account of accrued interest, once
	// saved; never against the loan account.
	const loanInterest = classification?.kind === 'loan' && classification.part === 'interest';
	if (loanInterest && isAccountNumber(loanInterestAccount)) {
		return {
			account: String(loanInterestAccount),
			taxKey: '',
			source: 'loan-interest',
			taxVia: 'none',
			vendor: null
		};
	}
	// A loan to the company (#1258): its payout and its repayment against the
	// loan account, once the settings saved one – a proposal, as every other.
	if (classification?.kind === 'loan' && !loanInterest && isAccountNumber(loanAccount)) {
		return {
			account: String(loanAccount),
			taxKey: '',
			source: 'loan',
			taxVia: 'none',
			vendor: null
		};
	}
	if (classification?.kind === 'bank-fee') {
		return { account: FEE_ACCOUNT, taxKey: '', source: 'fee', taxVia: 'none', vendor: null };
	}
	const rule = accountRuleOf(tx, classification);
	if (rule) {
		const set = rule === 'reward' ? ruleAccounts.reward : ruleAccounts.cloudCredits;
		const fallback = rule === 'reward' ? REWARD_ACCOUNT : CLOUD_CREDITS_ACCOUNT;
		return {
			account: isAccountNumber(set) ? String(set) : fallback,
			taxKey: '',
			source: rule,
			taxVia: 'none',
			vendor: null
		};
	}
	// A line of a travel statement (#213): its account and key were set with it.
	if (tx.travelLine?.account) {
		return {
			account: String(tx.travelLine.account),
			taxKey: String(tx.travelLine.taxKey ?? ''),
			source: 'travel',
			taxVia: tx.travelLine.taxVia ?? 'none',
			vendor: null,
			category: tx.travelLine.category ?? null
		};
	}
	const income = Number(tx.amountCents ?? 0) > 0;
	const receipt = receipts[0] ?? null;
	// An advance to a traveller (#381): against their clearing account, as the payout.
	if (tx.travelAdvance?.travellerId && !income) {
		return {
			account: travelClearing?.({ travellerId: String(tx.travelAdvance.travellerId) }) ?? null,
			taxKey: '',
			source: 'travel',
			taxVia: 'none',
			vendor: null,
			category: 'advance'
		};
	}
	// The payout of a travel statement (#213, step 7): against the traveller's clearing
	// account (#380: an employee's own), by the money's way, as a private repayment.
	if (receipt && isStatementReceipt(receipt) && !income) {
		return {
			account: travelClearing
				? travelClearing({ receiptId: String(receipt.id) })
				: privateAccounts.payment,
			taxKey: '',
			source: 'travel',
			taxVia: 'none',
			vendor: null,
			category: 'payout'
		};
	}
	// A receipt on a trip, or a hospitality bill, paid from a business account (#213).
	if (travelSet && receipt && !income && (receipt.travel?.tripId || receipt.hospitality)) {
		const category = receiptCategory(receipt, travelKind(receipt));
		const set = typeof travelSet === 'function' ? travelSet(receipt) : travelSet;
		const account = travelAccount(set, category).number;
		const key = taxKeyFor(receipt, { income, keys, account });
		return {
			account,
			taxKey: key.taxKey,
			source: 'travel',
			taxVia: key.via,
			vendor: null,
			category
		};
	}
	const partner = learnedPartner(partners, receipt, tx);
	const account = partner ? String(partner.account) : null;
	const fromReceipt = taxKeyFor(receipt, { income, keys, account });
	const useLearnedKey =
		partner && fromReceipt.via === 'no-receipt' && /^\d{0,4}$/.test(String(partner.taxKey ?? ''));
	return {
		account,
		taxKey: useLearnedKey ? String(partner.taxKey ?? '') : fromReceipt.taxKey,
		source: partner ? 'learned' : null,
		taxVia: useLearnedKey ? 'learned' : fromReceipt.via,
		vendor: partner ? String(partner.name ?? '') : null
	};
}

/**
 * The suggestion for a booking: its account and BU key (above), and whether a
 * part of it is private use (private-share.js).
 *
 * @param {Rec} tx
 * @param {Parameters<typeof suggestCore>[1] & { privateShareRule?: { account: string, landline: number, mobile: number } | null }} [context]
 * @returns {Suggestion}
 */
export function suggestBooking(tx, context = {}) {
	const core = suggestCore(tx, context);
	if (core.source === 'confirmed') {
		const share = cleanPrivateShare(tx.booking?.privateShare);
		return { ...core, privateShare: share, privateShareVia: share ? 'confirmed' : null };
	}
	// Only an expense the books learned or do not know yet: a transfer, a fee,
	// wages, travel and private payments are what they are.
	if (core.source !== null && core.source !== 'learned') {
		return { ...core, privateShare: null, privateShareVia: null };
	}
	const receipt = context.receipts?.[0] ?? null;
	const found = suggestedShare({
		tx,
		receipt,
		partner: learnedPartner(context.partners ?? [], receipt, tx),
		rule: context.privateShareRule ?? null
	});
	return { ...core, privateShare: found?.share ?? null, privateShareVia: found?.via ?? null };
}
