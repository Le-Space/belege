// Made-up books for the closing part of the yearly statements: a wallet and an
// exchange account in BTC whose cost is kept in one pool, a bank account in
// USD, a euro bank account and an exchange's euro account that keeps four
// decimals. Every name, amount, rate and date is invented.

/* eslint-disable belege/no-german -- made-up accounts of German books, and a message as the app words it */

/** @typedef {Record<string, any>} Rec */

/** `0.5` → satoshi. @param {string} amount */
export const btc = (amount) => {
	const neg = amount.startsWith('-');
	const [i, f = ''] = amount.replace('-', '').split('.');
	return `${neg ? '-' : ''}${BigInt(i + f.padEnd(8, '0'))}`;
};

/** @type {Rec[]} */
export const accounts = [
	{
		id: 'wallet',
		name: 'Wallet BTC (Beispiel)',
		kind: 'wallet',
		source: 'bitcoin',
		asset: 'BTC',
		decimals: 8,
		currency: 'EUR',
		ledgerAccount: '1350',
		createdAt: '2025-01-01T00:00:00Z',
		monthBalances: {
			'2025-12': { closing: btc('0.5'), source: 'history' },
			'2026-12': { closing: btc('0.35'), source: 'history' }
		}
	},
	{
		id: 'exchange',
		name: 'Börse BTC (Beispiel)',
		kind: 'exchange',
		source: 'kraken',
		asset: 'BTC',
		decimals: 8,
		currency: 'EUR',
		ledgerAccount: '1340',
		createdAt: '2025-01-01T00:00:00Z',
		monthBalances: {
			'2025-12': { closing: btc('0.2') },
			'2026-12': { closing: btc('0.15') }
		}
	},
	{
		id: 'usd',
		name: 'Konto B in USD',
		source: 'camt',
		asset: 'USD',
		currency: 'USD',
		decimals: 2,
		ledgerAccount: '1210',
		balance: '7500.00',
		balanceOn: '2026-12-31',
		createdAt: '2025-01-01T00:00:00Z'
	},
	{
		id: 'bank',
		name: 'Konto A',
		source: 'camt',
		currency: 'EUR',
		decimals: 2,
		ledgerAccount: '1200',
		balance: '4321.00',
		balanceOn: '2026-12-31',
		createdAt: '2025-01-01T00:00:00Z'
	},
	{
		id: 'exchange-eur',
		name: 'Börse EUR (Beispiel)',
		kind: 'exchange',
		source: 'kraken',
		asset: 'EUR',
		currency: 'EUR',
		decimals: 4,
		ledgerAccount: '1341',
		createdAt: '2025-01-01T00:00:00Z',
		monthBalances: {
			'2025-12': { closing: '1000000' },
			'2026-12': { closing: '1249902' }
		}
	}
];

/** @param {Rec} o */
const tx = (o) => ({ currency: 'EUR', deleted: false, ...o, bookedOn: String(o.at).slice(0, 10) });
/** @param {string} id @param {string} accountId @param {string} at @param {string} quantity @param {number} amountCents @param {string} rate @param {Rec} [more] */
const coin = (id, accountId, at, quantity, amountCents, rate, more = {}) =>
	tx({
		id,
		accountId,
		at,
		bookedAt: at,
		source: accountId === 'wallet' ? 'bitcoin' : 'kraken',
		asset: 'BTC',
		decimals: 8,
		quantity: btc(quantity),
		amountCents,
		valuation: { rate, source: accountId === 'wallet' ? 'coingecko' : 'kraken' },
		...more
	});
/** @param {string} id @param {string} at @param {string} quantity @param {number} amountCents @param {string} counterparty */
const dollar = (id, at, quantity, amountCents, counterparty) =>
	tx({
		id,
		accountId: 'usd',
		at,
		source: 'camt',
		asset: 'USD',
		decimals: 2,
		quantity,
		amountCents,
		counterparty,
		valuation: { rate: (amountCents / Number(quantity)).toFixed(6), source: 'ecb' }
	});
/** @param {string} id @param {string} accountId @param {string} at @param {number} amountCents @param {string} counterparty */
const euro = (id, accountId, at, amountCents, counterparty) =>
	tx({ id, accountId, at, source: 'camt', amountCents, counterparty });

