// Books for the crypto-only DATEV export (#294): a bank account, a wallet and
// an exchange account in one month – an expense on the bank, a hosting bill
// paid from the wallet with its receipt, a network fee, a staking reward, an
// own transfer bank → exchange and one exchange → wallet. Every name, number
// and amount is made up.

/* eslint-disable belege/no-german -- made-up test data */

import { receipt, tx } from '../matching/fixtures.js';

const confirmed = (/** @type {string} */ account, taxKey = '') => ({
	account,
	taxKey,
	confirmedAt: '2026-10-01T10:00:00.000Z'
});

export const SCOPE_ACCOUNTS = [
	{ id: 'ACC-BANK', name: 'Konto A', ibanLast4: '0011', source: 'hibiscus', ledgerAccount: '1200' },
	{
		id: 'ACC-EX',
		kind: 'exchange',
		name: 'Börse Beispiel',
		ibanLast4: '',
		source: 'exchange',
		ledgerAccount: '1340'
	},
	{
		id: 'ACC-WAL',
		kind: 'wallet',
		name: 'Wallet Beispiel',
		ibanLast4: '',
		source: 'evm',
		asset: 'ETH',
		decimals: 18,
		ledgerAccount: '1341'
	}
];

/** The month's records; fresh objects every call. */
export function scopeBooks() {
	const receipts = [
		receipt(
			{
				vendor: 'Stromwerk Test AG',
				invoice_number: 'ST-1',
				invoice_date: '2026-09-02',
				gross: 59.5,
				vat: [{ rate: 19, amount: 9.5 }]
			},
			{ id: 'R-BANK', fileCid: 'cid-bank', mime: 'application/pdf', source: 'upload' }
		),
		receipt(
			{
				vendor: 'Wolkenfabrik Hosting GmbH',
				invoice_number: 'WH-7',
				invoice_date: '2026-09-04',
				gross: 12.34,
				vat: [{ rate: 19, amount: 1.97 }]
			},
			{ id: 'R-WAL', fileCid: 'cid-wal', mime: 'application/pdf', source: 'upload' }
		)
	];
	/** @type {Record<string, any>[]} */
	const transactions = [
		tx({
			id: 'T-BANK',
			accountId: 'ACC-BANK',
			bookedOn: '2026-09-03',
			amountCents: -5950,
			counterparty: 'Stromwerk Test AG',
			booking: confirmed('4240', '9')
		}),
		tx({
			id: 'T-WAL-PAY',
			accountId: 'ACC-WAL',
			source: 'evm',
			bookedOn: '2026-09-05',
			amountCents: -1234,
			counterparty: 'Wolkenfabrik Hosting GmbH',
			asset: 'ETH',
			decimals: 18,
			quantity: '-5000000000000000',
			booking: confirmed('4930', '9')
		}),
		tx({
			id: 'T-WAL-FEE',
			accountId: 'ACC-WAL',
			source: 'evm',
			bookedOn: '2026-09-05',
			amountCents: -12,
			movement: 'fee',
			purpose: 'Netzwerkgebühr',
			asset: 'ETH',
			decimals: 18,
			quantity: '-50000000000000',
			booking: confirmed('4970')
		}),
		tx({
			id: 'T-EX-REWARD',
			accountId: 'ACC-EX',
			source: 'exchange',
			bookedOn: '2026-09-15',
			amountCents: 321,
			movement: 'reward',
			purpose: 'Staking',
			booking: confirmed('8100')
		}),
		// Bank → exchange: the bank's ledger (1200) is the lower one.
		tx({
			id: 'T-BANK-OUT',
			accountId: 'ACC-BANK',
			bookedOn: '2026-09-10',
			amountCents: -10000,
			counterparty: 'Börse Beispiel',
			purpose: 'Einzahlung',
			booking: confirmed('1360')
		}),
		tx({
			id: 'T-EX-IN',
			accountId: 'ACC-EX',
			source: 'exchange',
			bookedOn: '2026-09-10',
			amountCents: 10000,
			counterparty: 'Konto A',
			purpose: 'Einzahlung',
			booking: confirmed('1360')
		}),
		// Exchange → wallet: one line, from the exchange (1340 < 1341).
		tx({
			id: 'T-EX-OUT',
			accountId: 'ACC-EX',
			source: 'exchange',
			bookedOn: '2026-09-20',
			amountCents: -5000,
			counterparty: 'Wallet Beispiel',
			booking: confirmed('1360')
		}),
		tx({
			id: 'T-WAL-IN',
			accountId: 'ACC-WAL',
			source: 'evm',
			bookedOn: '2026-09-20',
			amountCents: 5000,
			counterparty: 'Börse Beispiel',
			asset: 'ETH',
			decimals: 18,
			quantity: '20000000000000000',
			booking: confirmed('1360')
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
	const matches = [link('T-BANK', 'R-BANK'), link('T-WAL-PAY', 'R-WAL')];
	for (const t of transactions) {
		const m = matches.find((x) => x.transactionId === t.id);
		if (m) t.receiptId = m.receiptId;
	}
	const classifications = {
		'T-BANK-OUT': { kind: 'own-transfer', via: 'counter-booking', counterBookingId: 'T-EX-IN' },
		'T-EX-IN': { kind: 'own-transfer', via: 'counter-booking', counterBookingId: 'T-BANK-OUT' },
		'T-EX-OUT': { kind: 'own-transfer', via: 'counter-booking', counterBookingId: 'T-WAL-IN' },
		'T-WAL-IN': { kind: 'own-transfer', via: 'counter-booking', counterBookingId: 'T-EX-OUT' }
	};
	return { accounts: SCOPE_ACCOUNTS, receipts, transactions, matches, classifications };
}
