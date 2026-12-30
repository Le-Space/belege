// Draws a monthly or yearly statement (statement.js) as an A4 PDF, in the browser, with
// pdf-lib. Loaded lazily by build.js. Text in any script the fonts have
// (@le-space/pdf): a Russian counterparty, a Turkish purpose. A wallet's
// network fees stand as one collective line (#1044); the annex after the
// closing part lists each fee with its time, transaction hash, quantity, rate and value.
//
// Below the bookings stands the closing part (statement-closing.js): small
// sums – quantity, book value, realised result, value at the balance-sheet
// date –, each line with its sign in front, a rule above the result, and
// numbered notes, only those that apply. The marks of the table (a rate's
// source, "AK", the star of a proposal) are explained in the last notes.
//
// The rate column (#1220) shows each rate rounded to six significant digits –
// every amount is computed from the stored rate, as before – and where rates
// of more than one source stand, a footnote number after each.
//
// A narrow column names the ledger account each booking was booked against
// (#1256), a proposal with a star; a small grey line under a booking names an
// own transfer's other account and why the line stands as it does
// (statement.js `hint`), as the collective fee lines have one.
//
// PDF/A-2b (@le-space/pdf), like the Bestandsliste; headings in the night blue
// of the Eigenbeleg's documents, figures in ink, no logo.

/* eslint-disable belege/no-german -- a PDF for German bookkeeping stays German (#192) */

import { rgb } from 'pdf-lib';

import { formatDate } from '../bank/format.js';
import { DOCUMENT_LOCALE, tDocument } from '../i18n/index.js';
import { formatQuantity } from '../assets/quantity.js';
import { rateOriginOf, rateOriginText } from '../assets/rate-origin.js';
import { formatRateRounded } from '../assets/valuation.js';
import { monthPeriod } from './statement.js';
import { BALANCE_SOURCE, closingPart, euroText as euros } from './statement-closing.js';
import { createPdfA, pdfText, savePdfA, wrapText } from '@le-space/pdf';

const A4 = /** @type {[number, number]} */ ([595.28, 841.89]);
const MARGIN = 42;
const ROW = 11;
const SIZE = 8;
const GREY = rgb(0.4, 0.4, 0.4);
const RULE = rgb(0.8, 0.8, 0.8);
/** Night blue, the accent of @le-space/eigenbeleg's documents (its layout.js ACCENT): headings only. */
const ACCENT = rgb(0x1f / 255, 0x33 / 255, 0x50 / 255);
/** The closing part: the sign, the label, the figures' right edge, what stands beside them. */
const CLOSING = { size: 9, row: 13, sign: 11, figure: 330, aside: 342, note: 8 };

/** The sources of the rates, as the legend under the totals names them. */
const SOURCE_NAME = /** @type {Record<string, string>} */ ({
	kraken: 'Kraken',
	coingecko: 'CoinGecko',
	ecb: 'EZB-Referenzkurs',
	cbr: 'Referenzkurs der Bank of Russia',
	nbk: 'Referenzkurs der Nationalbank Kasachstans',
	'cbr-cross': 'Kreuzkurs über RUB aus den Kursen der Bank of Russia',
	trade: 'Preis des Handels',
	dex: 'Preis eines DEX-Pools (Uniswap) im Block der Buchung',
	migration: 'Wert der dafür verbrannten alten Token',
	manual: 'von Hand gesetzt'
});

const SUPERSCRIPT = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];
/** `12` → `¹²` @param {number} n */
const superscript = (n) =>
	String(n)
		.split('')
		.map((d) => SUPERSCRIPT[Number(d)])
		.join('');

/**
 * A rate's source as the legend tells them apart: a rate by hand together
 * with where it comes from, so each origin is a source of its own.
 *
 * @param {Record<string, any> | null | undefined} valuation
 */
export function rateSource(valuation) {
	const source = String(valuation?.source ?? '');
	const origin = rateOriginOf(valuation);
	return origin ? `${SOURCE_NAME.manual}: ${rateOriginText(origin, tDocument)}` : source;
}

