// A lender's loan account (#1258): every payout and repayment in date order
// with the running balance, whichever account it went through – a bank, an
// exchange, a wallet. The debt is in euros: a movement in crypto counts with
// the euro value of its day (`amountCents`, as booked), so a loan paid out in
// kind is a euro loan, and a repayment in kind pays off its value of that day.
//
// Which bookings belong to a lender is the classifier's word (kind `loan`
// with the lender: a person's mark, or a lender on the other side and a
// purpose that says so – matching/classify.js). A loan booking without a
// lender belongs to nobody's account yet: listed apart, to be marked.
//
// A booking without a rate has no euro value: it stands in the list, is not
// in the balance, and the account says that it is incomplete.
//
// Money out that pays interest (lenders.js isInterestPayment) pays off no
// loan: it is listed apart and is not in the balance. A payment marked with
// its interest part is both: the rest in the balance, the interest apart. Pure.

import { isInterestPayment, loanDirection, loanParts } from './lenders.js';

/** @typedef {Record<string, any>} Rec */
/** @typedef {Record<string, import('../matching/classify.js').Classification>} Classifications */

/**
 * @typedef {object} LoanRow
 * @property {string} id the booking
 * @property {string} date YYYY-MM-DD, the day in the books
 * @property {'payout' | 'repayment'} direction from the company's side: money in is a payout of the loan
 * @property {number} cents signed: a payout raises the debt
 * @property {number} balanceCents the debt after this booking
 * @property {string} accountId
 * @property {string} text the booking's purpose, else its counterparty
 * @property {boolean} unpriced no euro value (no rate): not in the balance
 * @property {boolean} marked a person's mark, not the classifier's recognition
 * @property {number} interestCents the part of the payment that is interest, without sign: not in `cents`
 * @property {Rec} tx
 */

/**
 * @typedef {object} LoanTimeline
 * @property {LoanRow[]} rows the movements of `from`..`to`, oldest first
 * @property {number} openingCents the debt before `from`
 * @property {number} closingCents the debt at the end of `to`
 * @property {number} paidOutCents what came in the period
 * @property {number} repaidCents what went back in the period, without sign
 * @property {number} unpriced bookings without a euro value, in the period or before
 * @property {InterestPayment[]} interestPayments money out that paid interest in the period: not in
 *   the rows and not in the balance – it pays off no loan
 * @property {number} interestPaidCents their sum, without sign
 */

/**
 * @typedef {object} InterestPayment
 * @property {string} id the booking
 * @property {string} date
 * @property {number} cents without sign; 0 without a euro value
 * @property {string} accountId
 * @property {string} text
 * @property {boolean} unpriced
 * @property {boolean} part a part of a payment whose rest pays the loan back
 * @property {Rec} tx
 */

/** @param {Rec} tx */
const isUnpriced = (tx) => Boolean(tx.rateMissing) || !Number.isSafeInteger(tx.amountCents);

/**
 * The bookings of one lender's loan, oldest first; of two on one day, the
 * payout first, so the balance does not dip below what it was.
 *
 * @param {Rec[]} transactions with `bookedOn` as the day in the books (holdings/books-day.js)
 * @param {Classifications} classifications
 * @param {string} lenderId
 * @returns {Rec[]}
 */
export function loanBookings(transactions, classifications, lenderId) {
	return transactions
		.filter((tx) => {
			if (tx.deleted) return false;
			const c = classifications[tx.id];
			return c?.kind === 'loan' && c.lenderId === lenderId;
		})
		.sort((a, b) => {
			const [x, y] = [String(a.bookedOn ?? ''), String(b.bookedOn ?? '')];
			if (x !== y) return x < y ? -1 : 1;
			const [p, q] = [String(a.bookedAt ?? ''), String(b.bookedAt ?? '')];
			if (p !== q) return p < q ? -1 : 1;
			return Number(b.amountCents ?? 0) - Number(a.amountCents ?? 0);
		});
}

