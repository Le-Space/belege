// What the books want and what the running VM was handed (#1073): they are
// kept apart, and a difference is said. Made-up settings throughout.
import { describe, expect, it } from 'vitest';

import { autoStopView, handOverPlan, handedAtUnlock, keepAutoStop } from './auto-stop.js';

const AT = '2026-01-01T10:00:00.000Z';
const HALF_HOUR = { idleMinutes: 30, dailyAt: null, tz: 'Europe/Berlin', postponeUntil: 0 };
const HOUR = { ...HALF_HOUR, idleMinutes: 60 };
const MAX = 16;

describe('whether an unlock hands the auto-stop over', () => {
	it('an owner’s device with room: yes', () => {
		const plan = handOverPlan({ wanted: HALF_HOUR, member: false, secrets: 5, max: MAX });
		expect(plan).toEqual({ hand: true });
		expect(handedAtUnlock(plan, HALF_HOUR, AT)).toEqual({ at: AT, setting: HALF_HOUR });
	});

	it('off: nothing to hand, and nothing missing', () => {
		const plan = handOverPlan({ wanted: null, member: false, secrets: 5, max: MAX });
		expect(plan).toEqual({ hand: false, why: 'off' });
		expect(handedAtUnlock(plan, null, AT)).toEqual({ at: AT, setting: null });
	});

	it('a member’s device: not handed, and the record says why', () => {
		const plan = handOverPlan({ wanted: HALF_HOUR, member: true, secrets: 5, max: MAX });
		expect(plan).toEqual({ hand: false, why: 'member' });
		expect(handedAtUnlock(plan, HALF_HOUR, AT)).toEqual({ at: AT, setting: null, why: 'member' });
	});

	it('at the guest’s limit the auto-stop is the one left out, and the record says so', () => {
		// 14 others + the auto-stop + the disk passphrase = 16: fits.
		expect(handOverPlan({ wanted: HALF_HOUR, member: false, secrets: 14, max: MAX }).hand).toBe(
			true
		);
		const plan = handOverPlan({ wanted: HALF_HOUR, member: false, secrets: 15, max: MAX });
		expect(plan).toEqual({ hand: false, why: 'limit' });
		expect(handedAtUnlock(plan, HALF_HOUR, AT).why).toBe('limit');
	});
});

describe('the auto-stop as the VM holds it, beside what the books want', () => {
	it('one row per case', () => {
		const rows = /** @type {const} */ ([
			[null, { at: AT, setting: null }, 'off', false, null],
			[HALF_HOUR, { at: AT, setting: HALF_HOUR }, 'in-sync', false, HALF_HOUR],
			[HALF_HOUR, { at: AT, setting: null, why: 'member' }, 'not-handed', true, null],
			[HALF_HOUR, { at: AT, setting: null }, 'not-handed', true, null],
			[HOUR, { at: AT, setting: HALF_HOUR }, 'outdated', true, HALF_HOUR],
			[null, { at: AT, setting: HALF_HOUR }, 'still-on', true, HALF_HOUR],
			// A VM unlocked before the books kept this: nothing is claimed either way.
			[HALF_HOUR, undefined, 'unknown', false, HALF_HOUR],
			[null, null, 'unknown', false, null]
		]);
		for (const [wanted, handed, code, differs, effective] of rows) {
			const view = autoStopView({ wanted, handed });
			expect([code, view.code, view.differs, view.effective]).toEqual([
				code,
				code,
				differs,
				effective
			]);
		}
	});

	it('names why the VM holds none only when it holds none', () => {
		const handed = /** @type {const} */ ({ at: AT, setting: null, why: 'member' });
		expect(autoStopView({ wanted: HALF_HOUR, handed }).why).toBe('member');
		expect(autoStopView({ wanted: null, handed }).why).toBeNull();
	});

	it('a postponement the VM did not get is a difference', () => {
		const later = { ...HALF_HOUR, postponeUntil: 1_800_000_000 };
		expect(autoStopView({ wanted: later, handed: { at: AT, setting: HALF_HOUR } }).code).toBe(
			'outdated'
		);
	});
});

describe('keeping a changed setting', () => {
	/** The books: the wanted setting and what the VM holds. @param {any} handed */
	const books = (handed) => {
		const kept = { wanted: /** @type {any} */ (HALF_HOUR), handed };
		return {
			kept,
			saveWanted: async (/** @type {any} */ s) => void (kept.wanted = s),
			noteHanded: async (/** @type {any} */ h) => void (kept.handed = h),
			now: () => Date.parse(AT) + 60_000
		};
	};

	it('handed over: the books record that the VM holds the new one', async () => {
		const b = books({ at: AT, setting: HALF_HOUR });
		const r = await keepAutoStop(HOUR, { ...b, handOver: async () => true });
		expect(r).toEqual({ setting: HOUR, handedOver: true });
		expect(b.kept.handed).toEqual({ at: '2026-01-01T10:01:00.000Z', setting: HOUR });
		expect(autoStopView(b.kept).code).toBe('in-sync');
	});

	it('the hand-over fails: the wish is kept, and the books still say what the VM stops by', async () => {
		const b = books({ at: AT, setting: HALF_HOUR });
		const failure = new Error('the relay did not answer');
		const r = await keepAutoStop(HOUR, {
			...b,
			handOver: async () => {
				throw failure;
			}
		});
		expect(r).toEqual({ setting: HOUR, handedOver: false, error: failure });
		expect(b.kept.wanted).toEqual(HOUR);
		expect(b.kept.handed).toEqual({ at: AT, setting: HALF_HOUR });
		expect(autoStopView(b.kept)).toMatchObject({ code: 'outdated', effective: HALF_HOUR });
	});

	it('switching it off fails to reach the VM: it still stops itself, and the books say so', async () => {
		const b = books({ at: AT, setting: HALF_HOUR });
		await keepAutoStop(null, {
			...b,
			handOver: async () => {
				throw new Error('offline');
			}
		});
		expect(b.kept.wanted).toBeNull();
		expect(autoStopView(b.kept)).toMatchObject({ code: 'still-on', differs: true });
	});

	it('no VM runs unlocked: only the wish is kept', async () => {
		const b = books(undefined);
		const r = await keepAutoStop(HOUR, { ...b, handOver: async () => false });
		expect(r).toEqual({ setting: HOUR, handedOver: false });
		expect(b.kept.handed).toBeUndefined();
	});
});
