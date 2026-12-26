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
// difference at the date is only shown or also gives DATEV lines, and on
// which accounts.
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
 * @property {{ writeDown: string, writeUp: string }} datevAccounts the expense account for the
 *   write-down and the income account for the write-up in the DATEV export (#1221); '' until set –
 *   proposals in ACCOUNT_PROPOSALS, the tax adviser decides
 * @property {FxSettings} fx bank accounts in another currency (#1222)
 */

/**
 * @typedef {object} FxSettings
 * @property {'show' | 'datev'} difference the exchange difference at the date: only shown,
 *   or also as DATEV lines
 * @property {string} gainAccount income account for an exchange gain, '' until set
 * @property {string} lossAccount expense account for an exchange loss, '' until set
 */

/**
 * Proposals for the two accounts of the exchange difference (#1222), to be
 * confirmed with the tax adviser – none of them is "the right one".
 */
export const FX_ACCOUNT_PROPOSALS = Object.freeze({
	skr03: Object.freeze({ gain: '2660', loss: '2150' }),
	skr04: Object.freeze({ gain: '4840', loss: '6880' })
});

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

/**
 * Proposals for the two accounts of the write-down and write-up (#1221), to
 * be confirmed with the tax adviser – none of them is set by itself:
 *   SKR 03 4880 "Abschreibungen auf Umlaufvermögen außer Vorräte und
 *     Wertpapiere des UV (soweit unübliche Höhen)", 2715 "Erträge aus
 *     Zuschreibungen des Umlaufvermögens"
 *   SKR 04 6280 "Abschreibungen auf Vermögensgegenstände des Umlaufvermögens
 *     (soweit unübliche Höhen)", 4915 "Erträge aus Zuschreibungen des
 *     Umlaufvermögens"
 * Whether a write-down in the usual amount belongs on another account (and
 * which, for crypto) is exactly what the tax adviser decides. The person's
 * imported chart may name its own (chartProposal).
 */
export const ACCOUNT_PROPOSALS = Object.freeze({
	skr03: Object.freeze({ writeDown: '4880', writeUp: '2715' }),
	skr04: Object.freeze({ writeDown: '6280', writeUp: '4915' })
});

/**
 * The accounts the person's imported chart names for a write-down on and a
 * write-up of current assets, '' where it names none: the first account
 * whose name says "Abschreibung … Umlaufvermögen" (not receivables, stock or
 * securities) and "Zuschreibung … Umlaufvermögen".
 *
 * @param {{ accounts: { number: string, name: string }[] } | null | undefined} chart
 * @returns {{ writeDown: string, writeUp: string }}
 */
export function chartProposal(chart) {
	const accounts = chart?.accounts ?? [];
	// "außer Vorräte und Wertpapiere" is the general one; one *on* receivables, stock or securities is not.
	const other = (/** @type {string} */ name) =>
		/forderung|vorr.te|wertpapier/i.test(name) && !/au(\u00df|ss)er/i.test(name);
	const down = accounts.find(
		(a) => /abschreibung/i.test(a.name) && /umlaufverm/i.test(a.name) && !other(a.name)
	);
	const up = accounts.find((a) => /zuschreibung/i.test(a.name) && /umlaufverm/i.test(a.name));
	return { writeDown: down?.number ?? '', writeUp: up?.number ?? '' };
}

/**
 * The accounts the person's imported chart names for an exchange gain and an
 * exchange loss (#1222), '' where it names none: the first account whose name
 * says "Erträge … Kursdifferenz" or "Aufwendungen … Kursdifferenz" (also
 * "Währungsumrechnung"). As chartProposal for the write-down: a proposal, the
 * tax adviser decides.
 *
 * @param {{ accounts: { number: string, name: string }[] } | null | undefined} chart
 * @returns {{ gain: string, loss: string }}
 */
export function fxChartProposal(chart) {
	const accounts = chart?.accounts ?? [];
	const fx = (/** @type {string} */ name) => /kursdifferenz|w.hrungsumrechnung/i.test(name);
	const gain = accounts.find((a) => fx(a.name) && /ertr.g/i.test(a.name));
	const loss = accounts.find((a) => fx(a.name) && /aufwend/i.test(a.name));
	return { gain: gain?.number ?? '', loss: loss?.number ?? '' };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const RATE = /^\d+(\.\d+)?$/;
const ASSET = /^[A-Za-z0-9.-]{1,20}$/;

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
			if (!ASSET.test(asset) || !RATE.test(String(m?.rate ?? '')) || !reason) continue;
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
