// The Bestandsliste as PDF/A-2b (#1193): the crypto holdings at a
// balance-sheet date on A4 landscape, numbered like a receipt. The head
// names the date with the books' time zone and the cut-off in UTC, the
// method and the rule of valuation; the table the same columns as the page
// and the CSV (list.js); after it the totals, every closing rate with its
// basis, source and moment (and a reason where it was set by hand), the
// differences to the balances the sources reported and what the computation
// noticed. Every page ends with a note to check it with the tax adviser.
// Loaded only when the list is downloaded.

/* eslint-disable belege/no-german -- a list for German annual accounts stays German (#192) */

import { rgb } from 'pdf-lib';
import { createPdfA, pdfText, savePdfA } from '@le-space/pdf';

import { formatMoney } from '../bank/format.js';
import { formatQuantity } from '../assets/quantity.js';
import { formatRate } from '../assets/valuation.js';
import { DOCUMENT_LOCALE } from '../i18n/index.js';
import { methodName } from './list-csv.js';

const PAGE = /** @type {[number, number]} */ ([841.89, 595.28]);
const MARGIN = 36;
const ROW = 11;
const SIZE = 7.5;
const GREY = rgb(0.4, 0.4, 0.4);
const RULE = rgb(0.8, 0.8, 0.8);

const BASIS = /** @type {Record<string, string>} */ ({
	market: 'Marktkurs',
	peg: '1 USD (EZB)',
	manual: 'von Hand'
});
const SOURCE = /** @type {Record<string, string>} */ ({
	kraken: 'Kraken',
	coingecko: 'CoinGecko',
	ecb: 'EZB',
	manual: 'von Hand',
	explorer: 'Explorer',
	history: 'Wallet-Historie',
	sync: 'letzter Abruf',
	chain: 'Chain'
});
/** Basis and source of a rate, once where they say the same ("von Hand"). @param {{ basis: string, source: string }} r */
const rateBasis = (r) => {
	const basis = BASIS[r.basis] ?? r.basis;
	const source = SOURCE[r.source] ?? r.source;
	return basis === source ? basis : `${basis}, ${source}`;
};
const WARNING = /** @type {Record<string, string>} */ ({
	negative: 'mehr abgegangen als zugegangen – eine Buchung fehlt',
	'unpaired-out': 'Umbuchung versandt, bis zum Stichtag nicht empfangen',
	'unpaired-in': 'Umbuchung empfangen ohne Versand – zum gebuchten Wert als Zugang gezählt',
	'cost-missing': 'Zugang ohne Euro-Wert – mit 0 € Anschaffungskosten gezählt',
	invalid: 'Buchung ohne gültige Menge übergangen',
	decimals: 'Buchungen mit unterschiedlichen Nachkommastellen übergangen',
	'no-rate': 'kein Kurs',
	'bad-rate': 'Kurs ungültig',
	'carry-mismatch': 'Abschreibungen des Vorjahrs passen nicht zur Bewertungseinheit'
});

/** @param {number | null} cents */
const euro = (cents) => (cents === null ? '—' : formatMoney(cents, 'EUR', DOCUMENT_LOCALE));
/** @param {string} units @param {number} decimals @param {string} [asset] */
const qty = (units, decimals, asset = '') =>
	formatQuantity(units, decimals, asset, { locale: DOCUMENT_LOCALE });

/**
 * @param {import('./list.js').HoldingsList} list
 * @param {{ created?: Date, company?: string }} [o]
 * @returns {Promise<{ bytes: Uint8Array, fileName: string }>}
 */
