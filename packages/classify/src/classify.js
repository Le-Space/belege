// SPDX-License-Identifier: AGPL-3.0-or-later
// What a blockchain movement is for the books (Le-Space/eigenbeleg-agent#116):
// an Eigenbeleg only where value was consumed and nobody invoices. Network
// fees are like a bank's fees and rewards like interest; own transfers, swaps
// and refundable deposits are no expense. The account statement (Kontoauszug)
// documents all of these, as a bank statement documents a bank's fees.
//
// For an outgoing payment on an EVM chain or NEAR, the contract heuristic
// excludes step by step:
//   1. the recipient is an own address → own transfer;
//   2. something comes back in the same transaction: another asset → a swap,
//      wrap or deposit; the same asset from the recipient → a refund, netted;
//   3. the recipient is a known router, wrap, bridge or payment contract
//      (known-contracts/) → swap or transfer; a known service → consumption;
//   4. a later refund from the recipient in the same asset → netted;
//   5. the recipient holds no code → a payment to a person or a company, who
//      may invoice → statement only;
//   6. what remains – value that went to a contract for good and brought
//      nothing back – is a candidate for consumption → Eigenbeleg.
// Never certain (a contract may belong to a company that invoices): every
// verdict carries its step and its reason, for the CSV, so a person can drop
// a line. Pure: whether an address holds code is handed in (code.js).

import { normalize, sum } from '@le-space/ledger/decimal';
import { addressKey, knownContract } from './known-contracts.js';

/**
 * @typedef {'kind' | 'incoming' | 'failed' | 'own' | 'exchange' | 'refund' | 'known' | 'refunded' | 'no-contract' | 'unchecked' | 'contract'} Step
 *   kind: the entry's kind is documented by the statement (fee, reward, stake, storage, escrow, swap, …) or
 *   by the usage statement (usage); incoming: received; failed: nothing paid; own: step 1; exchange: step 2,
 *   another asset came back; refund: the same asset came back in the same transaction (the incoming side,
 *   or a payment wholly refunded); known: step 3; refunded: step 4, wholly; no-contract: step 5;
 *   unchecked: not known whether the recipient holds code; contract: step 6, or a known service
 */

/**
 * @typedef {object} Verdict
 * @property {boolean} eigenbeleg a candidate for consumption: on an Eigenbeleg unless the person drops it
 * @property {Step} step what decided it
 * @property {{ de: string, en: string }} reason for the CSV and the document, German and English
 * @property {import('./known-contracts.js').KnownContract} [contract] the known contract, at step 3
 * @property {string} [net] what stayed with the recipient after a refund (signed, negative), where one came back
 */

/** @param {string} de @param {string} en */
const say = (de, en) => Object.freeze({ de, en });

const BY_STATEMENT = ' – belegt durch den Kontoauszug';
const BY_STATEMENT_EN = ' – documented by the account statement';

/** The kinds the statement documents, whatever the counterparty (#116's table). */
const KIND_REASONS = Object.freeze({
	fee: say('Netzwerkgebühr' + BY_STATEMENT, 'network fee' + BY_STATEMENT_EN),
	storage: say(
		'Speicherhinterlegung (erstattbar)' + BY_STATEMENT,
		'storage deposit (refundable)' + BY_STATEMENT_EN
	),
	swap: say('Tausch' + BY_STATEMENT, 'swap' + BY_STATEMENT_EN),
	escrow: say(
		'Hinterlegung (Escrow, Vorauszahlung)' + BY_STATEMENT,
		'deposit (escrow, prepayment)' + BY_STATEMENT_EN
	),
	stake: say('Staking, keine Ausgabe' + BY_STATEMENT, 'staking, no expense' + BY_STATEMENT_EN),
	unstake: say(
		'Unstaking, keine Ausgabe' + BY_STATEMENT,
		'unstaking, no expense' + BY_STATEMENT_EN
	),
	reward: say(
		'Staking-Ertrag (wie Zinsen)' + BY_STATEMENT,
		'staking reward (like interest)' + BY_STATEMENT_EN
	),
	ibc: say(
		'Übertragung in eine andere Chain (IBC)' + BY_STATEMENT,
		'transfer to another chain (IBC)' + BY_STATEMENT_EN
	),
	usage: say(
		'Verbrauch aus Guthaben – steht im Verbrauchsauszug',
		'usage from a balance – on the usage statement'
	)
});

