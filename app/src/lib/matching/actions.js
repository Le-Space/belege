// What a person decides: link a receipt, undo a link, "Kein Beleg nötig", and
// the answers to a question. Every decision is a record the engine respects
// (engine.js): a confirmed match is never taken back by it, a rejected pair
// never offered again.

// Each decision is also an event in the Verlauf (activity/events.js); an
// answer to a question is one event, not one per step it takes.

import { cleanTokenKeys } from '../wallets/fake-tokens.js';
import { forgetUnpriced } from '../wallets/unpriced-tokens.js';
import { recordEvent } from '../activity/events.js';
import { getSetting, setSetting } from '../store/settings.js';
import { cleanMatchingSettings, feeKey, looksLikeBankFee, transferPairKey } from './classify.js';
import { isActive, syncLinks } from './engine.js';
import { refundPairKey } from './refunds.js';
import { learnFromLink } from './partners.js';
import { compactIban } from './normalize.js';

/** @typedef {import('./engine.js').MatchingStore} MatchingStore */
/** @typedef {{ log?: boolean }} ActionOptions `log: false` when a caller logs the decision itself */

/**
 * @param {MatchingStore} store
 * @param {string} action
 * @param {Record<string, any>} fields
 */
const decided = (store, action, fields) =>
	recordEvent(store.events, 'decision', { action, ...fields });

/**
 * Link a receipt to a transaction for good. The receipt's other active match
 * (an automatic one elsewhere) is rejected: one receipt, one booking.
 *
 * With `alongside`, the receipt's other links stay: this booking is one more
 * instalment of the same invoice (issue #258, instalments.js).
 *
 * @param {MatchingStore} store
 * @param {{ receiptId: string, transactionId: string, score?: number | null, reasons?: string[], alongside?: boolean }} pair
 * @param {ActionOptions} [options]
 */
export async function confirmMatch(
	store,
	{ receiptId, transactionId, score = null, reasons, alongside = false },
	{ log = true } = {}
) {
	const matches = await store.matches.list();
	for (const m of matches) {
		if (alongside) break;
		if (m.receiptId === receiptId && m.transactionId !== transactionId && isActive(m)) {
			await store.matches.put({ ...m, state: 'rejected' });
		}
	}
	const found = matches.find((m) => m.receiptId === receiptId && m.transactionId === transactionId);
	// A link made by hand stays one, also where the pair was suggested or undone
	// before: its reasons carry 'manual' (receipts/origin.js "Von Hand").
	const byHand = reasons?.includes('manual') === true;
	const record = found
		? await store.matches.put({
				...found,
				state: 'confirmed',
				...(byHand ? { reasons, score } : {})
			})
		: await store.matches.put({
				transactionId,
				receiptId,
				score,
				reasons: reasons ?? ['manual'],
				state: 'confirmed'
			});
	const tx = await store.transactions.get(transactionId);
	if (tx?.noReceipt) await store.transactions.put({ ...tx, noReceipt: null });
	// A person's link teaches: this counterparty is this vendor (partners.js).
	const receipt = await store.receipts.get(receiptId);
	if (store.partners && receipt && tx) {
		const { companyNames } = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
		await learnFromLink(store.partners, receipt, tx, { companyNames });
	}
	await syncLinks(store);
	if (log) {
		await decided(store, found && !byHand ? 'confirm' : 'link', {
			receiptId,
			transactionId,
			matchId: record.id,
			score: record.score ?? null
		});
	}
	return record;
}

/**
 * "Zuordnung lösen": the pair is rejected, so no run links it again.
 *
 * @param {MatchingStore} store
 * @param {string} matchId
 */
export async function unlinkMatch(store, matchId) {
	const m = await store.matches.get(matchId);
	if (!m) throw new Error(`No match ${matchId}`);
	await store.matches.put({ ...m, state: 'rejected' });
	await syncLinks(store);
	await decided(store, 'unlink', {
		receiptId: m.receiptId,
		transactionId: m.transactionId,
		matchId
	});
}

/**
 * Reject pairs without confirming anything ("keiner davon").
 *
 * @param {MatchingStore} store
 * @param {{ receiptId: string, transactionId: string }[]} pairs
 * @param {ActionOptions} [options]
 */
