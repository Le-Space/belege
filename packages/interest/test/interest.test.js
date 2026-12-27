// SPDX-License-Identifier: AGPL-3.0-or-later
// Interest line by line. Every figure is made up and checked by hand in the
// comments.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, interestDays, interestLines, isLeapYear, lineInterest } from '../src/index.js';

// Erika Mustermann lends Beispiel UG 1.500,00 € on 10.03., 600,00 € on 02.05.,
// gets 1.000,00 € back on 15.07. and 300,00 € on 20.09.; 3 % a year.
const movements = [
	{ date: '2026-03-10', cents: 150000 },
	{ date: '2026-05-02', cents: 60000 },
	{ date: '2026-07-15', cents: -100000 },
	{ date: '2026-09-20', cents: -30000 }
];
const rates = [{ from: '2026-01-01', percent: '3' }];
const year = { from: '2026-01-01', to: '2026-12-31' };

test('days: both ends counted; 30/360 takes every month as 30', () => {
	assert.equal(interestDays('2026-03-11', '2026-05-02', 'act/act'), 53);
	assert.equal(interestDays('2026-03-11', '2026-05-02', '30/360'), 52);
	assert.equal(interestDays('2026-01-01', '2026-12-31', '30/360'), 360);
	assert.equal(interestDays('2026-01-01', '2026-12-31', 'act/365'), 365);
	assert.equal(interestDays('2028-01-01', '2028-12-31', 'act/act'), 366);
	// February's last day is the 30th, the 31st too: February 30 days, the 31st none.
	assert.equal(interestDays('2026-02-01', '2026-02-28', '30/360'), 30);
	assert.equal(interestDays('2028-02-01', '2028-02-29', '30/360'), 30);
	assert.equal(interestDays('2026-03-31', '2026-03-31', '30/360'), 0);
	assert.equal(addDays('2026-12-31', 1), '2027-01-01');
	assert.equal(isLeapYear(2028), true);
	assert.equal(isLeapYear(2100), false);
});

test('one line: balance × rate × days / basis, half a cent away from zero', () => {
	// 150.000 × 3 % × 53 / 365 = 653,42… cents
	assert.equal(lineInterest(150000, '3', 53, 365), 653);
	// 100.000 × 2,5 % × 73 / 365 = 500 cents exactly
	assert.equal(lineInterest(100000, '2.5', 73, 365), 500);
	assert.equal(lineInterest(100000, '2,5', 73, 365), 500);
	// 1 cent short of a half and a half: 0,4999… → 0; 0,5 → 1
	assert.equal(lineInterest(365, '5', 10, 365), 1); // 0,5
	assert.equal(lineInterest(364, '5', 10, 365), 0); // 0,4986
	assert.equal(lineInterest(-5000, '3', 30, 365), 0);
	assert.equal(lineInterest(5000, '0', 30, 365), 0);
	assert.throws(() => lineInterest(5000, 'three', 30, 365), /Not a rate/);
});

test('the year, real days, the day money comes bears none and the day it goes still does', () => {
	const r = interestLines({
		movements,
		rates,
		...year,
		dayCount: 'act/act',
		dayOfChange: 'excluded'
	});
	assert.deepEqual(
		r.lines.map((l) => [l.from, l.to, l.days, l.balanceCents, l.interestCents]),
		[
			['2026-01-01', '2026-03-10', 69, 0, 0],
			// 150.000 × 3 % × 53 / 365 = 653,42
			['2026-03-11', '2026-05-02', 53, 150000, 653],
			// 210.000 × 3 % × 74 / 365 = 1.277,26
			['2026-05-03', '2026-07-15', 74, 210000, 1277],
			// 110.000 × 3 % × 67 / 365 = 605,75
			['2026-07-16', '2026-09-20', 67, 110000, 606],
			// 80.000 × 3 % × 102 / 365 = 670,68
			['2026-09-21', '2026-12-31', 102, 80000, 671]
		]
	);
	assert.equal(
		r.lines.reduce((n, l) => n + l.days, 0),
		365
	);
	assert.equal(r.interestCents, 653 + 1277 + 606 + 671);
	assert.equal(r.closingCents, 80000);
	assert.equal(r.openingCents, 0);
	assert.equal(r.missingRate, false);
	assert.ok(r.lines.every((l) => l.basis === 365 && l.percent === '3'));
});

test('the day of a change included: a day earlier each', () => {
	const r = interestLines({
		movements,
		rates,
		...year,
		dayCount: 'act/act',
		dayOfChange: 'included'
	});
	assert.deepEqual(
		r.lines.map((l) => [l.from, l.to, l.days, l.balanceCents]),
		[
			['2026-01-01', '2026-03-09', 68, 0],
			['2026-03-10', '2026-05-01', 53, 150000],
			['2026-05-02', '2026-07-14', 74, 210000],
			['2026-07-15', '2026-09-19', 67, 110000],
			['2026-09-20', '2026-12-31', 103, 80000]
		]
	);
});

