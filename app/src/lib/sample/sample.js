// Sample books (issue #200, step 3): made-up accounts, payments and receipts
// to try Belege with – a bank account and a second one, an exchange and a
// wallet; a receipt that matches its payment, payments still waiting for one,
// an own transfer, a bank fee, a charge with its refund, a receipt no
// payment asks for; ether bought on the exchange before any of it goes out,
// with a closing rate, so the holdings add up; a loan to the company, partly
// paid back with interest; and an employee's trip with a hotel bill.
//
// Nothing here is real: the names, numbers, IBAN endings, the address and the
// hashes are invented. Every record carries `sample: true`, which is how the
// banner knows, how "remove" finds them, and how the export refuses to mix them
// with real bookings. Dates are relative to today, in the month before, so a
// month's export can be tried at once.
//
// Two of them are settings, not records: the lender (its entry in `loans`
// says `sample: true`) and the closing rate (`holdings`, known by its reason).
//
// Removing is a soft delete, like every deletion in these books: the records
// leave every list, and stay in the append-only log; so do the sealed blocks
// of the receipts' files. What a person made from sample data – an
// Eigenbeleg, an outlay, a travel statement with its bookings – goes with it;
// a real booking or receipt that was put on a sample loan or trip stays, off it.

/* eslint-disable belege/no-german -- made-up sample data, stored in the books like real records */

import { importTransactions, upsertAccount } from '../bank/import.js';
import { valuedFields } from '../assets/valuation.js';
import { toUnits } from '../assets/quantity.js';
import { isActive } from '../matching/engine.js';
import { sha256Hex } from '../hash.js';
import { lastDay } from '../export/statement.js';
import { fiscalYearOf } from '../year/year.js';
import { balanceSheetDate } from '../holdings/settings.js';
import { addLender, keepUnknown, updateLender } from '../loans/lenders.js';
import { getSetting, patchSetting } from '../store/settings.js';
import { saveTraveller, saveTrip } from '../travel/records.js';

/** @typedef {Record<string, any>} Rec */

/** @param {Rec | null | undefined} r */
export const isSample = (r) => r?.sample === true;

/**
 * Whether the books hold sample data.
 *
 * @param {{ transactions: Rec[], receipts: Rec[], accounts: Rec[] }} books
 */
export const hasSample = (books) =>
	books.transactions.some((t) => !t.deleted && isSample(t)) ||
	books.receipts.some((r) => !r.deleted && isSample(r)) ||
	books.accounts.some((a) => !a.deleted && isSample(a));

/** The made-up wallet address and hashes: recognisably no real ones. */
const WALLET = `0x${'5a'.repeat(20)}`;
const VENDOR_WALLET = `0x${'b0'.repeat(20)}`;
const hash = (/** @type {string} */ byte) => `0x${byte.repeat(32)}`;
/** Euros per ETH, made up and round: of the day, of the purchase, at the balance-sheet date. */
const RATE = '2500.00';
const BOUGHT_AT = '2400.00';
const CLOSING_RATE = '2600.00';
/** What the lender gets a year, in percent. */
const LOAN_PERCENT = '4';

/**
 * What the sample books say, in the app's language: a person trying Belege in
 * English sees English names and purposes. Booking types (`Abschluss`,
 * `Basislastschrift`) stay: they are a German bank's codes, and the bank fee is
 * recognised by them.
 */
