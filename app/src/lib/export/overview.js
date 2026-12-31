// "Uebersicht_<YYYY-MM>.csv" in the ZIP: every booking of the month in one
// table a person reads (UTF-8 with a byte order mark, so a spreadsheet opens
// the umlauts right; ";" and a decimal comma, as German spreadsheets expect).
// It says how each receipt was linked (receipts/origin.js) and what is not
// in the Buchungsstapel and why. Pure.

/* eslint-disable belege/no-german -- the monthly export for German bookkeeping stays German (#192) */

import { inert } from './inert.js';
import { isMailText } from './plan.js';
import { accountLabel, formatDate } from '../bank/format.js';
import { DOCUMENT_LOCALE, tDocument as t } from '../i18n/index.js';
import { coverageBadge } from '../matching/view.js';
import { foundByAi, matchOrigin } from '../receipts/origin.js';
import { receiptDate } from '../receipts/view.js';
import { amount } from './datev.js';

/** @typedef {Record<string, any>} Rec */

/** The byte order mark that tells a spreadsheet the file is UTF-8. */
const BOM = String.fromCharCode(0xfeff);

export const OVERVIEW_COLUMNS = Object.freeze([
	'Datum',
	'Betrag',
	'Gegenpartei',
	'Bankkonto',
	'Konto',
	'Gegenkonto',
	'BU-Schlüssel',
	'Belegnummer',
	'Belege',
	'Herkunft',
	'Hinweis'
]);

