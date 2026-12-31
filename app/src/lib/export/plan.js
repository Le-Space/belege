// What a month's DATEV export holds, before anything is written: the lines
// of the Buchungsstapel, the receipts and their numbers, and the check list
// the export page shows. Pure, from the records the app already has.
//
// Decisions (docs/export.md):
//   - every booking of the month needs a confirmed account ("Übernehmen");
//     the check list blocks the export until it has one, also for fees and
//     transfers, whose suggestion is automatic but still confirmed
//   - every bank account with a booking in the month needs its ledger
//     account (Eigene Anweisungen)
//   - one line per booking; Konto = the bank's ledger account, Gegenkonto =
//     the confirmed account; Belegdatum = the booking date, so every line
//     lies inside the stack's period
//   - what moved on a wallet or an exchange account before it was taken over
//     (takeover/rule.js) is no booking of the company's: not in the lines, the
//     statements or the check list; the take-over's own booking is one line,
//     the crypto account against the loan account (or the account named)
//   - a booking with several receipts: the first receipt's number in
//     Belegfeld 1; all its receipts go into the ZIP
//   - an own transfer between two of our accounts whose other side is in
//     the books is exported once, from the account with the lower ledger
//     number, against the other bank's ledger account (not 1360, which
//     would then stay open); the other side is left out of the stack
//   - when its two sides fall in two months (out on the 31st, in on the
//     2nd), each side goes in its own month against Geldtransit (1360, or
//     the chart's Geldtransit account, SKR 04 1460): each bank's ledger then
//     shows what its statement shows that month, and a month exported before
//     the other side came in needs no change (#29). 1360 is even once both
//     months are booked
//   - an own transfer whose other side is not in the books goes against
//     Geldtransit, which stays open by its amount: the check list says so
//   - an own transfer of a crypto asset is booked at the acquisition cost of
//     the units it moves, by the books' method, not at its day's value (#1234,
//     #1235, holdings/transfers.js): it realises nothing, both sides carry the
//     same amount – one line between the two ledger accounts, or, across a
//     month's end, two lines that even out on Geldtransit – and each ledger
//     account keeps the cost the Bestandsliste lists. A transfer whose cost is
//     not known is held back and listed, never booked at a guess. A trade's
//     leg against euros or another asset stays at its value
//   - what an own crypto transfer that moves cost is, is one rule for the
//     holdings, this plan and the statements (#1256, holdings/books.js
//     `ownTransferRule`): what was recognised as one, whatever account it was
//     confirmed on. Confirmed on Geldtransit, or directly on the other own
//     account's ledger account, it is paired as above. Confirmed on another
//     account, it keeps that account as its contra account and is booked there
//     at cost; its other side then stays on Geldtransit, and the check list
//     names both (`transferElsewhere`). Every booking's contra account, the
//     other own account of a transfer and the reason a line stays at its
//     day's value go to the statements (`lineInfo`)
//   - receipt numbers YYYY-MM-NNN in booking order, kept on the receipt
//     (`exportNumber`) once exported, so a second export gives the same ones
//   - every account with a booking in the month gets a statement in the ZIP
//     (statement.js); a booking without a receipt of its own – a fee, an own
//     transfer, a reward – carries that statement's number (KA-YYYY-MM-<ledger>)
//     in Belegfeld 1: the statement is its receipt. Without statements (the
//     export page's choice) there is none in the ZIP, and Belegfeld 1 of such
//     a booking stays empty rather than name a document that is not there
//   - a month's consumption Eigenbelege (consumption.js, #1034) go into the ZIP
//     numbered after the bookings' receipts, also when no
//     booking of the month carries them
//   - an invoice of ours cancelled before it was paid and its Storno (#1319,
//     receipts/cancelled.js) go into the ZIP too, each in its own document's month,
//     numbered after everything else and listed in the overview as a pair that
//     cancels out. No booking line: whether the bookkeeping wants one is not
//     decided. Not in a crypto package (#294): they belong to no crypto booking.
//     With a payment linked to either they are no such pair, and go in with it
//   - optionally (#323), a booking without a confirmed account goes onto a
//     suspense account named in the settings instead of blocking the export:
//     no BU key, its Buchungstext starting with "Ungeklärt:", to be re-booked
//     in the bookkeeping. An own transfer whose other side is in the books
//     still goes against that bank's ledger account; nothing is unclear there.
//     A bank account without its ledger account still blocks
//   - optionally (#934, booking/settings.js `invoiceBookings`, off by default),
//     an invoice that comes before its payment is two bookings: the invoice on
//     its date in its month's stack, the payment on its day against the
//     personal account (export/invoice-bookings.js). Off, nothing here changes
//   - optionally (#294), only the crypto bookings – wallets and exchange
//     accounts – for a bookkeeping program that reads the bank itself, or the
//     opposite, only the bank's (`scope`, see `inScope`). Bookings outside the
//     scope are left out before any line is built; an own transfer between a
//     crypto account and a bank account then goes in on the side in scope
//     against Geldtransit (the first of `transitAccounts`), not against the
//     other account's ledger: the program that books the other side itself
//     books it against Geldtransit too, and neither ledger counts it twice.
//     Geldtransit stays open in the package by design – the overview says so,
//     the check list does not. Receipts: only those of the bookings in scope;
//     the month's consumption Eigenbelege, which are always crypto, all in a
//     crypto package and none in a bank package; statements: only the accounts
//     in scope. 'all' (the default) changes nothing
//   - a fee and its VAT line the person confirmed as one, gross (#927,
//     booking/vat-pair.js): one line of the gross amount on the fee's account
//     with its BU key, on the later of the two days, with a text that names
//     both. Booked apart ('separate', 'expense'), they stay two lines. A
//     booking without such a pair is untouched

import { cleanPrivateShare, splitCents } from '../booking/private-share.js';
import { loanMark } from '../loans/lenders.js';
import { isBookingConfirmed } from '../booking/suggest.js';
import { ledgerOf } from '../booking/settings.js';
import { isActive } from '../matching/engine.js';
import { isTxCovered, matchesOfTx } from '../matching/view.js';
import { dayNumber } from '../matching/normalize.js';
import { MIRROR_DAYS } from '../matching/context.js';
import { needsConfirmation } from '../receipts/import.js';
import { cancellationOf, settledPairs } from '../receipts/cancelled.js';
import { findDuplicates } from '../receipts/duplicates.js';
import { payrollText } from '../matching/payroll.js';
import { receiptDate, receiptVendor } from '../receipts/view.js';
import { TRANSFER_ACCOUNT, isAccountNumber } from '../booking/skr03.js';
import { lacksRateOrigin } from '../assets/rate-origin.js';
import { hasQuantity, notInEuros, quantityText } from '../assets/valuation.js';
import { accountLabel } from '../bank/format.js';
import { ownTransferRule } from '../holdings/books.js';
import { DOCUMENT_LOCALE } from '../i18n/index.js';
import { monthStatements } from './statement.js';
import { inBooksDays } from '../holdings/books-day.js';
import { beforeTakeover, inBooks } from '../takeover/rule.js';
import { consumptionReceipt } from './consumption.js';
import { isTestBooking } from '../sample/test-bookings.js';
import { invoicePlannedLines, isInvoiceFirst } from './invoice-bookings.js';
import { amount as euroText } from './datev.js';

/** @typedef {Record<string, any>} Rec */
/** @typedef {import('../matching/classify.js').Classification} Classification */

/**
 * Which bookings a month's export holds (#294): all of them, only those on
 * crypto accounts (wallets, exchange accounts), or only the others.
 *
 * @typedef {'all' | 'crypto' | 'bank'} ExportScope
 */

/** @type {readonly ExportScope[]} */
export const EXPORT_SCOPES = Object.freeze(['all', 'crypto', 'bank']);