export async function rejectPairs(store, pairs, { log = true } = {}) {
	const matches = await store.matches.list();
	for (const { receiptId, transactionId } of pairs) {
		const found = matches.find(
			(m) => m.receiptId === receiptId && m.transactionId === transactionId
		);
		if (found?.state === 'rejected') continue;
		if (found) await store.matches.put({ ...found, state: 'rejected' });
		else {
			await store.matches.put({
				transactionId,
				receiptId,
				score: null,
				reasons: [],
				state: 'rejected'
			});
		}
	}
	await syncLinks(store);
	if (log && pairs.length) {
		await decided(store, 'reject', {
			receiptId: pairs[0].receiptId,
			transactionId: pairs[0].transactionId,
			pairs: pairs.length
		});
	}
}

/**
 * "Kein Beleg nötig" (with a reason), or back (reason null). Active matches of
 * the booking are undone first.
 *
 * @param {MatchingStore} store
 * @param {string} transactionId
 * @param {string | null} reason
 * @param {ActionOptions} [options]
 */
export async function setNoReceipt(store, transactionId, reason, { log = true } = {}) {
	const tx = await store.transactions.get(transactionId);
	if (!tx) throw new Error(`No transaction ${transactionId}`);
	if (reason !== null) {
		for (const m of await store.matches.list({ where: (m) => m.transactionId === transactionId })) {
			if (isActive(m)) await store.matches.put({ ...m, state: 'rejected' });
		}
	}
	await store.transactions.put({
		...tx,
		noReceipt:
			reason === null
				? null
				: // eslint-disable-next-line belege/no-german -- stored in the books, see the follow-up on #192
					{ reason: reason.trim() || 'Kein Beleg nötig', at: new Date().toISOString() }
	});
	await syncLinks(store);
	if (log)
		await decided(store, reason === null ? 'needs-receipt' : 'no-receipt', { transactionId });
}

/**
 * What one booking was, said for it alone (issue #1037): a receipt from an
 * exchange's payout wallet, whose address pays many people, is a customer's
 * payment, own money from an exchange, or private – this time. Kept on the
 * booking as `saidKind`, so the address stays no one's; `kind` null takes it
 * back. The engine reads it like an answer for an address (partners.js
 * `addressKindOf`).
 *
 * @param {MatchingStore} store
 * @param {string} transactionId
 * @param {'vendor' | 'private' | 'custodian' | null} kind
 * @param {string} [name]
 * @param {{ accountId?: string }} [extra] own money at an exchange: its account in the books, if there is one
 */
export async function sayForBooking(store, transactionId, kind, name = '', extra = {}) {
	const tx = await store.transactions.get(transactionId);
	if (!tx) throw new Error(`No transaction ${transactionId}`);
	const label = String(name ?? '')
		.trim()
		.slice(0, 80);
	if (kind !== null && (!['vendor', 'private', 'custodian'].includes(kind) || !label)) return;
	await store.transactions.put({
		...tx,
		saidKind:
			kind === null
				? null
				: {
						kind,
						name: label,
						...(kind === 'custodian' && extra.accountId ? { accountId: extra.accountId } : {}),
						at: new Date().toISOString()
					}
	});
	await syncLinks(store);
	await decided(store, kind === null ? 'booking-kind-cleared' : 'booking-kind', { transactionId });
}

/**
 * "Bankgebühr": this booking is a bank fee, and so is the next one on the same
 * account with the same purpose words (classify.js `feeKey`). A purpose
 * without words to learn from, or a booking that does not look like the
 * bank's own fee (`looksLikeBankFee`, #320), makes it this one's "Kein Beleg
 * nötig: Bankgebühr" only.
 *
 * @param {MatchingStore} store
 * @param {string} transactionId
 */