const WORDS = {
	de: {
		bank: 'Beispielkonto',
		savings: 'Beispiel-Tagesgeld',
		krakenAccount: 'Kraken ETH (Beispiel)',
		krakenEuro: 'Kraken EUR (Beispiel)',
		toKraken: 'Umbuchung Kraken',
		deposit: 'Einzahlung',
		trade: 'Handel',
		lender: 'Erika Mustermann',
		loan: 'Gesellschafterdarlehen',
		loanBack: 'Gesellschafterdarlehen Rückzahlung und Zinsen',
		closingReason: 'Beispielkurs, erfunden',
		traveller: 'Max Muster',
		destination: 'Musterstadt',
		tripReason: 'Besuch bei Kundin Beispiel AG',
		office2: 'Büro',
		lodging: 'Übernachtung',
		hotel: 'Hotel Beispielhof',
		fileHotel: 'beispiel-hotel-H-204.pdf',
		excerptHotel:
			'BEISPIEL – Hotel Beispielhof · Rechnung H-204 · 1 Übernachtung · netto 100,00 EUR · USt 7 % 7,00 EUR · brutto 107,00 EUR · bezahlt mit Karte',
		walletAccount: 'Wallet Ethereum ETH (Beispiel)',
		customer: 'Kundin Beispiel AG',
		invoice2026: 'Rechnung 2026-001',
		re1001: 'RE-1001 Kundennummer 4711',
		office: 'Büromaterial Muster GmbH',
		order778899: 'Bestellung 778899',
		own: 'Beispiel GmbH',
		toSavings: 'Umbuchung Tagesgeld',
		tools: 'Werkzeugladen Test',
		order5566: 'Bestellung 5566',
		refund5566: 'Rückerstattung Bestellung 5566',
		accountFee: 'Kontoführung',
		withdrawal: 'Auszahlung',
		node: 'Nodebetrieb Beispiel',
		networkFee: 'Netzwerkgebühr',
		rateOrigin: 'Beispieldaten, erfundener Kurs',
		hostingM: 'Hosting Paket M',
		fileHosting: 'beispiel-wolkenfabrik-RE-1001.pdf',
		filePower: 'beispiel-stromwerk-2026-77.pdf',
		electricity: 'Abschlag Strom Büro',
		excerptHosting:
			'BEISPIEL – Wolkenfabrik Hosting GmbH · Rechnung RE-1001 · Kundennummer 4711 · Hosting Paket M · netto 100,00 EUR · USt 19 % 19,00 EUR · brutto 119,00 EUR · wird per Lastschrift eingezogen',
		excerptPower:
			'BEISPIEL – Stromwerk Test AG · Rechnung 2026-77 · Abschlag Büro · netto 37,82 EUR · USt 19 % 7,18 EUR · brutto 45,00 EUR · zahlbar per Überweisung'
	},
	en: {
		bank: 'Sample account',
		savings: 'Sample savings',
		krakenAccount: 'Kraken ETH (sample)',
		krakenEuro: 'Kraken EUR (sample)',
		toKraken: 'Transfer to Kraken',
		deposit: 'Deposit',
		trade: 'Trade',
		lender: 'Erika Mustermann',
		loan: 'Shareholder loan',
		loanBack: 'Shareholder loan, repayment and interest',
		closingReason: 'Sample rate, made up',
		traveller: 'Max Muster',
		destination: 'Sampletown',
		tripReason: 'Visit to Sample Customer Ltd',
		office2: 'Office',
		lodging: 'Overnight stay',
		hotel: 'Sample Court Hotel',
		fileHotel: 'sample-hotel-H-204.pdf',
		excerptHotel:
			'SAMPLE – Sample Court Hotel · Invoice H-204 · 1 night · net 100.00 EUR · VAT 7 % 7.00 EUR · gross 107.00 EUR · paid by card',
		walletAccount: 'Wallet Ethereum ETH (sample)',
		customer: 'Sample Customer Ltd',
		invoice2026: 'Invoice 2026-001',
		re1001: 'RE-1001 customer no. 4711',
		office: 'Sample Office Supplies Ltd',
		order778899: 'Order 778899',
		own: 'Sample Ltd',
		toSavings: 'Transfer to savings',
		tools: 'Test Tool Shop',
		order5566: 'Order 5566',
		refund5566: 'Refund order 5566',
		accountFee: 'Account fee',
		withdrawal: 'Withdrawal',
		node: 'Sample Node Operations',
		networkFee: 'Network fee',
		rateOrigin: 'Sample data, a made-up rate',
		hostingM: 'Hosting package M',
		fileHosting: 'sample-wolkenfabrik-RE-1001.pdf',
		filePower: 'sample-stromwerk-2026-77.pdf',
		electricity: 'Electricity instalment, office',
		excerptHosting:
			'SAMPLE – Wolkenfabrik Hosting GmbH · Invoice RE-1001 · Customer no. 4711 · Hosting package M · net 100.00 EUR · VAT 19 % 19.00 EUR · gross 119.00 EUR · collected by direct debit',
		excerptPower:
			'SAMPLE – Stromwerk Test AG · Invoice 2026-77 · Instalment office · net 37.82 EUR · VAT 19 % 7.18 EUR · gross 45.00 EUR · payable by bank transfer'
	}
};

