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
