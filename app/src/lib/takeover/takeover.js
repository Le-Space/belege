// "Übernommen am …": a wallet or an exchange account that existed before it
// became the company's – handed over with its keys, nothing moved on the
// chain. Its history, as the import reads it, starts earlier; the books start
// at the moment of the take-over.
//
//   - the account carries `takenOver: { at, transactionId, contra, setAt }`
//     (the sync merges its own fields into the account and leaves this alone)
//   - what moved before `at` is not the company's: it stays in the list,
//     named "before the take-over", and out of holdings, lots, statements,
//     totals and the export (`beforeTakeover`, the one rule everything asks)
//   - what the account held at `at` comes in as one booking at that moment,
//     valued at the price of that moment like every wallet booking: the
//     company's acquisition cost. A value by hand needs a reason, kept with it
//   - its other side is a lender's loan – then the booking carries the loan
//     mark and is that loan's payout (loans/mark.js) – or a ledger account
//     (a contribution, say), confirmed on the booking
//
// The booking is made like an outlay's (outlays/outlays.js): through the
// import, under a source id of its own (`takeover:<account>:<n>`), which no
// later sync of the wallet touches. Taken back, it is deleted and the mark
// goes; set again, it is a new booking with the next number, so an export
// made before shows the difference (export/record.js).
//
// Whether the earlier movements were private, and which value counts as the
// acquisition cost, is the tax adviser's call: this records what the person
// says, it decides nothing.

import { recordEvent } from '../activity/events.js';
import { valueCents } from '../assets/quantity.js';
import { valuedFields } from '../assets/valuation.js';
import { importTransactions } from '../bank/import.js';
import { cleanDatevSettings } from '../booking/settings.js';
import { isAccountNumber } from '../booking/skr03.js';
import { t } from '../i18n/index.js';
import { cleanLoanSettings } from '../loans/lenders.js';
import { getSetting } from '../store/settings.js';
import { heldAt, isMoment, isTakeoverBooking, takeoverOf } from './rule.js';

export * from './rule.js';

/** @typedef {Record<string, any>} Rec */

/** The first part of a take-over booking's source id. */
export const TAKEOVER_SOURCE = 'takeover';

/** EUR per whole unit from a euro value, with enough digits to give the value back. */
function rateOfValue(
	/** @type {number} */ cents,
	/** @type {bigint} */ units,
	/** @type {number} */ decimals
) {
	const SCALE = 12;
	// cents / 100 / (units / 10^decimals), as an integer scaled by 10^SCALE
	const scaled = (BigInt(cents) * 10n ** BigInt(decimals + SCALE)) / (units * 100n);
	const text = scaled.toString().padStart(SCALE + 1, '0');
	const whole = text.slice(0, -SCALE);
	const fraction = text.slice(-SCALE).replace(/0+$/, '');
	return fraction ? `${whole}.${fraction}` : whole;
}

/**
 * @typedef {object} TakeoverInput
 * @property {any} store accounts, transactions, settings, events
 * @property {{ rate: (asset: string, date: string, options?: any) => Promise<any> } | null} client the bridge, for the rate; null with a value by hand
 * @property {string} accountId a wallet's or an exchange's account in a crypto asset
 * @property {string} at the moment, ISO 8601 with a zone
 * @property {{ lenderId: string } | { account: string }} contra
 * @property {{ cents: number, reason: string } | null} [value] the euro value by hand, with why
 * @property {() => Date} [now]
 */

/**
 * "Übernommen am …": the account counts from `at`, and what it held then
 * comes in as one booking.
 *
 * @param {TakeoverInput} p
 * @returns {Promise<{ transaction: Rec, account: Rec, unpriced: boolean }>}
 */
