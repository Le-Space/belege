// The balance of every crypto account on every day (#1208), as the page
// /tagessalden shows it: from the bookings (@le-space/holdings `daily`),
// checked against every balance a source reported – an explorer's or Kraken's
// at a month's end, the one the last sync read, and one typed by hand with
// its reason – and valued at the day's rate. Pure: the page asks the bridge
// for the rates the books do not have.
//
// A day ends at 23:59:59 in the books' time zone, the one of the
// balance-sheet date (holdings/settings.js).

import { balancesOn, dailyBalances } from '@le-space/holdings/daily';
import { monthBalancesInBooks } from '../takeover/rule.js';
import { cutoffAt } from '@le-space/holdings/cutoff';
import { marketCents } from '@le-space/holdings/value';
import { accountLabel } from '../bank/format.js';
import { ledgerOf } from '../booking/settings.js';
import { lastDay } from '../export/statement.js';
import { toUnits } from '../assets/quantity.js';
import { bookRates, rateKey, rateSource } from '../wallets/value-chart.js';
import { isCryptoAccount } from './books.js';
import { accountStart, manualStarts } from './first-seen.js';

/** @typedef {Record<string, any>} Rec */

export const DAILY_KEY = 'dailyBalances';

/** The end of a day on this page. */
export const DAY_END = '23:59:59';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UNITS = /^-?\d+$/;

/**
 * @typedef {object} ManualBalance a balance typed by hand for the end of a day
 * @property {string} units the smallest unit
 * @property {string} reason
 */

/**
 * @typedef {object} DailySettings
 * @property {Record<string, Record<string, ManualBalance>>} manual by account id, then date
 * @property {Record<string, import('./first-seen.js').ManualStart>} starts by account id: since when
 *   the account exists, as a person states it (first-seen.js)
 */

/**
 * The stored settings, checked.
 *
 * @param {unknown} raw
 * @returns {DailySettings}
 */
export function dailySettings(raw) {
	const r = /** @type {Rec} */ (raw && typeof raw === 'object' ? raw : {});
	/** @type {DailySettings['manual']} */
	const manual = {};
	for (const [account, byDate] of Object.entries(r.manual ?? {})) {
		if (!byDate || typeof byDate !== 'object' || account.length > 200) continue;
		for (const [date, m] of Object.entries(byDate)) {
			const reason = String(m?.reason ?? '').trim();
			if (!DATE.test(date) || !UNITS.test(String(m?.units ?? '')) || !reason) continue;
			(manual[account] ??= {})[date] = { units: String(m.units), reason: reason.slice(0, 500) };
		}
	}
	return { manual, starts: manualStarts(r.starts) };
}

/**
 * Since when an account exists, stated by hand with a reason, or taken away (null).
 *
 * @param {DailySettings} s
 * @param {string} account
 * @param {import('./first-seen.js').ManualStart | null} m
 * @returns {DailySettings}
 */
export function withManualStart(s, account, m) {
	const starts = { ...s.starts };
	if (m) starts[account] = { on: m.on, reason: m.reason.trim() };
	else delete starts[account];
	return dailySettings({ manual: s.manual, starts });
}

/**
 * A balance typed by hand for one account and day, or taken away (null).
 *
 * @param {DailySettings} s
 * @param {string} account
 * @param {string} date
 * @param {ManualBalance | null} m
 * @returns {DailySettings}
 */
export function withManualBalance(s, account, date, m) {
	const byDate = { ...(s.manual[account] ?? {}) };
	if (m) byDate[date] = { units: m.units, reason: m.reason.trim() };
	else delete byDate[date];
	const manual = { ...s.manual, [account]: byDate };
	if (!Object.keys(byDate).length) delete manual[account];
	return dailySettings({ manual, starts: s.starts });
}

/**
 * Every balance a source reported for a crypto account, and those typed by
 * hand: the source's own at the end of every UTC month it gave one for
 * (`monthBalances`), the one read at the last sync, and the manual ones at
 * the end of their day in the books' time zone.
 *
 * @param {Rec[]} accounts
 * @param {DailySettings} settings
 * @param {string} timeZone
 * @returns {import('@le-space/holdings/balance-check').ReportedBalance[]}
 */
