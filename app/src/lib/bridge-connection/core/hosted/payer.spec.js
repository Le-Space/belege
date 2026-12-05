// Who pays the hosted VM, decided in one place (#1072). Addresses and hashes
// are made up.
import { describe, expect, it, vi } from 'vitest';

import { acceptedPayers, mayStart, packageView, paidByAfter, payerOf } from './payer.js';

const OWNER = '0x' + '1'.repeat(40);
const SUB = '0x' + '5'.repeat(40);
const OTHER = '0x' + '9'.repeat(40);
const VM = 'a'.repeat(64);
const OTHER_VM = 'b'.repeat(64);

describe('payerOf', () => {
	it('the INSTANCE names the payer, whatever the record says', () => {
		expect(
			payerOf({ owner: OWNER, content: { address: SUB }, record: { instance: VM, payer: OWNER } })
		).toEqual({ kind: 'package', address: SUB });
		expect(payerOf({ owner: OWNER, content: { address: OWNER } })).toEqual({
			kind: 'books',
			address: OWNER
		});
	});

	it('without the INSTANCE, what the books recorded at the start', () => {
		expect(payerOf({ owner: OWNER, record: { instance: VM, payer: SUB } })).toEqual({
			kind: 'package',
			address: SUB
		});
		expect(
			payerOf({ owner: OWNER, record: { instance: VM, payer: SUB }, instance: VM }).address
		).toBe(SUB);
	});

	it('a record of another VM says nothing about this one', () => {
		expect(
			payerOf({ owner: OWNER, record: { instance: OTHER_VM, payer: SUB }, instance: VM })
		).toEqual({ kind: 'books', address: OWNER });
	});

	it('nothing valid named: the books’ own key', () => {
		for (const bad of [undefined, null, '', 'not-an-address', '0x123', 7, {}]) {
			expect(payerOf({ owner: OWNER, content: { address: bad } }).address).toBe(OWNER);
			expect(payerOf({ owner: OWNER, record: { instance: VM, payer: bad } }).address).toBe(OWNER);
		}
		expect(payerOf({ owner: OWNER })).toEqual({ kind: 'books', address: OWNER });
	});

	it('the books’ key in another case is still the books', () => {
		const upper = '0x' + 'A'.repeat(40);
		expect(payerOf({ owner: upper.toLowerCase(), content: { address: upper } }).kind).toBe('books');
	});

	it('the same answer for start, unlock, auto-stop and stop', () => {
		const record = { instance: VM, payer: SUB };
		const content = { address: SUB };
		const answers = [
			payerOf({ owner: OWNER, record }), // the port forward of a start, a stop of the recorded VM
			payerOf({ owner: OWNER, content, record, instance: VM }), // the auto-stop's FORGET
			payerOf({ owner: OWNER, content }) // a stop from the list
		];
		expect(new Set(answers.map((a) => a.address))).toEqual(new Set([SUB]));
	});
});

