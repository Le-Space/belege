// SPDX-License-Identifier: AGPL-3.0-or-later
// The statement's values as a bank statement shows them: in the currency's own decimals (2 for
// the euro, none for the króna), a value below that as `< 0,01`, never as nothing; the rate keeps
// its digits, the annex of network fees its four decimals, the CSV every one. And the one accent,
// night blue: the title, the rule under the head, a section's heading – on every document.
// Made-up data (test/support/samples.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { extractText, getDocumentProxy } from 'unpdf';

import {
	bookingPdf,
	buildDocument,
	buildStatement,
	eigenbelegPdf,
	statementPdf
} from '../src/index.js';
import { statementLayout } from '../src/statement-layout.js';
import { ACCENT } from '../src/layout.js';
import { crossRates, nearEntries, payer, walletBooking } from './support/samples.js';

/** @param {Uint8Array} bytes */
const text = async (bytes) =>
	/** @type {string[]} */ ((await extractText(await getDocumentProxy(bytes.slice()))).text)
		.join('\n')
		.replace(/\s+/g, ' ');

const period = { from: '2026-10-01', to: '2026-10-31' };
const issuedAt = '2026-11-06T10:00:00.000Z';

/** @param {object} [over] */
const statement = async (over = {}) =>
	buildStatement({
		payer,
		account: 'wolkenfabrik.testnet',
		chain: 'near',
		network: 'testnet',
		period,
		entries: await nearEntries(),
		opening: { NEAR: '10' },
		closing: { NEAR: '12.998303634875' },
		method: 'archive',
		number: 'KA-2026-10',
		issuedAt,
		...over
	});

test('the value column: two decimals, below a cent `< 0,01`; the rate keeps its digits', async () => {
	const t = await text(await statementPdf(await statement()));
	// 2 NEAR out and 5 NEAR in at 3,8 EUR; 0,00125 NEAR of storage is 0,00475 EUR.
	for (const expected of ['−7,60', '19,00', '< 0,01', 'Kurs 3,8 EUR/NEAR'])
		assert.ok(t.includes(expected), expected);
	for (const four of ['7,6000', '19,0000', '0,0048'])
		assert.ok(!t.includes(four), `${four}: no value with four decimals in the ledger`);
	// The annex of network fees keeps four decimals: test/fee-groups.test.js.
});

test('in English `< 0.01`; a currency without decimals (ISK) `< 1`', async () => {
	const en = await text(await statementPdf(await statement({ language: 'en' })));
	assert.ok(en.includes('< 0.01'), en);
	const isk = await statement({
		entries: await nearEntries(
			crossRates('ISK', { NEAR: '540' }, 'ECB reference rate EUR/ISK'),
			'ISK'
		),
		currency: 'ISK'
	});
	const t = await text(await statementPdf(isk));
	// 2 NEAR at 540 ISK; the gas of 0,000446 NEAR is 0,24 ISK, below one króna; 0,00125 NEAR of
	// storage is 0,675 ISK, which rounds to one.
	for (const expected of ['−1.080', '< 1', ' 1 ']) assert.ok(t.includes(expected), expected);
	assert.ok(!t.includes('< 1,'), 'no decimals in króna');
});

/**
 * Whether a page's drawing sets the accent as a fill (text) and as a stroke (rules).
 * @param {Uint8Array} bytes
 */
async function accentUsed(bytes) {
	const pdf = await PDFDocument.load(bytes);
	const ops = pdf
		.getPages()
		.flatMap((p) => {
			const c = p.node.Contents();
			const streams = c && 'asArray' in c ? c.asArray() : [c];
			return streams.map((s) => pdf.context.lookup(s));
		})
		.filter((s) => s instanceof PDFRawStream)
		.map((s) => new TextDecoder().decode(decodePDFRawStream(s).decode()))
		.join('\n');
	const want = [ACCENT.red, ACCENT.green, ACCENT.blue];
	const set = (/** @type {string} */ op) =>
		[...ops.matchAll(new RegExp(`([\\d.]+) ([\\d.]+) ([\\d.]+) ${op}\\b`, 'g'))].some((m) =>
			want.every((v, k) => Math.abs(Number(m[k + 1]) - v) < 1e-3)
		);
	return { fill: set('rg'), stroke: set('RG') };
}

test('night blue, the one accent, on every document: the title and the rule under the head', async () => {
	assert.deepEqual(
		[ACCENT.red, ACCENT.green, ACCENT.blue].map((v) => Math.round(v * 255)),
		[0x1f, 0x33, 0x50],
		'the diagrams’ first series (chart-pdf.js)'
	);
	const doc = buildDocument({
		payer,
		chain: 'near',
		network: 'testnet',
		period,
		entries: await nearEntries(),
		number: 'EB-2026-007',
		issuedAt
	});
	const sheet = await statementLayout({
		title: 'Eigenbeleg EB-2026-009',
		created: new Date(issuedAt),
		continuation: 'Eigenbeleg EB-2026-009 (Fortsetzung)'
	});
	sheet.head('EB-2026-009', 'Wolkenfabrik Hosting GmbH', 'Verbrauch Oktober 2026');
	const documents = {
		Kontoauszug: await statementPdf(await statement()),
		Eigenbeleg: await eigenbelegPdf(doc),
		Buchung: await bookingPdf(walletBooking),
		Aufstellung: await sheet.save()
	};
	for (const [name, bytes] of Object.entries(documents))
		assert.deepEqual(await accentUsed(bytes), { fill: true, stroke: true }, name);
});