export function reportedDaily(accounts, settings, timeZone) {
	/** @type {import('@le-space/holdings/balance-check').ReportedBalance[]} */
	const out = [];
	for (const a of accounts.filter(isCryptoAccount)) {
		const base = {
			account: String(a.id),
			asset: String(a.asset),
			decimals: Number(a.decimals)
		};
		for (const [month, known] of Object.entries(monthBalancesInBooks(a))) {
			if (!/^\d{4}-\d{2}$/.test(month) || !UNITS.test(String(known?.closing ?? ''))) continue;
			out.push({
				...base,
				units: String(known.closing),
				at: `${lastDay(month)}T23:59:59.999Z`,
				source: ['explorer', 'history'].includes(known.source) ? known.source : 'kraken'
			});
		}
		if (
			typeof a.balance === 'string' &&
			DATE.test(String(a.balanceOn ?? '')) &&
			/^-?\d+(\.\d+)?$/.test(a.balance)
		) {
			out.push({
				...base,
				units: String(toUnits(a.balance, Number(a.decimals))),
				at: `${a.balanceOn}T23:59:59.999Z`,
				source: 'sync'
			});
		}
		for (const [date, m] of Object.entries(settings.manual[String(a.id)] ?? {})) {
			out.push({
				...base,
				units: m.units,
				at: new Date(cutoffAt({ date, time: DAY_END, timeZone }).ms).toISOString(),
				source: 'manual',
				reason: m.reason
			});
		}
	}
	return out;
}

/**
 * The crypto accounts as the daily balances list them, also without a
 * booking, each with its established first appearance (first-seen.js).
 *
 * @param {Rec[]} accounts
 * @param {Record<string, import('./first-seen.js').ManualStart>} [starts]
 */
export const listedAccounts = (accounts, starts = {}) =>
	accounts.filter(isCryptoAccount).map((a) => {
		const start = accountStart(a, starts);
		return {
			account: String(a.id),
			asset: String(a.asset),
			decimals: Number(a.decimals),
			...(start ? { start: start.at ? { at: start.at } : { day: start.day } } : {})
		};
	});

/**
 * What the rates of the crypto accounts go by: per account its rate key
 * (a token by its contract), for bookRates.
 *
 * @param {Rec[]} accounts
 * @returns {{ key: string, asset: string, symbol: string, contract?: string, chain?: string }[]}
 */
export function rateHoldings(accounts) {
	return accounts.filter(isCryptoAccount).map((a) => ({
		key: String(a.id),
		asset: rateKey(a),
		symbol: String(a.asset),
		...(a.kind === 'wallet' && typeof a.tokenContract === 'string'
			? { contract: a.tokenContract.toLowerCase(), chain: String(a.source) }
			: {})
	}));
}

/**
 * @typedef {object} DayLine one account on the date
 * @property {string} accountId
 * @property {string} account its label
 * @property {string} ledger
 * @property {string} asset
 * @property {number} decimals
 * @property {string} units
 * @property {string} change what moved on the day
 * @property {string | null} rate EUR per unit
 * @property {boolean} carried the rate of an earlier booking: the books value this asset themselves
 * @property {number | null} cents
 * @property {import('@le-space/holdings/balance-check').BalanceCheck[]} checks
 */

/**
 * @typedef {object} WithoutLine
 * @property {string} accountId
 * @property {string} account
 * @property {string} asset
 * @property {import('@le-space/holdings/daily').NoBalanceReason | 'no-rate'} reason
 * @property {string | null} first the day of the first booking
 * @property {string | null} start the day it first appeared, where established
 * @property {'takeover' | 'chain' | 'ledger' | 'manual' | null} startSource who established it
 * @property {string} startReason a person's reason, '' otherwise
 */

/**
 * @typedef {object} DayView
 * @property {string} date
 * @property {string} timeZone
 * @property {string} instant the end of the day, UTC
 * @property {DayLine[]} lines
 * @property {WithoutLine[]} without accounts with no balance on the date, or none in euros.
 *   `not-yet` – the account is established not to have existed on the date – is nothing
 *   missing; the page shows those apart, quietly
 * @property {number} totalCents of the lines with a rate
 * @property {boolean} complete every line has a rate
 */