export async function markBankFee(store, transactionId) {
	const tx = await store.transactions.get(transactionId);
	if (!tx) throw new Error(`No transaction ${transactionId}`);
	const key = feeKey(tx);
	// Nothing to learn from, or a booking a learned fee would never cover – a
	// vendor's debit, an invoice in its purpose (#320): this one only.
	// eslint-disable-next-line belege/no-german -- stored in the books, see the follow-up on #192
	if (!key || !looksLikeBankFee(tx)) return setNoReceipt(store, transactionId, 'Bankgebühr');
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	await setSetting(store.settings, 'matching', {
		...current,
		feeKeys: [...current.feeKeys, key]
	});
	await syncLinks(store);
	await decided(store, 'bank-fee', { transactionId });
}

/**
 * "Fake-Token": every transfer of this token, by its chain and contract, is
 * a fake token's from now on (classify.js `token-spam`). The bookings stay in
 * the books, with what they hold; `unmarkFakeToken` takes it back.
 *
 * @param {MatchingStore} store
 * @param {string} key `<chain>:<contract>` (wallets/fake-tokens.js `markableToken`)
 * @param {string} transactionId the booking it was decided on
 */
export async function markFakeToken(store, key, transactionId) {
	const [clean] = cleanTokenKeys([key]);
	if (!clean) throw new Error('No token to mark');
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	if (current.fakeTokens.includes(clean)) return;
	await setSetting(store.settings, 'matching', {
		...current,
		fakeTokens: [...current.fakeTokens, clean]
	});
	await decided(store, 'fake-token', { transactionId });
}

/**
 * The mark taken back: its bookings are what they were before, and the next
 * sync asks for the token's rate again.
 *
 * @param {MatchingStore} store
 * @param {string} key
 * @param {{ id: string, asset?: unknown }} tx the booking it was decided on
 */
export async function unmarkFakeToken(store, key, tx) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	if (!current.fakeTokens.includes(key)) return;
	await setSetting(store.settings, 'matching', {
		...current,
		fakeTokens: current.fakeTokens.filter((k) => k !== key)
	});
	const at = key.indexOf(':');
	await forgetUnpriced(store.settings, [
		{ chain: key.slice(0, at), asset: String(tx.asset ?? ''), contract: key.slice(at + 1) }
	]);
	await decided(store, 'fake-token-undo', { transactionId: tx.id });
}

/**
 * "Ja, das ist meine Firma": the name joins the company names (Eigene
 * Anweisungen); payments to or from it are own transfers from now on – paired
 * with their other side, or asked about once where that is not in the books
 * (#29, classify.js).
 *
 * @param {MatchingStore} store
 * @param {string} name
 */
export async function addCompanyName(store, name) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const clean = String(name ?? '').trim();
	if (!clean || current.companyNames.includes(clean)) return;
	await setSetting(store.settings, 'matching', {
		...current,
		companyNames: [...current.companyNames, clean]
	});
	await decided(store, 'company-name', {});
}

/**
 * "Nicht meine Firma" (#29): an account holder the banks name is not offered
 * as a company name again.
 *
 * @param {MatchingStore} store
 * @param {string} name
 */
export async function rejectHolderName(store, name) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const clean = String(name ?? '').trim();
	if (!clean || current.notCompanyNames.includes(clean)) return;
	await setSetting(store.settings, 'matching', {
		...current,
		notCompanyNames: [...current.notCompanyNames, clean]
	});
	await decided(store, 'not-company-name', {});
}

/**
 * "Ja, eigenes Konto" (issue #256): the IBAN joins the own IBANs (Eigene
 * Anweisungen); every payment to or from it is an own transfer from now on.
 *
 * @param {MatchingStore} store
 * @param {string} iban
 */
export async function addOwnIban(store, iban) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const clean = compactIban(iban);
	if (!clean || current.ownIbans.includes(clean)) return;
	await setSetting(store.settings, 'matching', {
		...current,
		ownIbans: [...current.ownIbans, clean],
		notOwnIbans: current.notOwnIbans.filter((i) => i !== clean)
	});
	await decided(store, 'own-iban', {});
}

/**
 * "Nein, nicht unseres" (issue #256): the IBAN is not offered as an own account again.
 *
 * @param {MatchingStore} store
 * @param {string} iban
 */
export async function rejectOwnIban(store, iban) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const clean = compactIban(iban);
	if (!clean || current.notOwnIbans.includes(clean)) return;
	await setSetting(store.settings, 'matching', {
		...current,
		notOwnIbans: [...current.notOwnIbans, clean]
	});
	await decided(store, 'not-own-iban', {});
}

