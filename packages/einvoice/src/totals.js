// SPDX-License-Identifier: AGPL-3.0-or-later
// The amounts of an e-invoice, in integer units of its currency.
//
// Every sum and product is a BigInt. Strings are only what goes in and comes
// out (JSON has no BigInt), parsed by `toUnits`, which takes nothing but an
// optional sign and digits. No amount is ever a float, so 0.1 + 0.2 cannot
// happen here: an invoice whose lines do not add up to its totals by one cent
// fails EN 16931's own consistency rules (BR-CO-10, BR-CO-15). Quantities are
// scaled to ten-thousandths, and each figure is rounded exactly once, half
// away from zero ("kaufmännisch"), the way German invoices round.
//
// From Le-Space/invoice src/core/money.js at 8d4d6ab (lineNet, vatAmount,
// computeTotals, toUnits); the formatting and parsing for forms stay there.

import { vatCategoryFor } from './tax-modes.js';

const QTY_SCALE = 10_000n;

/**
 * Integer division rounding half away from zero.
 *
 * @param {bigint} numerator
 * @param {bigint} divisor positive
 * @returns {bigint}
 */
export function divRound(numerator, divisor) {
	const negative = numerator < 0n;
	const abs = negative ? -numerator : numerator;
	const quotient = abs / divisor;
	const rounded = (abs - quotient * divisor) * 2n >= divisor ? quotient + 1n : quotient;
	return negative ? -rounded : rounded;
}

/**
 * An amount in the smallest unit, or null when it is not a whole number of
 * them. Numbers are accepted where they are safe integers.
 *
 * @param {unknown} value
 * @returns {bigint | null}
 */
export function toUnits(value) {
	if (typeof value === 'bigint') return value;
	if (typeof value === 'number') return Number.isSafeInteger(value) ? BigInt(value) : null;
	if (typeof value === 'string' && /^-?\d+$/.test(value)) return BigInt(value);
	return null;
}

/** @param {unknown} value */
function units(value) {
	const amount = toUnits(value);
	if (amount === null) throw new Error('An amount must be a whole number of the smallest unit.');
	return amount;
}

/**
 * Net amount of one invoice line (BT-131 = BT-129 × BT-146).
 *
 * @param {number} quantity up to four decimals, e.g. 1.5 hours
 * @param {string | number | bigint} unitPrice net price per unit, in the smallest unit
 * @returns {bigint}
 */
export function lineNet(quantity, unitPrice) {
	const scaledQuantity = BigInt(Math.round(quantity * Number(QTY_SCALE)));
	return divRound(scaledQuantity * units(unitPrice), QTY_SCALE);
}

/**
 * VAT for one rate, taken on the sum of the net amounts at that rate
 * (BT-117 = BT-116 × BT-119 / 100). Per line and added up would be a cent off
 * now and then, and it is the per-rate figure that EN 16931 checks.
 *
 * @param {string | number | bigint} taxable
 * @param {number} ratePercent e.g. 19 or 7
 * @returns {bigint}
 */
export function vatAmount(taxable, ratePercent) {
	const basisPoints = BigInt(Math.round(ratePercent * 100));
	return divRound(units(taxable) * basisPoints, 10_000n);
}

/**
 * @typedef {import('./tax-modes.js').TaxMode} TaxMode
 * @typedef {import('./tax-modes.js').VatCategory} VatCategory
 * @typedef {{ quantity: number, unitPrice: string | number | bigint, vatRate?: number }} PricedLine
 * @typedef {{ category: VatCategory, rate: number, taxable: string, tax: string }} VatBreakdown
 */

/**
 * Line amounts, the VAT breakdown and the totals of an invoice, all in the
 * smallest unit of its currency, as strings.
 *
 * Without allowances or charges the EN 16931 totals collapse to three figures:
 * the sum of line nets (BT-106, equal to BT-109), the VAT total (BT-110) and
 * the gross total (BT-112), which is also the amount due (BT-115).
 *
 * @template {PricedLine} L
 * @param {L[]} lines
 * @param {TaxMode} [taxMode]
 */
export function computeTotals(lines, taxMode = 'standard') {
	const priced = lines.map((line) => {
		const vatRate = taxMode === 'standard' ? Number(line.vatRate ?? 0) : 0;
		return {
			...line,
			vatRate,
			vatCategory: vatCategoryFor(vatRate, taxMode),
			net: lineNet(line.quantity, line.unitPrice)
		};
	});

	/** @type {Map<string, { category: VatCategory, rate: number, taxable: bigint }>} */
	const groups = new Map();
	for (const line of priced) {
		const key = `${line.vatCategory}:${line.vatRate}`;
		const group = groups.get(key) ?? {
			category: line.vatCategory,
			rate: line.vatRate,
			taxable: 0n
		};
		group.taxable += line.net;
		groups.set(key, group);
	}

	const breakdown = [...groups.values()]
		.map((group) => ({ ...group, tax: vatAmount(group.taxable, group.rate) }))
		.sort((a, b) => b.rate - a.rate);

	const net = priced.reduce((sum, line) => sum + line.net, 0n);
	const tax = breakdown.reduce((sum, group) => sum + group.tax, 0n);
	const gross = net + tax;

	return {
		lines: priced.map((line) => ({ ...line, net: line.net.toString() })),
		/** @type {VatBreakdown[]} */
		vatBreakdown: breakdown.map((group) => ({
			category: group.category,
			rate: group.rate,
			taxable: group.taxable.toString(),
			tax: group.tax.toString()
		})),
		net: net.toString(),
		tax: tax.toString(),
		gross: gross.toString(),
		due: gross.toString()
	};
}