/**
 * The sources of a statement's rates, in the order they first stand, each
 * with its footnote number – none when all rates are of one source, which
 * the legend then names once.
 *
 * @param {import('./statement.js').StatementLine[]} lines
 * @returns {{ sources: string[], mark: (source: string) => string }}
 */
export function rateSources(lines) {
	/** @type {string[]} */
	const sources = [];
	for (const l of lines) {
		// An own transfer at cost shows no rate (#1234).
		const source = l.valuation?.rate && !l.atCost ? rateSource(l.valuation) : '';
		if (source && !sources.includes(source)) sources.push(source);
	}
	const several = sources.length > 1;
	return {
		sources,
		mark: (source) => (several ? superscript(sources.indexOf(source) + 1) : '')
	};
}

/**
 * The note on the rate column: how the rates are shown, and their sources.
 *
 * @param {string[]} sources
 */
export function rateLegend(sources) {
	const name = (/** @type {string} */ s) => SOURCE_NAME[s] ?? s;
	const named =
		sources.length > 1
			? `Kursquellen: ${sources.map((s, i) => `${superscript(i + 1)} ${name(s)}`).join(' · ')}.`
			: sources.length
				? `Kursquelle: ${name(sources[0])}.`
				: '';
	return `Kurs EUR: Tageskurs je Einheit, auf sechs Stellen gerundet; gerechnet mit dem vollen Kurs. ${named}`.trim();
}

/**
 * `(laut Kraken, abgestimmt)`: where the balance comes from, and for the
 * closing whether the bookings lead to it.
 *
 * @param {import('./statement.js').Balance} balance
 * @param {import('./statement.js').Reconciliation | null} [check]
 */
function balanceNote(balance, check = null) {
	const parts = [BALANCE_SOURCE[balance.source], check?.status === 'ok' ? 'abgestimmt' : ''];
	const text = parts.filter(Boolean).join(', ');
	return text ? ` (${text})` : '';
}

/**
 * @param {import('./statement.js').Statement} statement
 * @param {{ created: Date }} options
 * @returns {Promise<Uint8Array>}
 */
