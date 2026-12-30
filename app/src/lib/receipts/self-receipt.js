// "Eigenbeleg erstellen": a receipt the company writes itself for a payment
// that has no receipt from the other side, e.g. fees paid on a blockchain
// that issues no invoices, or a payment whose invoice cannot be had.
//
// An Eigenbeleg is not an invoice. It has its own number range (EB-YYYY-NNN),
// says what was paid, to whom, when and how much, and why there is no
// receipt from the other side; who wrote it and when is printed on it, with a
// line to sign. For a crypto payment it also carries quantity, rate with its
// source, and – for an own wallet's booking – the transaction in full: the
// whole hash, sender and receiver with their full addresses, and every
// movement of the transaction the books know, the gas included (#126).
//
// The document and its PDF (PDF/A-2b, in Eigenbeleg's layout) come from
// @le-space/eigenbeleg; here is what only the books know – the booking's
// account, its parties from the address book, the other legs of its
// transaction – and what becomes of the PDF: an ordinary receipt, stored
// sealed like an upload (source `eigenbeleg`), linked to its booking as the
// person's decision, numbered by the export and put into the ZIP like any
// other receipt.
//
// Whether an Eigenbeleg is accepted, and up to which amount, is the tax
// adviser's call (docs/export.md).

import { recordEvent } from '../activity/events.js';
import { accountLabel, displayPurpose, formatMoney } from '../bank/format.js';
import { DOCUMENT_LOCALE, t, tDocument } from '../i18n/index.js';
import { addressBook, walletParties } from '../bank/payee.js';
import { formatQuantity } from '../assets/quantity.js';
import { walletChain } from '../wallets/chains.js';
import { swapText } from '../wallets/wallet-sync.js';
import { rateOriginOf, rateOriginText } from '../assets/rate-origin.js';
import { hasQuantity, SOURCE_NAMES } from '../assets/valuation.js';
import { confirmMatch } from '../matching/actions.js';
import { isActive, syncLinks } from '../matching/engine.js';
import { importFile } from './import.js';
import { nextSelfNumber } from '@le-space/eigenbeleg/booking';
import { issuerLogoOf } from '../settings/issuer-logo.js';

/** @typedef {import('../store/repository.js').StoredRecord} StoredRecord */

/** @typedef {import('@le-space/eigenbeleg').ChainDetails} ChainDetails */

/**
 * @typedef {{ accounts?: Record<string, any>[], partners?: Record<string, any>[], transactions?: Record<string, any>[] }} Books
 */

/** `30000.5` → `30.000,5`, as a German reads a quantity. @param {string} amount */
const deDecimal = (amount) => {
	const [int, frac] = String(amount).split('.');
	const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
	return frac ? `${grouped},${frac}` : grouped;
};

/** A negative amount with the minus sign (U+2212), as the rest of the Eigenbeleg prints it. @param {string} s */
const minus = (s) => s.replace(/^-/, '\u2212');

/**
 * An own wallet's transaction in full, for the Eigenbeleg; null for a bank booking.
 *
 * @param {Record<string, any>} tx
 * @param {Books} [books]
 * @returns {ChainDetails | null}
 */
