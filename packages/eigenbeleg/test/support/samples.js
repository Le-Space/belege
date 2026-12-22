// SPDX-License-Identifier: AGPL-3.0-or-later
// One of each document this package draws, from made-up data (Wolkenfabrik
// Hosting GmbH, example addresses): for the browser scenario, which compares
// them byte for byte with Node, and for veraPDF in CI (scripts/pdfa-samples.js).
// Runs in Node and in a browser: no node: import.

import { entry } from '@le-space/ledger';
import { sampleJpeg, samplePng } from '@le-space/pdf/testing/sample-images';

import {
	bookingPdf,
	buildDocument,
	buildStatement,
	eigenbelegCsv,
	eigenbelegPdf,
	fixedRates,
	statementLayout,
	statementPdf,
	valueEntries
} from '../../src/index.js';
import { WALLET, XYZ, tokenEntries } from './token-entries.js';

export const payer = {
	name: 'Wolkenfabrik Hosting GmbH',
	address: 'Musterstraße 1\n12345 Beispielstadt',
	addresses: ['wolkenfabrik.testnet', 'wolkenfabrik-ops.testnet']
};
const base = {
	chain: 'near',
	network: 'testnet',
	account: 'wolkenfabrik.testnet',
	height: 1,
	contract: 'native',
	asset: 'NEAR',
	priceAs: 'NEAR',
	decimals: 24,
	counterpartyLabel: '',
	method: '',
	memo: '',
	success: true,
	explorerUrl: 'https://testnet.nearblocks.io/txns/X'
};
/** @param {Record<string, any>} over */
const e = (over) => entry({ ...base, hash: over.id, time: '2026-10-05T10:00:00Z', ...over });

/**
 * Made-up rates in another currency, named the way a caller names both legs:
 * the euro rate, and the official rate into the currency.
 *
 * @param {string} currency
 * @param {Record<string, string>} table asset → rate in the currency
 * @param {string} second the second leg's name, before its day
 * @returns {import('../../src/value.js').Rates}
 */
export const crossRates = (currency, table, second) => ({
	async rateFor(asset, date) {
		return table[asset]
			? {
					rate: table[asset],
					source:
						asset === 'USD'
							? `EZB-Referenzkurs USD/EUR vom ${date} × ${second} vom ${date}`
							: `CoinGecko, Kurs ${date} 00:00 UTC × ${second} vom ${date}`,
					date,
					currency
				}
			: null;
	}
});

/** @param {import('../../src/value.js').Rates} [rates] @param {string} [currency] */
export async function nearEntries(rates = fixedRates({ NEAR: '3.8' }), currency) {
	return valueEntries(
		[
			e({
				id: 'fee1',
				type: 'fee',
				kind: 'fee',
				amount: '-0.000446365125',
				counterparty: 'near',
				counterpartyLabel: 'NEAR-Netzwerk'
			}),
			e({
				id: 'sto1',
				type: 'sent',
				kind: 'storage',
				amount: '-0.00125',
				counterparty: 'usdc.fakes.testnet'
			}),
			e({
				id: 'pay1',
				type: 'sent',
				kind: 'transfer',
				amount: '-2',
				counterparty: 'stromwerk.testnet'
			}),
			e({
				id: 'in1',
				type: 'received',
				kind: 'transfer',
				amount: '5',
				counterparty: 'stromwerk.testnet'
			})
		],
		rates,
		{ currency }
	);
}

const ACCOUNT = `0x${'a1'.repeat(20)}`;
/** A month of made-up Aleph credits: a purchase, storage and an instance, valued at 0.8 EUR per USD. */
/** @param {import('../../src/value.js').Rates} [rates] @param {string} [currency] */
export async function alephEntries(rates = fixedRates({ USD: '0.8' }), currency) {
	const a = {
		chain: 'aleph',
		network: 'mainnet',
		account: ACCOUNT,
		height: 0,
		contract: 'credit',
		asset: 'ALEPH-CREDIT',
		priceAs: '',
		decimals: 0,
		counterpartyLabel: '',
		method: '',
		memo: '',
		success: true,
		explorerUrl: ''
	};
	const unitPrice = { currency: 'USD', amount: '0.000002', source: 'purchase' };
	return valueEntries(
		[
			entry({
				...a,
				id: 'p1',
				hash: `0x${'ab'.repeat(32)}`,
				time: '2026-08-01T00:10:00Z',
				type: 'received',
				kind: 'transfer',
				amount: '1000000',
				counterparty: 'aleph',
				counterpartyLabel: 'Aleph Cloud (Kauf mit ALEPH auf ETH)',
				unitPrice
			}),
			entry({
				...a,
				id: 'u1',
				hash: 'storage',
				time: '2026-08-01T00:30:00Z',
				type: 'sent',
				kind: 'usage',
				amount: '-200',
				counterparty: 'aleph',
				counterpartyLabel: 'Aleph Cloud (storage)',
				unitPrice
			}),
			entry({
				...a,
				id: 'u2',
				hash: 'c3'.repeat(32),
				time: '2026-08-02T00:30:00Z',
				type: 'sent',
				kind: 'usage',
				amount: '-2000',
				counterparty: 'aleph',
				counterpartyLabel: 'Aleph Cloud (wolkenfabrik-web)',
				unitPrice
			})
		],
		rates,
		{ currency }
	);
}

