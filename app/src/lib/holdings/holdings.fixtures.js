// Made-up books for the crypto holdings (#1193): two wallets, Wallet A (FIL)
// and Wallet B (USDC, and FIL received from Wallet A), made-up amounts and
// rates. Shared by the unit specs and the E2E.

export const ACCOUNTS = [
	{
		id: 'acc-wallet-a-fil',
		kind: 'wallet',
		source: 'filecoin',
		name: 'Wallet A',
		asset: 'FIL',
		decimals: 18,
		walletAddress: 'f1madeupwalletaaaaaaaaaaaaaaaaaaaaaaaaaa',
		balance: '7.5',
		balanceOn: '2027-01-15',
		monthBalances: {
			'2026-12': {
				opening: '7500000000000000000',
				closing: '7500000000000000000',
				source: 'history'
			}
		}
	},
	{
		id: 'acc-wallet-b-fil',
		kind: 'wallet',
		source: 'filecoin',
		name: 'Wallet B',
		asset: 'FIL',
		decimals: 18,
		walletAddress: 'f1madeupwalletbbbbbbbbbbbbbbbbbbbbbbbbbb',
		// the chain says 5.5: one booking of 0.5 FIL is missing
		monthBalances: {
			'2026-12': {
				opening: '5500000000000000000',
				closing: '5500000000000000000',
				source: 'explorer'
			}
		}
	},
	{
		id: 'acc-wallet-b-usdc',
		kind: 'wallet',
		source: 'base',
		name: 'Wallet B',
		asset: 'USDC',
		decimals: 6,
		walletAddress: '0x00000000000000000000000000000000000000b0'
	},
	{ id: 'acc-bank', kind: 'bank', name: 'Account A', asset: 'EUR', decimals: 2 }
];

/** `7.5` FIL → its smallest unit (18 decimals). @param {string} amount */
const fil = (amount) => {
	const [i, f = ''] = amount.split('.');
	return BigInt(i + f.padEnd(18, '0')).toString();
};

/** @param {Partial<Record<string, any>>} t */
const tx = (t) => ({
	bookedOn: String(t.bookedAt ?? '').slice(0, 10),
	valuation: { rate: '1', currency: 'EUR', source: 'kraken', at: t.bookedAt },
	...t
});

export const TRANSACTIONS = [
	tx({
		id: 'tx-1',
		accountId: 'acc-wallet-a-fil',
		bookedAt: '2025-02-01T10:00:00Z',
		asset: 'FIL',
		decimals: 18,
		quantity: fil('10'),
		amountCents: 4000
	}),
	tx({
		id: 'tx-2',
		accountId: 'acc-wallet-a-fil',
		bookedAt: '2025-03-01T10:00:00Z',
		asset: 'FIL',
		decimals: 18,
		quantity: fil('10'),
		amountCents: 6000
	}),
	tx({
		id: 'tx-3',
		accountId: 'acc-wallet-a-fil',
		bookedAt: '2025-04-01T10:00:00Z',
		asset: 'FIL',
		decimals: 18,
		quantity: `-${fil('5')}`,
		amountCents: -2500
	}),
	tx({
		id: 'tx-4',
		accountId: 'acc-wallet-a-fil',
		bookedAt: '2026-05-01T10:00:00Z',
		asset: 'FIL',
		decimals: 18,
		quantity: `-${fil('7.5')}`,
		amountCents: -3000
	}),
	tx({
		id: 'tx-5',
		accountId: 'acc-wallet-b-fil',
		bookedAt: '2026-05-01T10:03:00Z',
		asset: 'FIL',
		decimals: 18,
		quantity: fil('7.5'),
		amountCents: 3000
	}),
	tx({
		id: 'tx-6',
		accountId: 'acc-wallet-b-fil',
		bookedAt: '2026-06-01T10:00:00Z',
		asset: 'FIL',
		decimals: 18,
		quantity: `-${fil('1.5')}`,
		amountCents: -600
	}),
	tx({
		id: 'tx-7',
		accountId: 'acc-wallet-b-usdc',
		bookedAt: '2026-03-01T09:00:00Z',
		asset: 'USDC',
		decimals: 6,
		quantity: '1000000000',
		amountCents: 92000
	}),
	tx({
		id: 'tx-spam',
		accountId: 'acc-wallet-b-usdc',
		bookedAt: '2026-04-01T09:00:00Z',
		asset: 'USDC',
		decimals: 6,
		quantity: '5000000',
		amountCents: 0
	}),
	{ id: 'tx-bank', accountId: 'acc-bank', bookedOn: '2026-03-01', amountCents: -92000 }
];

/** tx-4 and tx-5 are an own transfer; tx-spam a fake token. */
export const CLASSIFICATIONS = {
	'tx-4': { kind: 'own-transfer' },
	'tx-5': { kind: 'own-transfer' },
	'tx-spam': { kind: 'token-spam' }
};

export const BOOKS = {
	accounts: ACCOUNTS,
	transactions: TRANSACTIONS,
	classifications: CLASSIFICATIONS
};
