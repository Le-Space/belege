// The monthly statement of one account, as the export puts it into the ZIP
// (Kontoauszuege/…pdf): every booking of the month on that account, with
// quantity and rate for a crypto account, the month's totals and, where the
// account knows its balance, the balance at the start and the end.
//
// It is the receipt for what has no receipt of its own – bank and exchange
// fees, own transfers, staking rewards: their DATEV line carries the
// statement's number in Belegfeld 1 (plan.js). For a bank account it does not
// replace the bank's own statement; it lists what Belege holds.
//
// A wallet's network fees of the month stand as one collective line from two
// fees on (#1044, booking/fee-groups.js – the grouping of @le-space/ledger,
// as the payment list and Eigenbeleg's statement have it), each fee in the
// annex with its time, hash, quantity, rate and value. `lines` keeps every
// booking; `shown` is what the table shows. The statement number and each
// fee's Belegfeld 1 stay as they are.
//
// An own transfer of a crypto asset stands at the acquisition cost of the
// units it moved, as the export books it (#1234, holdings/transfers.js) – the
// statement is that line's receipt, so both show the same euro amount. The
// rate column says "AK" in place of the day's rate, a note says why. A
// transfer whose cost is not known keeps its day's value and is marked: it is
// not in the Buchungsstapel.
//
// Every line names the ledger account it was booked against – the confirmed
// one, or the proposal, marked as such – and an own transfer the other own
// account (#1256). A line says why it stands as it does (`hint`): a transfer
// whose other side is not in the books, one confirmed on another account than
// Geldtransit, a trade's leg (a disposal at its value, "Handel" in the Beleg
// column, not "Umbuchung"), a booking on Geldtransit that was not recognised
// as a transfer and so keeps its day's value. What these are is the export
// plan's to say (plan.js `lineInfo`), by the rule the holdings follow.
//
// The same statement for a whole year (#1193): every booking of the year,
// the balance at its start and its end – also for an account without a
// booking in it, where the statement confirms the balance. The month's
// statement stays as it was.
//
// Pure: from the records the export already has. statement-pdf.js draws it.

/* eslint-disable belege/no-german -- the monthly export for German bookkeeping stays German (#192) */

import { accountLabel, displayPurpose } from '../bank/format.js';
import { ledgerOf } from '../booking/settings.js';
import { toUnits, valueCents } from '../assets/quantity.js';
import { hasQuantity } from '../assets/valuation.js';
import { coverageBadge } from '../matching/view.js';
import { withFeeGroups, isFeeGroup } from '../booking/fee-groups.js';
import { amount } from './datev.js';
import { sourceDay } from '../holdings/books-day.js';
import { monthBalancesInBooks, takeoverOf } from '../takeover/rule.js';

/** What stands in the Beleg column for a booking without a receipt, by its kind. */
const STANDS_IN = /** @type {Record<string, string>} */ ({
	'own-transfer': 'Umbuchung',
	'bank-fee': 'Gebühr',
	'crypto-reward': 'Ertrag',
	'crypto-stake': 'Staking',
	refund: 'Erstattung',
	'prepaid-topup': 'Guthabenkonto',
	'crypto-swap': 'Tausch',
	'token-burn': 'Burn (Projekt)',
	'token-migration': 'Migration',
	'crypto-dust': 'Staub',
	'token-spam': 'Fake-Token',
	loan: 'Darlehen',
	takeover: 'Übernahme',
	'rule-ignore': 'ignoriert',
	'rule-private': 'privat',
	'private-mistake': 'Privat (Irrläufer)',
	'private-repayment': 'Rückzahlung privat',
	'outlay-repayment': 'Erstattung Auslagen',
	'no-receipt': 'ohne Beleg'
});

/** @typedef {Record<string, any>} Rec */

/**
 * @typedef {object} StatementLine
 * @property {Rec} tx
 * @property {string} date YYYY-MM-DD
 * @property {string} text
 * @property {number} amountCents
 * @property {string | null} quantity signed units, crypto only
 * @property {number | null} decimals
 * @property {string | null} asset
 * @property {Rec | null} valuation
 * @property {string} receipt a receipt number, or what stands in for one
 * @property {string} group the collective line a network fee is in (`NG-<month>-<asset>`), '' when none
 * @property {{ method: 'fifo' | 'average', dayCents: number }} [atCost] an own crypto transfer
 *   (#1234): `amountCents` is the acquisition cost of the units moved; the day's value beside it
 * @property {boolean} [costUnknown] an own crypto transfer whose cost is not known: `amountCents`
 *   is its day's value, and it is not in the Buchungsstapel
 * @property {FeeGroup} [collective] on a collective line only: what it sums
 * @property {{ account: string, proposed: boolean } | null} [contra] the ledger account it was
 *   booked against (#1256): confirmed, or – `proposed` – what its classification proposes; null
 *   when there is neither. Absent when the statement was built without the plan's `lineInfo`
 * @property {{ accountId: string, label: string, ledger: string }} [other] an own transfer's (or a
 *   trade leg's) other own account
 * @property {import('./plan.js').LineReason[]} [why] why it stands as it does (plan.js)
 * @property {string} [hint] the small line under it: the other account, and the reasons in words
 */

