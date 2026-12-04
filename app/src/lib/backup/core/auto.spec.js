// May a backup run by itself: one case per reason it does not, and what a
// failed run does to the next. Made-up CIDs and times.
import { describe, expect, it } from 'vitest';

import {
	AUTO_MAX_FAILURES,
	autoDecision,
	autoPlan,
	failuresAfter,
	failuresFrom,
	stalledIncrement
} from './auto.js';

const MIN = 60_000;
const DELAY = 5 * MIN;
const NOW = 1_000_000_000;

/**
 * Everything in order: it runs.
 * @type {Parameters<typeof autoDecision>[0]}
 */
const ready = {
	auto: true,
	unsaved: 2,
	running: false,
	reader: false,
	paused: false,
	chainUsable: true,
	stalled: null,
	canKeep: true
};

describe('autoDecision', () => {
	it('runs when nothing stands in its way', () => {
		expect(autoDecision(ready)).toEqual({ run: true });
	});

	it('does nothing when it is off, nothing is unsaved, or a backup is under way', () => {
		for (const facts of [{ auto: false }, { unsaved: 0 }, { running: true }]) {
			expect(autoDecision({ ...ready, ...facts })).toEqual({ run: false, blocked: 'nothing' });
		}
	});

	it('names why it does not run, one reason each', () => {
		/** @type {[Partial<typeof ready>, string][]} */
		const cases = [
			[{ reader: true }, 'reader'],
			[{ paused: true }, 'paused'],
			[{ chainUsable: false }, 'chain'],
			[{ stalled: 'refused' }, 'refused'],
			[{ stalled: 'unknown' }, 'unknown'],
			[{ canKeep: false }, 'key']
		];
		for (const [facts, blocked] of cases) {
			expect(autoDecision({ ...ready, ...facts })).toEqual({ run: false, blocked });
		}
	});

	it('says the first thing in the way: the pause before the chain, the chain before the key', () => {
		const all = { ...ready, paused: true, chainUsable: false, canKeep: false };
		expect(autoDecision(all)).toMatchObject({ blocked: 'paused' });
		expect(autoDecision({ ...all, paused: false })).toMatchObject({ blocked: 'chain' });
		expect(autoDecision({ ...ready, stalled: 'refused', canKeep: false })).toMatchObject({
			blocked: 'refused'
		});
	});
});

describe('stalledIncrement', () => {
	const BASE = 'QmBase';
	/** @param {number} seq @param {string} status @param {string} [at] */
	const inc = (seq, status, at = `2026-11-0${seq}T10:00:00Z`) => ({
		kind: 'increment',
		base: BASE,
		sequence: seq,
		status,
		at
	});

	it('is the chain’s newest increment when Aleph refused it or does not know it', () => {
		expect(stalledIncrement([inc(2, 'rejected'), inc(1, 'processed')], BASE)).toBe('refused');
		expect(stalledIncrement([inc(2, 'unknown'), inc(1, 'processed')], BASE)).toBe('unknown');
	});

	it('is lifted by a later one Aleph keeps or is still deciding on', () => {
		for (const status of ['processed', 'pending']) {
			expect(
				stalledIncrement([inc(2, status, '2026-11-05T10:00:00Z'), inc(2, 'unknown')], BASE)
			).toBeNull();
		}
	});

	it('looks only at the chain backups go on with, and only at increments', () => {
		const other = { ...inc(3, 'unknown'), base: 'QmOther' };
		const full = { kind: 'full', cid: BASE, status: 'unknown', at: '2026-11-09T10:00:00Z' };
		expect(stalledIncrement([other, full, inc(1, 'processed')], BASE)).toBeNull();
		expect(stalledIncrement([inc(1, 'rejected')], null)).toBeNull();
		expect(stalledIncrement([], BASE)).toBeNull();
	});

	it('takes the higher number when two rows have the same time', () => {
		const at = '2026-11-03T10:00:00Z';
		expect(stalledIncrement([inc(1, 'unknown', at), inc(2, 'processed', at)], BASE)).toBeNull();
	});
});

