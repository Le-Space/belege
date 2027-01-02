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
import { SOURCE, localTime, poolDetail, rateBasis, rateDetail } from './rate-text.js';

const PAGE = /** @type {[number, number]} */ ([841.89, 595.28]);
const MARGIN = 36;
const ROW = 11;
const SIZE = 7.5;
const GREY = rgb(0.4, 0.4, 0.4);
const RULE = rgb(0.8, 0.8, 0.8);

const START_SOURCE = /** @type {Record<string, string>} */ ({
	takeover: 'Übernahme',
	chain: 'erste Transaktion auf der Chain',
	ledger: 'erster Eintrag im Ledger der Börse',
	manual: 'eigene Angabe'
});

// Why there is none – the network, the bridge – is the app's to say, on the page the list is
// made from; the document says what is.
const NO_RATE = 'zum Stichtag liegt kein Kurs vor';

const WARNING = /** @type {Record<string, string>} */ ({
	negative: 'mehr abgegangen als zugegangen – eine Buchung fehlt',
	'unpaired-out': 'Umbuchung versandt, bis zum Stichtag nicht empfangen',
	'unpaired-in': 'Umbuchung empfangen ohne Versand – zum gebuchten Wert als Zugang gezählt',
	'cost-missing': 'Zugang ohne Euro-Wert – mit 0 € Anschaffungskosten gezählt',
	invalid: 'eine Buchung ohne gültige Menge oder gültigen Wert ist nicht mitgezählt',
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
	const local = (iso) => localTime(iso, c.timeZone);
	const dateText = local(c.instant).slice(0, 10);
	/** `2026-12-31` → `31.12.2026` @param {string} d */
	const day = (d) => d.split('-').reverse().join('.');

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
	let columns = [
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
		// Two tokens of one symbol: which one, under the account.
		const token = l.name === l.asset ? '' : l.name;
		if (l.rate || token) {
			y += 2;
			let x = MARGIN;
			for (const col of columns) {
				if (col.key === 'account' && token) cell(token, x, col.width, 'left', regular, 6.5, GREY);
				if (col.key === 'source' && l.rate)
					cell(local(l.rate.at), x, col.width, 'left', regular, 6.5, GREY);
				x += col.width;
			}
			y -= ROW;
		}
	}
	rule();
	for (const a of list.assets) {
		room(1, true);
		const mine = list.lines.filter((l) => l.coin === a.coin);
		row(
			{
				account: `Summe ${a.name}`,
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
	// The realised results of the year's disposals (#1224), as the export books them.
	if (list.realised.count)
		line(
			`Realisiertes Ergebnis aus ${list.realised.count} ${list.realised.count === 1 ? 'Abgang' : 'Abgängen'} seit dem Stichtag des Vorjahres: ${euro(list.realised.sum)} nach ${methodName(list.method)}${list.realised.unknown ? ` (bei ${list.realised.unknown} nicht bekannt: Anschaffungskosten fehlen)` : ''} – Methode und Konten mit der Steuerberatung abzustimmen`
		);
	// Write-downs of the date before on what went out since (#1232), booked back at this date.
	for (const r of list.releases ?? [])
		line(
			`Auflösung der Abschreibung des Vorjahres auf ${r.count} ${r.count === 1 ? 'Abgang' : 'Abgänge'} ${r.asset}${r.ledger ? ` (Sachkonto ${r.ledger})` : ''}: ${euro(r.cents)} – das Ergebnis des Abgangs ist gegen die Anschaffungskosten gebucht`
		);
	// Write-downs of the date before that went with transferred units to another ledger account (#1234).
	for (const x of list.moves ?? [])
		line(
			`Abschreibung des Vorjahres auf umgebuchte Einheiten ${x.asset} (${x.accounts.join(', ')}): ${euro(x.cents)} von Sachkonto ${x.from || '–'} nach ${x.to || '–'} – die Umbuchung selbst ist zu Anschaffungskosten gebucht`
		);

	// Bank accounts in another currency (#1222), numbered after the crypto rows.
	const fx = list.foreign?.lines ?? [];
	if (fx.length) {
		y -= ROW / 2;
		line('Bankkonten in Fremdwährung (§ 256a HGB)', bold, 10);
		line(
			'Umrechnung zum Devisenkassamittelkurs des Stichtags (EZB-Referenzkurs, oder der letzte davor); Restlaufzeit bis ein Jahr: ohne Anschaffungskosten- und Realisationsprinzip. Buchwert = Euro-Beträge der Buchungen zu ihren Tageskursen.'
		);
		columns = [
			{ key: 'nr', title: 'Nr.', width: 22, align: 'left' },
			{ key: 'account', title: 'Konto', width: 150, align: 'left' },
			{ key: 'quantity', title: 'Saldo', width: 96, align: 'right' },
			{ key: 'rate', title: 'Kurs EUR', width: 66, align: 'right' },
			{ key: 'source', title: 'Kurs: Grundlage, Quelle, Tag', width: 140, align: 'left' },
			{ key: 'value', title: 'Wert EUR', width: 70, align: 'right' },
			{ key: 'book', title: 'Buchwert', width: 70, align: 'right' },
			{ key: 'difference', title: 'Differenz', width: 70, align: 'right' },
			{ key: 'change', title: 'zu buchen', width: 70, align: 'right' },
			{ key: 'check', title: 'Abgleich', width: 44, align: 'right' }
		];
		room(3);
		tableHeader();
		for (const l of fx) {
			room(2, true);
			row({
				nr: String(l.position),
				account: l.ledger ? `${l.account} (${l.ledger})` : l.account,
				quantity: qty(l.units, l.decimals, l.currency),
				rate: l.rate ? formatRate(l.rate.rate, DOCUMENT_LOCALE) : '—',
				source: l.rate
					? `${rateBasis(l.rate)} · ${l.rate.fxDay ?? local(l.rate.at).slice(0, 10)}`
					: 'kein Kurs',
				value: euro(l.value),
				book: `${euro(l.bookCents)}${l.incomplete ? '*' : ''}`,
				difference: euro(l.difference),
				change: euro(l.change),
				check: !l.check ? '—' : l.check.ok ? 'stimmt' : 'Differenz'
			});
		}
		rule();
		const t = /** @type {import('./foreign.js').ForeignList} */ (list.foreign).total;
		room(1, true);
		row(
			{
				account: 'Gesamt Fremdwährung',
				value: euro(t.value),
				book: euro(t.bookCents),
				difference: euro(t.difference),
				change: t.complete ? euro(t.change) : 'unvollständig'
			},
			bold
		);
		y -= ROW / 2;
		line(
			`Differenz = Wert − Buchwert (> 0 Kursgewinn, < 0 Kursverlust); zu buchen = Differenz − Differenz zum Stichtag ${list.foreign?.previousDate}.${fx.some((l) => l.incomplete) ? ' * Buchwert unvollständig: Buchungen ohne Kurs oder ohne Betrag in der Währung.' : ''}`
		);
		for (const l of fx) {
			if (l.rate) line(`Nr. ${l.position}: ${rateDetail(l.rate, local).join(' · ')}`);
			else if (l.missing) line(`Nr. ${l.position}: ${l.currency}: ${NO_RATE}.`);
			if (l.check && !l.check.ok)
				line(
					`Nr. ${l.position}: Buchungen ${qty(l.check.booked, l.decimals, l.currency)}, Saldo laut Bank am ${local(l.check.at).slice(0, 10)} ${qty(l.check.reported, l.decimals, l.currency)} – Differenz ${qty(l.check.difference, l.decimals, l.currency)}: eine Buchung fehlt oder ist falsch.`
				);
		}
	}

	// The rates.
	y -= ROW / 2;
	line('Stichtagskurse', bold, 10);
	for (const a of list.assets) {
		const r = a.rate;
		if (!r) {
			line(`${a.name}: ${NO_RATE}.`);
			continue;
		}
		const detail = rateDetail(r, local);
		line(`${a.name === a.asset ? '' : `${a.name} – `}${detail.join(' · ')}`);
		for (const text of poolDetail(r, local)) line(`    ${text}`);
	}
	for (const what of Object.keys(list.rateErrors))
		line(`${what}: kein Kurs zum früheren Stichtag; eine Abschreibung von damals fehlt.`);

	// Differences and notes.
	const absent = list.absent ?? [];
	if (list.differences.length || list.warnings.length || absent.length) {
		y -= ROW / 2;
		line('Abgleich und Hinweise', bold, 10);
		for (const d of list.differences) {
			const l = list.lines.find((x) => x.accountId === d.account && x.asset === d.asset);
			const q = (/** @type {string} */ u) => qty(u, d.decimals ?? l?.decimals ?? 0, d.asset);
			line(
				`${l?.account ?? d.account}: Buchungen ${q(d.booked)}, Saldo laut ${SOURCE[d.source] ?? d.source} am ${local(d.at)} ${q(d.reported)} – Differenz ${q(d.difference)}: eine Buchung fehlt oder ist falsch.`
			);
		}
		for (const w of list.warnings) {
			line(
				`${[w.label, w.quantity || w.name].filter(Boolean).join(' ')}: ${WARNING[w.code] ?? w.code}`
			);
		}
		// Not in the list, and not known to be new at the date (first-seen.js).
		for (const a of absent) {
			const since = a.start
				? `seit ${day(a.start)} (${START_SOURCE[a.startSource ?? ''] ?? 'belegt'})`
				: '';
			line(
				a.reason === 'history-missing'
					? `${a.label}: nicht in der Liste, obwohl es das Konto ${since} gibt – bis zum Stichtag keine Buchung: Historie fehlt.`
					: a.reason === 'no-bookings'
						? `${a.label}: nicht in der Liste – keine Buchung, die Quelle meldet aber einen Saldo.`
						: `${a.label}: nicht in der Liste – erste Buchung am ${day(a.first ?? '')}, nach dem Stichtag; seit wann es das Konto gibt, ist nicht belegt.`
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
