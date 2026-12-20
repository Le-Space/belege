// SPDX-License-Identifier: AGPL-3.0-or-later
// Fonts for the PDFs Le Space's tools draw (Eigenbelege, statements, a mail
// as a PDF, the travel statement): text in any script the books hold – a
// Russian station, a Turkish vendor, a Greek name, an Arabic hotel – instead
// of the "?" pdf-lib's built-in Helvetica (Windows-1252 only) left of it.
//
//   IBM Plex Sans      Latin, Cyrillic, Greek (regular, and semibold as the
//                      bold): a document face, as wide as the DejaVu Sans
//                      Condensed it replaced, so the tables keep their columns
//   Noto Sans Arabic   Arabic, shaped and right to left (fontkit's layout)
//   DejaVu Sans Mono   hashes, addresses, IBANs: fixed width
//
// Why these (#951): pdf-lib cannot switch an OpenType feature on, so a face
// must have figures of one width as it comes, or amounts do not stand under
// each other (Inter and Fira Sans have them only as a feature). And it must
// survive pdf-lib's subsetting: Source Sans 3 and the Noto Sans build that npm
// has lose most of their letters in it; Plex and DejaVu come through. IBM Plex
// Mono and JetBrains Mono make fontkit 1.1.1 throw, so the mono stays DejaVu's.
//
// Every font is embedded, as a subset of the letters used, so a PDF grows by
// a few kilobytes, not by the fonts – and stays PDF/A (pdfa.js): no standard
// font that is not embedded (Courier was, for mono, before), and no letter a
// font lacks (it would be drawn as .notdef, which PDF/A forbids). A text is
// drawn in runs, each in the font that has its letters; a letter none has
// (Chinese, say) is a "?". Control and format characters (bidi overrides
// among them, which could turn text around) are dropped.
//
// The fonts are embedded in a fixed order, so the same document is the same
// file, in Node and in a browser. Their bytes come from assets.js.

import fontkit from '@pdf-lib/fontkit';

import { asset } from './assets.js';

/** @typedef {import('pdf-lib').PDFDocument} PDFDocument */
/** @typedef {import('pdf-lib').PDFFont} PDFFont */
/** @typedef {import('pdf-lib').PDFPage} PDFPage */

/** Loaded once per page or process: the files are large, the fonts the same for every PDF. */
/** @type {Map<string, Promise<{ bytes: Uint8Array, font: any }>>} */
const loaded = new Map();
/** @param {import('./assets.js').AssetName} name */
function load(name) {
	let f = loaded.get(name);
	if (!f) {
		f = asset(name).then((bytes) => ({ bytes, font: fontkit.create(bytes) }));
		// A failed load is tried again next time.
		f.catch(() => loaded.delete(name));
		loaded.set(name, f);
	}
	return f;
}

const ARABIC = /\p{Script=Arabic}/u;
/** A number, which reads left to right inside Arabic text too. */
const NUMBER = /(\p{Nd}+(?:[.,:/-]\p{Nd}+)*)/u;
const NUMBER_ONLY = /^\p{Nd}+(?:[.,:/-]\p{Nd}+)*$/u;
/** Spaces, punctuation, digits and the minus sign: they take the font of what stands around them. */
const NEUTRAL = /[\s\p{P}\p{N}−]/u;
/** How many measured texts a face keeps: enough for a long document's words, bounded for any. */
const WIDTHS_KEPT = 20000;
/** How many shaped words a font keeps. */
const SHAPINGS_KEPT = 20000;

/**
 * What any face draws: one line, no-break spaces as spaces, no control or
 * format characters. Every other letter stays as it is – the minus sign
 * (U+2212) of a German amount too, which every font here has; a letter no
 * font has becomes "?" when it is drawn.
 *
 * @param {unknown} text
 */
export const pdfText = (text) =>
	String(text ?? '')
		.replace(/[  ]/g, ' ')
		.replace(/[\r\n\t]+/g, ' ')
		.replace(/[\p{Cc}\p{Cf}]/gu, '');

/** Text whose words are shaped alone as they are in a line: left to right, no script that joins across a space. */
const BY_WORD =
	/^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Common}\p{Script=Inherited}]*$/u;

/**
 * Shaping (fontkit's layout: the glyphs of a text) kept, per word, for as long
 * as the document is drawn (#1178). pdf-lib shapes a text each time it is
 * measured and each time it is drawn, some 30 µs a letter; a statement of a
 * month with tens of thousands of bookings drew for many minutes, the same
 * words over and over. pdf-lib takes only the glyphs of a layout (their ids
 * for the text, their advance widths for its width), so a left-to-right
 * line's glyphs are its words' glyphs with the space's between them: the same
 * glyphs, so the same file. Right-to-left text (Arabic) is kept whole: there
 * the words stand in the other order.
 *
 * @param {PDFFont} pdfFont
 */
