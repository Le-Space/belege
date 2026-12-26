// SPDX-License-Identifier: AGPL-3.0-or-later
// Eigenbeleg's look, shared by every document this package draws (the
// Eigenbeleg of a period, the Kontoauszug, the Eigenbeleg of one booking, a
// statement Eigenbeleg), one style for all of them (#951): A4, a 48 pt margin,
// the title first and a strong rule under the head, labels small and grey
// beside or above their values, rules in two weights and nothing else to
// separate (no fills, no boxes), ink and one grey, night blue as the one
// accent (the title, the rule under the head, a section's heading), red for a
// warning only, a
// total between two rules, tables whose header repeats on a new page, a QR
// code of the explorer link. Text in any script the fonts have
// (@le-space/pdf); pages as many as the content needs.
//
// The drawing helpers of Eigenbeleg's pdf.js and statement-pdf.js (from
// Le-Space/eigenbeleg-agent at e6cde90), on faces instead of pdf-lib fonts.

import { rgb } from 'pdf-lib';
import { encode } from 'uqr';
import { embedPdfImage, pdfImage, pdfText, wrapText } from '@le-space/pdf';

/** @typedef {import('@le-space/pdf').Face} Face */
/** @typedef {{ regular: Face, bold: Face, mono: Face }} Fonts */
/** @typedef {import('pdf-lib').Color} Color */

export const A4 = /** @type {[number, number]} */ ([595.28, 841.89]);
/** Ink: the text, the strong rules, the QR code. A near-black, softer on paper and screen than pure black. */
export const INK = rgb(0.09, 0.1, 0.13);
/** What every text is drawn in unless it says otherwise: ink. */
export const BLACK = INK;
/** Secondary text: labels, table heads, fine print. */
export const GREY = rgb(0.4, 0.42, 0.46);
/** Hairlines. */
export const RULE = rgb(0.78, 0.8, 0.83);
/** The one colour: a warning (the test network, a balance that does not reconcile). */
export const WARN = rgb(0.62, 0.13, 0.1);

/**
 * The accent: the one colour beside ink and grey, for the title, the strong rule under the head
 * and a statement section's heading – nothing else: no fills, no figures, no table rules. Night
 * blue, the diagrams' first series (chart-pdf.js), so text and diagram are one palette.
 */
export const ACCENT = rgb(0x1f / 255, 0x33 / 255, 0x50 / 255);

/** The sizes every document is set in, in points. Nothing is set in a size between them. */
export const TYPE = /** @type {const} */ ({
	title: 22,
	lead: 10,
	body: 9,
	table: 8,
	small: 7.5,
	label: 7
});
/** The two rules: a strong one for structure (under the head, around a total), a hairline between rows. */
export const STROKE = /** @type {const} */ ({ strong: 0.8, hair: 0.3 });

/**
 * The room the issuer's logo is fitted into, in points: about 70 × 25 mm, a letterhead's logo.
 * It stands top right, in the head zone of a German business letter (DIN 5008, form B: the
 * first 45 mm of the page); the text of the document starts below it.
 */
export const ISSUER_LOGO_BOX = /** @type {readonly [number, number]} */ ([200, 70]);
/** Where the text starts below a letterhead: 45 mm from the top edge (DIN 5008, form B). */
export const LETTERHEAD = 45 * (72 / 25.4);
/** The chain's mark beside the title, in points: small on an Eigenbeleg, larger on a statement. */
export const MARK_SIZE = /** @type {const} */ ({ small: 11, large: 34 });

/**
 * The issuer's own logo for a document: the bytes of a PNG or JPEG file,
 * checked and reduced to an opaque picture (@le-space/pdf's pdfImage, whose
 * ImageError says what is wrong with a file), embedded once. Null without one.
 *
 * @param {import('pdf-lib').PDFDocument} pdf
 * @param {Uint8Array | null | undefined} file
 */
export const embedIssuerLogo = async (pdf, file) =>
	file ? embedPdfImage(pdf, pdfImage(file)) : null;

/**
 * @typedef {object} Column
 * @property {string} title
 * @property {number} width
 * @property {boolean} [right] aligned right, as numbers are
 * @property {boolean} [mono]
 */

