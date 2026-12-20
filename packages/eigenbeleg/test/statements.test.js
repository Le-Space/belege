// SPDX-License-Identifier: AGPL-3.0-or-later
// Aleph credits as a Verbrauchsauszug, and the statement layout Belege draws
// its statement Eigenbelege with. All made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractText, getDocumentProxy } from 'unpdf';
import { pdfaStructure } from '@le-space/pdf/testing/pdfa-structure';

import {
	FILECOIN_PAY,
	createFilecoinPayClient,
	filecoinPayEntries
} from '@le-space/chains/filecoin-pay';
import { filecoinPayFetch } from '@le-space/chains/testing/filecoin-pay';

import {
	ALEPH_NOTE,
	FILECOIN_PAY_USAGE_NOTE,
	USAGE_NOTE,
	fixedRates,
	valueEntries,
	buildStatement,
	eigenbelegCsv,
	eigenbelegPdf,
	buildDocument,
	monthly,
	statementPdf
} from '../src/index.js';
import { alephEntries, alephPurchaseEntries, payer, sheet } from './support/samples.js';

/** @param {Uint8Array} bytes */
const pages = async (bytes) =>
	/** @type {string[]} */ ((await extractText(await getDocumentProxy(bytes.slice()))).text);

test('Aleph credits: a Verbrauchsauszug, valued at the purchase price and the day’s USD rate', async () => {
	const entries = await alephEntries();
	const [, storage] = entries;
	// 200 credits × 0.000002 USD × 0.8 EUR/USD.
	assert.deepEqual(storage.eur, {
		value: '-0.00032',
		rate: '0.0000016',
		source: 'Aleph Kaufpreis 0.000002 USD je Credit × fester Testkurs (USD)'
	});
	const st = buildStatement({
		payer,
		account: entries[0].account,
		chain: 'aleph',
		network: 'mainnet',
		period: { from: '2026-08-01', to: '2026-08-31' },
		entries,
		opening: { 'ALEPH-CREDIT': '2000000' },
		closing: { 'ALEPH-CREDIT': '2997800' },
		method: 'derived',
		number: 'VA-2026-08-01',
		issuedAt: '2026-09-01T08:00:00.000Z'
	});
	assert.equal(st.title, 'Verbrauchsauszug');
	assert.equal(st.note, USAGE_NOTE);
	const [s] = st.sections;
	assert.equal(s.closing, '2997800');
	assert.deepEqual(
		s.rows.map((r) => [r.hashLabel, r.usage]),
		[
			['Tx', false],
			['Ressource', true],
			['Ressource', true]
		]
	);
	assert.equal(s.eurUsage, '0.00352');
	const text = (await pages(await statementPdf(st))).join('\n').replace(/\s+/g, ' ');
	for (const expected of [
		'Verbrauchsauszug',
		'Auszug-Nr. VA-2026-08-01',
		'Aleph Cloud (Credits) (mainnet)',
		'davon Verbrauch (Aufwand) 0,00 €',
		'Daten: Aleph-API (api2.aleph.im)',
		'Seite 1 von 1'
	])
		assert.ok(text.includes(expected), expected);
	// Usage is not a payment to put on an Eigenbeleg: it stands in the Verbrauchsauszug.
	const doc = buildDocument({
		payer: { ...payer, addresses: [entries[0].account] },
		chain: 'aleph',
		network: 'mainnet',
		period: { from: '2026-08-01', to: '2026-08-31' },
		entries
	});
	assert.equal(doc.positions.length, 0);
	assert.match(eigenbelegCsv(doc), /Verbrauch aus Guthaben: steht im Verbrauchsauszug/);
});

