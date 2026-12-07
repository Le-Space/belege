// SPDX-License-Identifier: AGPL-3.0-or-later
// The Kontoauszug of a Monero wallet, made from its own export: the note says
// so instead of "public chain data", the source is the export, and the
// balances are checked against the wallet's running balance (`wallet`, CLI
// export) or are the export's transfers summed (`sum`, GUI export). Every
// address, hash and amount is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractText, getDocumentProxy } from 'unpdf';
import { entry } from '@le-space/ledger';

import {
	STATEMENT_NOTE,
	STATEMENT_NOTES,
	buildStatement,
	fixedRates,
	statementPdf,
	valueEntries
} from '../src/index.js';

const payer = { name: 'Wolkenfabrik Hosting GmbH', address: 'Musterstraße 1\n12345 Beispielstadt' };
const period = { from: '2025-05-01', to: '2025-05-31' };
const OURS = `4${'A'.repeat(94)}`;
const DEST = `8${'B'.repeat(94)}`;
const HASH = 'c'.repeat(64);

/** A made-up payment out of the wallet and its fee, as @le-space/chains/monero reads them. */
const entries = () =>
	[
		{ id: `${HASH}:sent:0`, type: 'sent', kind: 'transfer', amount: '-0.7', counterparty: DEST },
		{ id: `${HASH}:fee`, type: 'fee', kind: 'fee', amount: '-0.000061', counterparty: '' }
	].map((e) =>
		entry({
			...e,
			id: `monero:${OURS}:${e.id}`,
			chain: 'monero',
			network: 'mainnet',
			account: OURS,
			hash: HASH,
			height: 3_320_000,
			time: '2025-05-01T00:00:00Z',
			asset: 'XMR',
			decimals: 12,
			memo: '',
			explorerUrl: `https://xmrchain.net/tx/${HASH}`,
			priceAs: 'XMR'
		})
	);

/** @param {'wallet' | 'sum'} method @param {string} closing */
async function statement(method, closing, language = /** @type {'de' | 'en'} */ ('de')) {
	return buildStatement({
		payer,
		account: OURS,
		chain: 'monero',
		network: 'mainnet',
		period,
		entries: await valueEntries(entries(), fixedRates({ XMR: '200' })),
		opening: { XMR: '3.7' },
		closing: { XMR: closing },
		method,
		at:
			method === 'wallet'
				? {
						opening: { height: 3_310_000, time: '2025-04-30T23:59:59.000Z' },
						closing: { height: 3_320_000, time: '2025-05-01T00:00:00.000Z' }
					}
				: null,
		issuedAt: '2025-06-02T10:00:00.000Z',
		language
	});
}

/** @param {any} st */
const pdfText = async (st) =>
	/** @type {string} */ (
		(
			await extractText(await getDocumentProxy((await statementPdf(st)).slice()), {
				mergePages: true
			})
		).text
	).replace(/\s+/g, ' ');

test('a Monero statement says it is made from the wallet’s export, not from public chain data', async () => {
	const st = await statement('wallet', '2.999939');
	assert.equal(st.chainName, 'Monero');
	assert.equal(st.note, STATEMENT_NOTES.monero);
	assert.notEqual(st.note, STATEMENT_NOTE);
	assert.match(st.dataSource, /Export der Wallet/);
	const [s] = st.sections;
	assert.deepEqual([s.asset, s.opening, s.closing, s.difference], ['XMR', '3.7', '2.999939', '0']);
	assert.match((await statement('sum', '2.999939', 'en')).note, /wallet's own export/);
});

test('the CLI export: reconciled against the wallet’s running balance, a difference shown as missing from the export', async () => {
	const ok = await pdfText(await statement('wallet', '2.999939'));
	assert.match(
		ok,
		/Abgestimmt: Der Kontostand laut Wallet \(laufender Saldo in ihrem Export\) nach dem Zeitraum \(Block 3320000/
	);
	assert.doesNotMatch(ok, /laut Chain/);
	assert.match(ok, /Export der Wallet/);
	// Made up: the wallet counts 0.05 XMR more than the rows show.
	const off = await statement('wallet', '3.049939');
	assert.equal(off.sections[0].difference, '0.05');
	assert.match(
		await pdfText(off),
		/Nicht abgestimmt: .*Differenz 0,05 XMR \(Bewegungen, die im Export fehlen\)/
	);
});

test('the GUI export: the balances are the export summed, and the statement says so', async () => {
	const text = await pdfText(await statement('sum', '2.999939'));
	assert.match(text, /Summe der Buchungen im Export der Wallet/);
	assert.doesNotMatch(text, /heutigen Kontostand|laut Chain|Abgestimmt/);
	const en = await pdfText(await statement('sum', '2.999939', 'en'));
	assert.match(en, /sum of the bookings in the wallet's export/);
});
