// Which source answered a rate, in the bridge's log: one line per burst, by
// asset with its days and sources; a period as one line. Made-up days.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { createMissLog, createRateLog, rangeLine } from '../src/rate-log.js';

/** A timer to run by hand. */
function handTimer() {
	/** @type {(() => void) | null} */
	let due = null;
	return {
		setTimer: (/** @type {() => void} */ run) => {
			due = run;
			return run;
		},
		clearTimer: () => {
			due = null;
		},
		fire: () => {
			const run = due;
			due = null;
			run?.();
		}
	};
}

describe('the rate log', () => {
	test('a burst is one line once it is quiet: by asset, its days and sources', () => {
		/** @type {string[]} */
		const lines = [];
		const timer = handTimer();
		const rateLog = createRateLog((l) => void lines.push(l), timer);
		rateLog.report({ asset: 'XMR', date: '2025-07-03', source: 'kraken' });
		rateLog.report({ asset: 'XMR', date: '2025-07-01', source: 'kraken' });
		rateLog.report({ asset: 'XMR', date: '2025-07-02', source: 'cache', from: 'kraken' });
		rateLog.report({ asset: 'USD', date: '2025-07-02', source: 'ecb' });
		assert.deepEqual(lines, []);
		timer.fire();
		assert.deepEqual(lines, [
			'rates: 4 rates answered – XMR 3 (2025-07-01 … 2025-07-03; kraken 2, cache 1); USD 2025-07-02 ecb'
		]);
		timer.fire();
		assert.equal(lines.length, 1, 'nothing more to say');
	});

	test('a long burst says something at the latest after `most` answers', () => {
		/** @type {string[]} */
		const lines = [];
		const rateLog = createRateLog((l) => void lines.push(l), { ...handTimer(), most: 2 });
		rateLog.report({ asset: 'FIL', date: '2025-08-01', source: 'coingecko' });
		rateLog.report({ asset: 'FIL', date: '2025-08-02', source: 'coingecko' });
		assert.deepEqual(lines, [
			'rates: 2 rates answered – FIL 2 (2025-08-01 … 2025-08-02; coingecko 2)'
		]);
	});

	test('a moment asked: whether the price is of that moment or the day’s rate stood in', () => {
		/** @type {string[]} */
		const lines = [];
		const timer = handTimer();
		const rateLog = createRateLog((l) => void lines.push(l), timer);
		rateLog.report({ asset: 'BTC', date: '2025-08-01', source: 'kraken', precision: 'time' });
		timer.fire();
		rateLog.report({ asset: 'ETH', date: '2025-08-01', source: 'kraken', precision: 'time' });
		rateLog.report({
			asset: 'ETH',
			date: '2025-08-02',
			source: 'cache',
			from: 'kraken',
			precision: 'time'
		});
		rateLog.report({ asset: 'ETH', date: '2025-08-03', source: 'coingecko', precision: 'day' });
		timer.fire();
		assert.deepEqual(lines, [
			'rates: 1 rate answered – BTC 2025-08-01 kraken at time',
			'rates: 3 rates answered – ETH 3 (2025-08-01 … 2025-08-03; cache 1, coingecko 1, kraken 1; at time 2, day rate 1)'
		]);
	});

	test('a period: how many of its days had a rate, and from where', () => {
		assert.equal(
			rangeLine('FIL', '2025-06-01', '2025-06-10', [
				{ source: 'coingecko' },
				{ source: 'coingecko' },
				{ source: 'kraken' }
			]),
			'rates: FIL 2025-06-01 … 2025-06-10: 3 of 10 days (coingecko 2, kraken 1)'
		);
		assert.equal(
			rangeLine('FIL', '2025-06-01', '2025-06-01', []),
			'rates: FIL 2025-06-01 … 2025-06-01: 0 of 1 days'
		);
	});
});

describe('the log of tokens nobody prices', () => {
	test('one line per token with a count, by its contract: one symbol may be two tokens', () => {
		/** @type {string[]} */
		const lines = [];
		const timer = handTimer();
		const misses = createMissLog((l) => void lines.push(l), timer);
		const fake = { asset: 'FAKE', chain: 'base', contract: `0x${'12'.repeat(20)}` };
		for (let i = 0; i < 30; i++) misses.miss(fake);
		misses.miss({ ...fake, contract: `0x${'ab'.repeat(20)}` });
		misses.miss({ asset: 'NOPE' });
		assert.deepEqual(lines, []);
		timer.fire();
		assert.deepEqual(lines, [
			'rates: no rate source for FAKE (base 0x1212…1212), asked 30 times',
			'rates: no rate source for FAKE (base 0xabab…abab), asked once',
			'rates: no rate source for NOPE, asked once'
		]);
		timer.fire();
		assert.equal(lines.length, 3, 'nothing more to say');
	});
});