/** A reward on a chain that is mined (a coinbase): mining, not staking. */
const MINING_REWARD = say(
	'Mining-Ertrag (wie Zinsen)' + BY_STATEMENT,
	'mining reward (like interest)' + BY_STATEMENT_EN
);
const MINED = new Set(['bitcoin', 'doichain']);

const REASONS = Object.freeze({
	incoming: say('Eingang, keine Zahlung' + BY_STATEMENT, 'incoming, no payment' + BY_STATEMENT_EN),
	failed: say(
		'fehlgeschlagen, nichts gezahlt' + BY_STATEMENT,
		'failed, nothing paid' + BY_STATEMENT_EN
	),
	own: say(
		'Umbuchung zwischen eigenen Adressen' + BY_STATEMENT,
		'transfer between own addresses' + BY_STATEMENT_EN
	),
	exchange: say(
		'in derselben Transaktion kam ein anderer Wert zurück: Tausch, Wrap oder Einlage' +
			BY_STATEMENT,
		'another asset came back in the same transaction: a swap, wrap or deposit' + BY_STATEMENT_EN
	),
	refundIn: say(
		'Erstattung in derselben Transaktion, mit der Zahlung verrechnet',
		'refund in the same transaction, netted with the payment'
	),
	refundedHere: say(
		'in derselben Transaktion ganz erstattet' + BY_STATEMENT,
		'wholly refunded in the same transaction' + BY_STATEMENT_EN
	),
	refunded: say(
		'später vom selben Empfänger ganz erstattet' + BY_STATEMENT,
		'wholly refunded later by the same recipient' + BY_STATEMENT_EN
	),
	noContract: say(
		'Zahlung an ein Konto ohne Vertrag (eine Person oder Firma, die Rechnungen stellen kann): Fremdbeleg anfordern' +
			BY_STATEMENT,
		'payment to an account without a contract (a person or a company, who may invoice): ask for their receipt' +
			BY_STATEMENT_EN
	),
	unchecked: say(
		'nicht geprüft, ob der Empfänger ein Vertrag ist: Fremdbeleg anfordern oder bewusst einbeziehen',
		'not checked whether the recipient is a contract: ask for its receipt or include it on purpose'
	),
	contract: say(
		'Verbrauch vermutet: Wert ging an einen Vertrag, nichts kam zurück – niemand stellt eine Rechnung',
		'consumption assumed: value went to a contract and nothing came back – nobody invoices'
	)
});

/** @param {import('./known-contracts.js').KnownContract} c */
function knownReason(c) {
	switch (c.kind) {
		case 'swap':
			return say(
				`Tausch über ${c.name}` + BY_STATEMENT,
				`swap through ${c.name}` + BY_STATEMENT_EN
			);
		case 'wrap':
			return say(
				`Wrap (${c.name}): derselbe Wert in anderer Form` + BY_STATEMENT,
				`wrap (${c.name}): the same value in another form` + BY_STATEMENT_EN
			);
		case 'bridge':
			return say(
				`Brücke in eine andere Chain (${c.name}): Umbuchung` + BY_STATEMENT,
				`bridge to another chain (${c.name}): own transfer` + BY_STATEMENT_EN
			);
		case 'payment-account':
			return say(
				`Einzahlung ins eigene Guthaben bei ${c.name} (Vorauszahlung)` + BY_STATEMENT,
				`deposit into the own balance at ${c.name} (prepayment)` + BY_STATEMENT_EN
			);
		default:
			return say(
				`Verbrauch: Zahlung an ${c.name} für eine Leistung – niemand stellt eine Rechnung`,
				`consumption: payment to ${c.name} for a service – nobody invoices`
			);
	}
}

/** @param {{ de: string, en: string }} r @param {string} net @param {string} asset */
const withNet = (r, net, asset) =>
	say(
		`${r.de} (nach Erstattung ${net.replace(/^-/, '').replace('.', ',')} ${asset})`,
		`${r.en} (after a refund, ${net.replace(/^-/, '')} ${asset})`
	);

/**
 * @typedef {object} ClassifyContext
 * @property {Iterable<string>} [own] the own addresses (all accounts of the books or the request)
 * @property {Record<string, boolean>} [contracts] by address (as `contractsToCheck` gives them): whether it holds
 *   code. An address not in it is unchecked
 * @property {string} [network] `mainnet` (the default): the known contracts are mainnet's
 */

/** The kinds the contract heuristic looks at: a payment that may have bought something. */
const PAYMENT_KINDS = new Set(['transfer', 'call']);

