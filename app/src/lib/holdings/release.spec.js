import { describe, expect, it } from 'vitest';
import { holdingsSettings } from './settings.js';
import { YEAR_END_PROPOSALS } from './year-end-accounts.js';
import { yearEndLines } from './datev-lines.js';
import { realisedResults } from './realised.js';

// Units written down at one balance-sheet date and sold after it (#1232): the
// disposal's result is booked against cost, the Bestandsliste's date books the
// write-down back. Made-up books: Wallet A on ledger account 1340, FIL at made-up
// rates (60 € at the end of 2025).

const AFTER = new Date('2027-01-10T12:00:00Z');
const VALUATION = YEAR_END_PROPOSALS.skr03.valuation;
const REALISED = { gain: '2725', loss: '2325' };

const fil = (/** @type {string} */ amount) => {
	const neg = amount.startsWith('-');
	const [i, f = ''] = amount.replace('-', '').split('.');
	return `${neg ? '-' : ''}${BigInt(i + f.padEnd(18, '0'))}`;
};

/** @param {Record<string, any>} t */
const tx = (t) => ({
	accountId: 'acc-a',
	asset: 'FIL',
	decimals: 18,
	bookedOn: String(t.bookedAt).slice(0, 10),
	valuation: { rate: '1', currency: 'EUR', source: 'kraken', at: t.bookedAt },
	...t
});

/** @param {Record<string, any>[]} transactions */
const books = (transactions) => ({
	accounts: [
		{
			id: 'acc-a',
			kind: 'wallet',
			source: 'filecoin',
			name: 'Wallet A',
			asset: 'FIL',
			decimals: 18,
			ledgerAccount: '1340'
		}
	],
	transactions,
	classifications: {}
});

/** @returns {import('./report.js').FetchRates} */
const rates =
	(/** @type {Record<string, string>} */ byYear) =>
	async (/** @type {string[]} */ assets, /** @type {any} */ cutoff) =>
		/** @type {any} */ (
			Object.fromEntries(
				assets.map((a) => [
					a,
					{
						asset: a,
						rate: byYear[cutoff.date.slice(0, 4)],
						basis: 'market',
						source: 'kraken',
						at: cutoff.instant,
						askedAt: cutoff.instant
					}
				])
			)
		);

/**
 * The ledger account 1340 as the export books it: every booking at its euro
 * value, each disposal's result, and the year-end lines of the given years.
 *
 * @param {ReturnType<typeof books>} b
 * @param {'fifo' | 'average'} method
 * @param {Record<string, string>} byYear
 */
async function ledger(b, method, byYear) {
	let cents = b.transactions.reduce((s, t) => s + Number(t.amountCents), 0);
	for (const r of realisedResults(b, { method }).values()) cents += Number(r.result);
	const all = [];
	for (const year of Object.keys(byYear)) {
		const out = await yearEndLines({
			month: `${year}-12`,
			startMonth: 1,
			books: b,
			settings: holdingsSettings({ method }),
			accounts: VALUATION,
			realised: REALISED,
			fetchRates: rates(byYear),
			now: AFTER
		});
		expect(out?.blocked).toEqual([]);
		for (const l of out?.lines ?? []) {
			expect(l.line.account).toBe('1340');
			cents += l.line.amountCents;
			all.push(l);
		}
	}
	return { cents, lines: all };
}

describe('a write-down released by a later disposal (#1232)', () => {
	for (const method of /** @type {const} */ (['fifo', 'average'])) {
		it(`${method}: sold altogether – the ledger account ends at nothing, the loss counts once`, async () => {
			const b = books([
				tx({ id: 't1', bookedAt: '2025-03-01T10:00:00Z', quantity: fil('1'), amountCents: 10000 }),
				tx({ id: 't2', bookedAt: '2026-05-01T10:00:00Z', quantity: fil('-1'), amountCents: -7000 })
			]);
			const { cents, lines } = await ledger(b, method, { 2025: '60', 2026: '70' });
			expect(lines.map((l) => [l.kind, l.line.amountCents, l.line.contra, l.line.date])).toEqual([
				['writeDown', -4000, VALUATION.writeDown, '2025-12-31'],
				['release', 4000, REALISED.gain, '2026-12-31']
			]);
			expect(lines[1].key).toBe('BL-2026-12-31/A/FIL/1340');
			expect(lines[1].line.receiptNumber).toBe('BL-2026-12-31');
			expect(cents).toBe(0);
			// P&L: −4.000 written down, −3.000 against cost, +4.000 released = −3.000 (10.000 − 7.000)
		});

		it(`${method}: half sold – the ledger account carries the list's value at each date`, async () => {
			const b = books([
				tx({ id: 't1', bookedAt: '2025-03-01T10:00:00Z', quantity: fil('10'), amountCents: 10000 }),
				tx({ id: 't2', bookedAt: '2026-05-01T10:00:00Z', quantity: fil('-5'), amountCents: -3000 })
			]);
			// 2025: 10 × 4 € = 4.000; 2026: 5 × 6 € = 3.000
			const { cents, lines } = await ledger(b, method, { 2025: '4', 2026: '6' });
			expect(lines.map((l) => [l.kind, l.line.amountCents])).toEqual([
				['writeDown', -6000],
				['writeUp', 1000],
				['release', 3000]
			]);
			expect(cents).toBe(3000);
		});
	}

	it('held back while the accounts of the realised result are not saved', async () => {
		const b = books([
			tx({ id: 't1', bookedAt: '2025-03-01T10:00:00Z', quantity: fil('1'), amountCents: 10000 }),
			tx({ id: 't2', bookedAt: '2026-05-01T10:00:00Z', quantity: fil('-1'), amountCents: -7000 })
		]);
		const out = await yearEndLines({
			month: '2026-12',
			startMonth: 1,
			books: b,
			settings: holdingsSettings({ method: 'fifo' }),
			accounts: VALUATION,
			fetchRates: rates({ 2025: '60', 2026: '70' }),
			now: AFTER
		});
		expect(out?.blocked).toEqual(['no-accounts']);
		expect(out?.lines).toEqual([]);
	});

	it('nothing to release without an earlier write-down', async () => {
		const b = books([
			tx({ id: 't1', bookedAt: '2025-03-01T10:00:00Z', quantity: fil('1'), amountCents: 10000 }),
			tx({ id: 't2', bookedAt: '2026-05-01T10:00:00Z', quantity: fil('-1'), amountCents: -7000 })
		]);
		const { cents, lines } = await ledger(b, 'fifo', { 2025: '120', 2026: '70' });
		expect(lines).toEqual([]);
		expect(cents).toBe(0);
	});
});
