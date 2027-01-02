// SPDX-License-Identifier: AGPL-3.0-or-later
// Made-up e-invoices, one per case, for the tests and for KoSIT and veraPDF
// in CI (scripts/samples.js, scripts/kosit.sh). Every name, address, number,
// VAT id, hash and account is invented; the IBAN is KoSIT's own test dummy.
//
// The first four are the cases of an invoice for a paid request
// (Le-Space/eigenbeleg-agent#124): 19 % in Germany, reverse charge to a
// business in another EU country, not taxable for a business outside the EU,
// each paid before the invoice is written; and a small-amount invoice without
// a buyer, which has no e-invoice at all (`SMALL_AMOUNT_WITHOUT_BUYER`). The
// others are the cases the invoice app writes (Le-Space/invoice).

/** @typedef {import('../../src/cii.js').EInvoice} EInvoice */

/** The seller of every sample: a made-up company, KoSIT's dummy IBAN. */
export const SELLER = Object.freeze({
	name: 'Wolkenfabrik Hosting GmbH',
	address: 'Musterstraße 1\n12345 Musterstadt',
	postcode: '12345',
	city: 'Musterstadt',
	country: 'DE',
	contactName: 'Erika Mustermann',
	phone: '+49 30 1234567',
	email: 'rechnung@example.com',
	vatId: 'DE123456789',
	taxNumber: '12/345/67890',
	register: { number: 'HRB 12345' },
	bank: { iban: 'DE79 0000 0000 1234 5678 90', bic: '' }
});

/** A buyer in Germany unless said otherwise. @param {Record<string, string>} [values] */
const buyer = (values = {}) => ({
	number: 'K-1001',
	name: 'Stromwerk Test AG',
	address: 'Kundenweg 7\n54321 Beispielstadt',
	postcode: '54321',
	city: 'Beispielstadt',
	country: 'DE',
	vatId: '',
	email: 'buchhaltung@example.org',
	buyerReference: 'Bestellung 4711',
	...values
});

/** Paid with a stablecoin before the invoice was written, as a paid request is. */
const PAID_ON_CHAIN = Object.freeze({
	on: '2026-10-20',
	via: 'USDC (Base)',
	reference: '0x00000000000000000000000000000000000000000000000000000000000000aa'
});

/** One Eigenbeleg for a period, 8,82 € net: what a paid request sells. */
const REQUEST_LINE = Object.freeze({
	description: 'Eigenbeleg Netzwerkgebühren',
	subtitle: 'Beispielkette, 01.09.2026–30.09.2026',
	quantity: 1,
	unit: 'Stück',
	unitPrice: '882',
	vatRate: 19
});

/**
 * @param {string} number
 * @param {Partial<EInvoice>} values
 * @returns {EInvoice}
 */
function invoice(number, values) {
	return {
		number,
		issueDate: '2026-10-20',
		deliveryDate: '2026-10-15',
		currency: 'EUR',
		decimals: 2,
		taxMode: 'standard',
		seller: { ...SELLER },
		buyer: buyer(),
		lines: [],
		...values
	};
}

/** A small-amount invoice (§ 33 UStDV) without a buyer: no e-invoice. */
export const SMALL_AMOUNT_WITHOUT_BUYER = invoice('2026-00000-099', {
	buyer: null,
	paid: PAID_ON_CHAIN,
	lines: [{ ...REQUEST_LINE }]
});

