// SPDX-License-Identifier: AGPL-3.0-or-later
// Text in any script the books hold, drawn and read back. Made-up lines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument } from 'pdf-lib';
import { extractText, getDocumentProxy } from 'unpdf';

import { asset, pdfFonts, pdfText, wrapText } from '../src/index.js';

// Made-up lines in the scripts the books hold.
const LINES = [
	'Hauptbahnhof Musterstadt – 89,90 € · Grüße',
	'Москва Казанская → Казань Пассажирская, 4 512,30 руб.',
	'Київ-Пасажирський – Львів, 650,00 грн',
	'Kraków Główny · Żółć · Příliš žluťoučký kůň',
	'İstanbul Esenler · Ayşe Yılmaz · ğüşöç',
	'Αθήνα · Θεσσαλονίκη',
	'فندق المثال',
	'Hotel: فندق المثال, 950,00 AED',
	'東京駅'
];

/** @param {Uint8Array} bytes */
const textOf = async (bytes) =>
	(await extractText(await getDocumentProxy(bytes.slice()), { mergePages: true })).text;

test('draws Latin, Cyrillic, Greek, Polish, Czech, Turkish and Arabic; a letter no font has is a ?', async () => {
	const pdf = await PDFDocument.create();
	const { regular, bold, mono } = await pdfFonts(pdf);
	const page = pdf.addPage([595, 842]);
	let y = 800;
	for (const line of LINES) {
		regular.draw(page, line, { x: 40, y, size: 12 });
		y -= 24;
	}
	bold.draw(page, 'Reisekostenabrechnung · Пассажир', { x: 40, y, size: 14 });
	y -= 24;
	mono.draw(page, '0x00ab…ef · Счёт 40702810 · فندق', { x: 40, y, size: 10 });
	const bytes = await pdf.save();
	const text = await textOf(bytes);
	for (const expected of [
		'Москва Казанская',
		'Київ-Пасажирський',
		'Żółć',
		'žluťoučký',
		'İstanbul',
		'Yılmaz',
		'Αθήνα',
		'Пассажир',
		'Счёт',
		'0x00ab…ef'
	]) {
		assert.ok(text.includes(expected), expected);
	}
	assert.ok(text.includes('???'));
	// Only the letters used are embedded.
	assert.ok(bytes.length < 200_000, `${bytes.length} bytes`);
	// No standard font: everything is embedded (PDF/A).
	assert.doesNotMatch(
		new TextDecoder('latin1').decode(bytes),
		/\/BaseFont \/(Helvetica|Courier|Times)/
	);
});

test('the minus sign (U+2212) is drawn as itself in every face, not as a hyphen', async () => {
	const pdf = await PDFDocument.create();
	const { regular, bold, mono } = await pdfFonts(pdf);
	const page = pdf.addPage([595, 842]);
	regular.draw(page, 'Betrag −12,34 €', { x: 40, y: 800, size: 12 });
	bold.draw(page, 'Summe −0,01 €', { x: 40, y: 780, size: 12 });
	mono.draw(page, 'Menge −4,2 AKT', { x: 40, y: 760, size: 10 });
	const text = await textOf(await pdf.save());
	for (const line of ['−12,34 €', '−0,01 €', '−4,2 AKT'])
		assert.ok(text.includes(line), `${line} in ${text}`);
	assert.ok(!/-\d/.test(text), 'no hyphen-minus before a number');
});

test('measures a mixed line as the sum of its runs; mono is fixed width', async () => {
	const pdf = await PDFDocument.create();
	const { regular, mono } = await pdfFonts(pdf);
	const a = regular.width('Hotel ', 10);
	const b = regular.width('فندق', 10);
	assert.ok(Math.abs(regular.width('Hotel فندق', 10) - (a + b)) < 0.05);
	assert.equal(mono.width('iiii', 10), mono.width('WWWW', 10));
});

test('plain text: one line, no control or format characters', () => {
	assert.equal(pdfText('1 000 − 5\nzwei'), '1 000 − 5 zwei', 'the minus sign (U+2212) stays');
	// A right-to-left override would turn the text around; a NUL breaks a viewer.
	assert.equal(pdfText('Konto‮A\u0000B​'), 'KontoAB');
	assert.equal(pdfText(undefined), '');
});

