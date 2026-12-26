// The DATEV lines for the exchange difference of bank accounts in another
// currency at the balance-sheet date (#1222), when the holdings settings say
// so (`fx.difference: 'datev'`). From the Bestandsliste's own figures
// (foreign.js), no second computation: per account, what changed since the
// last balance-sheet date – a gain on the bank's ledger account against the
// income account, a loss against the expense account. Dated at the
// balance-sheet date; Belegfeld 1 names the Bestandsliste and its row, which
// with the prefix `fx:` is the key that keeps a second export from doubling
// a line.
//
// Shaped for the DATEV export's year-end lines (`{ key, line }`, the hook
// the crypto write-down lines of #1221 use). The accounts are the tax
// adviser's call and are saved in Einstellungen → Buchhaltung (#1230,
// year-end-accounts.js): until they are, no line is made (`held`); with the
// account without a ledger account, no line and the reason. Pure.

import { listNumber } from './list.js';
import { foreignList } from './foreign.js';
import { cryptoRowCount } from './report.js';

/**
 * @typedef {object} YearEndLine
 * @property {string} key `fx:BL-<date>/<row>`: its own prefix, so it never meets the key of a
 *   write-down line (#1221), whatever rows those name
 * @property {import('../export/datev.js').BookingLine} line
 */

/**
 * @typedef {object} SkippedLine
 * @property {number} position
 * @property {string} accountId
 * @property {'no-ledger' | 'no-account' | 'not-valued' | 'incomplete'} reason
 */

/**
 * @param {import('./foreign.js').ForeignList} list
 * @param {import('./settings.js').FxSettings} fx
 * @returns {{ lines: YearEndLine[], skipped: SkippedLine[] }}
 */
export function fxYearEndLines(list, fx) {
	/** @type {YearEndLine[]} */
	const lines = [];
	/** @type {SkippedLine[]} */
	const skipped = [];
	if (fx.difference !== 'datev') return { lines, skipped };
	const number = listNumber(list.cutoff.date);
	for (const l of list.lines) {
		const skip = (/** @type {SkippedLine['reason']} */ reason) =>
			skipped.push({ position: l.position, accountId: l.accountId, reason });
		if (l.change === null) {
			skip('not-valued');
			continue;
		}
		if (l.change === 0) continue;
		if (l.incomplete) {
			skip('incomplete');
			continue;
		}
		if (!l.ledger) {
			skip('no-ledger');
			continue;
		}
		const gain = l.change > 0;
		const contra = gain ? fx.gainAccount : fx.lossAccount;
		if (!contra) {
			skip('no-account');
			continue;
		}
		const manual = l.rate?.basis === 'manual' ? ' Kurs v. Hand' : '';
		lines.push({
			key: `fx:${number}/${l.position}`,
			line: {
				amountCents: l.change,
				account: l.ledger,
				contra,
				taxKey: '',
				date: list.cutoff.date,
				receiptNumber: `${number}/${l.position}`,
				text: `Kursdifferenz ${l.currency} §256a ${number} Z.${l.position}${manual}`
			}
		});
	}
	return { lines, skipped };
}

/**
 * The exchange-difference lines at a balance-sheet date, for the DATEV
 * export of the fiscal year's last month: nothing asked unless the settings
 * want lines and the books have a bank account in another currency; nothing
 * either while the two accounts were never saved (`held`).
 *
 * @param {object} p
 * @param {{ transactions: Record<string, any>[], accounts: Record<string, any>[], classifications: Record<string, any> }} p.books
 * @param {import('./settings.js').HoldingsSettings} p.settings
 * @param {{ gain: string, loss: string } | null} p.accounts the saved accounts (year-end-accounts.js)
 * @param {string} p.date YYYY-MM-DD, the balance-sheet date
 * @param {import('./report.js').FetchRates} p.fetchRates
 * @returns {Promise<{ lines: YearEndLine[], skipped: SkippedLine[], held: boolean }>}
 */
export async function fxLinesAt({ books, settings, accounts, date, fetchRates }) {
	if (settings.fx.difference !== 'datev') return { lines: [], skipped: [], held: false };
	if (!accounts) return { lines: [], skipped: [], held: true };
	const list = await foreignList({
		books,
		settings,
		date,
		fetchRates,
		offset: cryptoRowCount({ books, settings, date })
	});
	const fx = { ...settings.fx, gainAccount: accounts.gain, lossAccount: accounts.loss };
	return { ...fxYearEndLines(list, fx), held: false };
}