describe('after an automatic run that failed', () => {
	const planning = { auto: true, unsaved: 1, running: false, delay: DELAY, now: NOW };

	it('without a failure, the run comes after the quiet time', () => {
		expect(autoPlan(planning)).toEqual({ at: NOW + DELAY, blocked: '' });
	});

	it('an error does not plan the next run after the usual five minutes', () => {
		const once = failuresAfter(null, { now: NOW });
		expect(once).toEqual({ count: 1, at: NOW, blocked: 'retrying' });
		// The run just ended: half an hour, not five minutes.
		expect(autoPlan({ ...planning, failures: once })).toEqual({
			at: NOW + 30 * MIN,
			blocked: 'retrying'
		});
		const twice = failuresAfter(once, { now: NOW + 30 * MIN });
		expect(autoPlan({ ...planning, failures: twice, now: NOW + 30 * MIN })).toEqual({
			at: NOW + 30 * MIN + 120 * MIN,
			blocked: 'retrying'
		});
	});

	it('after three in a row it waits for a person: nothing is planned', () => {
		let failures = null;
		for (let i = 0; i < AUTO_MAX_FAILURES; i++) failures = failuresAfter(failures, { now: NOW });
		expect(failures).toEqual({ count: 3, at: NOW, blocked: 'error' });
		expect(autoPlan({ ...planning, failures })).toEqual({ at: null, blocked: 'error' });
		// And stays so, however often it is counted.
		expect(failuresAfter(failures, { now: NOW }).count).toBe(3);
		expect(autoPlan({ ...planning, failures, now: NOW + 100 * 24 * 60 * MIN }).at).toBeNull();
	});

	it('a failure another try cannot mend waits for a person at once', () => {
		const final = failuresAfter(null, { now: NOW, final: true });
		expect(final).toEqual({ count: 3, at: NOW, blocked: 'error' });
		expect(autoPlan({ ...planning, failures: final }).at).toBeNull();
	});

	it('a write restarts the quiet time, but never brings the next try forward', () => {
		const once = failuresAfter(null, { now: NOW });
		// Ten minutes after the failure: still at the half hour.
		expect(autoPlan({ ...planning, failures: once, now: NOW + 10 * MIN }).at).toBe(NOW + 30 * MIN);
		// Twenty-eight minutes after: the quiet time is the later of the two.
		expect(autoPlan({ ...planning, failures: once, now: NOW + 28 * MIN }).at).toBe(NOW + 33 * MIN);
		// Long after (the tab was closed): after the quiet time, as usual.
		expect(autoPlan({ ...planning, failures: once, now: NOW + 600 * MIN }).at).toBe(
			NOW + 605 * MIN
		);
	});

	it('stopped because the credits would not last: paced the same, and said as that', () => {
		const held = failuresAfter(null, { now: NOW, held: 'credits' });
		expect(held).toEqual({ count: 1, at: NOW, blocked: 'credits' });
		expect(autoPlan({ ...planning, failures: held })).toEqual({
			at: NOW + 30 * MIN,
			blocked: 'credits'
		});
	});

	it('plans nothing while the newest increment waits for a person, whatever else', () => {
		for (const stalled of /** @type {const} */ (['refused', 'unknown'])) {
			expect(autoPlan({ ...planning, stalled })).toEqual({ at: null, blocked: stalled });
			expect(
				autoPlan({ ...planning, stalled, failures: failuresAfter(null, { now: NOW }) })
			).toEqual({ at: null, blocked: stalled });
		}
	});

	it('plans nothing when it is off, nothing is unsaved, a backup runs, or for a reader', () => {
		expect(autoPlan({ ...planning, auto: false })).toEqual({ at: null, blocked: '' });
		for (const facts of [{ unsaved: 0 }, { running: true }, { reader: true }]) {
			expect(autoPlan({ ...planning, ...facts }).at).toBeNull();
		}
	});
});

describe('failuresFrom', () => {
	it('reads back what was kept on the device', () => {
		const kept = JSON.parse(JSON.stringify(failuresAfter(null, { now: NOW })));
		expect(failuresFrom(kept)).toEqual({ count: 1, at: NOW, blocked: 'retrying' });
		expect(failuresFrom({ count: 9, at: NOW })).toEqual({ count: 3, at: NOW, blocked: 'error' });
		expect(failuresFrom({ count: 1, at: NOW, blocked: 'credits' })?.blocked).toBe('credits');
	});

	it('takes nothing that is no count', () => {
		for (const no of [null, 'x', {}, { count: 0, at: NOW }, { count: 1 }, { count: 1.5, at: 1 }]) {
			expect(failuresFrom(no)).toBeNull();
		}
		// A word it does not know is not shown as one.
		expect(failuresFrom({ count: 1, at: NOW, blocked: 'x' })?.blocked).toBe('retrying');
	});
});
