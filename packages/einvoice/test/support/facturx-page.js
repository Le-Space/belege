// SPDX-License-Identifier: AGPL-3.0-or-later
// A Factur-X of a sample: a plain page drawn with @le-space/pdf's embedded
// fonts, made a PDF/A-3b with the XML embedded (makeFacturX). The page is a
// stand-in for a caller's own layout; what veraPDF and KoSIT check is what
// this package adds to it.

import { createPdfA } from '@le-space/pdf';
import { PDFHexString, PDFName, PDFString } from 'pdf-lib';

import { computeTotals } from '../../src/totals.js';
import { facturxProfile, facturxXml, makeFacturX } from '../../src/facturx.js';

/** @param {string | bigint} units @param {number} decimals */
const money = (units, decimals) => {
	const value = BigInt(units);
	const digits = (value < 0n ? -value : value).toString().padStart(decimals + 1, '0');
	return `${value < 0n ? '-' : ''}${digits.slice(0, -decimals)},${digits.slice(-decimals)}`;
};

/**
 * @param {import('../../src/cii.js').EInvoice} invoice
 * @returns {Promise<{ bytes: Uint8Array, xml: string, profile: string }>}
 */
export async function facturxPdf(invoice) {
	const { pdf, fonts } = await createPdfA();
	const page = pdf.addPage([595.28, 841.89]);
	const decimals = invoice.decimals ?? 2;
	const currency = invoice.currency ?? 'EUR';
	const totals = computeTotals(invoice.lines, invoice.taxMode ?? 'standard');
	const rows = [
		invoice.seller.name,
		`${invoice.creditNoteFor ? 'Gutschrift' : 'Rechnung'} ${invoice.number}`,
		`An: ${invoice.buyer?.name ?? ''}`,
		...totals.lines.map(
			(line) => `${line.quantity} × ${line.description}: ${money(line.net, decimals)} ${currency}`
		),
		`Netto ${money(totals.net, decimals)} ${currency}`,
		`USt ${money(totals.tax, decimals)} ${currency}`,
		`Brutto ${money(totals.gross, decimals)} ${currency}`
	];
	rows.forEach((row, index) =>
		(index < 2 ? fonts.bold : fonts.regular).draw(page, row, {
			x: 56,
			y: 780 - index * 18,
			size: 11
		})
	);
	const xml = facturxXml(invoice);
	const profile = facturxProfile(invoice);
	makeFacturX(
		pdf,
		{ PDFName, PDFString, PDFHexString },
		{
			xml,
			profile,
			title: `Rechnung ${invoice.number}`,
			date: new Date(`${invoice.issueDate}T09:00:00Z`),
			producer: '@le-space/einvoice samples'
		}
	);
	return { bytes: await pdf.save({ useObjectStreams: false }), xml, profile };
}