/**
 * "Keine Umbuchung": the two bookings are not each other's other side; both
 * need a receipt again (or another rule).
 *
 * @param {MatchingStore} store
 * @param {string} transactionId
 * @param {string} counterBookingId
 */
export async function rejectTransfer(store, transactionId, counterBookingId) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const key = transferPairKey(transactionId, counterBookingId);
	await setSetting(store.settings, 'matching', {
		...current,
		notTransfers: [...current.notTransfers, key],
		// A pair linked by hand is unlinked too.
		ownTransfers: current.ownTransfers.filter((k) => k !== key)
	});
	await decided(store, 'not-transfer', { transactionId, counterBookingId });
}

/**
 * "Als Gegenbuchung verknüpfen": the two bookings are the two sides of one own
 * transfer (1360), whatever the rules find – across chains, a bridge the
 * rules miss, an account not synced. Neither needs a receipt; each shows the
 * other under "Gehört zusammen mit". A link replaces a "Keine Umbuchung" of
 * the same pair.
 *
 * @param {MatchingStore} store
 * @param {string} transactionId
 * @param {string} counterBookingId
 */
export async function linkTransfer(store, transactionId, counterBookingId) {
	if (transactionId === counterBookingId) return;
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const key = transferPairKey(transactionId, counterBookingId);
	// A booking has one other side: an earlier link of either goes.
	const mine = (/** @type {string} */ k) =>
		k.split('|').some((id) => id === transactionId || id === counterBookingId);
	await setSetting(store.settings, 'matching', {
		...current,
		notTransfers: current.notTransfers.filter((k) => k !== key),
		ownTransfers: [...current.ownTransfers.filter((k) => !mine(k)), key],
		ownSwaps: current.ownSwaps.filter((k) => !mine(k))
	});
	await decided(store, 'own-transfer-link', { transactionId, counterBookingId });
}

/**
 * "Ja, Umbuchung" (#29): an own transfer whose other account is not in the
 * books; it needs no receipt (1360). Once the other side comes, the
 * counter-booking pairs it as usual. Undoes a "Keine Umbuchung".
 *
 * @param {MatchingStore} store
 * @param {string} transactionId
 */
export async function confirmOneSided(store, transactionId) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	await setSetting(store.settings, 'matching', {
		...current,
		oneSidedTransfers: [
			...current.oneSidedTransfers.filter((id) => id !== transactionId),
			transactionId
		],
		notOneSided: current.notOneSided.filter((id) => id !== transactionId)
	});
	await decided(store, 'one-sided-transfer', { transactionId });
}

/**
 * "Keine Umbuchung" for a booking that only looked like one (#29): it needs
 * a receipt like any other, and is not asked about as a transfer again.
 *
 * @param {MatchingStore} store
 * @param {string} transactionId
 */
export async function rejectOneSided(store, transactionId) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	await setSetting(store.settings, 'matching', {
		...current,
		notOneSided: [...current.notOneSided.filter((id) => id !== transactionId), transactionId],
		oneSidedTransfers: current.oneSidedTransfers.filter((id) => id !== transactionId)
	});
	await decided(store, 'not-one-sided', { transactionId });
}

/**
 * "Als Tausch verknüpfen" (issue #170): the two sides of a swap a rule does
 * not see, e.g. across chains without a memo or over an exchange. A booking
 * has one other side: an earlier transfer or swap link of either goes.
 *
 * @param {MatchingStore} store
 * @param {string} transactionId
 * @param {string} otherId
 */
export async function linkSwap(store, transactionId, otherId) {
	if (transactionId === otherId) return;
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const key = transferPairKey(transactionId, otherId);
	const mine = (/** @type {string} */ k) =>
		k.split('|').some((id) => id === transactionId || id === otherId);
	await setSetting(store.settings, 'matching', {
		...current,
		ownTransfers: current.ownTransfers.filter((k) => !mine(k)),
		ownSwaps: [...current.ownSwaps.filter((k) => !mine(k)), key]
	});
	await decided(store, 'swap-link', { transactionId, counterBookingId: otherId });
}

