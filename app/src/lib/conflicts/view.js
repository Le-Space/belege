// What the notice about a conflict says: each version's decisions in words,
// and the month the record was exported in, if it was. Pure; what comes from
// the books is only ever returned as text.

import { formatDate, formatMoney } from '../bank/format.js';
import { exportHistory } from '../export/record.js';
import { t } from '../i18n/index.js';
import { receiptVendor } from '../receipts/view.js';

/** @typedef {Record<string, any>} Rec */
/** @typedef {import('./detect.js').Conflict} Conflict */

/**
 * @typedef {object} Books what names are looked up in
 * @property {Rec[]} [transactions]
 * @property {Rec[]} [receipts]
 * @property {Rec[]} [travel]
 * @property {Rec[]} [events]
 * @property {Rec[]} [matches]
 * @property {{ lenders: Rec[] }} [loanSettings]
 */

/** @param {unknown[]} parts */
const joined = (parts) => parts.filter(Boolean).join(' · ');

/**
 * What a version says about one thing.
 *
 * @param {string} field a decision's id (fields.js)
 * @param {Rec} r the version
 * @param {Books} [books]
 * @returns {string}
 */
export function valueText(field, r, books = {}) {
	const none = t('conflict.none');
	switch (field) {
		case 'booking': {
			const b = r.booking;
			if (!b) return none;
			const share = b.privateShare;
			return joined([
				t('conflict.value.account', { account: String(b.account ?? '') }),
				b.taxKey ? t('conflict.value.taxKey', { key: String(b.taxKey) }) : null,
				share ? t('conflict.value.privateShare', { percent: String(share.percent ?? '') }) : null,
				b.vatPair ? t('conflict.value.vatPair') : null,
				b.confirmedAt ? null : t('conflict.value.unconfirmed')
			]);
		}
		case 'noReceipt':
			return r.noReceipt
				? joined([t('conflict.value.noReceipt'), String(r.noReceipt.reason ?? '')])
				: none;
		case 'private':
			if (r.privateMistake)
				return joined([
					t('conflict.value.private'),
					String(r.privateMistake.note ?? ''),
					r.privateMistake.settledBy?.length ? t('conflict.value.repaid') : null
				]);
			return r.privateRepaymentOf?.length ? t('conflict.value.repayment') : none;
		case 'kind':
			return (
				joined([
					r.saidKind
						? `${t(`conflict.value.kind.${r.saidKind.kind}`)}: ${String(r.saidKind.name ?? '')}`
						: null,
					r.incomeKind ? t(`conflict.value.income.${r.incomeKind}`) : null
				]) || none
			);
		case 'loan': {
			if (!r.loan) return none;
			const lender = books.loanSettings?.lenders.find((l) => l.id === r.loan.lenderId);
			return joined([
				t('conflict.value.loan', { name: String(lender?.name ?? '—') }),
				r.loan.part === 'interest' ? t('conflict.value.interest') : null,
				r.loan.interestCents
					? t('conflict.value.interestPart', { amount: formatMoney(r.loan.interestCents) })
					: null
			]);
		}
		case 'rate':
			return r.valuation?.source === 'manual'
				? joined([
						t('conflict.value.rate', { rate: String(r.valuation.rate ?? '') }),
						formatMoney(r.amountCents ?? 0)
					])
				: t('conflict.value.rateFound');
		case 'deleted':
			return t(r.deleted ? 'conflict.value.deleted' : 'conflict.value.kept');
		case 'total':
			return typeof r.amountCents === 'number'
				? joined([
						formatMoney(r.amountCents, r.currency ?? 'EUR'),
						r.correctedByHand ? t('conflict.value.corrected') : t('conflict.value.asRead')
					])
				: none;
		case 'setAside':
			if (r.status !== 'ignoriert') return t('conflict.value.notSetAside');
			return joined([
				t(`conflict.value.setAside.${r.setAside?.reason ?? 'not-needed'}`),
				String(r.setAside?.note ?? '')
			]);
		case 'sender':
			return t(r.confirmedByUser ? 'conflict.value.sender' : 'conflict.value.senderOpen');
		case 'travel': {
			if (!r.travel) return none;
			const trip = books.travel?.find((x) => x.id === r.travel.tripId);
			return joined([
				String(trip?.destination || t('conflict.value.trip')),
				t(
					r.travel.paidBy === 'private' ? 'conflict.value.paidPrivately' : 'conflict.value.paidByUs'
				)
			]);
		}
		case 'hospitality': {
			const h = r.hospitality;
			if (!h) return none;
			return joined([
				String(h.place ?? ''),
				String(h.occasion ?? ''),
				Array.isArray(h.participants) ? h.participants.map(String).join(', ') : null,
				h.tipCents ? t('conflict.value.tip', { amount: formatMoney(h.tipCents) }) : null
			]);
		}
		case 'link':
			return t(
				r.state === 'confirmed'
					? 'conflict.value.linked'
					: r.state === 'rejected'
						? 'conflict.value.unlinked'
						: 'conflict.value.linkedByRun'
			);
		default:
			return none;
	}
}

/**
 * The payment or receipt a conflict is about, in a few words. From the
 * version that counts, since a deleted record is in no list.
 *
 * @param {Conflict} conflict
 * @param {Books} [books]
 */
export function subjectText(conflict, { transactions = [], receipts = [] } = {}) {
	const r = conflict.current.record;
	const receipt =
		conflict.collection === 'receipts' ? r : receipts.find((x) => x.id === r.receiptId);
	const tx =
		conflict.collection === 'transactions' ? r : transactions.find((x) => x.id === r.transactionId);
	if (conflict.collection === 'receipts') return receiptVendor(/** @type {any} */ (r));
	const payment = tx
		? joined([tx.bookedOn ? formatDate(tx.bookedOn) : null, tx.counterparty || tx.purpose || '—'])
		: '—';
	return conflict.collection === 'matches' && receipt
		? `${payment} ↔ ${receiptVendor(/** @type {any} */ (receipt))}`
		: payment;
}

/**
 * The payment a conflict is shown at: its own, or the one a link belongs to.
 * @param {Conflict} conflict
 */
export const transactionOf = (conflict) =>
	conflict.collection === 'transactions'
		? conflict.id
		: conflict.collection === 'matches'
			? String(conflict.current.record.transactionId ?? '')
			: null;

/**
 * The months the record counts in: its payment's, for a receipt those of the
 * payments it is linked to.
 *
 * @param {Conflict} conflict
 * @param {Books} [books]
 * @returns {string[]} YYYY-MM
 */
export function monthsOf(conflict, { transactions = [], matches = [] } = {}) {
	const r = conflict.current.record;
	/** @type {Rec[]} */
	let paid;
	if (conflict.collection === 'transactions') paid = [r];
	else {
		const wanted = new Set(
			conflict.collection === 'matches'
				? [r.transactionId]
				: matches
						.filter((m) => m.receiptId === conflict.id && m.state !== 'rejected')
						.map((m) => m.transactionId)
		);
		paid = transactions.filter((tx) => wanted.has(tx.id));
	}
	return [...new Set(paid.map((tx) => String(tx.bookedOn ?? '').slice(0, 7)))].filter(Boolean);
}

/**
 * Those of them that were exported already.
 *
 * @param {Conflict} conflict
 * @param {Books} [books]
 */
export const exportedMonths = (conflict, books = {}) =>
	monthsOf(conflict, books).filter((m) => exportHistory(books.events ?? [], m).length > 0);
