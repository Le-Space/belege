// Books for the two-booking export (#934, step 3): two months with invoices
// that come before their payment, an own invoice a customer pays later, a
// card receipt of the payment's own day, a fee, an own transfer and a payment
// partly for private use. Every name, number and amount is made up.

/* eslint-disable belege/no-german -- made-up test data */

import { receipt, tx } from '../matching/fixtures.js';

const confirmed = (/** @type {string} */ account, taxKey = '', extra = {}) => ({
	account,
	taxKey,
	confirmedAt: '2026-11-01T10:00:00.000Z',
	...extra
});

export const ACCOUNTS = [
	{ id: 'ACC-A', name: 'Konto A', ibanLast4: '0011', source: 'hibiscus', ledgerAccount: '1200' },
	{ id: 'ACC-B', name: 'Konto B', ibanLast4: '0022', source: 'hibiscus', ledgerAccount: '1210' }
];

/** The month's records; fresh objects every call. */
export function invoiceBooks() {
	const receipts = [
		// Invoice of September, paid by October's direct debit: a price change makes them differ.
		receipt(
			{
				vendor: 'Wolkenfabrik Hosting GmbH',
				invoice_number: 'RE-1001',
				invoice_date: '2026-09-16',
				due_or_debit_date: '2026-10-15',
				service_period: { from: '2026-08-01', to: '2026-08-31' },
				gross: 12.34,
				vat: [{ rate: 19, amount: 1.97 }],
				payment: 'direct_debit'
			},
			{ id: 'R-1001', fileCid: 'cid-1001', mime: 'application/pdf', source: 'upload' }
		),
		// Invoice of October, paid in October by transfer, amount less a discount.
		receipt(
			{
				vendor: 'Stromwerk Test AG',
				invoice_number: 'ST 2026/0042',
				invoice_date: '2026-10-02',
				gross: 59.5,
				vat: [{ rate: 19, amount: 9.5 }],
				payment: 'bank_transfer'
			},
			{ id: 'R-STROM', fileCid: 'cid-strom', mime: 'application/pdf', source: 'upload' }
		),
		// Our own invoice of September, paid by the customer in October.
		receipt(
			{
				vendor: 'Beispiel UG',
				invoice_number: 'AR-2026-007',
				invoice_date: '2026-09-28',
				gross: 119,
				vat: [{ rate: 19, amount: 19 }],
				payment: 'bank_transfer'
			},
			{
				id: 'R-OWN',
				fileCid: 'cid-own',
				mime: 'application/pdf',
				source: 'upload',
				ownInvoice: true
			}
		),
		// A card receipt the day before its booking: the simple case.
		receipt(
			{
				vendor: 'Papierladen Beispiel',
				invoice_number: 'K-778899',
				invoice_date: '2026-10-08',
				gross: 8.9,
				vat: [{ rate: 19, amount: 1.42 }],
				payment: 'card'
			},
			{ id: 'R-CARD', fileCid: 'cid-card', mime: 'application/pdf', source: 'upload' }
		),
		// A phone bill, partly private (booking/private-share.js), invoice of the month before.
		receipt(
			{
				vendor: 'Telefonanbieter Beispiel GmbH',
				invoice_number: 'TB-55',
				invoice_date: '2026-09-25',
				gross: 40,
				vat: [{ rate: 19, amount: 6.39 }],
				payment: 'direct_debit'
			},
			{ id: 'R-TEL', fileCid: 'cid-tel', mime: 'application/pdf', source: 'upload' }
		)
	];
	/** @type {Record<string, any>[]} */
	const transactions = [
		tx({
			id: 'T-DEBIT',
			accountId: 'ACC-A',
			bookedOn: '2026-10-22',
			amountCents: -1284,
			counterparty: 'Wolkenfabrik Hosting GmbH',
			purpose: 'Rechnung RE-1001',
			booking: confirmed('4930', '9')
		}),
		tx({
			id: 'T-STROM',
			accountId: 'ACC-A',
			bookedOn: '2026-10-12',
			amountCents: -5831,
			counterparty: 'Stromwerk Test AG',
			purpose: 'ST 2026/0042 abzgl. Skonto',
			booking: confirmed('4240', '9')
		}),
		tx({
			id: 'T-OWN',
			accountId: 'ACC-A',
			bookedOn: '2026-10-05',
			amountCents: 11900,
			counterparty: 'Kunde Nördlich AG',
			purpose: 'AR-2026-007',
			booking: confirmed('8400', '3')
		}),
		tx({
			id: 'T-CARD',
			accountId: 'ACC-A',
			bookedOn: '2026-10-09',
			amountCents: -890,
			counterparty: 'PAPIERLADEN',
			bookingType: 'Kartenzahlung',
			booking: confirmed('4930', '9')
		}),
		tx({
			id: 'T-TEL',
			accountId: 'ACC-A',
			bookedOn: '2026-10-03',
			amountCents: -4000,
			counterparty: 'Telefonanbieter Beispiel GmbH',
			booking: confirmed('4920', '9', { privateShare: { percent: 25, account: '1800' } })
		}),
		tx({
			id: 'T-FEE',
			accountId: 'ACC-A',
			bookedOn: '2026-10-31',
			amountCents: -500,
			bookingType: 'Abschluss',
			purpose: 'Abschluss',
			booking: confirmed('4970')
		}),
		tx({
			id: 'T-OUT',
			accountId: 'ACC-A',
			bookedOn: '2026-10-20',
			amountCents: -20000,
			counterparty: 'Beispiel UG',
			purpose: 'Umbuchung',
			booking: confirmed('1360')
		}),
		tx({
			id: 'T-IN',
			accountId: 'ACC-B',
			bookedOn: '2026-10-20',
			amountCents: 20000,
			counterparty: 'Beispiel UG',
			purpose: 'Umbuchung',
			booking: confirmed('1360')
		}),
		// September: one simple expense, so the month has a stack of its own.
		tx({
			id: 'T-SEP',
			accountId: 'ACC-A',
			bookedOn: '2026-09-10',
			amountCents: -2500,
			counterparty: 'Bürobedarf Beispiel',
			booking: confirmed('4930', '9')
		})
	];
	const link = (/** @type {string} */ t, /** @type {string} */ r) => ({
		id: `M-${t}`,
		transactionId: t,
		receiptId: r,
		state: 'confirmed',
		reasons: ['manual'],
		score: 120
	});
	const matches = [
		link('T-DEBIT', 'R-1001'),
		link('T-STROM', 'R-STROM'),
		link('T-OWN', 'R-OWN'),
		link('T-CARD', 'R-CARD'),
		link('T-TEL', 'R-TEL')
	];
	const classifications = {
		'T-FEE': { kind: 'bank-fee', via: 'booking-type' },
		'T-OUT': { kind: 'own-transfer', via: 'counter-booking', counterBookingId: 'T-IN' },
		'T-IN': { kind: 'own-transfer', via: 'counter-booking', counterBookingId: 'T-OUT' }
	};
	for (const t of transactions) {
		const m = matches.find((x) => x.transactionId === t.id);
		if (m) t.receiptId = m.receiptId;
	}
	return { accounts: ACCOUNTS, receipts, transactions, matches, classifications };
}
