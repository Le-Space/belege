// SPDX-License-Identifier: AGPL-3.0-or-later
// A Factur-X: the XML in it is the one written, its profile follows the
// buyer, and the same invoice is the same file. veraPDF (PDF/A-3b) and KoSIT
// check the samples in CI.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { FACTURX_FILE_NAME, facturxProfile, facturxXmp, readFacturXml } from '../src/index.js';
import { facturxPdf } from './support/facturx-page.js';
import { samples } from './support/samples.js';

const sample = (/** @type {string} */ name) =>
	/** @type {NonNullable<ReturnType<typeof samples>[number]>} */ (
		samples().find((s) => s.name === name)
	).invoice;

test('the embedded XML is the one written, and declares the profile', async () => {
	const { bytes, xml, profile } = await facturxPdf(sample('01-domestic-19'));
	assert.equal(profile, 'EN 16931');
	assert.equal(await readFacturXml(bytes), xml);
	assert.match(xml, /<ram:ID>urn:cen\.eu:en16931:2017<\/ram:ID>/);
	const text = new TextDecoder('latin1').decode(bytes);
	assert.match(text, /\/AFRelationship \/Alternative/);
	assert.match(text, /<fx:ConformanceLevel>EN 16931<\/fx:ConformanceLevel>/);
	assert.match(text, /<pdfaid:part>3<\/pdfaid:part>/);
});

test('a public body, addressed by its Leitweg-ID, gets the XRECHNUNG profile', async () => {
	const invoice = sample('09-public-body-leitweg-id');
	assert.equal(facturxProfile(invoice), 'XRECHNUNG');
	const { xml } = await facturxPdf(invoice);
	assert.match(xml, /urn:xeinkauf\.de:kosit:xrechnung_3\.0/);
	assert.equal(facturxProfile({ buyer: { buyerReference: 'Bestellung 4711' } }), 'EN 16931');
	assert.equal(facturxProfile({ buyer: null }), 'EN 16931');
});

test('the same invoice is the same file', async () => {
	const a = await facturxPdf(sample('02-reverse-charge-eu'));
	const b = await facturxPdf(sample('02-reverse-charge-eu'));
	assert.deepEqual(a.bytes, b.bytes);
});

test('a PDF without factur-x.xml reads as none', async () => {
	const { PDFDocument } = await import('pdf-lib');
	const pdf = await PDFDocument.create();
	pdf.addPage();
	assert.equal(await readFacturXml(await pdf.save()), null);
	assert.equal(FACTURX_FILE_NAME, 'factur-x.xml');
});

test('the XMP names the producer and escapes the title', () => {
	const xmp = facturxXmp({
		title: 'Rechnung <1> & Co',
		date: new Date('2026-10-20T09:00:00.123Z'),
		profile: 'EN 16931',
		producer: 'Example'
	});
	assert.match(xmp, /Rechnung &lt;1&gt; &amp; Co/);
	assert.match(xmp, /<xmp:CreateDate>2026-10-20T09:00:00Z<\/xmp:CreateDate>/);
	assert.match(xmp, /<pdf:Producer>Example<\/pdf:Producer>/);
});
