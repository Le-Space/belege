// SPDX-License-Identifier: AGPL-3.0-or-later
// Whether the requester showed control of the account, on the statement
// (eigenbeleg-agent#145): left out, nothing; not shown, it says so; shown,
// what was shown, the key and a QR code. All made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractText, getDocumentProxy } from 'unpdf';
import { pdfaStructure } from '@le-space/pdf/testing/pdfa-structure';
import { MAX_CONTROL_PROOF, buildStatement, statementPdf } from '../src/index.js';
import { payer } from './support/samples.js';

/** @param {Uint8Array} bytes */
const textOf = async (bytes) =>
	/** @type {string[]} */ ((await extractText(await getDocumentProxy(bytes.slice()))).text).join(
		'\n'
	);

const HASH = 'ab'.repeat(32);
const shown = {
	shown: /** @type {const} */ (true),
	standard: 'NEP-413',
	publicKey: 'ed25519:11111111111111111111111111111111',
	at: '2026-12-22T10:04:00.000Z',
	challengeHash: HASH,
	verifiedBy: 'api.example.com',
	proof: `api.example.com asks you to sign this message.\n${'x'.repeat(700)}\n\nSignature (NEP-413): ${'A'.repeat(88)}`
};
/** @param {any} control @param {'de' | 'en'} [language] */
const statement = (control, language = 'de') =>
	buildStatement({
		payer,
		account: 'wolkenfabrik.testnet',
		chain: 'near',
		network: 'mainnet',
		period: { from: '2026-11-01', to: '2026-11-30' },
		entries: [],
		opening: { NEAR: '1' },
		closing: { NEAR: '1' },
		method: 'archive',
		number: 'KA-2026-11-01',
		issuedAt: '2026-12-22T10:05:00.000Z',
		language,
		...(control === undefined ? {} : { control })
	});

test('left out, a statement says nothing about control, as before', async () => {
	const st = statement(undefined);
	assert.equal(st.control, null);
	assert.doesNotMatch(await textOf(await statementPdf(st)), /Kontrolle des Kontos/);
});

test('not shown, the statement says so plainly', async () => {
	const st = statement({ shown: false });
	assert.deepEqual(st.control, { shown: false });
	const de = (await textOf(await statementPdf(st))).replace(/\s+/g, ' ');
	assert.match(de, /Kontrolle des Kontos/);
	assert.match(de, /Nicht nachgewiesen\./);
	assert.match(de, /Angabe des Anfordernden/);
	const en = await textOf(await statementPdf(statement({ shown: false }, 'en')));
	assert.match(en, /Control of the account/);
	assert.match(en, /Not shown\./);
});

test("shown, the statement names when, by which standard, the challenge's hash, the key, and who checked; a PDF/A still", async () => {
	const st = statement(shown);
	assert.deepEqual(st.control, shown);
	const bytes = await statementPdf(st);
	assert.deepEqual(pdfaStructure(bytes).pdfaid, { part: '2', conformance: 'B' });
	const de = (await textOf(bytes)).replace(/\s+/g, ' ');
	assert.match(de, /Nachgewiesen am 22\.12\.2026, 10:04 UTC/);
	assert.match(de, /Signatur nach NEP-413/);
	assert.match(de, /Geprüft von api\.example\.com/);
	assert.match(de, /nicht, wem das Konto rechtlich gehört/);
	assert.match(de, /ed25519:11111111111111111111111111111111/);
	assert.ok(de.replace(/ /g, '').includes(HASH), 'the challenge hash in full');
	const en = (await textOf(await statementPdf(statement(shown, 'en')))).replace(/\s+/g, ' ');
	assert.match(en, /Shown on/);
	assert.match(en, /signature \(NEP-413\)/);
	assert.match(en, /not who owns the account in law/);
});

test('a control that is neither is refused before anything is drawn', () => {
	assert.throws(() => statement({ shown: 'yes' }), /control/);
	assert.throws(() => statement({ ...shown, challengeHash: 'abc' }), /challengeHash/);
	assert.throws(() => statement({ ...shown, at: 'soon' }), /control\.at/);
	assert.throws(() => statement({ ...shown, publicKey: '' }), /publicKey/);
	assert.throws(() => statement({ ...shown, proof: 'x'.repeat(MAX_CONTROL_PROOF + 1) }), /proof/);
});
