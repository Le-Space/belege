// SPDX-License-Identifier: AGPL-3.0-or-later
// A decision per entry (buildDocument's `decide`, e.g. @le-space/classify's
// contract heuristic): it stands before the kinds, and its reason is on every
// line – a position's too – and on the Eigenbeleg as "why no invoice".
// Made-up wallets and contracts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractText, getDocumentProxy } from 'unpdf';

import { entry } from '@le-space/ledger';
import { fixedRates, valueEntries } from '../src/value.js';
import { buildDocument, eigenbelegCsv, eigenbelegPdf } from '../src/index.js';

const OWN = '0x00000000000000000000000000000000000000a1';
const SHOP = '0x00000000000000000000000000000000000000c1';
const PERSON = '0x00000000000000000000000000000000000000b1';
const payer = {
	name: 'Wolkenfabrik Hosting GmbH',
	address: 'Musterstraße 1\n12345 Beispielstadt',
	addresses: [OWN]
};
const base = {
	chain: 'ethereum',
	network: 'mainnet',
	account: OWN,
	height: 1,
	contract: 'native',
	asset: 'ETH',
	priceAs: 'ETH',
	decimals: 18,
	counterpartyLabel: '',
	method: '',
	memo: '',
	success: true,
	explorerUrl: 'https://example.com/tx'
};
/** @param {any} o */
const e = (o) => entry({ ...base, time: '2026-10-05T10:00:00Z', ...o });

const entries = await valueEntries(
	[
		e({
			id: 'p1',
			hash: '0xp1',
			type: 'sent',
			kind: 'transfer',
			amount: '-0.01',
			counterparty: SHOP,
			counterpartyLabel: 'Namensdienst'
		}),
		e({
			id: 'r1',
			hash: '0xp1',
			type: 'received',
			kind: 'transfer',
			amount: '0.002',
			counterparty: SHOP
		}),
		e({
			id: 'g1',
			hash: '0xp1',
			type: 'fee',
			kind: 'fee',
			amount: '-0.0001',
			counterparty: 'ethereum'
		}),
		e({
			id: 'p2',
			hash: '0xp2',
			type: 'sent',
			kind: 'transfer',
			amount: '-0.5',
			counterparty: PERSON
		}),
		e({
			id: 'p3',
			hash: '0xp3',
			type: 'sent',
			kind: 'transfer',
			amount: '-5',
			asset: 'ODD',
			priceAs: '',
			contract: '0x00000000000000000000000000000000000000e1',
			counterparty: SHOP
		})
	],
	fixedRates({ ETH: '3000' })
);

const REASON =
	'Verbrauch vermutet: Wert ging an einen Vertrag, nichts kam zurück; niemand stellt eine Rechnung';
/** @type {Record<string, { onIt: boolean, why: string }>} */
const verdicts = {
	p1: { onIt: true, why: REASON },
	r1: { onIt: true, why: 'Erstattung in derselben Transaktion, mit der Zahlung verrechnet' },
	p2: { onIt: false, why: 'Zahlung an ein Konto ohne Vertrag: Fremdbeleg anfordern' },
	p3: { onIt: true, why: REASON }
};
const args = {
	payer,
	chain: 'ethereum',
	network: 'mainnet',
	period: { from: '2026-10-01', to: '2026-10-31' },
	entries,
	number: 'EB-2026-001',
	issuedAt: '2026-11-06T10:00:00.000Z',
	layout: /** @type {const} */ ('single'),
	includeKinds: [],
	decide: (/** @type {any} */ x) => verdicts[x.id]
};

test('a decision stands before the kinds; the refund nets; no rate stays off; undecided entries keep the kinds’ reasons', () => {
	const doc = buildDocument(args);
	assert.deepEqual(
		doc.positions.map((p) => [p.entry.id, p.why]),
		[
			['p1', REASON],
			['r1', 'Erstattung in derselben Transaktion, mit der Zahlung verrechnet']
		]
	);
	assert.equal(doc.transactions.length, 1);
	const [t] = doc.transactions;
	assert.equal(t.why, REASON);
	// 0.01 ETH paid, 0.002 back: 0.008 × 3000.
	assert.equal(t.eurExact, '24');
	assert.equal(doc.totals.eur, '24');
	const off = Object.fromEntries(doc.excluded.map((x) => [x.entry.id, x.why]));
	assert.equal(off.p2, 'Zahlung an ein Konto ohne Vertrag: Fremdbeleg anfordern');
	assert.match(off.p3, /kein verlässlicher Kurs/);
	assert.match(off.g1, /keine Zahlung an das Netzwerk/); // the kinds' own reason: no decision for it
	// Without decide the kinds decide, as before: a transfer is off.
	const plain = buildDocument({ ...args, decide: undefined });
	assert.equal(plain.positions.length, 0);
	assert.equal(plain.transactions.length, 0);
});

test('the CSV gives the reason for every line, on the Eigenbeleg or not', () => {
	const csv = eigenbelegCsv(buildDocument(args));
	const rows = csv.split(/\r?\n/).filter((l) => /0xp\d/.test(l));
	assert.equal(rows.length, 5);
	for (const r of rows) assert.ok(r.split(';')[19]?.trim(), r);
	assert.ok(rows.some((r) => r.includes(REASON) && r.includes(';ja;')));
});

test('the Eigenbeleg names the recipient and the reason, not the "peer-to-peer network"', async () => {
	const pdf = await eigenbelegPdf(buildDocument(args));
	const { text } = await extractText(await getDocumentProxy(new Uint8Array(pdf)), {
		mergePages: true
	});
	const flat = text.replace(/\s+/g, ' ');
	assert.match(flat, /Namensdienst \(0x0+c1\)/);
	assert.match(flat, /Verbrauch vermutet: Wert ging an einen Vertrag/);
	assert.doesNotMatch(flat, /Peer-to-Peer-Netzwerk/);
});
