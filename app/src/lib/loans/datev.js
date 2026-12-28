// The year's interest on loans to the company as DATEV lines (#1258), for the
// closing export of the fiscal year: per lender one line at the balance-sheet
// date – interest expense against the accrued interest, which stays a
// liability of its own and is not added to the loan. Belegfeld 1 carries the
// number of the lender's loan account (document.js), whose PDF goes into the
// export as the line's receipt. The key `loan:<lender>:<fiscal year>` keeps a
// second export from doubling a line.
//
// From the loan page's own figures (timeline.js, interest.js), no second
// computation. Held back with the reason rather than booked half: no rate, a
// booking without a euro value, or the two interest accounts never saved
// (accounts.js). A lender without interest in the year – no balance, or
// interest-free – has no line.
//
// A lender's opening balance (lenders.js) is never a line: it is no booking
// of the year, the ledger's own opening balance carries it. It only shapes
// the interest. Pure.

import { loanAccountNumber } from './document.js';
import { loanInterest } from './interest.js';
import { carriedInto, loanBookings, loanTimeline } from './timeline.js';
import { missingForInterest } from './accounts.js';

/** @typedef {Record<string, any>} Rec */

/**
 * @typedef {object} LoanHeld
 * @property {import('./lenders.js').Lender} lender
 * @property {'no-rate' | 'unpriced' | 'accounts'} reason
 */

/**
 * @typedef {object} LoanDocument the loan account behind a line, to be drawn as its receipt
 * @property {string} number
 * @property {import('./lenders.js').Lender} lender
 * @property {import('./timeline.js').LoanTimeline} timeline
 * @property {import('./interest.js').LoanInterest} interest
 */

/**
 * @param {object} p
 * @param {import('./lenders.js').LoanSettings} p.settings the lenders and the default rate
 * @param {Rec[]} p.transactions with `bookedOn` as the day in the books
 * @param {Record<string, any>} p.classifications
 * @param {import('./accounts.js').LoanAccounts | null} p.accounts the saved accounts
 * @param {{ key: string, from: string, to: string }} p.period the fiscal year
 * @returns {{ lines: import('../holdings/datev-lines.js').YearEndLine[], held: LoanHeld[], documents: LoanDocument[] }}
 */
export function loanYearEndLines({ settings, transactions, classifications, accounts, period }) {
	/** @type {import('../holdings/datev-lines.js').YearEndLine[]} */
	const lines = [];
	/** @type {LoanHeld[]} */
	const held = [];
	/** @type {LoanDocument[]} */
	const documents = [];
	const noAccounts = missingForInterest(accounts).length > 0;
	const range = { from: period.from, to: period.to };
	for (const lender of settings.lenders) {
		const any =
			Boolean(carriedInto(lender.opening, period.to)) ||
			loanBookings(transactions, classifications, lender.id).some(
				(tx) => String(tx.bookedOn ?? '') <= period.to
			);
		if (!any) continue;
		const interest = loanInterest({
			transactions,
			classifications,
			lender,
			defaultPercent: settings.defaultPercent,
			...range
		});
		if (interest.held) {
			held.push({ lender, reason: interest.held });
			continue;
		}
		if (interest.interestCents <= 0) continue;
		if (noAccounts || !accounts) {
			held.push({ lender, reason: 'accounts' });
			continue;
		}
		const number = loanAccountNumber(period, lender);
		lines.push({
			key: `loan:${lender.id}:${period.key}`,
			line: {
				amountCents: interest.interestCents,
				account: accounts.interest,
				contra: accounts.accrued,
				taxKey: '',
				date: period.to,
				receiptNumber: number,
				text: `Zinsen Darlehen ${lender.name} ${period.key}`.slice(0, 60)
			}
		});
		documents.push({
			number,
			lender,
			interest,
			timeline: loanTimeline({
				transactions,
				classifications,
				lenderId: lender.id,
				opening: lender.opening,
				...range
			})
		});
	}
	return { lines, held, documents };
}

/** The path of a loan account's PDF in the export. @param {string} number */
export const loanDocumentPath = (number) => `Darlehen/Darlehenskonto_${number}.pdf`;
