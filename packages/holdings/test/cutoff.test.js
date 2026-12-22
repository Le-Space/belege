// SPDX-License-Identifier: AGPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cutoffAt, countsBy, earlierDates, isTimeZone, localDay } from '../src/index.js';

test('the end of 31 Dec in Berlin is 22:59:59 UTC, of 30 Jun 21:59:59 UTC', () => {
	const w = cutoffAt({ date: '2026-12-31' });
	assert.equal(w.instant, '2026-12-31T22:59:59Z');
	assert.equal(w.time, '23:59:59');
	assert.equal(w.timeZone, 'Europe/Berlin');
	assert.equal(w.ms, Date.parse('2026-12-31T22:59:59.999Z'));
	assert.equal(cutoffAt({ date: '2026-06-30' }).instant, '2026-06-30T21:59:59Z');
});

test('another time zone and cut-off time', () => {
	assert.equal(
		cutoffAt({ date: '2026-12-31', timeZone: 'America/New_York' }).instant,
		'2027-01-01T04:59:59Z'
	);
	assert.equal(
		cutoffAt({ date: '2026-03-31', time: '18:00', timeZone: 'Asia/Tokyo' }).instant,
		'2026-03-31T09:00:00Z'
	);
	assert.equal(cutoffAt({ date: '2026-12-31', timeZone: 'UTC' }).instant, '2026-12-31T23:59:59Z');
});

test('a wall time skipped by the clock change is read with the offset before it', () => {
	// 29 Mar 2026, Berlin: 02:00 → 03:00
	assert.equal(cutoffAt({ date: '2026-03-29', time: '02:30:00' }).instant, '2026-03-29T01:30:00Z');
	// 25 Oct 2026, Berlin: 02:30 happens twice; the earlier counts
	assert.equal(cutoffAt({ date: '2026-10-25', time: '02:30:00' }).instant, '2026-10-25T00:30:00Z');
});

test('bad input is refused', () => {
	assert.throws(() => cutoffAt({ date: '2026-02-30' }), /bad date/);
	assert.throws(() => cutoffAt({ date: '2026-12-31', time: '24:00' }), /bad time/);
	assert.throws(() => cutoffAt({ date: '2026-12-31', timeZone: 'Mars/Olympus' }), /time zone/);
	assert.equal(isTimeZone('Europe/Berlin'), true);
	assert.equal(isTimeZone('nowhere'), false);
});

test('a movement counts by its instant, or by its day where it has no time', () => {
	const c = cutoffAt({ date: '2026-12-31' });
	assert.equal(countsBy({ at: '2026-12-31T22:59:59.999Z' }, c), true);
	assert.equal(countsBy({ at: '2026-12-31T23:30:00Z' }, c), false, '00:30 on 1 Jan in Berlin');
	assert.equal(countsBy({ day: '2026-12-31' }, c), true);
	assert.equal(countsBy({ day: '2027-01-01' }, c), false);
	assert.equal(localDay('2026-12-31T23:30:00Z', 'Europe/Berlin'), '2027-01-01');
});

test('the earlier dates of a fiscal year not ending on 31 Dec', () => {
	assert.deepEqual(earlierDates('2026-06-30', 2024), ['2025-06-30', '2024-06-30']);
	assert.deepEqual(earlierDates('2028-02-29', 2027), ['2027-02-28']);
	assert.deepEqual(earlierDates('2026-12-31', 2026), []);
});