/** An own wallet or an exchange account. @param {Rec | null | undefined} account */
export const isCryptoAccount = (account) =>
	account?.kind === 'wallet' || account?.kind === 'exchange';

/**
 * Whether a booking on this account (null: none known) belongs in an export of
 * the scope. A booking without an account is no crypto booking.
 *
 * @param {ExportScope} scope
 * @param {Rec | null | undefined} account
 */
export function inScope(scope, account) {
	if (scope === 'crypto') return isCryptoAccount(account);
	if (scope === 'bank') return !isCryptoAccount(account);
	return true;
}

/** A number the export gave a receipt. */
export const RECEIPT_NUMBER = /^(\d{4}-\d{2})-(\d{3})$/;

/**
 * @typedef {object} PlannedLine
 * @property {Rec} tx
 * @property {Rec | null} bank the bank account record
 * @property {Rec[]} receipts linked receipts, first one first
 * @property {Rec | null} match the first receipt's active match
 * @property {Rec | null} transferWith the other side, for a transfer exported once – or, with a
 *   scope (#294), the other side outside it, this line then against Geldtransit
 * @property {boolean} [scopedTransit] an own transfer whose other side is outside the scope (#294):
 *   against Geldtransit, which the other side's booking evens out where it is booked
 * @property {import('./datev.js').BookingLine} line
 * @property {Rec[]} [collected] a collective booking's bookings (#305): `tx` is the last of them
 * @property {boolean} [suspense] on the suspense account: no confirmed account (#323)
 * @property {{ part: 'business' | 'private', percent: number }} [share] one of the two lines of a payment that is partly
 *   private use (booking/private-share.js): together they are the payment
 * @property {'principal' | 'interest'} [loanPart] one of the two lines of a loan payment that pays both
 *   the loan back and interest (#1258): together they are the payment
 * @property {'invoice' | 'payment'} [invoice] one of the two bookings of an invoice paid after its date (#934):
 *   the invoice on its date, or the payment against the personal account
 * @property {Rec} [vatPairTax] a fee joined with its VAT line (#927): `tx` is the fee, this the VAT line
 * @property {import('../holdings/realised.js').Realised} [realised] the realised gain or loss of a crypto
 *   disposal (#1224): `tx` is the disposal, the line books the result on its ledger account
 * @property {import('../holdings/transfers.js').TransferCost} [atCost] an own crypto transfer
 *   (#1234): the line's amount is the acquisition cost of the units moved, not the day's value
 */

/**
 * What an own crypto transfer is booked at (#1234): its cost, signed from its
 * account's view – or, where the cost is not known, the side that says why.
 *
 * @typedef {{ cents: number, cost: import('../holdings/transfers.js').TransferCost } | { unknown: { id: string, unknown: import('../holdings/transfers.js').TransferCost['unknown'] | 'not-in-holdings' } }} TransferAmount
 */

/**
 * Why a line stands as it does (#1256):
 * `trade-leg` – recognised as an own transfer, but its other side is euros or another asset: the
 *   leg of a trade, a disposal or an acquisition at its day's value;
 * `trade-open` – an exchange trade's outgoing leg whose other side is not in the books: sent out
 *   at cost like a transfer, so no result is known;
 * `no-other-side` – an own transfer whose other side is not in the books;
 * `elsewhere` – an own crypto transfer confirmed on another account than Geldtransit: at cost,
 *   against that account;
 * `transit-unrecognised` – a crypto booking confirmed on Geldtransit that was not recognised as
 *   an own transfer: at its day's value, a disposal or an acquisition for the holdings.
 *
 * @typedef {'trade-leg' | 'trade-open' | 'no-other-side' | 'elsewhere' | 'transit-unrecognised'} LineReason
 */

/**
 * What a statement says about a booking beside its amount (#1256).
 *
 * @typedef {object} LineInfo
 * @property {{ account: string, proposed: boolean } | null} contra the ledger account it was
 *   booked against: the confirmed one, or – `proposed` – the one its classification proposes;
 *   null when there is neither
 * @property {{ account: string, percent: number }} [share] a private share of it (#935)
 * @property {{ principalCents: number, interestCents: number, account: string }} [loan] a loan payment
 *   that pays both the loan back and interest (#1258): its two parts in signed cents, and the
 *   account the interest part goes against – as the export's two lines
 * @property {{ accountId: string, label: string, ledger: string }} [other] an own transfer's
 *   (or a trade leg's) other own account
 * @property {LineReason[]} [why]
 */

/**
 * @typedef {object} MonthPlan
 * @property {string} month
 * @property {Rec[]} bookings the month's bookings, by date
 * @property {number} fakeTokens fake-token entries of the month left out (address poisoning: nothing moved)
 * @property {number} beforeTakeovers bookings of the month left out: before their account was taken over
 * @property {PlannedLine[]} lines what goes into the Buchungsstapel
 * @property {{ tx: Rec, other: Rec, amountCents: number }[]} transferSides bookings left out: the other
 *   side of a transfer line, with the amount it is booked at there
 * @property {Map<string, TransferAmount>} transferAmounts the month's own crypto transfers that are
 *   booked at cost (#1234), by booking id; empty without `transfers`
 * @property {Map<string, LineInfo>} lineInfo every booking of the month: its contra account, an own
 *   transfer's other account, why it stands as it does (#1256) – what the statements show
 * @property {Map<string, string>} numbers receipt id → its number
 * @property {{ receiptId: string, number: string }[]} newNumbers numbers given in this export
 * @property {{ receipt: Rec, partner: Rec }[]} cancelled the month's cancelled invoices and Stornos that
 *   cancel out (#1319), each with its other document, by date: in the ZIP, in no line
 * @property {Rec[]} receipts the receipts that go into the ZIP (with a file, released)
 * @property {import('./statement.js').Statement[]} statements one per account with a booking in the month
 * @property {{ unassigned: Rec[], noLedger: Rec[], noBankAccount: Rec[], missingReceipt: Rec[], unlinkedReceipts: Rec[], copies: Rec[], unverified: Rec[], unpriced: Rec[], rateOrigin: Rec[], notInEuros: Rec[], suspense: Rec[], cancelledPaid: Rec[], openTransit: Rec[], realisedUnknown: Rec[], realisedHeld: Rec[], transferUnknown: Rec[], transferElsewhere: Rec[], tradeOpen: Rec[], transitAtValue: Rec[], loanSplitHeld: Rec[], leftOut: Rec[] }} checks
 *   leftOut: crypto bookings up to this month that the holdings cannot count: the acquisition
 *   costs, results and holdings of their asset are computed without them;
 *   loanSplitHeld: loan payments marked as paying both the loan back and interest (#1258) while no
 *   account of accrued interest is saved – exported as one line on the loan account;
 *   unpriced: crypto bookings whose rate is missing – no euro amount to export (#162);
 *   rateOrigin: crypto bookings at a rate by hand that does not say where it is from – a hint, no blocker;
 *   notInEuros: bank bookings kept in another currency without a euro value (#1239): a line needs
 *   euros, so nothing is exported until a new sync has valued them;
 *   unlinkedReceipts: the month's receipts linked to no payment – not in this ZIP;
 *   copies: the month's receipts that copy one already linked (receipts/duplicates.js) – not counted
 *   as unlinked, to be sorted out as duplicates;
 *   cancelledPaid: the month's cancelled invoices with a payment linked and none paid back (#1319):
 *   money received that may need refunding – a hint, no blocker;
 *   suspense: bookings that go onto the suspense account (#323) – no blocker, to be re-booked;
 *   openTransit: own transfers whose other side is not in the books – Geldtransit stays open by their amount;
 *   transferUnknown: own crypto transfers whose acquisition cost is not known (#1234), or whose
 *   other side in the same asset the holdings do not count as a transfer – held back, not
 *   in the stack, no blocker;
 *   transferElsewhere: own transfers with a side confirmed on another account than Geldtransit
 *   (#1256) – a crypto side is booked at cost against that account, the other side stays open on
 *   Geldtransit;
 *   tradeOpen: outgoing exchange trade legs whose other side is not in the books (#1256) – sent
 *   out at cost, no result known;
 *   transitAtValue: crypto bookings confirmed on Geldtransit that were not recognised as an own
 *   transfer (#1256) – at their day's value, a disposal or an acquisition for the holdings
 * @property {{ invoiceEarlier: Rec[], invoicePending: Rec[] }} invoiceChecks with two bookings per
 *   invoice (#934): payments of the month whose invoice line lies in an earlier month's stack, and
 *   later payments of this month's invoices without a confirmed account (their invoice line is not
 *   in this stack yet); empty without
 * @property {number} tests test bookings in the month, exported or not
 * @property {boolean} testsIncluded whether they are in this package
 * @property {ExportScope} scope which bookings the package holds (#294)
 * @property {'none' | 'all' | 'mixed'} sample sample bookings in the month (issue #200): none, only such, or
 *   mixed with real ones – which is never exported
 * @property {boolean} blocked
 */

