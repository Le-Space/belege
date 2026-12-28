// SPDX-License-Identifier: AGPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { balancesOn, dailyBalances, daysBetween, MAX_DAYS, noBalanceReason } from '../src/index.js';
import { mv, units } from './support.js';

const movements = [
	mv('Wallet A', 'FIL', '10', 4000, '2026-02-27T10:00:00Z'),
	mv('Wallet A', 'FIL', '2.5', 1000, '2026-03-01T09:00:00Z'),
	mv('Wallet A', 'FIL', '-0.5', -150, '2026-03-02T23:30:00Z'), // 00:30 on 3 March in Berlin
	mv('Wallet B', 'USDC', '12.34', 1234, '2026-03-02'), // a day only
	mv('Wallet B', 'USDC', '-12.34', -1234, '2026-03-04T12:00:00Z')
];

test('the balance at the end of each day, the opening carried in', () => {
	const r = dailyBalances({ movements, from: '2026-03-01', to: '2026-03-04' });
	assert.deepEqual(r.days, ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04']);
	assert.deepEqual(
		r.series.map((s) => [s.account, s.asset, s.first]),
		[
			['Wallet A', 'FIL', '2026-02-27'],
			['Wallet B', 'USDC', '2026-03-02']
		]
	);
	const [fil, usdc] = r.series;
	assert.deepEqual(
		fil.days.map((d) => [d.units, d.count]),
		[
			[units('12.5', 18), 1],
			[units('12.5', 18), 0],
			[units('12', 18), 1],
			[units('12', 18), 0]
		]
	);
	assert.equal(fil.days[2].change, units('-0.5', 18));
	// before its first booking an account has no balance, not zero
	assert.deepEqual(
		usdc.days.map((d) => d.units),
		[null, units('12.34', 6), units('12.34', 6), '0']
	);
});

test('the day follows the books’ time zone', () => {
	const utc = dailyBalances({ movements, from: '2026-03-02', to: '2026-03-03', timeZone: 'UTC' });
	assert.deepEqual(
		utc.series[0].days.map((d) => d.units),
		[units('12', 18), units('12', 18)]
	);
	const berlin = dailyBalances({ movements, from: '2026-03-02', to: '2026-03-03' });
	assert.deepEqual(
		berlin.series[0].days.map((d) => d.units),
		[units('12.5', 18), units('12', 18)]
	);
});

test('a reported balance is checked on the day of its instant', () => {
	const r = dailyBalances({
		movements,
		from: '2026-03-01',
		to: '2026-03-04',
		balances: [
			{
				account: 'Wallet A',
				asset: 'FIL',
				units: units('12', 18),
				at: '2026-03-03T22:59:59.999Z', // the end of 3 March in Berlin
				source: 'explorer'
			},
			{
				account: 'Wallet B',
				asset: 'USDC',
				units: units('1', 6),
				at: '2026-03-04T22:00:00Z',
				source: 'manual',
				reason: 'read from the provider’s page'
			},
			{
				account: 'Wallet A',
				asset: 'FIL',
				units: '0',
				at: '2026-04-30T21:59:59.999Z', // outside the period
				source: 'explorer'
			}
		]
	});
	const [fil, usdc] = r.series;
	assert.deepEqual(
		fil.days.map((d) => d.checks.map((c) => c.ok)),
		[[], [], [true], []]
	);
	const off = usdc.days[3].checks[0];
	assert.equal(off.ok, false);
	assert.equal(off.difference, units('1', 6));
	assert.equal(off.reason, 'read from the provider’s page');
});

test('on one date: the balances, and who has none with the reason', () => {
	const r = balancesOn({
		movements,
		date: '2026-03-01',
		accounts: [{ account: 'Wallet C', asset: 'FIL', decimals: 18 }]
	});
	assert.equal(r.cutoff.instant, '2026-03-01T22:59:59Z');
	assert.deepEqual(
		r.rows.map((x) => [x.account, x.units]),
		[['Wallet A', units('12.5', 18)]]
	);
	assert.deepEqual(
		r.without.map((x) => [x.account, x.reason, x.first]),
		[
			['Wallet B', 'before-first', '2026-03-02'],
			['Wallet C', 'no-bookings', null]
		]
	);
});

test('an established first appearance tells "did not exist yet" from "history missing"', () => {
	const r = balancesOn({
		movements,
		date: '2026-03-01',
		accounts: [
			// Proven to start after the day: its first booking is its first appearance.
			{ account: 'Wallet B', asset: 'USDC', start: { day: '2026-03-02' } },
			// No booking, and nothing known of its start.
			{ account: 'Wallet C', asset: 'FIL', decimals: 18 },
			// First seen on the chain in January; the books have nothing of it.
			{ account: 'Wallet D', asset: 'FIL', start: { at: '2026-01-10T08:00:00Z' } },
			// Stated to exist since 23:30 UTC on 1 March: 2 March in Berlin, after the day.
			{ account: 'Wallet E', asset: 'FIL', start: { at: '2026-03-01T23:30:00Z' } }
		]
	});
	assert.deepEqual(
		r.without.map((x) => [x.account, x.reason, x.first, x.start]),
		[
			['Wallet B', 'not-yet', '2026-03-02', '2026-03-02'],
			['Wallet C', 'no-bookings', null, null],
			['Wallet D', 'history-missing', null, '2026-01-10'],
			['Wallet E', 'not-yet', null, '2026-03-02']
		]
	);
	// The books of Wallet A start on 27 February; the chain knows it since 1 February.
	const early = balancesOn({
		movements,
		date: '2026-02-15',
		accounts: [{ account: 'Wallet A', asset: 'FIL', start: { day: '2026-02-01' } }]
	});
	assert.deepEqual(
		early.without.map((x) => [x.account, x.reason, x.first, x.start]),
		[
			['Wallet A', 'history-missing', '2026-02-27', '2026-02-01'],
			['Wallet B', 'before-first', '2026-03-02', null]
		]
	);
	assert.equal(noBalanceReason('2026-01-31', '2026-02-27', '2026-02-01'), 'not-yet');
});

test('a period is checked', () => {
	assert.throws(() => daysBetween('2026-03-02', '2026-03-01'));
	assert.throws(() => daysBetween('2026-3-1', '2026-03-01'));
	assert.throws(() => daysBetween('2000-01-01', '2026-01-01'), new RegExp(String(MAX_DAYS)));
	assert.equal(daysBetween('2028-02-28', '2028-03-01').length, 3);
});