test('Aleph: a purchase of credits is credits in on the statement; its payment has an Eigenbeleg of its own (#23)', async () => {
	const entries = await alephPurchaseEntries();
	const args = {
		payer,
		account: entries[0].account,
		chain: 'aleph',
		network: 'mainnet',
		period: { from: '2026-08-01', to: '2026-08-31' }
	};
	const st = buildStatement({
		...args,
		entries,
		opening: { 'ALEPH-CREDIT': '2000000' },
		closing: { 'ALEPH-CREDIT': '3547800' },
		method: 'derived',
		number: 'VA-2026-08-01',
		issuedAt: '2026-09-01T08:00:00.000Z'
	});
	// The USD side of the purchase is not on the Verbrauchsauszug: no USD section, no unlisted movement.
	assert.deepEqual(
		st.sections.map((s) => s.asset),
		['ALEPH-CREDIT']
	);
	assert.equal(st.unlisted, 0);
	const [s] = st.sections;
	assert.equal(s.closing, '3547800');
	assert.deepEqual(
		s.rows.map((r) => [r.text, r.purchase, r.label]),
		[
			['Überweisung (Eingang)', true, 'Aleph Cloud (Kauf mit ALEPH auf ETH)'],
			['Verbrauch (aus Guthaben abgerechnet)', false, 'Aleph Cloud (storage)'],
			['Verbrauch (aus Guthaben abgerechnet)', false, 'Aleph Cloud (wolkenfabrik-web)'],
			['Überweisung (Eingang)', true, 'Aleph Cloud (Kauf mit ALEPH auf BASE)'],
			['Überweisung (Eingang)', false, '']
		]
	);
	// The month in sums (#24): per resource, in all, bought (both purchases), in; the transfer in has no rate.
	const m = s.monthly;
	assert.deepEqual(
		m.usage.map((l) => [l.label, l.amount, l.eur, l.rows]),
		[
			['Verbrauch Speicher (storage)', '200', '0.00032', 1],
			['Verbrauch wolkenfabrik-web', '2000', '0.0032', 1]
		]
	);
	assert.deepEqual(m.usageTotal, {
		label: 'Verbrauch gesamt (Aufwand)',
		amount: '2200',
		eur: '0.00352',
		rows: 2
	});
	assert.deepEqual(m.purchases, {
		label: 'Käufe von Guthaben (Vorauszahlung; Eigenbeleg je Kauf)',
		amount: '1500000',
		eur: '2.6',
		rows: 2
	});
	assert.deepEqual(
		[m.transfersIn?.amount, m.transfersIn?.eur, m.transfersIn?.rows],
		['50000', '', 1]
	);
	assert.equal(m.transfersOut, null);
	assert.equal(m.fees, null);
	assert.deepEqual(monthly([]), {
		usage: [],
		usageTotal: null,
		purchases: null,
		transfersIn: null,
		transfersOut: null,
		fees: null
	});
	const text = (await pages(await statementPdf(st))).join('\n').replace(/\s+/g, ' ');
	for (const expected of [
		'Monatsübersicht',
		'Verbrauch Speicher (storage) 200 0,0003',
		'Verbrauch wolkenfabrik-web 2.000 0,0032',
		'Verbrauch gesamt (Aufwand) 2.200 0,0035',
		'Käufe von Guthaben (Vorauszahlung; Eigenbeleg je Kauf) 1.500.000 2,6000',
		'Eingänge von anderen Konten 50.000 —'
	])
		assert.ok(text.includes(expected), expected);

	// The Eigenbeleg of the payment: a swap, included by the payer, called a purchase of a balance.
	const doc = buildDocument({
		...args,
		payer: { ...payer, addresses: [entries[0].account] },
		entries,
		includeKinds: ['swap'],
		layout: 'single',
		number: 'EB-2026-001',
		issuedAt: '2026-09-01T08:00:00.000Z'
	});
	assert.equal(doc.positions.length, 1);
	assert.equal(doc.positions[0].what, 'Kauf von Guthaben (Credits)');
	assert.equal(doc.note, ALEPH_NOTE);
	assert.deepEqual(doc.totals, { quantities: { USD: '1.25' }, eur: '1', eurExact: '1' });
	assert.deepEqual(
		doc.sources,
		['EZB-Referenzkurs USD/EUR'],
		'the day and its » vom« are stripped'
	);
	const [t] = doc.transactions;
	assert.deepEqual(
		t.movements.map((mv) => [mv.what, mv.onIt, mv.why]),
		[
			['Überweisung', false, 'Eingang, keine Zahlung'],
			['Kauf von Guthaben (Credits)', true, '']
		],
		'both sides of the transaction, the credits bought as the incoming movement'
	);
	const csv = eigenbelegCsv(doc);
	assert.match(
		csv,
		/;Kauf von Guthaben \(Credits\);Ausgang;Aleph Cloud \(Kauf von 500000 Credits mit ALEPH auf BASE\) \(aleph\);USD;native;-1,25;0,8;-1;EZB-Referenzkurs USD\/EUR vom 2026-08-10;/
	);
	assert.match(
		csv,
		/;Verbrauch \(aus Guthaben abgerechnet\);Ausgang;.*;nein;Verbrauch aus Guthaben: steht im Verbrauchsauszug/
	);
	const eb = (await pages(await eigenbelegPdf(doc))).join('\n').replace(/\s+/g, ' ');
	for (const expected of [
		'Eigenbeleg für eine Zahlung auf Aleph Cloud (Credits) (mainnet) am 10.08.2026',
		'Aleph Cloud (Credits): Kauf von Guthaben per Token-Zahlung an das Netzwerk, ohne Rechnung',
		'Aleph-Cloud-Guthaben (Credits) wird per Token-Zahlung an das Aleph-Netzwerk gekauft; Aleph stellt dafür keine Rechnung aus.',
		'Kauf von Guthaben (Credits) an Aleph Cloud (Kauf von 500000 Credits mit ALEPH auf BASE)',
		'Daten: Aleph-API (api2.aleph.im)',
		'EZB-Referenzkurs USD/EUR'
	])
		assert.ok(eb.includes(expected), expected);
	assert.doesNotMatch(eb, /Peer-to-Peer-Netzwerk/);
	assert.doesNotMatch(eb, /EZB-Referenzkurs USD\/EUR vom/);
});

