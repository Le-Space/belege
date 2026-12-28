// A person's word on a booking: it belongs to a lender's loan (#1258) – on a
// bank, an exchange or a wallet account alike. Kept on the booking itself
// (`loan: { lenderId, at }`), which an import leaves alone; the lenders are
// the sealed setting `loans` (lenders.js). A marked booking is a loan
// movement whatever its purpose says (matching/classify.js), needs no receipt
// – the loan agreement is the receipt – and stands in the lender's loan
// account.

import { recordEvent } from '../activity/events.js';
import { privateKind } from '../matching/private-kind.js';
import { getSetting, patchSetting, setSetting } from '../store/settings.js';
import {
	addLender,
	cleanLoanSettings,
	keepUnknown,
	lenderChanges,
	loanDirection,
	loanMark,
	splitInterestCents,
	updateLender,
	withDefaultRate
} from './lenders.js';

/** @typedef {Record<string, any>} Rec */

/**
 * Whether a booking may be marked as a loan movement: not a fee, not a
 * private payment or a payout of outlays, and not worth nothing.
 *
 * @param {Rec} tx
 */
export function mayMarkLoan(tx) {
	return (
		!tx.deleted &&
		tx.movement !== 'fee' &&
		!privateKind(tx) &&
		(Number(tx.amountCents ?? 0) !== 0 || Boolean(tx.quantity))
	);
}

/** @param {any} store @param {string} action @param {Record<string, any>} fields */
const decided = (store, action, fields) =>
	recordEvent(store.events, 'decision', { action, ...fields });

/**
 * "Darlehen von …": this booking belongs to the lender's loan. A "Kein Beleg
 * nötig" goes: the loan says why none is needed.
 *
 * @param {any} store transactions, settings, events
 * @param {string} transactionId
 * @param {string} lenderId
 * @param {{ interest?: boolean, interestCents?: number }} [o] money out that pays interest, not
 *   the loan back; or the part of it that is interest, in cents, while the rest pays the loan back
 */
export async function markLoan(
	store,
	transactionId,
	lenderId,
	{ interest = false, interestCents = 0 } = {}
) {
	const tx = await store.transactions.get(transactionId);
	if (!tx || !mayMarkLoan(tx)) throw new Error('No booking a loan can be marked on');
	const { lenders } = cleanLoanSettings(await getSetting(store.settings, 'loans'));
	if (!lenders.some((l) => l.id === lenderId)) throw new Error('No such lender');
	const split = interest ? 0 : splitInterestCents(tx.amountCents, interestCents);
	if (!interest && interestCents && !split)
		throw new Error('The interest part must be more than nothing and less than the payment');
	await store.transactions.put({
		...tx,
		noReceipt: null,
		loan: {
			lenderId,
			at: new Date().toISOString(),
			...(interest && loanDirection(tx) === 'repayment' ? { part: 'interest' } : {}),
			...(split ? { interestCents: split } : {})
		}
	});
	await decided(store, 'loan-mark', {
		transactionId,
		...(interest ? { part: 'interest' } : {}),
		...(split ? { part: 'split' } : {})
	});
}

/**
 * The same, for a lender not set up yet: created by name, then marked.
 *
 * @param {any} store
 * @param {string} transactionId
 * @param {string} name
 * @param {{ interest?: boolean, interestCents?: number }} [o]
 * @returns {Promise<string>} the lender's id
 */
export async function markLoanOfNewLender(store, transactionId, name, o = {}) {
	const stored = await getSetting(store.settings, 'loans');
	const { settings, lender } = addLender(stored, name);
	if (!lender) throw new Error('A lender needs a name');
	await setSetting(store.settings, 'loans', keepUnknown(stored, settings));
	await markLoan(store, transactionId, lender.id, o);
	return lender.id;
}

/**
 * "Kein Darlehen": the booking is what it was before.
 *
 * @param {any} store
 * @param {string} transactionId
 */
export async function unmarkLoan(store, transactionId) {
	const tx = await store.transactions.get(transactionId);
	if (!tx || !loanMark(tx)) return;
	await store.transactions.put({ ...tx, loan: null });
	await decided(store, 'loan-unmark', { transactionId });
}

/**
 * A lender set up without a booking, by name.
 *
 * @param {any} store settings
 * @param {string} name
 * @returns {Promise<string>} the lender's id
 */
export async function createLender(store, name) {
	const stored = await getSetting(store.settings, 'loans');
	const { settings, lender } = addLender(stored, name);
	if (!lender) throw new Error('A lender needs a name');
	await setSetting(store.settings, 'loans', keepUnknown(stored, settings));
	return lender.id;
}

/**
 * A lender's name, own IBANs and wallet addresses, own rates, day count and
 * opening balance, changed. With `before` – the lender as the form read
 * them – only the fields the person changed are written, over the lender as
 * stored at that moment: what another device changed of them meanwhile
 * stays. Only what this version knows is written over what is stored
 * (lenders.js keepUnknown).
 *
 * @param {any} store settings
 * @param {string} id
 * @param {import('./lenders.js').LenderFields} fields
 * @param {import('./lenders.js').Lender | null} [before]
 * @returns {Promise<boolean>} false when the name is empty or another lender's
 */
export async function saveLender(store, id, fields, before = null) {
	const changed = before ? lenderChanges(before, fields) : fields;
	let ok = true;
	await patchSetting(store.settings, 'loans', (stored) => {
		const next = updateLender(stored, id, changed);
		ok = Boolean(next);
		return next ? keepUnknown(stored, next) : undefined;
	});
	return ok;
}

/**
 * The default interest rate of loans to the company; `''` takes it away.
 *
 * @param {any} store settings
 * @param {unknown} percent as typed
 * @returns {Promise<boolean>} false when what was typed is no rate
 */
export async function saveDefaultRate(store, percent) {
	const stored = await getSetting(store.settings, 'loans');
	const next = withDefaultRate(stored, percent);
	if (!next) return false;
	await setSetting(store.settings, 'loans', keepUnknown(stored, next));
	return true;
}