export async function holdingsPdf(list, { created = new Date(), company = '' } = {}) {
	const { pdf, fonts } = await createPdfA();
	const { regular, bold } = fonts;
	const c = list.cutoff;
	/** An instant in the books' time zone, with seconds. @param {string} iso */
	const local = (iso) => {
		const ms = Date.parse(iso);
		if (!Number.isFinite(ms)) return iso;
		return new Intl.DateTimeFormat(DOCUMENT_LOCALE, {
			day: '2-digit',
			month: '2-digit',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			timeZone: c.timeZone
		}).format(ms);
	};
	const dateText = local(c.instant).slice(0, 10);

	/** @type {import('pdf-lib').PDFPage} */
	let page = pdf.addPage(PAGE);
	let y = PAGE[1] - MARGIN;

	/**
	 * @param {string} text
	 * @param {number} x
	 * @param {number} width
	 * @param {'left' | 'right'} [align]
	 * @param {import('@le-space/pdf').Face} [font]
	 * @param {number} [size]
	 * @param {import('pdf-lib').RGB} [color]
	 */
	function cell(text, x, width, align = 'left', font = regular, size = SIZE, color = undefined) {
		let s = pdfText(text);
		if (font.width(s, size) > width - 3) {
			while (s && font.width(`${s}…`, size) > width - 3) s = s.slice(0, -1);
			s = `${s.trimEnd()}…`;
		}
		const w = font.width(s, size);
		font.draw(page, s, {
			x: align === 'right' ? x + width - 3 - w : x,
			y,
			size,
			...(color ? { color } : {})
		});
	}

	/** @type {{ key: string, title: string, width: number, align: 'left' | 'right' }[]} */
	const columns = [
		{ key: 'nr', title: 'Nr.', width: 22, align: 'left' },
		{ key: 'account', title: 'Konto', width: 106, align: 'left' },
		{ key: 'quantity', title: 'Menge', width: 88, align: 'right' },
		{ key: 'rate', title: 'Kurs EUR', width: 62, align: 'right' },
		{ key: 'source', title: 'Kurs: Grundlage, Quelle, Zeitpunkt', width: 128, align: 'left' },
		{ key: 'market', title: 'Marktwert', width: 62, align: 'right' },
		{ key: 'fifo', title: 'AK FIFO', width: 60, align: 'right' },
		{ key: 'average', title: 'AK Ø', width: 60, align: 'right' },
		{ key: 'value', title: 'Ansatz', width: 62, align: 'right' },
		{ key: 'change', title: 'Ab-/Zuschreibung', width: 76, align: 'right' },
		{ key: 'check', title: 'Abgleich', width: 44, align: 'right' }
	];
	const tableWidth = columns.reduce((s, col) => s + col.width, 0);

	function rule() {
		page.drawLine({
			start: { x: MARGIN, y: y + ROW - 3 },
			end: { x: MARGIN + tableWidth, y: y + ROW - 3 },
			thickness: 0.5,
			color: RULE
		});
	}

	function tableHeader() {
		let x = MARGIN;
		for (const col of columns) {
			cell(col.title, x, col.width, col.align, bold);
			x += col.width;
		}
		y -= ROW;
		rule();
	}

	/** @param {number} rows @param {boolean} [table] */
	function room(rows, table = false) {
		if (y - rows * ROW > MARGIN + 24) return;
		page = pdf.addPage(PAGE);
		y = PAGE[1] - MARGIN;
		cell(`Bestandsliste ${list.number} · Stichtag ${dateText}`, MARGIN, 500, 'left', bold, 9);
		y -= ROW * 2;
		if (table) tableHeader();
	}

	/** @param {Record<string, string>} values @param {import('@le-space/pdf').Face} [font] */
	function row(values, font = regular) {
		let x = MARGIN;
		for (const col of columns) {
			if (values[col.key]) cell(values[col.key], x, col.width, col.align, font);
			x += col.width;
		}
		y -= ROW;
	}

	/** @param {string} text @param {import('@le-space/pdf').Face} [font] @param {number} [size] */
	function line(text, font = regular, size = 8.5) {
		room(1);
		cell(text, MARGIN, PAGE[0] - 2 * MARGIN, 'left', font, size);
		y -= ROW + 1;
	}

	// Head.
	bold.draw(page, pdfText('Bestandsliste Krypto zum Stichtag'), { x: MARGIN, y: y - 14, size: 16 });
	cell(company || 'Belege', PAGE[0] - MARGIN - 250, 250, 'right', bold, 10);
	y -= 32;
	for (const text of [
		`Nr. ${list.number}`,
		`Stichtag: ${local(c.instant)} (${c.timeZone}) = ${c.instant} UTC`,
		`Methode der Anschaffungskosten: ${methodName(list.method)} · Bewertungseinheit: ${list.scope === 'wallet' ? 'je Konto (Wallet)' : 'je Asset über alle Konten'}`,
		'Bewertung: strenges Niederstwertprinzip für Umlaufvermögen (§ 253 Abs. 4 HGB); Zuschreibung höchstens bis zu den Anschaffungskosten (§ 253 Abs. 5 HGB)',
		`Erstellt am ${local(created.toISOString())} aus den Buchungen in Belege`
	]) {
		cell(text, MARGIN, PAGE[0] - 2 * MARGIN, 'left', regular, 8.5);
		y -= ROW + 1;
	}
	y -= ROW;
	tableHeader();

	for (const l of list.lines) {
		room(2, true);
		row({
			nr: String(l.position),
			account: l.ledger ? `${l.account} (${l.ledger})` : l.account,
			quantity: qty(l.units, l.decimals, l.asset),
			rate: l.rate ? formatRate(l.rate.rate, DOCUMENT_LOCALE) : '—',
			source: l.rate ? rateBasis(l.rate) : 'kein Kurs',
			market: euro(l.market),
			fifo: euro(l.costFifo),
			average: euro(l.costAverage),
			value: euro(l.value),
			change:
				l.change === null
					? '—'
					: l.change === 0
						? euro(0)
						: `${l.change < 0 ? 'Ab.' : 'Zu.'} ${euro(Math.abs(l.change))}`,
			check: !l.check ? '—' : l.check.ok ? 'stimmt' : 'Differenz'
		});
		if (l.rate) {
			y += 2;
			let x = MARGIN;
			for (const col of columns) {
				if (col.key === 'source') cell(local(l.rate.at), x, col.width, 'left', regular, 6.5, GREY);
				x += col.width;
			}
			y -= ROW;
		}
	}
	rule();
	for (const a of list.assets) {
		room(1, true);
		const mine = list.lines.filter((l) => l.asset === a.asset);
		row(
			{
				account: `Summe ${a.asset}`,
				quantity: qty(a.units, a.decimals, a.asset),
				market: a.complete ? euro(a.market) : '—',
				fifo: euro(mine.reduce((n, l) => n + l.costFifo, 0)),
				average: euro(mine.reduce((n, l) => n + l.costAverage, 0)),
				value: a.complete ? euro(a.value) : '—',
				change: [
					a.writeDownNow ? `Ab. ${euro(a.writeDownNow)}` : '',
					a.writeUp ? `Zu. ${euro(a.writeUp)}` : ''
				]
					.filter(Boolean)
					.join(' · ')
			},
			regular
		);
	}
	room(1, true);
	row(
		{
			account: 'Gesamt',
			market: list.total.complete ? euro(list.total.market) : '—',
			fifo: euro(list.byMethod.fifo.cost),
			average: euro(list.byMethod.average.cost),
			value: list.total.complete ? euro(list.total.value) : 'unvollständig'
		},
		bold
	);
	y -= ROW / 2;
	line(
		`Abschreibungen zum Stichtag: ${euro(list.total.writeDownNow)} · Zuschreibungen: ${euro(list.total.writeUp)} · Abschreibungen insgesamt (AK − Ansatz): ${euro(list.total.writeDown)}`,
		bold
	);
	line(
		`Ansatz nach gleitendem Durchschnitt: ${list.byMethod.average.complete ? euro(list.byMethod.average.value) : 'unvollständig'} · nach FIFO: ${list.byMethod.fifo.complete ? euro(list.byMethod.fifo.value) : 'unvollständig'} – es gilt: ${methodName(list.method)}`
	);
	if (list.earlier.length)
		line(`Abschreibungen fortgeführt über die Stichtage ${list.earlier.join(', ')}.`);

	// The rates.
	y -= ROW / 2;
	line('Stichtagskurse', bold, 10);
	for (const a of list.assets) {
		const r = a.rate;
		if (!r) {
			const missing = list.missingRates.find((m) => m.asset === a.asset);
			line(`${a.asset}: kein Kurs${missing ? ` (${missing.error})` : ''}`);
			continue;
		}
		const detail = [
			`${a.asset}: ${formatRate(r.rate, DOCUMENT_LOCALE)} EUR`,
			BASIS[r.basis] ?? r.basis,
			r.source === r.basis ? '' : `Quelle ${SOURCE[r.source] ?? r.source}`,
			`Kurs für ${local(r.at)} (${r.at})`,
			r.ref ? `Ref. ${r.ref}` : '',
			r.pair ? `Paar ${r.pair}` : '',
			r.via
				? `${r.via.price} ${r.via.quote} je Einheit, EZB-Referenzkurs ${r.via.fxDay}: ${r.via.perEur.replace('.', ',')} ${r.via.quote} je EUR`
				: '',
			r.precision === 'day' ? 'Tageskurs, kein Kurs zur Uhrzeit gefunden' : '',
			r.reason ? `Begründung: ${r.reason}` : ''
		].filter(Boolean);
		line(detail.join(' · '));
	}
	for (const [what, error] of Object.entries(list.rateErrors))
		line(
			`${what}: kein Kurs zum früheren Stichtag (${error}); eine Abschreibung von damals fehlt.`
		);

	// Differences and notes.
	if (list.differences.length || list.warnings.length) {
		y -= ROW / 2;
		line('Abgleich und Hinweise', bold, 10);
		for (const d of list.differences) {
			const l = list.lines.find((x) => x.accountId === d.account && x.asset === d.asset);
			line(
				`${l?.account ?? d.account}: Buchungen ${qty(d.booked, l?.decimals ?? 0, d.asset)}, Saldo laut ${SOURCE[d.source] ?? d.source} am ${local(d.at)} ${qty(d.reported, l?.decimals ?? 0, d.asset)} – Differenz ${qty(d.difference, l?.decimals ?? 0, d.asset)}: eine Buchung fehlt oder ist falsch.`
			);
		}
		for (const w of list.warnings) {
			const l = list.lines.find((x) => x.accountId === /** @type {any} */ (w).account);
			line(
				`${[l?.account, /** @type {any} */ (w).asset].filter(Boolean).join(' ')}: ${WARNING[w.code] ?? w.code}`
			);
		}
	}

	// Every page: number, page, and the note.
	const pages = pdf.getPages();
	pages.forEach((p, i) => {
		page = p;
		y = MARGIN - 10;
		cell(
			`Bestandsliste ${list.number} · Seite ${i + 1} von ${pages.length} · Aus den Buchungen vorbereitet. Methode, Kurse und Ansatz mit der Steuerberatung abstimmen – keine Steuerberatung.`,
			MARGIN,
			PAGE[0] - 2 * MARGIN,
			'left',
			regular,
			7,
			GREY
		);
	});

	const bytes = await savePdfA(pdf, {
		title: `Bestandsliste ${list.number}`,
		subject: `Krypto-Bestände zum Stichtag ${c.date}`,
		creator: 'Belege',
		created,
		language: 'de-DE',
		seed: `${list.number}|${c.instant}|${list.method}|${created.toISOString()}`
	});
	return { bytes, fileName: `Bestandsliste_${c.date}.pdf` };
}