test('the statement layout: head, fields, a table whose header repeats, page numbers, PDF/A', async () => {
	const bytes = await sheet();
	const text = await pages(bytes);
	assert.ok(text.length > 1, 'more than one page');
	const first = text[0].replace(/\s+/g, ' ');
	for (const expected of [
		'Eigenbeleg',
		'Nr. EB-2026-003',
		'Aussteller',
		'Wolkenfabrik Hosting GmbH',
		'Erstellt am 01.09.2026, 08:00 UTC',
		'Übernachtungspauschalen',
		'Москва',
		`EB-2026-003 · Seite 1 von ${text.length}`,
		'Erstellt mit Belege'
	])
		assert.ok(first.includes(expected), expected);
	const second = text[1].replace(/\s+/g, ' ');
	assert.ok(second.includes('EB-2026-003 · Aleph-Verbrauch 2026-08 (Fortsetzung)'));
	assert.ok(second.includes('Tag (UTC) Ressource Credits Item-Hash'), 'the header again');
	assert.ok(text.at(-1)?.includes('Ort, Datum, Unterschrift'));
	const s = pdfaStructure(bytes);
	assert.deepEqual(s.pdfaid, { part: '2', conformance: 'B' });
	assert.equal(s.xmp.creator, 'Wolkenfabrik Hosting GmbH', 'the issuer from the head');
	assert.equal(s.xmp.title, 'Eigenbeleg EB-2026-003 – Aleph-Verbrauch 2026-08');
	assert.deepEqual(await sheet(), bytes);
});

