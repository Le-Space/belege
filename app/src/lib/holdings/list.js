// The Bestandsliste (#1193): the crypto holdings at a balance-sheet date as
// one list, the same for the page, the PDF/A and the CSV, so their numbers
// agree. Numbered like a receipt (`BL-2026-12-31`). Every rate with its
// source and moment; the method, the books' time zone and the cut-off, also
// in UTC. Prepared from the books – the tax adviser decides.
//
// Pure: from a holdings report (report.js).

import { coinOf } from '@le-space/holdings';
import { accountLabel } from '../bank/format.js';
import { ledgerOf } from '../booking/settings.js';
import { formatQuantity } from '../assets/quantity.js';
import { DOCUMENT_LOCALE } from '../i18n/index.js';

/** @typedef {Record<string, any>} Rec */

/**
 * @typedef {object} ListLine one account and asset
 * @property {number} position 1, 2, …
 * @property {string} accountId
 * @property {string} account its label
 * @property {string} ledger its ledger account, '' when none
 * @property {string} asset
 * @property {string} coin what the asset is (coins.js): the symbol, or an unlisted token's key
 * @property {string} name the asset, with its contract where the list has two of its symbol
 * @property {number} decimals
 * @property {string} units
 * @property {import('@le-space/rates/closing-rate').ClosingRate | null} rate
 * @property {number | null} market cents
 * @property {number} costFifo
 * @property {number} costAverage
 * @property {number} cost of the method that counts
 * @property {number | null} value the value to recognise
 * @property {number | null} writeDown everything written down at the date
 * @property {number | null} change < 0 a write-down to book now, > 0 a write-up
 * @property {import('@le-space/holdings/balance-check').BalanceCheck | null} check
 *   the reported balance nearest after the date, compared with the bookings
 */

/**
 * @typedef {object} AssetTotal
 * @property {string} asset
 * @property {string} coin
 * @property {string} name as on the lines; one per coin
 * @property {number} decimals
 * @property {string} units
 * @property {import('@le-space/rates/closing-rate').ClosingRate | null} rate
 * @property {number} cost
 * @property {number} market
 * @property {number} value
 * @property {number} writeDown
 * @property {number} writeDownNow
 * @property {number} writeUp
 * @property {boolean} complete
 */

/**
 * @typedef {object} HoldingsList
 * @property {string} number `BL-<date>`
 * @property {import('@le-space/holdings/cutoff').Cutoff} cutoff
 * @property {'average' | 'fifo'} method
 * @property {'asset' | 'wallet'} scope
 * @property {ListLine[]} lines
 * @property {AssetTotal[]} assets
 * @property {import('@le-space/holdings/value').Totals} total
 * @property {{ fifo: import('@le-space/holdings/value').Totals, average: import('@le-space/holdings/value').Totals }} byMethod
 * @property {{ asset: string, name: string, error: string }[]} missingRates at the date
 * @property {SameSymbol[]} sameSymbol the symbols several coins of the list share
 * @property {string[]} earlier the earlier dates write-downs were carried through
 * @property {Record<string, string>} rateErrors the earlier dates' missing rates
 * @property {import('@le-space/holdings/balance-check').BalanceCheck[]} differences checks that do not add up
 * @property {(Record<string, any> & { label: string, quantity: string })[]} warnings what the
 *   computation reports, each with its account's `label` and, where it has units, its `quantity`
 * @property {(import('./report.js').Absent & { label: string })[]} absent crypto accounts the
 *   list does not have although nothing establishes that they did not exist yet at the date
 *   (first-seen.js): what they held then, if anything, is missing here
 * @property {number} notYet crypto accounts established not to have existed yet at the date
 * @property {{ sum: number, count: number, unknown: number, other: number }} realised the
 *   realised results of the year's disposals by the method (#1224); `other` the sum by the other
 * @property {Release[]} releases the write-downs of the date before that the disposals since
 *   then took with them (#1232), by asset and ledger account; the export books them back
 * @property {number} released their sum, in cents
 * @property {Move[]} moves the write-downs of the date before that own transfers took to an
 *   account on another ledger account since (#1234), by asset and the two ledger accounts; the
 *   export moves them there too
 * @property {import('./foreign.js').ForeignList | null} [foreign] bank accounts in another
 *   currency (#1222), numbered after the crypto rows
 */

