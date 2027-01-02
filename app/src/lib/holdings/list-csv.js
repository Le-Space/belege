// The Bestandsliste as CSV (#1193): one row per account and asset with the
// same columns as the PDF, and the facts of the date on every row (number,
// date, time zone, cut-off in UTC, method), so a row stands on its own in a
// spreadsheet. Semicolon, decimal comma, CRLF, UTF-8 with BOM – as a German
// spreadsheet opens it. Quantities and rates in full, amounts in euros.

import { inert } from '../export/inert.js';
import { localTime, poolDetail } from './rate-text.js';

export const CSV_COLUMNS = /** @type {const} */ ([
	'nr',
	'bestandsliste',
	'stichtag',
	'zeitzone',
	'stichtag_utc',
	'methode',
	'konto',
	'sachkonto',
	'asset',
	'menge',
	'kurs_eur',
	'kurs_grundlage',
	'kurs_quelle',
	'kurs_zeitpunkt',
	'kurs_begruendung',
	'marktwert_eur',
	'ak_fifo_eur',
	'ak_durchschnitt_eur',
	'ak_eur',
	'ansatz_eur',
	'abschreibung_gesamt_eur',
	'abschreibung_jetzt_eur',
	'zuschreibung_eur',
	'abgleich_quelle',
	'abgleich_zeitpunkt',
	'abgleich_differenz',
	// Bank accounts in another currency (#1222): `fremdwaehrung`, else `krypto`.
	'art',
	'buchwert_eur',
	'kursdifferenz_eur',
	'kursdifferenz_buchen_eur',
	// A rate from a token's pool: how it came about, to be computed again.
	'kurs_herkunft'
]);

/** `1234.5`-style units → `1234,5`. @param {string} units @param {number} decimals */
export function quantityText(units, decimals) {
	const v = BigInt(units);
	const neg = v < 0n;
	const s = (neg ? -v : v).toString().padStart(decimals + 1, '0');
	const int = s.slice(0, s.length - decimals);
	const frac = decimals ? s.slice(s.length - decimals).replace(/0+$/, '') : '';
	return `${neg ? '-' : ''}${int}${frac ? `,${frac}` : ''}`;
}

/** cents → `-1234,56`. @param {number | null} cents */
export const euroText = (cents) => {
	if (cents === null) return '';
	const abs = Math.abs(Math.round(cents));
	return `${cents < 0 ? '-' : ''}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
};

/** @param {string} field */
const quoted = (field) => (/[";\r\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field);

/** The method as the list names it. @param {'average' | 'fifo'} m */
export const methodName = (m) =>
	m === 'fifo' ? 'FIFO (first in, first out)' : 'gleitender Durchschnitt';

/**
 * @param {import('./list.js').HoldingsList} list
 * @returns {string}
 */
export function holdingsCsv(list) {
	const c = list.cutoff;
	const rows = list.lines.map((l) => {
		/** @type {Record<(typeof CSV_COLUMNS)[number], string>} */
		const row = {
			nr: String(l.position),
			bestandsliste: list.number,
			stichtag: `${c.date} ${c.time}`,
			zeitzone: c.timeZone,
			stichtag_utc: c.instant,
			methode: methodName(list.method),
			konto: inert(l.account),
			sachkonto: l.ledger,
			// Two tokens of one symbol: with the contract.
			asset: inert(l.name),
			menge: quantityText(l.units, l.decimals),
			kurs_eur: l.rate ? l.rate.rate.replace('.', ',') : '',
			kurs_grundlage: l.rate?.basis ?? '',
			kurs_quelle: l.rate?.source ?? '',
			kurs_zeitpunkt: l.rate?.at ?? '',
			kurs_begruendung: inert(l.rate?.reason ?? ''),
			marktwert_eur: euroText(l.market),
			ak_fifo_eur: euroText(l.costFifo),
			ak_durchschnitt_eur: euroText(l.costAverage),
			ak_eur: euroText(l.cost),
			ansatz_eur: euroText(l.value),
			abschreibung_gesamt_eur: euroText(l.writeDown),
			abschreibung_jetzt_eur: l.change !== null && l.change < 0 ? euroText(-l.change) : '',
			zuschreibung_eur: l.change !== null && l.change > 0 ? euroText(l.change) : '',
			abgleich_quelle: l.check?.source ?? '',
			abgleich_zeitpunkt: l.check?.at ?? '',
			abgleich_differenz: l.check
				? quantityText(l.check.difference, l.check.decimals ?? l.decimals)
				: '',
			art: 'krypto',
			buchwert_eur: '',
			kursdifferenz_eur: '',
			kursdifferenz_buchen_eur: '',
			kurs_herkunft: l.rate
				? inert(poolDetail(l.rate, (iso) => localTime(iso, c.timeZone)).join(' | '))
				: ''
		};
		return CSV_COLUMNS.map((k) => quoted(row[k])).join(';');
	});
	const fx = (list.foreign?.lines ?? []).map((l) => {
		/** @type {Record<(typeof CSV_COLUMNS)[number], string>} */
		const row = {
			nr: String(l.position),
			bestandsliste: list.number,
			stichtag: `${c.date} ${c.time}`,
			zeitzone: c.timeZone,
			stichtag_utc: c.instant,
			methode: '',
			konto: inert(l.account),
			sachkonto: l.ledger,
			asset: inert(l.currency),
			menge: quantityText(l.units, l.decimals),
			kurs_eur: l.rate ? l.rate.rate.replace('.', ',') : '',
			kurs_grundlage: l.rate?.basis ?? '',
			kurs_quelle: l.rate?.source ?? '',
			kurs_zeitpunkt: l.rate?.fxDay ?? l.rate?.at ?? '',
			kurs_begruendung: inert(l.rate?.reason ?? ''),
			marktwert_eur: euroText(l.value),
			ak_fifo_eur: '',
			ak_durchschnitt_eur: '',
			ak_eur: '',
			ansatz_eur: euroText(l.value),
			abschreibung_gesamt_eur: '',
			abschreibung_jetzt_eur: '',
			zuschreibung_eur: '',
			abgleich_quelle: l.check?.source ?? '',
			abgleich_zeitpunkt: l.check?.at ?? '',
			abgleich_differenz: l.check ? quantityText(l.check.difference, l.decimals) : '',
			art: 'fremdwaehrung',
			buchwert_eur: euroText(l.bookCents),
			kursdifferenz_eur: euroText(l.difference),
			kursdifferenz_buchen_eur: euroText(l.change),
			kurs_herkunft: ''
		};
		return CSV_COLUMNS.map((k) => quoted(row[k])).join(';');
	});
	return `\uFEFF${[CSV_COLUMNS.join(';'), ...rows, ...fx].join('\r\n')}\r\n`;
}
