// SPDX-License-Identifier: AGPL-3.0-or-later
// Made-up movements: two wallets, FIL (18 decimals) and USDC (6), made-up
// amounts and rates.

let n = 0;

/** `12.5` FIL → its smallest unit. @param {string} amount @param {number} decimals */
export function units(amount, decimals) {
	const [i, f = ''] = amount.replace(/^-/, '').split('.');
	const v = BigInt(i + f.padEnd(decimals, '0'));
	return (amount.startsWith('-') ? -v : v).toString();
}

/**
 * @param {string} account
 * @param {'FIL' | 'USDC'} asset
 * @param {string} amount signed whole units
 * @param {number} costCents
 * @param {string} at ISO with time, or a day
 * @param {{ transfer?: boolean }} [o]
 */
export function mv(account, asset, amount, costCents, at, o = {}) {
	const decimals = asset === 'FIL' ? 18 : 6;
	return {
		id: `m${++n}`,
		account,
		asset,
		decimals,
		units: units(amount, decimals),
		costCents,
		...(at.includes('T') ? { at } : { day: at }),
		...(o.transfer ? { transfer: true } : {})
	};
}

/**
 * Three assets that are all called FIL: the listed one at an exchange and, sent
 * there, in a wallet; and two tokens of other contracts, each named by its `coin`.
 */
export function sameSymbol() {
	const token = (/** @type {string} */ coin, /** @type {ReturnType<typeof mv>} */ m) => ({
		...m,
		coin
	});
	return [
		mv('Exchange C', 'FIL', '10', 10000, '2025-01-10T10:00:00Z'),
		token('FIL@x:a', mv('Wallet A', 'FIL', '10', 2000, '2025-01-11T10:00:00Z')),
		token('FIL@x:b', mv('Wallet B', 'FIL', '10', 100, '2025-01-12T10:00:00Z')),
		mv('Exchange C', 'FIL', '-4', 3000, '2025-02-01T10:00:00Z', { transfer: true }),
		token('FIL@x:b', mv('Wallet B', 'FIL', '4', 50, '2025-02-01T10:01:00Z', { transfer: true })),
		mv('Wallet D', 'FIL', '4', 3000, '2025-02-01T10:02:00Z', { transfer: true }),
		token('FIL@x:b', mv('Wallet B', 'FIL', '-5', 300, '2025-03-01T10:00:00Z'))
	];
}
