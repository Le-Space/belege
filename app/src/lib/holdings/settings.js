// The settings of the crypto holdings at a balance-sheet date (#1193), kept
// in the sealed settings collection under `holdings`. What the company and
// its tax adviser decide: the books' time zone and the cut-off time, the end
// of the fiscal year, the method of the acquisition cost, which stablecoins
// count as one US dollar, and rates set by hand with their reason.
//
// Belege has no books-wide time zone yet: elsewhere (the monthly export, the
// statements, the booking times shown) Europe/Berlin is assumed. This one
// applies to the balance-sheet date only.

import { isTimeZone } from '@le-space/holdings/cutoff';

export const SETTINGS_KEY = 'holdings';

/**
 * @typedef {object} HoldingsSettings
 * @property {string} timeZone IANA name
 * @property {string} cutoffTime HH:MM:SS
 * @property {string} yearEnd MM-DD, the last day of the fiscal year
 * @property {'average' | 'fifo'} method
 * @property {'asset' | 'wallet'} scope
 * @property {string[]} pegged stablecoins valued as 1 USD
 * @property {Record<string, Record<string, { rate: string, reason: string }>>} manualRates
 *   by balance-sheet date, then asset
 */

/** @type {Readonly<HoldingsSettings>} */
export const DEFAULTS = Object.freeze({
	timeZone: 'Europe/Berlin',
	cutoffTime: '23:59:59',
	yearEnd: '12-31',
	method: 'average',
	scope: 'asset',
	pegged: ['USDC', 'USDT'],
	manualRates: {}
});

const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const YEAR_END = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const RATE = /^\d+(\.\d+)?$/;
const ASSET = /^[A-Za-z0-9.-]{1,20}$/;

/**
 * The stored settings, checked, with the defaults for what is missing or wrong.
 *
 * @param {unknown} raw
 * @returns {HoldingsSettings}
 */
export function holdingsSettings(raw) {
	const r = /** @type {Record<string, any>} */ (raw && typeof raw === 'object' ? raw : {});
	/** @type {HoldingsSettings['manualRates']} */
	const manualRates = {};
	for (const [date, byAsset] of Object.entries(r.manualRates ?? {})) {
		if (!DATE.test(date) || !byAsset || typeof byAsset !== 'object') continue;
		for (const [asset, m] of Object.entries(byAsset)) {
			const reason = String(m?.reason ?? '').trim();
			if (!ASSET.test(asset) || !RATE.test(String(m?.rate ?? '')) || !reason) continue;
			(manualRates[date] ??= {})[asset] = { rate: String(m.rate), reason: reason.slice(0, 500) };
		}
	}
	const time = TIME.test(String(r.cutoffTime ?? '')) ? String(r.cutoffTime) : DEFAULTS.cutoffTime;
	return {
		timeZone: isTimeZone(r.timeZone) ? r.timeZone : DEFAULTS.timeZone,
		cutoffTime: time.length === 5 ? `${time}:00` : time,
		yearEnd: YEAR_END.test(String(r.yearEnd ?? '')) ? String(r.yearEnd) : DEFAULTS.yearEnd,
		method: r.method === 'fifo' ? 'fifo' : 'average',
		scope: r.scope === 'wallet' ? 'wallet' : 'asset',
		pegged: Array.isArray(r.pegged)
			? [...new Set(r.pegged.filter((a) => typeof a === 'string' && ASSET.test(a)))]
			: [...DEFAULTS.pegged],
		manualRates
	};
}

/**
 * The balance-sheet date of a fiscal year: the year it ends in, on the
 * month and day of `yearEnd` (29 Feb falls back to 28 Feb).
 *
 * @param {number} year
 * @param {string} yearEnd MM-DD
 */
export function balanceSheetDate(year, yearEnd) {
	const [m, d] = yearEnd.split('-').map(Number);
	const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
	return `${year}-${String(m).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

/**
 * A rate set by hand for one date and asset, or taken away (null).
 *
 * @param {HoldingsSettings} s
 * @param {string} date
 * @param {string} asset
 * @param {{ rate: string, reason: string } | null} manual
 * @returns {HoldingsSettings}
 */
export function withManualRate(s, date, asset, manual) {
	const byDate = { ...(s.manualRates[date] ?? {}) };
	if (manual) byDate[asset] = { rate: manual.rate, reason: manual.reason.trim() };
	else delete byDate[asset];
	const manualRates = { ...s.manualRates, [date]: byDate };
	if (!Object.keys(byDate).length) delete manualRates[date];
	return holdingsSettings({ ...s, manualRates });
}