/**
 * The balances of all crypto accounts at the end of one day.
 *
 * @param {object} p
 * @param {import('@le-space/holdings/holdings').Movement[]} p.movements
 * @param {Rec[]} p.accounts
 * @param {Rec[]} p.transactions for the rates the books already use
 * @param {DailySettings} p.settings
 * @param {string} p.date
 * @param {string} p.timeZone
 * @param {Map<string, string>} [p.fetched] `<rate key>@<day>` → EUR per unit
 * @returns {DayView}
 */
export function dayView({ movements, accounts, transactions, settings, date, timeZone, fetched }) {
	const byId = new Map(accounts.map((a) => [String(a.id), a]));
	const on = balancesOn({
		movements,
		date,
		timeZone,
		time: DAY_END,
		balances: reportedDaily(accounts, settings, timeZone),
		accounts: listedAccounts(accounts, settings.starts)
	});
	const holdings = rateHoldings(accounts);
	const keyOf = new Map(holdings.map((h) => [h.key, h.asset]));
	const source = rateSource({
		books: bookRates(/** @type {any} */ (holdings), transactions),
		fetched: fetched ?? new Map()
	});
	/** @type {DayView['without']} */
	const without = on.without.map((w) => {
		const start = accountStart(byId.get(w.account) ?? {}, settings.starts);
		return {
			accountId: w.account,
			account: accountLabel(byId.get(w.account) ?? {}),
			asset: w.asset,
			reason: w.reason,
			first: w.first,
			start: w.start,
			startSource: start?.source ?? null,
			startReason: start?.reason ?? ''
		};
	});
	/** @type {DayLine[]} */
	const lines = [];
	let totalCents = 0;
	let complete = true;
	for (const r of on.rows) {
		const a = byId.get(r.account);
		const decimals = r.decimals ?? Number(a?.decimals ?? 0);
		const key = keyOf.get(r.account) ?? r.asset;
		const empty = BigInt(r.units) === 0n;
		const rate = empty ? null : source.rate(key, date);
		const carried = rate !== null && source.carried.has(key);
		const cents = empty ? 0 : rate === null ? null : marketCents(BigInt(r.units), decimals, rate);
		if (cents === null) {
			complete = false;
			without.push({
				accountId: r.account,
				account: accountLabel(a ?? {}),
				asset: r.asset,
				reason: 'no-rate',
				first: r.first,
				start: r.start,
				startSource: null,
				startReason: ''
			});
		} else totalCents += cents;
		lines.push({
			accountId: r.account,
			account: accountLabel(a ?? {}),
			ledger: String(ledgerOf(a) ?? ''),
			asset: r.asset,
			decimals,
			units: r.units,
			change: r.change,
			rate,
			carried,
			cents,
			checks: r.checks
		});
	}
	const byLabel = (
		/** @type {{ account: string, asset: string }} */ x,
		/** @type {{ account: string, asset: string }} */ y
	) => x.account.localeCompare(y.account) || x.asset.localeCompare(y.asset);
	return {
		date,
		timeZone,
		instant: new Date(on.cutoff.ms).toISOString(),
		lines: lines.sort(byLabel),
		without: without.sort(byLabel),
		totalCents,
		complete
	};
}

/**
 * The rates a day view still needs from the bridge: one per asset that has a
 * balance and no rate from the books.
 *
 * @param {DayView} view
 * @param {Rec[]} accounts
 * @param {Map<string, string>} fetched
 * @returns {import('../wallets/value-chart.js').RateNeed[]}
 */
export function dayRateNeeds(view, accounts, fetched) {
	const holdings = new Map(rateHoldings(accounts).map((h) => [h.key, h]));
	/** @type {Map<string, import('../wallets/value-chart.js').RateNeed>} */
	const out = new Map();
	for (const l of view.lines) {
		const h = holdings.get(l.accountId);
		if (!h || l.rate !== null || BigInt(l.units) === 0n) continue;
		if (fetched.has(`${h.asset}@${view.date}`) || out.has(h.asset)) continue;
		out.set(h.asset, {
			key: h.asset,
			symbol: h.symbol,
			day: view.date,
			...(h.contract ? { contract: h.contract, chain: h.chain } : {})
		});
	}
	return [...out.values()];
}

