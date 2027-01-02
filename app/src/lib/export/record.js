// What a DATEV export contained, kept with its event (#1238), and the
// comparison of a month's plan with it.
//
// Realised results, closing rates and the carried write-down are derived from
// the books at every export. A rate fetched again, a booking found later with
// an earlier date or another cost method changes what a new export of a month
// holds – and before this record nothing said what the first one held. So
// every export writes, into its `export` event (activity/events.js, sealed
// like every record, synced like every record):
//
//   v            the record's version
//   file         SHA-256 of the Buchungsstapel as it is in the ZIP (Windows-1252)
//   content      SHA-256 of the same without its first line, which carries the
//                moment of the export: the same for the same lines
//   shape        the settings that shaped the lines (cost method, scope, accounts, …)
//   lines        per line a stable id and the values that matter: date, amount,
//                account, contra, tax key, Belegfeld 1 – and a short hash of the
//                rest of the line (text, cost centre, Beleginfo), so any other
//                change is seen without the text being kept twice
//
// No copy of the file, and no Buchungstext: a record stays small.
//
// Record and warn, no lock: a new export is never refused, and a record is
// never replaced – every export adds one, the history of the month. What a
// hard lock (Festschreibung, correction lines) would need is in docs/export.md.
//
// Pure, but for the two digests (WebCrypto, in the browser and in Node).

import { bookingLine } from './datev.js';
import { beforeTakeover } from '../takeover/rule.js';
import { hasQuantity } from '../assets/valuation.js';
import { coinsOf, isCryptoAccount } from '../holdings/books.js';
import { ownCoin } from '../holdings/coins.js';
import { encodeWindows1252 } from './cp1252.js';

/** @typedef {Record<string, any>} Rec */

/**
 * 1: until the holdings left bookings out where an exchange and a wallet keep one asset with
 *    different numbers of decimals: which side counted hung on the order of the list;
 * 2: every booking counts, whatever its decimals.
 * 3: two tokens of one symbol each have their own acquisition cost; until 2 they shared one.
 * The fields are the same; a comparison with an older record names the reason (`decimals`,
 * `sameSymbol`).
 */
export const RECORD_VERSION = 3;

/**
 * @typedef {'booking' | 'result' | 'yearEnd'} LineKind a booking's line, a crypto
 *   disposal's realised result (#1224), or a line of the balance-sheet date (#1221, #1222)
 */

/**
 * @typedef {object} RecordedLine
 * @property {string} id stable across exports: the booking's id and the line's part, or a year-end line's key
 * @property {LineKind} kind
 * @property {string} date YYYY-MM-DD
 * @property {number} amountCents signed, from the view of `account`
 * @property {string} account
 * @property {string} contra
 * @property {string} taxKey
 * @property {string} receipt Belegfeld 1
 * @property {string} rest a short hash of the line's other fields
 * @property {string} [tx] the booking it comes from
 * @property {string} [rate] the booking's rate (EUR per unit), where it has one
 * @property {string} [cost] an own crypto transfer booked at the acquisition cost of its units
 *   (#1234): the cost method, fifo | average. Absent on a line at its day's value – and on every
 *   line recorded before transfers were booked at cost
 * @property {string} [with] a transfer exported once between two ledger accounts: the booking of
 *   its other side, which this line contains
 */

/**
 * The settings that shaped an export's lines; every value a string, '' for none.
 *
 * @typedef {object} ExportShape
 * @property {string} scope all | crypto | bank (#294)
 * @property {string} tests 'on' with test bookings in the package
 * @property {string} method the cost method: fifo | average
 * @property {string} holdingsScope asset | wallet: the pool results and the Bestandsliste value in
 * @property {string} statements 'on' with the accounts' statements (they are Belegfeld 1 of a booking without a receipt)
 * @property {string} collectFees 'on' with network fees collected (#305)
 * @property {string} suspense the suspense account (#323)
 * @property {string} invoiceBookings creditor/debtor with two bookings per invoice (#934)
 * @property {string} transit the Geldtransit accounts
 * @property {string} realised gain/loss, as saved (#1230)
 * @property {string} valuation write-down/write-up, as saved
 * @property {string} fx gain/loss of the exchange difference, as saved
 * @property {string} loans the interest accounts of loans to the company and the default rate (#1258)
 * @property {string} accountLength
 * @property {string} fiscalYearStart the month the fiscal year starts in
 */