/**
 * A layout on a new A4 page of `pdf`.
 *
 * @param {import('pdf-lib').PDFDocument} pdf
 * @param {Fonts} fonts
 * @param {object} [o]
 * @param {number} [o.margin]
 * @param {number} [o.bottom] room kept free above the bottom margin, for the footer
 * @param {(l: Layout) => void} [o.leavePage] before a new page: the old one's footer
 * @param {(l: Layout) => void} [o.enterPage] on a new page: its running head
 */
export function pageLayout(pdf, fonts, { margin = 48, bottom = 14, leavePage, enterPage } = {}) {
	const { regular } = fonts;
	const l = {
		pdf,
		fonts,
		margin,
		width: A4[0] - 2 * margin,
		page: pdf.addPage(A4),
		y: A4[1] - margin,
		/** @type {import('pdf-lib').PDFPage[]} */
		pages: /** @type {import('pdf-lib').PDFPage[]} */ ([]),

		newPage() {
			leavePage?.(l);
			l.page = pdf.addPage(A4);
			l.pages.push(l.page);
			l.y = A4[1] - margin;
			enterPage?.(l);
		},

		/** A new page when fewer than `h` points are left. @param {number} h */
		ensure(h) {
			if (l.y - h >= margin + bottom) return false;
			l.newPage();
			return true;
		},

		/** @param {number} h */
		gap(h) {
			l.y -= h;
		},

		/**
		 * Wrapped text, a new page where it runs out.
		 *
		 * @param {string} t
		 * @param {{ x?: number, size?: number, face?: Face, color?: Color, max?: number, lead?: number }} [o]
		 */
		text(t, o = {}) {
			const {
				x = margin,
				size = TYPE.body,
				face = regular,
				color = BLACK,
				max = l.width - (x - margin),
				lead = 1.35
			} = o;
			for (const line of wrapText(t, face, size, max)) {
				l.ensure(size * lead);
				face.draw(l.page, line, { x, y: l.y - size, size, color });
				l.y -= size * lead;
			}
		},

		/** One line, right-aligned at `xRight`. @param {string} t @param {number} xRight @param {number} size @param {Face} face @param {Color} [color] */
		right(t, xRight, size, face, color = BLACK) {
			const c = pdfText(t);
			face.draw(l.page, c, { x: xRight - face.width(c, size), y: l.y - size, size, color });
		},

		/** One line at `x`, on the current line. @param {string} t @param {number} x @param {number} size @param {Face} face @param {Color} [color] */
		at(t, x, size, face, color = BLACK) {
			face.draw(l.page, pdfText(t), { x, y: l.y - size, size, color });
		},

		/**
		 * A one-line title and, when given, the chain's mark (`logo`) beside it:
		 * `mark` points square, its middle level with the middle of the capitals.
		 * A mark larger than the line makes room below it.
		 *
		 * @param {string} t
		 * @param {{ face: Face, size: number, color?: Color }} o
		 * @param {import('pdf-lib').PDFImage | null} [image]
		 * @param {number} [mark] the mark's side; the title's size when not given
		 */
		title(t, { face, size, color = BLACK }, image = null, mark = size) {
			const lineTop = l.y;
			l.text(t, { face, size, color });
			if (!image) return;
			// The capitals' middle: a little above the line's baseline.
			const middle = lineTop - size + size * 0.36;
			const bottom = middle - mark / 2;
			l.page.drawImage(image, {
				x: margin + face.width(t, size) + Math.max(6, mark * 0.3),
				y: bottom,
				width: mark,
				height: mark
			});
			l.y = Math.min(l.y, bottom - 4);
		},

		/**
		 * The issuer's logo as a letterhead: fitted into ISSUER_LOGO_BOX keeping
		 * its proportions, top right with its top at the current line and its
		 * right edge at the margin. The text goes on below it, and not above the
		 * head zone of DIN 5008 (LETTERHEAD). Without a logo nothing moves.
		 *
		 * @param {import('pdf-lib').PDFImage | null} image
		 */
		letterhead(image) {
			if (!image) return;
			const k = Math.min(ISSUER_LOGO_BOX[0] / image.width, ISSUER_LOGO_BOX[1] / image.height);
			const width = image.width * k;
			const height = image.height * k;
			l.page.drawImage(image, { x: A4[0] - margin - width, y: l.y - height, width, height });
			l.y = Math.min(l.y - height - 14, A4[1] - LETTERHEAD);
		},

		/** A hairline across the page; `strong()` for the other one. @param {number} [thickness] @param {Color} [color] */
		rule(thickness = STROKE.hair, color = RULE) {
			l.page.drawLine({
				start: { x: margin, y: l.y },
				end: { x: A4[0] - margin, y: l.y },
				thickness,
				color
			});
		},

		/** The strong rule: under a head, around a total. */
		strong() {
			l.rule(STROKE.strong, INK);
		},

		/**
		 * A label: what the value below or beside it is. Small, grey, never bold.
		 *
		 * @param {string} t
		 * @param {{ x?: number, max?: number }} [o]
		 */
		label(t, o = {}) {
			l.text(t, { ...o, size: TYPE.label, color: GREY, lead: 1.55 });
		},

		/**
		 * The head of a document: its kind as the title in the accent (with the chain's mark when
		 * given), its number, what it is in one line, and the strong rule under them, in the accent too.
		 *
		 * @param {string} kind
		 * @param {{ number?: string, subtitle?: string, image?: import('pdf-lib').PDFImage | null, mark?: number, numberLabel?: string }} [o]
		 *   numberLabel: what stands before the number (`Nr.`; `No.` in English)
		 */
		head(kind, { number = '', subtitle = '', image = null, mark, numberLabel = 'Nr.' } = {}) {
			l.title(kind, { face: fonts.bold, size: TYPE.title, color: ACCENT }, image, mark);
			if (number) l.text(`${numberLabel} ${number}`, { size: TYPE.lead });
			if (subtitle) {
				l.gap(1);
				l.text(subtitle, { size: TYPE.body, color: GREY });
			}
			l.gap(8);
			l.rule(STROKE.strong, ACCENT);
			l.gap(12);
		},

		/**
		 * A total, alone between two strong rules: its label on the left, the
		 * amount large on the right, both on one baseline.
		 *
		 * @param {string} label
		 * @param {string} total
		 */
		total(label, total) {
			const size = 14;
			l.ensure(size + 30);
			l.strong();
			l.y -= 8;
			const amount = pdfText(total);
			const room = l.width - fonts.bold.width(amount, size) - 16;
			const lines = wrapText(label, fonts.bold, TYPE.lead, room);
			// The first line of the label shares the amount's baseline.
			lines.forEach((line, i) =>
				fonts.bold.draw(l.page, line, {
					x: margin,
					y: l.y - size - i * TYPE.lead * 1.35,
					size: TYPE.lead,
					color: INK
				})
			);
			l.right(amount, A4[0] - margin, size, fonts.bold, INK);
			l.y -= size + (lines.length - 1) * TYPE.lead * 1.35 + 8;
			l.strong();
			l.y -= 10;
		},

		/**
		 * The line to sign, with room above it for a hand.
		 *
		 * @param {string} caption
		 */
		signature(caption) {
			// What it takes and no more: a line to sign alone on a new page helps nobody.
			l.ensure(54);
			l.gap(36);
			l.page.drawLine({
				start: { x: margin, y: l.y },
				end: { x: margin + 230, y: l.y },
				thickness: 0.5,
				color: INK
			});
			l.y -= 4;
			l.label(caption);
		},

		/**
		 * The foot of a page: a hairline, the document and page on the left, where
		 * the data is from on the right.
		 *
		 * @param {import('pdf-lib').PDFPage} page
		 * @param {string} left
		 * @param {string} [right]
		 */
		foot(page, left, right = '') {
			page.drawLine({
				start: { x: margin, y: margin - 12 },
				end: { x: A4[0] - margin, y: margin - 12 },
				thickness: STROKE.hair,
				color: RULE
			});
			const size = TYPE.label;
			regular.draw(page, pdfText(left), { x: margin, y: margin / 2, size, color: GREY });
			const r = pdfText(right);
			if (r)
				regular.draw(page, r, {
					x: A4[0] - margin - regular.width(r, size),
					y: margin / 2,
					size,
					color: GREY
				});
		},

		/**
		 * A label and its value side by side.
		 *
		 * @param {string} label
		 * @param {string} value
		 * @param {{ face?: Face, size?: number, max?: number, labelWidth?: number }} [o]
		 */
		field(label, value, o = {}) {
			const lw = o.labelWidth ?? 92;
			const size = o.size ?? TYPE.body;
			const lines = wrapText(value || '—', o.face ?? regular, size, (o.max ?? l.width) - lw);
			l.ensure(Math.min(lines.length, 3) * size * 1.35);
			const top = l.y;
			// The label on the value's baseline, though it is smaller.
			l.y = top - (size - TYPE.small) * 0.9;
			l.text(label, { size: TYPE.small, color: GREY, max: lw - 6 });
			const after = l.y;
			const page = l.page;
			l.y = top;
			l.text(value || '—', {
				x: margin + lw,
				face: o.face ?? regular,
				size,
				max: (o.max ?? l.width) - lw
			});
			// Where the value went on to a new page, the label's end does not count.
			l.y = l.page === page ? Math.min(l.y, after) : l.y;
		},

		/**
		 * A note: what the document is, said once. A paragraph with an ink bar at
		 * its left edge; no box, no fill.
		 *
		 * @param {string} t
		 * @param {number} [size]
		 */
		note(t, size = TYPE.body) {
			const lead = size * 1.4;
			const lines = wrapText(t, regular, size, l.width - 12);
			const h = lines.length * lead;
			l.ensure(h);
			l.page.drawRectangle({ x: margin, y: l.y - h + 1, width: 1.5, height: h - 1, color: INK });
			for (const line of lines) {
				regular.draw(l.page, line, { x: margin + 12, y: l.y - size, size, color: INK });
				l.y -= lead;
			}
		},

		/** A QR code of `value`, `side` points wide, its top left at (x, top). @param {string} value @param {number} x @param {number} top @param {number} side */
		qr(value, x, top, side) {
			const code = encode(value, { border: 0 });
			const cell = side / code.size;
			code.data.forEach((row, r) => {
				// Runs of dark cells as one rectangle each.
				for (let c = 0; c < row.length; c++) {
					if (!row[c]) continue;
					let n = 1;
					while (row[c + n]) n++;
					l.page.drawRectangle({
						x: x + c * cell,
						y: top - (r + 1) * cell,
						width: n * cell + 0.05,
						height: cell + 0.05,
						color: BLACK
					});
					c += n - 1;
				}
			});
		},

		/**
		 * The head of a table: the columns' titles as labels over a strong rule.
		 *
		 * @param {Column[]} columns
		 */
		tableHead(columns) {
			l.row(
				columns.map((c) => ({ ...c, mono: false })),
				columns.map((c) => c.title),
				{ color: GREY, size: TYPE.label, lead: 9 }
			);
			l.y -= 1;
			l.strong();
			l.y -= 3;
		},

		/**
		 * One row of a table, its cells wrapped; a new page (and `header` again) where it does not fit.
		 *
		 * @param {Column[]} columns
		 * @param {string[]} cells
		 * @param {{ face?: Face, color?: Color, size?: number, lead?: number, header?: () => void }} [o]
		 */
		row(columns, cells, o = {}) {
			const { face = regular, color = BLACK, size = TYPE.small, lead = 10.5, header } = o;
			const wrapped = columns.map((c, i) =>
				wrapText(cells[i] ?? '', c.mono ? fonts.mono : face, size, c.width - 6)
			);
			const h = Math.max(...wrapped.map((w) => w.length)) * lead + 2;
			if (l.ensure(h)) header?.();
			let x = margin;
			columns.forEach((c, i) => {
				const f = c.mono ? fonts.mono : face;
				wrapped[i].forEach((line, j) => {
					const w = f.width(line, size);
					f.draw(l.page, line, {
						x: c.right ? x + c.width - 6 - w : x,
						y: l.y - size - j * lead,
						size,
						color
					});
				});
				x += c.width;
			});
			l.y -= h;
		}
	};
	l.pages.push(l.page);
	return l;
}

/** @typedef {ReturnType<typeof pageLayout>} Layout */