/** @type {Rec[]} */
export const transactions = [
	// 2025: 0,5 BTC on the wallet for 15.000 EUR, 0,2 BTC on the exchange for 8.000 EUR.
	coin('w25', 'wallet', '2025-03-10T10:00:00Z', '0.5', 1500000, '30000', {
		counterparty: 'Stromwerk Test AG'
	}),
	coin('x25', 'exchange', '2025-08-12T10:00:00Z', '0.2', 800000, '40000', {
		purpose: 'Kauf · Ref. T25',
		exchangeType: 'receive',
		txRef: 'T25'
	}),
	// 2026
	coin('w1', 'wallet', '2026-02-03T09:00:00Z', '0.1', 520000, '52000', {
		counterparty: 'Wolkenfabrik Hosting GmbH'
	}),
	coin('t1', 'wallet', '2026-04-14T08:00:00Z', '-0.15', -825000, '55000', { purpose: 'Umbuchung' }),
	coin('t2', 'exchange', '2026-04-14T08:40:00Z', '0.15', 826500, '55100', { purpose: 'Umbuchung' }),
	coin('x1', 'exchange', '2026-05-20T12:00:00Z', '-0.2', -1160000, '58000', {
		purpose: 'Kauf · Ref. T26',
		exchangeType: 'spend',
		txRef: 'T26'
	}),
	coin('w2', 'wallet', '2026-09-08T15:00:00Z', '-0.1', -480000, '48000', {
		counterparty: 'Stromwerk Test AG'
	}),
	dollar('d25', '2025-06-02', '500000', 450000, 'Wolkenfabrik Hosting GmbH'),
	dollar('d1', '2026-03-05', '400000', 368000, 'Wolkenfabrik Hosting GmbH'),
	dollar('d2', '2026-07-16', '-150000', -135000, 'Stromwerk Test AG'),
	euro('b25', 'bank', '2025-05-02', 300000, 'Wolkenfabrik Hosting GmbH'),
	euro('b1', 'bank', '2026-02-11', 250000, 'Wolkenfabrik Hosting GmbH'),
	euro('b2', 'bank', '2026-10-01', -117900, 'Stromwerk Test AG'),
	euro('e25', 'exchange-eur', '2025-08-01', 10000, 'Konto A'),
	// The source moved 12,4951 twice: Belege books 12,50 each, the balance says 124,9902.
	euro('e1', 'exchange-eur', '2026-03-01', 1250, 'Konto A'),
	euro('e2', 'exchange-eur', '2026-06-01', 1250, 'Konto A')
];

/** @type {Record<string, any>} */
export const classifications = {
	t1: { kind: 'own-transfer', counterBookingId: 't2', status: 'confirmed' },
	t2: { kind: 'own-transfer', counterBookingId: 't1', status: 'confirmed' }
};

export const books = { transactions, accounts, receipts: [], matches: [], classifications };

/** Made-up closing rates, EUR per unit. */
const RATES = /** @type {Record<string, Record<string, string>>} */ ({
	'2025-12-31': { BTC: '45000', USD: '0.91' },
	'2026-12-31': { BTC: '36000', USD: '0.88' }
});

/** @type {import('../holdings/report.js').FetchRates} */
export const fetchRates = async (assets, cutoff) =>
	/** @type {any} */ (
		Object.fromEntries(
			assets.map((asset) => {
				const rate = RATES[cutoff.date]?.[asset];
				if (!rate) return [asset, { error: 'no rate found' }];
				const usd = asset === 'USD';
				return [
					asset,
					{
						asset,
						rate,
						basis: usd ? 'reference' : 'market',
						source: usd ? 'ecb' : 'kraken',
						at: usd ? `${cutoff.date}T00:00:00Z` : cutoff.instant,
						askedAt: cutoff.instant,
						...(usd ? { fxDay: cutoff.date } : { pair: 'XBTEUR' })
					}
				];
			})
		)
	);

/** What the app says when the bridge does not answer – advice for the person, not for a document. */
export const ADVICE =
	'Die Bridge ist nicht erreichbar. Prüfe im Netzwerk-Menü oben rechts, ob sie läuft.';
/** @type {import('../holdings/report.js').FetchRates} */
export const noRates = async (assets) =>
	Object.fromEntries(assets.map((a) => [a, { error: ADVICE }]));