/**
 * The same month with a purchase of credits in it (#23): the credits in, from Aleph, and the
 * payment behind them – a swap in USD on Base, with the rate's day in its source, as the
 * pipeline names the ECB rate. One usage row without a rate, so a monthly EUR sum stays open.
 */
export async function alephPurchaseEntries() {
	const base = await alephEntries();
	const hash = `0x${'cd'.repeat(32)}`;
	const common = {
		chain: 'aleph',
		network: 'mainnet',
		account: ACCOUNT,
		height: 0,
		method: '',
		success: true
	};
	const ecb = {
		/** @param {string} asset @param {string} date */
		async rateFor(asset, date) {
			return { rate: '0.8', source: `EZB-Referenzkurs ${asset}/EUR vom ${date}`, date };
		}
	};
	const [bought, paid, transferIn] = await valueEntries(
		[
			entry({
				...common,
				id: 'p2',
				hash,
				time: '2026-08-10T09:00:00Z',
				type: 'received',
				kind: 'transfer',
				asset: 'ALEPH-CREDIT',
				contract: 'credit',
				decimals: 0,
				amount: '500000',
				counterparty: 'aleph',
				counterpartyLabel: 'Aleph Cloud (Kauf mit ALEPH auf BASE)',
				memo: '',
				explorerUrl: '',
				priceAs: '',
				unitPrice: { currency: 'USD', amount: '0.0000025', source: 'purchase' }
			}),
			entry({
				...common,
				id: 'p2-paid',
				hash,
				time: '2026-08-10T09:00:00Z',
				type: 'sent',
				kind: 'swap',
				asset: 'USD',
				contract: 'native',
				decimals: 6,
				amount: '-1.25',
				counterparty: 'aleph',
				counterpartyLabel: 'Aleph Cloud (Kauf von 500000 Credits mit ALEPH auf BASE)',
				memo: '500000 Credits × 0.0000025 USD',
				explorerUrl: `https://basescan.org/tx/${hash}`,
				priceAs: 'USD'
			}),
			entry({
				...common,
				id: 't1',
				hash: '',
				time: '2026-08-15T12:00:00Z',
				type: 'received',
				kind: 'transfer',
				asset: 'ALEPH-CREDIT',
				contract: 'credit',
				decimals: 0,
				amount: '50000',
				counterparty: `0x${'b2'.repeat(20)}`,
				counterpartyLabel: '',
				memo: '',
				explorerUrl: '',
				priceAs: ''
			})
		],
		ecb
	);
	return [...base, bought, paid, transferIn];
}

const HASH = `0x${'9f'.repeat(32)}`;
const ME = `0x${'11'.repeat(20)}`;
const ROUTER = `0x${'22'.repeat(20)}`;

/** Belege's Eigenbeleg of one booking: a swap on an own wallet, the gas included; text in other scripts. */
export const walletBooking = /** @type {import('../../src/booking.js').BookingEigenbeleg} */ ({
	number: 'EB-2026-002',
	issuer: 'Wolkenfabrik Hosting GmbH',
	date: '2026-09-26',
	amountCents: -1234,
	account: 'Wallet ETH · Конто Б',
	counterparty: `MetaMask Swap · ${ROUTER}`,
	purpose: '',
	description: 'Tausch: 30.000 XYZ (nicht gelistet) → 0,143 ETH · فندق المثال',
	reason: 'Tausch über eine DEX, keine Rechnung.',
	txRef: HASH,
	crypto: {
		asset: 'ETH',
		quantity: '-143000000000000000',
		decimals: 18,
		rate: '2345.67',
		source: 'CoinGecko',
		at: '2026-09-26T00:00:00Z'
	},
	chain: {
		chain: 'Ethereum',
		hash: HASH,
		explorerUrl: `https://etherscan.io/tx/${HASH}`,
		at: '2026-09-26T09:12:34Z',
		from: { label: 'Wallet ETH', address: ME, own: true },
		to: { label: 'MetaMask Swap (Spender)', address: ROUTER, own: false },
		movements: [
			{ what: 'Tausch – gegeben', quantity: '−0,143 ETH', euro: '−12,34 €', booked: true },
			{ what: 'Gas (Netzwerkgebühr)', quantity: '−0,00018 ETH', euro: '−0,42 €', booked: true },
			{
				what: 'Tausch – erhalten (nicht gebucht)',
				quantity: '30.000 XYZ',
				euro: '',
				booked: false
			}
		]
	},
	createdAt: '2026-09-27T10:00:00.000Z',
	createdBy: 'did:key:z6MkTest'
});