/** @param {unknown} v */
function cell(v) {
	const s = inert(String(v ?? '').replace(/[\r\n]+/g, ' '));
	return /[;"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** -12,50 / 119,00: signed, decimal comma. @param {number} cents */
const signed = (cents) => `${cents < 0 ? '-' : ''}${amount(cents)}`;

/**
 * Why a line stands as it does (#1256, plan.js `lineInfo`), in the words of the
 * check list: an own transfer confirmed on another account than Geldtransit,
 * or whose other side was; a trade leg sent out at cost; a crypto booking on
 * Geldtransit that is no recognised transfer.
 *
 * @param {import('./plan.js').PlannedLine} l
 * @param {import('./plan.js').MonthPlan} plan
 * @returns {string[]}
 */
function reasonNotes(l, plan) {
	const why = plan.lineInfo?.get(String(l.tx.id))?.why ?? [];
	const elsewhere = why.includes('elsewhere');
	return [
		elsewhere ? t('export.overview.transferElsewhere', { account: l.line.contra }) : '',
		!elsewhere && plan.checks.transferElsewhere?.includes(l.tx)
			? t('export.overview.partnerElsewhere')
			: '',
		why.includes('trade-open') ? t('export.overview.tradeOpen') : '',
		why.includes('transit-unrecognised') ? t('export.overview.transitAtValue') : ''
	].filter(Boolean);
}

/**
 * How a booking's receipt came to it, in the app's words.
 *
 * @param {Rec | null} match
 * @param {Rec | null} receipt
 * @param {Rec} tx
 * @param {Record<string, any>} classifications
 */
export function originText(match, receipt, tx, classifications) {
	const o = matchOrigin(match);
	if (o && receipt) {
		const base = t(`belege.origin.badge.${o.kind}`, { score: o.score ?? 0 });
		return foundByAi(receipt) ? `${base} · ${t('belege.origin.ai')}` : base;
	}
	const cover = coverageBadge(/** @type {any} */ (tx), classifications);
	return cover ? t(`matching.badge.${cover}`) : t('export.overview.noReceipt');
}

/**
 * @param {import('./plan.js').MonthPlan} plan
 * @param {{ accounts: Rec[], classifications: Record<string, any> }} context
 * @returns {string}
 */
export function overviewCsv(plan, { accounts, classifications }) {
	const bank = (/** @type {Rec} */ tx) => {
		const a = accounts.find((x) => x.id === tx.accountId);
		return a ? `${accountLabel(a)}` : '';
	};
	/** @type {string[][]} */
	const rows = [];
	for (const l of plan.lines) {
		const files = l.receipts.map((r) => plan.numbers.get(r.id) ?? '').filter(Boolean);
		const notes = [
			l.collected?.length
				? t('export.overview.collected', {
						count: l.collected.length,
						from: formatDate(String(l.collected.map((x) => x.bookedOn).sort()[0]), DOCUMENT_LOCALE),
						until: formatDate(String(l.tx.bookedOn), DOCUMENT_LOCALE)
					})
				: '',
			l.suspense ? t('export.overview.suspense') : '',
			l.realised
				? t('export.overview.realised', {
						date: formatDate(String(l.tx.bookedOn), DOCUMENT_LOCALE),
						value: signed(l.realised.proceeds),
						cost: signed(l.realised.cost),
						method: t(`bestaende.method.${l.realised.method}`)
					})
				: '',
			l.vatPairTax
				? t('export.overview.vatPair', {
						fee: signed(l.line.amountCents - Number(l.vatPairTax.amountCents ?? 0)),
						tax: signed(Number(l.vatPairTax.amountCents ?? 0)),
						date: formatDate(String(l.vatPairTax.bookedOn), DOCUMENT_LOCALE)
					})
				: '',
			l.invoice === 'invoice'
				? t('export.overview.invoiceLine', {
						date: formatDate(l.line.date, DOCUMENT_LOCALE),
						account: l.line.account,
						paid: formatDate(l.tx.bookedOn, DOCUMENT_LOCALE)
					})
				: '',
			l.invoice === 'payment'
				? t('export.overview.paymentLine', {
						date: formatDate(
							String(receiptDate(/** @type {any} */ (l.receipts[0]))),
							DOCUMENT_LOCALE
						),
						account: l.line.contra
					})
				: '',
			l.share ? t(`export.overview.share.${l.share.part}`, { percent: l.share.percent }) : '',
			l.loanPart ? t(`export.overview.loanPart.${l.loanPart}`) : '',
			// An own crypto transfer (#1234): its amount is the cost that moved, the day's value beside it.
			l.atCost
				? t('export.overview.atCost', {
						method: t(`bestaende.method.${l.atCost.method}`),
						value: signed(Number(l.tx.amountCents ?? 0))
					})
				: '',
			// Why the line stands as it does (#1256), as the statement says it.
			...(l.share?.part === 'private' || l.realised || l.invoice === 'invoice'
				? []
				: reasonNotes(l, plan)),
			l.transferWith
				? l.scopedTransit
					? // Its other side is not in this package (#294): booked there against Geldtransit.
						t('export.overview.transferScoped', {
							date: formatDate(l.transferWith.bookedOn, DOCUMENT_LOCALE),
							bank: bank(l.transferWith),
							scope: t(`export.overview.scope.${plan.scope}`),
							transit: l.line.contra
						})
					: t('export.overview.transferLine', {
							date: formatDate(l.transferWith.bookedOn, DOCUMENT_LOCALE)
						})
				: '',
			...l.receipts
				.filter((r) => !plan.receipts.some((z) => z.id === r.id))
				.map((r) => t('export.overview.noFile', { number: plan.numbers.get(r.id) ?? '' })),
			...l.receipts
				.filter((r) => r.xmlCid && plan.receipts.some((z) => z.id === r.id))
				.map((r) =>
					// An invoice from the invoicing app (ucep/issued.js): its XRechnung beside the PDF (#515).
					t(r.source === 'invoice-app' ? 'export.overview.xrechnung' : 'export.overview.zugferd', {
						number: plan.numbers.get(r.id) ?? ''
					})
				),
			...l.receipts
				.filter((r) => isMailText(r) && plan.receipts.some((z) => z.id === r.id))
				.map((r) =>
					t(r.emlCid ? 'export.overview.mailPdfEml' : 'export.overview.mailPdf', {
						number: plan.numbers.get(r.id) ?? ''
					})
				)
		].filter(Boolean);
		rows.push([
			formatDate(l.invoice === 'invoice' ? l.line.date : l.tx.bookedOn, DOCUMENT_LOCALE),
			signed(l.line.amountCents),
			l.line.text,
			bank(l.tx),
			l.line.account,
			l.line.contra,
			l.line.taxKey,
			l.line.receiptNumber,
			files.join(', '),
			originText(l.match, l.receipts[0] ?? null, l.tx, classifications),
			notes.join(' · ')
		]);
	}
	for (const { tx, other, amountCents } of plan.transferSides) {
		rows.push([
			formatDate(tx.bookedOn, DOCUMENT_LOCALE),
			signed(amountCents),
			String(tx.counterparty ?? ''),
			bank(tx),
			'',
			String(tx.booking?.account ?? ''),
			String(tx.booking?.taxKey ?? ''),
			'',
			'',
			originText(null, null, tx, classifications),
			t('export.overview.transferSide', {
				date: formatDate(other.bookedOn, DOCUMENT_LOCALE),
				bank: bank(other)
			})
		]);
	}
	// Own crypto transfers held back: their acquisition cost is not known (#1234).
	for (const tx of plan.checks.transferUnknown) {
		rows.push([
			formatDate(tx.bookedOn, DOCUMENT_LOCALE),
			'',
			String(tx.counterparty ?? ''),
			bank(tx),
			'',
			String(tx.booking?.account ?? ''),
			'',
			'',
			'',
			originText(null, null, tx, classifications),
			t('export.overview.transferUnknown')
		]);
	}
	// Cancelled unpaid (#1319): the invoice and its Storno, each in its month, in no line.
	for (const { receipt, partner } of plan.cancelled ?? []) {
		const number = plan.numbers.get(receipt.id) ?? '';
		const date = receiptDate(/** @type {any} */ (partner));
		const inZip = plan.receipts.some((z) => z.id === receipt.id);
		const currency = String(receipt.currency ?? 'EUR');
		rows.push([
			formatDate(String(receiptDate(/** @type {any} */ (receipt))), DOCUMENT_LOCALE),
			signed(Number(receipt.amountCents ?? 0)),
			String(receipt.customer ?? ''),
			'',
			'',
			'',
			'',
			'',
			number,
			t('export.overview.cancelledOrigin'),
			[
				t(`export.overview.cancelled.${receipt.cancellation.role}`, {
					number: String(receipt.invoiceNumber ?? ''),
					other: String(partner.invoiceNumber ?? ''),
					date: date ? formatDate(date, DOCUMENT_LOCALE) : '?'
				}),
				currency === 'EUR' ? '' : t('export.overview.cancelledCurrency', { currency }),
				partner.status === 'ignoriert' ? t('export.overview.cancelledSetAside') : '',
				inZip ? '' : t('export.overview.noFile', { number }),
				inZip && receipt.xmlCid ? t('export.overview.xrechnung', { number }) : ''
			]
				.filter(Boolean)
				.join(' · ')
		]);
	}
	return BOM + [OVERVIEW_COLUMNS, ...rows].map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';
}
