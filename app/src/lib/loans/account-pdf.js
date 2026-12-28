// A lender's loan account as PDF/A-2b (#1258): on A4, numbered like a
// receipt – the receipt of the year's interest. The head names the lender,
// the fiscal year, the rate and how the days are counted; then every payout
// and repayment with the running balance between the balance before the year
// and at its end – an opening balance carried over from books kept elsewhere
// named with its day and its source; then the interest line by line – from, to, days, balance,
// rate, interest – and its sum, and the interest paid in the year. Where the
// interest is held back, the reason stands instead of a figure. Every page ends with a note to check it with
// the tax adviser. Loaded only when the account is downloaded.

/* eslint-disable belege/no-german -- a document for German books stays German (#192) */

import { rgb } from 'pdf-lib';
import { createPdfA, pdfText, savePdfA } from '@le-space/pdf';

import { formatDate, formatMoney } from '../bank/format.js';
import { DOCUMENT_LOCALE } from '../i18n/index.js';
import { formatPercent } from './format.js';
import { loanAccountNumber } from './document.js';
import { ratesFor } from './rates.js';

const PAGE = /** @type {[number, number]} */ ([595.28, 841.89]);
const MARGIN = 42;
const ROW = 12;
const SIZE = 8;
const GREY = rgb(0.4, 0.4, 0.4);
const RULE = rgb(0.8, 0.8, 0.8);
const WIDTH = PAGE[0] - 2 * MARGIN;

const DAY_COUNT = /** @type {Record<string, string>} */ ({
	'act/act': 'taggenau, 365 oder 366 Tage im Jahr (act/act)',
	'act/365': 'taggenau über 365 Tage (act/365)',
	'30/360': 'kaufmännisch, 30 Tage je Monat, 360 im Jahr (30/360)'
});
const HELD = /** @type {Record<string, string>} */ ({
	'no-rate':
		'Für dieses Darlehen ist kein Zinssatz festgelegt – auch kein zinsloses. Es wurden keine Zinsen berechnet.',
	unpriced:
		'Eine Buchung dieses Darlehens hat keinen Euro-Wert (kein Kurs): Der Saldo steht nicht fest, es wurden keine Zinsen berechnet.'
});

/** @param {number} cents */
const euro = (cents) => formatMoney(cents, 'EUR', DOCUMENT_LOCALE);
/** @param {string} day */
const date = (day) => formatDate(day, DOCUMENT_LOCALE);
/** @param {string | number} percent */
const pct = (percent) => formatPercent(percent, true, DOCUMENT_LOCALE);

/** @typedef {{ key: string, title: string, width: number, align: 'left' | 'right' }} Column */

/** @type {Column[]} */
const MOVEMENTS = [
	{ key: 'date', title: 'Datum', width: 58, align: 'left' },
	{ key: 'account', title: 'Konto', width: 100, align: 'left' },
	{ key: 'text', title: 'Buchung', width: 137, align: 'left' },
	{ key: 'payout', title: 'Auszahlung', width: 70, align: 'right' },
	{ key: 'repayment', title: 'Rückzahlung', width: 70, align: 'right' },
	{ key: 'balance', title: 'Saldo', width: 76, align: 'right' }
];
/** @type {Column[]} */
const INTEREST = [
	{ key: 'from', title: 'Von', width: 70, align: 'left' },
	{ key: 'to', title: 'Bis', width: 70, align: 'left' },
	{ key: 'days', title: 'Tage', width: 70, align: 'right' },
	{ key: 'balance', title: 'Saldo', width: 110, align: 'right' },
	{ key: 'rate', title: 'Zinssatz', width: 80, align: 'right' },
	{ key: 'interest', title: 'Zinsen', width: 111, align: 'right' }
];

/**
 * @param {object} p
 * @param {import('./lenders.js').Lender} p.lender
 * @param {{ key: string, from: string, to: string }} p.period the fiscal year
 * @param {import('./timeline.js').LoanTimeline} p.timeline
 * @param {import('./interest.js').LoanInterest} p.interest
 * @param {string | null} p.defaultPercent the settings' default rate
 * @param {(accountId: string) => string} [p.accountName]
 * @param {{ created?: Date, company?: string }} [o]
 * @returns {Promise<{ bytes: Uint8Array, fileName: string, number: string }>}
 */
