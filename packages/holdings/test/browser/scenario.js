// SPDX-License-Identifier: AGPL-3.0-or-later
// Holdings at a balance-sheet date in a browser: the cut-off in two time
// zones, both methods, an own transfer, a write-down and a write-up a year
// later. browser.test.js runs it in Node and in Chromium and compares.
import {
	balancesOn,
	cutoffAt,
	dailyBalances,
	holdingsAt,
	valuationSeries
} from '../../src/index.js';
import { mv } from '../support.js';

export default async function scenario() {
	const movements = [
		mv('Wallet A', 'FIL', '10', 4000, '2025-02-01T10:00:00Z'),
		mv('Wallet A', 'FIL', '10', 6000, '2025-03-01T10:00:00Z'),
		mv('Wallet A', 'FIL', '-5', -3000, '2025-04-01T10:00:00Z', { transfer: true }),
		mv('Wallet B', 'FIL', '5', 3000, '2025-04-01T10:02:00Z', { transfer: true }),
		mv('Wallet B', 'USDC', '1000', 92000, '2025-06-01'),
		mv('Wallet B', 'FIL', '2.5', 1000, '2025-12-31T23:30:00Z')
	];
	const rate = (/** @type {string} */ r) => ({ rate: r, source: 'kraken', at: 'x' });
	const series = valuationSeries({
		movements,
		method: 'fifo',
		dates: [
			{ cutoff: cutoffAt({ date: '2025-12-31' }), rates: { FIL: rate('4'), USDC: rate('0.95') } },
			{ cutoff: cutoffAt({ date: '2026-12-31' }), rates: { FIL: rate('9'), USDC: rate('0.85') } }
		]
	});
	const sold = holdingsAt({
		movements: [...movements, mv('Wallet A', 'FIL', '-5', -3500, '2025-05-01T10:00:00Z')],
		cutoff: cutoffAt({ date: '2025-12-31' })
	});
	const utc = holdingsAt({ movements, cutoff: cutoffAt({ date: '2025-12-31', timeZone: 'UTC' }) });
	const daily = dailyBalances({ movements, from: '2025-12-30', to: '2026-01-01' });
	const on = balancesOn({ movements, date: '2025-05-01' });
	// The same day, with a first appearance established: after it, and before it.
	const known = balancesOn({
		movements,
		date: '2025-05-01',
		accounts: [
			{ account: 'Wallet B', asset: 'USDC', start: { at: '2025-05-01T22:30:00Z' } },
			{ account: 'Wallet C', asset: 'FIL', start: { day: '2025-01-01' } }
		]
	});
	return {
		daily: daily.series.map((s) => [s.account, s.asset, s.days.map((d) => d.units)]),
		without: on.without.map((w) => [w.account, w.asset, w.reason]),
		known: known.without.map((w) => [w.account, w.asset, w.reason, w.start]),
		instants: series.map((v) => v.cutoff.instant),
		units: series.map((v) => v.assets.FIL.units),
		utcFil: utc.pools.find((p) => p.asset === 'FIL')?.units,
		rows: series[0].rows.map((r) => [r.account, r.asset, r.fifo.cost, r.fifo.value]),
		totals: series.map((v) => [v.total.value, v.total.writeDownNow, v.total.writeUp]),
		average: series.map((v) => v.byMethod.average.value),
		realised: sold.disposals.map((d) => [d.result.fifo, d.result.average]),
		transfers: utc.transfers.map((t) => [t.side, t.paired === t.units, t.cost.fifo, t.cost.average])
	};
}