describe('the payers an unlock accepts', () => {
	it('paid by the books’ key: Le Space Credits are not asked', async () => {
		const packageAccount = vi.fn(async () => SUB);
		const payers = await acceptedPayers(
			{ owner: OWNER, instance: VM, paidBy: OWNER },
			{ packageAccount }
		);
		expect(payers).toEqual([OWNER]);
		expect(packageAccount).not.toHaveBeenCalled();
	});

	it('the package pays and the books recorded it: accepted while Le Space Credits do not answer', async () => {
		const packageAccount = vi.fn(async () => {
			throw new TypeError('fetch failed');
		});
		const payers = await acceptedPayers(
			{ owner: OWNER, instance: VM, paidBy: SUB, record: { instance: VM, payer: SUB } },
			{ packageAccount }
		);
		expect(payers).toEqual([OWNER, SUB]);
		expect(packageAccount).not.toHaveBeenCalled();
	});

	it('a payer the caller names is accepted the same way', async () => {
		const packageAccount = vi.fn(async () => null);
		expect(
			await acceptedPayers(
				{ owner: OWNER, instance: VM, paidBy: SUB, given: SUB },
				{ packageAccount }
			)
		).toEqual([OWNER, SUB]);
		expect(packageAccount).not.toHaveBeenCalled();
	});

	it('the record of another VM does not vouch for this one: Le Space Credits are asked', async () => {
		const packageAccount = vi.fn(async () => SUB);
		const payers = await acceptedPayers(
			{ owner: OWNER, instance: VM, paidBy: SUB, record: { instance: OTHER_VM, payer: SUB } },
			{ packageAccount }
		);
		expect(packageAccount).toHaveBeenCalledOnce();
		expect(payers).toEqual([OWNER, SUB]);
	});

	it('not recorded, and Le Space Credits do not answer: said as that, not as "not paid by the owner"', async () => {
		const failure = new TypeError('fetch failed');
		const error = await acceptedPayers(
			{ owner: OWNER, instance: VM, paidBy: SUB },
			{
				packageAccount: async () => {
					throw failure;
				}
			}
		).catch((e) => e);
		expect(error.code).toBe('CREDITS_UNANSWERED');
		expect(error.cause).toBe(failure);
	});

	it('Le Space Credits name another account, or none: the stranger is not accepted', async () => {
		for (const sub of [OTHER, null]) {
			const payers = await acceptedPayers(
				{ owner: OWNER, instance: VM, paidBy: SUB },
				{ packageAccount: async () => sub }
			);
			expect(payers).not.toContain(SUB);
			expect(payers[0]).toBe(OWNER);
		}
	});

	it('takes no payer that is not an address', async () => {
		const payers = await acceptedPayers(
			{
				owner: OWNER,
				instance: VM,
				paidBy: OWNER,
				given: 'anything',
				record: { instance: VM, payer: 'x' }
			},
			{ packageAccount: async () => null }
		);
		expect(payers).toEqual([OWNER]);
	});
});

describe('what the page knows of the package', () => {
	const off = {
		on: false,
		credits: null,
		plan: null,
		hoursLeft: null,
		periodEnd: null,
		termsDue: false
	};
	const plan = { ...off, on: true, credits: 300, plan: 'bridge-s', hoursLeft: 42 };
	const noPlan = { ...off, on: true, credits: 1000 };

	it('a failed question is "unanswered", never "off"', () => {
		expect(packageView({ answer: null, failed: true })).toEqual({
			state: 'unanswered',
			answer: null,
			stale: false
		});
		// A former answer is kept, and marked as not confirmed.
		expect(packageView({ answer: plan, failed: true })).toEqual({
			state: 'unanswered',
			answer: plan,
			stale: true
		});
	});

	it('answered: on or off; before the first answer: loading', () => {
		expect(packageView({ answer: null, failed: false }).state).toBe('loading');
		expect(packageView({ answer: plan, failed: false }).state).toBe('on');
		expect(packageView({ answer: off, failed: false }).state).toBe('off');
	});

	it('only a clear "off" moves a start to the books’ own key', () => {
		expect(paidByAfter('lespace', 'off')).toBe('books');
		for (const state of /** @type {const} */ (['loading', 'on', 'unanswered'])) {
			expect(paidByAfter('lespace', state)).toBe('lespace');
			expect(paidByAfter('books', state)).toBe('books');
		}
	});

	it('a start from the package needs an answer with a plan; from the books’ key it needs none', () => {
		const start = (
			/** @type {'lespace' | 'books'} */ paidBy,
			/** @type {any} */ answer,
			failed = false
		) => mayStart({ paidBy, view: packageView({ answer, failed }) });
		expect(start('lespace', plan)).toEqual({ ok: true });
		expect(start('lespace', noPlan)).toEqual({ ok: false, why: 'no-plan' });
		expect(start('lespace', null)).toEqual({ ok: false, why: 'loading' });
		expect(start('lespace', null, true)).toEqual({ ok: false, why: 'unanswered' });
		expect(start('lespace', plan, true)).toEqual({ ok: false, why: 'unanswered' });
		expect(start('lespace', off)).toEqual({ ok: false, why: 'off' });
		expect(start('books', null, true)).toEqual({ ok: true });
	});
});
