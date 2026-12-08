// SPDX-License-Identifier: AGPL-3.0-or-later
// The Kontoauszug of a Solana wallet, from the Solana reader's entries: SOL
// and EURC each in a section of its own, the month's network fees as one
// collective line, rent for a token account a booking of its own, opening
// plus bookings is closing. All made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractText, getDocumentProxy } from 'unpdf';

import { TOKENS, statementSolana } from '@le-space/chains/solana';
import { fakeAddress, fakeSolana, solanaTx } from '@le-space/chains/testing/solana';

import { buildStatement, fixedRates, statementPdf, valueEntries } from '../src/index.js';

const payer = { name: 'Wolkenfabrik Hosting GmbH', address: 'Musterstraße 1\n12345 Beispielstadt' };
const period = { from: '2026-10-01', to: '2026-10-31' };
const OURS = fakeAddress('ours');
const CUSTOMER = fakeAddress('customer');
const SHOP = fakeAddress('shop');
const EURC = Object.keys(TOKENS.mainnet).find((m) => TOKENS.mainnet[m].symbol === 'EURC') ?? '';
const OURS_EURC = fakeAddress('ours-eurc');
const CUSTOMER_EURC = fakeAddress('customer-eurc');
const SHOP_EURC = fakeAddress('shop-eurc');
const SOL = 1_000_000_000;
const RENT = 2_039_280;

async function statement() {
	const node = fakeSolana({
		txs: [
			solanaTx({
				day: '2026-09-20',
				payer: CUSTOMER,
				sol: [
					[CUSTOMER, -SOL],
					[OURS, SOL]
				]
			}),
			solanaTx({
				day: '2026-10-01',
				payer: CUSTOMER,
				tokens: [
					{
						mint: EURC,
						account: CUSTOMER_EURC,
						owner: CUSTOMER,
						pre: 900_000_000,
						post: 780_000_000
					},
					{ mint: EURC, account: OURS_EURC, owner: OURS, pre: 0, post: 120_000_000 }
				]
			}),
			...[2, 3].map((d) =>
				solanaTx({
					day: `2026-10-0${d}`,
					payer: OURS,
					sol: [
						[OURS, -0.01 * SOL],
						[SHOP, 0.01 * SOL]
					]
				})
			),
			solanaTx({
				day: '2026-10-04',
				payer: OURS,
				sol: [
					[OURS, -RENT],
					[SHOP_EURC, RENT]
				],
				tokens: [
					{ mint: EURC, account: OURS_EURC, owner: OURS, pre: 120_000_000, post: 108_000_000 },
					{ mint: EURC, account: SHOP_EURC, owner: SHOP, pre: null, post: 12_000_000 }
				],
				instructions: [
					{
						program: 'spl-associated-token-account',
						parsed: {
							type: 'create',
							info: { source: OURS, account: SHOP_EURC, wallet: SHOP, mint: EURC }
						}
					}
				]
			})
		],
		balances: { [OURS]: SOL - 0.02 * SOL - RENT - 3 * 5000 },
		tokenAccounts: [{ owner: OURS, address: OURS_EURC, mint: EURC, amount: 108_000_000 }]
	});
	const read = await statementSolana({
		account: OURS,
		...period,
		fetch: node.fetch,
		endpoints: { rpc: node.url },
		intervalMs: 0
	});
	return buildStatement({
		payer,
		account: OURS,
		chain: 'solana',
		network: 'mainnet',
		period,
		entries: await valueEntries(read.entries, fixedRates({ SOL: '120', EURC: '1' })),
		opening: read.opening,
		closing: read.closing,
		method: read.method,
		issuedAt: '2026-11-06T10:00:00.000Z'
	});
}

test('a Solana wallet: SOL and EURC in sections of their own, the balances add up', async () => {
	const st = await statement();
	assert.equal(st.chainName, 'Solana');
	assert.equal(st.testnet, false);
	assert.deepEqual(
		st.sections.map((s) => [s.asset, s.opening, s.closing]),
		[
			['SOL', '1', '0.97794572'],
			['EURC', '0', '108']
		]
	);
	const fees = st.sections[0].rows.filter((r) => r.group);
	assert.deepEqual([fees.length, new Set(fees.map((r) => r.group)).size], [3, 1]);
	assert.equal(fees[0].group, 'NG-2026-10-SOL');
});

test('its PDF: the source named, the fees one collective line, the rent its own booking', async () => {
	const st = await statement();
	const text = /** @type {string} */ (
		(
			await extractText(await getDocumentProxy((await statementPdf(st)).slice()), {
				mergePages: true
			})
		).text
	).replace(/\s+/g, ' ');
	assert.match(text, /Solana-RPC/);
	assert.match(text, /NG-2026-10-SOL/);
	assert.match(text, /Token-Konto/);
	assert.doesNotMatch(text, /TESTNET/);
	assert.match(text, /Kurs 1(,0+)? EUR\/EURC/);
});