/**
 * @typedef {object} FeeGroup one collective line for a wallet's network fees of the month (#1044)
 * @property {string} label `NG-<month>-<asset>`
 * @property {string} asset
 * @property {number} count
 * @property {StatementLine[]} lines every fee it sums, oldest first
 */

/**
 * @typedef {object} Period
 * @property {'month' | 'year'} kind
 * @property {string} key `2026-09` or `2026`
 * @property {string} from YYYY-MM-DD, the first day
 * @property {string} to YYYY-MM-DD, the last day
 * @property {string} first YYYY-MM, the first month
 * @property {string} last YYYY-MM, the last month
 */

/**
 * @typedef {object} Statement
 * @property {string} number `KA-2026-09-1210`: Belegfeld 1 for bookings without a receipt;
 *   a year's statement `KJ-2026-1210`
 * @property {string} month YYYY-MM; '' for a year's statement
 * @property {Period} period
 * @property {Rec} account
 * @property {string} label
 * @property {string} ledger '' when none is set
 * @property {StatementLine[]} lines by date, every booking
 * @property {StatementLine[]} shown what the table shows: each collective line of network fees in
 *   place of its fees, on the last fee's day
 * @property {FeeGroup[]} feeGroups the collective lines, each fee listed in the annex
 * @property {{ inCents: number, outCents: number, netCents: number, quantity: string | null }} totals
 * @property {Balances | null} balances only when the account knows its balance
 * @property {import('./year-valuation.js').ClosingValuation} [closingValuation] a year's
 *   statement of a crypto account: its closing balance at the balance-sheet date's closing
 *   rate (#1220)
 * @property {import('./year-valuation.js').RealisedOfYear} [realised] a year's statement of a
 *   crypto account: the realised results of the year's disposals (#1224)
 * @property {import('./year-carrying.js').Carrying} [carrying] a year's statement of a crypto
 *   account: the carrying value of its opening and closing balance, and what leads from one to
 *   the other (#1255)
 */

/**
 * @typedef {object} Balances
 * @property {Balance} opening
 * @property {Balance} closing
 * @property {Reconciliation | null} check whether the bookings lead to the closing
 *   balance; null where nothing independent can be compared
 */

/**
 * @typedef {object} Reconciliation
 * @property {'ok' | 'open'} status `open`: "nicht abgestimmt"
 * @property {'month' | 'history'} by `month`: Kraken's start + the month's bookings;
 *   `history`: every booking of a wallet read in full, from nothing
 * @property {{ cents: number, units: string | null }} booked the closing balance the bookings give
 * @property {{ cents: number, units: string | null }} difference closing − booked
 */

/**
 * @typedef {object} Balance
 * @property {number} cents
 * @property {string | null} units crypto only
 * @property {'kraken' | 'explorer' | 'history' | 'derived'} source `kraken`: Kraken's own
 *   balance after the ledger entry before it; `explorer`: a wallet explorer's running
 *   balance; `history`: a wallet's own history summed, where it adds up to the balance
 *   the source reports (wallets/month-balances.js); `derived`: worked back from the
 *   account's last balance
 */