export function chainDetails(tx, { accounts = [], partners = [], transactions = [] } = {}) {
	const chain = walletChain(tx.source);
	if (!chain || !tx.txRef) return null;
	const book = addressBook({ accounts, partners });
	const account = accounts.find((a) => a.id === tx.accountId);
	const parties = walletParties(tx, account, book);
	const legs = transactions.filter(
		(t) => !t.deleted && t.source === tx.source && t.txRef === tx.txRef
	);
	if (!legs.some((t) => t.id === tx.id)) legs.unshift(tx);
	/** @param {Record<string, any>} t */
	const what = (t) =>
		t.movement === 'fee'
			? // eslint-disable-next-line belege/no-german -- text of the Eigenbeleg, a German document (#192)
				'Gas (Netzwerkgebühr)'
			: t.movement === 'trade'
				? Number(t.amountCents) < 0 || String(t.quantity).startsWith('-')
					? 'Tausch – gegeben'
					: 'Tausch – erhalten'
				: Number(t.amountCents) < 0 || String(t.quantity).startsWith('-')
					? 'Gesendet'
					: 'Empfangen';
	const movements = legs.map((t) => ({
		what: what(t),
		quantity:
			typeof t.quantity === 'string' && Number.isInteger(t.decimals)
				? minus(
						`${formatQuantity(t.quantity, t.decimals, '', { locale: DOCUMENT_LOCALE })} ${t.asset ?? ''}`.trim()
					)
				: '',
		euro: minus(formatMoney(Number(t.amountCents ?? 0), t.currency ?? 'EUR', DOCUMENT_LOCALE)),
		booked: true
	}));
	// A swap's side the books do not hold as a leg (a token never booked).
	const bookedAssets = new Set(legs.map((t) => String(t.asset ?? '')));
	for (const side of [...(tx.swap?.gave ?? []), ...(tx.swap?.got ?? [])]) {
		if (side.listed || bookedAssets.has(side.asset)) continue;
		const gave = (tx.swap?.gave ?? []).includes(side);
		movements.push({
			// eslint-disable-next-line belege/no-german -- text of the Eigenbeleg, a German document (#192)
			what: gave ? 'Tausch – gegeben (nicht gebucht)' : 'Tausch – erhalten (nicht gebucht)',
			quantity: `${deDecimal(side.amount)} ${side.asset}`,
			euro: '',
			booked: false
		});
	}
	return {
		chain: chain.name,
		hash: String(tx.txRef),
		explorerUrl: String(tx.explorerUrl ?? ''),
		at: typeof tx.bookedAt === 'string' ? tx.bookedAt : '',
		from: parties?.from ?? { label: '', address: '', own: false },
		to: parties?.to ?? { label: '', address: '', own: false },
		movements
	};
}

/** Whether the booking is money going out (from the account's view). @param {Record<string, any>} tx */
const isOutgoing = (tx) => Number(tx.amountCents) < 0 || String(tx.quantity).startsWith('-');

/**
 * The kinds of income without a receipt a person can pick for an incoming
 * payment, each with a reason to start from. The texts go on the Eigenbeleg,
 * a German document (#192); the labels of the choice are in the catalogue
 * (`zahlungen.detail.eigenbeleg.income.*`).
 *
 * `service`, a service of ours (#1179), needs no Eigenbeleg but our own
 * invoice, written afterwards in the invoicing app (invoice-afterwards.js);
 * the form offers that instead.
 */
export const INCOME_KINDS = /** @type {const} */ ([
	'service',
	'prize',
	'grant',
	'donation',
	'other'
]);

/** @typedef {typeof INCOME_KINDS[number]} IncomeKind */

/* eslint-disable belege/no-german -- text of the Eigenbeleg, a German document (#192) */
/** @type {Record<IncomeKind, (onChain: boolean) => string>} */
const INCOME_REASONS = {
	// Not an Eigenbeleg's case; should one be written all the same, it says what any income says.
	service: (onChain) => INCOME_REASONS.other(onChain),
	other: (onChain) =>
		onChain
			? 'Die Zahlung ging auf der Blockchain ein; die zahlende Seite stellt dafür keinen Beleg aus.'
			: 'Die zahlende Seite stellt für diese Zahlung keinen Beleg aus.',
	prize: () =>
		'Preisgeld eines Wettbewerbs; der Veranstalter stellt dafür keinen Beleg aus. Ausschreibung und Gewinnerbekanntgabe dienen als Nachweis.',
	grant: () =>
		'Fördermittel; der Fördergeber stellt dafür keine Rechnung aus. Der Förderbescheid dient als Nachweis.',
	donation: () =>
		'Zuwendung ohne Gegenleistung (Spende); die zahlende Seite erhält dafür keine Rechnung.'
};
const OUTGOING_CHAIN_REASON =
	'Die Zahlung erfolgte auf der Blockchain; der Empfänger stellt dafür keine Rechnung aus.';
/* eslint-enable belege/no-german */

/**
 * The reason a form starts with: for money going out on a chain, that the
 * recipient issues no invoice; for money coming in, written from our side as
 * the recipient – by the kind of income when the person picked one.
 *
 * @param {Record<string, any>} tx
 * @param {IncomeKind} [income]
 */
export function eigenbelegReason(tx, income) {
	if (isOutgoing(tx)) return hasQuantity(tx) ? OUTGOING_CHAIN_REASON : '';
	if (income && income !== 'other') return INCOME_REASONS[income](hasQuantity(tx));
	return hasQuantity(tx) ? INCOME_REASONS.other(true) : '';
}