/**
 * "Beleg für beide Seiten" (issue #1115): a swap service's confirmation mail
 * is the receipt of both legs of the swap, linked to each alongside the other.
 *
 * @param {MatchingStore} store
 * @param {string} receiptId
 * @param {string[]} transactionIds the swap's legs
 */
export async function linkSwapReceipt(store, receiptId, transactionIds) {
	for (const transactionId of transactionIds) {
		await confirmMatch(
			store,
			{ receiptId, transactionId, reasons: ['manual', 'swap-receipt'], alongside: true },
			{ log: false }
		);
	}
	await decided(store, 'swap-receipt', { receiptId, transactionId: transactionIds[0] ?? null });
}

/**
 * "Nein, kein Tausch" on a suggested swap (swap-suggest.js, issue #1115): the
 * two bookings are not suggested as a swap again.
 *
 * @param {MatchingStore} store
 * @param {string} transactionId
 * @param {string} otherId
 */
export async function rejectSwapSuggestion(store, transactionId, otherId) {
	if (transactionId === otherId) return;
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const key = transferPairKey(transactionId, otherId);
	if (current.notSwaps.includes(key)) return;
	await setSetting(store.settings, 'matching', {
		...current,
		notSwaps: [...current.notSwaps, key]
	});
	await decided(store, 'swap-not', { transactionId, counterBookingId: otherId });
}

/**
 * "Als Migration verknüpfen" (issue #162): a token burned by its project and
 * the replacement it handed out. A booking has one other side.
 *
 * @param {MatchingStore} store
 * @param {string} burnId
 * @param {string} replacementId
 */
export async function linkMigration(store, burnId, replacementId) {
	if (burnId === replacementId) return;
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const key = transferPairKey(burnId, replacementId);
	const mine = (/** @type {string} */ k) =>
		k.split('|').some((id) => id === burnId || id === replacementId);
	await setSetting(store.settings, 'matching', {
		...current,
		migrations: [...current.migrations.filter((k) => !mine(k)), key]
	});
	await decided(store, 'migration-link', {
		transactionId: burnId,
		counterBookingId: replacementId
	});
}

/**
 * "Verknüpfung lösen" of a migration.
 *
 * @param {MatchingStore} store
 * @param {string} transactionId
 * @param {string} otherId
 */
export async function unlinkMigration(store, transactionId, otherId) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const key = transferPairKey(transactionId, otherId);
	await setSetting(store.settings, 'matching', {
		...current,
		migrations: current.migrations.filter((k) => k !== key)
	});
	await decided(store, 'migration-unlink', { transactionId, counterBookingId: otherId });
}

/**
 * "Verknüpfung lösen" of a swap linked by hand.
 *
 * @param {MatchingStore} store
 * @param {string} transactionId
 * @param {string} otherId
 */
export async function unlinkSwap(store, transactionId, otherId) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const key = transferPairKey(transactionId, otherId);
	await setSetting(store.settings, 'matching', {
		...current,
		ownSwaps: current.ownSwaps.filter((k) => k !== key),
		swapValueFrom: Object.fromEntries(
			Object.entries(current.swapValueFrom).filter(([k]) => k !== key)
		)
	});
	await decided(store, 'swap-unlink', { transactionId, counterBookingId: otherId });
}

/**
 * "Wert aus dieser Seite" (issue #1115): a linked swap is valued from this
 * leg; the other one's rate is derived from it on the next matching run.
 *
 * @param {MatchingStore} store
 * @param {string} transactionId the leg that values the swap
 * @param {string} otherId the swap's other leg
 */
export async function setSwapValueFrom(store, transactionId, otherId) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const key = transferPairKey(transactionId, otherId);
	if (!current.ownSwaps.includes(key)) return;
	await setSetting(store.settings, 'matching', {
		...current,
		swapValueFrom: { ...current.swapValueFrom, [key]: transactionId }
	});
	await decided(store, 'swap-value-from', { transactionId, counterBookingId: otherId });
}

