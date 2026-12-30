// The file of a sample receipt: a made-up invoice as a one-page PDF, drawn
// on this device from the same made-up values its record holds, and marked as
// a sample across the head. So a person looking around sees a receipt, and a
// month's export has PDFs in it.

import { rgb } from 'pdf-lib';
import { createPdfA, savePdfA } from '@le-space/pdf';

/** @typedef {Record<string, any>} Rec */

/* eslint-disable belege/no-german -- text of a made-up receipt, in the language of the sample books (sample.js) */
const TEXT = {
	de: {
		mark: 'BEISPIEL – kein echter Beleg',
		invoice: 'Rechnung',
		number: 'Rechnungsnummer',
		customer: 'Kundennummer',
		date: 'Rechnungsdatum',
		vatId: 'USt-IdNr.',
		net: 'Netto',
		vat: 'USt',
		gross: 'Gesamtbetrag',
		foot: 'Name, Nummern und Beträge sind erfunden.'
	},
	en: {
		mark: 'SAMPLE – not a real receipt',
		invoice: 'Invoice',
		number: 'Invoice number',
		customer: 'Customer number',
		date: 'Invoice date',
		vatId: 'VAT ID',
		net: 'Net',
		vat: 'VAT',
		gross: 'Total',
		foot: 'The name, the numbers and the amounts are made up.'
	}
};
/* eslint-enable belege/no-german */

const PAGE = /** @type {[number, number]} */ ([595.28, 841.89]);
const LEFT = 60;
const RIGHT = PAGE[0] - 60;
const WARN = rgb(0.7, 0.3, 0);
const RULE = rgb(0.7, 0.7, 0.7);

/**
 * @param {Rec} receipt a receipt of `sampleBooks`
 * @param {string} [lang] `en` for English, German otherwise
 * @returns {Promise<Uint8Array>}
 */
export async function sampleReceiptPdf(receipt, lang = 'de') {
	const w = lang === 'en' ? TEXT.en : TEXT.de;
	const locale = lang === 'en' ? 'en-GB' : 'de-DE';
	const x = receipt.extraction;
	const money = (/** @type {number} */ n) =>
		new Intl.NumberFormat(locale, { style: 'currency', currency: receipt.currency }).format(n);
	const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
		new Date(`${receipt.documentDate}T00:00:00Z`)
	);
	const { pdf, fonts } = await createPdfA();
	const { regular, bold } = fonts;
	const page = pdf.addPage(PAGE);
	let y = PAGE[1] - 60;
	/** @param {string} left @param {string} [right] @param {import('@le-space/pdf').Face} [font] */
	const row = (left, right = '', font = regular) => {
		font.draw(page, left, { x: LEFT, y, size: 11 });
		if (right) font.draw(page, right, { x: RIGHT - font.width(right, 11), y, size: 11 });
		y -= 20;
	};
	const rule = () => {
		page.drawLine({
			start: { x: LEFT, y: y + 10 },
			end: { x: RIGHT, y: y + 10 },
			thickness: 0.5,
			color: RULE
		});
		y -= 10;
	};

	bold.draw(page, w.mark, { x: LEFT, y, size: 12, color: WARN });
	y -= 50;
	bold.draw(page, x.vendor, { x: LEFT, y, size: 18 });
	y -= 22;
	row(`${w.vatId} ${x.vendor_vat_id}`);
	y -= 30;
	bold.draw(page, w.invoice, { x: LEFT, y, size: 16 });
	y -= 28;
	row(w.number, x.invoice_number);
	if (x.customer_number) row(w.customer, x.customer_number);
	row(w.date, day);
	y -= 20;
	rule();
	row(x.summary, money(x.net));
	rule();
	row(w.net, money(x.net));
	for (const v of x.vat) row(`${w.vat} ${v.rate} %`, money(v.amount));
	row(w.gross, money(x.gross), bold);
	y -= 30;
	row(w.foot);

	return savePdfA(pdf, {
		title: `${w.mark} · ${x.invoice_number}`,
		author: x.vendor,
		creator: 'Belege',
		created: new Date(`${receipt.documentDate}T12:00:00Z`),
		language: locale
	});
}
