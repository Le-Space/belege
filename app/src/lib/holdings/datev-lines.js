// The write-down and write-up of the crypto holdings at the balance-sheet
// date as DATEV booking lines (#1221): from a Bestandsliste (list.js), the
// same figures, no second computation. Dated at the balance-sheet date; each
// line names the list and its rows as its receipt (`BL-2026-12-31/1+3`), so
// the auditor finds the calculation.
//
//   write-down: the crypto account's ledger account (H) ↔ the expense account
//   write-up:   the crypto account's ledger account (S) ↔ the income account
//   release:    the crypto account's ledger account (S) ↔ the account of a
//               realised gain (#1232). Units written down at the date before
//               and gone since: their disposal's result is booked against
//               cost (export/plan.js), so the write-down would be counted a
//               second time and the ledger account stay below the "Ansatz"
//               by it. One line per asset and ledger account gives it back,
//               in the fiscal year of the disposals. It is booked here, not
//               with the disposal, because it needs the closing rates of the
//               date before, which only the Bestandsliste has.
//   move:       the receiving account's ledger account (H) ↔ the sending
//               account's (#1234). An own transfer is booked at the cost of
//               the units it moves (export/plan.js), never at their written-
//               down value – the month's export does not know a write-down.
//               So a write-down made on those units at the date before stays
//               on the sender's ledger account, which ends below nothing, and
//               the receiver's stands above its "Ansatz" by it. One line per
//               asset and pair of ledger accounts moves it after the units.
//               No income or expense: between two balance-sheet accounts.
//
// Which lines:
//   - scope "per asset" (the default): one line per asset and ledger account.
//     All accounts holding an asset on one ledger account (the usual case)
//     give one line, the asset's change as the list totals it. Spread over
//     several ledger accounts, each gets the sum of the list's own rows on it
//     (the "Ab-/Zuschreibung" column, which the list already splits by units,
//     @le-space/holdings valueHoldings): so every line can be ticked off
//     against the printed rows. No split is computed here. The list splits an
//     asset's cost and value over its accounts by their units, the ledger
//     accounts carry what was booked on each: with the scope "per asset" the
//     ledger accounts of one asset add up to the asset's "Ansatz", a single
//     one need not equal its rows. With one ledger account per asset, or with
//     the scope "per wallet", each ledger account carries its rows' "Ansatz" –
//     own transfers are booked at cost (#1234, #1235), so they change neither.
//   - scope "per wallet": every row is its own item, so one line per row.
//
// Nothing is booked before the cut-off has passed, while a closing rate (or
// an earlier date's rate the carried write-down depends on) is missing, while
// an account holding crypto has no ledger account, or while the two accounts
// (and, with a release, the accounts of the realised result) were never
// saved in Einstellungen → Buchhaltung (#1230). Which accounts
// are right is the tax adviser's call: the settings only propose
// (year-end-accounts.js).
//
// Each line once per file: the lines are a function of the list and carry its
// number and rows as their key, so a second export for the same cut-off gives
// the same lines from the same list, and mergeYearEndLines never adds a key
// twice to one Buchungsstapel. It does not protect a second import (#1240): a
// new export is the whole batch again. What an export contained is kept, and
// the export page names what differs (#1238, export/record.js).
//
// Pure. The DATEV texts are German like the rest of the Buchungsstapel (#192).

// The DATEV format is German (#192): the posting texts below are German.
/* eslint-disable belege/no-german -- the DATEV format is German (#192) */

import { RECEIPT_FIELD, buchungsstapel } from '../export/datev.js';

/** @typedef {import('./list.js').HoldingsList} HoldingsList */
/** @typedef {import('./list.js').ListLine} ListLine */
/** @typedef {import('../export/datev.js').BookingLine} BookingLine */

/**
 * @typedef {object} YearEndLine one line for the Buchungsstapel, with the key
 *   that makes it unique (#1221)
 * @property {string} key the list's number and rows, `BL-2026-12-31/1+3`
 * @property {BookingLine} line
 */