/**
 * @typedef {object} AccountDay
 * @property {string} date
 * @property {string | null} units null: before the first booking
 * @property {string} change
 * @property {number} count bookings on the day
 * @property {string | null} rate
 * @property {number | null} cents
 * @property {import('@le-space/holdings/balance-check').BalanceCheck[]} checks
 */

/**
 * @typedef {object} AccountView
 * @property {string} accountId
 * @property {string} account
 * @property {string} asset
 * @property {number} decimals of every quantity of the view
 * @property {number} accountDecimals the account's own: what a balance typed by hand is kept in
 * @property {string | null} first
 * @property {string} from
 * @property {string} to
 * @property {string} timeZone
 * @property {AccountDay[]} days newest first
 * @property {boolean} carried some rate is that of an earlier booking
 */

/**
 * One account's balance on every day of a period.
 *
 * @param {object} p
 * @param {import('@le-space/holdings/holdings').Movement[]} p.movements
 * @param {Rec[]} p.accounts
 * @param {Rec[]} p.transactions
 * @param {DailySettings} p.settings
 * @param {string} p.accountId
 * @param {string} p.from
 * @param {string} p.to
 * @param {string} p.timeZone
 * @param {Map<string, string>} [p.fetched]
 * @returns {AccountView | null}
 */
export function accountView({
	movements,
	accounts,
	transactions,
	settings,
	accountId,
	from,
	to,
	timeZone,
	fetched
}) {
	const a = accounts.find((x) => String(x.id) === accountId);
	if (!a || !isCryptoAccount(a)) return null;
	const all = dailyBalances({
		movements: movements.filter((m) => m.account === accountId),
		from,
		to,
		timeZone,
		time: DAY_END,
		balances: reportedDaily([a], settings, timeZone),
		accounts: listedAccounts([a], settings.starts)
	});
	const s = all.series.find((x) => x.account === accountId && x.asset === a.asset);
	if (!s) return null;
	const holdings = rateHoldings([a]);
	const key = holdings[0].asset;
	const source = rateSource({
		books: bookRates(
			/** @type {any} */ (holdings),
			transactions.filter((tx) => String(tx.accountId) === accountId)
		),
		fetched: fetched ?? new Map()
	});
	const decimals = s.decimals ?? Number(a.decimals);
	const days = s.days.map((d) => {
		const rate = d.units === null || BigInt(d.units) === 0n ? null : source.rate(key, d.date);
		return {
			date: d.date,
			units: d.units,
			change: d.change,
			count: d.count,
			rate,
			cents:
				d.units === null
					? null
					: BigInt(d.units) === 0n
						? 0
						: rate === null
							? null
							: marketCents(BigInt(d.units), decimals, rate),
			checks: d.checks
		};
	});
	return {
		accountId,
		account: accountLabel(a ?? {}),
		asset: String(a.asset),
		decimals,
		accountDecimals: Number(a.decimals),
		first: s.first,
		from,
		to,
		timeZone,
		days: days.reverse(),
		carried: source.carried.size > 0
	};
}

/**
 * The rates an account view still needs from the bridge: every day with a
 * balance and no rate, newest first.
 *
 * @param {AccountView} view
 * @param {Rec[]} accounts
 * @returns {import('../wallets/value-chart.js').RateNeed[]}
 */
export function accountRateNeeds(view, accounts) {
	const h = rateHoldings(accounts.filter((a) => String(a.id) === view.accountId))[0];
	if (!h) return [];
	return view.days
		.filter((d) => d.units !== null && BigInt(d.units) !== 0n && d.rate === null)
		.map((d) => ({
			key: h.asset,
			symbol: h.symbol,
			day: d.date,
			...(h.contract ? { contract: h.contract, chain: h.chain } : {})
		}));
}

/** The month of a date, as a period up to `today` at the latest. @param {string} date @param {string} today */
export function monthPeriod(date, today) {
	const month = date.slice(0, 7);
	const end = lastDay(month);
	return {
		from: `${month}-01`,
		to: end < today ? end : today < `${month}-01` ? `${month}-01` : today
	};
}
