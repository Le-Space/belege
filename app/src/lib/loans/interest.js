// The interest of a lender's loan for a period (#1258): the lines of
// @le-space/interest on the loan account's running balance – from, to, days,
// balance, rate, interest – and their sum. Simple interest: never added to
// the balance.
//
// Held back, with the reason, rather than computed half: no rate for a span
// with a balance (a rate is never assumed), or a booking without a euro
// value (the balance is not known). Pure.

import { interestLines } from '@le-space/interest';
import { isInterestPayment } from './lenders.js';
import { loanBookings, loanMovements } from './timeline.js';
import { LOAN_DAY_OF_CHANGE, cleanDayCount, ratesFor } from './rates.js';

/** @typedef {Record<string, any>} Rec */

/**
 * @typedef {object} LoanInterest
 * @property {import('@le-space/interest').InterestLine[]} lines the spans with a balance above zero
 * @property {number} interestCents the period's interest; 0 while held
 * @property {'no-rate' | 'unpriced' | null} held why nothing is computed
 * @property {boolean} interestFree every line's rate is 0 %
 * @property {import('@le-space/interest').DayCount} dayCount
 */

/**
 * @param {object} p
 * @param {Rec[]} p.transactions with `bookedOn` as the day in the books
 * @param {Record<string, any>} p.classifications
 * @param {{ id: string, rates?: import('./rates.js').LoanRate[], dayCount?: string }} p.lender
 * @param {string | null} p.defaultPercent the settings' default rate
 * @param {string} p.from YYYY-MM-DD
 * @param {string} p.to YYYY-MM-DD
 * @returns {LoanInterest}
 */
export function loanInterest({ transactions, classifications, lender, defaultPercent, from, to }) {
	const dayCount = cleanDayCount(lender.dayCount);
	const unpriced = loanBookings(transactions, classifications, lender.id).some(
		(tx) =>
			String(tx.bookedOn ?? '') <= to &&
			!isInterestPayment(classifications[tx.id]) &&
			(tx.rateMissing || !Number.isSafeInteger(tx.amountCents))
	);
	const result = interestLines({
		movements: loanMovements(transactions, classifications, lender.id),
		rates: ratesFor(lender, defaultPercent),
		from,
		to,
		dayCount,
		dayOfChange: LOAN_DAY_OF_CHANGE
	});
	const lines = result.lines.filter((l) => l.balanceCents > 0);
	const held = unpriced ? 'unpriced' : result.missingRate ? 'no-rate' : null;
	return {
		lines,
		interestCents: held ? 0 : result.interestCents,
		held,
		interestFree: !held && lines.length > 0 && lines.every((l) => Number(l.percent) === 0),
		dayCount
	};
}