/** A bank booking without a receipt: no chain, no issuer set. */
export const bankBooking = /** @type {import('../../src/booking.js').BookingEigenbeleg} */ ({
	number: 'EB-2026-001',
	issuer: '',
	date: '2026-09-25',
	amountCents: -1234,
	account: 'Konto A',
	counterparty: 'Stromwerk Test AG',
	purpose: 'Barauslage Beispielzweck',
	description: 'Parkgebühr am Automaten',
	reason: 'Der Automat gibt keine Quittung aus.',
	txRef: '',
	crypto: null,
	chain: null,
	createdAt: '2026-09-26T10:00:00.000Z',
	createdBy: ''
});

/** A statement Eigenbeleg over more than one page, as Belege draws Aleph's, Akash's and the travel statement. */
export async function sheet() {
	const { width, head, field, rule, heading, table, signature, save } = await statementLayout({
		title: 'Eigenbeleg EB-2026-003 – Aleph-Verbrauch 2026-08',
		created: new Date('2026-09-01T08:00:00Z'),
		continuation: 'EB-2026-003 · Aleph-Verbrauch 2026-08 (Fortsetzung)'
	});
	head('EB-2026-003', 'Wolkenfabrik Hosting GmbH', 'Verbrauchsnachweis – kein Fremdbeleg.');
	field('Konto', ACCOUNT, 'mono');
	field('Verbrauch', '2.200 Credits · 0,00 EUR', true);
	field('Übernachtungspauschalen', 'Москва · 950,00 AED فندق');
	rule();
	heading('Verbrauch je Tag');
	table(
		[
			{ title: 'Tag (UTC)', width: 70 },
			{ title: 'Ressource', width: width - 70 - 70 - 120 },
			{ title: 'Credits', width: 70, right: true },
			{ title: 'Item-Hash', width: 120, mono: true }
		],
		Array.from({ length: 70 }, (_, i) => [
			`2026-08-${String((i % 31) + 1).padStart(2, '0')}`,
			i % 2 ? 'Speicher (alle Stores)' : 'Instanz wolkenfabrik-web',
			String(100 + i),
			'c3'.repeat(32)
		])
	);
	field('Warum kein Fremdbeleg', 'Aleph stellt keine Rechnung aus.');
	signature();
	return save();
}

