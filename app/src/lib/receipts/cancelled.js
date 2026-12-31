// A cancelled invoice of ours and its cancellation document (Storno), as a
// pair that cancels out (#1319). Both are issued documents: both are kept and
// go to the bookkeeping, and neither is still to be paid.
//
// Which Storno belongs to which invoice: the invoicing app's word where it
// names the cancelled document (`cancels`), else only one unambiguous match
// among the documents it listed. Two that fit are not guessed between.
//
// The sync (ucep/issued.js) keeps on each receipt which one it belongs to:
//   cancellation  { role: 'invoice' | 'storno', with: receipt id | null,
//                   number: the other document's number | null, why? }
// Whether the pair is settled is not kept but told from the links each time:
// a payment linked later, or unlinked, changes it. Pure.

/** @typedef {Record<string, any>} Rec */

/**
 * Why a cancelled invoice (or a Storno) has no partner: `none` – no Storno
 * fits; `ambiguous` – several do; `amount` – the app names one that does not
 * take back the whole amount; `pending` – its receipt is not here yet.
 *
 * @typedef {'none' | 'ambiguous' | 'amount' | 'pending'} Unpaired
 */

/**
 * @typedef {object} Cancellation of a listed document
 * @property {'invoice' | 'storno'} role
 * @property {string | null} with the other document's id
 * @property {string | null} number the other document's number
 * @property {Unpaired} [why]
 */

/** A decimal string as sign and digits, "-119.00" → { negative, digits: "119" }; null for none, or zero. @param {unknown} value */
function decimal(value) {
	const m = /^(-?)0*(\d+)(?:\.(\d+))?$/.exec(String(value ?? '').trim());
	if (!m) return null;
	const fraction = (m[3] ?? '').replace(/0+$/, '');
	const digits = fraction ? `${m[2]}.${fraction}` : m[2];
	return digits === '0' ? null : { negative: m[1] === '-', digits };
}

/** Whether a Storno takes back exactly what the invoice asked for. @param {Rec} inv @param {Rec} storno */
function cancelsOut(inv, storno) {
	const a = decimal(inv.total?.value);
	const b = decimal(storno.total?.value);
	return (
		a !== null &&
		b !== null &&
		!a.negative &&
		b.negative &&
		a.digits === b.digits &&
		String(inv.total?.currency ?? 'EUR') === String(storno.total?.currency ?? 'EUR')
	);
}

const nameOf = (/** @type {Rec} */ inv) =>
	String(inv.customer?.name ?? '')
		.trim()
		.replace(/\s+/g, ' ')
		.toLowerCase();

/** An older app does not say it: same customer, whole amount, not dated before the invoice. @param {Rec} inv @param {Rec} storno */
const fits = (inv, storno) =>
	nameOf(inv) !== '' &&
	nameOf(inv) === nameOf(storno) &&
	cancelsOut(inv, storno) &&
	String(storno.issuedOn) >= String(inv.issuedOn);

/**
 * The cancelled invoices and their Stornos among the documents the app
 * listed – all of them, or a second candidate would be missed.
 *
 * @param {Rec[]} documents as `list-issued` gives them
 * @returns {Map<string, Cancellation>} by document id
 */
