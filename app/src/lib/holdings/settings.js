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
	method: 'average',
	scope: 'asset',
	pegged: ['USDC', 'USDT'],
	manualRates: {}
});

const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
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
		method: r.method === 'fifo' ? 'fifo' : 'average',
		scope: r.scope === 'wallet' ? 'wallet' : 'asset',
		pegged: Array.isArray(r.pegged)
			? [...new Set(r.pegged.filter((a) => typeof a === 'string' && ASSET.test(a)))]
			: [...DEFAULTS.pegged],
		manualRates
	};
}

/**
 * The balance-sheet date of a fiscal year: its last day. The fiscal year is
 * the books' own (the DATEV settings' start month, year/year.js), named by
 * the calendar year it starts in: with a start in July, 2025 ends on
 * 30 June 2026.
 *
 * @param {number} year
 * @param {number} [startMonth] 1–12
 */
export function balanceSheetDate(year, startMonth = 1) {
	const endYear = startMonth === 1 ? year : year + 1;
	const endMonth = startMonth === 1 ? 12 : startMonth - 1;
	const last = new Date(Date.UTC(endYear, endMonth, 0)).getUTCDate();
	return `${endYear}-${String(endMonth).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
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