/**
 * Loan bookings no lender is known for: recognised by their purpose only.
 *
 * @param {Rec[]} transactions
 * @param {Classifications} classifications
 * @param {{ from?: string, to?: string }} [period]
 * @returns {Rec[]} newest first
 */
export function loansWithoutLender(transactions, classifications, { from = '', to = '' } = {}) {
	return transactions
		.filter((tx) => {
			if (tx.deleted) return false;
			const c = classifications[tx.id];
			if (c?.kind !== 'loan' || c.lenderId) return false;
			const day = String(tx.bookedOn ?? '');
			return (!from || day >= from) && (!to || day <= to);
		})
		.sort((a, b) => (String(a.bookedOn) < String(b.bookedOn) ? 1 : -1));
}

/**
 * One lender's loan account for a period.
 *
 * @param {object} p
 * @param {Rec[]} p.transactions with `bookedOn` as the day in the books
 * @param {Classifications} p.classifications
 * @param {string} p.lenderId
 * @param {string} [p.from] YYYY-MM-DD; without it, from the first booking
 * @param {string} [p.to] YYYY-MM-DD; without it, to the last
 * @returns {LoanTimeline}
 */
export function loanTimeline({ transactions, classifications, lenderId, from = '', to = '' }) {
	/** @type {LoanRow[]} */
	const rows = [];
	let balance = 0;
	let openingCents = 0;
	let paidOutCents = 0;
	let repaidCents = 0;
	let unpriced = 0;
	/** @type {InterestPayment[]} */
	const interestPayments = [];
	let interestPaidCents = 0;
	for (const tx of loanBookings(transactions, classifications, lenderId)) {
		const date = String(tx.bookedOn ?? '');
		if (to && date > to) break;
		const missing = isUnpriced(tx);
		const parts = loanParts(tx, classifications[tx.id]);
		const whole = isInterestPayment(classifications[tx.id]);
		// What pays interest, whole or as a part of the payment: apart, never in the balance.
		if ((whole || parts.interest) && !(from && date < from)) {
			const paid = missing ? 0 : -parts.interest;
			interestPaidCents += paid;
			interestPayments.push({
				id: String(tx.id),
				date,
				cents: paid,
				accountId: String(tx.accountId ?? ''),
				text: String(tx.purpose ?? '').trim() || String(tx.counterparty ?? '').trim(),
				unpriced: missing,
				part: !whole,
				tx
			});
		}
		if (whole) continue;
		const cents = missing ? 0 : parts.principal;
		if (missing) unpriced++;
		balance += cents;
		if (from && date < from) {
			openingCents = balance;
			continue;
		}
		if (cents > 0) paidOutCents += cents;
		else repaidCents += -cents;
		rows.push({
			id: String(tx.id),
			date,
			direction: loanDirection(tx),
			cents,
			balanceCents: balance,
			accountId: String(tx.accountId ?? ''),
			text: String(tx.purpose ?? '').trim() || String(tx.counterparty ?? '').trim(),
			unpriced: missing,
			marked: classifications[tx.id]?.via === 'manual',
			interestCents: missing ? 0 : -parts.interest,
			tx
		});
	}
	return {
		rows,
		openingCents,
		closingCents: balance,
		paidOutCents,
		repaidCents,
		unpriced,
		interestPayments,
		interestPaidCents
	};
}

/**
 * The movements as the interest calculation takes them (@le-space/interest):
 * a day and signed cents, the bookings without a euro value left out – and
 * the payments of interest, which do not change the balance.
 *
 * @param {Rec[]} transactions
 * @param {Classifications} classifications
 * @param {string} lenderId
 * @returns {{ date: string, cents: number }[]}
 */
export function loanMovements(transactions, classifications, lenderId) {
	return loanBookings(transactions, classifications, lenderId)
		.filter((tx) => !isUnpriced(tx) && !isInterestPayment(classifications[tx.id]))
		.map((tx) => ({
			date: String(tx.bookedOn ?? ''),
			cents: loanParts(tx, classifications[tx.id]).principal
		}));
}