/**
 * What the form starts with. A crypto payment gets a reason to start from and
 * says in words what moved and between whom (issue #126); for any other
 * payment the person writes it. An incoming payment speaks of the paying side.
 *
 * @param {Record<string, any>} tx
 * @param {Books} [books]
 * @param {{ income?: IncomeKind }} [options]
 */
export function eigenbelegDraft(tx, books = {}, { income } = {}) {
	const c = chainDetails(tx, books);
	const out = isOutgoing(tx);
	const other = c ? (out ? c.to : c.from) : null;
	const quantity =
		typeof tx.quantity === 'string' && Number.isInteger(tx.decimals)
			? `${formatQuantity(tx.quantity.replace(/^-/, ''), tx.decimals, '', { locale: DOCUMENT_LOCALE })} ${tx.asset ?? ''}`.trim()
			: '';
	return {
		counterparty: other
			? [other.label, other.address && other.address !== other.label ? other.address : '']
					.filter(Boolean)
					.join(' · ')
			: String(tx.counterparty ?? '').trim(),
		description: c
			? tx.swap
				? swapText(tx.swap)
				: `${out ? 'Gesendet' : 'Empfangen'}: ${quantity} ${out ? 'an' : 'von'} ${other?.label || '—'}`
			: displayPurpose(tx.purpose),
		reason: eigenbelegReason(tx, income)
	};
}

/** @typedef {import('@le-space/eigenbeleg').BookingEigenbeleg} EigenbelegDocument */

/**
 * The document for a booking and what the person wrote.
 *
 * @param {object} params
 * @param {Record<string, any>} params.tx
 * @param {Record<string, any> | null} params.account
 * @param {{ counterparty: string, description: string, reason: string }} params.input
 * @param {string} params.number
 * @param {string} params.issuer
 * @param {string} params.createdBy
 * @param {Date} params.now
 * @param {Books} [params.books] for a wallet booking: its transaction in full
 * @param {string} [params.replaces] the number of the Eigenbeleg this one replaces
 * @returns {EigenbelegDocument}
 */
export function eigenbelegDocument({
	tx,
	account,
	input,
	number,
	issuer,
	createdBy,
	now,
	books,
	replaces = ''
}) {
	const v = tx.valuation;
	const origin = rateOriginOf(v);
	return {
		number,
		issuer,
		date: String(tx.bookedOn),
		amountCents: Number(tx.amountCents ?? 0),
		account: account ? accountLabel(account) : '',
		counterparty: input.counterparty.trim(),
		purpose: displayPurpose(tx.purpose),
		description: input.description.trim(),
		reason: input.reason.trim(),
		txRef: String(tx.txRef ?? ''),
		crypto:
			hasQuantity(tx) && v?.rate
				? {
						asset: String(tx.asset),
						quantity: String(tx.quantity),
						decimals: Number(tx.decimals),
						rate: String(v.rate),
						// As it is printed: CoinGecko, EZB-Referenzkurs, …
						source: `${
							Object.hasOwn(SOURCE_NAMES, String(v.source))
								? /** @type {Record<string, string>} */ (SOURCE_NAMES)[String(v.source)]
								: String(v.source ?? '')
						}${origin ? ` (${rateOriginText(origin, tDocument)}${origin.link ? ` · ${origin.link}` : ''})` : ''}`,
						at: String(v.at ?? '')
					}
				: null,
		chain: chainDetails(tx, books),
		createdAt: now.toISOString(),
		createdBy,
		...(replaces ? { replaces } : {})
	};
}

/**
 * Write the Eigenbeleg, store it as a receipt and link it to its booking.
 *
 * @param {object} params
 * @param {import('../matching/engine.js').MatchingStore} params.store
 * @param {import('./blob-store.js').BlobStore} params.blobs
 * @param {Record<string, any>} params.tx
 * @param {Record<string, any> | null} params.account
 * @param {{ counterparty: string, description: string, reason: string }} params.input
 * @param {string} [params.issuer] our company's name
 * @param {string} [params.createdBy]
 * @param {() => Date} [params.now]
 * @param {Books} [params.books] accounts, partners and bookings, for a wallet booking in full
 * @param {boolean} [params.replace] replace the booking's Eigenbeleg (after a re-valuation):
 *   the new one names the old one's number, the old one stays stored, marked replaced
 * @returns {Promise<{ receipt: StoredRecord, number: string, replaced: StoredRecord | null }>}
 */