/**
 * The sample books, as the imports would bring them.
 *
 * @param {string} today YYYY-MM-DD
 * @param {string} [lang] the app's language: `en` for English, German otherwise
 * @returns {{
 *   accounts: { input: Rec, ledgerAccount: string, fingerprintAccount: string, balance?: string, incoming: Rec[] }[],
 *   receipts: Rec[],
 *   month: string,
 *   lender: { name: string, percent: string, from: string, loans: Record<string, { interestCents?: number }> },
 *   closing: { asset: string, rate: string, reason: string },
 *   travel: { traveller: Rec, trip: Rec }
 * }} `balance`: what a crypto account holds at the month's end, as its source would report it;
 *   `lender.loans`: the bookings that are the loan's, by source id; a receipt's `onTrip` puts it on the trip
 */
export function sampleBooks(today, lang = 'de') {
	const w = lang === 'en' ? WORDS.en : WORDS.de;
	// The month before today's, so its export can be tried.
	const [y, m] = today.split('-').map(Number);
	const month = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
	const day = (/** @type {number} */ d) => `${month}-${String(d).padStart(2, '0')}`;
	/** @param {string} eth @param {number} d @param {string} [rate] */
	const crypto = (eth, d, rate = RATE) => {
		const { amountCents, asset, quantity, decimals, valuation } = valuedFields({
			asset: 'ETH',
			units: toUnits(eth, 18),
			rate: { rate, source: 'manual', at: `${day(d)}T12:00:00Z` }
		});
		const origin = /** @type {const} */ ({ from: 'other', note: w.rateOrigin });
		return {
			amountCents,
			crypto: { asset, quantity, decimals, valuation: { ...valuation, origin } }
		};
	};

	return {
		month,
		lender: {
			name: w.lender,
			percent: LOAN_PERCENT,
			from: day(1),
			loans: { 'sample-12': {}, 'sample-13': { interestCents: 25_00 } }
		},
		closing: { asset: 'ETH', rate: CLOSING_RATE, reason: w.closingReason },
		travel: {
			traveller: { role: 'employee', name: w.traveller, clearingAccount: '1740' },
			trip: {
				destination: w.destination,
				reason: w.tripReason,
				start: `${day(17)}T08:00`,
				end: `${day(18)}T19:00`,
				country: 'DE',
				overnight: true,
				mileage: [
					{
						date: day(17),
						from: w.office2,
						to: w.destination,
						km: 120,
						roundTrip: true,
						vehicle: 'own',
						type: 'car'
					}
				]
			}
		},
		accounts: [
			{
				input: {
					source: 'camt',
					sourceAccountId: 'sample-bank-1',
					ibanLast4: '0000',
					name: w.bank,
					currency: 'EUR'
				},
				ledgerAccount: '1200',
				fingerprintAccount: 'sample-bank-1',
				incoming: [
					{
						sourceId: 'sample-1',
						date: day(3),
						amountCents: 2380_00,
						counterpartyName: w.customer,
						counterpartyIban: 'DE00000000000000001111',
						purpose: w.invoice2026
					},
					{
						sourceId: 'sample-2',
						date: day(5),
						amountCents: -119_00,
						counterpartyName: 'Wolkenfabrik Hosting GmbH',
						counterpartyIban: 'DE00000000000000002222',
						purpose: w.re1001,
						bookingType: 'Basislastschrift'
					},
					{
						sourceId: 'sample-3',
						date: day(8),
						amountCents: -59_50,
						counterpartyName: w.office,
						counterpartyIban: 'DE00000000000000003333',
						purpose: w.order778899
					},
					{
						sourceId: 'sample-4',
						date: day(10),
						amountCents: -500_00,
						counterpartyName: w.own,
						counterpartyIban: 'DE00000000000000000001',
						purpose: w.toSavings
					},
					{
						sourceId: 'sample-5',
						date: day(12),
						amountCents: -80_00,
						counterpartyName: w.tools,
						counterpartyIban: 'DE00000000000000004444',
						purpose: w.order5566
					},
					{
						sourceId: 'sample-6',
						date: day(16),
						amountCents: 80_00,
						counterpartyName: w.tools,
						counterpartyIban: 'DE00000000000000004444',
						purpose: w.refund5566
					},
					{
						sourceId: 'sample-7',
						date: day(28),
						amountCents: -4_90,
						counterpartyName: '',
						purpose: w.accountFee,
						bookingType: 'Abschluss'
					},
					{
						sourceId: 'sample-12',
						date: day(2),
						amountCents: 10_000_00,
						counterpartyName: w.lender,
						counterpartyIban: 'DE00000000000000005555',
						purpose: w.loan
					},
					{
						sourceId: 'sample-13',
						date: day(26),
						amountCents: -1025_00,
						counterpartyName: w.lender,
						counterpartyIban: 'DE00000000000000005555',
						purpose: w.loanBack
					},
					{
						sourceId: 'sample-14',
						date: day(14),
						amountCents: -600_00,
						counterpartyName: 'Kraken',
						counterpartyIban: 'DE00000000000000006666',
						purpose: w.toKraken
					}
				]
			},
			{
				input: {
					source: 'camt',
					sourceAccountId: 'sample-bank-2',
					ibanLast4: '0001',
					name: w.savings,
					currency: 'EUR'
				},
				ledgerAccount: '1210',
				fingerprintAccount: 'sample-bank-2',
				incoming: [
					{
						sourceId: 'sample-8',
						date: day(10),
						amountCents: 500_00,
						counterpartyName: w.own,
						counterpartyIban: 'DE00000000000000000000',
						purpose: w.toSavings
					}
				]
			},
			{
				input: {
					source: 'kraken',
					sourceAccountId: 'sample:EUR',
					ibanLast4: '',
					name: w.krakenEuro,
					currency: 'EUR',
					kind: 'exchange',
					asset: 'EUR',
					decimals: 4
				},
				ledgerAccount: '1240',
				fingerprintAccount: 'kraken:sample:EUR',
				incoming: [
					{
						sourceId: 'sample-15',
						date: day(14),
						amountCents: 600_00,
						counterpartyName: 'Kraken',
						purpose: w.deposit,
						movement: 'transfer',
						txRef: 'SAMPLE-DEPOSIT'
					},
					{
						sourceId: 'sample-16',
						date: day(15),
						amountCents: -600_00,
						counterpartyName: 'Kraken',
						purpose: w.trade,
						movement: 'trade',
						txRef: 'SAMPLE-TRADE'
					}
				]
			},
			{
				input: {
					source: 'kraken',
					sourceAccountId: 'sample:ETH',
					ibanLast4: '',
					name: w.krakenAccount,
					currency: 'EUR',
					kind: 'exchange',
					asset: 'ETH',
					decimals: 18
				},
				ledgerAccount: '1220',
				fingerprintAccount: 'kraken:sample:ETH',
				balance: '0.15',
				incoming: [
					{
						sourceId: 'sample-17',
						date: day(15),
						counterpartyName: 'Kraken',
						purpose: w.trade,
						movement: 'trade',
						txRef: 'SAMPLE-TRADE',
						// By hand like the others: so the books' own rate goes on for later days (value-chart.js).
						...crypto('0.25', 15, BOUGHT_AT)
					},
					{
						sourceId: 'sample-9',
						date: day(18),
						counterpartyName: 'Kraken',
						purpose: w.withdrawal,
						movement: 'transfer',
						txRef: 'SAMPLE-WITHDRAWAL',
						chainTxRef: hash('a1'),
						...crypto('-0.1', 18)
					}
				]
			},
			{
				input: {
					source: 'ethereum',
					sourceAccountId: `sample:ETH:${WALLET}`,
					ibanLast4: '',
					name: w.walletAccount,
					currency: 'EUR',
					kind: 'wallet',
					asset: 'ETH',
					decimals: 18
				},
				ledgerAccount: '1230',
				fingerprintAccount: `ethereum:sample:${WALLET}`,
				balance: '0.0795',
				incoming: [
					{
						sourceId: 'sample-10',
						date: day(18),
						counterpartyName: 'Kraken',
						purpose: `Tx ${hash('a1').slice(0, 10)}…`,
						movement: 'transfer',
						txRef: hash('a1'),
						...crypto('0.1', 18)
					},
					{
						sourceId: 'sample-11',
						date: day(20),
						counterpartyName: w.node,
						counterpartyAddress: VENDOR_WALLET,
						purpose: `Tx ${hash('b2').slice(0, 10)}…`,
						movement: 'transfer',
						txRef: hash('b2'),
						...crypto('-0.02', 20)
					},
					{
						sourceId: 'sample-11:fee',
						date: day(20),
						counterpartyName: '',
						purpose: `${w.networkFee} · Tx ${hash('b2').slice(0, 10)}…`,
						movement: 'fee',
						txRef: hash('b2'),
						...crypto('-0.0005', 20)
					}
				]
			}
		],
		receipts: [
			{
				source: 'upload',
				fileName: w.fileHosting,
				status: 'ausgelesen',
				vendor: 'Wolkenfabrik Hosting GmbH',
				amountCents: 119_00,
				currency: 'EUR',
				documentDate: day(2),
				invoiceNumber: 'RE-1001',
				excerpt: w.excerptHosting,
				extraction: {
					document_type: 'invoice',
					vendor: 'Wolkenfabrik Hosting GmbH',
					vendor_vat_id: 'DE000000000',
					invoice_number: 'RE-1001',
					customer_number: '4711',
					invoice_date: day(2),
					currency: 'EUR',
					net: 100,
					vat: [{ rate: 19, amount: 19 }],
					gross: 119,
					payment: 'direct_debit',
					reverse_charge: false,
					summary: w.hostingM
				}
			},
			{
				source: 'upload',
				fileName: w.filePower,
				status: 'ausgelesen',
				vendor: 'Stromwerk Test AG',
				amountCents: 45_00,
				currency: 'EUR',
				documentDate: day(22),
				invoiceNumber: '2026-77',
				excerpt: w.excerptPower,
				extraction: {
					document_type: 'invoice',
					vendor: 'Stromwerk Test AG',
					vendor_vat_id: 'DE000000001',
					invoice_number: '2026-77',
					customer_number: null,
					invoice_date: day(22),
					currency: 'EUR',
					net: 37.82,
					vat: [{ rate: 19, amount: 7.18 }],
					gross: 45,
					payment: 'bank_transfer',
					reverse_charge: false,
					summary: w.electricity
				}
			},
			{
				source: 'upload',
				fileName: w.fileHotel,
				status: 'ausgelesen',
				vendor: w.hotel,
				amountCents: 107_00,
				currency: 'EUR',
				documentDate: day(18),
				invoiceNumber: 'H-204',
				excerpt: w.excerptHotel,
				onTrip: true,
				extraction: {
					document_type: 'invoice',
					vendor: w.hotel,
					vendor_vat_id: 'DE000000002',
					invoice_number: 'H-204',
					customer_number: null,
					invoice_date: day(18),
					currency: 'EUR',
					net: 100,
					vat: [{ rate: 7, amount: 7 }],
					gross: 107,
					payment: 'card',
					reverse_charge: false,
					summary: w.lodging
				}
			}
		]
	};
}