/**
 * "Beleg ist richtig" (Home, "Umbuchung mit Beleg"): this own transfer keeps
 * its receipt; the check no longer shows it.
 *
 * @param {MatchingStore} store
 * @param {string} transactionId
 * @param {string} receiptId
 */
export async function keepTransferReceipt(store, transactionId, receiptId) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const key = `${transactionId}|${receiptId}`;
	if (current.keptTransferReceipts.includes(key)) return;
	await setSetting(store.settings, 'matching', {
		...current,
		keptTransferReceipts: [...current.keptTransferReceipts, key]
	});
	await decided(store, 'transfer-receipt-kept', { transactionId, receiptId });
}

/**
 * "Als Erstattung verknüpfen": a charge and its refund (refunds.js). A link
 * replaces a "Keine Erstattung" of the pair and an earlier link of either.
 *
 * @param {MatchingStore} store
 * @param {string} transactionId
 * @param {string} otherId
 */
export async function linkRefund(store, transactionId, otherId) {
	if (transactionId === otherId) return;
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const key = refundPairKey(transactionId, otherId);
	const mine = (/** @type {string} */ k) =>
		k.split('|').some((id) => id === transactionId || id === otherId);
	await setSetting(store.settings, 'matching', {
		...current,
		notRefunds: current.notRefunds.filter((k) => k !== key),
		refundPairs: [...current.refundPairs.filter((k) => !mine(k)), key]
	});
	await decided(store, 'refund-link', { transactionId, counterBookingId: otherId });
}

/**
 * "Keine Erstattung" / "Verknüpfung lösen": the two are not a charge and its
 * refund; both need a receipt again.
 *
 * @param {MatchingStore} store
 * @param {string} transactionId
 * @param {string} otherId
 */
export async function rejectRefund(store, transactionId, otherId) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const key = refundPairKey(transactionId, otherId);
	await setSetting(store.settings, 'matching', {
		...current,
		refundPairs: current.refundPairs.filter((k) => k !== key),
		notRefunds: [...current.notRefunds.filter((k) => k !== key), key]
	});
	await decided(store, 'not-refund', { transactionId, counterBookingId: otherId });
}

/**
 * "Als Guthabenkonto führen" / "Nicht mehr als Guthabenkonto": a vendor whose
 * top-ups are documented by its statements (vendor-account.js).
 *
 * @param {MatchingStore} store
 * @param {string} name
 * @param {boolean} on
 */
export async function setPrepaidVendor(store, name, on) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	const rest = current.prepaidVendors.filter((v) => v.name !== name);
	const kept = current.prepaidVendors.find((v) => v.name === name);
	await setSetting(store.settings, 'matching', {
		...current,
		prepaidVendors: on ? [...rest, kept ?? { name, openings: {} }] : rest
	});
	await decided(store, on ? 'prepaid-on' : 'prepaid-off', {});
}

/**
 * The balance a prepaid account had at the start of a year, as the person
 * knows it (the vendor's customer account); null forgets it.
 *
 * @param {MatchingStore} store
 * @param {string} name
 * @param {string} year YYYY
 * @param {number | null} cents
 */
export async function setPrepaidOpening(store, name, year, cents) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	await setSetting(store.settings, 'matching', {
		...current,
		prepaidVendors: current.prepaidVendors.map((v) => {
			if (v.name !== name) return v;
			const openings = { ...v.openings };
			if (cents === null) delete openings[year];
			else openings[year] = cents;
			return { ...v, openings };
		})
	});
}

/**
 * "Vergessen" for a learned bank fee: its bookings need a receipt again.
 *
 * @param {MatchingStore} store
 * @param {string} key as stored (classify.js `feeKey`)
 */
export async function forgetBankFee(store, key) {
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	await setSetting(store.settings, 'matching', {
		...current,
		feeKeys: current.feeKeys.filter((k) => k !== key)
	});
	await decided(store, 'bank-fee-forget', {});
}

/**
 * "Diese Regeln vergessen" on Home (#320): the learned bank fees that reached
 * only bookings a fee never looks like (classify.js wrongFeeKeys).
 *
 * @param {MatchingStore} store
 * @param {string[]} keys
 */