/** @returns {{ name: string, invoice: EInvoice }[]} */
export function samples() {
	return [
		{
			name: '01-domestic-19',
			invoice: invoice('2026-00000-001', { paid: PAID_ON_CHAIN, lines: [{ ...REQUEST_LINE }] })
		},
		{
			// § 13b UStG, place of supply § 3a Abs. 2 UStG: the buyer owes the VAT.
			name: '02-reverse-charge-eu',
			invoice: invoice('2026-00000-002', {
				taxMode: 'reverse-charge',
				paid: PAID_ON_CHAIN,
				buyer: buyer({
					name: 'Muster Handels GmbH',
					address: 'Probegasse 3\n1010 Wien\nÖsterreich',
					postcode: '1010',
					city: 'Wien',
					country: 'AT',
					vatId: 'ATU12345678'
				}),
				lines: [{ ...REQUEST_LINE, unitPrice: '741' }]
			})
		},
		{
			// § 3a Abs. 2 UStG: a service to a business outside the EU, category O.
			name: '03-not-taxable-outside-eu',
			invoice: invoice('2026-00000-003', {
				taxMode: 'not-taxable',
				paid: PAID_ON_CHAIN,
				buyer: buyer({
					name: 'Example Ledger Inc.',
					address: '100 Sample Street\nSpringfield, IL 62701\nUSA',
					postcode: '62701',
					city: 'Springfield',
					country: 'US',
					vatId: ''
				}),
				lines: [{ ...REQUEST_LINE, unitPrice: '741' }]
			})
		},
		{
			name: '04-standard-19-with-terms',
			invoice: invoice('2026-00000-004', {
				note: 'Leistungszeitraum Oktober & November <Projekt Wolke>',
				paymentTermsDays: 14,
				lines: [
					{
						description: 'Beratung',
						subtitle: 'Architektur der Ablage',
						details: ['Workshop', 'Protokoll'],
						quantity: 6.5,
						unit: 'Stunde',
						unitPrice: '9500',
						vatRate: 19
					},
					{
						description: 'Einrichtung',
						quantity: 1,
						unit: 'Pauschale',
						unitPrice: '25000',
						vatRate: 19
					}
				]
			})
		},
		{
			name: '05-reduced-7-with-discount',
			invoice: invoice('2026-00000-005', {
				lines: [
					{ description: 'Fachbuch', quantity: 3, unit: 'Stück', unitPrice: '3990', vatRate: 7 },
					{ description: 'Wartung', quantity: 1, unit: 'Monat', unitPrice: '12000', vatRate: 19 },
					{
						description: 'Nachlass Wartung',
						quantity: -1,
						unit: 'Monat',
						unitPrice: '1200',
						vatRate: 19
					}
				]
			})
		},
		{
			name: '06-zero-rated',
			invoice: invoice('2026-00000-006', {
				lines: [
					{ description: 'Solarmodul', quantity: 4, unit: 'Stück', unitPrice: '21000', vatRate: 0 },
					{ description: 'Anfahrt', quantity: 120, unit: 'km', unitPrice: '50', vatRate: 19 }
				]
			})
		},
		{
			// A small business has a tax number, rarely a VAT id.
			name: '07-kleinunternehmer',
			invoice: invoice('2026-00000-007', {
				taxMode: 'kleinunternehmer',
				seller: { ...SELLER, vatId: '' },
				lines: [{ description: 'Fotografie', quantity: 1, unit: 'Tag', unitPrice: '48000' }]
			})
		},
		{
			name: '08-credit-note',
			invoice: invoice('2026-00000-008', {
				issueDate: '2026-10-22',
				creditNoteFor: '2026-00000-004',
				lines: [
					{
						description: 'Einrichtung',
						quantity: 1,
						unit: 'Pauschale',
						unitPrice: '25000',
						vatRate: 19
					}
				]
			})
		},
		{
			name: '09-public-body-leitweg-id',
			invoice: invoice('2026-00000-009', {
				paymentTermsDays: 30,
				buyer: buyer({
					number: '',
					name: 'Stadtverwaltung Beispielstadt',
					address: 'Rathausplatz 1\n54321 Beispielstadt',
					email: 'erechnung@example.org',
					buyerReference: '04011000-12345-03'
				}),
				lines: [
					{ description: 'Schulung', quantity: 2, unit: 'Tag', unitPrice: '95000', vatRate: 19 }
				]
			})
		},
		{
			// In US dollars: the VAT in euros beside it (BT-111), at a made-up rate of 0,9132 € per dollar.
			name: '10-usd-vat-in-euro',
			invoice: invoice('2026-00000-010', {
				currency: 'USD',
				vatInEuroCents: '17264',
				lines: [
					{ description: 'Lizenz', quantity: 5, unit: 'Stück', unitPrice: '19900', vatRate: 19 }
				]
			})
		},
		{
			// § 4 Nr. 1 b, § 6a UStG: goods to a business in another member state, K.
			name: '11-intra-eu-supply',
			invoice: invoice('2026-00000-011', {
				taxMode: 'intra-eu-supply',
				buyer: buyer({
					name: 'Muster Handels GmbH',
					address: 'Probegasse 3\n1010 Wien\nÖsterreich',
					postcode: '1010',
					city: 'Wien',
					country: 'AT',
					vatId: 'ATU12345678'
				}),
				lines: [{ description: 'Server', quantity: 2, unit: 'Stück', unitPrice: '189000' }]
			})
		},
		{
			// § 4 Nr. 1 a, § 6 UStG: goods delivered outside the EU, G.
			name: '12-export',
			invoice: invoice('2026-00000-012', {
				taxMode: 'export',
				buyer: buyer({
					name: 'Example Hardware Inc.',
					address: '100 Sample Street\nSpringfield, IL 62701\nUSA',
					postcode: '62701',
					city: 'Springfield',
					country: 'US'
				}),
				lines: [{ description: 'Netzteil', quantity: 10, unit: 'Stück', unitPrice: '4500' }]
			})
		},
		{
			// Exempt under another number of § 4 UStG, which the invoice names: E.
			name: '13-exempt-section-4',
			invoice: invoice('2026-00000-013', {
				taxMode: 'exempt',
				taxExemption: '§ 4 Nr. 21 UStG',
				lines: [{ description: 'Schulung', quantity: 1, unit: 'Tag', unitPrice: '80000' }]
			})
		},
		{
			// Payable by transfer, or online at a link (BT-82).
			name: '14-payment-link',
			invoice: invoice('2026-00000-014', {
				paymentTermsDays: 14,
				paymentLink: 'https://pay.example.com/i/AAAAAAAAAAAAAAAAAAAAAA?lang=de&from=invoice',
				lines: [
					{ description: 'Wartung', quantity: 1, unit: 'Monat', unitPrice: '12000', vatRate: 19 }
				]
			})
		}
	];
}