function keepShaping(pdfFont) {
	const font = /** @type {any} */ (pdfFont).embedder?.font;
	if (typeof font?.layout !== 'function') return;
	const layout = font.layout.bind(font);
	/** @type {Map<string, any[]>} */
	const kept = new Map();
	/** @param {string} text @param {unknown} features */
	const glyphs = (text, features) => {
		let g = kept.get(text);
		if (!g) {
			g = /** @type {any[]} */ (layout(text, features).glyphs);
			if (kept.size >= SHAPINGS_KEPT) kept.clear();
			kept.set(text, g);
		}
		return g;
	};
	font.layout = (/** @type {string} */ text, /** @type {unknown} */ features) => {
		if (!text.includes(' ') || !BY_WORD.test(text)) return { glyphs: glyphs(text, features) };
		const space = glyphs(' ', features);
		/** @type {any[]} */
		const out = [];
		text.split(' ').forEach((word, i) => {
			if (i) out.push(...space);
			if (word) out.push(...glyphs(word, features));
		});
		return { glyphs: out };
	};
}

/**
 * @typedef {object} Face
 * @property {(text: string, size: number) => number} width
 * @property {(page: PDFPage, text: string, options: { x: number, y: number, size: number, color?: import('pdf-lib').Color }) => void} draw
 */

/**
 * The faces of one document: regular, bold, mono. Each draws one line of
 * text (pdfText); a layout wraps it (wrapText).
 *
 * @param {PDFDocument} pdf
 * @returns {Promise<{ regular: Face, bold: Face, mono: Face }>}
 */
export async function pdfFonts(pdf) {
	pdf.registerFontkit(fontkit);
	const [regular, bold, mono, arabic] = await Promise.all([
		load('IBMPlexSans-Regular.ttf'),
		load('IBMPlexSans-SemiBold.ttf'),
		load('DejaVuSansMono.ttf'),
		load('NotoSansArabic-Regular.ttf')
	]);
	const files = { regular, bold, mono, arabic };
	// One after the other: the order of the font objects is the order of the calls.
	/** @type {Record<'regular' | 'bold' | 'mono' | 'arabic', PDFFont>} */
	const embedded = {
		regular: await pdf.embedFont(files.regular.bytes, { subset: true }),
		bold: await pdf.embedFont(files.bold.bytes, { subset: true }),
		mono: await pdf.embedFont(files.mono.bytes, { subset: true }),
		arabic: await pdf.embedFont(files.arabic.bytes, { subset: true })
	};
	for (const font of Object.values(embedded)) keepShaping(font);

	/**
	 * A face: its main font, Arabic beside it, and – for mono – DejaVu Sans
	 * Mono for what it has.
	 *
	 * @param {'regular' | 'bold'} main
	 * @param {boolean} [isMono]
	 * @returns {Face}
	 */
	function face(main, isMono = false) {
		/** @typedef {'mono' | 'main' | 'arabic'} Key */
		/** @param {Key} key @param {number} code @returns {boolean} */
		const canDraw = (key, code) =>
			(key === 'main' ? files[main] : files[key]).font.hasGlyphForCodePoint(code);
		/** @param {string} c @returns {Key | null} */
		const fontFor = (c) => {
			const code = c.codePointAt(0) ?? 0;
			if (isMono && canDraw('mono', code)) return 'mono';
			if (ARABIC.test(c)) return canDraw('arabic', code) ? 'arabic' : null;
			return canDraw('main', code) ? 'main' : null;
		};
		/** @param {string} text @returns {{ font: PDFFont, text: string }[]} */
		const runs = (text) => {
			const chars = [...pdfText(text)];
			/** @type {Key} */
			const fallback = isMono ? 'mono' : 'main';
			/** @type {(Key | null)[]} the strong font of each letter; null: neutral */
			const strong = chars.map((c) => (NEUTRAL.test(c) ? null : (fontFor(c) ?? fallback)));
			// The strong font before and after each letter, in one pass each way (not a search per letter).
			/** @type {(Key | null)[]} */
			const before = [];
			/** @type {(Key | null)[]} */
			const after = [];
			for (let i = 0, k = /** @type {Key | null} */ (null); i < chars.length; i++) {
				before[i] = k;
				k = strong[i] ?? k;
			}
			for (let i = chars.length - 1, k = /** @type {Key | null} */ (null); i >= 0; i--) {
				after[i] = k;
				k = strong[i] ?? k;
			}
			/** @type {{ key: Key, text: string }[]} */
			const out = [];
			chars.forEach((c, i) => {
				let key = strong[i];
				let char = c;
				const code = c.codePointAt(0) ?? 0;
				if (key === null) {
					// A space, a comma, a digit: Arabic only between Arabic letters, so a phrase is
					// shaped and turned as one, and "950,00 AED" after it stays left to right.
					/** @type {Key} */
					let k =
						before[i] === 'arabic' && after[i] === 'arabic'
							? 'arabic'
							: isMono && canDraw('mono', code)
								? 'mono'
								: 'main';
					if (!canDraw(k, code)) k = canDraw('main', code) ? 'main' : fallback;
					if (!canDraw(k, code)) char = '?';
					key = k;
				} else if (!fontFor(c)) {
					char = '?';
				}
				const last = out[out.length - 1];
				if (last && last.key === key) last.text += char;
				else out.push({ key, text: char });
			});
			/** @type {{ font: PDFFont, text: string }[]} */
			const drawn = [];
			for (const r of out) {
				if (r.key !== 'arabic') {
					drawn.push({ font: r.key === 'mono' ? embedded.mono : embedded[main], text: r.text });
					continue;
				}
				// Right to left: fontkit turns the letters, but a number in the phrase reads left
				// to right, and the phrase's parts stand right to left. "المجموع 950,00 درهم".
				const parts = r.text.split(NUMBER).filter(Boolean);
				for (const part of parts.reverse()) {
					const isNumber = NUMBER_ONLY.test(part);
					const font =
						isNumber && canDraw('main', part.codePointAt(0) ?? 0)
							? embedded[main]
							: embedded.arabic;
					drawn.push({ font, text: part });
				}
			}
			return drawn;
		};
		// Measuring is shaping (fontkit's layout, some tenths of a millisecond a call), and a document
		// measures the same words over and over: kept per face, for as long as the document is drawn.
		/** @type {Map<string, number>} */
		const widths = new Map();
		return {
			width(text, size) {
				const key = `${size}\u0000${text}`;
				let w = widths.get(key);
				if (w === undefined) {
					w = runs(text).reduce((sum, r) => sum + r.font.widthOfTextAtSize(r.text, size), 0);
					if (widths.size >= WIDTHS_KEPT) widths.clear();
					widths.set(key, w);
				}
				return w;
			},
			draw(page, text, { x, y, size, color }) {
				let at = x;
				for (const r of runs(text)) {
					page.drawText(r.text, { x: at, y, size, font: r.font, ...(color ? { color } : {}) });
					at += r.font.widthOfTextAtSize(r.text, size);
				}
			}
		};
	}

	return { regular: face('regular'), bold: face('bold'), mono: face('regular', true) };
}

