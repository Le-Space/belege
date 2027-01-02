// SPDX-License-Identifier: AGPL-3.0-or-later
// An e-invoice in a browser: the CII XML of the cases of a paid request and of
// an invoice with a payment link, a Factur-X made of a blank page and read back, and its file identifier
// (SHA-256 over the XML, no Buffer). browser.test.js runs it in Node and in
// Chromium and compares.
import { PDFDocument, PDFHexString, PDFName, PDFString } from 'pdf-lib';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

import {
	ciiXml,
	einvoiceProblems,
	facturxProfile,
	facturxXml,
	isSmallAmount,
	makeFacturX,
	readFacturXml
} from '../../src/index.js';
import { SMALL_AMOUNT_WITHOUT_BUYER, samples } from '../support/samples.js';

export default async function scenario() {
	const all = samples();
	const cases = [...all.slice(0, 3), ...all.filter(({ name }) => name === '14-payment-link')];
	const xml = Object.fromEntries(
		cases.map(({ name, invoice }) => [
			name,
			bytesToHex(sha256(new TextEncoder().encode(ciiXml(invoice))))
		])
	);

	const invoice = cases[0].invoice;
	const pdf = await PDFDocument.create({ updateMetadata: false });
	pdf.addPage([595.28, 841.89]);
	const embedded = facturxXml(invoice);
	makeFacturX(
		pdf,
		{ PDFName, PDFString, PDFHexString },
		{
			xml: embedded,
			profile: facturxProfile(invoice),
			title: `Rechnung ${invoice.number}`,
			date: new Date('2026-10-20T09:00:00Z'),
			producer: '@le-space/einvoice'
		}
	);
	const bytes = await pdf.save({ useObjectStreams: false });
	const readBack = await readFacturXml(bytes);

	return {
		xml,
		facturx: { same: readBack === embedded, profile: facturxProfile(invoice) },
		smallAmount: {
			small: isSmallAmount(SMALL_AMOUNT_WITHOUT_BUYER),
			problems: einvoiceProblems(SMALL_AMOUNT_WITHOUT_BUYER).map((p) => p.code)
		}
	};
}