export async function forgetBankFees(store, keys) {
	if (!keys.length) return;
	const drop = new Set(keys);
	const current = cleanMatchingSettings(await getSetting(store.settings, 'matching'));
	await setSetting(store.settings, 'matching', {
		...current,
		feeKeys: current.feeKeys.filter((k) => !drop.has(k))
	});
	await decided(store, 'bank-fee-forget', { count: keys.length });
}

/**
 * "Aussortieren": the receipt is no receipt of ours – a copy of another
 * (`duplicateOf`), not needed, or private and not business (`private`, e.g.
 * one from the private mailbox), with the person's reason as `note`. Out of
 * the matching, the questions and the export; its links are undone. "Wieder
 * aufnehmen" (`restoreReceipt`) takes it back.
 *
 * @param {MatchingStore} store
 * @param {string} receiptId
 * @param {{ duplicateOf?: string | null, private?: boolean, note?: string }} [options]
 */
export async function setAsideReceipt(
	store,
	receiptId,
	{ duplicateOf = null, private: privately = false, note = '' } = {}
) {
	const r = await store.receipts.get(receiptId);
	if (!r) throw new Error(`No receipt ${receiptId}`);
	for (const m of await store.matches.list({ where: (m) => m.receiptId === receiptId })) {
		if (isActive(m)) await store.matches.put({ ...m, state: 'rejected' });
	}
	const reason = duplicateOf ? 'duplicate' : privately ? 'private' : 'not-needed';
	await store.receipts.put({
		...r,
		status: 'ignoriert',
		setAside: {
			reason,
			of: duplicateOf,
			...(note.trim() ? { note: note.trim() } : {}),
			at: new Date().toISOString()
		}
	});
	await syncLinks(store);
	await decided(
		store,
		{
			duplicate: 'receipt-duplicate',
			private: 'receipt-private',
			'not-needed': 'receipt-set-aside'
		}[reason],
		{ receiptId }
	);
}

/**
 * @param {MatchingStore} store
 * @param {string} receiptId
 */
export async function restoreReceipt(store, receiptId) {
	const r = await store.receipts.get(receiptId);
	if (!r) throw new Error(`No receipt ${receiptId}`);
	await store.receipts.put({ ...r, status: r.extraction ? 'ausgelesen' : 'neu', setAside: null });
	await decided(store, 'receipt-restore', { receiptId });
}

/**
 * "Absender geprüft – freigeben": the receipt may be opened and read.
 *
 * @param {MatchingStore} store
 * @param {string} receiptId
 * @param {ActionOptions} [options]
 */
export async function confirmSender(store, receiptId, { log = true } = {}) {
	const r = await store.receipts.get(receiptId);
	if (!r) throw new Error('No receipt to confirm.');
	const record = await store.receipts.put({
		...r,
		confirmedByUser: true,
		status: r.status === 'rückfrage' ? 'neu' : r.status
	});
	if (log) await decided(store, 'confirm-sender', { receiptId });
	return record;
}

/**
 * "Mail in den Papierkorb verschieben": after the bridge moved the mail, every
 * receipt from it (one per attachment) records that. The receipts stay in the
 * books; setting one aside is a separate decision.
 *
 * @param {MatchingStore} store
 * @param {string} mailId
 * @param {{ now?: () => Date }} [options]
 */
export async function markMailTrashed(store, mailId, { now = () => new Date() } = {}) {
	const at = now().toISOString();
	const receipts = await store.receipts.list({ where: (r) => r.mailId === mailId });
	for (const r of receipts) await store.receipts.put({ ...r, mailTrashedAt: at });
	await decided(store, 'mail-trash', { receiptIds: receipts.map((r) => r.id) });
	return receipts.length;
}

/**
 * "Ist in Ordnung": a person looked at a receipt the scam check flagged
 * (receipts/scam.js) and says it is genuine; the hint goes for this receipt.
 *
 * @param {MatchingStore} store
 * @param {string} receiptId
 * @param {{ log?: boolean }} [options]
 */
export async function clearScam(store, receiptId, { log = true } = {}) {
	const r = await store.receipts.get(receiptId);
	if (!r) throw new Error('No receipt to clear.');
	const record = await store.receipts.put({ ...r, scamCleared: true });
	if (log) await decided(store, 'scam-cleared', { receiptId });
	return record;
}

