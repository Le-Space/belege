// Draws a monthly or yearly statement (statement.js) as an A4 PDF, in the browser, with
// pdf-lib. Loaded lazily by build.js. Text in any script the fonts have
// (@le-space/pdf): a Russian counterparty, a Turkish purpose. A wallet's
// network fees stand as one collective line (#1044); the annex after the
// totals lists each fee with its time, transaction hash, quantity, rate and value.
//
// The rate column (#1220) shows each rate rounded to six significant digits –
// every amount is computed from the stored rate, as before – and where rates
// of more than one source stand, a footnote number after each, named under
// the totals. A year's statement of a crypto account values its closing
// balance at the balance-sheet date's closing rate (year-valuation.js), the
// Bestandsliste's, or says it is not valued.
//
// A narrow column names the ledger account each booking was booked against
// (#1256), a proposal with a star; a small grey line under a booking names an
// own transfer's other account and why the line stands as it does
// (statement.js `hint`), as the collective fee lines have one.
//
// The totals line of an account with a quantity (#1255) is the period's
// change – what came in less what went out –, not a balance: it says so, and
// a year's note that opening + change = closing. A crypto account's year
// carries the book value on its opening and closing balance and a euro
// reconciliation between them (year-carrying.js), or says why not.

/* eslint-disable belege/no-german -- a PDF for German bookkeeping stays German (#192) */

import { PDFDocument, rgb } from 'pdf-lib';

import { formatDate } from '../bank/format.js';
import { DOCUMENT_LOCALE, tDocument } from '../i18n/index.js';
import { formatQuantity } from '../assets/quantity.js';
import { rateOriginOf, rateOriginText } from '../assets/rate-origin.js';
import { formatRate, formatRateRounded } from '../assets/valuation.js';
import { MISSING, localTime, rateDetail } from '../holdings/rate-text.js';
import { methodName } from '../holdings/list-csv.js';
import { amount } from './datev.js';
import { monthPeriod } from './statement.js';
import { pdfFonts, pdfText } from '@le-space/pdf';

const A4 = /** @type {[number, number]} */ ([595.28, 841.89]);
const MARGIN = 42;
const ROW = 11;
const SIZE = 8;
const GREY = rgb(0.4, 0.4, 0.4);
const RULE = rgb(0.8, 0.8, 0.8);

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
 * The legend under the totals: how the rates are shown, and their sources.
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
	return `Kurs EUR: Tageskurs je Einheit, auf sechs Stellen gerundet angezeigt; gerechnet ist jeder Betrag mit dem vollen Kurs. ${named}`.trim();
}

/** Where a balance comes from (#287): the source's own, or worked back from the bookings. */
const BALANCE_SOURCE = /** @type {Record<string, string>} */ ({
	kraken: 'laut Kraken',
	// Short: the text column of a crypto statement ends after about 38 characters.
	explorer: 'laut Explorer',
	history: 'laut Wallet',
	derived: 'errechnet'
});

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

