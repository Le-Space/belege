// The rule of a take-over (takeover.js says what one is and books it): what an
// account's `takenOver` holds, which bookings lie before it, and what the
// account held then. Pure, and asked by everything that counts bookings –
// holdings, statements, totals, the export, the classifier.

import { hasQuantity } from '../assets/valuation.js';
import { isAccountNumber } from '../booking/skr03.js';

/** @typedef {Record<string, any>} Rec */

/**
 * @typedef {object} Takeover what an account's `takenOver` holds
 * @property {string} at the moment the account became the company's, ISO 8601 with a zone
 * @property {string} transactionId the booking that brings the holdings in
 * @property {{ lenderId: string } | { account: string }} contra a lender's loan, or a ledger account
 * @property {string} setAt when a person said so
 */

/** A moment with its zone. @param {unknown} v */
export const isMoment = (v) =>
	typeof v === 'string' &&
	/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(v) &&
	Number.isFinite(Date.parse(v));

/**
 * An account's take-over as stored, or null: none, or one that cannot be read.
 *
 * @param {Rec | null | undefined} account
 * @returns {Takeover | null}
 */
export function takeoverOf(account) {
	const raw = account?.takenOver;
	if (!raw || typeof raw !== 'object' || !isMoment(raw.at)) return null;
	const contra =
		typeof raw.contra?.lenderId === 'string' && raw.contra.lenderId
			? { lenderId: raw.contra.lenderId }
			: isAccountNumber(String(raw.contra?.account ?? ''))
				? { account: String(raw.contra.account) }
				: null;
	if (!contra) return null;
	return {
		at: raw.at,
		transactionId: String(raw.transactionId ?? ''),
		contra,
		setAt: String(raw.setAt ?? '')
	};
}

/** The booking a take-over made. @param {Rec | null | undefined} tx */
export const isTakeoverBooking = (tx) =>
	Boolean(tx?.takeover && typeof tx.takeover === 'object' && isMoment(tx.takeover.at));

/**
 * A booking's moment in milliseconds: its own time where it has one, else the
 * end of its day (UTC) – a booking of the take-over's day without a time
 * counts as after it, where the doubt is.
 *
 * @param {Rec} tx
 */
function momentOf(tx) {
	if (typeof tx.bookedAt === 'string' && tx.bookedAt.includes('T')) {
		const ms = Date.parse(tx.bookedAt);
		if (Number.isFinite(ms)) return ms;
	}
	// A moved day keeps the source's as `sourceDay` (holdings/books-day.js).
	const ms = Date.parse(`${tx.sourceDay ?? tx.bookedOn ?? ''}T23:59:59.999Z`);
	return Number.isFinite(ms) ? ms : NaN;
}

/** @type {WeakMap<object, (tx: Rec) => boolean>} */
const rules = new WeakMap();

/**
 * The one rule for "before the take-over": a booking on an account that was
 * taken over, earlier than that moment, and not the take-over's own booking.
 * Such a booking is not the company's. Without any take-over the answer is
 * always no.
 *
 * @param {Rec[]} accounts
 * @returns {(tx: Rec) => boolean}
 */
export function beforeTakeover(accounts) {
	const kept = rules.get(accounts);
	if (kept) return kept;
	/** @type {Map<string, number>} */
	const cuts = new Map();
	for (const a of accounts) {
		const taken = a.deleted ? null : takeoverOf(a);
		if (taken) cuts.set(String(a.id), Date.parse(taken.at));
	}
	const rule = cuts.size
		? (/** @type {Rec} */ tx) => {
				const cut = cuts.get(String(tx.accountId));
				if (cut === undefined || isTakeoverBooking(tx)) return false;
				const ms = momentOf(tx);
				return Number.isFinite(ms) && ms < cut;
			}
		: () => false;
	rules.set(accounts, rule);
	return rule;
}

/**
 * The transactions the books count: without what moved before a take-over.
 * The same array where there is nothing to leave out.
 *
 * @template {Rec} T
 * @param {T[]} transactions
 * @param {Rec[]} accounts
 * @returns {T[]}
 */
export function inBooks(transactions, accounts) {
	const before = beforeTakeover(accounts);
	return transactions.some(before) ? transactions.filter((tx) => !before(tx)) : transactions;
}

/**
 * An account's month balances as its source reported them, for the books:
 * the months that ended before the take-over are not the company's, and the
 * month of the take-over starts at nothing – what was there comes in with the
 * take-over's booking. Unchanged without a take-over.
 *
 * @param {Rec} account
 * @returns {Record<string, Rec>}
 */
export function monthBalancesInBooks(account) {
	/** @type {Record<string, Rec>} */
	const all = account?.monthBalances ?? {};
	const taken = takeoverOf(account);
	if (!taken) return all;
	// The source's months are UTC months (wallets/month-balances.js).
	const month = new Date(Date.parse(taken.at)).toISOString().slice(0, 7);
	/** @type {Record<string, Rec>} */
	const out = {};
	for (const [key, value] of Object.entries(all)) {
		if (key < month) continue;
		out[key] =
			key === month && value && typeof value === 'object' ? { ...value, opening: '0' } : value;
	}
	return out;
}

/**
 * What an account held at a moment, by its bookings: the sum of everything
 * booked before it, in the smallest unit. A take-over's own booking is left
 * out – it is what this figure is for.
 *
 * @param {Rec[]} transactions
 * @param {string} accountId
 * @param {string} at
 * @returns {{ units: bigint, count: number, last: Rec | null }} `count` bookings, the `last` of them
 */
export function heldAt(transactions, accountId, at) {
	const cut = Date.parse(at);
	let units = 0n;
	let count = 0;
	/** @type {Rec | null} */
	let last = null;
	let lastMs = -Infinity;
	for (const tx of transactions) {
		if (tx.deleted || tx.accountId !== accountId || isTakeoverBooking(tx) || !hasQuantity(tx))
			continue;
		const ms = momentOf(tx);
		if (!Number.isFinite(ms) || ms >= cut) continue;
		units += BigInt(tx.quantity);
		count++;
		if (ms >= lastMs) {
			lastMs = ms;
			last = tx;
		}
	}
	return { units, count, last };
}

/**
 * Whether a take-over's booking still holds what the account held then: a
 * later import may have brought older movements. Null where it does, or there
 * is no take-over; else what is booked and what the history gives now.
 *
 * @param {Rec} account
 * @param {Rec[]} transactions
 * @returns {{ booked: string, held: string } | null}
 */
export function takeoverDrift(account, transactions) {
	const taken = takeoverOf(account);
	if (!taken) return null;
	const booking = transactions.find((tx) => tx.id === taken.transactionId && !tx.deleted);
	if (!booking || !hasQuantity(booking)) return null;
	const { units } = heldAt(transactions, String(account.id), taken.at);
	return units === BigInt(booking.quantity)
		? null
		: { booked: String(booking.quantity), held: units.toString() };
}