/**
 * A receipt that is a mail without an attachment: no file, the mail's text
 * kept. It goes into the ZIP as a PDF made from that text (mail-pdf.js).
 *
 * @param {Rec} r
 */
export const isMailText = (r) =>
	!r.fileCid && r.source === 'mail' && String(r.excerpt ?? '').trim().length > 0;

/** @param {Rec} a @param {Rec} b */
const byDate = (a, b) =>
	a.bookedOn === b.bookedOn ? (a.id < b.id ? -1 : 1) : a.bookedOn < b.bookedOn ? -1 : 1;

/** Geldtransit in SKR 03; the person's chart may name another (chart.js `transitAccounts`). */
const DEFAULT_TRANSIT = new Set([TRANSFER_ACCOUNT]);

/**
 * Whether a booking is an own transfer for the stack's lines – one that pairs
 * with its other side, or goes against Geldtransit: confirmed on Geldtransit
 * (1360, or the chart's Geldtransit account), or – not yet confirmed –
 * classified as one. A crypto booking recognised as one and confirmed directly
 * on the other own account's ledger account (1340 against 1341) is one as
 * well: that is the transfer, booked without Geldtransit (#1256).
 *
 * A person who confirmed another account decided where the booking goes: it
 * keeps that account. What it is booked at is another question – an own
 * crypto transfer stays at cost there (holdings/books.js `ownTransferRule`).
 *
 * @param {Rec} tx
 * @param {Record<string, Classification>} classifications
 * @param {Set<string>} [transit]
 * @param {Rec[] | null} [accounts] the books' accounts, to know the other account's ledger account
 */
function isTransfer(tx, classifications, transit = DEFAULT_TRANSIT, accounts = null) {
	const c = /** @type {Rec | undefined} */ (classifications[tx.id]);
	if (!isBookingConfirmed(tx)) return c?.kind === 'own-transfer';
	const account = String(tx.booking.account);
	if (transit.has(account)) return true;
	// Crypto only: a bank booking confirmed on another account stays what the person made it.
	if (c?.kind !== 'own-transfer' || !hasQuantity(tx) || !accounts || !c.counterAccountId)
		return false;
	const other = accounts.find((a) => a.id === c.counterAccountId && !a.deleted);
	return Boolean(other) && ledgerOf(other) === account;
}

/**
 * The other side of an own transfer in the books: the counter-booking the
 * classification found, or the one booking on another account with the
 * opposite amount within a few days that is a transfer too.
 *
 * @param {Rec} tx
 * @param {Rec[]} transactions all of them, every month
 * @param {Record<string, Classification>} classifications
 * @param {Set<string>} [transit] the Geldtransit accounts (chart.js `transitAccounts`)
 * @param {Rec[] | null} [accounts] the books' accounts (`isTransfer`)
 * @returns {Rec | null}
 */
export function transferCounterpart(
	tx,
	transactions,
	classifications,
	transit = DEFAULT_TRANSIT,
	accounts = null
) {
	if (!isTransfer(tx, classifications, transit, accounts)) return null;
	const named = classifications[tx.id]?.counterBookingId;
	if (named) {
		const found = transactions.find((o) => o.id === named && !o.deleted);
		if (found) return found;
	}
	const day = dayNumber(tx.bookedOn);
	if (day === null) return null;
	const candidates = transactions.filter((o) => {
		const d = dayNumber(o.bookedOn);
		return (
			!o.deleted &&
			o.id !== tx.id &&
			o.accountId !== tx.accountId &&
			o.amountCents === -tx.amountCents &&
			(o.currency ?? 'EUR') === (tx.currency ?? 'EUR') &&
			d !== null &&
			Math.abs(d - day) <= MIRROR_DAYS &&
			isTransfer(o, classifications, transit, accounts)
		);
	});
	return candidates.length === 1 ? candidates[0] : null;
}

/**
 * What an own crypto transfer is booked at (#1234, #1235): the acquisition
 * cost of the units it moves (holdings/transfers.js), out of its account or
 * into it. Null where the day's value stays: a booking the holdings do not
 * know as a transfer, or one whose other side is no movement of the same
 * asset – a trade's leg against euros or another asset, a bank. Where its
 * cost, or its other side's, is not known: `unknown`, never a guess – also
 * where its other side is in the same asset and the holdings do not know it as
 * a transfer (`not-in-holdings`): the cost that left one side then arrived
 * nowhere, and the day's value would hide it.
 *
 * @param {Rec} tx a booking the holdings count as an own transfer
 * @param {Rec | null} found its other side in the books (`transferCounterpart`)
 * @param {Map<string, import('../holdings/transfers.js').TransferCost> | null | undefined} transfers
 * @returns {TransferAmount | null}
 */
export function transferAmount(tx, found, transfers) {
	const c = transfers?.get(String(tx.id));
	if (!c || !transfers) return null;
	const o = found ? transfers.get(String(found.id)) : null;
	if (found && !o && hasQuantity(found) && found.asset === c.asset)
		return { unknown: { id: String(found.id), unknown: 'not-in-holdings' } };
	if (found && (!o || o.asset !== c.asset)) return null;
	if (c.unknown) return { unknown: c };
	if (o?.unknown) return { unknown: o };
	return { cents: c.side === 'out' ? -c.cost : c.cost, cost: c };
}

/**
 * Of a transfer's two sides, the one that is exported: the lower ledger
 * account, and on a tie the older record.
 *
 * @param {{ tx: Rec, ledger: string }} a
 * @param {{ tx: Rec, ledger: string }} b
 */
function exportsSide(a, b) {
	const x = Number(a.ledger);
	const y = Number(b.ledger);
	return x !== y ? x < y : a.tx.id < b.tx.id;
}

/**
 * Receipt numbers for the month: the ones given before are kept, new ones
 * continue after the highest number of this month.
 *
 * @param {string} month YYYY-MM
 * @param {Rec[]} ordered receipts in the order they are numbered
 * @param {Rec[]} allReceipts to find the numbers already given
 */
export function numberReceipts(month, ordered, allReceipts) {
	let highest = 0;
	for (const r of allReceipts) {
		const m = RECEIPT_NUMBER.exec(String(r.exportNumber ?? ''));
		if (m && m[1] === month) highest = Math.max(highest, Number(m[2]));
	}
	/** @type {Map<string, string>} */
	const numbers = new Map();
	/** @type {{ receiptId: string, number: string }[]} */
	const fresh = [];
	for (const r of ordered) {
		if (numbers.has(r.id)) continue;
		if (RECEIPT_NUMBER.test(String(r.exportNumber ?? ''))) {
			numbers.set(r.id, String(r.exportNumber));
			continue;
		}
		const number = `${month}-${String(++highest).padStart(3, '0')}`;
		numbers.set(r.id, number);
		fresh.push({ receiptId: r.id, number });
	}
	return { numbers, fresh };
}