test('30/360: the same movements, months of 30 days over 360', () => {
	const r = interestLines({
		movements,
		rates,
		...year,
		dayCount: '30/360',
		dayOfChange: 'excluded'
	});
	assert.deepEqual(
		r.lines.map((l) => [l.days, l.basis, l.interestCents]),
		[
			[70, 360, 0],
			// 150.000 × 3 % × 52 / 360 = 650
			[52, 360, 650],
			// 210.000 × 3 % × 73 / 360 = 1.277,5
			[73, 360, 1278],
			// 110.000 × 3 % × 65 / 360 = 595,83
			[65, 360, 596],
			// 80.000 × 3 % × 100 / 360 = 666,67
			[100, 360, 667]
		]
	);
	assert.equal(
		r.lines.reduce((n, l) => n + l.days, 0),
		360
	);
});

test('a rate changed in the year starts a new line; before the first rate nothing is computed', () => {
	const r = interestLines({
		movements: [{ date: '2025-12-01', cents: 100000 }],
		rates: [
			{ from: '2026-02-01', percent: '2' },
			{ from: '2026-07-01', percent: '4' }
		],
		...year,
		dayCount: 'act/365',
		dayOfChange: 'excluded'
	});
	assert.deepEqual(
		r.lines.map((l) => [l.from, l.to, l.days, l.percent, l.interestCents]),
		[
			['2026-01-01', '2026-01-31', 31, null, null],
			// 100.000 × 2 % × 150 / 365 = 821,92
			['2026-02-01', '2026-06-30', 150, '2', 822],
			// 100.000 × 4 % × 184 / 365 = 2.016,44
			['2026-07-01', '2026-12-31', 184, '4', 2016]
		]
	);
	assert.equal(r.missingRate, true);
	assert.equal(r.interestCents, 2838);
	assert.equal(r.openingCents, 100000);
});

test('no rate at all: lines without interest, and the result says a rate is missing', () => {
	const r = interestLines({
		movements,
		rates: [],
		...year,
		dayCount: 'act/act',
		dayOfChange: 'excluded'
	});
	assert.equal(r.missingRate, true);
	assert.equal(r.interestCents, 0);
	assert.ok(r.lines.every((l) => l.interestCents === null && l.percent === null));
	// Without a balance nothing is missing.
	const none = interestLines({
		movements: [],
		rates: [],
		...year,
		dayCount: 'act/act',
		dayOfChange: 'excluded'
	});
	assert.equal(none.missingRate, false);
});

test('"zinslos" is a rate of 0: computed, nothing missing', () => {
	const r = interestLines({
		movements,
		rates: [{ from: '2026-01-01', percent: 0 }],
		...year,
		dayCount: 'act/act',
		dayOfChange: 'excluded'
	});
	assert.equal(r.missingRate, false);
	assert.equal(r.interestCents, 0);
});

test('act/act across New Year: two lines, 365 and 366', () => {
	const r = interestLines({
		movements: [{ date: '2027-11-30', cents: 100000 }],
		rates: [{ from: '2027-01-01', percent: '3' }],
		from: '2027-12-01',
		to: '2028-01-31',
		dayCount: 'act/act',
		dayOfChange: 'excluded'
	});
	assert.deepEqual(
		r.lines.map((l) => [l.from, l.to, l.days, l.basis, l.interestCents]),
		[
			// 100.000 × 3 % × 31 / 365 = 254,79
			['2027-12-01', '2027-12-31', 31, 365, 255],
			// 100.000 × 3 % × 31 / 366 = 254,10
			['2028-01-01', '2028-01-31', 31, 366, 254]
		]
	);
});

test('repaid more than lent: a balance below zero bears no interest', () => {
	const r = interestLines({
		movements: [
			{ date: '2026-01-10', cents: 50000 },
			{ date: '2026-02-10', cents: -60000 }
		],
		rates,
		from: '2026-01-01',
		to: '2026-03-31',
		dayCount: 'act/365',
		dayOfChange: 'excluded'
	});
	assert.deepEqual(
		r.lines.map((l) => [l.balanceCents, l.interestCents]),
		[
			[0, 0],
			// 50.000 × 3 % × 31 / 365 = 127,40
			[50000, 127],
			[-10000, 0]
		]
	);
	assert.equal(r.closingCents, -10000);
});

test('two movements on one day are one change; an opening balance from before', () => {
	const r = interestLines({
		movements: [
			{ date: '2026-06-30', cents: 20000 },
			{ date: '2026-06-30', cents: -5000 }
		],
		rates,
		from: '2026-06-01',
		to: '2026-07-31',
		dayCount: 'act/365',
		dayOfChange: 'excluded',
		openingCents: 100000
	});
	assert.deepEqual(
		r.lines.map((l) => [l.from, l.to, l.balanceCents]),
		[
			['2026-06-01', '2026-06-30', 100000],
			['2026-07-01', '2026-07-31', 115000]
		]
	);
});

test('what is not a day, a rule or an integer is refused', () => {
	const ok = {
		movements,
		rates,
		...year,
		dayCount: /** @type {const} */ ('act/act'),
		dayOfChange: /** @type {const} */ ('excluded')
	};
	assert.throws(() => interestLines({ ...ok, from: '2026-02-30' }), /Not a day/);
	assert.throws(() => interestLines({ ...ok, to: '2025-12-31' }), /ends before/);
	assert.throws(
		() => interestLines({ ...ok, dayCount: /** @type {any} */ ('act/360') }),
		/day count/
	);
	assert.throws(
		() => interestLines({ ...ok, dayOfChange: /** @type {any} */ ('') }),
		/day of a change/
	);
	assert.throws(
		() => interestLines({ ...ok, movements: [{ date: '2026-01-01', cents: 1.5 }] }),
		/integer/
	);
});
