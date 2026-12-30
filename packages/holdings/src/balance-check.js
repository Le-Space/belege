// SPDX-License-Identifier: AGPL-3.0-or-later
// The bookings checked against a balance someone else reports: the chain's
// at a block, an explorer's running balance, an exchange's ledger. Each
// reported balance is compared at its own instant with what the bookings
// give at that instant, so a balance taken a little after the balance-sheet
// date (the end of a UTC month, today) checks the books just as well. A
// difference means a booking is missing or wrong – before that instant.

import { countsBy } from './cutoff.js';
import { commonDecimals, isDecimals, scaleUnits } from './scale.js';

/**
 * @typedef {object} ReportedBalance
 * @property {string} account
 * @property {string} asset
 * @property {string} units the smallest unit
 * @property {number} [decimals] of `units`; without, those of the account's movements
 * @property {string} at the instant it is for, ISO 8601 (the block's time, the end of a month)
 * @property {string} source who reports it: `explorer`, `history`, `kraken`, `chain`, …
 * @property {string} [ref] what exactly (a block height)
 * @property {string} [reason] why it was typed by hand (`source: 'manual'`)
 */

/**
 * @typedef {object} BalanceCheck
 * @property {string} account
 * @property {string} asset
 * @property {string} at
 * @property {string} source
 * @property {string} [ref]
 * @property {string} [reason]
 * @property {number} [decimals] of the three quantities: the largest among the balance's and the
 *   movements'; left out when none is known
 * @property {string} reported
 * @property {string} booked what the bookings give at `at`
 * @property {string} difference reported − booked
 * @property {boolean} ok
 */

/**
 * @param {object} p
 * @param {import('./holdings.js').Movement[]} p.movements
 * @param {ReportedBalance[]} p.balances
 * @returns {BalanceCheck[]}
 */
export function checkBalances({ movements, balances }) {
	/** @type {BalanceCheck[]} */
	const out = [];
	for (const b of balances) {
		const ms = Date.parse(b.at);
		if (!/^-?\d+$/.test(String(b.units)) || !Number.isFinite(ms)) continue;
		const at = { date: new Date(ms).toISOString().slice(0, 10), ms };
		const mine = movements.filter(
			(m) => m.account === b.account && m.asset === b.asset && /^-?\d+$/.test(String(m.units))
		);
		const decimals = commonDecimals([b.decimals, ...mine.map((m) => m.decimals)]);
		const scaled = (/** @type {{ units: string, decimals?: number }} */ x) =>
			decimals !== undefined && isDecimals(x.decimals)
				? scaleUnits(x.units, x.decimals, decimals)
				: BigInt(x.units);
		let booked = 0n;
		for (const m of mine) if (countsBy(m, /** @type {any} */ (at))) booked += scaled(m);
		const reported = scaled(b);
		const difference = reported - booked;
		out.push({
			account: b.account,
			asset: b.asset,
			at: b.at,
			source: b.source,
			...(b.ref ? { ref: b.ref } : {}),
			...(b.reason ? { reason: String(b.reason) } : {}),
			...(decimals !== undefined ? { decimals } : {}),
			reported: reported.toString(),
			booked: booked.toString(),
			difference: difference.toString(),
			ok: difference === 0n
		});
	}
	return out;
}