test('Filecoin Pay: a Verbrauchsauszug of the balance in the contract, each settlement a row, by rail in sums', async () => {
	const PAYER = `0x${'1a'.repeat(20)}`;
	const PROVIDER = `0x${'a1'.repeat(20)}`;
	const USDFC = FILECOIN_PAY.token.contract;
	const WARM = Object.keys(FILECOIN_PAY.services)[0];
	const client = createFilecoinPayClient({
		fetch: filecoinPayFetch({
			contract: FILECOIN_PAY.contract,
			token: USDFC,
			funds: { [PAYER]: '7.3' },
			events: [
				{ at: '2026-07-01T10:00:00Z', deposit: '10', token: USDFC, from: PAYER, to: PAYER },
				{
					at: '2026-07-01T10:05:00Z',
					rail: 7,
					payer: PAYER,
					payee: PROVIDER,
					token: USDFC,
					operator: WARM
				},
				{
					at: '2026-08-03T09:00:00Z',
					settled: '1.2',
					railId: 7,
					toPayee: '1.19',
					commission: '0',
					fee: '0.01',
					upTo: '2026-08-03T00:00:00Z'
				},
				{ at: '2026-08-22T12:00:00Z', oneTime: '0.5', railId: 7 },
				{ at: '2026-08-28T12:00:00Z', withdraw: '1', token: USDFC, from: PAYER, to: PAYER }
			]
		}),
		sleep: async () => {},
		pauseMs: 0,
		now: () => new Date('2026-09-10T00:00:00Z')
	});
	const month = await client.statement({ address: PAYER, month: '2026-08' });
	// Priced as a dollar stablecoin: 0.9 EUR per USDC on every day.
	const entries = await valueEntries(filecoinPayEntries(month), fixedRates({ USDC: '0.9' }));
	const st = buildStatement({
		payer,
		account: PAYER,
		chain: 'filecoin-pay',
		network: 'mainnet',
		period: { from: '2026-08-01', to: '2026-08-31' },
		entries,
		opening: { USDFC: month.opening },
		closing: { USDFC: month.closing },
		method: 'derived',
		number: 'VA-2026-08-01',
		issuedAt: '2026-09-10T08:00:00.000Z'
	});
	assert.equal(st.title, 'Verbrauchsauszug');
	assert.equal(st.note, FILECOIN_PAY_USAGE_NOTE);
	assert.equal(st.chainName, 'Filecoin Pay');
	const [s] = st.sections;
	assert.deepEqual([s.asset, s.opening, s.closing, s.difference], ['USDFC', '10', '7.3', '0']);
	assert.deepEqual(
		s.rows.map((r) => [r.usage, r.hashLabel, r.debit, r.text]),
		[
			[true, 'Tx', '1.2', 'Verbrauch (aus Guthaben abgerechnet), bezahlt bis 2026-08-03'],
			[true, 'Tx', '0.5', 'Verbrauch (aus Guthaben abgerechnet), Einmalzahlung'],
			[false, 'Tx', '1', 'Überweisung']
		]
	);
	// 1.7 USDFC × 0.9.
	assert.equal(s.eurUsage, '1.53');
	assert.deepEqual(
		[s.monthly.usage.map((l) => [l.label, l.amount, l.eur, l.rows]), s.monthly.usageTotal?.amount],
		[[['Verbrauch Filecoin Warm Storage (Rail 7)', '1.7', '1.53', 2]], '1.7']
	);
	assert.equal(s.monthly.transfersOut?.amount, '1');
	const bytes = await statementPdf(st);
	const text = (await pages(bytes)).join('\n').replace(/\s+/g, ' ');
	for (const expected of [
		'Verbrauchsauszug',
		'Auszug-Nr. VA-2026-08-01',
		'Filecoin Pay (mainnet)',
		'Monatsübersicht',
		'Verbrauch Filecoin Warm Storage (Rail 7)',
		'bezahlt bis 2026-08-03',
		'davon Verbrauch (Aufwand) 1,53 €',
		'der Zahlungsvertrag nennt nur den heutigen Stand',
		'Daten: Index von Filecoin Pay (Goldsky), Blockscout, Filfox'
	])
		assert.ok(text.includes(expected), expected);
	assert.deepEqual(pdfaStructure(bytes).pdfaid, { part: '2', conformance: 'B' });
	// A settlement is no payment to put on an Eigenbeleg: it stands in the Verbrauchsauszug.
	const doc = buildDocument({
		payer: { ...payer, addresses: [PAYER] },
		chain: 'filecoin-pay',
		network: 'mainnet',
		period: { from: '2026-08-01', to: '2026-08-31' },
		entries
	});
	assert.equal(doc.positions.length, 0);
	assert.match(eigenbelegCsv(doc), /Verbrauch aus Guthaben: steht im Verbrauchsauszug/);
});

