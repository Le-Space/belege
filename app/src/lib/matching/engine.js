// "Abgleich": receipts against transactions, into the sealed `matches` and
// `questions` collections. Runs after a sync, after a receipt was read, and
// on demand.
//
// Idempotent: a second run over the same records writes nothing. It never
// overrides a person: a confirmed match stays, a rejected pair is never
// proposed again, an answered question stays answered (unless it was
// answered "none of these" and a new candidate turned up). An automatic
// match stays as it is, too; only "Zuordnung lösen" ends it.
//
// Records:
//   matches    transactionId, receiptId, score, reasons, state 'auto' |
//              'confirmed' | 'rejected'
//   questions  kind 'unsure-match' | 'missing-receipt' | 'unknown-sender' |
//              'transfer-candidates' (several counter-bookings fit: which?) |
//              'transfer-unpaired' (an own transfer whose other side is not in
//              the books, #29), receiptId?, transactionId?, candidates, state 'open' |
//              'answered', answer
// and it keeps `transactions.receiptId` and `receipts.status` in step with
// the active matches.

import { privateKind } from './private-kind.js';
import { scamContext, scamSigns } from '../receipts/scam.js';
import { recordEvent } from '../activity/events.js';
import { settledPairs } from '../receipts/cancelled.js';
import { needsConfirmation } from '../receipts/import.js';
import { getSetting } from '../store/settings.js';
import {
	classifyTransaction,
	cleanMatchingSettings,
	DEFAULT_GRACE_DAYS,
	transferQuestionOf
} from './classify.js';
import { buildMatchingContext } from './context.js';
import { forgetSelfReceiptPartners } from './partners.js';
import { graceWait, localDay } from './grace.js';
import { assign, receiptFacts, txFacts } from './score.js';
import { cryptoEvidence } from './view.js';
import { walletChain } from '../wallets/chains.js';
import { settlement } from './instalments.js';
import { swapValuations } from '../wallets/swap-value.js';

/** @typedef {import('../store/repository.js').Collection} Collection */
/** @typedef {import('../store/repository.js').StoredRecord} StoredRecord */
/**
 * @typedef {{ transactions: Collection, receipts: Collection, matches: Collection, questions: Collection, settings: Collection, accounts: Collection, events?: Collection, partners?: Collection }} MatchingStore
 */

/**
 * @typedef {object} MatchingResult
 * @property {number} sure pairs matched automatically in this run
 * @property {number} open questions open after the run
 * @property {number} created questions this run asked (new or asked again)
 * @property {number} resolved questions that settled themselves
 * @property {number} classified bookings that need no receipt (a rule, a fee, an own transfer, a loan, a person's "Kein Beleg nötig")
 * @property {number} waiting bookings without a receipt still inside the grace period
 * @property {number} writes records written
 */

/**
 * @typedef {'read' | 'score' | 'write' | 'done'} MatchingStep
 * @typedef {{ step: MatchingStep, receipts?: number, transactions?: number }} MatchingProgress
 */

export const ACTIVE = new Set(['auto', 'confirmed']);

/** @param {{ state?: string, deleted?: boolean }} m */
export const isActive = (m) => !m.deleted && ACTIVE.has(String(m.state));

/** @param {string} receiptId @param {string} transactionId */
export const pairKey = (receiptId, transactionId) => `${receiptId}|${transactionId}`;

/** What is asked about one booking, and waits for the grace days (grace.js). */
const BOOKING_ASKS = new Set(['missing-receipt', 'transfer-unpaired', 'transfer-candidates']);

/** @param {Record<string, any>} q kind, receiptId, transactionId */
export const questionKey = (q) => `${q.kind}:${q.receiptId ?? ''}:${q.transactionId ?? ''}`;

/**
 * Whether a receipt takes part in matching: read, not waiting for a yes, not
 * ignored, with an amount.
 *
 * @param {Record<string, any>} r
 */
export function matchable(r) {
	return (
		!r.deleted &&
		Boolean(r.extraction) &&
		!needsConfirmation(r) &&
		r.status !== 'ignoriert' &&
		r.status !== 'rückfrage'
	);
}

/** Same JSON, same value (for "did anything change"). */
const same = (/** @type {unknown} */ a, /** @type {unknown} */ b) =>
	JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Bring `transactions.receiptId` and `receipts.status` in step with the
 * active matches. Writes only what differs.
 *
 * @param {MatchingStore} store
 * @returns {Promise<number>} records written
 */