/**
 * @typedef {object} ValuationLine
 * @property {string} key
 * @property {'writeDown' | 'writeUp' | 'release' | 'move'} kind
 * @property {string} asset
 * @property {string} ledger the crypto account's ledger account
 * @property {number} cents > 0
 * @property {number[]} positions the list's rows; none for a release or a move
 * @property {{ reason: string } | null} manual the closing rate was set by hand
 * @property {BookingLine} line
 */

/**
 * @typedef {'not-yet' | 'missing-rates' | 'earlier-rates' | 'no-ledger' | 'no-accounts'} Blocker
 */

/**
 * @typedef {object} ValuationLines
 * @property {string} list the list's number
 * @property {ValuationLine[]} lines empty when blocked or nothing to book
 * @property {Blocker[]} blocked why nothing is booked
 * @property {string[]} noLedger the accounts holding crypto without a ledger account
 */

/** `2026-12-31` → `31.12.2026` @param {string} iso */
const germanDate = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

/** `1, 3` / `1+3` @param {number[]} positions @param {string} sep */
const rows = (positions, sep) => positions.join(sep);

/**
 * Belegfeld 1: the list's number and rows, as long as DATEV takes it; else
 * the list's number alone (the rows are in the Beleginfo anyway).
 *
 * @param {string} number
 * @param {number[]} positions
 */
export function receiptField(number, positions) {
	const full = `${number}/${rows(positions, '+')}`;
	return RECEIPT_FIELD.test(full) ? full : number;
}

/**
 * @param {object} p
 * @param {'writeDown' | 'writeUp'} p.kind
 * @param {string} p.asset
 * @param {string} p.date
 * @param {number[]} p.positions
 * @param {{ reason: string } | null} p.manual
 */
function postingText({ kind, asset, date, positions, manual }) {
	const what = kind === 'writeDown' ? 'Abschreibung' : 'Zuschreibung';
	const base = `${what} ${asset} ${germanDate(date)} BL Z. ${rows(positions, '+')}`;
	return (manual ? `${base}; Kurs manuell: ${manual.reason}` : base).slice(0, 60).trimEnd();
}

/**
 * The rate of an asset set by hand, with its reason, or null.
 *
 * @param {HoldingsList} list
 * @param {string} asset
 */
function manualOf(list, asset) {
	const r = list.assets.find((a) => a.asset === asset)?.rate;
	return r && (r.source === 'manual' || r.basis === 'manual')
		? { reason: String(r.reason ?? '').trim() }
		: null;
}

/**
 * @param {object} p
 * @param {HoldingsList} p.list
 * @param {{ writeDown: string, writeUp: string } | null} p.accounts the expense and income
 *   accounts as saved (year-end-accounts.js); null while never saved
 * @param {{ gain: string, loss: string } | null} [p.realised] the accounts of the realised
 *   result as saved; a release (#1232) goes to `gain`
 * @param {Date} [p.now] the cut-off must have passed
 * @returns {ValuationLines}
 */