/**
 * @typedef {object} SameSymbol coins that share a symbol and nothing else (coins.js)
 * @property {string} symbol
 * @property {{ coin: string, name: string, listed: boolean, accounts: string[] }[]} coins each with
 *   the labels of its accounts in the list
 */

/**
 * @typedef {object} Release what the disposals of one asset on one ledger account released (#1232)
 * @property {string} asset the name, as on the lines
 * @property {string} ledger the ledger account of the accounts the units went out of, '' when none
 * @property {string[]} accounts their labels
 * @property {number} cents by the method that counts, > 0
 * @property {number} count disposals
 */

/**
 * @typedef {object} Move a write-down that went with transferred units to another ledger account (#1234)
 * @property {string} asset the name, as on the lines
 * @property {string} from the ledger account of the accounts the units left, '' when none
 * @property {string} to the ledger account of the accounts they arrived on, '' when none
 * @property {string[]} accounts `<from> → <to>`, their labels
 * @property {string[]} noLedger the labels of those of them without a ledger account
 * @property {number} cents by the method that counts, > 0
 */

/** `BL-2026-12-31` @param {string} date */
export const listNumber = (date) => `BL-${date}`;

/** @param {string} account @param {string} asset */
const positionKey = (account, asset) => `${account}\u0000${asset}`;

/**
 * The Bestandsliste's row numbers: 1, 2, … in the order of the valuation's
 * rows (@le-space/holdings valueHoldings). One numbering for the list and the
 * year's statements, which name the row of their account (#1220), so the two
 * cannot drift.
 *
 * @param {{ account: string, asset: string }[]} rows the valuation's rows
 * @returns {(account: string, asset: string) => number | null}
 */
export function listPositions(rows) {
	const byKey = new Map(
		rows.map((r, i) => [positionKey(String(r.account), String(r.asset)), i + 1])
	);
	return (account, asset) => byKey.get(positionKey(String(account), String(asset))) ?? null;
}

/**
 * @param {import('./report.js').HoldingsReport} report
 * @returns {HoldingsList}
 */