/**
 * @typedef {Pick<import('@le-space/ledger').LedgerEntry, 'id' | 'chain' | 'account' | 'hash' | 'time' | 'type' | 'kind' | 'asset' | 'contract' | 'amount' | 'counterparty' | 'success'> & { network?: string }} Entry
 */

/** @param {Entry} e */
const assetKey = (e) => `${e.contract || e.asset}`;

/** @param {Entry} e */
const isPayment = (e) => e.type === 'sent' && e.success && PAYMENT_KINDS.has(e.kind);

/**
 * The recipients whose code the heuristic needs (step 5): the counterparties of outgoing payments
 * that are not own, not known, and brought nothing back in the same transaction. Each once.
 *
 * @param {Entry[]} entries
 * @param {ClassifyContext} [ctx]
 * @returns {string[]}
 */
export function contractsToCheck(entries, ctx = {}) {
	const verdicts = classifyEntries(entries, { ...ctx, contracts: {} });
	return [
		...new Set(
			entries
				.filter((e) => verdicts.get(e.id)?.step === 'unchecked')
				.map((e) => String(e.counterparty))
		)
	];
}

/**
 * A verdict for every entry, by its id.
 *
 * @param {Entry[]} entries one or more accounts' entries of a period (a refund is looked for among them)
 * @param {ClassifyContext} [ctx]
 * @returns {Map<string, Verdict>}
 */
