// Made-up records for the tests of the notice: each decision, made in every way it can be.
import { INCOME_KINDS } from '../receipts/self-receipt.js';

export { DECISIONS } from './fields.js';

/** @type {Record<string, Record<string, any>[]>} */
const MADE = {
	booking: [
		{
			booking: {
				account: '4980',
				taxKey: '9',
				privateShare: { percent: 20, account: '1800' },
				vatPair: { with: 't2' }
			}
		}
	],
	noReceipt: [{ noReceipt: { reason: 'Dauerauftrag' } }],
	private: [
		{ privateMistake: { note: 'Kino', settledBy: ['t2'] } },
		{ privateRepaymentOf: ['t1'] }
	],
	kind: [
		...['vendor', 'private', 'custodian'].map((kind) => ({ saidKind: { kind, name: 'Muster' } })),
		...INCOME_KINDS.map((incomeKind) => ({ incomeKind }))
	],
	loan: [
		{ loan: { lenderId: 'l1', interestCents: 100 } },
		{ loan: { lenderId: 'l1', part: 'interest' } }
	],
	rate: [{ valuation: { source: 'manual', rate: '1.5' }, amountCents: 150 }],
	deleted: [{ deleted: true }],
	total: [
		{ amountCents: 1234, currency: 'USD', correctedByHand: { amountCents: 1234, currency: 'USD' } },
		{ amountCents: 1234, currency: 'EUR' }
	],
	setAside: ['duplicate', 'private', 'not-needed', 'replaced', undefined].map((reason) => ({
		status: 'ignoriert',
		...(reason ? { setAside: { reason } } : {})
	})),
	sender: [{ confirmedByUser: true }],
	travel: [
		{ travel: { tripId: 'trip1', paidBy: 'private' } },
		{ travel: { tripId: 'gone', paidBy: 'company' } }
	],
	hospitality: [
		{
			hospitality: {
				place: 'Gasthaus Muster',
				occasion: 'Projektstart',
				participants: ['A. Muster', 'B. Muster'],
				tipCents: 200
			}
		}
	],
	link: [{ state: 'confirmed' }, { state: 'rejected' }, { state: 'auto' }]
};

/** @param {string} field */
export const keysFor = (field) => MADE[field] ?? [];
