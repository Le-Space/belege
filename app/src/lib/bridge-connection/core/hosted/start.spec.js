// The start of the hosted VM is in the books before Aleph can have it (#1071):
// a fake Aleph that answers late, refuses, or is never reached. Every hash
// and address is made up.
import { describe, expect, it } from 'vitest';

import { sendMessage } from '$lib/integrations/hosted-vm.js';
import {
	GIVE_UP_UNKNOWN_MS,
	isRefusal,
	isRequested,
	requestVm,
	requestedRecord,
	settleRequested,
	settleRequestedWith
} from './start.js';

const API = 'https://api.example.com';
const VM = 'a'.repeat(64);
const CRN = 'e'.repeat(64);
const PAYER = '0x' + '1'.repeat(40);
const T0 = Date.parse('2026-01-01T10:00:00.000Z');

const requested = () =>
	requestedRecord({
		instance: VM,
		crn: CRN,
		nodeUrl: 'https://node.example.com',
		payer: PAYER,
		paidBy: 'books',
		creditsPerHour: 100,
		now: T0
	});
const message = { type: 'INSTANCE', item_hash: VM };

const json = (/** @type {number} */ status, /** @type {any} */ body) =>
	new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** The books: every write in order, and what is kept now. */
function books() {
	/** @type {any[]} */
	const writes = [];
	return {
		writes,
		write: async (/** @type {any} */ record) => void writes.push(record),
		get kept() {
			return writes.at(-1);
		}
	};
}

/**
 * A fake Aleph: what it answers the POST with, and what it says of the
 * message when asked – in order, the last answer repeated.
 *
 * @param {{ post: () => Response | Promise<Response>, statuses?: Array<string | null> }} p
 */
function fakeAleph({ post, statuses = [] }) {
	const asked = { posts: 0, gets: 0 };
	/** @type {typeof fetch} */
	const f = /** @type {any} */ (
		async (/** @type {string} */ url, /** @type {any} */ init = {}) => {
			if (init.method === 'POST') {
				asked.posts++;
				return post();
			}
			const status = statuses[Math.min(asked.gets++, statuses.length - 1)] ?? null;
			return status ? json(200, { status }) : json(404, {});
		}
	);
	return { fetch: f, asked };
}

describe('the record written before the INSTANCE is sent', () => {
	it('names the VM by the message’s hash and is requested, not started', () => {
		const record = requested();
		expect(record).toEqual({
			instance: VM,
			crn: CRN,
			nodeUrl: 'https://node.example.com',
			payer: PAYER,
			paidBy: 'books',
			requestedAt: '2026-01-01T10:00:00.000Z',
			creditsPerHour: 100
		});
		expect(isRequested(record)).toBe(true);
	});

	it('a record from before #1071, a started and a stopped one are not requested', () => {
		expect(isRequested({ instance: VM, startedAt: 'x' })).toBe(false);
		expect(isRequested({ ...requested(), startedAt: 'x' })).toBe(false);
		expect(isRequested({ ...requested(), stoppedAt: 'x' })).toBe(false);
		expect(isRequested(null)).toBe(false);
	});
});