/** The reasons a sample closing rate is known by, in both languages. */
const CLOSING_REASONS = new Set([WORDS.de.closingReason, WORDS.en.closingReason]);

/**
 * The sample's lender set up, with a rate of their own; one of that name a
 * person set up stays as it is, and the sample's loan is left out.
 *
 * @param {any} store
 * @param {ReturnType<typeof sampleBooks>['lender']} lender
 * @returns {Promise<string | null>} the lender's id
 */
async function addSampleLender(store, lender) {
	/** @type {string | null} */
	let id = null;
	await patchSetting(store.settings, 'loans', (stored) => {
		const { settings, lender: record } = addLender(stored, lender.name);
		if (!record) return undefined;
		const known = (stored?.lenders ?? []).find((/** @type {Rec} */ l) => l.id === record.id);
		if (known) {
			if (isSample(known)) id = record.id;
			return undefined;
		}
		id = record.id;
		const next = updateLender(settings, record.id, {
			rates: [{ from: lender.from, percent: lender.percent }]
		});
		const written = keepUnknown(stored, /** @type {any} */ (next));
		return {
			...written,
			lenders: written.lenders.map((/** @type {Rec} */ l) =>
				l.id === record.id ? { ...l, sample: true } : l
			)
		};
	});
	return id;
}

