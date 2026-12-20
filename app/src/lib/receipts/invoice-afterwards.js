// "Rechnung nachträglich erstellen" (#1179): an incoming payment that was
// for a service of ours needs our own invoice as its receipt, not an
// Eigenbeleg. Belege proposes it to the paired invoicing app (ucep/consumer.js
// `requestDraft`, invoice 0.5.0 `create-draft`); the person completes and
// issues it there, with that app's numbering and letterhead; "Rechnungen
// abgleichen" (ucep/issued.js) brings the issued invoice back and links it to
// the booking it was asked for.
//
// What the booking keeps: the kind of income the person said (`incomeKind`),
// and for a requested invoice the app's draft (`invoiceRequest`). Both are
// fields of the sealed transaction record, like `noReceipt`.

import { assetOf } from '../assets/registry.js';
import { hasQuantity } from '../assets/valuation.js';
import { t } from '../i18n/index.js';
import { walletChain } from '../wallets/chains.js';
import { INCOME_KINDS } from './self-receipt.js';

/** Money coming in, from the account's view. @param {Record<string, any>} tx */
export const isIncoming = (tx) =>
	Number(tx?.amountCents ?? 0) > 0 && !String(tx?.quantity ?? '').startsWith('-');

/**
 * Whether an incoming payment may still lack our invoice, for the filter
 * "Eingänge mit Eigenbeleg / ohne Beleg": `none` without any receipt,
 * `eigenbeleg` where an Eigenbeleg stands in for one; null for anything else
 * (money going out, a booking with a real receipt or explained otherwise).
 *
 * @param {Record<string, any>} tx
 * @param {{ covered: (tx: Record<string, any>) => boolean, receiptOf: (id: string) => Record<string, any> | undefined }} books
 * @returns {'none' | 'eigenbeleg' | null}
 */
export function incomingToCheck(tx, { covered, receiptOf }) {
	if (!isIncoming(tx)) return null;
	if (tx.receiptId) {
		return receiptOf(String(tx.receiptId))?.source === 'eigenbeleg' ? 'eigenbeleg' : null;
	}
	return covered(tx) ? null : 'none';
}

/**
 * How the payment came in, as the invoice says it ("bezahlt per …"): the
 * coin and its chain for a crypto payment, a bank transfer otherwise. A
 * starting point the person can change.
 *
 * @param {Record<string, any>} tx
 */
export function paidVia(tx) {
	if (hasQuantity(tx)) {
		const symbol = assetOf(tx.asset)?.symbol ?? String(tx.asset ?? '');
		const chain = walletChain(tx.source)?.name;
		return chain && chain !== symbol ? `${symbol} (${chain})` : symbol;
	}
	return t('zahlungen.detail.invoiceAfterwards.viaBank');
}

/**
 * Keep the kind of income the person said for a booking.
 *
 * @param {{ transactions: import('../store/repository.js').Collection }} store
 * @param {string} transactionId
 * @param {import('./self-receipt.js').IncomeKind} kind
 */
export async function setIncomeKind(store, transactionId, kind) {
	if (!INCOME_KINDS.includes(kind)) throw new Error(`Unknown kind of income: ${kind}`);
	const tx = await store.transactions.get(transactionId);
	if (!tx) throw new Error(`No transaction ${transactionId}`);
	if (tx.incomeKind === kind) return tx;
	return store.transactions.put({ ...tx, incomeKind: kind });
}

/**
 * Keep the draft the invoicing app made for a booking: income from a service
 * of ours, and the document the issued invoice will come back as.
 *
 * @param {{ transactions: import('../store/repository.js').Collection }} store
 * @param {string} transactionId
 * @param {{ documentId: string }} made what `create-draft` answered
 * @param {Date} [now]
 */
export async function rememberInvoiceRequest(store, transactionId, made, now = new Date()) {
	const tx = await store.transactions.get(transactionId);
	if (!tx) throw new Error(`No transaction ${transactionId}`);
	if (!made?.documentId) throw new Error('The invoicing app named no document.');
	const before = tx.invoiceRequest;
	return store.transactions.put({
		...tx,
		incomeKind: 'service',
		invoiceRequest: {
			documentId: String(made.documentId),
			requestedAt: before?.documentId === made.documentId ? before.requestedAt : now.toISOString()
		}
	});
}