export async function syncLinks(store) {
	const [txs, receipts, matches] = await Promise.all([
		store.transactions.list(),
		store.receipts.list(),
		store.matches.list()
	]);
	const active = matches.filter(isActive).sort((a, b) => (a.id < b.id ? -1 : 1));
	/** @type {Map<string, string>} */
	const receiptOf = new Map();
	const matchedReceipts = new Set();
	for (const m of active) {
		if (!receiptOf.has(m.transactionId)) receiptOf.set(m.transactionId, m.receiptId);
		matchedReceipts.add(m.receiptId);
	}
	let writes = 0;
	for (const tx of txs) {
		const want = receiptOf.get(tx.id) ?? null;
		if ((tx.receiptId ?? null) !== want) {
			await store.transactions.put({ ...tx, receiptId: want });
			writes++;
		}
	}
	for (const r of receipts) {
		const want = matchedReceipts.has(r.id)
			? 'zugeordnet'
			: r.status === 'zugeordnet'
				? r.extraction
					? 'ausgelesen'
					: 'neu'
				: r.status;
		if (r.status !== want) {
			await store.receipts.put({ ...r, status: want });
			writes++;
		}
	}
	return writes;
}

/**
 * @param {object} params
 * @param {MatchingStore} params.store
 * @param {Date} [params.now] "today", for the grace period
 * @param {'manual' | 'auto'} [params.trigger] a manual run is always logged; an automatic one only when it changed something
 * @param {(p: MatchingProgress) => void} [params.onProgress]
 * @returns {Promise<MatchingResult>}
 */