/**
 * @typedef {{ choice: 'candidate', receiptId?: string, transactionId?: string }
 *   | { choice: 'none' }
 *   | { choice: 'no-receipt', reason?: string }
 *   | { choice: 'ignore' }
 *   | { choice: 'confirm-sender' }
 *   | { choice: 'own-transfer' }
 *   | { choice: 'not-transfer' }} Answer
 */

/**
 * Answer a question, and do what the answer says.
 *
 * @param {MatchingStore} store
 * @param {string} questionId
 * @param {Answer} answer
 */
export async function answerQuestion(store, questionId, answer) {
	const q = await store.questions.get(questionId);
	if (!q) throw new Error(`No question ${questionId}`);
	const candidates = Array.isArray(q.candidates) ? q.candidates : [];

	if (q.kind === 'transfer-candidates' && answer.choice === 'candidate') {
		// Which of the counter-bookings it is (#29): the two are one own transfer.
		const other = 'transactionId' in answer ? answer.transactionId : undefined;
		if (!q.transactionId || !other || !candidates.some((c) => c.transactionId === other)) {
			throw new Error('A counter-booking needs one of the candidates.');
		}
		await linkTransfer(store, q.transactionId, other);
	} else if (q.kind === 'transfer-candidates' && answer.choice === 'none') {
		for (const c of candidates) {
			if (q.transactionId && c.transactionId) {
				await rejectTransfer(store, q.transactionId, c.transactionId);
			}
		}
	} else if (answer.choice === 'own-transfer') {
		if (!q.transactionId) throw new Error('Only a booking can be an own transfer.');
		await confirmOneSided(store, q.transactionId);
	} else if (answer.choice === 'not-transfer') {
		if (!q.transactionId) throw new Error('Only a booking can be no own transfer.');
		await rejectOneSided(store, q.transactionId);
	} else if (answer.choice === 'candidate') {
		const receiptId = q.receiptId ?? answer.receiptId;
		const transactionId = q.transactionId ?? answer.transactionId;
		if (!receiptId || !transactionId) throw new Error('A candidate needs a receipt and a booking.');
		const c = candidates.find(
			(/** @type {any} */ c) =>
				(c.receiptId ?? receiptId) === receiptId &&
				(c.transactionId ?? transactionId) === transactionId
		);
		await confirmMatch(
			store,
			{
				receiptId,
				transactionId,
				score: c?.score ?? null,
				reasons: c?.reasons
			},
			{ log: false }
		);
	} else if (answer.choice === 'none') {
		await rejectPairs(
			store,
			candidates.map((/** @type {any} */ c) => ({
				receiptId: q.receiptId ?? c.receiptId,
				transactionId: q.transactionId ?? c.transactionId
			})),
			{ log: false }
		);
	} else if (answer.choice === 'no-receipt') {
		if (!q.transactionId) throw new Error('Only a booking can need no receipt.');
		await setNoReceipt(store, q.transactionId, answer.reason ?? '', { log: false });
	} else if (answer.choice === 'confirm-sender') {
		if (!q.receiptId) throw new Error('No receipt to confirm.');
		await confirmSender(store, q.receiptId, { log: false });
	} else if (answer.choice === 'ignore' && q.kind === 'unknown-sender' && q.receiptId) {
		const r = await store.receipts.get(q.receiptId);
		if (r) await store.receipts.put({ ...r, status: 'ignoriert' });
	}
	// Only what was given: the store encodes with dag-cbor, which has no `undefined`.
	const stored = Object.fromEntries(Object.entries(answer).filter(([, v]) => v !== undefined));
	const record = await store.questions.put({
		...q,
		state: 'answered',
		answer: { ...stored, at: new Date().toISOString() }
	});
	await decided(store, 'answer', {
		questionId,
		questionKind: q.kind,
		choice: answer.choice,
		receiptId: q.receiptId ?? ('receiptId' in answer ? answer.receiptId : undefined) ?? null,
		transactionId:
			q.transactionId ?? ('transactionId' in answer ? answer.transactionId : undefined) ?? null
	});
	return record;
}