/** 1.234,56 with its sign. @param {number} cents */
const euros = (cents) => `${cents < 0 ? '-' : ''}${amount(cents)}`;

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
	const span = year ? 'des Jahres' : 'des Monats';
	const pdf = await PDFDocument.create();
	pdf.setTitle(pdfText(`${title} ${statement.number}`));
	pdf.setCreator('Belege');
	pdf.setProducer('Belege');
	pdf.setCreationDate(created);
	pdf.setModificationDate(created);
	const { regular, bold } = await pdfFonts(pdf);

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

	function newPageIfNeeded(rows = 1) {
		if (y - rows * ROW > MARGIN + 40) return;
		page = pdf.addPage(A4);
		y = A4[1] - MARGIN;
		cell(`${title} ${statement.number} · ${statement.label}`, MARGIN, 400, 'left', bold);
		y -= ROW * 2;
		tableHeader();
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

	/**
	 * Text over the whole width below the table, wrapped.
	 *
	 * @param {string} text
	 * @param {{ font?: import('@le-space/pdf').Face, size?: number, color?: import('pdf-lib').RGB, indent?: number }} [o]
	 */
	function paragraph(text, { font = regular, size = SIZE, color, indent = 0 } = {}) {
		const width = A4[0] - 2 * MARGIN - indent;
		/** @type {string[]} */
		const wrapped = [''];
		// A word wider than the line – a person's text may hold one – is broken.
		const words = pdfText(text)
			.split(' ')
			.flatMap((w) => {
				const parts = [];
				let rest = w;
				while (rest.length > 1 && font.width(rest, size) > width) {
					let n = rest.length - 1;
					while (n > 1 && font.width(rest.slice(0, n), size) > width) n--;
					parts.push(rest.slice(0, n));
					rest = rest.slice(n);
				}
				return [...parts, rest];
			});
		for (const w of words) {
			const next = wrapped[wrapped.length - 1] ? `${wrapped[wrapped.length - 1]} ${w}` : w;
			if (font.width(next, size) > width) wrapped.push(w);
			else wrapped[wrapped.length - 1] = next;
		}
		const step = size + 2.5;
		for (const line of wrapped) {
			if (y - step < MARGIN + 40) newPageIfNeeded(99);
			font.draw(page, line, { x: MARGIN + indent, y, size, ...(color ? { color } : {}) });
			y -= step;
		}
	}

	// Head of the first page.
	bold.draw(page, title, { x: MARGIN, y: y - 14, size: 16 });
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
		row(
			{
				text: `Endbestand${balanceNote(statement.balances.closing, statement.balances.check)}`,
				quantity: qty(statement.balances.closing.units),
				amount:
					statement.balances.closing.units === null ? euros(statement.balances.closing.cents) : '',
				// Without a closing rate the valuation line below says "nicht bewertet".
				...(carrying && (carrying.closing.cents !== null || carrying.reason !== 'no-rate')
					? bookValue(carrying.closing.cents, statement.balances.closing.units)
					: {})
			},
			bold
		);
		// Not reconciled (#287): what the bookings give, and the gap – no one number as the truth.
		const check = statement.balances.check;
		if (check?.status === 'open') {
			const value = (/** @type {{ cents: number, units: string | null }} */ v) => ({
				quantity: qty(v.units),
				amount: v.units === null ? euros(v.cents) : ''
			});
			row(
				{
					text: 'Nicht abgestimmt: Buchungen ergeben',
					...value(check.booked)
				},
				bold
			);
			row(
				{
					text: 'Differenz',
					...value(check.difference)
				},
				bold
			);
		}
	}

	// The closing balance at the balance-sheet date's closing rate (#1220), the Bestandsliste's.
	const v = statement.closingValuation;
	if (v) {
		const local = (/** @type {string} */ iso) => localTime(iso, v.cutoff.timeZone);
		const day = formatDate(v.cutoff.date, DOCUMENT_LOCALE);
		newPageIfNeeded(4);
		row(
			{
				text: `Wert zum Stichtag ${day}`,
				quantity: qty(v.units),
				rate: v.rate ? formatRateRounded(v.rate.rate, DOCUMENT_LOCALE) : '',
				amount: v.cents === null ? 'nicht bewertet' : euros(v.cents)
			},
			bold
		);
		const when = `Bewertung zum Stichtag ${local(v.cutoff.instant)} (${v.cutoff.timeZone}) = ${v.cutoff.instant.replace('T', ' ').replace('Z', '')} UTC`;
		const quantity = formatQuantity(v.units, v.decimals, v.asset, { locale: DOCUMENT_LOCALE });
		const why = MISSING[v.missing ?? ''] ?? `Quelle: ${v.missing}`;
		// Market value only: the value to recognise and the write-down are the list's, per asset by
		// default – a figure per account would be an invented split (#1220).
		const where = `${v.list}${v.row === null ? '' : `, Zeile ${v.row}`}`;
		const method = `Anschaffungskosten der Bestandsliste: ${methodName(v.method)}.`;
		// A bank account in another currency (#1222): the reference rate, the book value, the difference.
		const fx = v.fx;
		const diff = (/** @type {number} */ c) =>
			`${euros(c)} EUR (${c > 0 ? 'Kursgewinn' : c < 0 ? 'Kursverlust' : 'keine Differenz'})`;
		const fxText = fx
			? v.cents === null
				? `${when}: nicht bewertet – siehe Bestandsliste ${where}. Kein Stichtagskurs: ${why}.`
				: `${when}: ${quantity} × ${v.rate ? formatRate(v.rate.rate, DOCUMENT_LOCALE) : '0'} EUR = ${euros(v.cents)} EUR, umgerechnet zum Devisenkassamittelkurs nach § 256a HGB.${v.rate ? ` Kurs: ${rateDetail(v.rate, local, { rate: false }).join(' · ')}.` : ''} Buchwert in Euro (Buchungen zu ihren Tageskursen): ${euros(fx.bookCents)} EUR. Differenz zum Stichtag: ${fx.difference === null ? '–' : diff(fx.difference)}${fx.incomplete ? ', Buchwert unvollständig (Buchungen ohne Kurs)' : ''}. Bestandsliste ${where}.`
			: '';
		const text = fx
			? fxText
			: v.cents === null
				? `${when}: nicht bewertet – siehe Bestandsliste ${where}. ${v.rate ? why : `Kein Schlusskurs: ${why}`}. ${method}`
				: v.rate
					? `${when}: ${quantity} × ${formatRate(v.rate.rate, DOCUMENT_LOCALE)} EUR = ${euros(v.cents)} EUR (Marktwert). Schlusskurs: ${rateDetail(v.rate, local, { rate: false }).join(' · ')}. Anzusetzender Wert und Abschreibung: Bestandsliste ${where}. ${method}`
					: `${when}: Bestand 0, Wert 0,00 EUR. ${method}`;
		y += 2;
		paragraph(text, {
			size: 6.5,
			color: GREY,
			indent: columns[0].width
		});
		y -= 2;
	}

	/** Own transfers at cost (#1234), and those whose cost is not known. */
	const atCost = statement.lines.filter((l) => l.atCost);
	const unknown = statement.lines.filter((l) => l.costUnknown).length;

	// Totals.
	newPageIfNeeded(5);
	y -= 4;
	page.drawLine({
		start: { x: MARGIN, y: y + ROW - 2 },
		end: { x: A4[0] - MARGIN, y: y + ROW - 2 },
		thickness: 0.5,
		color: RULE
	});
	row({ text: 'Eingänge', amount: euros(statement.totals.inCents) });
	row({ text: 'Ausgänge', amount: euros(statement.totals.outCents) });
	// A crypto account's year (#1220): the euro sum is the bookings' amounts at their day's rates,
	// no value at the balance-sheet date – it says so, and what a remainder means.
	const euroSum = year && crypto;
	// With a quantity the line is the period's change, additions less disposals (#1255): under
	// the closing balance a "Saldo" or "Summe" of −5,99 read like a holding below nothing.
	row(
		{
			text: crypto ? `Veränderung im ${year ? 'Jahr' : 'Monat'}` : `Summe ${span}`,
			quantity: statement.totals.quantity === null ? '' : qty(statement.totals.quantity),
			amount: euros(statement.totals.netCents)
		},
		bold
	);
	// The realised results of the year's disposals (#1224), as the export books them.
	const realised = euroSum ? statement.realised : undefined;
	// Trade legs sent out at cost because their other side is not in the books (#1256): units
	// were given away and no result is known – the line stands all the same, and says so.
	const tradeOpen = statement.lines.filter((l) => l.why?.includes('trade-open')).length;
	const costBy = (/** @type {'fifo' | 'average'} */ m) =>
		m === 'fifo' ? 'FIFO' : 'gleitendem Durchschnitt';
	if (realised && (realised.count || tradeOpen)) {
		row(
			{
				text: `Realisiertes Ergebnis aus Abgängen (${realised.method === 'fifo' ? 'FIFO' : 'gl. Durchschnitt'})`,
				amount: euros(realised.sum)
			},
			bold
		);
	}
	if (euroSum) {
		const closingUnits = statement.balances?.closing.units ?? null;
		const openingUnits = statement.balances?.opening.units ?? null;
		const empty = closingUnits !== null && BigInt(closingUnits) === 0n;
		// From nothing to nothing, the euro amounts leave the realised result; with a holding at
		// the start they also hold what it cost.
		const fromNothing = openingUnits === null || BigInt(openingUnits) === 0n;
		const units = (/** @type {string} */ u) =>
			formatQuantity(u, decimals, asset, { locale: DOCUMENT_LOCALE });
		const change = statement.totals.quantity ?? '0';
		const led =
			openingUnits !== null && closingUnits !== null
				? (BigInt(openingUnits) + BigInt(change)).toString()
				: null;
		const note = [
			'Veränderung im Jahr: Zugänge abzüglich Abgänge, kein Bestand – ein Minus heißt, dass mehr ab- als zuging.',
			led === null
				? ''
				: led === closingUnits
					? `Anfangsbestand ${units(/** @type {string} */ (openingUnits))} + Veränderung ${units(change)} = Endbestand ${units(led)}.`
					: `Anfangsbestand ${units(/** @type {string} */ (openingUnits))} + Veränderung ${units(change)} = ${units(led)}; der Endbestand der Quelle ist ${units(/** @type {string} */ (closingUnits))}, siehe „Nicht abgestimmt“.`,
			atCost.length
				? 'Betrag EUR der Veränderung: Summe der Euro-Beträge der Buchungen zu ihren Tageskursen, eigene Umbuchungen zu Anschaffungskosten (kein Stichtagswert).'
				: 'Betrag EUR der Veränderung: Summe der Euro-Beträge der Buchungen zu ihren Tageskursen (kein Stichtagswert).',
			realised && realised.count
				? `Realisiertes Ergebnis: ${realised.count} ${realised.count === 1 ? 'Abgang' : 'Abgänge'} des Jahres (Verkauf, Tausch, Zahlung, Gebühr), Wert der Buchung abzüglich Anschaffungskosten nach ${costBy(realised.method)}: Kursgewinne ${euros(realised.gains)} EUR, Kursverluste ${euros(realised.losses)} EUR${realised.unknown ? `; bei ${realised.unknown} nicht bekannt (Anschaffungskosten fehlen), nicht enthalten` : ''}. Als eigene Buchung im DATEV-Export. Methode und Konten mit der Steuerberatung abzustimmen.`
				: '',
			realised && tradeOpen
				? `${realised.count ? 'Nicht enthalten' : 'Realisiertes Ergebnis: keines ermittelt'}: ${tradeOpen} ${tradeOpen === 1 ? 'Abgang aus einem Handel, dessen' : 'Abgänge aus Handeln, deren'} Gegenseite nicht in den Büchern ist – als Umbuchung zu Anschaffungskosten ausgebucht, kein Ergebnis. Das andere Konto der Börse in die Bücher nehmen, dann rechnet Belege das Ergebnis.`
				: '',
			empty && fromNothing && statement.totals.netCents !== 0
				? statement.carrying?.reason === 'left-out'
					? 'Rest der Euro-Beträge bei Menge 0: nicht erklärt, weil mindestens eine Buchung in den Beständen nicht mitgezählt ist.'
					: realised && realised.count
						? 'Rest der Euro-Beträge bei Menge 0 = realisiertes Ergebnis aus Abgängen (Kursgewinn/-verlust), siehe Zeile „Realisiertes Ergebnis“.'
						: 'Rest der Euro-Beträge bei Menge 0 = realisiertes Ergebnis aus Abgängen (Kursgewinn/-verlust), siehe Bestandsliste.'
				: '',
			!empty && closingUnits !== null && statement.closingValuation?.fx
				? 'Keine Bewertung des Bestands: den Wert zum Stichtag und die Kursdifferenz nennt die Zeile „Wert zum Stichtag“ oben.'
				: '',
			!empty && closingUnits !== null && !statement.closingValuation?.fx
				? `Keine Bewertung des Bestands: den Wert zum Stichtag nennt die Zeile „Wert zum Stichtag“${statement.closingValuation ? ' oben' : ''}, anzusetzender Wert und Abschreibung die Bestandsliste.`
				: ''
		]
			.filter(Boolean)
			.join(' ');
		y += 2;
		paragraph(note, { size: 6.5, color: GREY, indent: columns[0].width });
		y -= 2;
	}

	// The book value (#1255): what the opening balance stands at, and how the year leads to the
	// closing one – the Bestandsliste's figure – or why that is not said.
	if (carrying) {
		const c = carrying;
		const by = costBy(c.method);
		const day = (/** @type {string} */ iso) => formatDate(iso, DOCUMENT_LOCALE);
		const units = (/** @type {string} */ u, d = decimals) =>
			formatQuantity(u, d, asset, { locale: DOCUMENT_LOCALE });
		const p = c.parts;
		if (!c.reason) {
			newPageIfNeeded(10);
			y -= 4;
			row(
				{ text: `Überleitung Buchwert (${c.method === 'fifo' ? 'FIFO' : 'gl. Durchschnitt'})` },
				bold
			);
			/** @type {[string, number][]} */
			const steps = [
				['Anfangsbestand zum Buchwert', c.opening.cents ?? 0],
				['+ Zugänge zu Anschaffungskosten', p.additions],
				...(p.transfersIn
					? /** @type {[string, number][]} */ ([
							['+ Eigene Umbuchungen, Eingang (AK)', p.transfersIn]
						])
					: []),
				...(p.transfersOut
					? /** @type {[string, number][]} */ ([
							['− Eigene Umbuchungen, Ausgang (AK)', p.transfersOut]
						])
					: []),
				['− Abgänge zu Anschaffungskosten', p.disposals],
				...(p.released > 0
					? /** @type {[string, number][]} */ ([
							['+ Aufgelöste Abschreibung des Vorjahres', p.released]
						])
					: p.released < 0
						? /** @type {[string, number][]} */ ([
								['− Übernommene Abschreibung (Umbuchung)', -p.released]
							])
						: []),
				...((p.change ?? 0) < 0
					? /** @type {[string, number][]} */ ([['− Abschreibung zum Stichtag', -(p.change ?? 0)]])
					: (p.change ?? 0) > 0
						? /** @type {[string, number][]} */ ([['+ Zuschreibung zum Stichtag', p.change ?? 0]])
						: [])
			];
			for (const [text, cents] of steps) row({ text, amount: euros(cents) });
			row({ text: '= Endbestand zum Buchwert', amount: euros(c.closing.cents ?? 0) }, bold);
		}
		const openingText =
			c.opening.cents === null
				? `Anfangsbestand: Anschaffungskosten nicht bekannt. Die Quelle meldet ${units(String(statement.balances?.opening.units ?? '0'))}, die Buchungen ergeben zum ${day(c.previousDate)} ${units(c.opening.booked, c.opening.decimals)} – der Bestand ist älter als die Buchungen, oder eine Bewegung fehlt. Für die Einheiten ohne Buchung ist kein Wert angesetzt, weder 0 noch ein Tageskurs. Realisierte Ergebnisse rechnen allein mit den gebuchten Zugängen in ihrer Reihenfolge; was darüber hinaus abging, zählt als „nicht bekannt“.${c.opening.cost ? ` Anschaffungskosten der gebuchten Einheiten nach ${by}: ${euros(c.opening.cost)} EUR.` : ''}`
				: BigInt(c.opening.booked) === 0n
					? `Anfangsbestand: zum ${day(c.previousDate)} nichts gehalten, Buchwert 0,00 EUR.`
					: `Anfangsbestand zum Buchwert: Anschaffungskosten der am ${day(c.previousDate)} gehaltenen Einheiten nach ${by}${c.opening.writeDown ? ` (${euros(c.opening.cost)} EUR) abzüglich der bis dahin gebuchten Abschreibung (${euros(c.opening.writeDown)} EUR)` : ''}, wie die Bestandsliste ${c.previousList ?? ''} sie führt${c.opening.unvalued ? ' – dort ohne Schlusskurs nicht bewertet, daher die Anschaffungskosten' : ''}. Kein Marktkurs: ein Anfangsbestand wird nicht neu bewertet.`;
		/** @type {Record<string, string>} */
		const WHY = {
			'opening-units': 'die Anschaffungskosten des Anfangsbestands sind nicht bekannt',
			'closing-units': `der Endbestand der Quelle ist nicht der, zu dem die Buchungen führen (${units(c.closing.booked, c.closing.decimals)}); die Bestandsliste führt den der Buchungen`,
			negative: 'laut Buchungen ging mehr ab, als zuging – eine Buchung fehlt oder ist falsch',
			'left-out':
				'mindestens eine Buchung ist in den Beständen nicht mitgezählt, Anschaffungskosten und Ergebnisse sind ohne sie gerechnet – siehe Hinweise der Bestandsliste',
			'cost-missing':
				'ein Zugang hat keinen Euro-Wert (Kurs fehlt) und steht mit 0,00 EUR in den Anschaffungskosten; seine Abgänge zählen als „nicht bekannt“',
			'no-rate': `ohne Schlusskurs zum Stichtag steht der Buchwert des Endbestands nicht fest; Anschaffungskosten ${euros(c.closing.cost)} EUR`,
			'shared-pool':
				'die Anschaffungskosten werden je Asset über alle Konten geführt, der Anteil dieses Kontos richtet sich nach seiner Menge und verschiebt sich mit den anderen Konten',
			difference: 'die Teile ergeben den Buchwert der Bestandsliste nicht'
		};
		const where = `Bestandsliste ${c.list}${c.row === null ? '' : `, Zeile ${c.row}`}`;
		const closingText = c.reason
			? `Keine Überleitung in Euro: ${WHY[c.reason]}. Buchwert und Abschreibung: ${where}.`
			: `Endbestand zum Buchwert = anzusetzender Wert der ${where}. Abgänge stehen hier zu ihren Anschaffungskosten; der Unterschied zum Wert ihrer Buchung ist das realisierte Ergebnis.`;
		y += 2;
		paragraph(
			`${openingText} ${closingText} Aus den Buchungen vorbereitet; Verfahren und Ansatz mit der Steuerberatung abzustimmen.`,
			{ size: 6.5, color: GREY, indent: columns[0].width }
		);
		y -= 2;
	}

	// Own transfers at cost (#1234): what "AK" means, and that the export books the same amount.
	if (atCost.length || unknown) {
		const by = [...new Set(atCost.map((l) => l.atCost?.method))]
			.map((m) => (m === 'fifo' ? 'FIFO' : 'gleitendem Durchschnitt'))
			.join(' / ');
		const note = [
			atCost.length
				? `AK: Eigene Umbuchung zu den Anschaffungskosten der bewegten Einheiten nach ${by}, nicht zum Tageswert – so steht sie im DATEV-Export. Sie realisiert kein Ergebnis; beide Seiten tragen denselben Betrag.`
				: '',
			unknown
				? `${unknown} ${unknown === 1 ? 'eigene Umbuchung' : 'eigene Umbuchungen'} ohne bekannte Anschaffungskosten: hier zum Tageswert gezeigt, nicht im DATEV-Export.`
				: ''
		]
			.filter(Boolean)
			.join(' ');
		y -= 4;
		paragraph(note, { size: 7, color: GREY });
	}

	// What the star in the contra column means (#1256).
	if (proposals) {
		y -= 4;
		paragraph(
			'* Vorschlag: Das Gegenkonto ist noch nicht übernommen; die Buchung steht so nicht im DATEV-Export.',
			{ size: 7, color: GREY }
		);
	}

	// How the rates are shown, and their sources (#1220).
	if (crypto && sources.length) {
		y -= 4;
		paragraph(rateLegend(sources), { size: 7, color: GREY });
	}

	// What "nicht abgestimmt" means here, below the totals.
	const check = statement.balances?.check;
	if (check?.status === 'open') {
		const why =
			check.by === 'month'
				? `Nicht abgestimmt: Anfangs- und Endbestand sind die der Quelle; Anfangsbestand und Buchungen ${span} ergeben einen anderen Endbestand. ${year ? 'Im Jahr' : 'Im Monat'} fehlt eine Bewegung, oder eine Buchung wurde gelöscht.`
				: 'Nicht abgestimmt: Der Endbestand ist aus dem heutigen Bestand zurückgerechnet; alle Buchungen seit Beginn ergeben einen anderen. Seitdem fehlt eine Bewegung, etwa eine Gebühr, die die Quelle nicht meldet, oder eine Buchung wurde gelöscht.';
		/** @type {string[]} */
		const wrapped = [''];
		for (const w of pdfText(why).split(' ')) {
			const next = wrapped[wrapped.length - 1] ? `${wrapped[wrapped.length - 1]} ${w}` : w;
			if (bold.width(next, SIZE) > A4[0] - 2 * MARGIN) wrapped.push(w);
			else wrapped[wrapped.length - 1] = next;
		}
		newPageIfNeeded(wrapped.length + 1);
		y -= ROW;
		for (const text of wrapped) {
			bold.draw(page, text, { x: MARGIN, y, size: SIZE });
			y -= ROW;
		}
	}

	// The annex (#1044): every fee of every collective line, each checkable by its hash.
	for (const [i, g] of (statement.feeGroups ?? []).entries()) {
		newPageIfNeeded(6);
		y -= ROW;
		if (i === 0) {
			cell('Anhang: Netzwerkgebühren', MARGIN, 400, 'left', bold, 10);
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
		? 'Erstellt von Belege aus den gespeicherten Buchungen. Beträge in EUR; jede Menge zum Kurs ihres Tages bewertet, die Kursquellen unter der Summe.'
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

	return pdf.save({ useObjectStreams: false });
}