/**
 * What the Buchungstext says: the receipt's vendor, else the counterparty,
 * else the purpose. A crypto movement adds what moved (`… 0,015 BTC`), in
 * front of the 60-character cut, so the quantity is never the part cut off.
 * A wage, a payroll tax, contributions or a tax payment (#233) say what they
 * are and for when instead: "Lohn 12/2025 Max Beispiel".
 *
 * @param {Rec} tx
 * @param {Rec | null} receipt
 * @param {Rec | null} [classification]
 */
export function bookingText(tx, receipt, classification = null) {
	const payroll = payrollText(classification, tx);
	if (payroll) return payroll;
	const vendor = receipt ? receiptVendor(/** @type {any} */ (receipt)) : '';
	const base =
		vendor && vendor !== '—'
			? vendor
			: String(tx.counterparty ?? '').trim() || String(tx.purpose ?? '').trim();
	const quantity = quantityText(tx, DOCUMENT_LOCALE).replace(/\u00a0/g, ' ');
	if (!quantity) return base;
	const room = 60 - quantity.length - 1;
	return base ? `${base.slice(0, Math.max(room, 0)).trim()} ${quantity}` : quantity;
}

/**
 * Network fees one usage statement covers (an Akash month, akash/statement.js,
 * #305) go into the Buchungsstapel as one collective booking per statement,
 * account, contra account, BU key and cost centre: their sum, on the last
 * fee's day, with the statement's receipt number. The statement lists each.
 * One fee alone stays as it is.
 *
 * @param {PlannedLine[]} lines
 * @param {string} month YYYY-MM
 * @returns {PlannedLine[]}
 */
export function collectNetworkFees(lines, month) {
	/** @type {Map<string, PlannedLine[]>} */
	const groups = new Map();
	/** @type {PlannedLine[]} */
	const rest = [];
	for (const l of lines) {
		const statement = l.receipts.find((r) => r.selfReceipt?.kind === 'akash-statement');
		if (l.tx.movement !== 'fee' || !statement || l.transferWith || l.suspense) {
			rest.push(l);
			continue;
		}
		const key = [
			statement.id,
			l.line.account,
			l.line.contra,
			l.line.taxKey,
			l.line.costCentre ?? ''
		].join('|');
		groups.set(key, [...(groups.get(key) ?? []), l]);
	}
	/** @type {PlannedLine[]} */
	const collected = [];
	for (const group of groups.values()) {
		if (group.length === 1) {
			collected.push(group[0]);
			continue;
		}
		const last = group.reduce((a, b) => (String(b.tx.bookedOn) > String(a.tx.bookedOn) ? b : a));
		const [y, m] = month.split('-');
		collected.push({
			...last,
			collected: group.map((l) => l.tx),
			line: {
				...last.line,
				amountCents: group.reduce((n, l) => n + l.line.amountCents, 0),
				date: String(last.tx.bookedOn),
				// eslint-disable-next-line belege/no-german -- Buchungstext, a German document (#192)
				text: `Netzwerkgebühren Akash ${m}/${y} (${group.length} Tx)`
			}
		});
	}
	return [...rest, ...collected].sort((a, b) =>
		String(a.line.date).localeCompare(String(b.line.date))
	);
}

/** A line that is only its booking: no share, no transfer, no invoice, nothing collected. @param {PlannedLine} l */
const plainLine = (l) => !l.share && !l.transferWith && !l.invoice && !l.suspense && !l.collected;

/**
 * A fee and its VAT line confirmed as one gross booking (#927, booking/vat-pair.js
 * mode 'gross') become one line: the sum, on the fee's account and key, on the
 * later of the two days, the fee's receipt (else the VAT line's, else the
 * statement) in Belegfeld 1, and both receipts in the ZIP. Only when both lines
 * are in this stack, plain, on the same bank, account and key; otherwise they
 * stay two lines, which the linear key still books right. Every other line is
 * returned as it came.
 *
 * @param {PlannedLine[]} lines
 * @returns {PlannedLine[]}
 */
export function joinVatPairs(lines) {
	const byTx = new Map(lines.map((l) => [l.tx.id, l]));
	/** @type {Set<PlannedLine>} */
	const gone = new Set();
	/** @type {Map<PlannedLine, PlannedLine>} */
	const joined = new Map();
	for (const fee of lines) {
		const mark = fee.tx.booking?.vatPair;
		if (mark?.role !== 'fee' || mark.mode !== 'gross') continue;
		const tax = byTx.get(String(mark.with));
		const back = tax?.tx.booking?.vatPair;
		if (!tax || back?.role !== 'tax' || back.with !== fee.tx.id || back.mode !== 'gross') continue;
		if (!plainLine(fee) || !plainLine(tax)) continue;
		if (
			fee.line.account !== tax.line.account ||
			fee.line.contra !== tax.line.contra ||
			fee.line.taxKey !== tax.line.taxKey
		) {
			continue;
		}
		const date = tax.line.date > fee.line.date ? tax.line.date : fee.line.date;
		// Buchungstext, a German document (#192).
		const suffix = ` inkl. ${Number(mark.rate) || ''}% USt`;
		joined.set(fee, {
			...fee,
			vatPairTax: tax.tx,
			receipts: [...fee.receipts, ...tax.receipts.filter((r) => !fee.receipts.includes(r))],
			match: fee.match ?? tax.match,
			line: {
				...fee.line,
				amountCents: fee.line.amountCents + tax.line.amountCents,
				date,
				receiptNumber:
					fee.receipts.length || !tax.receipts.length
						? fee.line.receiptNumber
						: tax.line.receiptNumber,
				text: `${fee.line.text.slice(0, 60 - suffix.length).trim()}${suffix}`
			}
		});
		gone.add(tax);
	}
	if (!joined.size) return lines;
	return lines
		.filter((l) => !gone.has(l))
		.map((l) => joined.get(l) ?? l)
		.sort((a, b) => String(a.line.date).localeCompare(String(b.line.date)));
}

/**
 * @typedef {object} RealisedBookings what the export needs to book realised results (#1224)
 * @property {Map<string, import('../holdings/realised.js').Realised>} results by booking id
 *   (holdings/realised.js `realisedResults`, over all the books)
 * @property {string} gain the account of a realised gain
 * @property {string} loss the account of a realised loss
 * @property {boolean} [held] the two accounts were never saved (#1230): no line is added, the
 *   disposals that would get one are listed in `checks.realisedHeld`
 */

/** How a method is named in a Buchungstext. */
const METHOD_TEXT = /** @type {const} */ ({ fifo: 'FIFO', average: 'gl. Durchschnitt' });

/**
 * One line per crypto disposal in the stack with a known result other than
 * nothing (#1224): on the disposal's day, the asset's ledger account against
 * the gain or the loss account, the disposal's Belegfeld 1. A gain raises the
 * ledger account (S), a loss lowers it (H): with them, the ledger account
 * carries the acquisition cost of what is still held, and nothing at
 * quantity 0. Derived from the books each time, so an export made again
 * gives the same lines, never one more. An own transfer is no disposal and
 * has no result: it is booked at cost (#1234). A swap whose two legs were confirmed on Geldtransit is
 * exported like a transfer, as one line between the two ledger accounts
 * (#1233): its outgoing leg is a disposal all the same, whichever of the two
 * legs carries the line, and gets its result line on its own ledger account.
 * A disposal whose result is not known gets no line and is listed.
 *
 * @param {PlannedLine[]} lines
 * @param {RealisedBookings} realised
 * @returns {{ lines: PlannedLine[], unknown: Rec[] }}
 */