export async function loanAccountPdf(
	{ lender, period, timeline, interest, defaultPercent, accountName = () => '' },
	{ created = new Date(), company = '' } = {}
) {
	const { pdf, fonts } = await createPdfA();
	const { regular, bold } = fonts;
	const number = loanAccountNumber(period, lender);

	/** @type {import('pdf-lib').PDFPage} */
	let page = pdf.addPage(PAGE);
	let y = PAGE[1] - MARGIN;
	/** @type {Column[] | null} the table being drawn: its head is repeated on a new page */
	let columns = null;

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

	function rule() {
		page.drawLine({
			start: { x: MARGIN, y: y + ROW - 3 },
			end: { x: MARGIN + WIDTH, y: y + ROW - 3 },
			thickness: 0.5,
			color: RULE
		});
	}

	/** @param {Record<string, string>} values @param {import('@le-space/pdf').Face} [font] */
	function cells(values, font = regular) {
		let x = MARGIN;
		for (const col of columns ?? []) {
			if (values[col.key]) cell(values[col.key], x, col.width, col.align, font);
			x += col.width;
		}
		y -= ROW;
	}

	function tableHeader() {
		cells(Object.fromEntries((columns ?? []).map((col) => [col.key, col.title])), bold);
		rule();
	}

	/** @param {number} rows */
	function room(rows) {
		if (y - rows * ROW > MARGIN + 24) return;
		page = pdf.addPage(PAGE);
		y = PAGE[1] - MARGIN;
		cell(`Darlehenskonto ${number} · ${lender.name}`, MARGIN, WIDTH, 'left', bold, 9);
		y -= ROW * 2;
		if (columns) tableHeader();
	}

	/** @param {Record<string, string>} values @param {import('@le-space/pdf').Face} [font] */
	function row(values, font = regular) {
		room(1);
		cells(values, font);
	}

	/** @param {string} text @param {import('@le-space/pdf').Face} [font] @param {number} [size] */
	function line(text, font = regular, size = 8.5) {
		room(1);
		cell(text, MARGIN, WIDTH, 'left', font, size);
		y -= ROW + 1;
	}

	/** A paragraph, wrapped by words. @param {string} text */
	function paragraph(text) {
		let current = '';
		for (const word of pdfText(text).split(' ')) {
			const next = current ? `${current} ${word}` : word;
			if (current && regular.width(next, 8.5) > WIDTH - 3) {
				line(current);
				current = word;
			} else current = next;
		}
		if (current) line(current);
	}

	// The head.
	bold.draw(page, pdfText('Darlehenskonto'), { x: MARGIN, y: y - 14, size: 16 });
	cell(company || 'Belege', PAGE[0] - MARGIN - 250, 250, 'right', bold, 10);
	y -= 32;
	const rates = ratesFor(lender, defaultPercent).filter((r) => r.from <= period.to);
	// The rates that held in the year: the last one from before it, and every later one.
	const before = rates.filter((r) => r.from <= period.from).at(-1);
	const held = [...(before ? [before] : []), ...rates.filter((r) => r.from > period.from)];
	const rateText = held.length
		? held
				.map((r, i) =>
					i === 0 && r.from <= period.from ? pct(r.percent) : `${pct(r.percent)} ab ${date(r.from)}`
				)
				.join(', ')
		: 'keiner festgelegt';
	for (const text of [
		`Nr. ${number}`,
		`Darlehensgeber: ${lender.name}`,
		`Darlehensnehmer: ${company || '—'}`,
		`Geschäftsjahr: ${date(period.from)} – ${date(period.to)}`,
		`Zinssatz pro Jahr: ${rateText} · Zinstage: ${DAY_COUNT[interest.dayCount] ?? interest.dayCount}`,
		`Erstellt am ${date(created.toISOString().slice(0, 10))} aus den Buchungen in Belege`
	]) {
		cell(text, MARGIN, WIDTH, 'left', regular, 8.5);
		y -= ROW + 1;
	}

	// The movements.
	y -= ROW;
	line('Bewegungen', bold, 10);
	columns = MOVEMENTS;
	tableHeader();
	row({ text: `Stand vor dem ${date(period.from)}`, balance: euro(timeline.openingCents) }, bold);
	if (timeline.carried && timeline.carriedCents)
		row({
			date: date(timeline.carried.date),
			text: 'Anfangsbestand',
			balance: euro(timeline.carriedCents)
		});
	for (const r of timeline.rows) {
		row({
			date: date(r.date),
			account: accountName(r.accountId),
			text: `${r.text || (r.direction === 'payout' ? 'Auszahlung' : 'Rückzahlung')}${r.unpriced ? ' (ohne Kurs)' : ''}${r.interestCents ? ` (ohne ${euro(r.interestCents)} Zinsen)` : ''}`,
			payout: r.direction === 'payout' && !r.unpriced ? euro(r.cents) : '',
			repayment: r.direction === 'repayment' && !r.unpriced ? euro(-r.cents) : '',
			balance: euro(r.balanceCents)
		});
	}
	room(1);
	rule();
	cells(
		{
			text: `Stand am ${date(period.to)}`,
			payout: euro(timeline.paidOutCents),
			repayment: euro(timeline.repaidCents),
			balance: euro(timeline.closingCents)
		},
		bold
	);
	columns = null;
	y -= 3;
	if (timeline.carried)
		paragraph(
			`Anfangsbestand zum ${date(timeline.carried.date)}: ${euro(timeline.carried.cents)} – ${timeline.carried.source || 'ohne Angabe der Quelle'}. Nur das Kapital, ohne aufgelaufene Zinsen aus Vorjahren. Keine Buchung dieses Geschäftsjahrs: Der Betrag steht im Eröffnungsbilanzwert des Darlehenskontos.${timeline.replaced ? ` ${timeline.replaced} als Darlehen markierte Buchung(en) bis zu diesem Tag sind darin enthalten und zählen nicht gesondert.` : ''}`
		);
	if (timeline.unpriced)
		paragraph(
			`${timeline.unpriced} Buchung(en) ohne Kurs: Sie haben keinen Euro-Wert und fehlen im Saldo.`
		);
	paragraph(
		'Das Darlehen wird in Euro geführt: Eine Bewegung in Krypto zählt mit ihrem Euro-Wert des Tages.'
	);

	// The interest.
	y -= ROW;
	room(4);
	line('Zinsen des Geschäftsjahrs', bold, 10);
	if (interest.held) paragraph(HELD[interest.held] ?? interest.held);
	else if (!interest.lines.length) paragraph('Kein Saldo in diesem Geschäftsjahr, keine Zinsen.');
	else {
		columns = INTEREST;
		tableHeader();
		for (const l of interest.lines) {
			row({
				from: date(l.from),
				to: date(l.to),
				days: `${l.days}/${l.basis}`,
				balance: euro(l.balanceCents),
				rate: pct(l.percent ?? '0'),
				interest: euro(l.interestCents ?? 0)
			});
		}
		room(1);
		rule();
		cells(
			{
				from: 'Summe',
				interest: euro(interest.interestCents)
			},
			bold
		);
		columns = null;
		y -= 3;
		paragraph(
			interest.interestFree
				? 'Zinslos: 0 % ist ausdrücklich festgelegt.'
				: 'Je Zeile: Saldo × Zinssatz × Tage ÷ Tage des Jahres, auf den Cent gerundet. Einfache Zinsen, kein Zinseszins: Die Zinsen erhöhen den Saldo nicht. Der Tag der Auszahlung trägt noch keine Zinsen, der Tag der Rückzahlung noch welche.'
		);
	}

	// The interest paid: not a repayment, so apart from the movements.
	if (timeline.interestPayments.length) {
		y -= ROW;
		room(3);
		line('Gezahlte Zinsen im Geschäftsjahr', bold, 10);
		columns = MOVEMENTS;
		for (const p of timeline.interestPayments) {
			row({
				date: date(p.date),
				account: accountName(p.accountId),
				text: `${p.text || 'Zinszahlung'}${p.part ? ' (Zinsanteil)' : ''}${p.unpriced ? ' (ohne Kurs)' : ''}`,
				balance: p.unpriced ? '' : euro(p.cents)
			});
		}
		room(1);
		rule();
		cells({ text: 'Summe', balance: euro(timeline.interestPaidCents) }, bold);
		columns = null;
		y -= 3;
		paragraph('Zinszahlungen tilgen das Darlehen nicht und stehen nicht im Saldo.');
	}

	// Every page: number, page, and the note.
	const pages = pdf.getPages();
	pages.forEach((p, i) => {
		page = p;
		y = MARGIN - 10;
		cell(
			`Darlehenskonto ${number} · Seite ${i + 1} von ${pages.length} · Aus den Buchungen vorbereitet. Vertrag, Zinssatz und Konten mit der Steuerberatung abstimmen – keine Steuerberatung.`,
			MARGIN,
			WIDTH,
			'left',
			regular,
			6.5,
			GREY
		);
	});

	const bytes = await savePdfA(pdf, {
		title: `Darlehenskonto ${number}`,
		subject: `Darlehenskonto ${date(period.from)} – ${date(period.to)}`,
		creator: 'Belege',
		created,
		language: 'de-DE',
		seed: `${number}|${period.from}|${period.to}|${created.toISOString()}`
	});
	return { bytes, fileName: `Darlehenskonto_${number}.pdf`, number };
}