export function holdingsList(report) {
	const { valuation: v, cutoff } = report;
	const m = v.method;
	const nameOf = (/** @type {{ asset: string, coin?: string }} */ x) =>
		report.names.get(coinOf(x)) ?? x.asset;
	/** The check whose balance is nearest after the date, else the latest before it. */
	const checkOf = (/** @type {string} */ account, /** @type {string} */ asset) => {
		const mine = report.checks
			.filter((c) => c.account === account && c.asset === asset)
			.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
		return mine.find((c) => Date.parse(c.at) >= cutoff.ms) ?? mine[mine.length - 1] ?? null;
	};
	const positionOf = listPositions(v.rows);
	const lines = v.rows.map((r) => {
		const a = report.accounts.get(r.account) ?? { id: r.account, name: r.account };
		const rate = report.rates[coinOf(r)];
		return {
			position: /** @type {number} */ (positionOf(r.account, r.asset)),
			accountId: r.account,
			account: accountLabel(a),
			ledger: String(ledgerOf(a) ?? ''),
			asset: r.asset,
			coin: coinOf(r),
			name: nameOf(r),
			decimals: r.decimals,
			units: r.units,
			rate: rate && !('error' in rate) ? rate : null,
			market: r[m].market,
			costFifo: r.fifo.cost,
			costAverage: r.average.cost,
			cost: r[m].cost,
			value: r[m].value,
			writeDown: r[m].writeDown,
			change: r[m].change,
			check: checkOf(r.account, r.asset)
		};
	});
	const assets = Object.entries(v.assets)
		.sort(([a], [b]) => (a < b ? -1 : 1))
		.map(([coin, t]) => {
			const rate = report.rates[coin];
			const name = nameOf({ asset: t.asset, coin });
			return { ...t, coin, name, rate: rate && !('error' in rate) ? rate : null };
		});
	/** @type {Map<string, SameSymbol>} */
	const symbols = new Map();
	for (const a of assets) {
		const mine = lines.filter((l) => l.coin === a.coin);
		if (!mine.length) continue;
		const s = symbols.get(a.asset) ?? { symbol: a.asset, coins: [] };
		s.coins.push({
			coin: a.coin,
			name: a.name,
			listed: report.coins.coin(a.coin).listed,
			accounts: mine.map((l) => l.account)
		});
		symbols.set(a.asset, s);
	}
	/** @type {Map<string, Release>} */
	const releases = new Map();
	for (const d of v.released ?? []) {
		const cents = d.released[m];
		if (cents <= 0) continue;
		const a = report.accounts.get(d.account) ?? { id: d.account, name: d.account };
		const ledger = String(ledgerOf(a) ?? '');
		const key = `${nameOf(d)}\u0000${ledger}`;
		const r = releases.get(key) ?? { asset: nameOf(d), ledger, accounts: [], cents: 0, count: 0 };
		const label = accountLabel(a);
		if (!r.accounts.includes(label)) r.accounts.push(label);
		r.cents += cents;
		r.count++;
		releases.set(key, r);
	}
	// An own transfer is booked at cost (#1234): a write-down made on its units before moves here.
	/** @type {Map<string, Move>} */
	const moves = new Map();
	for (const x of v.moved ?? []) {
		const cents = x.writeDown[m];
		if (cents <= 0) continue;
		const fromAccount = report.accounts.get(x.from) ?? { id: x.from, name: x.from };
		const toAccount = report.accounts.get(x.to) ?? { id: x.to, name: x.to };
		const from = String(ledgerOf(fromAccount) ?? '');
		const to = String(ledgerOf(toAccount) ?? '');
		// On one ledger account there is nothing to move.
		if (from && from === to) continue;
		const key = `${nameOf(x)}\u0000${from}\u0000${to}`;
		const g = moves.get(key) ?? {
			asset: nameOf(x),
			from,
			to,
			accounts: [],
			noLedger: [],
			cents: 0
		};
		const label = `${accountLabel(fromAccount)} → ${accountLabel(toAccount)}`;
		if (!g.accounts.includes(label)) g.accounts.push(label);
		for (const [ledger, a] of /** @type {const} */ ([
			[from, fromAccount],
			[to, toAccount]
		])) {
			if (!ledger && !g.noLedger.includes(accountLabel(a))) g.noLedger.push(accountLabel(a));
		}
		g.cents += cents;
		moves.set(key, g);
	}
	return {
		moves: [...moves.values()].sort((a, b) =>
			`${a.asset} ${a.from} ${a.to}` < `${b.asset} ${b.from} ${b.to}` ? -1 : 1
		),
		releases: [...releases.values()].sort((a, b) =>
			a.asset === b.asset ? (a.ledger < b.ledger ? -1 : 1) : a.asset < b.asset ? -1 : 1
		),
		released: [...releases.values()].reduce((s, r) => s + r.cents, 0),
		number: listNumber(cutoff.date),
		cutoff,
		method: m,
		scope: v.scope,
		lines,
		assets,
		total: v.total,
		byMethod: v.byMethod,
		missingRates: Object.entries(report.rates)
			.filter(([, r]) => 'error' in r)
			.map(([coin, r]) => ({
				asset: coin,
				name: report.names.get(coin) ?? coin,
				error: /** @type {{ error: string }} */ (r).error
			})),
		sameSymbol: [...symbols.values()].filter((s) => s.coins.length > 1),
		earlier: report.earlier,
		rateErrors: report.rateErrors,
		differences: lines.map((l) => l.check).filter((c) => c !== null && !c.ok),
		warnings: v.warnings.map((w) => {
			const x = /** @type {Rec} */ (w);
			const a = x.account ? report.accounts.get(x.account) : null;
			return {
				...x,
				...(x.asset ? { name: nameOf(/** @type {any} */ (x)) } : {}),
				label: a ? accountLabel(a) : String(x.account ?? ''),
				quantity:
					x.units !== undefined && Number.isInteger(x.decimals)
						? formatQuantity(String(x.units).replace('-', ''), x.decimals, x.asset, {
								locale: DOCUMENT_LOCALE
							})
						: ''
			};
		}),
		absent: (report.absent ?? [])
			.map((a) => ({ ...a, label: accountLabel(report.accounts.get(a.account) ?? {}) }))
			.sort((x, y) => x.label.localeCompare(y.label) || x.asset.localeCompare(y.asset)),
		notYet: report.notYet ?? 0,
		realised: {
			sum: report.realised.sum[m],
			count: report.realised.count,
			unknown: report.realised.unknown[m],
			other: report.realised.sum[m === 'fifo' ? 'average' : 'fifo']
		}
	};
}