export function classifyEntries(entries, { own = [], contracts = {}, network = 'mainnet' } = {}) {
	/** @type {Map<string, Verdict>} */
	const out = new Map();
	const ownKeys = new Set();
	for (const a of own)
		for (const c of new Set(entries.map((e) => e.chain))) ownKeys.add(`${c}|${addressKey(c, a)}`);
	for (const e of entries) ownKeys.add(`${e.chain}|${addressKey(e.chain, e.account)}`);
	const isOwn = (/** @type {Entry} */ e) =>
		ownKeys.has(`${e.chain}|${addressKey(e.chain, e.counterparty)}`);
	const checked = new Map(Object.entries(contracts).map(([a, v]) => [a.toLowerCase(), v]));
	/** @type {Map<string, Entry[]>} */
	const byTx = new Map();
	for (const e of entries) {
		const k = `${e.chain}|${e.account}|${e.hash}`;
		byTx.set(k, [...(byTx.get(k) ?? []), e]);
	}
	// Incoming entries already taken as a refund (step 2 or 4), so none counts twice.
	const used = new Set();

	/** @param {Entry} e @param {Verdict} v */
	const set = (e, v) => out.set(e.id, Object.freeze(v));

	// Oldest first: a later refund is matched to the earliest payment it can belong to.
	const ordered = [...entries].sort((a, b) => String(a.time).localeCompare(String(b.time)));
	for (const e of ordered) {
		if (out.has(e.id)) continue;
		if (!e.success) {
			set(e, {
				eigenbeleg: false,
				step: 'failed',
				reason: e.kind === 'fee' ? KIND_REASONS.fee : REASONS.failed
			});
			continue;
		}
		if (e.type === 'received') {
			if (e.kind === 'reward')
				set(e, {
					eigenbeleg: false,
					step: 'kind',
					reason: MINED.has(e.chain) ? MINING_REWARD : KIND_REASONS.reward
				});
			// From an own address: the other side of an own transfer.
			else if (isOwn(e)) set(e, { eigenbeleg: false, step: 'own', reason: REASONS.own });
			continue; // decided below, once every payment had its chance to take it as a refund
		}
		if (!isPayment(e)) {
			const r = KIND_REASONS[/** @type {keyof typeof KIND_REASONS} */ (e.kind)];
			set(e, { eigenbeleg: false, step: 'kind', reason: r ?? REASONS.unchecked });
			continue;
		}
		// 1. To an own address.
		if (isOwn(e)) {
			set(e, { eigenbeleg: false, step: 'own', reason: REASONS.own });
			continue;
		}
		// 2. Something back in the same transaction.
		const back = (byTx.get(`${e.chain}|${e.account}|${e.hash}`) ?? []).filter(
			(x) => x.type === 'received' && x.success && !used.has(x.id)
		);
		const sameBack = back.filter(
			(x) =>
				assetKey(x) === assetKey(e) &&
				addressKey(e.chain, x.counterparty) === addressKey(e.chain, e.counterparty)
		);
		const otherBack = back.filter((x) => assetKey(x) !== assetKey(e));
		if (otherBack.length) {
			set(e, { eigenbeleg: false, step: 'exchange', reason: REASONS.exchange });
			for (const x of otherBack) {
				used.add(x.id);
				set(x, { eigenbeleg: false, step: 'exchange', reason: REASONS.exchange });
			}
			continue;
		}
		let net = normalize(e.amount);
		for (const x of sameBack) {
			used.add(x.id);
			net = sum([net, x.amount]);
		}
		if (sameBack.length && !net.startsWith('-')) {
			set(e, { eigenbeleg: false, step: 'refund', reason: REASONS.refundedHere, net: '0' });
			for (const x of sameBack)
				set(x, { eigenbeleg: false, step: 'refund', reason: REASONS.refundedHere });
			continue;
		}
		// 3. A known contract.
		const known = knownContract(e.chain, e.counterparty, e.network ?? network);
		if (known && known.kind !== 'service') {
			set(e, { eigenbeleg: false, step: 'known', reason: knownReason(known), contract: known });
			continue;
		}
		// 4. Wholly refunded later by the same recipient, in the same asset (within the entries given).
		const later = ordered.filter(
			(x) =>
				x.type === 'received' &&
				x.success &&
				!used.has(x.id) &&
				x.chain === e.chain &&
				x.account === e.account &&
				x.hash !== e.hash &&
				String(x.time) >= String(e.time) &&
				assetKey(x) === assetKey(e) &&
				addressKey(e.chain, x.counterparty) === addressKey(e.chain, e.counterparty)
		);
		/** @type {Entry[]} */
		const refunds = [];
		let rest = net;
		for (const x of later) {
			if (!rest.startsWith('-')) break;
			if (sum([rest, x.amount]).startsWith('-') || sum([rest, x.amount]) === '0') {
				refunds.push(x);
				rest = sum([rest, x.amount]);
			}
		}
		if (refunds.length && !rest.startsWith('-')) {
			set(e, { eigenbeleg: false, step: 'refunded', reason: REASONS.refunded, net: '0' });
			for (const x of refunds) {
				used.add(x.id);
				set(x, { eigenbeleg: false, step: 'refunded', reason: REASONS.refunded });
			}
			continue;
		}
		const refundNote = (/** @type {{ de: string, en: string }} */ r) =>
			sameBack.length ? withNet(r, net, e.asset) : r;
		const netOf = sameBack.length ? { net } : {};
		for (const x of sameBack)
			set(x, { eigenbeleg: true, step: 'refund', reason: REASONS.refundIn });
		// A known service: consumption, by name.
		if (known) {
			set(e, {
				eigenbeleg: true,
				step: 'contract',
				reason: refundNote(knownReason(known)),
				contract: known,
				...netOf
			});
			continue;
		}
		// 5. and 6. Whether the recipient holds code.
		const code = checked.get(String(e.counterparty).toLowerCase());
		if (code === false) {
			set(e, { eigenbeleg: false, step: 'no-contract', reason: REASONS.noContract, ...netOf });
			for (const x of sameBack)
				set(x, { eigenbeleg: false, step: 'refund', reason: REASONS.refundIn });
		} else if (code === true)
			set(e, {
				eigenbeleg: true,
				step: 'contract',
				reason: refundNote(REASONS.contract),
				...netOf
			});
		else {
			set(e, { eigenbeleg: false, step: 'unchecked', reason: REASONS.unchecked, ...netOf });
			for (const x of sameBack)
				set(x, { eigenbeleg: false, step: 'refund', reason: REASONS.refundIn });
		}
	}
	for (const e of entries)
		if (!out.has(e.id)) set(e, { eigenbeleg: false, step: 'incoming', reason: REASONS.incoming });
	return out;
}

/**
 * The reason for a kind the statement documents, whatever the counterparty, or null (a payment the
 * heuristic decides). For tools that print the reason without the whole heuristic.
 *
 * @param {Pick<Entry, 'type' | 'kind' | 'chain' | 'success'>} e
 * @returns {{ de: string, en: string } | null}
 */
export function kindReason(e) {
	if (e.type === 'received')
		return e.kind === 'reward'
			? MINED.has(e.chain)
				? MINING_REWARD
				: KIND_REASONS.reward
			: REASONS.incoming;
	if (!e.success) return e.kind === 'fee' ? KIND_REASONS.fee : REASONS.failed;
	return PAYMENT_KINDS.has(e.kind)
		? null
		: (KIND_REASONS[/** @type {keyof typeof KIND_REASONS} */ (e.kind)] ?? null);
}
