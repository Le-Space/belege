// The ledger accounts of a loan to the company (#1258), in Einstellungen →
// Buchhaltung (DATEV), stored under the DATEV settings' `loanAccounts` – and
// under the rule of the year-end accounts (holdings/year-end-accounts.js,
// #1230): each field is prefilled with a proposal and shown as one until
// saved; nothing is booked to an account that was never saved.
//
//   loan      the liability the loan stands on: a payout and a repayment are
//             proposed against it (booking/suggest.js)
//   interest  the expense the year's interest is booked to
//   accrued   where interest that is owed but not paid stands
//
// The loan account alone can be saved – a loan without interest needs no
// more; the interest lines need the other two as well.
//
// None of the proposals is "the right one": the tax adviser decides. Pure.

import { accountOrEmpty, chartSystem } from '../holdings/year-end-accounts.js';

/** @typedef {{ loan: string, interest: string, accrued: string }} LoanAccounts */
/** @typedef {import('../holdings/year-end-accounts.js').Chart} Chart */

/** @type {readonly (keyof LoanAccounts)[]} */
export const LOAN_ACCOUNT_FIELDS = Object.freeze(['loan', 'interest', 'accrued']);

/**
 * The proposals by chart, to be confirmed with the tax adviser. Names as in
 * DATEV's Kontenrahmen valid for 2026 (SKR 03 Art.-Nr. 11174, SKR 04 Art.-Nr.
 * 11175):
 *   loan: SKR 03 0730, SKR 04 3510 "Verbindlichkeiten gegenüber
 *     Gesellschaftern" (by remaining term: 0731 / 0740 / 0750 and 3511 / 3514
 *     / 3517 "Restlaufzeit bis 1 Jahr / 1 bis 5 Jahre / größer 5 Jahre")
 *   interest: SKR 03 2114, SKR 04 7316 "Zinsen für Gesellschafterdarlehen";
 *     beside them 2117 and 7317 "Zinsen an Gesellschafter mit einer
 *     Beteiligung von mehr als 25 % bzw. diesen nahe stehende Personen" –
 *     which of the two applies is the tax adviser's call
 *   accrued: SKR 03 1665, SKR 04 3640 "Verbindlichkeiten gegenüber
 *     GmbH-Gesellschaftern" (1666 and 3641 "Restlaufzeit bis 1 Jahr")
 */
export const LOAN_ACCOUNT_PROPOSALS = Object.freeze({
	skr03: Object.freeze({ loan: '0730', interest: '2114', accrued: '1665' }),
	skr04: Object.freeze({ loan: '3510', interest: '7316', accrued: '3640' })
});

/** The other interest account DATEV's charts name, for the hint. */
export const LOAN_INTEREST_ALTERNATIVE = Object.freeze({ skr03: '2117', skr04: '7317' });

/**
 * The accounts the imported chart names for each field, '' where it names none.
 *
 * @param {Chart} chart
 * @returns {LoanAccounts}
 */
export function chartNamedLoanAccounts(chart) {
	const accounts = chart?.accounts ?? [];
	const find = (/** @type {RegExp} */ name) =>
		accounts.find((a) => name.test(a.name.trim()))?.number ?? '';
	return {
		// The general account: not the one for open distributions, silent partners or by term.
		loan: find(/^verbindlichkeiten gegen(ü|ue)ber gesellschaftern$/i),
		interest: find(/^zinsen f(ü|ue)r gesellschafterdarlehen$/i),
		accrued: find(/^verbindlichkeiten gegen(ü|ue)ber gmbh-gesellschaftern$/i)
	};
}

/**
 * The proposal for every field: the chart's account of that name, else the
 * standard chart's (chartSystem).
 *
 * @param {Chart} chart
 * @returns {LoanAccounts}
 */
export function proposedLoanAccounts(chart) {
	const named = chartNamedLoanAccounts(chart);
	const standard = LOAN_ACCOUNT_PROPOSALS[chartSystem(chart)];
	return {
		loan: named.loan || standard.loan,
		interest: named.interest || standard.interest,
		accrued: named.accrued || standard.accrued
	};
}

/**
 * The stored value, cleaned: null when no loan account was ever saved; the
 * other two '' where not saved.
 *
 * @param {unknown} value
 * @returns {LoanAccounts | null}
 */
export function cleanLoanAccounts(value) {
	const v = /** @type {any} */ (value);
	const loan = accountOrEmpty(v?.loan);
	if (!loan) return null;
	return { loan, interest: accountOrEmpty(v?.interest), accrued: accountOrEmpty(v?.accrued) };
}

/**
 * @typedef {object} LoanAccountsState
 * @property {LoanAccounts | null} saved what may be booked to
 * @property {LoanAccounts} draft the three fields: saved, else the proposal
 * @property {LoanAccounts} proposal
 * @property {Record<keyof LoanAccounts, boolean>} proposed which fields show a proposal, not a saved account
 */

/**
 * What was saved, and what the settings page shows.
 *
 * @param {unknown} datev the stored DATEV settings, raw or cleaned
 * @param {Chart} [chart]
 * @returns {LoanAccountsState}
 */
export function loanAccounts(datev, chart = null) {
	const saved = cleanLoanAccounts(/** @type {any} */ (datev)?.loanAccounts);
	const proposal = proposedLoanAccounts(chart);
	/** @type {any} */
	const draft = {};
	/** @type {any} */
	const proposed = {};
	for (const f of LOAN_ACCOUNT_FIELDS) {
		draft[f] = saved?.[f] || proposal[f];
		proposed[f] = !saved?.[f];
	}
	return { saved, draft, proposal, proposed };
}

/**
 * Whether what is typed can be saved: a loan account, and each of the other
 * two an account or empty.
 *
 * @param {LoanAccounts} draft
 */
export function loanAccountsValid(draft) {
	const typed = (/** @type {unknown} */ v) => String(v ?? '').trim();
	return (
		Boolean(accountOrEmpty(draft.loan)) &&
		[draft.interest, draft.accrued].every((v) => !typed(v) || Boolean(accountOrEmpty(v)))
	);
}

/**
 * What is missing for the year's interest lines, for the check list: the
 * fields not saved; empty when interest can be booked.
 *
 * @param {LoanAccounts | null} saved
 * @returns {(keyof LoanAccounts)[]}
 */
export function missingForInterest(saved) {
	return LOAN_ACCOUNT_FIELDS.filter((f) => !saved?.[f]);
}