test('wraps at spaces and breaks a word wider than the line, never cutting it', async () => {
	const pdf = await PDFDocument.create();
	const { mono, regular } = await pdfFonts(pdf);
	const hash = `0x${'ab'.repeat(32)}`;
	const lines = wrapText(`Hash ${hash}`, mono, 9, 120);
	assert.ok(lines.length > 2);
	assert.equal(lines.join('').replace('Hash', ''), hash);
	for (const l of lines) assert.ok(mono.width(l, 9) <= 120, l);
	assert.deepEqual(wrapText('Erste Zeile\nZweite Zeile', regular, 9, 400), [
		'Erste Zeile',
		'Zweite Zeile'
	]);
});

/** The wrapping before #1178, which measured each longer line anew: what wrapText must still give. */
function wrapMeasuringEachLine(text, face, size, max) {
	const lines = [];
	for (const paragraph of String(text ?? '')
		.split(/\r\n?|\n/)
		.map(pdfText)) {
		let line = '';
		for (const word of paragraph.split(/\s+/).filter(Boolean)) {
			const next = line ? `${line} ${word}` : word;
			if (face.width(next, size) <= max) {
				line = next;
				continue;
			}
			if (line) lines.push(line);
			let rest = [...word];
			while (rest.length > 1 && face.width(rest.join(''), size) > max) {
				let n = rest.length - 1;
				while (n > 1 && face.width(rest.slice(0, n).join(''), size) > max) n--;
				lines.push(rest.slice(0, n).join(''));
				rest = rest.slice(n);
			}
			line = rest.join('');
		}
		lines.push(line);
	}
	return lines;
}

test('wraps to the same lines as measuring each longer line, in every script and face', async () => {
	const pdf = await PDFDocument.create();
	const faces = await pdfFonts(pdf);
	const texts = [
		...LINES,
		LINES.join(' '),
		`Verbrauch Wolkenfabrik Storage (Rail 42) an 0x${'1a'.repeat(20)} · Tx 0x${'cd'.repeat(32)}`,
		'Hotel: فندق المثال الكبير في المدينة القديمة, 950,00 AED · المجموع 1 234,56 درهم',
		'Erste Zeile\n\nDritte Zeile, etwas länger als die anderen beiden',
		'  ',
		''
	];
	for (const [name, face] of Object.entries(faces))
		for (const text of texts)
			for (const max of [40, 90, 160, 300])
				assert.deepEqual(
					wrapText(text, face, 8, max),
					wrapMeasuringEachLine(text, face, 8, max),
					`${name} ${max}: ${text}`
				);
});

test('a month of a few thousand bookings is shaped by its words, not letter by letter for every line (#1178)', async () => {
	// Made-up rows as a statement of a month of Filecoin Pay settlements has them: 2000 bookings on 300 rails.
	const rows = Array.from({ length: 2000 }, (_, i) => [
		`Verbrauch Wolkenfabrik Storage (Rail ${i % 300})`,
		`an 0x${(i % 18).toString(16).padStart(6, 'a')}…${'b'.repeat(4)} · Tx 0x${i.toString(16).padStart(8, 'c')}…${'d'.repeat(6)}`,
		`${(i * 0.001).toFixed(4).replace('.', ',')} USDFC`
	]).flat();
	// What fontkit shapes, counted at its layout: every font of the document is one of its kind.
	const proto = Object.getPrototypeOf(fontkit.create(await asset('IBMPlexSans-Regular.ttf')));
	const layout = proto.layout;
	let shaped = 0;
	proto.layout = function (/** @type {string} */ text, /** @type {unknown} */ features) {
		shaped += text.length;
		return layout.call(this, text, features);
	};
	let drawn = 0;
	try {
		const pdf = await PDFDocument.create();
		const { regular } = await pdfFonts(pdf);
		const page = pdf.addPage([595, 842]);
		for (const r of rows)
			for (const line of wrapText(r, regular, 8, 150)) {
				regular.draw(page, line, { x: 40, y: 400, size: 8 });
				drawn += line.length;
			}
	} finally {
		proto.layout = layout;
	}
	// Measured and drawn, each line was shaped at least twice before, and more often to wrap it.
	assert.ok(shaped * 2 < drawn, `${shaped} letters shaped for ${drawn} drawn`);
});