export function realisedLines(lines, realised) {
	/** @type {PlannedLine[]} */
	const out = [];
	/** @type {Rec[]} */
	const unknown = [];
	const seen = new Set();
	for (const l of lines) {
		if (l.realised || l.invoice === 'invoice') continue;
		/** @type {{ tx: Rec, account: string, costCentre: string }[]} */
		const sides = [...(l.collected ?? [l.tx]), ...(l.vatPairTax ? [l.vatPairTax] : [])].map(
			(tx) => ({ tx, account: l.line.account, costCentre: String(l.bank?.costCentre ?? '') })
		);
		// The other side of a line between two ledger accounts: on the contra account.
		if (l.transferWith && !l.scopedTransit)
			sides.push({ tx: l.transferWith, account: l.line.contra, costCentre: '' });
		for (const { tx, account, costCentre } of sides) {
			const r = realised.results.get(String(tx.id));
			if (!r || seen.has(r.id)) continue;
			seen.add(r.id);
			if (r.result === null) {
				unknown.push(tx);
				continue;
			}
			if (r.result === 0) continue;
			const gain = r.result > 0;
			const head = `${gain ? 'Kursgewinn' : 'Kursverlust'} ${METHOD_TEXT[r.method]} Abgang`;
			const q = quantityText({ ...tx, quantity: r.units }, DOCUMENT_LOCALE).replace(/\u00a0/g, ' ');
			out.push({
				tx,
				bank: l.bank,
				receipts: [],
				match: null,
				transferWith: null,
				realised: r,
				line: {
					amountCents: r.result,
					account,
					contra: gain ? realised.gain : realised.loss,
					taxKey: '',
					date: String(tx.bookedOn),
					receiptNumber: l.line.receiptNumber,
					text: `${head} ${q}`.trim().slice(0, 60),
					costCentre
				}
			});
		}
	}
	return { lines: out, unknown };
}

/**
 * @param {object} params
 * @param {string} params.month YYYY-MM
 * @param {Rec[]} params.transactions
 * @param {Rec[]} params.accounts
 * @param {Rec[]} params.receipts
 * @param {Rec[]} params.matches
 * @param {Record<string, any>} params.classifications
 * @param {boolean} [params.includeTests] take test bookings too (sample/test-bookings.js); off by default
 * @param {boolean} [params.withStatements] the accounts' monthly statements into the ZIP; on by default
 * @param {boolean} [params.collectFees] network fees a usage statement covers as one booking (#305); on by default
 * @param {string} [params.suspenseAccount] bookings without a confirmed account onto this account
 *   instead of blocking (#323); '' (the default) keeps them blocking
 * @param {string[]} [params.transitAccounts] the Geldtransit accounts (chart.js `transitAccounts`):
 *   the first is where an unconfirmed transfer goes; 1360 (SKR 03) without
 * @param {import('./invoice-bookings.js').InvoiceBookings | null} [params.invoiceBookings] two bookings
 *   for an invoice paid after its date (#934); null (the default) keeps one line per payment
 * @param {ExportScope} [params.scope] which bookings (#294): 'all' (the default), only the
 *   crypto accounts', or only the others
 * @param {RealisedBookings | null} [params.realised] the realised result of each crypto disposal as
 *   a line of its own (#1224); null (the default) adds none
 * @param {string} [params.timeZone] the books' time zone (holdings/settings.js); Europe/Berlin
 *   by default. A wallet's or an exchange's booking belongs to the day – and so the month and
 *   the year – its moment has there, as the Bestandsliste counts it (#1236, holdings/books-day.js)
 * @param {string} [params.loanInterestAccount] the saved account of accrued interest on loans to the
 *   company (loans/accounts.js): where the interest part of a loan payment goes (#1258)
 * @param {Map<string, import('../holdings/transfers.js').TransferCost> | null} [params.transfers] the
 *   cost every own crypto transfer moves (holdings/transfers.js `transferCosts`, over all the
 *   books): such a transfer is booked at it (#1234). Null (the default) knows no cost: every
 *   booking at its day's value
 * @param {Rec[]} [params.leftOut] the crypto bookings the holdings leave out (holdings/books.js
 *   `leftOutOfHoldings`, over all the books): listed up to this month, whose costs they would change
 * @returns {MonthPlan}
 */
