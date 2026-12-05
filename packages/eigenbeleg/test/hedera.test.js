// SPDX-License-Identifier: AGPL-3.0-or-later
// The Kontoauszug of a Hedera account, from the Hedera reader's entries: HBAR
// and USDC each in a section of its own, the month's network fees – a topic's
// creation and its messages among them – as one collective line, opening plus
// bookings is closing; a testnet says that its values are none. All made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractText, getDocumentProxy } from 'unpdf';

import { statementHedera } from '@le-space/chains/hedera';
import { fakeMirror, hederaTx } from '@le-space/chains/testing/hedera';

import { buildStatement, fixedRates, statementPdf, valueEntries } from '../src/index.js';

const payer = { name: 'Wolkenfabrik Hosting GmbH', address: 'Musterstraße 1\n12345 Beispielstadt' };
const period = { from: '2026-10-01', to: '2026-10-31' };
const OURS = '0.0.700001';
const CUSTOMER = '0.0.700004';
const TOPIC = '0.0.700010';
const USDC = '0.0.429274';
const HBAR = 100_000_000;

async function statement() {
	const api = fakeMirror({
		txs: [
			hederaTx({
				day: '2026-10-01',
				payer: CUSTOMER,
				transfers: [
					[CUSTOMER, -50 * HBAR],
					[OURS, 50 * HBAR]
				]
			}),
			hederaTx({
				day: '2026-10-02',
				payer: OURS,
				name: 'CONSENSUSCREATETOPIC',
				fee: 1_000_000,
				entity: TOPIC
			}),
			...[3, 4, 5].map((d) =>
				hederaTx({
					day: `2026-10-0${d}`,
					payer: OURS,
					name: 'CONSENSUSSUBMITMESSAGE',
					fee: 50_000,
					entity: TOPIC
				})
			),
			hederaTx({
				day: '2026-10-06',
				payer: CUSTOMER,
				tokens: [
					[USDC, CUSTOMER, -2_500_000],
					[USDC, OURS, 2_500_000]
				]
			})
		],
		accounts: {
			[OURS]: { hbar: 50 * HBAR - 1_150_000, tokens: { [USDC]: [2_500_000, 6] } }
		}
	});
	const read = await statementHedera({
		account: OURS,
		network: 'testnet',
		...period,
		fetch: api.fetch,
		endpoints: { api: api.url }
	});
	return buildStatement({
		payer,
		account: OURS,
		chain: 'hedera',
		network: 'testnet',
		period,
		entries: await valueEntries(read.entries, fixedRates({ HBAR: '0.2', USDC: '0.9' })),
		opening: read.opening,
		closing: read.closing,
		method: read.method,
		issuedAt: '2026-11-06T10:00:00.000Z'
	});
}

test('a Hedera account: HBAR and USDC in sections of their own, the balances add up', async () => {
	const st = await statement();
	assert.equal(st.chainName, 'Hedera');
	assert.equal(st.testnet, true);
	assert.deepEqual(
		st.sections.map((s) => [s.asset, s.opening, s.closing]),
		[
			['HBAR', '0', '49.9885'],
			['USDC', '0', '2.5']
		]
	);
	// the topic's creation and its three messages: four fees, one collective line
	const fees = st.sections[0].rows.filter((r) => r.group);
	assert.deepEqual([fees.length, new Set(fees.map((r) => r.group)).size], [4, 1]);
	assert.equal(fees[0].group, 'NG-2026-10-HBAR');
});

test('its PDF: the network fees of the month as one collective line, the source named', async () => {
	const st = await statement();
	const text = /** @type {string} */ (
		(
			await extractText(await getDocumentProxy((await statementPdf(st)).slice()), {
				mergePages: true
			})
		).text
	).replace(/\s+/g, ' ');
	assert.match(text, /Hedera/);
	assert.match(text, /Hedera Mirror Node/);
	assert.match(text, /TESTNET/);
	assert.match(text, /NG-2026-10-HBAR/);
	// a booking names its transaction by Hedera's transaction id, in full
	assert.match(text, /Tx 0\.0\.700004@\d{10}\.\d{9}/);
	assert.doesNotMatch(text, /Tx 0\.0\.7000…/);
	// and the rate its value was taken at: 0.20 EUR per HBAR, 0.90 EUR per USDC
	assert.match(text, /Kurs 0,2\d* EUR\/HBAR/);
	assert.match(text, /Kurs 0,9\d* EUR\/USDC/);
});