/**
 * The made-up closing rate at the end of the fiscal years the sample and
 * today lie in, where none was set by hand.
 *
 * @param {any} store
 * @param {ReturnType<typeof sampleBooks>['closing']} closing
 * @param {string[]} days
 */
async function addSampleRates(store, { asset, rate, reason }, days) {
	const start = Number((await getSetting(store.settings, 'datev'))?.fiscalYearStartMonth) || 1;
	const dates = new Set(days.map((d) => balanceSheetDate(Number(fiscalYearOf(d, start)), start)));
	await patchSetting(store.settings, 'holdings', (stored) => {
		const rates = { ...(stored?.manualRates ?? {}) };
		for (const date of dates)
			rates[date] = { ...rates[date], [asset]: rates[date]?.[asset] ?? { rate, reason } };
		return { ...(stored ?? {}), manualRates: rates };
	});
}

/** The traveller and the trip, once. @param {any} store @param {{ traveller: Rec, trip: Rec }} travel */
async function addSampleTrip(store, travel) {
	const [there] = await store.travel.list({
		where: (/** @type {Rec} */ r) => r.kind === 'trip' && isSample(r)
	});
	if (there) return String(there.id);
	const { traveller } = await saveTraveller(store, travel.traveller);
	await store.travel.put({ ...traveller, sample: true });
	const { trip } = await saveTrip(store, { ...travel.trip, travellerId: traveller.id });
	await store.travel.put({ ...trip, sample: true });
	return String(trip.id);
}