test('Bitcoin and Doichain statements name their chain and data source; a caller may name its own', async () => {
	const base = {
		payer,
		account: 'bc1qexampleexampleexampleexampleexample0',
		network: 'mainnet',
		period: { from: '2026-08-01', to: '2026-08-31' },
		entries: [],
		method: /** @type {const} */ ('derived'),
		issuedAt: '2026-09-01T08:00:00.000Z'
	};
	const btc = buildStatement({
		...base,
		chain: 'bitcoin',
		opening: { BTC: '0.001' },
		closing: { BTC: '0.001' }
	});
	assert.equal(btc.chainName, 'Bitcoin');
	assert.equal(btc.dataSource, 'Esplora-API von mempool.space');
	const text = (await pages(await statementPdf(btc))).join('\n').replace(/\s+/g, ' ');
	assert.match(text, /Bitcoin \(mainnet\)/);
	assert.match(text, /Daten: Esplora-API von mempool\.space/);
	assert.doesNotMatch(text, /bitcoin \(mainnet\)|Daten: bitcoin/);

	const own = buildStatement({
		...base,
		chain: 'bitcoin',
		opening: { BTC: '0' },
		closing: { BTC: '0' },
		dataSource: 'Esplora-API von esplora.example.com'
	});
	assert.equal(own.dataSource, 'Esplora-API von esplora.example.com');

	const doi = buildStatement({
		...base,
		chain: 'doichain',
		opening: { DOI: '1' },
		closing: { DOI: '1' }
	});
	assert.equal(doi.chainName, 'Doichain');
	assert.equal(doi.dataSource, 'ElectrumX-Server des Doichain-Netzes');
});

test('Filecoin Pay: a month of 300 rails and 3000 bookings is drawn, telling its progress (#1178)', async () => {
	const PAYER = `0x${'1a'.repeat(20)}`;
	const USDFC = FILECOIN_PAY.token.contract;
	const WARM = Object.keys(FILECOIN_PAY.services)[0];
	const RAILS = 300;
	/** @type {object[]} */
	const events = [
		{ at: '2026-07-01T10:00:00Z', deposit: '1000', token: USDFC, from: PAYER, to: PAYER }
	];
	// Made up: 300 rails to 18 providers, two settlements and eight one-time payments on each in August.
	for (let rail = 1; rail <= RAILS; rail++) {
		events.push({
			at: '2026-07-02T10:00:00Z',
			rail,
			payer: PAYER,
			payee: `0x${(rail % 18).toString(16).padStart(40, 'a')}`,
			token: USDFC,
			operator: WARM
		});
		for (let k = 0; k < 10; k++) {
			const at = `2026-08-${String(1 + ((rail + k * 3) % 30)).padStart(2, '0')}T${String(k + 8).padStart(2, '0')}:${String(rail % 60).padStart(2, '0')}:00Z`;
			events.push(
				k < 2
					? {
							at,
							settled: '0.01',
							railId: rail,
							toPayee: '0.0099',
							commission: '0',
							fee: '0.0001',
							upTo: at
						}
					: { at, oneTime: '0.001', railId: rail }
			);
		}
	}
	const client = createFilecoinPayClient({
		fetch: filecoinPayFetch({
			contract: FILECOIN_PAY.contract,
			token: USDFC,
			funds: { [PAYER]: '992.4' },
			events
		}),
		sleep: async () => {},
		pauseMs: 0,
		now: () => new Date('2026-09-10T00:00:00Z')
	});
	const month = await client.statement({ address: PAYER, month: '2026-08' });
	const entries = await valueEntries(filecoinPayEntries(month), fixedRates({ USDC: '0.9' }));
	const st = buildStatement({
		payer,
		account: PAYER,
		chain: 'filecoin-pay',
		network: 'mainnet',
		period: { from: '2026-08-01', to: '2026-08-31' },
		entries,
		opening: { USDFC: month.opening },
		closing: { USDFC: month.closing },
		method: 'derived',
		number: 'VA-2026-08-01',
		issuedAt: '2026-09-10T08:00:00.000Z'
	});
	const [s] = st.sections;
	assert.equal(s.rows.length, RAILS * 10);
	assert.equal(s.monthly.usage.length, RAILS);
	/** @type {{ rows: number, of: number }[]} */
	const told = [];
	const started = performance.now();
	const bytes = await statementPdf(st, { onProgress: (p) => told.push(p) });
	const ms = performance.now() - started;
	assert.deepEqual(
		told.map((p) => p.rows),
		Array.from({ length: 12 }, (_, i) => (i + 1) * 250)
	);
	assert.ok(told.every((p) => p.of === RAILS * 10));
	assert.deepEqual(pdfaStructure(bytes).pdfaid, { part: '2', conformance: 'B' });
	// Shaping every line anew took about a minute here; by its words, a few seconds (a slow runner gets room).
	assert.ok(ms < 30000, `${Math.round(ms)} ms`);
});