/** The shape's fields, in the order the page names them. */
export const SHAPE_FIELDS = /** @type {const} */ ([
	'method',
	'holdingsScope',
	'realised',
	'valuation',
	'fx',
	'loans',
	'transit',
	'suspense',
	'invoiceBookings',
	'statements',
	'collectFees',
	'accountLength',
	'fiscalYearStart'
]);

/**
 * @typedef {object} ExportRecord
 * @property {number} v
 * @property {string} file
 * @property {string} content
 * @property {ExportShape} shape
 * @property {RecordedLine[]} lines
 */

/** FNV-1a, 32 bit, as 8 hex digits: enough to see that a text changed. @param {string} s */
function shortHash(s) {
	let h = 0x811c9dc5;
	for (let i = 0; i < s.length; i++) {
		h ^= s.charCodeAt(i);
		h = Math.imul(h, 0x01000193);
	}
	return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * The line as DATEV gets it, without the fields the record keeps by name:
 * what is left is hashed.
 *
 * @param {import('./datev.js').BookingLine} line
 */
function restOf(line) {
	return shortHash(
		bookingLine({
			...line,
			amountCents: 0,
			account: '',
			contra: '',
			taxKey: '',
			date: '2000-01-01',
			receiptNumber: ''
		})
	);
}

/**
 * @param {string} id
 * @param {LineKind} kind
 * @param {import('./datev.js').BookingLine} line
 * @returns {RecordedLine}
 */
const recorded = (id, kind, line) => ({
	id,
	kind,
	date: String(line.date).slice(0, 10),
	amountCents: Math.round(Number(line.amountCents) || 0),
	account: String(line.account ?? ''),
	contra: String(line.contra ?? ''),
	taxKey: String(line.taxKey ?? ''),
	receipt: String(line.receiptNumber ?? ''),
	rest: restOf(line)
});

/**
 * The lines of a plan as the record keeps them, in the stack's order. A line's
 * id is its booking's id and which of the booking's lines it is: the business
 * or the private part (private-share.js), the invoice or the payment (#934),
 * the realised result (#1224). The same booking gives the same ids at every
 * export, whatever else changed.
 *
 * @param {import('./plan.js').PlannedLine[]} planned
 * @param {import('../holdings/datev-lines.js').YearEndLine[]} [yearEnd]
 * @returns {RecordedLine[]}
 */
export function recordLines(planned, yearEnd = []) {
	/** @type {Map<string, number>} */
	const seen = new Map();
	/** @param {string} id */
	const once = (id) => {
		const n = (seen.get(id) ?? 0) + 1;
		seen.set(id, n);
		return n === 1 ? id : `${id}#${n}`;
	};
	/** @type {RecordedLine[]} */
	const out = [];
	for (const l of planned) {
		const txId = String(l.tx?.id ?? '');
		const part = [
			l.realised ? 'result' : '',
			l.invoice ?? '',
			l.share?.part ?? '',
			l.loanPart === 'interest' ? 'loan-interest' : '',
			l.collected ? 'collected' : ''
		]
			.filter(Boolean)
			.join('/');
		const rate = l.realised ? undefined : l.tx?.valuation?.rate;
		out.push({
			...recorded(
				once(`tx:${txId}${part ? `/${part}` : ''}`),
				l.realised ? 'result' : 'booking',
				l.line
			),
			...(txId ? { tx: txId } : {}),
			...(rate !== undefined && rate !== null ? { rate: String(rate) } : {}),
			...(l.atCost ? { cost: String(l.atCost.method) } : {}),
			...(l.transferWith && !l.scopedTransit && !l.realised
				? { with: String(l.transferWith.id) }
				: {})
		});
	}
	const keys = new Set();
	for (const l of yearEnd) {
		// Each key once, as in the file (holdings/datev-lines.js mergeYearEndLines).
		if (keys.has(l.key)) continue;
		keys.add(l.key);
		out.push(recorded(`ye:${l.key}`, 'yearEnd', l.line));
	}
	return out;
}

/** @param {Uint8Array} bytes */
async function sha256(bytes) {
	const digest = await crypto.subtle.digest('SHA-256', /** @type {BufferSource} */ (bytes));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * The record of one export.
 *
 * @param {object} p
 * @param {string} p.csv the Buchungsstapel as built
 * @param {import('./plan.js').PlannedLine[]} p.planned
 * @param {import('../holdings/datev-lines.js').YearEndLine[]} [p.yearEnd]
 * @param {Partial<ExportShape>} [p.shape]
 * @returns {Promise<ExportRecord>}
 */
export async function exportRecord({ csv, planned, yearEnd = [], shape = {} }) {
	const firstLineEnd = csv.indexOf('\r\n');
	return {
		v: RECORD_VERSION,
		file: await sha256(encodeWindows1252(csv)),
		content: await sha256(encodeWindows1252(csv.slice(firstLineEnd + 2))),
		shape: cleanShape(shape),
		lines: recordLines(planned, yearEnd)
	};
}

/**
 * Every field a string; nothing undefined (the record is stored as dag-cbor).
 *
 * @param {Partial<ExportShape> | null | undefined} shape
 * @returns {ExportShape}
 */
export function cleanShape(shape) {
	const s = /** @type {Record<string, unknown>} */ (shape ?? {});
	/** @type {Record<string, string>} */
	const out = { scope: String(s.scope ?? 'all'), tests: String(s.tests ?? '') };
	for (const f of SHAPE_FIELDS) out[f] = String(s[f] ?? '');
	return /** @type {ExportShape} */ (/** @type {unknown} */ (out));
}

/** @param {Rec} e */
const isExport = (e) => e && !e.deleted && e.kind === 'export';

/** @param {Rec} e @returns {ExportRecord | null} */
function recordOf(e) {
	const r = e?.record;
	return r && typeof r === 'object' && Array.isArray(r.lines) ? r : null;
}

/**
 * A month's exports, newest first: each with its record, or null for one made
 * before records were kept.
 *
 * @param {Rec[]} events
 * @param {string} month
 * @returns {{ id: string, at: string, scope: string, tests: boolean, lines: number, record: ExportRecord | null }[]}
 */
export function exportHistory(events, month) {
	return events
		.filter((e) => isExport(e) && e.month === month)
		.sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
		.map((e) => {
			const record = recordOf(e);
			return {
				id: String(e.id),
				at: String(e.at ?? e.createdAt ?? ''),
				scope: String(record?.shape?.scope ?? e.scope ?? 'all'),
				tests: record?.shape?.tests === 'on',
				lines: record ? record.lines.length : Number(e.bookings ?? 0) + Number(e.yearEnd ?? 0),
				record
			};
		});
}

/**
 * The export a plan is compared with: the month's last one of the same
 * package – the same scope (#294), and test bookings in it or not. A crypto
 * package and one of all bookings hold different lines by design.
 *
 * @param {Rec[]} events
 * @param {string} month
 * @param {{ scope?: string, tests?: boolean }} [like]
 */
export function lastExport(events, month, { scope = 'all', tests = false } = {}) {
	return (
		exportHistory(events, month).find((x) => x.record && x.scope === scope && x.tests === tests) ??
		null
	);
}

/** The values a difference names, in this order. */
export const COMPARED = /** @type {const} */ ([
	'date',
	'amountCents',
	'account',
	'contra',
	'taxKey',
	'receipt',
	'rest'
]);

/**
 * @typedef {'method' | 'earlier' | 'rate' | 'valuation' | 'loan' | 'settings' | 'accounts' | 'bookingAdded' | 'bookingDeleted' | 'transferCost' | 'transferSide' | 'takeover' | 'decimals' | 'sameSymbol' | 'fakeToken'} Reason
 *   method: the cost method changed; earlier: a booking with an earlier date came into the books
 *   after the export; rate: the booking's rate changed; valuation: rates or holdings behind a
 *   result or a year-end line changed; loan: a loan's movements, rate or day count changed, so the
 *   year's interest did (#1258); settings: an export setting changed; accounts: only the
 *   accounts differ; bookingAdded: the booking came after the export; bookingDeleted: it is gone;
 *   transferCost: an own crypto transfer exported at its day's value is now booked at the
 *   acquisition cost of its units (#1234) – also the reason its other side's line is gone, where
 *   the two sides now carry the same amount and are one line; transferSide: the line is gone
 *   because its booking is now contained in the line of its other side; takeover: the line is
 *   gone because its booking lies before the take-over of its account (takeover/rule.js);
 *   decimals: exported while the holdings left out bookings of this asset, whose accounts keep it
 *   with different numbers of decimals (`RECORD_VERSION`): cost and result are now of all of them;
 *   fakeToken: the line is gone because its booking is a fake token's – a person marked the token
 */

/**
 * @typedef {object} Difference
 * @property {'added' | 'removed' | 'changed'} what
 * @property {RecordedLine | null} old the line as exported; null for an added one
 * @property {RecordedLine | null} now the line as planned; null for a removed one
 * @property {(typeof COMPARED[number])[]} fields what changed
 * @property {Reason | null} reason where it can be told
 */

/**
 * @typedef {object} Comparison
 * @property {Difference[]} differences added, changed and removed lines, by date
 * @property {(typeof SHAPE_FIELDS[number])[]} settings the settings that differ from the export's
 * @property {boolean} yearEnd whether the lines of the balance-sheet date were compared
 * @property {boolean} same nothing differs
 */

/**
 * The plan against what was exported: lines added, removed and changed, with
 * the reason where the books tell it.
 *
 * @param {object} p
 * @param {ExportRecord} p.record
 * @param {string} p.at when it was exported (ISO)
 * @param {RecordedLine[]} p.lines the plan's lines (`recordLines`)
 * @param {Partial<ExportShape>} [p.shape] today's settings
 * @param {Rec[]} [p.transactions] the books' bookings, for the reasons
 * @param {Rec[]} [p.accounts] the books' accounts, for the reason `takeover`
 * @param {Record<string, any>} [p.classifications] what the bookings are, for the reason `fakeToken`
 * @param {boolean} [p.yearEnd] compare the lines of the balance-sheet date too: only when the
 *   plan's were computed (they need the closing rates); else they are left out on both sides
 * @returns {Comparison}
 */
export function compareWithRecord({
	record,
	at,
	lines,
	shape = {},
	transactions = [],
	accounts = [],
	classifications = {},
	yearEnd = false
}) {
	const isBefore = beforeTakeover(accounts);
	const keep = (/** @type {RecordedLine} */ l) => yearEnd || l.kind !== 'yearEnd';
	const before = record.lines.filter(keep);
	const after = lines.filter(keep);
	const oldById = new Map(before.map((l) => [l.id, l]));
	const nowById = new Map(after.map((l) => [l.id, l]));
	const today = cleanShape(shape);
	const then = cleanShape(record.shape);
	const settings = SHAPE_FIELDS.filter((f) => today[f] !== then[f]);

	const txById = new Map(transactions.map((t) => [String(t.id), t]));
	const live = (/** @type {string | undefined} */ id) => {
		const t = id ? txById.get(id) : null;
		return t && !t.deleted ? t : null;
	};
	const after_ = (/** @type {Rec} */ t) => String(t.createdAt ?? '') > at;
	// Crypto bookings that came into the books after the export, by their date.
	const late = transactions
		.filter((t) => !t.deleted && after_(t) && (t.asset || t.quantity || t.valuation))
		.map((t) => String(t.bookedOn ?? ''))
		.sort();
	const earliestLate = late[0] ?? null;
	const methodChanged = settings.includes('method') || settings.includes('holdingsScope');
	const accountsChanged = ['realised', 'valuation', 'fx', 'transit', 'suspense'].some((f) =>
		settings.includes(/** @type {any} */ (f))
	);
	// Assets whose accounts keep them with different numbers of decimals, by the bookings the
	// export knew: a record of version 1 left one side of them out of cost and result.
	/** @type {Map<string, Set<number>>} */
	const decimalsOf = new Map();
	if (Number(record.v ?? 1) < 2) {
		const crypto = new Set(accounts.filter(isCryptoAccount).map((a) => a.id));
		for (const t of transactions) {
			if (t.deleted || after_(t) || !crypto.has(t.accountId) || !hasQuantity(t)) continue;
			if (!Number.isInteger(t.decimals)) continue;
			const asset = String(t.asset);
			decimalsOf.set(asset, (decimalsOf.get(asset) ?? new Set()).add(t.decimals));
		}
	}
	const mixed = new Set([...decimalsOf].filter(([, d]) => d.size > 1).map(([asset]) => asset));
	/** Whether that is why a line of this booking differs. @param {RecordedLine} l */
	const byDecimals = (l) => {
		if (l.kind === 'yearEnd') return mixed.size > 0 && !/^ye:(fx|loan):/.test(l.id);
		const t = live(l.tx);
		return Boolean(t) && !after_(/** @type {Rec} */ (t)) && mixed.has(String(t?.asset));
	};
	// Symbols several tokens share: told apart since version 3, or joined or taken apart by a
	// person since the export (holdings/coins.js).
	const coins = coinsOf({ transactions, accounts, classifications });
	/** @type {Map<string, { own: Set<string>, coins: Set<string>, changed: boolean }>} */
	const symbols = new Map();
	for (const a of accounts.filter(isCryptoAccount)) {
		const s = symbols.get(a.asset) ?? { own: new Set(), coins: new Set(), changed: false };
		s.own.add(ownCoin(a));
		s.coins.add(String(coins.of(a.id)));
		if (String(a.sameCoinChangedAt ?? '') > at) s.changed = true;
		symbols.set(a.asset, s);
	}
	const shared = new Set(
		[...symbols]
			.filter(
				([, s]) => s.own.size > 1 && (s.changed || (Number(record.v ?? 1) < 3 && s.coins.size > 1))
			)
			.map(([symbol]) => symbol)
	);
	/** What the holdings compute differently now, where that is why a line differs. @param {RecordedLine} l @returns {Reason | null} */
	const byHoldings = (l) => {
		if (byDecimals(l)) return 'decimals';
		if (l.kind === 'yearEnd')
			return shared.size > 0 && !/^ye:(fx|loan):/.test(l.id) ? 'sameSymbol' : null;
		return shared.has(String(live(l.tx)?.asset)) ? 'sameSymbol' : null;
	};
	// The line that now contains a booking as the other side of its transfer.
	/** @type {Map<string, RecordedLine>} */
	const containedIn = new Map();
	for (const l of after) if (l.with) containedIn.set(l.with, l);

	/**
	 * @param {RecordedLine | null} old
	 * @param {RecordedLine | null} now
	 * @param {string[]} fields
	 * @returns {Reason | null}
	 */
	function reasonOf(old, now, fields) {
		const l = /** @type {RecordedLine} */ (now ?? old);
		const onlyAccounts =
			fields.length > 0 && fields.every((f) => f === 'account' || f === 'contra' || f === 'taxKey');
		if (l.kind !== 'booking') {
			if (onlyAccounts) return 'accounts';
			// The year's interest on a loan (#1258) has nothing to do with rates of exchange.
			if (l.id.startsWith('ye:loan:')) return 'loan';
			if (old && now && methodChanged) return 'method';
			if (byHoldings(l)) return byHoldings(l);
			if (methodChanged) return 'method';
			if (earliestLate !== null && earliestLate <= l.date) return 'earlier';
			return 'valuation';
		}
		if (!old) {
			const t = live(l.tx);
			if (t && after_(t)) return 'bookingAdded';
			if (now?.cost && byHoldings(l)) return byHoldings(l);
			return settings.length ? 'settings' : null;
		}
		if (!now) {
			if (l.tx && !live(l.tx)) return 'bookingDeleted';
			const gone = live(l.tx);
			if (gone && isBefore(gone)) return 'takeover';
			if (gone && classifications[gone.id]?.kind === 'token-spam') return 'fakeToken';
			// Its other side's line holds it now: at cost both sides carry the same amount (#1234).
			const holder = l.tx ? containedIn.get(l.tx) : undefined;
			if (holder?.cost && byHoldings(l)) return byHoldings(l);
			if (holder) return holder.cost && !l.cost ? 'transferCost' : 'transferSide';
			return settings.length ? 'settings' : null;
		}
		// An own crypto transfer at cost (#1234): exported at its day's value before, or its cost
		// moved for what moves any cost – the method, a booking found later, the holdings before it.
		if (now.cost && !old.cost) return byHoldings(l) ?? 'transferCost';
		if (now.cost && fields.includes('amountCents')) {
			if (methodChanged) return 'method';
			if (byHoldings(l)) return byHoldings(l);
			if (earliestLate !== null && earliestLate <= l.date) return 'earlier';
			return 'valuation';
		}
		if (fields.includes('amountCents') && old.rate !== undefined && old.rate !== now.rate)
			return 'rate';
		if (onlyAccounts) return 'accounts';
		if (accountsChanged || settings.length) return 'settings';
		return null;
	}

	/** @type {Difference[]} */
	const differences = [];
	for (const now of after) {
		const old = oldById.get(now.id) ?? null;
		if (!old) {
			differences.push({
				what: 'added',
				old: null,
				now,
				fields: [],
				reason: reasonOf(null, now, [])
			});
			continue;
		}
		const fields = COMPARED.filter((f) => old[f] !== now[f]);
		if (fields.length)
			differences.push({ what: 'changed', old, now, fields, reason: reasonOf(old, now, fields) });
	}
	for (const old of before) {
		if (nowById.has(old.id)) continue;
		differences.push({
			what: 'removed',
			old,
			now: null,
			fields: [],
			reason: reasonOf(old, null, [])
		});
	}
	const dateOf = (/** @type {Difference} */ d) => String((d.now ?? d.old)?.date ?? '');
	differences.sort((a, b) => dateOf(a).localeCompare(dateOf(b)));
	return { differences, settings, yearEnd, same: differences.length === 0 };
}