/**
 * Write the sample books through the imports' own path, each record marked.
 *
 * @param {{ accounts: any, transactions: any, receipts: any, events: any, settings: any, travel: any }} store
 * @param {string} today YYYY-MM-DD
 * @param {string} [lang] the app's language (`sampleBooks`)
 * @param {{ put: (bytes: Uint8Array) => Promise<string> } | null} [blobs] where the receipts' files
 *   go, sealed (receipts/blob-store.js); without it the receipts have none
 * @returns {Promise<{ accounts: number, transactions: number, receipts: number }>}
 */
export async function addSample(store, today, lang = 'de', blobs = null) {
	const books = sampleBooks(today, lang);
	const lenderId = await addSampleLender(store, books.lender);
	let transactions = 0;
	for (const a of books.accounts) {
		const record = await upsertAccount(store.accounts, /** @type {any} */ (a.input));
		await store.accounts.put({
			...record,
			ledgerAccount: a.ledgerAccount,
			...(a.balance ? { balance: a.balance, balanceOn: lastDay(books.month) } : {}),
			sample: true
		});
		await importTransactions({
			transactions: store.transactions,
			events: store.events,
			account: {
				id: record.id,
				source: a.input.source,
				fingerprintAccount: a.fingerprintAccount
			},
			incoming: /** @type {any[]} */ (a.incoming)
		});
		const written = await store.transactions.list({
			where: (/** @type {Rec} */ t) => t.accountId === record.id && !isSample(t)
		});
		for (const t of written) {
			const loan = lenderId ? books.lender.loans[String(t.sourceId)] : null;
			await store.transactions.put({
				...t,
				...(loan ? { loan: { lenderId, at: new Date().toISOString(), ...loan } } : {}),
				sample: true
			});
		}
		transactions += written.length;
	}
	await addSampleRates(store, books.closing, [`${books.month}-01`, today]);
	const tripId = await addSampleTrip(store, books.travel);
	const there = new Set(
		(await store.receipts.list({ where: isSample })).map((/** @type {Rec} */ r) => r.invoiceNumber)
	);
	let receipts = 0;
	for (const { onTrip, ...r } of books.receipts) {
		if (there.has(r.invoiceNumber)) continue;
		await store.receipts.put({
			...r,
			...(blobs ? await sampleFile(blobs, r, lang) : {}),
			...(onTrip ? { travel: { tripId, paidBy: 'private' } } : {}),
			sample: true
		});
		receipts++;
	}
	return { accounts: books.accounts.length, transactions, receipts };
}

/**
 * A sample receipt's PDF, drawn and stored sealed.
 *
 * @param {{ put: (bytes: Uint8Array) => Promise<string> }} blobs
 * @param {Rec} receipt
 * @param {string} lang
 */
async function sampleFile(blobs, receipt, lang) {
	const { sampleReceiptPdf } = await import('./receipt-pdf.js');
	const bytes = await sampleReceiptPdf(receipt, lang);
	return {
		fileCid: await blobs.put(bytes),
		mime: 'application/pdf',
		size: bytes.length,
		sha256: await sha256Hex(bytes)
	};
}