export function cancellationsOf(documents) {
	/** @type {Map<string, Cancellation>} */
	const out = new Map();
	const cancelled = documents.filter(
		(d) => d.state === 'cancelled' && !decimal(d.total?.value)?.negative
	);
	const stornos = documents.filter(
		(d) => d.state === 'issued' && decimal(d.total?.value)?.negative === true
	);
	/** @param {Rec} inv @param {Rec} storno @param {Unpaired} [why] */
	const pair = (inv, storno, why) => {
		const rest = why ? { why } : {};
		out.set(inv.documentId, {
			role: 'invoice',
			with: why ? null : storno.documentId,
			number: String(storno.number),
			...rest
		});
		out.set(storno.documentId, {
			role: 'storno',
			with: why ? null : inv.documentId,
			number: String(inv.number),
			...rest
		});
	};

	// The app's own word first.
	for (const storno of stornos) {
		const named = storno.cancels;
		if (!named) continue;
		const inv = cancelled.find((d) =>
			named.documentId ? d.documentId === named.documentId : d.number === named.number
		);
		if (inv && !out.has(inv.documentId))
			pair(inv, storno, cancelsOut(inv, storno) ? undefined : 'amount');
	}

	// What it did not say: only one candidate on each side.
	const openInvoices = cancelled.filter((d) => !out.has(d.documentId));
	const openStornos = stornos.filter((d) => !out.has(d.documentId) && !d.cancels);
	for (const inv of openInvoices) {
		const candidates = openStornos.filter((s) => fits(inv, s));
		const only = candidates.length === 1 ? candidates[0] : null;
		if (only && openInvoices.filter((i) => fits(i, only)).length === 1) {
			pair(inv, only);
			continue;
		}
		const why = candidates.length ? 'ambiguous' : 'none';
		out.set(inv.documentId, { role: 'invoice', with: null, number: null, why });
		for (const s of candidates)
			out.set(s.documentId, { role: 'storno', with: null, number: null, why: 'ambiguous' });
	}
	return out;
}

/**
 * How a receipt stands as a cancelled invoice or a Storno:
 *   settled   the two cancel out and no payment is linked to either
 *   paid      a payment is linked to the invoice, none to the Storno: money
 *             was received and may need refunding
 *   refunded  both are linked: received and paid back
 *   open      no partner, or only the Storno is linked
 *
 * @typedef {object} CancellationView
 * @property {'invoice' | 'storno'} role
 * @property {'settled' | 'paid' | 'refunded' | 'open'} state
 * @property {Rec | null} partner the other receipt
 * @property {string | null} number the other document's number
 * @property {Unpaired | null} why no partner, and why
 */

/**
 * @typedef {object} CancellationContext
 * @property {Map<string, Rec>} byId the receipts
 * @property {(receiptId: string) => boolean} isLinked an active link to a payment
 */

/**
 * @param {Rec | null | undefined} receipt
 * @param {CancellationContext} context
 * @returns {CancellationView | null} null: neither a cancelled invoice nor a Storno
 */
export function cancellationOf(receipt, { byId, isLinked }) {
	const c = receipt?.cancellation;
	if (!receipt || !c || receipt.deleted) return null;
	const found = c.with ? byId.get(String(c.with)) : null;
	// Both must say so: a partner deleted, or paired elsewhere since, is none.
	const partner = found && !found.deleted && found.cancellation?.with === receipt.id ? found : null;
	const role = c.role === 'storno' ? 'storno' : 'invoice';
	const invoice = role === 'invoice' ? receipt : partner;
	const storno = role === 'storno' ? receipt : partner;
	const paid = Boolean(invoice && isLinked(invoice.id));
	const back = Boolean(storno && isLinked(storno.id));
	return {
		role,
		state: paid ? (back ? 'refunded' : 'paid') : partner && !back ? 'settled' : 'open',
		partner,
		number: partner?.invoiceNumber ?? c.number ?? null,
		why: partner ? null : (c.why ?? 'pending')
	};
}

/**
 * The receipts that cancel out, each with its partner: not to be paid, not to
 * be matched, no open item.
 *
 * @template {Rec} R
 * @param {R[]} receipts
 * @param {(receiptId: string) => boolean} isLinked
 * @returns {Map<string, R>} receipt id → its partner
 */
export function settledPairs(receipts, isLinked) {
	/** @type {Map<string, R>} */
	const out = new Map();
	const marked = receipts.filter((r) => r.cancellation?.with && !r.deleted);
	if (!marked.length) return out;
	const byId = new Map(marked.map((r) => [String(r.id), r]));
	for (const r of marked) {
		const view = cancellationOf(r, { byId, isLinked });
		if (view?.state === 'settled') out.set(String(r.id), /** @type {R} */ (view.partner));
	}
	return out;
}