/** `2026-09` → `2026-09-30` @param {string} month */
export function lastDay(month) {
	const [y, m] = month.split('-').map(Number);
	return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/** A month as a period. @param {string} month YYYY-MM @returns {Period} */
export function monthPeriod(month) {
	return {
		kind: 'month',
		key: month,
		from: `${month}-01`,
		to: lastDay(month),
		first: month,
		last: month
	};
}

/**
 * A fiscal year as a period, named by the calendar year it starts in
 * (year/year.js): with a start in July, 2025 runs from 1 July 2025 to 30 June
 * 2026, its key `2025-26`.
 *
 * @param {string | number} year
 * @param {number} [startMonth] 1–12, the month the fiscal year starts in (DATEV settings)
 * @returns {Period}
 */
export function yearPeriod(year, startMonth = 1) {
	const y = Number(year);
	const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');
	const first = `${y}-${pad(startMonth)}`;
	const last = startMonth === 1 ? `${y}-12` : `${y + 1}-${pad(startMonth - 1)}`;
	return {
		kind: 'year',
		key: startMonth === 1 ? String(y) : `${y}-${String(y + 1).slice(-2)}`,
		from: `${first}-01`,
		to: lastDay(last),
		first,
		last
	};
}

/** The months of a period, oldest first. @param {Period} period */
export function periodMonths(period) {
	const out = [];
	let [y, m] = period.first.split('-').map(Number);
	for (;;) {
		const month = `${y}-${String(m).padStart(2, '0')}`;
		out.push(month);
		if (month >= period.last) return out;
		m++;
		if (m > 12) {
			m = 1;
			y++;
		}
	}
}

/** @param {string | Period} p */
const periodOf = (p) => (typeof p === 'string' ? monthPeriod(p) : p);

/** Booked in the period. @param {Rec} tx @param {Period} period */
const inPeriod = (tx, period) => {
	const day = String(tx.bookedOn ?? '').slice(0, 10);
	return day >= period.from && day <= period.to;
};

/**
 * The statement number of an account in a month: `KA-<month>-<ledger>`, or
 * the account's position when it has no ledger account yet; in a year
 * `KJ-<year>-<ledger>`.
 *
 * @param {string} key the month, or the year
 * @param {Rec} account
 * @param {number} index
 * @param {'KA' | 'KJ'} [prefix]
 */
export function statementNumber(key, account, index, prefix = 'KA') {
	const ledger = ledgerOf(account);
	return `${prefix}-${key}-${/^\d{1,9}$/.test(String(ledger ?? '')) ? ledger : index + 1}`;
}

/**
 * The small line under a booking (#1256): an own transfer's other account,
 * and why the line stands as it does. '' when there is nothing to say.
 *
 * @param {object} p
 * @param {boolean} p.out the booking went out
 * @param {import('./plan.js').LineInfo | null} p.info
 * @param {boolean} p.costUnknown
 */
export function lineHint({ out, info, costUnknown }) {
	const why = new Set(info?.why ?? []);
	const o = info?.other;
	const where = o ? `${o.label}${o.ledger ? ` (${o.ledger})` : ''}` : '';
	/** @type {string[]} */
	const parts = [];
	if (why.has('trade-leg'))
		parts.push(
			`Handel${where ? ` gegen ${where}` : ''}: ${out ? 'Abgang zum Tageswert, Ergebnis als eigene Buchung' : 'Zugang zum Tageswert'}`
		);
	else if (why.has('trade-open'))
		parts.push(
			'Handel, Gegenseite nicht in den Büchern: kein Ergebnis ermittelt, zu Anschaffungskosten ausgebucht'
		);
	else if (where) parts.push(`Umbuchung ${out ? 'an' : 'von'} ${where}`);
	if (why.has('no-other-side'))
		parts.push(
			where ? 'Gegenbuchung nicht in den Büchern' : 'Umbuchung, Gegenseite nicht in den Büchern'
		);
	if (why.has('elsewhere'))
		parts.push(
			`auf Konto ${info?.contra?.account ?? ''} statt Geldtransit bestätigt: zu Anschaffungskosten gegen dieses Konto gebucht`
		);
	if (why.has('transit-unrecognised'))
		parts.push(
			`auf Geldtransit bestätigt, aber nicht als eigene Umbuchung erkannt: ${out ? 'Abgang zum Tageswert mit Ergebnis' : 'Zugang zum Tageswert'}`
		);
	if (costUnknown)
		parts.push('Anschaffungskosten nicht bekannt: zum Tageswert gezeigt, nicht im DATEV-Export');
	if (info?.share) parts.push(`${info.share.percent} % privat auf Konto ${info.share.account}`);
	if (info?.loan)
		parts.push(
			`davon Tilgung ${euroText(Math.abs(info.loan.principalCents))}${info.contra ? ` auf Konto ${info.contra.account}` : ''}, Zinsen ${euroText(Math.abs(info.loan.interestCents))} auf Konto ${info.loan.account}`
		);
	return parts.join(' · ');
}

/** An exchange's trade: Kraken calls an instant purchase, sale or conversion `spend` and `receive`. */
const TRADE = /^(trade|spend|receive)(\/|$)/;

/**
 * What a trade did to this account's asset (_Verkauf gegen EUR_, on the euro
 * account _Kauf von BTC_), in place of the label the sync stored: that one
 * is the same for both sides of a trade and in both directions (_Kauf_,
 * _Handel_). Read from the booking's direction and from the other side, by
 * the trade's reference; the stored booking stays as it is. Without the
 * other side in the books it says what came in or went out, and no more.
 *
 * @param {Rec} tx
 * @param {Rec[]} sides the bookings with the same reference
 */
function tradeText(tx, sides) {
	const purpose = displayPurpose(tx.purpose);
	if (!TRADE.test(String(tx.exchangeType ?? ''))) return purpose;
	if (/^Gebühr (Kauf|Handel)(?= · |$)/.test(purpose))
		return purpose.replace(/^Gebühr (Kauf|Handel)/, 'Gebühr Handel');
	if (!/^(Kauf|Handel)(?= · |$)/.test(purpose)) return purpose;
	const assetOf = (/** @type {Rec} */ t) => (hasQuantity(t) ? String(t.asset) : 'EUR');
	const out = (/** @type {Rec} */ t) =>
		hasQuantity(t) ? String(t.quantity).startsWith('-') : Number(t.amountCents ?? 0) < 0;
	const mine = assetOf(tx);
	const other = sides.find(
		(t) =>
			t.id !== tx.id &&
			t.accountId !== tx.accountId &&
			!String(t.sourceId ?? '').endsWith(':fee') &&
			assetOf(t) !== mine &&
			out(t) !== out(tx)
	);
	const its = other ? assetOf(other) : '';
	const what = !its
		? `Handel, ${out(tx) ? 'Abgang' : 'Zugang'}`
		: mine === 'EUR'
			? `${out(tx) ? 'Kauf' : 'Verkauf'} von ${its}`
			: its === 'EUR'
				? `${out(tx) ? 'Verkauf' : 'Kauf'} gegen EUR`
				: `Tausch ${out(tx) ? 'in' : 'aus'} ${its}`;
	return purpose.replace(/^(Kauf|Handel)/, what);
}

/** @param {Rec} tx @param {Rec[]} sides */
function lineText(tx, sides) {
	const parts = [String(tx.counterparty ?? '').trim(), tradeText(tx, sides)].filter(Boolean);
	return [...new Set(parts)].join(' · ');
}

/**
 * @param {object} params
 * @param {string} [params.month] YYYY-MM
 * @param {Period} [params.period] in place of the month: a year (yearPeriod)
 * @param {Rec} params.account
 * @param {number} params.index the account's position among the month's accounts
 * @param {Rec[]} params.transactions all of them; the account's month is taken out
 * @param {Record<string, any>} params.classifications
 * @param {Map<string, string>} params.receiptNumbers transaction id → its first receipt's number
 * @param {boolean} [params.collectFees] network fees as one collective line, from two (#1044); on by default
 * @param {Map<string, import('./plan.js').TransferAmount> | null} [params.transferAmounts] what the
 *   export books each own crypto transfer at (#1234, plan.js); without, every booking at its value
 * @param {Map<string, import('./plan.js').LineInfo> | null} [params.lineInfo] each booking's contra
 *   account, an own transfer's other account, why a line stands as it does (#1256, plan.js)
 * @returns {Statement}
 */
export function buildStatement({
	month,
	period: given,
	account,
	index,
	transactions,
	classifications,
	receiptNumbers,
	collectFees = true,
	transferAmounts = null,
	lineInfo = null
}) {
	const period = given ?? monthPeriod(String(month));
	const number = statementNumber(period.key, account, index, period.kind === 'year' ? 'KJ' : 'KA');
	const own = transactions.filter((tx) => !tx.deleted && tx.accountId === account.id);
	const inMonth = own
		.filter((tx) => inPeriod(tx, period))
		.sort((a, b) =>
			a.bookedOn === b.bookedOn ? (a.id < b.id ? -1 : 1) : a.bookedOn < b.bookedOn ? -1 : 1
		);

	/** @type {Map<string, Rec[]>} an exchange's bookings by reference: the two sides of a trade */
	const byRef = new Map();
	for (const tx of transactions)
		if (!tx.deleted && tx.txRef && TRADE.test(String(tx.exchangeType ?? '')))
			byRef.set(String(tx.txRef), [...(byRef.get(String(tx.txRef)) ?? []), tx]);

	/** @type {StatementLine[]} */
	const lines = inMonth.map((tx) => {
		const cover = coverageBadge(/** @type {any} */ (tx), classifications);
		const info = lineInfo?.get(String(tx.id)) ?? null;
		// A trade's leg is recognised like an own transfer, and is none (#1247, #1256).
		const trade = info?.why?.some((w) => w === 'trade-leg' || w === 'trade-open');
		const standIn = cover === 'own-transfer' && trade ? 'Handel' : cover ? STANDS_IN[cover] : null;
		const receipt = receiptNumbers.get(tx.id) ?? standIn ?? '—';
		const crypto = hasQuantity(tx);
		const dayCents = Number(tx.amountCents ?? 0);
		const booked = transferAmounts?.get(String(tx.id)) ?? null;
		const hint = lineHint({
			out: crypto ? String(tx.quantity).startsWith('-') : dayCents < 0,
			info,
			costUnknown: Boolean(booked && 'unknown' in booked)
		});
		return {
			tx,
			date: String(tx.bookedOn),
			text: lineText(tx, byRef.get(String(tx.txRef)) ?? []),
			amountCents: booked && 'cents' in booked ? booked.cents : dayCents,
			...(booked && 'cents' in booked ? { atCost: { method: booked.cost.method, dayCents } } : {}),
			...(booked && 'unknown' in booked ? { costUnknown: true } : {}),
			quantity: crypto ? String(tx.quantity) : null,
			decimals: crypto ? Number(tx.decimals) : null,
			asset: crypto ? String(tx.asset) : null,
			valuation: crypto ? (tx.valuation ?? null) : null,
			receipt,
			group: '',
			...(info ? { contra: info.contra } : {}),
			...(info?.other ? { other: info.other } : {}),
			...(info?.why ? { why: info.why } : {}),
			...(hint ? { hint } : {})
		};
	});
	const { shown, feeGroups } = collectFeeLines(lines, collectFees);

	const inCents = lines.filter((l) => l.amountCents > 0).reduce((s, l) => s + l.amountCents, 0);
	const outCents = lines.filter((l) => l.amountCents < 0).reduce((s, l) => s + l.amountCents, 0);
	const withQuantity = lines.filter((l) => l.quantity !== null);
	const quantity = withQuantity.length
		? withQuantity.reduce((s, l) => s + BigInt(/** @type {string} */ (l.quantity)), 0n).toString()
		: null;

	return {
		number,
		month: period.kind === 'month' ? period.key : '',
		period,
		account,
		label: accountLabel(account),
		ledger: String(ledgerOf(account) ?? ''),
		lines,
		shown,
		feeGroups,
		totals: { inCents, outCents, netCents: inCents + outCents, quantity },
		balances: balancesOf(account, own, period)
	};
}

/**
 * The table with each wallet's network fees of the month folded into one
 * line (#1044): their sum, on the last fee's day, after the bookings before
 * it. The receipt column names what all its fees name (the statement's
 * stand-in, or the usage statement's number), else every one of them.
 *
 * @param {StatementLine[]} lines by date
 * @param {boolean} collect
 * @returns {{ shown: StatementLine[], feeGroups: FeeGroup[] }}
 */
function collectFeeLines(lines, collect) {
	if (!collect) return { shown: lines, feeGroups: [] };
	const items = withFeeGroups(lines.map((l) => /** @type {any} */ (l.tx)));
	/** @type {Map<string, StatementLine>} */
	const byId = new Map(lines.map((l) => [String(l.tx.id), l]));
	/** @type {FeeGroup[]} */
	const feeGroups = [];
	/** @type {Map<string, StatementLine>} the last fee's id → the collective line */
	const at = new Map();
	for (const item of items) {
		if (!isFeeGroup(item)) continue;
		const label = `NG-${item.month}-${item.asset}`;
		const members = item.fees.map((tx) => /** @type {StatementLine} */ (byId.get(String(tx.id))));
		for (const m of members) m.group = label;
		const group = { label, asset: item.asset, count: members.length, lines: members };
		feeGroups.push(group);
		const last = members[members.length - 1];
		const receipts = [...new Set(members.map((m) => m.receipt))];
		const crypto = members.every((m) => m.quantity !== null);
		const amountCents = members.reduce((n, m) => n + m.amountCents, 0);
		at.set(String(last.tx.id), {
			tx: last.tx,
			date: last.date,
			text: `Netzwerkgebühren · ${members.length} Transaktionen · ${euroText(amountCents)}`,
			amountCents,
			quantity: crypto
				? members.reduce((n, m) => n + BigInt(/** @type {string} */ (m.quantity)), 0n).toString()
				: null,
			decimals: last.decimals,
			asset: last.asset,
			valuation: null,
			receipt: receipts.join(', '),
			group: label,
			// The account all its fees were booked against; none where they differ.
			...(members.every((m) => m.contra !== undefined)
				? {
						contra:
							new Set(members.map((m) => JSON.stringify(m.contra))).size === 1
								? members[0].contra
								: null
					}
				: {}),
			collective: group
		});
	}
	if (!feeGroups.length) return { shown: lines, feeGroups };
	/** @type {StatementLine[]} */
	const shown = [];
	for (const l of lines) {
		const collective = at.get(String(l.tx.id));
		if (collective) shown.push(collective);
		else if (!l.group) shown.push(l);
	}
	return { shown, feeGroups };
}

/** `−0,27 €` @param {number} cents */
const euroText = (cents) => `${cents < 0 ? '−' : ''}${amount(cents)} €`;

/**
 * The balance at the start and the end of the month (or the year).
 *
 * Where the source gives it, from the source (#287): Kraken's ledger carries
 * the balance after every entry, a wallet's explorer or its own history the
 * balance after every change, and the sync keeps the month's start and end
 * (`monthBalances`). Exact, whatever Belege booked or left out.
 *
 * Else worked back from the balance the account reported last (`balance`,
 * `balanceOn`): the end of the month is today's balance minus what was
 * booked after it. Only when that balance is from after the month, and only
 * right when every movement since is booked – so it says it is derived.
 *
 * For a crypto account the quantity is exact; its euro value is what the
 * bookings were worth, so it is given for the quantity only. A euro account
 * gives cents.
 *
 * @param {Rec} account
 * @param {Rec[]} own the account's live transactions
 * @param {string | Period} month
 * @returns {Balances | null}
 */
export function balancesOf(account, own, month) {
	const period = periodOf(month);
	const balances = fromSource(account, own, period) ?? derived(account, own, period);
	return balances && { ...balances, check: reconcile(account, own, period, balances) };
}

/**
 * Reconciled, not trusted in one direction (#287). Two comparisons are
 * independent of the figure they check:
 *
 * - `month`: both of the month's balances are the source's (Kraken, a
 *   wallet's explorer or history). Start + the month's bookings must give the
 *   end; a gap is a movement missing in this month.
 * - `history`: a wallet whose whole history every sync reads (not a pruned
 *   node's part of it). Its bookings, summed from nothing to the month's end,
 *   must give the end worked back from today; a gap is a movement missing
 *   somewhere, or a booking deleted.
 *
 * Anything else – a bank account, whose history does not start at nothing –
 * stays "errechnet", unchecked.
 *
 * A euro account books cents of Kraken's four decimals: up to half a cent
 * per booking may fall away in rounding, and is no gap.
 *
 * @param {Rec} account
 * @param {Rec[]} own
 * @param {string | Period} month
 * @param {{ opening: Balance, closing: Balance }} balances
 * @returns {Reconciliation | null}
 */
export function reconcile(account, own, month, { opening, closing }) {
	const period = periodOf(month);
	const crypto = closing.units !== null;
	/** @type {Rec[]} */
	let counted;
	/** @type {'month' | 'history'} */
	let by;
	let start = { cents: 0, units: '0' };
	if (opening.source !== 'derived' && closing.source !== 'derived') {
		by = 'month';
		counted = own.filter((tx) => inPeriod(tx, period));
		start = { cents: opening.cents, units: opening.units ?? '0' };
	} else if (
		closing.source === 'derived' &&
		account.kind === 'wallet' &&
		account.fullHistory === true
	) {
		by = 'history';
		const end = period.to;
		counted = own.filter((tx) => String(tx.bookedOn ?? '') <= end);
	} else {
		return null;
	}
	if (crypto) {
		const booked =
			BigInt(start.units) +
			counted.reduce((s, tx) => s + (hasQuantity(tx) ? BigInt(tx.quantity) : 0n), 0n);
		const difference = BigInt(/** @type {string} */ (closing.units)) - booked;
		return {
			status: difference === 0n ? 'ok' : 'open',
			by,
			booked: { cents: 0, units: booked.toString() },
			difference: { cents: 0, units: difference.toString() }
		};
	}
	const booked = start.cents + counted.reduce((s, tx) => s + Number(tx.amountCents ?? 0), 0);
	const difference = closing.cents - booked;
	return {
		status: Math.abs(difference) * 2 <= counted.length ? 'ok' : 'open',
		by,
		booked: { cents: booked, units: null },
		difference: { cents: difference, units: null }
	};
}

/**
 * The month's balances as the source gave them (Kraken where none is named);
 * the start, where the read did not cover the whole month, as the end minus
 * the month's bookings.
 *
 * A year's: its end is the end of the year's last month the source knows,
 * or of the last before the year – a month the source has no entry for
 * changed nothing (Kraken keeps months with entries, an explorer every
 * month); its start the end of the last month before the year, or the
 * start of its first month.
 *
 * The source's month ends with the UTC day; a booking's day is the one in the
 * books' time zone (#1236, holdings/books-day.js). A movement between the two
 * ends – 31.12. 23:30 UTC is 01.01. in Berlin – is in the source's balance
 * and not among the period's bookings, or the other way round. The source's
 * balance is carried to the books' end of the day by exactly those movements
 * (`carried`), so start, bookings and end fit, and a movement missing still
 * shows as a gap.
 *
 * @param {Rec} account
 * @param {Rec[]} own
 * @param {Period} period
 * @returns {{ opening: Balance, closing: Balance } | null}
 */
function fromSource(account, own, period) {
	const known =
		period.kind === 'month'
			? monthBalancesInBooks(account)[period.key]
			: yearKnown(account, period);
	if (!known || !/^-?\d+$/.test(String(known.closing ?? '')) || !Number.isInteger(account.decimals))
		return null;
	const decimals = /** @type {number} */ (account.decimals);
	const crypto = Boolean(account.asset && account.asset !== 'EUR');
	const closing = BigInt(known.closing) + carried(own, (day) => day <= period.to, crypto, decimals);
	const during = own.filter((tx) => inPeriod(tx, period));
	const units = (/** @type {bigint} */ u) => (crypto ? u.toString() : null);
	const cents = (/** @type {bigint} */ u) => (crypto ? 0 : valueCents(u.toString(), decimals, '1'));
	/** @type {Balance['source']} */
	const source = ['explorer', 'history'].includes(known.source) ? known.source : 'kraken';
	/** @type {Balance} */
	const end = { cents: cents(closing), units: units(closing), source };
	if (/^-?\d+$/.test(String(known.opening ?? ''))) {
		const opening =
			BigInt(known.opening) + carried(own, (day) => day < period.from, crypto, decimals);
		return {
			opening: { cents: cents(opening), units: units(opening), source },
			closing: end
		};
	}
	if (crypto) {
		const opening =
			closing - during.reduce((s, tx) => s + (hasQuantity(tx) ? BigInt(tx.quantity) : 0n), 0n);
		return { opening: { cents: 0, units: opening.toString(), source: 'derived' }, closing: end };
	}
	const opening = end.cents - during.reduce((s, tx) => s + Number(tx.amountCents ?? 0), 0);
	return { opening: { cents: opening, units: null, source: 'derived' }, closing: end };
}

/**
 * What carries a source's balance at the end of a UTC day to the end of that
 * day in the books' time zone, in the account's smallest unit: less the
 * movements the source counted by then and the books count later, plus those
 * the books count by then and the source later. 0 where no booking's day
 * moved.
 *
 * @param {Rec[]} own
 * @param {(day: string) => boolean} by whether a day counts up to the boundary
 * @param {boolean} crypto
 * @param {number} decimals
 */
function carried(own, by, crypto, decimals) {
	let sum = 0n;
	for (const tx of own) {
		if (tx.sourceDay === undefined) continue;
		const atSource = by(sourceDay(tx));
		if (atSource === by(String(tx.bookedOn ?? ''))) continue;
		const units = crypto
			? hasQuantity(tx)
				? BigInt(tx.quantity)
				: 0n
			: BigInt(Math.round(Number(tx.amountCents ?? 0))) * 10n ** BigInt(Math.max(decimals - 2, 0));
		sum += atSource ? -units : units;
	}
	return sum;
}

/**
 * A year's start and end from the months the source knows, as one month's
 * record; null when it knows none up to the year's end.
 *
 * @param {Rec} account
 * @param {Period} period
 * @returns {{ opening?: string, closing: string, source?: string } | null}
 */
function yearKnown(account, period) {
	/** @type {Record<string, Rec>} */
	const all = monthBalancesInBooks(account);
	const months = Object.keys(all)
		.filter((m) => /^\d{4}-\d{2}$/.test(m) && /^-?\d+$/.test(String(all[m]?.closing ?? '')))
		.sort();
	const upTo = months.filter((m) => m <= period.last);
	if (!upTo.length) return null;
	const end = all[upTo[upTo.length - 1]];
	const before = months.filter((m) => m < period.first);
	const firstIn = upTo.find((m) => m >= period.first);
	const opening = before.length
		? String(all[before[before.length - 1]].closing)
		: firstIn !== undefined && /^-?\d+$/.test(String(all[firstIn]?.opening ?? ''))
			? String(all[firstIn].opening)
			: undefined;
	return {
		...(opening === undefined ? {} : { opening }),
		closing: String(end.closing),
		source: end.source
	};
}

/**
 * @param {Rec} account
 * @param {Rec[]} own
 * @param {Period} period
 * @returns {{ opening: Balance, closing: Balance } | null}
 */
function derived(account, own, period) {
	const end = period.to;
	if (typeof account.balance !== 'string' || !Number.isInteger(account.decimals)) return null;
	if (!account.balanceOn || String(account.balanceOn) < end) return null;
	const decimals = /** @type {number} */ (account.decimals);
	let current;
	try {
		current = BigInt(toUnits(account.balance, decimals));
	} catch {
		return null;
	}
	const after = own.filter((tx) => String(tx.bookedOn ?? '') > end);
	const during = own.filter((tx) => inPeriod(tx, period));

	if (account.asset && account.asset !== 'EUR') {
		const sum = (/** @type {Rec[]} */ txs) =>
			txs.reduce((s, tx) => s + (hasQuantity(tx) ? BigInt(tx.quantity) : 0n), 0n);
		const closing = current - sum(after);
		const opening = closing - sum(during);
		return {
			opening: { cents: 0, units: opening.toString(), source: 'derived' },
			closing: { cents: 0, units: closing.toString(), source: 'derived' }
		};
	}
	const sumCents = (/** @type {Rec[]} */ txs) =>
		txs.reduce((s, tx) => s + Number(tx.amountCents ?? 0), 0);
	const closing = valueCents(current.toString(), decimals, '1') - sumCents(after);
	return {
		opening: { cents: closing - sumCents(during), units: null, source: 'derived' },
		closing: { cents: closing, units: null, source: 'derived' }
	};
}

/**
 * The statements of a month: one for every account with a booking in it,
 * ordered by ledger account.
 *
 * @param {object} params
 * @param {string} params.month
 * @param {Rec[]} params.accounts
 * @param {Rec[]} params.transactions
 * @param {Record<string, any>} params.classifications
 * @param {Map<string, string>} params.receiptNumbers
 * @param {boolean} [params.collectFees] network fees as one collective line (#1044); on by default
 * @param {Map<string, import('./plan.js').TransferAmount> | null} [params.transferAmounts] own
 *   crypto transfers at cost (#1234)
 * @param {Map<string, import('./plan.js').LineInfo> | null} [params.lineInfo] contra accounts and
 *   reasons (#1256)
 * @returns {Statement[]}
 */
export function monthStatements({
	month,
	accounts,
	transactions,
	classifications,
	receiptNumbers,
	collectFees = true,
	transferAmounts = null,
	lineInfo = null
}) {
	const used = new Set(
		transactions
			.filter((tx) => !tx.deleted && String(tx.bookedOn ?? '').slice(0, 7) === month)
			.map((tx) => tx.accountId)
	);
	const sorted = accounts
		.filter((a) => used.has(a.id) && !a.deleted)
		.sort((a, b) => {
			const la = String(ledgerOf(a) ?? '');
			const lb = String(ledgerOf(b) ?? '');
			return la === lb ? (a.name < b.name ? -1 : 1) : la < lb ? -1 : 1;
		});
	return sorted.map((account, index) =>
		buildStatement({
			month,
			account,
			index,
			transactions,
			classifications,
			receiptNumbers,
			collectFees,
			transferAmounts,
			lineInfo
		})
	);
}

/**
 * The statements of a year (#1193): one for every account that existed by
 * its end – also without a booking in it, as the confirmation of its balance –
 * ordered by ledger account. An account whose first booking and first known
 * balance are after the year has none.
 *
 * @param {object} params
 * @param {string | number} params.year the calendar year the fiscal year starts in
 * @param {number} [params.startMonth] 1–12, the month the fiscal year starts in
 * @param {Rec[]} params.accounts
 * @param {Rec[]} params.transactions
 * @param {Record<string, any>} params.classifications
 * @param {Map<string, string>} params.receiptNumbers transaction id → what the month's
 *   statement names in its Beleg column
 * @param {boolean} [params.collectFees]
 * @param {Map<string, import('./plan.js').TransferAmount> | null} [params.transferAmounts] own
 *   crypto transfers at cost (#1234), of every month of the year
 * @param {Map<string, import('./plan.js').LineInfo> | null} [params.lineInfo] contra accounts and
 *   reasons (#1256), of every month of the year
 * @returns {Statement[]}
 */
export function yearStatements({
	year,
	startMonth = 1,
	accounts,
	transactions,
	classifications,
	receiptNumbers,
	collectFees = true,
	transferAmounts = null,
	lineInfo = null
}) {
	const period = yearPeriod(year, startMonth);
	const live = transactions.filter((tx) => !tx.deleted);
	// An account taken over after the period was not the company's in it.
	const ours = (/** @type {Rec} */ a) => {
		const taken = takeoverOf(a);
		return !taken || taken.at.slice(0, 10) <= period.to;
	};
	const existed = (/** @type {Rec} */ a) =>
		ours(a) &&
		(live.some((tx) => tx.accountId === a.id && String(tx.bookedOn ?? '') <= period.to) ||
			Object.keys(monthBalancesInBooks(a)).some((m) => m <= period.last) ||
			(typeof a.balance === 'string' &&
				String(a.balanceOn ?? '') >= period.to &&
				existedBy(a, period)));
	const sorted = accounts.filter((a) => !a.deleted && existed(a)).sort(byLedger);
	return sorted.map((account, index) =>
		buildStatement({
			period,
			account,
			index,
			transactions: live,
			classifications,
			receiptNumbers,
			collectFees,
			transferAmounts,
			lineInfo
		})
	);
}

/**
 * An account without bookings or month balances by the year's end counts only
 * when it was set up before the year ended.
 *
 * @param {Rec} account
 * @param {Period} period
 */
function existedBy(account, period) {
	const created = String(account.createdAt ?? '').slice(0, 10);
	return /^\d{4}-\d{2}-\d{2}$/.test(created) && created <= period.to;
}

/** By ledger account, then name. @param {Rec} a @param {Rec} b */
function byLedger(a, b) {
	const la = String(ledgerOf(a) ?? '');
	const lb = String(ledgerOf(b) ?? '');
	return la === lb ? (a.name < b.name ? -1 : 1) : la < lb ? -1 : 1;
}
