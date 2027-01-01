// The year's statements of the accounts (#1193): for the balance sheet, one
// statement per account with the balance at the start and the end of the
// year – also for an account without a booking in the year, where it
// confirms the balance – as one ZIP of all accounts, or one account's file.
//
// The Beleg column names what the month's statement names: each month is
// planned as the export plans it by default, and its receipt numbers and
// stand-ins taken over, so a line here points to the same receipt as in the
// month's ZIP. Bookings of a fake token stay out, as there. An own crypto
// transfer stands at cost, as each month's plan books it (#1234), when the
// books come with `transfers` (holdings/transfers.js). Each line names its
// contra account and says why it stands as it does, as the month's statement
// does (#1256, plan.js `lineInfo`); the books come with the chart's
// Geldtransit accounts (`transitAccounts`), so a transfer confirmed on 1460
// is one here as in the export.

import { zipSync } from 'fflate';
import { planMonth } from './plan.js';
import { statementPath } from './build.js';
import { periodMonths, yearPeriod, yearStatements } from './statement.js';
import { withoutFakeAccounts } from '../holdings/books.js';
import { inBooksDays } from '../holdings/books-day.js';
import { inBooks } from '../takeover/rule.js';

/** @typedef {Record<string, any>} Rec */

/**
 * @typedef {object} Books
 * @property {Rec[]} transactions
 * @property {Rec[]} accounts
 * @property {Rec[]} receipts
 * @property {Rec[]} matches
 * @property {Record<string, any>} classifications
 * @property {string} [timeZone] the books' time zone (plan.js `planMonth`, #1236)
 * @property {Map<string, import('../holdings/transfers.js').TransferCost> | null} [transfers]
 *   the cost every own crypto transfer moves (#1234)
 * @property {string[]} [transitAccounts] the chart's Geldtransit accounts (booking/chart.js
 *   `transitAccounts`), as the export page hands them to the plan (#1256); 1360 without
 */

/** @param {string | number} year */
const isYear = (year) => /^\d{4}$/.test(String(year));

/**
 * The year's statements of every account that existed by its end. The year
 * is the fiscal year (the DATEV settings' start month), named by the calendar
 * year it starts in.
 *
 * @param {{ year: string | number, startMonth?: number } & Books} p
 * @returns {import('./statement.js').Statement[]}
 */
export function statementsOfYear({ year, startMonth = 1, ...books }) {
	if (!isYear(year)) return [];
	/** @type {Map<string, string>} */
	const receiptNumbers = new Map();
	/** @type {Map<string, import('./plan.js').TransferAmount>} */
	const transferAmounts = new Map();
	/** @type {Map<string, import('./plan.js').LineInfo>} */
	const lineInfo = new Map();
	for (const month of periodMonths(yearPeriod(year, startMonth))) {
		const plan = planMonth({ month, ...books });
		for (const [id, a] of plan.transferAmounts) transferAmounts.set(id, a);
		for (const [id, i] of plan.lineInfo) lineInfo.set(id, i);
		for (const statement of plan.statements)
			for (const line of statement.lines)
				if (line.receipt && line.receipt !== '—')
					receiptNumbers.set(String(line.tx.id), line.receipt);
	}
	const { classifications } = books;
	return yearStatements({
		year,
		startMonth,
		// An account that only ever held a fake token has no statement, as in the month.
		accounts: withoutFakeAccounts(books.accounts, books.transactions, classifications),
		// By the day in the books' time zone, as the months' statements (#1236).
		transactions: inBooks(
			inBooksDays(books.transactions, books.accounts, books.timeZone),
			books.accounts
		).filter((t) => classifications[t.id]?.kind !== 'token-spam'),
		classifications,
		receiptNumbers,
		transferAmounts,
		lineInfo
	});
}

/**
 * One account's statement of the year, or null when the account did not exist by its end.
 *
 * @param {{ year: string | number, startMonth?: number, accountId: string } & Books} p
 */
export function accountYearStatement({ accountId, ...rest }) {
	if (!accountId) return null;
	return statementsOfYear(rest).find((s) => s.account.id === accountId) ?? null;
}

/**
 * The file name of a year's statement: `Jahresauszug_KJ-2026-1210_<account>.pdf`.
 *
 * @param {import('./statement.js').Statement} statement
 */
export function yearStatementFileName(statement) {
	const name = statementPath(statement).split('/').pop() ?? `${statement.number}.pdf`;
	return `Jahresauszug_${name}`;
}

/**
 * One year's statement drawn.
 *
 * @param {import('./statement.js').Statement} statement
 * @param {{ created?: Date }} [o]
 * @returns {Promise<{ bytes: Uint8Array, fileName: string }>}
 */
export async function yearStatementFile(statement, { created = new Date() } = {}) {
	const { statementPdf } = await import('./statement-pdf.js');
	return {
		bytes: await statementPdf(statement, { created }),
		fileName: yearStatementFileName(statement)
	};
}

/**
 * Every account's statement of the year in one ZIP: `Jahresauszuege_2026.zip`
 * (`Jahresauszuege_2025-26.zip` for a fiscal year from July).
 *
 * @param {import('./statement.js').Statement[]} statements
 * @param {string | number} year
 * @param {{ created?: Date }} [o]
 * @returns {Promise<{ zip: Uint8Array, fileName: string, paths: string[] }>}
 */
export async function yearStatementsZip(statements, year, { created = new Date() } = {}) {
	const { statementPdf } = await import('./statement-pdf.js');
	/** @type {Record<string, Uint8Array>} */
	const files = {};
	for (const s of statements) files[yearStatementFileName(s)] = await statementPdf(s, { created });
	const zip = zipSync(files, { level: 6, mtime: created });
	const key = statements[0]?.period.key ?? String(year);
	return { zip, fileName: `Jahresauszuege_${key}.zip`, paths: Object.keys(files) };
}