export function valuationLines({ list, accounts, realised = null, now = new Date() }) {
	/** @type {Blocker[]} */
	const blocked = [];
	const held = list.lines.filter((l) => BigInt(l.units) > 0n || (l.change ?? 0) !== 0);
	const releases = (list.releases ?? []).filter((r) => r.cents > 0);
	const moves = (list.moves ?? []).filter((x) => x.cents > 0);
	const noLedger = [
		...new Set([
			...held.filter((l) => !l.ledger).map((l) => l.account),
			...releases.filter((r) => !r.ledger).flatMap((r) => r.accounts),
			...moves.flatMap((x) => x.noLedger)
		])
	];
	if (now.getTime() <= list.cutoff.ms) blocked.push('not-yet');
	if (list.missingRates.length || held.some((l) => l.change === null))
		blocked.push('missing-rates');
	if (Object.keys(list.rateErrors).length) blocked.push('earlier-rates');
	if (noLedger.length) blocked.push('no-ledger');
	const valid = (/** @type {string} */ a) => /^\d{4,8}$/.test(String(a ?? ''));
	if (
		!accounts ||
		!valid(accounts.writeDown) ||
		!valid(accounts.writeUp) ||
		(releases.length > 0 && !valid(realised?.gain ?? ''))
	)
		blocked.push('no-accounts');
	if (blocked.length || !accounts) return { list: list.number, lines: [], blocked, noLedger };

	/** @type {Map<string, { asset: string, ledger: string, cents: number, positions: number[] }>} */
	const groups = new Map();
	for (const l of held) {
		const change = /** @type {number} */ (l.change);
		const key = list.scope === 'wallet' ? `${l.position}` : `${l.asset}\u0000${l.ledger}`;
		const g = groups.get(key) ?? { asset: l.asset, ledger: l.ledger, cents: 0, positions: [] };
		g.cents += change;
		g.positions.push(l.position);
		groups.set(key, g);
	}
	const date = list.cutoff.date;
	/** @type {ValuationLine[]} */
	const lines = [];
	for (const g of groups.values()) {
		if (g.cents === 0) continue;
		const kind = g.cents < 0 ? 'writeDown' : 'writeUp';
		const positions = [...g.positions].sort((a, b) => a - b);
		const manual = manualOf(list, g.asset);
		const receiptNumber = receiptField(list.number, positions);
		/** @type {{ kind: string, text: string }[]} */
		const info = [];
		if (manual) info.push({ kind: 'Kurs manuell', text: manual.reason });
		lines.push({
			key: `${list.number}/${rows(positions, '+')}`,
			kind,
			asset: g.asset,
			ledger: g.ledger,
			cents: Math.abs(g.cents),
			positions,
			manual,
			line: {
				// From the crypto account's view: a write-down lowers it (H), a write-up raises it (S).
				amountCents: g.cents,
				currency: 'EUR',
				account: g.ledger,
				contra: kind === 'writeDown' ? accounts.writeDown : accounts.writeUp,
				taxKey: '',
				date,
				receiptNumber,
				text: postingText({ kind, asset: g.asset, date, positions, manual }),
				receiptInfo: `Bestandsliste ${list.number}, Zeile ${rows(positions, ', ')}`,
				...(info.length ? { info } : {})
			}
		});
	}
	lines.sort((a, b) => a.positions[0] - b.positions[0]);
	for (const r of releases) {
		const text = `Auflösung Abschr. Abgänge ${r.asset} ${germanDate(date)}`;
		lines.push({
			key: `${list.number}/A/${r.asset}/${r.ledger}`,
			kind: 'release',
			asset: r.asset,
			ledger: r.ledger,
			cents: r.cents,
			positions: [],
			manual: null,
			line: {
				// The ledger account gets back what the disposals' results (against cost) took too much.
				amountCents: r.cents,
				currency: 'EUR',
				account: r.ledger,
				contra: String(realised?.gain),
				taxKey: '',
				date,
				receiptNumber: list.number,
				text: text.slice(0, 60).trimEnd(),
				receiptInfo: `Bestandsliste ${list.number}, Abgänge seit dem Vorjahresstichtag`,
				info: [
					{
						kind: 'Auflösung',
						text: `Abschreibung des Vorjahres auf ${r.count} ${r.count === 1 ? 'Abgang' : 'Abgänge'}: ${r.accounts.join(', ')}`.slice(
							0,
							210
						)
					}
				]
			}
		});
	}
	for (const x of moves) {
		const text = `Umbuchung Abschr. Vorjahr ${x.asset} ${germanDate(date)}`;
		lines.push({
			key: `${list.number}/U/${x.asset}/${x.from}/${x.to}`,
			kind: 'move',
			asset: x.asset,
			ledger: x.to,
			cents: x.cents,
			positions: [],
			manual: null,
			line: {
				// The write-down follows the units: off the sender's ledger account, onto the receiver's.
				amountCents: -x.cents,
				currency: 'EUR',
				account: x.to,
				contra: x.from,
				taxKey: '',
				date,
				receiptNumber: list.number,
				text: text.slice(0, 60).trimEnd(),
				receiptInfo: `Bestandsliste ${list.number}, eigene Umbuchungen seit dem Vorjahresstichtag`,
				info: [
					{
						kind: 'Umbuchung',
						text: `Abschreibung des Vorjahres auf umgebuchte Einheiten: ${x.accounts.join(', ')}`.slice(
							0,
							210
						)
					}
				]
			}
		});
	}
	return { list: list.number, lines, blocked, noLedger };
}