export async function takeOverAccount({
	store,
	client,
	accountId,
	at,
	contra,
	value = null,
	now = () => new Date()
}) {
	if (!isMoment(at)) throw new Error(t('takeover.error.moment'));
	if (Date.parse(at) > now().getTime()) throw new Error(t('takeover.error.future'));
	const account = await store.accounts.get(accountId);
	const crypto =
		account &&
		!account.deleted &&
		(account.kind === 'wallet' || account.kind === 'exchange') &&
		typeof account.asset === 'string' &&
		account.asset !== '' &&
		account.asset !== 'EUR' &&
		Number.isInteger(account.decimals);
	if (!crypto) throw new Error(t('takeover.error.account'));
	if (takeoverOf(account)) throw new Error(t('takeover.error.already'));

	const { lenders } = cleanLoanSettings(await getSetting(store.settings, 'loans'));
	const lender =
		'lenderId' in contra ? (lenders.find((l) => l.id === contra.lenderId) ?? null) : null;
	if ('lenderId' in contra && !lender) throw new Error(t('takeover.error.lender'));
	if ('account' in contra && !isAccountNumber(String(contra.account)))
		throw new Error(t('messages.booking.accountDigits'));
	if (value && (!Number.isSafeInteger(value.cents) || value.cents <= 0))
		throw new Error(t('takeover.error.value'));
	if (value && !String(value.reason ?? '').trim()) throw new Error(t('takeover.error.reason'));

	const all = await store.transactions.list({
		includeDeleted: true,
		where: (/** @type {Rec} */ r) => r.accountId === accountId
	});
	const { units } = heldAt(all, accountId, at);
	if (units <= 0n) throw new Error(t('takeover.error.nothing'));

	const moment = new Date(Date.parse(at)).toISOString();
	const day = moment.slice(0, 10);
	const asset = String(account.asset);
	const decimals = Number(account.decimals);
	/** @type {{ amountCents: number, valuation: Rec | null, rateMissing: { reason: string } | null }} */
	let worth;
	if (value) {
		worth = {
			amountCents: value.cents,
			valuation: {
				rate: rateOfValue(value.cents, units, decimals),
				currency: 'EUR',
				source: 'manual',
				at: now().toISOString(),
				reason: String(value.reason).trim().slice(0, 400)
			},
			rateMissing: null
		};
	} else {
		try {
			if (!client) throw new Error(t('takeover.error.noBridge'));
			const fields = valuedFields({
				asset,
				units: units.toString(),
				decimals,
				// The price at that moment, as for every wallet booking (wallet-sync.js).
				rate: await client.rate(asset, day, {
					at: moment,
					...(account.tokenContract
						? { contract: account.tokenContract, chain: account.source, decimals }
						: {})
				})
			});
			worth = { amountCents: fields.amountCents, valuation: fields.valuation, rateMissing: null };
		} catch (error) {
			// No rate: booked all the same, its value open, for a rate by hand (#162).
			worth = {
				amountCents: 0,
				valuation: null,
				rateMissing: {
					reason: String(/** @type {any} */ (error)?.message ?? error).slice(0, 400)
				}
			};
		}
	}

	const made = all.filter((/** @type {Rec} */ r) =>
		String(r.sourceId ?? '').startsWith(`${TAKEOVER_SOURCE}:`)
	).length;
	const sourceId = `${TAKEOVER_SOURCE}:${accountId}:${made + 1}`;
	await importTransactions({
		transactions: store.transactions,
		events: store.events,
		account: {
			id: accountId,
			source: String(account.source),
			fingerprintAccount: `${TAKEOVER_SOURCE}:${accountId}`
		},
		incoming: [
			{
				sourceId,
				// Its own, so a booking set again after an undo is never taken for the deleted one.
				fingerprint: sourceId,
				date: day,
				bookedAt: moment,
				valueDate: day,
				amountCents: worth.amountCents,
				currency: 'EUR',
				counterpartyName: lender?.name ?? '',
				purpose: lender
					? t('takeover.booking.purposeLoan', { lender: lender.name })
					: t('takeover.booking.purpose'),
				bookingType: t('takeover.booking.type'),
				movement: 'transfer',
				txRef: '',
				...(worth.rateMissing ? { rateMissing: worth.rateMissing } : {}),
				crypto: {
					asset,
					quantity: units.toString(),
					decimals,
					valuation: /** @type {any} */ (worth.valuation)
				}
			}
		],
		now
	});
	const [stored] = await store.transactions.list({
		includeDeleted: true,
		where: (/** @type {Rec} */ r) => r.sourceId === sourceId && r.accountId === accountId
	});
	if (!stored) throw new Error(t('takeover.error.notBooked'));

	const setAt = now().toISOString();
	// A lender's loan: the account the loan stands on, where it was saved (loans/accounts.js).
	const datev = cleanDatevSettings(await getSetting(store.settings, 'datev'));
	const ledger = lender
		? String(datev.loanAccounts?.loan ?? '')
		: String(/** @type {any} */ (contra).account);
	const transaction = await store.transactions.put({
		...stored,
		takeover: { at: moment, setAt },
		// The contract and the record of the hand-over are its documents; none is asked for.
		noReceipt: null,
		...(lender ? { loan: { lenderId: lender.id, at: setAt } } : {}),
		...(isAccountNumber(ledger)
			? { booking: { account: ledger, taxKey: '', confirmedAt: setAt } }
			: {})
	});
	const kept = await store.accounts.put({
		id: accountId,
		takenOver: {
			at: moment,
			transactionId: transaction.id,
			contra: lender ? { lenderId: lender.id } : { account: ledger },
			setAt
		}
	});
	await recordEvent(store.events, 'decision', {
		action: 'takeover',
		accountId,
		transactionId: transaction.id,
		at: moment,
		...(lender ? { lenderId: lender.id } : {}),
		...(value ? { byHand: true } : {})
	});
	return { transaction, account: kept, unpriced: Boolean(worth.rateMissing) };
}

/**
 * "Übernahme zurücknehmen": the account counts from its first booking again,
 * and the take-over's booking is deleted.
 *
 * @param {object} p
 * @param {any} p.store accounts, transactions, events
 * @param {string} p.accountId
 */
export async function undoTakeover({ store, accountId }) {
	const account = await store.accounts.get(accountId);
	if (!account?.takenOver) return;
	const bookings = await store.transactions.list({
		where: (/** @type {Rec} */ r) => r.accountId === accountId && isTakeoverBooking(r)
	});
	for (const b of bookings) await store.transactions.softDelete(b.id);
	await store.accounts.put({ id: accountId, takenOver: null });
	await recordEvent(store.events, 'decision', {
		action: 'takeover-undo',
		accountId,
		transactionIds: bookings.map((/** @type {Rec} */ b) => b.id)
	});
}

/**
 * "Übernahme ändern": taken back and set anew – another moment, another other
 * side, another value. The booking is a new one.
 *
 * @param {TakeoverInput} p
 */
export async function changeTakeover(p) {
	await undoTakeover({ store: p.store, accountId: p.accountId });
	return takeOverAccount(p);
}

/**
 * The euro value of a quantity at a rate, for the form's preview.
 *
 * @param {bigint} units
 * @param {number} decimals
 * @param {string} rate
 */
export const worthCents = (units, decimals, rate) => valueCents(units.toString(), decimals, rate);