describe('requestVm', () => {
	it('records the VM before it sends, and as started once Aleph processed it', async () => {
		const b = books();
		const aleph = fakeAleph({ post: () => json(200, { message_status: 'processed' }) });
		/** @type {number[]} */
		const writesAtSend = [];
		const started = await requestVm(
			{ record: requested(), previous: null },
			{
				send: () => {
					writesAtSend.push(b.writes.length);
					return sendMessage(message, { apiHost: API, fetch: aleph.fetch });
				},
				write: b.write,
				now: () => T0 + 2000
			}
		);
		expect(writesAtSend).toEqual([1]);
		expect(b.writes[0]).toEqual(requested());
		expect(started.startedAt).toBe('2026-01-01T10:00:02.000Z');
		expect(b.kept).toEqual(started);
		expect(isRequested(b.kept)).toBe(false);
	});

	it('Aleph answers late: the wait runs out, the VM stays recorded as requested – and settles as running', async () => {
		const b = books();
		// Taken (202), still pending whenever asked while this browser waits.
		const aleph = fakeAleph({ post: () => json(202, {}), statuses: ['pending'] });
		const send = () =>
			sendMessage(message, { apiHost: API, fetch: aleph.fetch, pollMs: 1, waitMs: 20 });
		const failed = await requestVm(
			{ record: requested(), previous: null },
			{ send, write: b.write, now: () => T0 }
		).catch((e) => e);
		expect(failed.code).toBe('ALEPH_TIMEOUT');
		expect(isRefusal(failed)).toBe(false);
		// The books know the VM although the start "failed".
		expect(b.kept).toEqual(requested());
		expect(isRequested(b.kept)).toBe(true);

		// A moment later Aleph has processed it; the next visit records it as running.
		const settled = await settleRequestedWith(b.kept, {
			status: async () => ({ status: 'processed' }),
			write: b.write,
			now: () => T0 + 60_000
		});
		expect(settled.state).toBe('running');
		expect(b.kept.startedAt).toBe(requested().requestedAt);
		expect(b.kept.stoppedAt).toBeUndefined();
	});

	it('the tab closes after the POST: what was written is the requested record', async () => {
		const b = books();
		/** Never answers: the page is gone before Aleph does. */
		const send = () => new Promise(() => {});
		void requestVm(
			{ record: requested(), previous: null },
			{ send, write: b.write, now: () => T0 }
		);
		await new Promise((r) => setTimeout(r, 5));
		expect(b.writes).toEqual([requested()]);
	});

	it('Aleph refuses the INSTANCE: the books are as before, nothing is recorded as running', async () => {
		const before = { instance: 'b'.repeat(64), startedAt: 'x', stoppedAt: 'y' };
		for (const post of [() => json(200, { message_status: 'rejected' }), () => json(422, {})]) {
			const b = books();
			const aleph = fakeAleph({ post });
			const failed = await requestVm(
				{ record: requested(), previous: before },
				{
					send: () => sendMessage(message, { apiHost: API, fetch: aleph.fetch }),
					write: b.write,
					now: () => T0
				}
			).catch((e) => e);
			expect(isRefusal(failed)).toBe(true);
			expect(b.writes).toEqual([requested(), before]);
		}
	});

	it('Aleph refuses it later, while polling: the same', async () => {
		const b = books();
		const aleph = fakeAleph({ post: () => json(202, {}), statuses: ['pending', 'rejected'] });
		const failed = await requestVm(
			{ record: requested(), previous: null },
			{
				send: () =>
					sendMessage(message, { apiHost: API, fetch: aleph.fetch, pollMs: 1, waitMs: 500 }),
				write: b.write,
				now: () => T0
			}
		).catch((e) => e);
		expect(failed.code).toBe('ALEPH_REFUSED');
		expect(b.writes).toEqual([requested(), null]);
	});

	it('Aleph answers 503: nothing is known, the request stays recorded', async () => {
		const b = books();
		const aleph = fakeAleph({ post: () => json(503, {}) });
		const failed = await requestVm(
			{ record: requested(), previous: null },
			{
				send: () => sendMessage(message, { apiHost: API, fetch: aleph.fetch }),
				write: b.write,
				now: () => T0
			}
		).catch((e) => e);
		expect(failed.code).toBe('ALEPH_FAILED');
		expect(b.writes).toEqual([requested()]);
	});

	it('a record that cannot be written sends nothing', async () => {
		let sent = 0;
		await expect(
			requestVm(
				{ record: requested(), previous: null },
				{
					send: async () => void sent++,
					write: async () => {
						throw new Error('read-only');
					},
					now: () => T0
				}
			)
		).rejects.toThrow('read-only');
		expect(sent).toBe(0);
	});
});

describe('settleRequested', () => {
	const record = requested();
	it('processed: running, counted from the request', () => {
		const s = settleRequested(record, 'processed', T0 + 1000);
		expect(s.state).toBe('running');
		expect(s.record.startedAt).toBe(record.requestedAt);
	});
	it('pending: still requested, however long', () => {
		const s = settleRequested(record, 'pending', T0 + 10 * GIVE_UP_UNKNOWN_MS);
		expect(s).toEqual({ state: 'requested', record });
	});
	it('rejected or removed: recorded as not started, no runtime', () => {
		for (const status of ['rejected', 'removing', 'removed']) {
			const s = settleRequested(record, status, T0 + 1000);
			expect(s.state).toBe('not-started');
			expect(s.record).toMatchObject({
				notStarted: 'refused',
				stoppedAt: '2026-01-01T10:00:01.000Z'
			});
			expect(s.record.startedAt).toBeUndefined();
		}
	});
	it('unknown to Aleph: requested for a while, then not started', () => {
		expect(settleRequested(record, 'unknown', T0 + GIVE_UP_UNKNOWN_MS - 1).state).toBe('requested');
		const s = settleRequested(record, 'unknown', T0 + GIVE_UP_UNKNOWN_MS);
		expect(s.state).toBe('not-started');
		expect(s.record.notStarted).toBe('unknown');
	});
	it('forgotten: left to the stop path, unchanged', () => {
		expect(settleRequested(record, 'forgotten', T0)).toEqual({ state: 'forgotten', record });
	});
	it('writes only what changed, and says so when Aleph does not answer', async () => {
		const b = books();
		await settleRequestedWith(record, {
			status: async () => ({ status: 'pending' }),
			write: b.write,
			now: () => T0
		});
		expect(b.writes).toEqual([]);
		await expect(
			settleRequestedWith(record, {
				status: async () => {
					throw new Error('Aleph answered 500');
				},
				write: b.write,
				now: () => T0
			})
		).rejects.toThrow();
		expect(b.writes).toEqual([]);
	});
});