export function planMonth({
	month,
	transactions: stored,
	accounts,
	receipts,
	matches,
	classifications,
	includeTests = false,
	withStatements = true,
	collectFees = true,
	suspenseAccount = '',
	transitAccounts = [TRANSFER_ACCOUNT],
	invoiceBookings = null,
	scope = 'all',
	realised = null,
	timeZone,
	transfers = null,
	loanInterestAccount = '',
	leftOut = []
}) {
	// What moved before an account was taken over is no booking of the company's
	// (takeover/rule.js): out of the lines, the statements and the check list.
	const everything = inBooksDays(stored, accounts, timeZone);
	const transactions = inBooks(everything, accounts);
	const isBefore = beforeTakeover(accounts);
	const beforeTakeovers = everything.filter(
		(t) => !t.deleted && String(t.bookedOn ?? '').slice(0, 7) === month && isBefore(t)
	).length;
	const suspense = /^\d{4,8}$/.test(suspenseAccount) ? suspenseAccount : '';
	const transitList = transitAccounts.filter((a) => /^\d{4,8}$/.test(String(a)));
	const transit = transitList.length ? new Set(transitList) : DEFAULT_TRANSIT;
	const transitDefault = transitList[0] ?? TRANSFER_ACCOUNT;
	const live = transactions.filter((t) => !t.deleted);
	const ofMonth = live.filter((t) => String(t.bookedOn ?? '').slice(0, 7) === month);
	// Test bookings (sample/test-bookings.js) only on request.
	const tests = ofMonth.filter((t) => isTestBooking(t)).length;
	// A fake token's "transfer" (address poisoning, matching/classify.js `token-spam`) moved
	// nothing: a stranger's contract only reported it. It is no booking – it needs no account
	// and has no rate – so it stays out of the export, and the page says how many did.
	const isFake = (/** @type {Rec} */ t) => classifications[t.id]?.kind === 'token-spam';
	const fakeTokens = ofMonth.filter(isFake).length;
	const accountOf = (/** @type {Rec} */ tx) => accounts.find((a) => a.id === tx.accountId) ?? null;
	/** An own transfer for the lines: on Geldtransit, or on the other account's ledger (#1256). */
	const transferOf = (/** @type {Rec} */ tx) => isTransfer(tx, classifications, transit, accounts);
	// Only the bookings of the scope (#294), before anything is built from them.
	const scoped = (/** @type {Rec} */ t) => scope === 'all' || inScope(scope, accountOf(t));
	const bookings = ofMonth
		.filter((t) => !isFake(t) && (includeTests || !isTestBooking(t)) && scoped(t))
		.sort(byDate);
	const receiptOf = (/** @type {string} */ id) =>
		receipts.find((r) => r.id === id && !r.deleted) ?? null;
	const linkedOf = (/** @type {Rec} */ tx) =>
		matchesOfTx(tx.id, matches).flatMap((m) => {
			const r = receiptOf(m.receiptId);
			return r ? [{ receipt: r, match: m }] : [];
		});

	// The month's consumption Eigenbelege (consumption.js, #1034): in the package
	// whether or not a booking of the month carries them – a month of pure usage
	// has no top-up to link to. After the bookings' receipts.
	const consumption = receipts.filter(
		(r) => !r.deleted && consumptionReceipt(r)?.month === month && !needsConfirmation(r)
	);
	// Two bookings per invoice (#934): only with both personal accounts named.
	const ib =
		invoiceBookings &&
		/^\d{4,8}$/.test(invoiceBookings.creditor) &&
		/^\d{4,8}$/.test(invoiceBookings.debtor)
			? invoiceBookings
			: null;
	/** @param {Rec} tx @param {Rec | null | undefined} r */
	const invoiceFirst = (tx, r) =>
		Boolean(ib) && Boolean(r) && isInvoiceFirst(r, tx) && !transferOf(tx);
	/** This month's invoices paid in a later month: their invoice line goes into this stack. */
	/** @type {{ tx: Rec, receipt: Rec, match: Rec }[]} */
	const laterPaid = [];
	/** @type {Rec[]} later payments of this month's invoices, not confirmed yet */
	const invoicePending = [];
	if (ib) {
		for (const t of live) {
			if (String(t.bookedOn ?? '').slice(0, 7) <= month) continue;
			if (isFake(t) || (!includeTests && isTestBooking(t)) || !scoped(t)) continue;
			const first = linkedOf(t)[0];
			if (!first || !invoiceFirst(t, first.receipt)) continue;
			if (String(receiptDate(/** @type {any} */ (first.receipt))).slice(0, 7) !== month) continue;
			if (isBookingConfirmed(t) && ledgerOf(accountOf(t))) laterPaid.push({ tx: t, ...first });
			else invoicePending.push(t);
		}
	}
	// Receipts in booking order, numbered.
	// With a scope (#294), only receipts linked to its bookings – and the
	// consumption Eigenbelege, which are always crypto (Aleph, Filecoin Pay,
	// Akash): all of them in a crypto package, none in a bank package.
	const monthOfReceipt = (/** @type {Rec} */ r) =>
		String(receiptDate(/** @type {any} */ (r)) ?? '').slice(0, 7);
	const linkedIds = new Set(matches.filter((m) => isActive(m)).map((m) => String(m.receiptId)));
	const isLinked = (/** @type {string} */ id) => linkedIds.has(id);
	/** Every receipt of a pair that cancels out (#1319) → its other document. */
	const pairs = settledPairs(receipts, isLinked);
	const cancelled =
		scope === 'crypto'
			? []
			: receipts
					.filter((r) => pairs.has(r.id) && r.status !== 'ignoriert' && monthOfReceipt(r) === month)
					.map((receipt) => ({ receipt, partner: /** @type {Rec} */ (pairs.get(receipt.id)) }))
					.sort(
						(a, b) =>
							String(receiptDate(/** @type {any} */ (a.receipt))).localeCompare(
								String(receiptDate(/** @type {any} */ (b.receipt)))
							) || (a.receipt.id < b.receipt.id ? -1 : 1)
					);
	const ordered = [
		...bookings.flatMap((tx) => linkedOf(tx).map((x) => x.receipt)),
		...laterPaid.map((x) => x.receipt),
		...(scope === 'bank' ? [] : consumption),
		...cancelled.map((c) => c.receipt)
	];
	const { numbers, fresh } = numberReceipts(month, ordered, receipts);

	/** @type {Map<string, string>} */
	const receiptNumbers = new Map();
	for (const tx of bookings) {
		const first = linkedOf(tx)[0];
		const n = first ? numbers.get(first.receipt.id) : undefined;
		if (n) receiptNumbers.set(tx.id, n);
	}
	// Own crypto transfers at cost (#1234): what each is booked at, for the lines and the statements.
	/** @type {Map<string, Rec | null>} */
	const counterparts = new Map();
	const counterpartOf = (/** @type {Rec} */ tx) => {
		const id = String(tx.id);
		if (!counterparts.has(id))
			counterparts.set(id, transferCounterpart(tx, live, classifications, transit, accounts));
		return /** @type {Rec | null} */ (counterparts.get(id));
	};
	const rule = ownTransferRule({ transactions: live, accounts, classifications });
	// Whatever the holdings count as an own transfer is booked at cost – also one confirmed on
	// another account than Geldtransit (#1256): `transfers` holds exactly those bookings.
	/** @param {Rec} tx @param {Rec | null} found */
	const atCostOf = (tx, found) => {
		if (transfers?.has(String(tx.id))) return transferAmount(tx, found, transfers);
		// By the rule it moves cost, and the holdings do not have it: held back, not at its day's value.
		if (transfers && rule(tx)?.cost && !/^-?0+$/.test(String(tx.quantity)))
			return { unknown: { id: String(tx.id), unknown: /** @type {const} */ ('not-in-holdings') } };
		return null;
	};
	/** @type {Map<string, TransferAmount>} */
	const transferAmounts = new Map();
	for (const tx of ofMonth) {
		if (isFake(tx)) continue;
		const a = atCostOf(tx, transfers?.has(String(tx.id)) ? counterpartOf(tx) : null);
		if (a) transferAmounts.set(String(tx.id), a);
	}
	/** What a booking is booked at: an own crypto transfer its cost, anything else its value. */
	const amountOf = (/** @type {Rec} */ tx, /** @type {Rec | null} */ found) => {
		const a = transferAmounts.get(String(tx.id)) ?? atCostOf(tx, found);
		return a && 'cents' in a ? a.cents : Number(tx.amountCents ?? 0);
	};
	/** Its cost is not known: it is held back. @param {Rec} tx */
	const heldBack = (tx) => {
		const a = transferAmounts.get(String(tx.id));
		return Boolean(a && 'unknown' in a);
	};
	// What the statements say beside the amount (#1256): the contra account, an own transfer's
	// other account, and why a line stands as it does. From the books alone, not from the
	// export's options, so the statement of the ZIP and the one of Zahlungen are the same.
	/** @param {unknown} id */
	const otherAccount = (id) => {
		const a = id ? accounts.find((x) => x.id === id && !x.deleted) : null;
		return a
			? { accountId: String(a.id), label: accountLabel(a), ledger: String(ledgerOf(a) ?? '') }
			: null;
	};
	/** @param {Rec} tx @returns {LineInfo} */
	const infoOf = (tx) => {
		const c = /** @type {Rec | null} */ (classifications[tx.id] ?? null);
		const confirmed = isBookingConfirmed(tx);
		const account = confirmed ? String(tx.booking.account) : '';
		const proposal = !confirmed && isAccountNumber(c?.account) ? String(c?.account) : '';
		const share = confirmed ? cleanPrivateShare(tx.booking?.privateShare) : null;
		const r = rule(tx);
		// Split as the export splits it (below): only with the account of accrued interest.
		const loanInterest =
			confirmed && !share && !transferOf(tx) && /^\d{4,8}$/.test(loanInterestAccount)
				? (loanMark(tx)?.interestCents ?? 0)
				: 0;
		// At cost only where the cost is known to this plan (`transfers`): no claim without it.
		const moves = Boolean(r?.cost) && Boolean(transfers?.has(String(tx.id)));
		const transfer = transferOf(tx);
		const found = transfer ? counterpartOf(tx) : null;
		const otherTx = found ?? r?.other ?? null;
		const other = otherAccount(
			otherTx?.accountId ?? (c?.kind === 'own-transfer' ? c.counterAccountId : null)
		);
		const cryptoBooking = hasQuantity(tx) && isCryptoAccount(accountOf(tx));
		/** @type {LineReason[]} */
		const why = [];
		if (moves) {
			if (!otherTx)
				why.push(
					tx.movement === 'trade' && Number(tx.amountCents ?? 0) < 0
						? 'trade-open'
						: 'no-other-side'
				);
			// On the account its classification proposes (a payment contract's): as proposed, no hint.
			if (confirmed && !transfer && account !== String(c?.account ?? '')) why.push('elsewhere');
		} else if (r && !r.cost) why.push('trade-leg');
		else if (r) {
			// Recognised as a transfer, its cost not known to this plan: nothing is claimed.
		} else if (cryptoBooking && confirmed && transit.has(account) && c?.kind !== 'crypto-swap')
			why.push('transit-unrecognised');
		else if (!cryptoBooking && transfer && !found && c?.kind !== 'crypto-swap')
			why.push('no-other-side');
		return {
			contra: confirmed
				? { account, proposed: false }
				: proposal
					? { account: proposal, proposed: true }
					: null,
			...(share ? { share: { account: share.account, percent: share.percent } } : {}),
			// A loan payment that pays both (#1258): its two parts, as the export's two lines.
			...(loanInterest
				? {
						loan: {
							principalCents: Number(tx.amountCents ?? 0) + loanInterest,
							interestCents: -loanInterest,
							account: loanInterestAccount
						}
					}
				: {}),
			...(other && other.accountId !== String(tx.accountId) ? { other } : {}),
			...(why.length ? { why } : {})
		};
	};
	/** @type {Map<string, LineInfo>} */
	const lineInfo = new Map();
	for (const tx of ofMonth) if (!isFake(tx)) lineInfo.set(String(tx.id), infoOf(tx));
	const reasonOf = (/** @type {Rec} */ tx, /** @type {LineReason} */ reason) =>
		Boolean(lineInfo.get(String(tx.id))?.why?.includes(reason));
	const statements = withStatements
		? monthStatements({
				month,
				accounts: scope === 'all' ? accounts : accounts.filter((a) => inScope(scope, a)),
				transactions: live.filter((t) => !isFake(t)),
				classifications,
				receiptNumbers,
				transferAmounts,
				lineInfo
			})
		: [];
	const statementOf = new Map(statements.map((s) => [s.account.id, s.number]));

	/** @type {PlannedLine[]} */
	let lines = [];
	/** @type {{ tx: Rec, other: Rec, amountCents: number }[]} */
	const transferSides = [];
	/** @type {Rec[]} loan payments marked with an interest part, but no account of accrued interest */
	const loanSplitHeld = [];
	/** @type {Rec[]} own transfers whose other side is not in the books: Geldtransit stays open */
	const openTransit = [];
	/** @type {Rec[]} payments whose invoice line is in an earlier month's stack (#934) */
	const invoiceEarlier = [];
	/** @type {Rec[]} own crypto transfers whose cost is not known: held back (#1234) */
	const transferUnknown = [];
	/** @type {Rec[]} own transfers with a side confirmed on another account than Geldtransit (#1256) */
	const transferElsewhere = [];
	for (const tx of bookings) {
		const confirmed = isBookingConfirmed(tx);
		if (!confirmed && !suspense) continue;
		const bank = accountOf(tx);
		const ledger = ledgerOf(bank);
		if (!ledger) continue;
		const linked = linkedOf(tx);
		const first = linked[0] ?? null;
		const found = counterpartOf(tx);
		// At cost (#1234) – or, with a cost not known, held back and listed: no line at a guess.
		const atCost = transferAmounts.get(String(tx.id)) ?? null;
		if (atCost && 'unknown' in atCost) {
			transferUnknown.push(tx);
			continue;
		}
		const amountCents = amountOf(tx, found);
		if (!found && transferOf(tx) && classifications[tx.id]?.kind !== 'crypto-swap') {
			openTransit.push(tx);
		}
		// Its other side was confirmed on another account than Geldtransit (#1256): that side has
		// its own line there, so the two are no pair – this one stays on Geldtransit, and is listed.
		const partnerElsewhere = found !== null && isBookingConfirmed(found) && !transferOf(found);
		if (reasonOf(tx, 'elsewhere') || (partnerElsewhere && confirmed)) transferElsewhere.push(tx);
		// The other side in another month (#29): each side in its own month
		// against Geldtransit, never once on the other side's day.
		const crossMonth = Boolean(found) && String(found?.bookedOn ?? '').slice(0, 7) !== month;
		// Once, against the other account, only when both sides carry the same
		// euro amount. A crypto transfer's two sides do, whenever they were
		// valued: both are booked at the cost that moved (#1234). Sides of
		// different amounts – fewer units arrived than were sent – go each
		// against 1360.
		const other =
			found &&
			!partnerElsewhere &&
			!crossMonth &&
			// A side held back is in no line, also not in its other side's.
			!heldBack(found) &&
			amountOf(found, tx) === -amountCents
				? found
				: null;
		const otherLedger = other ? ledgerOf(accountOf(other)) : null;
		// The other side outside the scope (#294) is not exported: this side goes
		// in against Geldtransit, which the other side evens out where it is booked.
		const scopedTransit = Boolean(other) && !scoped(/** @type {Rec} */ (other));
		if (other && otherLedger && otherLedger !== ledger && !scopedTransit) {
			if (!exportsSide({ tx, ledger }, { tx: other, ledger: otherLedger })) {
				transferSides.push({ tx, other, amountCents });
				continue;
			}
		}
		const transferLine = !scopedTransit && Boolean(other && otherLedger && otherLedger !== ledger);
		// No account and no transfer to pair it with: onto the suspense account (#323).
		// A side of a transfer across months is clear: it goes on Geldtransit.
		const unclear = !confirmed && !transferLine && !scopedTransit && !crossMonth;
		// A part of the payment is private use (booking/private-share.js): two
		// lines that add up to it, the business part with the key, the private
		// part on its account without one.
		const share =
			transferLine || scopedTransit || unclear || !confirmed
				? null
				: cleanPrivateShare(tx.booking?.privateShare);
		const parts = share ? splitCents(amountCents, share.percent) : null;
		const planned = /** @type {PlannedLine} */ ({
			tx,
			bank,
			receipts: linked.map((x) => x.receipt),
			match: first?.match ?? null,
			transferWith: transferLine || scopedTransit ? other : null,
			...(scopedTransit ? { scopedTransit: true } : {}),
			...(unclear ? { suspense: true } : {}),
			...(atCost ? { atCost: atCost.cost } : {}),
			line: {
				amountCents,
				account: ledger,
				contra: transferLine
					? /** @type {string} */ (otherLedger)
					: scopedTransit
						? transitDefault
						: unclear
							? suspense
							: confirmed
								? String(tx.booking.account)
								: transitDefault,
				taxKey:
					transferLine || scopedTransit || unclear || !confirmed
						? ''
						: String(tx.booking.taxKey ?? ''),
				date: String(tx.bookedOn),
				receiptNumber: first
					? (numbers.get(first.receipt.id) ?? '')
					: (statementOf.get(String(tx.accountId)) ?? ''),
				text: unclear
					? // eslint-disable-next-line belege/no-german -- Buchungstext, a German document (#192)
						`Ungeklärt: ${bookingText(tx, first?.receipt ?? null, classifications[tx.id] ?? null)}`.slice(
							0,
							60
						)
					: bookingText(tx, first?.receipt ?? null, classifications[tx.id] ?? null),
				// The bank's (a wallet's) cost centre; none on a transfer between two accounts.
				costCentre: transferLine || scopedTransit ? '' : String(bank?.costCentre ?? ''),
				// The amount is no value of the day: say what it is, and the day's value beside it.
				...(atCost
					? {
							info: [
								{
									kind: 'Bewertung',
									text: `Umbuchung zu Anschaffungskosten (${METHOD_TEXT[atCost.cost.method]}); Tageswert ${euroText(Number(tx.amountCents ?? 0))} EUR`
								}
							]
						}
					: {})
			}
		});
		// An invoice paid after its date (#934): its line on its date, the payment against the personal account.
		const invoice =
			confirmed &&
			!transferLine &&
			!scopedTransit &&
			!unclear &&
			!crossMonth &&
			first &&
			invoiceFirst(tx, first.receipt)
				? first.receipt
				: null;
		if (invoice && ib) {
			const inMonth = String(receiptDate(/** @type {any} */ (invoice))).slice(0, 7) === month;
			if (!inMonth) invoiceEarlier.push(tx);
			lines.push(
				...invoicePlannedLines({
					planned,
					receipt: invoice,
					share: parts && parts.private && parts.business ? share : null,
					settings: ib,
					zipNumber: numbers.get(invoice.id) ?? '',
					withInvoice: inMonth,
					withPayment: true
				})
			);
			continue;
		}
		// A loan payment that pays both the loan back and interest (#1258, loans/mark.js):
		// two lines that add up to it – the loan on the confirmed account, the interest
		// against the account of accrued interest. Without that account: one line, and
		// the plan says so (`checks.loanSplitHeld`).
		const loanInterest =
			confirmed && !transferLine && !scopedTransit && !unclear && !share
				? (loanMark(tx)?.interestCents ?? 0)
				: 0;
		if (loanInterest && loanInterest < -amountCents) {
			if (!/^\d{4,8}$/.test(loanInterestAccount)) loanSplitHeld.push(tx);
			else {
				const tag = (/** @type {string} */ what) =>
					`${planned.line.text.slice(0, 60 - what.length - 1)} ${what}`;
				lines.push(
					{
						...planned,
						loanPart: 'principal',
						line: { ...planned.line, amountCents: amountCents + loanInterest, text: tag('Tilgung') }
					},
					{
						...planned,
						loanPart: 'interest',
						line: {
							...planned.line,
							amountCents: -loanInterest,
							contra: loanInterestAccount,
							taxKey: '',
							text: tag('Zinsen')
						}
					}
				);
				continue;
			}
		}
		// A share so small that a part is nothing: one line, as without it.
		if (!share || !parts || !parts.private || !parts.business) {
			lines.push(planned);
			continue;
		}
		const tag = (/** @type {string} */ what, /** @type {number} */ percent) => {
			const suffix = ` ${percent}% ${what}`;
			return `${planned.line.text.slice(0, 60 - suffix.length)}${suffix}`;
		};
		lines.push(
			{
				...planned,
				share: { part: 'business', percent: 100 - share.percent },
				line: {
					...planned.line,
					amountCents: parts.business,
					text: tag('betriebl.', 100 - share.percent)
				}
			},
			{
				...planned,
				share: { part: 'private', percent: share.percent },
				line: {
					...planned.line,
					amountCents: parts.private,
					contra: share.account,
					taxKey: '',
					text: tag('privat', share.percent)
				}
			}
		);
	}

	// This month's invoices whose payment is booked in a later month (#934).
	if (ib) {
		for (const { tx, receipt, match } of laterPaid) {
			const bank = accountOf(tx);
			const share = cleanPrivateShare(tx.booking?.privateShare);
			const parts = share ? splitCents(Number(tx.amountCents ?? 0), share.percent) : null;
			lines.push(
				...invoicePlannedLines({
					planned: {
						tx,
						bank,
						receipts: linkedOf(tx).map((x) => x.receipt),
						match,
						transferWith: null,
						line: {
							amountCents: Number(tx.amountCents ?? 0),
							account: /** @type {string} */ (ledgerOf(bank)),
							contra: String(tx.booking.account),
							taxKey: String(tx.booking.taxKey ?? ''),
							date: String(tx.bookedOn),
							receiptNumber: '',
							text: bookingText(tx, receipt, classifications[tx.id] ?? null),
							costCentre: String(bank?.costCentre ?? '')
						}
					},
					receipt,
					share: parts && parts.private && parts.business ? share : null,
					settings: ib,
					zipNumber: numbers.get(receipt.id) ?? '',
					withInvoice: true,
					withPayment: false
				})
			);
		}
		lines.sort((a, b) => String(a.line.date).localeCompare(String(b.line.date)));
	}

	lines = joinVatPairs(lines);
	if (collectFees) lines = collectNetworkFees(lines, month);
	/** @type {Rec[]} disposals in the stack whose result is not known (#1224) */
	const realisedUnknown = [];
	/** @type {Rec[]} disposals whose line is held back until the accounts are saved (#1230) */
	const realisedHeld = [];
	if (realised) {
		const added = realisedLines(lines, realised);
		realisedUnknown.push(...added.unknown);
		if (realised.held) realisedHeld.push(...added.lines.map((l) => l.tx));
		else if (added.lines.length) {
			lines = [...lines, ...added.lines].sort((a, b) =>
				String(a.line.date).localeCompare(String(b.line.date))
			);
		}
	}

	const monthReceipts = receipts.filter((r) => !r.deleted && monthOfReceipt(r) === month);
	const activeLinked = linkedIds;
	const receiptsById = new Map(receipts.map((r) => [String(r.id), r]));
	// A copy of a receipt that is linked (the same invoice from the mail and an
	// upload) is no receipt without a payment: its twin has one.
	const duplicates = findDuplicates(receipts, (id) => (activeLinked.has(id) ? { id } : null));
	/** @param {Rec} r */
	const copiesLinked = (r) => {
		const of = duplicates.get(r.id)?.of;
		return Boolean(of && activeLinked.has(of));
	};
	// Sample data anywhere in the books, not only in this month: a purchase, a loan or a
	// closing rate of the sample reaches later months' results and the year-end lines.
	const samples = live.some((t) => t.sample === true);
	/** @type {'none' | 'all' | 'mixed'} */
	const sample = !samples ? 'none' : bookings.every((t) => t.sample === true) ? 'all' : 'mixed';
	const usedBanks = [...new Set(bookings.map((t) => t.accountId).filter(Boolean))];
	const checks = {
		loanSplitHeld,
		leftOut:
			scope === 'bank'
				? []
				: leftOut.filter((t) => String(t.bookedOn ?? '').slice(0, 7) <= month).sort(byDate),
		unassigned: bookings.filter((t) => !isBookingConfirmed(t)),
		noLedger: usedBanks
			.map((id) => accounts.find((a) => a.id === id) ?? null)
			.filter((a) => a && !ledgerOf(a))
			.map((a) => /** @type {Rec} */ (a)),
		noBankAccount: bookings.filter((t) => !accountOf(t)),
		missingReceipt: bookings.filter((t) => !isTxCovered(/** @type {any} */ (t), classifications)),
		unpriced: bookings.filter((t) => Boolean(t.rateMissing)),
		rateOrigin: bookings.filter(lacksRateOrigin),
		notInEuros: bookings.filter((t) => notInEuros(t)),
		unlinkedReceipts: monthReceipts.filter(
			(r) =>
				!activeLinked.has(r.id) &&
				!consumption.includes(r) &&
				!pairs.has(r.id) &&
				r.status !== 'ignoriert' &&
				!needsConfirmation(r) &&
				!copiesLinked(r)
		),
		copies: monthReceipts.filter(
			(r) => !activeLinked.has(r.id) && r.status !== 'ignoriert' && copiesLinked(r)
		),
		unverified: monthReceipts.filter((r) => needsConfirmation(r) && r.status !== 'ignoriert'),
		cancelledPaid: monthReceipts.filter((r) => {
			const c = cancellationOf(r, { byId: receiptsById, isLinked });
			return c?.role === 'invoice' && c.state === 'paid';
		}),
		suspense: lines.filter((l) => l.suspense).map((l) => l.tx),
		openTransit,
		realisedUnknown,
		realisedHeld,
		transferUnknown,
		transferElsewhere,
		tradeOpen: bookings.filter((t) => reasonOf(t, 'trade-open')),
		transitAtValue: bookings.filter((t) => reasonOf(t, 'transit-unrecognised'))
	};
	const zipReceipts = [...new Map(ordered.map((r) => [r.id, r])).values()].filter(
		(r) => (r.fileCid || isMailText(r)) && !needsConfirmation(r)
	);
	return {
		month,
		bookings,
		lines,
		transferSides,
		transferAmounts,
		lineInfo,
		numbers,
		newNumbers: fresh,
		cancelled,
		receipts: zipReceipts,
		statements,
		checks,
		invoiceChecks: { invoiceEarlier, invoicePending },
		sample,
		tests,
		fakeTokens,
		beforeTakeovers,
		testsIncluded: includeTests && tests > 0,
		scope,
		blocked:
			bookings.length === 0 ||
			sample === 'mixed' ||
			(checks.unassigned.length > 0 && !suspense) ||
			checks.noLedger.length > 0 ||
			checks.noBankAccount.length > 0 ||
			checks.unpriced.length > 0 ||
			checks.notInEuros.length > 0
	};
}