export async function createEigenbeleg({
	store,
	blobs,
	tx,
	account,
	input,
	issuer = '',
	createdBy = '',
	now = () => new Date(),
	books = {},
	replace = false
}) {
	if (!input.description.trim()) throw new Error(t('messages.eigenbeleg.needWhat'));
	if (input.reason.trim().length < 10) {
		throw new Error(t('messages.eigenbeleg.needWhy'));
	}
	const { all, current } = await checkEigenbeleg(store, tx, { replace });

	const created = now();
	const number = nextSelfNumber(all, String(tx.bookedOn).slice(0, 4));
	const doc = eigenbelegDocument({
		tx,
		account,
		input,
		number,
		issuer,
		createdBy,
		now: created,
		books,
		replaces: current ? String(current.selfNumber ?? '') : ''
	});
	const { bookingPdf } = await import('@le-space/eigenbeleg/booking-pdf');
	const bytes = await bookingPdf(doc, { issuerLogo: await issuerLogoOf(store) });

	return storeEigenbeleg({
		store,
		blobs,
		tx,
		bytes,
		number,
		replaced: current,
		selfReceipt: {
			counterparty: doc.counterparty,
			description: doc.description,
			reason: doc.reason,
			createdAt: doc.createdAt,
			createdBy: doc.createdBy,
			...replacesNote(current)
		}
	});
}

/**
 * Take an Eigenbeleg the paired invoicing app made (ucep/consumer.js) as the
 * booking's receipt: stored and linked like one made here, with its number
 * from the app's own range, and a note of which app and which document it was.
 *
 * @param {object} params
 * @param {import('../matching/engine.js').MatchingStore} params.store
 * @param {import('./blob-store.js').BlobStore} params.blobs
 * @param {Record<string, any>} params.tx
 * @param {{ counterparty: string, description: string, reason: string }} params.input
 * @param {{ number: string, documentId: string, bytes: Uint8Array, sha256: string }} params.made
 * @param {string} params.appPeerId
 * @param {() => Date} [params.now]
 * @param {boolean} [params.replace] replace the booking's Eigenbeleg, as createEigenbeleg does
 * @returns {Promise<{ receipt: StoredRecord, number: string, replaced: StoredRecord | null }>}
 */
export async function attachRemoteEigenbeleg({
	store,
	blobs,
	tx,
	input,
	made,
	appPeerId,
	now = () => new Date(),
	replace = false
}) {
	const { current } = await checkEigenbeleg(store, tx, { replace });
	return storeEigenbeleg({
		store,
		blobs,
		tx,
		bytes: made.bytes,
		number: made.number,
		replaced: current,
		selfReceipt: {
			...replacesNote(current),
			counterparty: input.counterparty.trim(),
			description: input.description.trim(),
			reason: input.reason.trim(),
			createdAt: now().toISOString(),
			createdBy: 'Rechnungs-App',
			madeBy: { peerId: appPeerId, documentId: made.documentId, sha256: made.sha256 }
		}
	});
}

/** Whether a receipt is the Eigenbeleg made for this booking. @param {Record<string, any>} r @param {Record<string, any>} tx */
const eigenbelegOf = (r, tx) => r.source === 'eigenbeleg' && r.sourceRef === `eigenbeleg:${tx.id}`;

/**
 * The booking's Eigenbeleg that is in force: made for it, linked to it, not
 * deleted, not set aside and not replaced. One that was set aside ("Aussortieren"),
 * unlinked or replaced stays stored (GoBD) but no longer stands for the booking,
 * so a new one may be made.
 *
 * @param {Record<string, any>[]} receipts
 * @param {Record<string, any>[]} matches
 * @param {Record<string, any>} tx
 * @returns {Record<string, any> | null}
 */
export function activeEigenbeleg(receipts, matches, tx) {
	const linked = new Set(
		matches.filter((m) => isActive(m) && m.transactionId === tx.id).map((m) => m.receiptId)
	);
	return (
		receipts.find(
			(r) =>
				eigenbelegOf(r, tx) &&
				!r.deleted &&
				r.status !== 'ignoriert' &&
				!r.setAside &&
				!r.replacedBy &&
				linked.has(r.id)
		) ?? null
	);
}

/**
 * Whether the booking's Eigenbeleg no longer says the booking's amount, e.g.
 * after the day's rate was taken again: its EUR amount against the booking's.
 *
 * @param {Record<string, any>} receipt
 * @param {Record<string, any>} tx
 */
