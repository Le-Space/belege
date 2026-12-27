// The loan account as a document (#1258): its number. One per lender and
// fiscal year, derived – never counted up, so the same account has the same
// number whenever it is drawn: `DK-2026-1` (Darlehenskonto, the fiscal year's
// key, the lender's number, which is never reused). Fits DATEV's Belegfeld 1.
// Pure.

/**
 * @param {{ key: string }} period the fiscal year (export/statement.js yearPeriod)
 * @param {{ number: number }} lender
 * @returns {string}
 */
export function loanAccountNumber(period, lender) {
	return `DK-${period.key}-${lender.number}`;
}
