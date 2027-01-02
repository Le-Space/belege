// What a person decides about a payment, a receipt and a link: the fields a
// conflict between two devices is about (conflicts/detect.js). Everything else
// in a record – what a bank says, a reading, `receiptId`, `status`, a day's
// rate – is written by runs and is made again when it is missing.
//
// Each decision says which keys of the record carry it, what its value is for
// a comparison (without the moments it was written at: two devices that
// decided the same agree), and when a change of it was no person's.

import { isWalletSource } from '../wallets/chains.js';

/** @typedef {Record<string, any>} Rec */

/**
 * @typedef {object} Decision
 * @property {string} id
 * @property {string[]} keys the record's keys that carry it: what keeping a version copies
 * @property {(record: Rec) => unknown} value null for "nothing decided"
 * @property {(next: Rec, before: Rec) => boolean} [automatic] whether a run made this change, not a person
 * @property {boolean} [alone] said of the whole record: never kept together with the other version's decisions
 * @property {boolean} [what] says what the record is at all: only one of these can hold
 */

const RULES = ['rule', 'swap'];
const byRule = (/** @type {any} */ booking) => RULES.includes(booking?.via);
const ids = (/** @type {unknown} */ list) =>
	Array.isArray(list) ? [...list].map(String).sort() : [];

/** @type {Record<string, Decision[]>} */
export const DECISIONS = {
	transactions: [
		{
			id: 'booking',
			keys: ['booking'],
			value: ({ booking: b }) =>
				b
					? {
							account: String(b.account ?? ''),
							taxKey: String(b.taxKey ?? ''),
							privateShare: b.privateShare ?? null,
							vatPair: b.vatPair ?? null,
							confirmed: Boolean(b.confirmedAt)
						}
					: null,
			// The fee rule's (booking/fee-rule.js), and an import that found the
			// booking changed and asks for the account again (bank/import.js).
			automatic: (next, before) =>
				byRule(next.booking) ||
				(byRule(before.booking) && !next.booking) ||
				Boolean(next.booking && !next.booking.confirmedAt)
		},
		{
			id: 'noReceipt',
			keys: ['noReceipt'],
			value: ({ noReceipt: n }) => (n ? { reason: String(n.reason ?? '') } : null),
			what: true
		},
		{
			id: 'private',
			keys: ['privateMistake', 'privateRepaymentOf'],
			value: ({ privateMistake: p, privateRepaymentOf: of }) =>
				p || ids(of).length
					? {
							private: Boolean(p),
							note: String(p?.note ?? ''),
							settledBy: ids(p?.settledBy),
							of: ids(of)
						}
					: null,
			what: true
		},
		{
			id: 'kind',
			keys: ['saidKind', 'incomeKind'],
			value: ({ saidKind: s, incomeKind }) =>
				s || incomeKind
					? {
							kind: s?.kind ?? null,
							name: s?.name ?? null,
							accountId: s?.accountId ?? null,
							income: incomeKind ?? null
						}
					: null
		},
		{
			id: 'loan',
			keys: ['loan'],
			value: ({ loan: l }) =>
				l
					? {
							lenderId: l.lenderId ?? null,
							part: l.part ?? null,
							interestCents: l.interestCents ?? null
						}
					: null,
			what: true
		},
		{
			id: 'rate',
			// The euro amount follows from the rate (booking/actions.js `setManualRate`).
			keys: ['valuation', 'amountCents', 'rateMissing'],
			value: ({ valuation: v }) =>
				v?.source === 'manual' ? { rate: String(v.rate ?? ''), origin: v.origin ?? null } : null,
			automatic: (next) => next.valuation?.source !== 'manual'
		},
		{
			id: 'deleted',
			keys: ['deleted'],
			value: ({ deleted }) => (deleted ? true : null),
			// A wallet's booking goes when a better reading replaced it (wallets/wallet-sync.js).
			automatic: (next) => isWalletSource(next.source),
			alone: true
		}
	],
	receipts: [
		{
			id: 'total',
			keys: ['correctedByHand', 'amountCents', 'currency'],
			value: ({ correctedByHand: c }) =>
				c ? { amountCents: c.amountCents ?? null, currency: c.currency ?? null } : null
		},
		{
			id: 'setAside',
			keys: ['setAside', 'status'],
			value: ({ status, setAside: s }) =>
				status === 'ignoriert'
					? { reason: s?.reason ?? null, of: s?.of ?? null, note: s?.note ?? null }
					: null,
			// A link that came by sync takes the status along (matching/engine.js `syncLinks`).
			automatic: (next) => next.status === 'zugeordnet',
			alone: true
		},
		{
			id: 'sender',
			keys: ['confirmedByUser'],
			value: ({ confirmedByUser }) => (confirmedByUser === true ? true : null)
		},
		{
			id: 'travel',
			keys: ['travel'],
			value: ({ travel: v }) => (v ? { tripId: v.tripId ?? null, paidBy: v.paidBy ?? null } : null)
		},
		{ id: 'hospitality', keys: ['hospitality'], value: ({ hospitality }) => hospitality ?? null }
	],
	matches: [
		{
			id: 'link',
			keys: ['state'],
			value: ({ state }) => (state === 'confirmed' || state === 'rejected' ? state : null)
		}
	]
};