export async function statementPdf(statement, { created }) {
	const period = statement.period ?? monthPeriod(statement.month);
	const year = period.kind === 'year';
	// A year's statement (#1193) says so, and speaks of the year where a month's speaks of the month.
	const title = year ? 'Jahresauszug' : 'Kontoauszug';
	const { pdf, fonts } = await createPdfA();
	const { regular, bold } = fonts;

	const crypto =
		statement.lines.some((l) => l.quantity !== null) || Boolean(statement.balances?.closing.units);
	const asset = String(
		statement.account.asset ?? statement.lines.find((l) => l.asset)?.asset ?? ''
	);
	const decimals = Number(
		statement.account.decimals ?? statement.lines.find((l) => l.decimals !== null)?.decimals ?? 0
	);

	// The contra account of each booking (#1256), where the statement knows it: a narrow column
	// taken from the text's width, so the page stays A4.
	const withContra = statement.lines.some((l) => l.contra !== undefined);
	const CONTRA = 44;
	/** @type {{ key: string, title: string, width: number, align: 'left' | 'right', pad?: number }} */
	const contraColumn = { key: 'contra', title: 'Gegenkto.', width: CONTRA, align: 'left' };
	const textWidth = (crypto ? 164 : 324) - (withContra ? CONTRA : 0);
	/** @type {{ key: string, title: string, width: number, align: 'left' | 'right', pad?: number }[]} */
	const columns = crypto
		? [
				{ key: 'date', title: 'Datum', width: 50, align: 'left' },
				{ key: 'text', title: 'Buchung', width: textWidth, align: 'left' },
				...(withContra ? [contraColumn] : []),
				{ key: 'quantity', title: `Menge ${asset}`, width: 88, align: 'right' },
				{ key: 'rate', title: 'Kurs EUR', width: 76, align: 'right' },
				{ key: 'amount', title: 'Betrag EUR', width: 66, align: 'right' },
				{ key: 'receipt', title: 'Beleg', width: 67, align: 'left', pad: 10 }
			]
		: [
				{ key: 'date', title: 'Datum', width: 50, align: 'left' },
				{ key: 'text', title: 'Buchung', width: textWidth, align: 'left' },
				...(withContra ? [contraColumn] : []),
				{ key: 'amount', title: 'Betrag EUR', width: 70, align: 'right' },
				{ key: 'receipt', title: 'Beleg', width: 67, align: 'left', pad: 10 }
			];
	/** `1360`, a proposal `1360*`. @param {import('./statement.js').StatementLine} l */
	const contraText = (l) => (l.contra ? `${l.contra.account}${l.contra.proposed ? '*' : ''}` : '');
	const proposals = statement.lines.some((l) => l.contra?.proposed);

	/** @type {import('pdf-lib').PDFPage} */
	let page = pdf.addPage(A4);
	let y = A4[1] - MARGIN;

	/**
	 * @param {string} text
	 * @param {number} x
	 * @param {number} width
	 * @param {'left' | 'right'} align
	 * @param {import('@le-space/pdf').Face} [font]
	 * @param {number} [size]
	 */
	function cell(text, x, width, align, font = regular, size = SIZE) {
		let s = pdfText(text);
		if (font.width(s, size) > width - 4) {
			while (s && font.width(`${s}…`, size) > width - 4) s = s.slice(0, -1);
			s = `${s.trimEnd()}…`;
		}
		const w = font.width(s, size);
		font.draw(page, s, { x: align === 'right' ? x + width - 4 - w : x, y, size });
	}

	function tableHeader() {
		let x = MARGIN;
		for (const c of columns) {
			cell(c.title, x + (c.pad ?? 0), c.width - (c.pad ?? 0), c.align, bold);
			x += c.width;
		}
		y -= 4;
		page.drawLine({
			start: { x: MARGIN, y },
			end: { x: A4[0] - MARGIN, y },
			thickness: 0.5,
			color: RULE
		});
		y -= ROW;
	}

	/** @param {boolean} table whether the table goes on: its head stands again */
	function newPage(table) {
		page = pdf.addPage(A4);
		y = A4[1] - MARGIN;
		cell(`${title} ${statement.number} · ${statement.label}`, MARGIN, 400, 'left', bold);
		y -= ROW * 2;
		if (table) tableHeader();
	}

	function newPageIfNeeded(rows = 1) {
		if (y - rows * ROW <= MARGIN + 40) newPage(true);
	}

	/** @param {Record<string, string>} values @param {import('@le-space/pdf').Face} [font] */
	function row(values, font = regular) {
		newPageIfNeeded();
		let x = MARGIN;
		// A row that is only its text – "Bestand unbekannt: …" – has the whole width for it.
		const alone = Object.keys(values).every((k) => k === 'text' || !values[k]);
		for (const c of columns) {
			// A row without a contra account – a balance, a total – has that column's width for its text.
			const more =
				c.key !== 'text'
					? 0
					: alone
						? A4[0] - 2 * MARGIN - columns[0].width - c.width
						: withContra && !values.contra
							? CONTRA
							: 0;
			if (values[c.key])
				cell(values[c.key], x + (c.pad ?? 0), c.width + more - (c.pad ?? 0), c.align, font);
			x += c.width;
		}
		y -= ROW;
	}

	/**
	 * A small grey line under the row just drawn, from the text column to the right margin, cut
	 * where it would run over.
	 *
	 * @param {string} text
	 */
	function under(text) {
		const x = MARGIN + columns[0].width;
		const width = A4[0] - MARGIN - x;
		let s = pdfText(text);
		if (regular.width(s, 6) > width) {
			while (s && regular.width(`${s}…`, 6) > width) s = s.slice(0, -1);
			s = `${s.trimEnd()}…`;
		}
		y += 2;
		regular.draw(page, s, { x, y, size: 6, color: GREY });
		y -= ROW - 2;
	}

	/** @param {string | null} units */
	const qty = (units) =>
		units === null ? '' : formatQuantity(units, decimals, '', { locale: DOCUMENT_LOCALE });

	const { sources, mark } = rateSources([
		...(statement.shown ?? statement.lines),
		...(statement.feeGroups ?? []).flatMap((g) => g.lines)
	]);
	/** The rate as the column shows it: rounded, its source's footnote after it. @param {import('./statement.js').StatementLine} l */
	const rateText = (l) =>
		l.atCost
			? 'AK'
			: l.valuation?.rate
				? `${formatRateRounded(String(l.valuation.rate), DOCUMENT_LOCALE)}${mark(rateSource(l.valuation))}`
				: '';

	/** The closing part (statement-closing.js): each block kept together on a page. */
	function closing() {
		const { size, row: step } = CLOSING;
		const atCost = statement.lines.filter((l) => l.atCost);
		const unknown = statement.lines.filter((l) => l.costUnknown).length;
		// What the marks in the table mean.
		const legend = [
			atCost.length || carrying?.sum?.to === 'cost'
				? `AK: Anschaffungskosten.${atCost.length ? ' Eine eigene Umbuchung steht zu den Anschaffungskosten der bewegten Einheiten, wie im DATEV-Export; sie realisiert kein Ergebnis.' : ''}`
				: '',
			unknown
				? `${unknown} ${unknown === 1 ? 'eigene Umbuchung' : 'eigene Umbuchungen'} ohne bekannte Anschaffungskosten: zum Tageswert gezeigt, nicht im DATEV-Export.`
				: '',
			proposals ? '* Gegenkonto vorgeschlagen, noch nicht übernommen: nicht im DATEV-Export.' : '',
			crypto && sources.length ? rateLegend(sources) : ''
		].filter(Boolean);
		const { blocks, notes } = closingPart(statement, { legend });

		y -= 4;
		for (const block of blocks) {
			const rules = block.lines.filter((l) => l.result).length;
			const height = 16 + block.lines.length * step + rules * 3 + 12;
			if (y - height < MARGIN + 24) newPage(false);
			y -= 12;
			bold.draw(page, pdfText(block.title), { x: MARGIN, y, size: 10, color: ACCENT });
			if (block.unit) {
				const w = regular.width(block.unit, 7.5);
				regular.draw(page, block.unit, {
					x: MARGIN + CLOSING.figure - w,
					y,
					size: 7.5,
					color: GREY
				});
			}
			y -= step + 2;
			for (const l of block.lines) {
				const font = l.result ? bold : regular;
				if (l.result) {
					page.drawLine({
						start: { x: MARGIN, y: y + size + 1 },
						end: { x: MARGIN + CLOSING.figure, y: y + size + 1 },
						thickness: 0.6,
						color: ACCENT
					});
					y -= 2;
				}
				if (l.sign) font.draw(page, l.sign, { x: MARGIN, y, size });
				font.draw(page, pdfText(l.label), { x: MARGIN + CLOSING.sign, y, size });
				if (l.figure) {
					const s = pdfText(l.figure);
					font.draw(page, s, { x: MARGIN + CLOSING.figure - font.width(s, size), y, size });
				}
				const beside = [
					l.aside ?? '',
					l.notes?.length ? `Hinweis ${l.notes.join(', ')}` : ''
				].filter(Boolean);
				if (beside.length)
					regular.draw(page, pdfText(beside.join(' · ')), {
						x: MARGIN + CLOSING.aside,
						y,
						size: 7.5,
						color: GREY
					});
				y -= step;
				if (l.result) y -= 1;
			}
		}

		if (!notes.length) return;
		const width = A4[0] - 2 * MARGIN - 16;
		const lead = CLOSING.note + 3;
		const wrapped = notes.map((n) => wrapText(pdfText(n), regular, CLOSING.note, width));
		if (y - 28 - wrapped[0].length * lead < MARGIN + 24) newPage(false);
		y -= 12;
		bold.draw(page, 'Hinweise', { x: MARGIN, y, size: 10, color: ACCENT });
		y -= step + 1;
		for (const [i, lines] of wrapped.entries()) {
			if (y - (lines.length - 1) * lead < MARGIN + 24) newPage(false);
			regular.draw(page, `${i + 1}.`, { x: MARGIN, y, size: CLOSING.note });
			for (const line of lines) {
				// A note longer than a page: the rates' sources name every origin by hand.
				if (y < MARGIN + 24) newPage(false);
				regular.draw(page, line, { x: MARGIN + 16, y, size: CLOSING.note });
				y -= lead;
			}
			y -= 1.5;
		}
	}

	// Head of the first page.
	bold.draw(page, title, { x: MARGIN, y: y - 14, size: 16, color: ACCENT });
	cell('Belege', A4[0] - MARGIN - 150, 150, 'right', bold, 10);
	y -= 30;
	const head = [
		statement.label,
		statement.ledger ? `Sachkonto ${statement.ledger}` : '',
		`Zeitraum ${formatDate(period.from, DOCUMENT_LOCALE)} – ${formatDate(period.to, DOCUMENT_LOCALE)}`,
		`Auszug-Nr. ${statement.number}`
	].filter(Boolean);
	for (const line of head) {
		cell(line, MARGIN, 400, 'left', regular, 9);
		y -= ROW + 1;
	}
	y -= ROW;
	tableHeader();

	// A crypto account's year (#1255): the book value on the opening and the closing balance.
	const carrying = year ? statement.carrying : undefined;
	/** The amount and what it is, for a balance of `units`. @param {number | null} cents @param {string | null} units */
	const bookValue = (cents, units) => ({
		rate: cents !== null && units !== null && BigInt(units) !== 0n ? 'Buchwert' : '',
		amount: cents === null ? 'nicht bekannt' : euros(cents)
	});
	if (statement.balances) {
		row(
			{
				text: `Anfangsbestand${balanceNote(statement.balances.opening)}`,
				quantity: qty(statement.balances.opening.units),
				amount:
					statement.balances.opening.units === null ? euros(statement.balances.opening.cents) : '',
				...(carrying ? bookValue(carrying.opening.cents, statement.balances.opening.units) : {})
			},
			bold
		);
	}
	for (const l of statement.shown ?? statement.lines) {
		// A collective line (#1044): its count on the line, the sum and where each fee stands below it.
		const [name, sum] = l.collective
			? [l.text.slice(0, l.text.lastIndexOf(' · ')), l.text.slice(l.text.lastIndexOf(' · ') + 3)]
			: [l.text, ''];
		if (l.collective || l.hint) newPageIfNeeded(2);
		row({
			date: formatDate(l.date, DOCUMENT_LOCALE),
			text: name,
			// A collective line keeps the width for its text: its contra account stands in the line below.
			contra: l.collective ? '' : contraText(l),
			quantity:
				l.quantity === null
					? ''
					: formatQuantity(l.quantity, l.decimals ?? decimals, '', { locale: DOCUMENT_LOCALE }),
			rate: rateText(l),
			amount: euros(l.amountCents),
			receipt: l.receipt
		});
		if (l.collective) {
			y += 2;
			regular.draw(
				page,
				pdfText(
					`${sum} · Sammelposten ${l.collective.label} · jede Gebühr im Anhang${contraText(l) ? ` · Gegenkonto ${contraText(l)}` : ''}`
				),
				{ x: MARGIN + columns[0].width, y, size: 6, color: GREY }
			);
			y -= ROW - 2;
		}
		// The other own account of a transfer, and why the line stands as it does (#1256).
		if (l.hint) under(l.hint);
	}
	if (!statement.lines.length)
		row({ text: year ? 'Keine Buchungen in diesem Jahr.' : 'Keine Buchungen in diesem Monat.' });
	// A year's statement is the confirmation of the balance: where none is known, it says so.
	if (year && !statement.balances)
		row({
			text: 'Bestand unbekannt: Die Quelle meldet für dieses Konto keinen Saldo.'
		});
	if (statement.balances) {
		const { units, cents } = statement.balances.closing;
		// Without a closing rate the book value is not known; what it cost is (year-carrying.js).
		const atCost = carrying?.sum?.to === 'cost' && !carrying.sum.booked;
		row(
			{
				text: `Endbestand${balanceNote(statement.balances.closing, statement.balances.check)}`,
				quantity: qty(units),
				amount: units === null ? euros(cents) : '',
				...(carrying
					? atCost
						? { rate: 'AK', amount: euros(carrying.sum?.cents ?? 0) }
						: bookValue(carrying.closing.cents, units)
					: {})
			},
			bold
		);
	}

	closing();

	// The annex (#1044): every fee of every collective line, each checkable by its hash.
	for (const [i, g] of (statement.feeGroups ?? []).entries()) {
		newPageIfNeeded(6);
		y -= ROW;
		if (i === 0) {
			bold.draw(page, 'Anhang: Netzwerkgebühren', { x: MARGIN, y, size: 10, color: ACCENT });
			y -= ROW + 2;
		}
		cell(
			`${g.label} · ${g.count} Transaktionen – jede Gebühr einzeln, nachprüfbar über ihren Transaktions-Hash`,
			MARGIN,
			A4[0] - 2 * MARGIN,
			'left',
			bold
		);
		y -= ROW;
		tableHeader();
		for (const l of g.lines) {
			newPageIfNeeded(2);
			const time = /^\d{4}-\d{2}-\d{2}T(\d{2}:\d{2}:\d{2})/.exec(String(l.tx.bookedAt ?? ''))?.[1];
			row({
				date: formatDate(l.date, DOCUMENT_LOCALE),
				text: time ? `${time} UTC` : '',
				contra: contraText(l),
				quantity:
					l.quantity === null
						? ''
						: formatQuantity(l.quantity, l.decimals ?? decimals, '', { locale: DOCUMENT_LOCALE }),
				rate: rateText(l),
				amount: euros(l.amountCents),
				receipt: l.receipt
			});
			// The full hash under it, small: the text column is too narrow for it.
			if (l.tx.txRef) {
				y += 2;
				regular.draw(page, pdfText(`Tx ${String(l.tx.txRef)}`), {
					x: MARGIN + columns[0].width,
					y,
					size: 6,
					color: GREY
				});
				y -= ROW - 2;
			}
		}
	}

	// Footer on every page.
	const note = crypto
		? 'Erstellt von Belege aus den gespeicherten Buchungen. Beträge in EUR; jede Buchung zum Kurs ihres Tages, die Kursquellen in den Hinweisen.'
		: 'Erstellt von Belege aus den gespeicherten Buchungen. Beträge in EUR. Ersetzt nicht den Kontoauszug der Bank.';
	const pages = pdf.getPages();
	pages.forEach((p, i) => {
		page = p;
		y = MARGIN - 6;
		const words = pdfText(
			`${note} Erstellt am ${formatDate(created.toISOString().slice(0, 10), DOCUMENT_LOCALE)}.`
		).split(' ');
		/** @type {string[]} */
		const lines = [''];
		for (const w of words) {
			const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${w}` : w;
			if (regular.width(next, 7) > A4[0] - 2 * MARGIN - 70) lines.push(w);
			else lines[lines.length - 1] = next;
		}
		lines.forEach((text, j) => {
			regular.draw(p, text, { x: MARGIN, y: y - j * 9, size: 7, color: GREY });
		});
		const label = `Seite ${i + 1} von ${pages.length}`;
		regular.draw(p, label, {
			x: A4[0] - MARGIN - regular.width(label, 7),
			y,
			size: 7,
			color: GREY
		});
	});

	return savePdfA(pdf, {
		title: `${title} ${statement.number}`,
		subject: `${statement.label}, ${formatDate(period.from, DOCUMENT_LOCALE)} – ${formatDate(period.to, DOCUMENT_LOCALE)}`,
		creator: 'Belege',
		created,
		language: 'de-DE'
	});
}
