// SPDX-License-Identifier: AGPL-3.0-or-later
// One asset, several numbers of decimals: an exchange keeps ten digits of
// what its chain counts in eight, or in eighteen. Quantities are brought to
// one scale before they are added or compared – always up to the largest
// number of decimals, so nothing is ever rounded.

/** More decimals than any asset has (an ERC-20's are a uint8). */
export const MAX_DECIMALS = 255;

/** @param {unknown} d @returns {d is number} */
export const isDecimals = (d) =>
	typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= MAX_DECIMALS;

/**
 * A quantity in the smallest unit of `to` decimals instead of `from`: exact,
 * or an error – fewer decimals only where no digit is lost.
 *
 * @param {string | bigint} units
 * @param {number} from
 * @param {number} to
 * @returns {bigint}
 */
export function scaleUnits(units, from, to) {
	if (!isDecimals(from) || !isDecimals(to)) throw new Error('bad decimals');
	const u = BigInt(units);
	if (to >= from) return u * 10n ** BigInt(to - from);
	const f = 10n ** BigInt(from - to);
	if (u % f !== 0n) throw new Error(`${u} is not exact with ${to} decimals`);
	return u / f;
}

/**
 * The largest number of decimals among them; undefined when none is known.
 *
 * @param {unknown[]} decimals
 * @returns {number | undefined}
 */
export function commonDecimals(decimals) {
	/** @type {number | undefined} */
	let most;
	for (const d of decimals) if (isDecimals(d) && (most === undefined || d > most)) most = d;
	return most;
}

/**
 * Two quantities of one asset on one scale, to compare or to add. Where the
 * decimals of one are not known, both are taken as they are.
 *
 * @param {{ units: string | bigint, decimals?: unknown }} a
 * @param {{ units: string | bigint, decimals?: unknown }} b
 * @returns {[bigint, bigint]}
 */
export function onOneScale(a, b) {
	if (!isDecimals(a.decimals) || !isDecimals(b.decimals)) return [BigInt(a.units), BigInt(b.units)];
	const to = Math.max(a.decimals, b.decimals);
	return [scaleUnits(a.units, a.decimals, to), scaleUnits(b.units, b.decimals, to)];
}