/**
 * Take the sample books out again: every marked record, what was made from
 * one, and the matches and questions that point at one.
 *
 * @param {{ accounts: any, transactions: any, receipts: any, matches: any, questions: any, settings: any, travel: any }} store
 * @returns {Promise<number>} how many records were removed
 */
export async function removeSample(store) {
	/** @type {{ transactions: Rec[], receipts: Rec[], accounts: Rec[], travel: Rec[] }} */
	const all = {
		transactions: await store.transactions.list(),
		receipts: await store.receipts.list(),
		accounts: await store.accounts.list(),
		travel: await store.travel.list()
	};
	/** @type {Set<string>} */
	const ids = new Set();
	const gone = (/** @type {unknown} */ id) => ids.has(String(id ?? ''));
	for (const list of Object.values(all))
		for (const r of list) if (isSample(r)) ids.add(String(r.id));
	// A traveller with a trip or a statement of a person's own stays, as theirs.
	for (const who of all.travel.filter((r) => r.kind === 'traveller' && gone(r.id))) {
		const used = all.travel.some(
			(r) => r.kind === 'trip' && r.travellerId === who.id && !gone(r.id)
		);
		if (used) ids.delete(String(who.id));
	}
	// What was made from sample data, in the order it is made: a statement of the
	// traveller's, its receipt, an Eigenbeleg; then the bookings of these.
	for (const r of all.travel)
		if (r.kind === 'statement' && gone(r.travellerId)) {
			ids.add(String(r.id));
			if (r.receiptId) ids.add(String(r.receiptId));
		}
	for (const r of all.receipts) {
		const [what, of] = String(r.sourceRef ?? '').split(':');
		if (what === 'eigenbeleg' && gone(of)) ids.add(String(r.id));
	}
	for (const t of all.transactions)
		if (gone(t.outlay?.receiptId) || gone(t.travelLine?.statementId)) ids.add(String(t.id));

	let removed = 0;
	const lenders = await removeSampleSettings(store);
	for (const t of all.transactions)
		if (!gone(t.id) && lenders.has(String(t.loan?.lenderId ?? '')))
			await store.transactions.put({ ...t, loan: null });
	for (const r of all.receipts)
		if (!gone(r.id) && gone(r.travel?.tripId)) await store.receipts.put({ ...r, travel: null });
	for (const [name, list] of Object.entries(all)) {
		for (const r of list) {
			if (gone(r.id)) {
				await store[/** @type {keyof typeof all} */ (name)].softDelete(r.id);
				removed++;
			} else if (isSample(r)) {
				await store[/** @type {keyof typeof all} */ (name)].put({ ...r, sample: false });
			}
		}
	}
	const points = (/** @type {Rec} */ r) => gone(r.receiptId) || gone(r.transactionId);
	for (const m of await store.matches.list({ where: points })) {
		if (isActive(m)) await store.matches.put({ ...m, state: 'rejected' });
		await store.matches.softDelete(m.id);
	}
	for (const q of await store.questions.list({ where: points })) {
		await store.questions.softDelete(q.id);
	}
	return removed;
}

/**
 * The sample's lender and closing rates out of the settings; everything else
 * in them stays.
 *
 * @param {{ settings: any }} store
 * @returns {Promise<Set<string>>} the ids of the lenders taken out
 */
async function removeSampleSettings(store) {
	/** @type {Set<string>} */
	const lenders = new Set();
	await patchSetting(store.settings, 'loans', (stored) => {
		const list = /** @type {Rec[]} */ (stored?.lenders ?? []);
		for (const l of list.filter(isSample)) lenders.add(String(l.id));
		if (!lenders.size) return undefined;
		return { ...stored, lenders: list.filter((l) => !isSample(l)) };
	});
	await patchSetting(store.settings, 'holdings', (stored) => {
		let found = false;
		/** @type {Record<string, Rec>} */
		const rates = {};
		for (const [date, byAsset] of Object.entries(stored?.manualRates ?? {})) {
			const kept = Object.entries(/** @type {Rec} */ (byAsset)).filter(
				([, m]) => !CLOSING_REASONS.has(m?.reason)
			);
			if (kept.length !== Object.keys(/** @type {Rec} */ (byAsset)).length) found = true;
			if (kept.length) rates[date] = Object.fromEntries(kept);
		}
		return found ? { ...stored, manualRates: rates } : undefined;
	});
	return lenders;
}
