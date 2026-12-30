// The daily balances as CSV (#1208): all accounts on one date, or one account
// on every day of a period. The facts of the day on every row (date, time
// zone, end of the day in UTC), so a row stands on its own in a spreadsheet.
// Semicolon, decimal comma, CRLF, UTF-8 with BOM – as the Bestandsliste.

import { inert } from '../export/inert.js';
import { euroText, quantityText } from './list-csv.js';

export const DAY_COLUMNS = /** @type {const} */ ([
	'datum',
	'zeitzone',
	'tagesende_utc',
	'konto',
	'sachkonto',
	'asset',
	'saldo',
	'veraenderung',
	'kurs_eur',
	'wert_eur',
	'abgleich_quelle',
	'abgleich_saldo',
	'abgleich_differenz',
	'abgleich_begruendung'
]);

export const ACCOUNT_COLUMNS = /** @type {const} */ ([
	'datum',
	'zeitzone',
	'konto',
	'asset',
	'saldo',
	'veraenderung',
	'buchungen',
	'kurs_eur',
	'wert_eur',
	'abgleich_quelle',
	'abgleich_saldo',
	'abgleich_differenz',
	'abgleich_begruendung'
]);

/** @param {string} field */
const quoted = (field) => (/[";\r\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field);

/** @param {string[][]} rows @param {readonly string[]} columns */
const csv = (columns, rows) =>
	`\uFEFF${[columns.join(';'), ...rows.map((r) => r.map(quoted).join(';'))].join('\r\n')}\r\n`;

/**
 * The checks of a day as columns; several checks on one day: the one that
 * does not agree first, joined by ` | `.
 *
 * @param {import('@le-space/holdings/balance-check').BalanceCheck[]} checks
 * @param {number} decimals
 */
function checkColumns(checks, decimals) {
	const sorted = [...checks].sort((a, b) => Number(a.ok) - Number(b.ok));
	const join = (/** @type {(c: (typeof checks)[number]) => string} */ f) =>
		sorted.map(f).join(' | ');
	return [
		join((c) => c.source),
		join((c) => quantityText(c.reported, c.decimals ?? decimals)),
		join((c) => quantityText(c.difference, c.decimals ?? decimals)),
		inert(join((c) => c.reason ?? ''))
	];
}

/** @param {string | null} rate */
const rateText = (rate) => (rate ? rate.replace('.', ',') : '');

/**
 * @param {import('./daily.js').DayView} view
 * @returns {string}
 */
export function dayCsv(view) {
	const rows = view.lines.map((l) => [
		view.date,
		view.timeZone,
		view.instant,
		inert(l.account),
		l.ledger,
		inert(l.asset),
		quantityText(l.units, l.decimals),
		quantityText(l.change, l.decimals),
		rateText(l.rate),
		euroText(l.cents),
		...checkColumns(l.checks, l.decimals)
	]);
	return csv(DAY_COLUMNS, rows);
}

/**
 * Oldest first, as a spreadsheet reads a series; days before the first
 * booking left out.
 *
 * @param {import('./daily.js').AccountView} view
 * @returns {string}
 */
export function accountCsv(view) {
	const rows = [...view.days]
		.reverse()
		.filter((d) => d.units !== null)
		.map((d) => [
			d.date,
			view.timeZone,
			inert(view.account),
			inert(view.asset),
			quantityText(/** @type {string} */ (d.units), view.decimals),
			quantityText(d.change, view.decimals),
			String(d.count),
			rateText(d.rate),
			euroText(d.cents),
			...checkColumns(d.checks, view.decimals)
		]);
	return csv(ACCOUNT_COLUMNS, rows);
}