/** Every sample, by file name. */
export async function samples() {
	const near = await nearEntries();
	const period = { from: '2026-10-01', to: '2026-10-31' };
	const issuedAt = '2026-11-06T10:00:00.000Z';
	const collective = buildDocument({
		payer,
		chain: 'near',
		network: 'testnet',
		period,
		entries: near,
		number: 'EB-2026-007',
		issuedAt
	});
	const single = buildDocument({
		payer,
		chain: 'near',
		network: 'testnet',
		period,
		entries: near,
		number: 'EB-2026-008',
		issuedAt,
		layout: 'single'
	});
	const kontoauszug = buildStatement({
		payer,
		account: 'wolkenfabrik.testnet',
		chain: 'near',
		network: 'testnet',
		period,
		entries: near,
		opening: { NEAR: '10' },
		closing: { NEAR: '12.998303634875' },
		method: 'archive',
		number: 'KA-2026-10',
		issuedAt
	});
	// The same statement with control of the account shown (eigenbeleg-agent#145): a made-up key and signature.
	const kontoauszugControl = buildStatement({
		payer,
		account: 'wolkenfabrik.testnet',
		chain: 'near',
		network: 'testnet',
		period,
		entries: near,
		opening: { NEAR: '10' },
		closing: { NEAR: '12.998303634875' },
		method: 'archive',
		number: 'KA-2026-10',
		issuedAt,
		control: {
			shown: true,
			standard: 'NEP-413',
			publicKey: 'ed25519:11111111111111111111111111111111',
			at: issuedAt,
			challengeHash: '0f'.repeat(32),
			verifiedBy: 'api.example.com',
			proof: `api.example.com asks you to sign this message to show that you control the account below.\nAccount: wolkenfabrik.testnet\nNonce: ${'ab'.repeat(32)}\n\nSignature (NEP-413): ${'A'.repeat(86)}==`
		}
	});
	const verbrauch = buildStatement({
		payer,
		account: ACCOUNT,
		chain: 'aleph',
		network: 'mainnet',
		period: { from: '2026-08-01', to: '2026-08-31' },
		entries: await alephEntries(),
		opening: { 'ALEPH-CREDIT': '2000000' },
		closing: { 'ALEPH-CREDIT': '2997800' },
		method: 'derived',
		number: 'VA-2026-08-01',
		issuedAt
	});
	// The same documents in another currency (Le-Space/eigenbeleg-agent#72): an ECB
	// currency, the ruble (Bank of Russia), and Aleph credits at their own USD price.
	const chf = buildDocument({
		payer,
		chain: 'near',
		network: 'testnet',
		period,
		entries: await nearEntries(
			crossRates('CHF', { NEAR: '3.61' }, 'EZB-Referenzkurs EUR/CHF'),
			'CHF'
		),
		number: 'EB-2026-009',
		issuedAt,
		currency: 'CHF'
	});
	const rub = buildStatement({
		payer,
		account: 'wolkenfabrik.testnet',
		chain: 'near',
		network: 'testnet',
		period,
		entries: await nearEntries(
			crossRates('RUB', { NEAR: '381.9' }, 'Bank von Russland, amtlicher Kurs RUB je EUR'),
			'RUB'
		),
		opening: { NEAR: '10' },
		closing: { NEAR: '12.998303634875' },
		method: 'archive',
		number: 'KA-2026-10-RUB',
		issuedAt,
		currency: 'RUB'
	});
	const usd = buildStatement({
		payer,
		account: ACCOUNT,
		chain: 'aleph',
		network: 'mainnet',
		period: { from: '2026-08-01', to: '2026-08-31' },
		entries: await alephEntries(fixedRates({}, 'USD'), 'USD'),
		opening: { 'ALEPH-CREDIT': '2000000' },
		closing: { 'ALEPH-CREDIT': '2997800' },
		method: 'derived',
		number: 'VA-2026-08-01-USD',
		issuedAt,
		currency: 'USD'
	});
	// An Ethereum wallet with a token not in the list (#93): its section named by its contract.
	const token = buildStatement({
		payer,
		account: WALLET,
		chain: 'ethereum',
		network: 'mainnet',
		period,
		entries: await valueEntries(tokenEntries(), fixedRates({ ETH: '3000', [XYZ]: '0.02' })),
		opening: { ETH: '1', XYZ: '100' },
		closing: { ETH: '0.5', XYZ: '40' },
		method: 'derived',
		number: 'KA-2026-10-TOKEN',
		issuedAt
	});
	return {
		/** @type {Record<string, Uint8Array>} */
		pdfs: {
			// With the chain's mark and the issuer's own logo (a PNG, a JPEG): the browser and veraPDF see them too.
			'eigenbeleg-collective.pdf': await eigenbelegPdf(collective, {
				logo: true,
				issuerLogo: samplePng()
			}),
			'eigenbeleg-single.pdf': await eigenbelegPdf(single),
			'kontoauszug.pdf': await statementPdf(kontoauszug, {
				logo: true,
				issuerLogo: samplePng()
			}),
			'verbrauchsauszug.pdf': await statementPdf(verbrauch, { issuerLogo: sampleJpeg() }),
			'booking-wallet.pdf': await bookingPdf(walletBooking, { issuerLogo: sampleJpeg() }),
			'booking-bank.pdf': await bookingPdf(bankBooking),
			'statement-sheet.pdf': await sheet(),
			'eigenbeleg-collective-chf.pdf': await eigenbelegPdf(chf),
			'kontoauszug-control.pdf': await statementPdf(kontoauszugControl),
			'kontoauszug-rub.pdf': await statementPdf(rub),
			'verbrauchsauszug-usd.pdf': await statementPdf(usd),
			'kontoauszug-token.pdf': await statementPdf(token)
		},
		csv: eigenbelegCsv(single),
		csvChf: eigenbelegCsv(chf)
	};
}