export function eigenbelegOutdated(receipt, tx) {
	if (receipt.source !== 'eigenbeleg' || receipt.sourceRef !== `eigenbeleg:${tx.id}`) return false;
	if ((tx.currency ?? 'EUR') !== 'EUR' || (receipt.currency ?? 'EUR') !== 'EUR') return false;
	return Math.abs(Number(tx.amountCents ?? 0)) !== Math.abs(Number(receipt.amountCents ?? 0));
}

/** The error that the booking has an Eigenbeleg in force; `code` lets the form offer to replace it. */
export class EigenbelegExistsError extends Error {
	/** @param {Record<string, any>} existing */
	constructor(existing) {
		super(t('messages.eigenbeleg.exists', { number: existing.selfNumber }));
		this.name = 'EigenbelegExistsError';
		this.code = 'eigenbeleg-exists';
		this.number = String(existing.selfNumber ?? '');
		this.receiptId = String(existing.id);
	}
}

/**
 * Every receipt, and the booking's Eigenbeleg in force: an error when there is
 * one and it is not to be replaced, an error when one is to be replaced and
 * there is none.
 *
 * @param {import('../matching/engine.js').MatchingStore} store
 * @param {Record<string, any>} tx
 * @param {{ replace?: boolean }} [options]
 */
async function checkEigenbeleg(store, tx, { replace = false } = {}) {
	const all = await store.receipts.list({ includeDeleted: true });
	const matches = await store.matches.list({ where: (m) => m.transactionId === tx.id });
	const current = activeEigenbeleg(all, matches, tx);
	if (current && !replace) throw new EigenbelegExistsError(current);
	if (!current && replace) throw new Error(t('messages.eigenbeleg.nothingToReplace'));
	return { all, current };
}

/** What a new Eigenbeleg keeps of the one it replaces. @param {Record<string, any> | null} old */
const replacesNote = (old) =>
	old ? { replaces: { number: String(old.selfNumber ?? ''), receiptId: String(old.id) } } : {};

/**
 * Store an Eigenbeleg's PDF as a receipt and link it to its booking.
 *
 * @param {object} params
 * @param {import('../matching/engine.js').MatchingStore} params.store
 * @param {import('./blob-store.js').BlobStore} params.blobs
 * @param {Record<string, any>} params.tx
 * @param {Uint8Array} params.bytes
 * @param {string} params.number
 * @param {Record<string, any>} params.selfReceipt
 * @param {Record<string, any> | null} [params.replaced] the Eigenbeleg the new one replaces
 */
async function storeEigenbeleg({ store, blobs, tx, bytes, number, selfReceipt, replaced = null }) {
	const { record } = await importFile({
		receipts: store.receipts,
		blobs,
		bytes,
		fileName: `${number}.pdf`,
		source: 'eigenbeleg',
		sourceRef: `eigenbeleg:${tx.id}`,
		fields: {
			confirmedByUser: true,
			vendor: 'Eigenbeleg',
			documentDate: String(tx.bookedOn),
			amountCents: Math.abs(Number(tx.amountCents ?? 0)),
			currency: 'EUR',
			selfNumber: number,
			selfReceipt
		}
	});
	if (!record) throw new Error(t('messages.eigenbeleg.saveFailed'));

	/** @type {StoredRecord | null} */
	let old = null;
	if (replaced) {
		// The old one stays stored (GoBD): out of the matching and the export,
		// marked replaced, with the number that replaces it; its link is undone.
		for (const m of await store.matches.list({ where: (m) => m.receiptId === replaced.id })) {
			if (isActive(m)) await store.matches.put({ ...m, state: 'rejected' });
		}
		const at = new Date().toISOString();
		const fresh = (await store.receipts.get(replaced.id)) ?? replaced;
		old = await store.receipts.put({
			...fresh,
			status: 'ignoriert',
			replacedBy: { number, receiptId: record.id, at },
			setAside: { reason: 'replaced', of: record.id, at }
		});
		await syncLinks(store);
	}

	await confirmMatch(
		store,
		{ receiptId: record.id, transactionId: tx.id, score: null, reasons: ['manual', 'eigenbeleg'] },
		{ log: false }
	);
	await recordEvent(store.events, 'decision', {
		action: replaced ? 'eigenbeleg-replace' : 'eigenbeleg',
		receiptId: record.id,
		transactionId: tx.id,
		number,
		...(replaced ? { replaces: String(replaced.selfNumber ?? ''), replacedId: replaced.id } : {})
	});
	return { receipt: (await store.receipts.get(record.id)) ?? record, number, replaced: old };
}