/**
 * Lines added to a Buchungsstapel, each key once: what is there already
 * stays, a line with a key seen before is left out.
 *
 * @param {YearEndLine[]} existing
 * @param {YearEndLine[]} more
 * @returns {YearEndLine[]}
 */
export function mergeYearEndLines(existing, more) {
	const seen = new Set(existing.map((l) => l.key));
	const out = [...existing];
	for (const l of more) {
		if (seen.has(l.key)) continue;
		seen.add(l.key);
		out.push(l);
	}
	return out;
}

/**
 * The lines as a Buchungsstapel of their own, for the download on the
 * holdings page: the month of the balance-sheet date, named after the list.
 *
 * @param {object} p
 * @param {string} p.number the list's number
 * @param {string} p.date the balance-sheet date
 * @param {YearEndLine[]} p.lines
 * @param {import('../booking/settings.js').DatevSettings} p.settings
 * @param {Date} p.created
 * @returns {{ csv: string, fileName: string }}
 */
export function valuationStapel({ number, date, lines, settings, created }) {
	return {
		csv: buchungsstapel({
			settings,
			month: date.slice(0, 7),
			created,
			label: `Bewertung ${number}`,
			lines: mergeYearEndLines([], lines).map((l) => l.line)
		}),
		fileName: `EXTF_Buchungsstapel_Bewertung_${number}.csv`
	};
}

/**
 * Whether a month's DATEV export carries the balance-sheet date's lines: the
 * last month of the fiscal year, and a package with the crypto accounts in it.
 *
 * @param {string} month YYYY-MM
 * @param {number} startMonth 1–12, the month the fiscal year starts in
 * @param {'all' | 'crypto' | 'bank'} [scope]
 * @returns {string | null} the balance-sheet date, or null
 */
export function yearEndDateOf(month, startMonth, scope = 'all') {
	if (scope === 'bank' || !/^\d{4}-\d{2}$/.test(month)) return null;
	const [y, m] = month.split('-').map(Number);
	const endMonth = startMonth === 1 ? 12 : startMonth - 1;
	if (m !== endMonth) return null;
	const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
	return `${month}-${String(last).padStart(2, '0')}`;
}

/**
 * The balance-sheet date's lines for a month's DATEV export (#1221): the
 * Bestandsliste computed as the holdings page computes it (holdingsReport,
 * the same settings and rates), then valuationLines. Nothing for any other
 * month; the reasons when nothing can be booked yet.
 *
 * @param {object} p
 * @param {string} p.month YYYY-MM
 * @param {number} p.startMonth
 * @param {'all' | 'crypto' | 'bank'} [p.scope]
 * @param {{ transactions: Record<string, any>[], accounts: Record<string, any>[], classifications: Record<string, any> }} p.books
 * @param {import('./settings.js').HoldingsSettings} p.settings
 * @param {{ writeDown: string, writeUp: string } | null} p.accounts as saved (year-end-accounts.js)
 * @param {{ gain: string, loss: string } | null} [p.realised] the realised result's, as saved
 * @param {import('./report.js').FetchRates} p.fetchRates
 * @param {Date} [p.now]
 * @returns {Promise<ValuationLines | null>} null for a month without
 */
export async function yearEndLines({
	month,
	startMonth,
	scope,
	books,
	settings,
	accounts,
	realised = null,
	fetchRates,
	now
}) {
	const date = yearEndDateOf(month, startMonth, scope);
	if (!date) return null;
	const crypto = books.accounts.some((a) => a.kind === 'wallet' || a.kind === 'exchange');
	if (!crypto) return null;
	const [{ holdingsReport }, { holdingsList }] = await Promise.all([
		import('./report.js'),
		import('./list.js')
	]);
	const report = await holdingsReport({ books, settings, date, fetchRates });
	return valuationLines({ list: holdingsList(report), accounts, realised, now });
}