/**
 * Text wrapped to a width: paragraphs at line breaks, words at spaces, and a
 * word wider than the line (a hash, an address) broken anywhere, never cut.
 *
 * Each word is measured once and a line's width summed from its words (#1178):
 * measuring every longer line anew made a statement of a few thousand bookings
 * take minutes. Where the sum and the line's own width could disagree (a
 * space in Arabic text is Arabic's, alone it is the main font's), the line's
 * own width decides: at the word that does not fit, and for every line before
 * it is kept. So no line is wider than `max`, and the lines are the ones
 * measuring each longer line would give.
 *
 * @param {unknown} text
 * @param {Face} face
 * @param {number} size
 * @param {number} max
 * @returns {string[]}
 */
export function wrapText(text, face, size, max) {
	/** @type {string[]} */
	const lines = [];
	const space = face.width(' ', size);
	// Split first: pdfText turns a line break into a space.
	for (const paragraph of String(text ?? '')
		.split(/\r\n?|\n/)
		.map(pdfText)) {
		/** @type {string[]} */
		let words = [];
		let width = 0;
		/** Keeps the line so far, its words taken back while its own width is over `max`; the taken back start the next. */
		const keep = () => {
			/** @type {string[]} */
			const back = [];
			while (words.length > 1 && face.width(words.join(' '), size) > max)
				back.unshift(/** @type {string} */ (words.pop()));
			lines.push(words.join(' '));
			words = [];
			width = 0;
			for (const w of back) add(w);
		};
		/** @param {string} word */
		const add = (word) => {
			const w = face.width(word, size);
			if (words.length) {
				const sum = width + space + w;
				// The sum says it fits: taken, checked when the line is kept. Else the line's own width decides.
				const exact = sum <= max ? sum : face.width(`${words.join(' ')} ${word}`, size);
				if (exact <= max) {
					words.push(word);
					width = exact;
					return;
				}
				keep();
				// Words taken back from the kept line may stand on the new one already.
				if (words.length) return add(word);
			}
			if (w <= max) {
				words.push(word);
				width = w;
				return;
			}
			// Wider than a line: as many letters as fit on each line, the rest on the next.
			let rest = [...word];
			while (rest.length > 1 && face.width(rest.join(''), size) > max) {
				const n = fitting(rest, face, size, max);
				lines.push(rest.slice(0, n).join(''));
				rest = rest.slice(n);
			}
			words = [rest.join('')];
			width = face.width(words[0], size);
		};
		for (const word of paragraph.split(/\s+/).filter(Boolean)) add(word);
		if (words.length) keep();
		else lines.push('');
	}
	return lines;
}

/**
 * How many of the letters fit on a line, at least one: the most whose width is
 * at most `max`, found by halving (widths grow with every letter added).
 *
 * @param {string[]} letters @param {Face} face @param {number} size @param {number} max
 */
function fitting(letters, face, size, max) {
	let lo = 1;
	let hi = letters.length - 1;
	while (lo < hi) {
		const mid = Math.ceil((lo + hi) / 2);
		if (face.width(letters.slice(0, mid).join(''), size) <= max) lo = mid;
		else hi = mid - 1;
	}
	return lo;
}
