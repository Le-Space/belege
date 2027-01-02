// The settings of the crypto holdings at a balance-sheet date (#1193), kept
// in the sealed settings collection under `holdings`. What the company and
// its tax adviser decide: the books' time zone and the cut-off time, the end
// of the fiscal year, which stablecoins count as one US dollar, and rates set
// by hand with their reason.
//
// The method of the acquisition cost is a setting of the books (#1224):
// Einstellungen → Buchhaltung (DATEV), `cryptoCostMethod` (booking/settings.js).
// The Bestandsliste, the yearly statement and the export all read it through
// `costMethodOf`. Books that chose a method here before keep it until one is
// chosen there; books that chose none get FIFO.
//
// For bank accounts in another currency (#1222): whether the exchange
// difference at the date is only shown or also gives DATEV lines.
//
// The accounts of the write-down/write-up and of the exchange difference
// were set here until #1230; they are saved in Einstellungen → Buchhaltung
// now (year-end-accounts.js). What was set here stays stored as it was –
// `datevAccounts`, `fx.gainAccount`, `fx.lossAccount` – so it can move there
// unchanged; this page no longer edits it.
//
// The time zone is the books' for the cut as a whole (#1236): the export, the
// statements and the realised result take a chain or exchange movement's day
// in it (books-day.js), so they cut where the Bestandsliste cuts. The booking
// times shown still assume Europe/Berlin.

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
 *   by balance-sheet date, then coin (coins.js); one set for a symbol before unlisted tokens had
 *   keys of their own is the listed asset's (closing-rates.js)
 * @property {{ writeDown: string, writeUp: string }} datevAccounts the write-down accounts set
 *   here before #1230; kept for year-end-accounts.js to move, not used otherwise
 * @property {FxSettings} fx bank accounts in another currency (#1222)
 */

/**
 * @typedef {object} FxSettings
 * @property {'show' | 'datev'} difference the exchange difference at the date: only shown,
 *   or also as DATEV lines
 * @property {string} gainAccount the gain account set here before #1230; kept, as datevAccounts
 * @property {string} lossAccount the loss account set here before #1230; kept, as datevAccounts
 */

/** @type {Readonly<HoldingsSettings>} */
export const DEFAULTS = Object.freeze({
	timeZone: 'Europe/Berlin',
	cutoffTime: '23:59:59',
	method: 'fifo',
	scope: 'asset',
	pegged: ['USDC', 'USDT'],
	manualRates: {},
	datevAccounts: Object.freeze({ writeDown: '', writeUp: '' }),
	fx: Object.freeze({ difference: 'show', gainAccount: '', lossAccount: '' })
});

const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const RATE = /^\d+(\.\d+)?$/;
const ASSET = /^[A-Za-z0-9.-]{1,20}$/;
/** A coin (coins.js): an asset, or an unlisted token `<symbol>@<chain>:<contract>`. */
const COIN = /^[^\s@|]{1,40}@[a-z0-9-]{1,20}:[^\s:|]{3,128}$/;

/**
 * The cost method of the books (#1224): the one chosen in the DATEV settings;
 * else one the holdings' settings were saved with before it moved there (a
 * choice the books made, kept as it is); else FIFO.
 *
 * @param {unknown} datev the stored DATEV settings, raw or cleaned
 * @param {unknown} [holdings] the stored holdings settings, raw
 * @returns {'fifo' | 'average'}
 */
export function costMethodOf(datev, holdings = null) {
	const chosen = /** @type {any} */ (datev)?.cryptoCostMethod;
	if (chosen === 'fifo' || chosen === 'average') return chosen;
	const before = /** @type {any} */ (holdings)?.method;
	if (before === 'fifo' || before === 'average') return before;
	return 'fifo';
}

/**
 * The stored settings, checked, with the defaults for what is missing or wrong.
 * The method is the books' (`costMethodOf`): pass the DATEV settings.
 *
 * @param {unknown} raw
 * @param {unknown} [datev] the stored DATEV settings
 * @returns {HoldingsSettings}
 */
export function holdingsSettings(raw, datev = null) {
	const r = /** @type {Record<string, any>} */ (raw && typeof raw === 'object' ? raw : {});
	/** @type {HoldingsSettings['manualRates']} */
	const manualRates = {};
	for (const [date, byAsset] of Object.entries(r.manualRates ?? {})) {
		if (!DATE.test(date) || !byAsset || typeof byAsset !== 'object') continue;
		for (const [asset, m] of Object.entries(byAsset)) {
			const reason = String(m?.reason ?? '').trim();
			if (!(ASSET.test(asset) || COIN.test(asset)) || !RATE.test(String(m?.rate ?? '')) || !reason)
				continue;
			(manualRates[date] ??= {})[asset] = { rate: String(m.rate), reason: reason.slice(0, 500) };
		}
	}
	const account = (/** @type {unknown} */ v) => {
		const t = String(v ?? '').trim();
		return /^\d{4,8}$/.test(t) ? t : '';
	};
	const time = TIME.test(String(r.cutoffTime ?? '')) ? String(r.cutoffTime) : DEFAULTS.cutoffTime;
	return {
		timeZone: isTimeZone(r.timeZone) ? r.timeZone : DEFAULTS.timeZone,
		cutoffTime: time.length === 5 ? `${time}:00` : time,
		method: costMethodOf(datev, r),
		scope: r.scope === 'wallet' ? 'wallet' : 'asset',
		pegged: Array.isArray(r.pegged)
			? [...new Set(r.pegged.filter((a) => typeof a === 'string' && ASSET.test(a)))]
			: [...DEFAULTS.pegged],
		manualRates,
		datevAccounts: {
			writeDown: account(r.datevAccounts?.writeDown),
			writeUp: account(r.datevAccounts?.writeUp)
		},
		fx: {
			difference: r.fx?.difference === 'datev' ? 'datev' : 'show',
			gainAccount: account(r.fx?.gainAccount),
			lossAccount: account(r.fx?.lossAccount)
		}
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
 * A rate set by hand for one date and coin, or taken away (null).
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
	return holdingsSettings({ ...s, manualRates }, { cryptoCostMethod: s.method });
}

/**
 * What the Bestandsliste writes back under `holdings`: everything but the
 * method, which is the DATEV settings' now – except a method the books chose
 * here before (`stored.method`), which stays until one is chosen there.
 *
 * @param {HoldingsSettings} s
 * @param {unknown} stored the raw value read before
 */
export function holdingsToStore(s, stored) {
	const rest = /** @type {Partial<HoldingsSettings>} */ ({ ...s });
	delete rest.method;
	const before = /** @type {any} */ (stored)?.method;
	return before === 'fifo' || before === 'average' ? { ...rest, method: before } : rest;
}