export async function runMatching({
	store,
	now = new Date(),
	trigger = 'auto',
	onProgress = () => {}
}) {
	onProgress({ step: 'read' });
	// What links to self-made receipts taught by mistake goes first (partners.js).
	if (store.partners) await forgetSelfReceiptPartners(store.partners);
	const [allTxs, allReceipts, matches, questions, accounts, settings, partners, aleph, loans] =
		await Promise.all([
			store.transactions.list({ includeDeleted: true }),
			store.receipts.list({ includeDeleted: true }),
			store.matches.list(),
			store.questions.list(),
			store.accounts.list(),
			getSetting(store.settings, 'matching'),
			store.partners ? store.partners.list() : [],
			getSetting(store.settings, 'aleph'),
			getSetting(store.settings, 'loans')
		]);
	const txs = allTxs.filter((t) => !t.deleted);
	let writes = 0;
	// A linked swap is valued from one side, the other leg's rate derived (#1115).
	{
		const clean = cleanMatchingSettings(settings);
		const at = new Map(txs.map((t, i) => [String(t.id), i]));
		for (const { id, fields } of swapValuations(txs, clean.ownSwaps, clean.swapValueFrom)) {
			const i = at.get(id);
			if (i === undefined) continue;
			txs[i] = await store.transactions.put({ ...txs[i], ...fields });
			writes++;
		}
	}
	const receipts = allReceipts.filter((r) => !r.deleted);
	// What is known to be gone – as opposed to not here yet: with device sync a
	// match can arrive before its receipt or booking (issue: links that vanish).
	const deletedTx = new Set(allTxs.filter((t) => t.deleted).map((t) => t.id));
	const deletedReceipt = new Set(allReceipts.filter((r) => r.deleted).map((r) => r.id));
	const ctx = await buildMatchingContext({
		accounts,
		transactions: txs,
		settings,
		partners,
		alephPurchases: Array.isArray(aleph?.purchases) ? aleph.purchases : [],
		loans
	});
	const today = localDay(now);
	const graceDays = ctx.graceDays ?? DEFAULT_GRACE_DAYS;

	const txById = new Map(txs.map((t) => [t.id, t]));
	const receiptById = new Map(receipts.map((r) => [r.id, r]));

	// Matches whose receipt or booking was deleted go too. One whose receipt or
	// booking is merely not here yet (another device's, still syncing) stays as
	// it is: deleting it here would delete it on every device.
	const live = [];
	for (const m of matches) {
		const gone = deletedTx.has(m.transactionId) || deletedReceipt.has(m.receiptId);
		if (gone) {
			if (isActive(m)) {
				await store.matches.softDelete(m.id);
				writes++;
			}
			continue;
		}
		live.push(m);
	}
	// Two devices may link the same pair before they see each other's link
	// (each runs the engine on its own, #473). Once both links are here, one
	// stays – a confirmed one before an automatic one, then the oldest id – and
	// the others go; every device picks the same, so they agree.
	/** @type {Map<string, any[]>} */
	const byPair = new Map();
	for (const m of live.filter(isActive)) {
		const key = pairKey(m.receiptId, m.transactionId);
		byPair.set(key, [...(byPair.get(key) ?? []), m]);
	}
	/** @type {Set<string>} */
	const twice = new Set();
	for (const same of byPair.values()) {
		if (same.length < 2) continue;
		same.sort(
			(a, b) =>
				(a.state === 'confirmed' ? 0 : 1) - (b.state === 'confirmed' ? 0 : 1) ||
				(a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
		);
		for (const extra of same.slice(1)) {
			await store.matches.softDelete(extra.id);
			twice.add(extra.id);
			writes++;
		}
	}
	const active = live.filter((m) => isActive(m) && !twice.has(m.id));
	const rejected = new Set(
		live.filter((m) => m.state === 'rejected').map((m) => pairKey(m.receiptId, m.transactionId))
	);
	const matchedTx = new Set(active.map((m) => m.transactionId));
	const matchedReceipt = new Set(active.map((m) => m.receiptId));

	let classified = 0;
	// What looks like an own transfer, though no rule could pair it (#29): two
	// counter-bookings fit, or the other side is not in the books.
	/** @type {Map<string, NonNullable<ReturnType<typeof transferQuestionOf>>>} */
	const transferAsk = new Map();
	const openTx = txs.filter((t) => {
		if (t.noReceipt || privateKind(t) || classifyTransaction(t, ctx)) {
			if (!t.receiptId) classified++;
			return false;
		}
		if (matchedTx.has(t.id)) return false;
		const ask = transferQuestionOf(t, ctx);
		if (ask) transferAsk.set(t.id, ask);
		// Which counter-booking it is comes first: a receipt is no answer to that.
		return ask?.kind !== 'transfer-candidates';
	});
	// What a linked receipt still has open (instalments.js, issue #258): an
	// invoice paid in part stays in play for its next instalment.
	/** @type {Map<string, number>} receipt id → cents paid so far */
	const paid = new Map();
	for (const r of receipts) {
		if (!matchedReceipt.has(r.id)) continue;
		const s = settlement(r, active, txById);
		if (s.state === 'partial') paid.set(r.id, s.paidCents);
	}
	// A prepaid vendor's statements are covered by its account (vendor-account.js).
	// A cancelled invoice and its Storno cancel out (#1319): neither awaits a payment.
	const cancelled = settledPairs(receipts, (id) => matchedReceipt.has(id));
	const openReceipts = receipts.filter(
		(r) =>
			matchable(r) &&
			(!matchedReceipt.has(r.id) || paid.has(r.id)) &&
			!cancelled.has(r.id) &&
			!ctx.prepaidReceipt?.(r)
	);
	const receiptFactsList = openReceipts
		.map((r) => receiptFacts(r, ctx, paid.get(r.id) ?? 0))
		.filter((f) => f !== null);
	onProgress({ step: 'score', receipts: receiptFactsList.length, transactions: openTx.length });

	const result = assign({
		receipts: /** @type {import('./score.js').ReceiptFacts[]} */ (receiptFactsList),
		transactions: openTx.map((t) => txFacts(t, ctx)),
		excluded: (r, t) => {
			if (rejected.has(pairKey(r, t))) return true;
			// A crypto payment pairs only with a receipt that names its hash,
			// address or quantity (view.js cryptoEvidence): a close euro amount is no sign.
			const tx = txById.get(t);
			const receipt = receiptById.get(r);
			return Boolean(tx && receipt && walletChain(tx.source) && !cryptoEvidence(tx, receipt));
		}
	});

	onProgress({ step: 'write' });
	// A receipt that looks like a scam is not linked on points alone
	// (receipts/scam.js): its sure pair becomes a question for a person.
	const scam = scamContext({ partners, transactions: txs, accounts });
	const sure = [];
	for (const s of result.sure) {
		const r = receiptById.get(s.receiptId);
		if (r && scamSigns(r, scam).suspicious) {
			result.unsure.push({
				receiptId: s.receiptId,
				candidates: [{ transactionId: s.transactionId, score: s.score, reasons: s.reasons }]
			});
		} else sure.push(s);
	}
	for (const s of sure) {
		await store.matches.put({
			transactionId: s.transactionId,
			receiptId: s.receiptId,
			score: s.score,
			reasons: s.reasons,
			state: 'auto'
		});
		writes++;
	}

	// The questions this state of the books asks.
	const reminders = new Set(
		receiptFactsList.filter((f) => f?.reminder).map((f) => /** @type {any} */ (f).id)
	);
	/** @type {Map<string, { kind: string, receiptId: string | null, transactionId: string | null, candidates: any[], sign?: string, company?: string }>} */
	const wanted = new Map();
	const offered = new Set();
	for (const u of result.unsure) {
		if (reminders.has(u.receiptId)) continue;
		const q = {
			kind: 'unsure-match',
			receiptId: u.receiptId,
			transactionId: null,
			candidates: u.candidates
		};
		wanted.set(questionKey(q), q);
		for (const c of u.candidates) offered.add(c.transactionId);
	}
	// Bookings still inside the grace period: no question yet, and an open one
	// (asked before the grace was raised) is left as it is.
	const waiting = new Set();
	for (const u of result.unmatched) {
		const t = txById.get(u.transactionId);
		if (t && graceWait(t, graceDays, today) !== null) waiting.add(u.transactionId);
	}
	for (const [id, ask] of transferAsk) {
		const t = txById.get(id);
		if (ask.kind !== 'transfer-candidates' || !t) continue;
		if (graceWait(t, graceDays, today) !== null) {
			waiting.add(id);
			continue;
		}
		const q = {
			kind: 'transfer-candidates',
			receiptId: null,
			transactionId: id,
			candidates: ask.candidates.map((o) => ({ transactionId: String(o.id) }))
		};
		wanted.set(questionKey(q), q);
	}
	for (const u of result.unmatched) {
		if (offered.has(u.transactionId) || waiting.has(u.transactionId)) continue;
		const candidates = u.candidates.filter((c) => !reminders.has(c.receiptId));
		// "Umbuchung vermutet – Gegenkonto nicht importiert" (#29): with the
		// receipts that come close, as for a missing receipt, and what says transfer.
		const ask = transferAsk.get(u.transactionId);
		const q =
			ask?.kind === 'transfer-unpaired'
				? {
						kind: 'transfer-unpaired',
						receiptId: null,
						transactionId: u.transactionId,
						candidates,
						sign: ask.sign,
						...(ask.company ? { company: ask.company } : {})
					}
				: {
						kind: 'missing-receipt',
						receiptId: null,
						transactionId: u.transactionId,
						candidates
					};
		wanted.set(questionKey(q), q);
	}
	for (const r of receipts) {
		if (r.status === 'rückfrage' && needsConfirmation(r)) {
			const q = { kind: 'unknown-sender', receiptId: r.id, transactionId: null, candidates: [] };
			wanted.set(questionKey(q), q);
		}
	}

	/** @type {Map<string, StoredRecord>} */
	const existing = new Map();
	for (const q of questions) existing.set(questionKey(q), q);

	let resolved = 0;
	let created = 0;
	for (const [key, q] of wanted) {
		const found = existing.get(key);
		if (!found) {
			await store.questions.put({ ...q, state: 'open', answer: null });
			writes++;
			created++;
		} else if (found.state === 'open') {
			if (!same(found.candidates, q.candidates)) {
				await store.questions.put({ ...found, candidates: q.candidates });
				writes++;
			}
		} else if (found.answer?.choice === 'none' && q.candidates.length > 0) {
			// Rejected candidates are never offered again: these are new ones.
			await store.questions.put({
				...found,
				state: 'open',
				answer: null,
				candidates: q.candidates
			});
			writes++;
			created++;
		}
	}
	for (const [key, found] of existing) {
		const keep =
			BOOKING_ASKS.has(found.kind) &&
			found.transactionId &&
			waiting.has(found.transactionId) &&
			!offered.has(found.transactionId);
		if (found.state === 'open' && !wanted.has(key) && !keep) {
			await store.questions.put({
				...found,
				state: 'answered',
				answer: { choice: 'auto', by: 'engine' }
			});
			writes++;
			resolved++;
		}
	}

	writes += await syncLinks(store);
	const open = (await store.questions.list({ where: (q) => q.state === 'open' })).length;
	/** @type {MatchingResult} */
	const summary = {
		sure: sure.length,
		open,
		created,
		resolved,
		classified,
		waiting: waiting.size,
		writes
	};
	// Every run is logged when a person started it; the automatic ones (after
	// each sync, fetch and read) only when they changed something.
	if (trigger === 'manual' || writes > 0) {
		await recordEvent(store.events, 'matching', {
			trigger,
			sure: summary.sure,
			open: summary.open,
			created,
			resolved,
			classified,
			waiting: summary.waiting,
			writes,
			// Which pairs were taken, for the links on the Verlauf page.
			pairs: sure.slice(0, 50).map((p) => ({
				receiptId: p.receiptId,
				transactionId: p.transactionId,
				score: p.score
			}))
		});
	}
	onProgress({ step: 'done' });
	return summary;
}
