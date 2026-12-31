// SPDX-License-Identifier: AGPL-3.0-or-later
// The relayer's gas (src/x402/relayer-watch.js): who hears of it, and a dry network out of the offer.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { formatUnits, parseUnits } from 'viem';

import { createRelayerWatch, linesFrom, withoutPaused } from '../../src/x402/index.js';
import { required, serve } from './serve.js';

const ADDRESS = '0x1111111111111111111111111111111111111111';
const now = () => new Date('2026-11-06T10:00:00Z');
/** A relayer whose balances come from a list, one per check; an Error in the list is a failed read. */
const relayer = (/** @type {string} */ network, /** @type {(string | Error)[]} */ balances) => ({
	network,
	name: network === 'eip155:314' ? 'Filecoin' : 'Base',
	coin: network === 'eip155:314' ? 'FIL' : 'ETH',
	address: ADDRESS,
	balance: async () => {
		const b = balances.shift();
		if (b instanceof Error) throw b;
		return parseUnits(/** @type {string} */ (b), 18);
	}
});

test('below the warning line the caller hears of it once, below the pause line the network pauses, refilled it is back', async () => {
	/** @type {any[]} */
	const changes = [];
	/** @type {string[]} */
	const lines = [];
	const watch = createRelayerWatch({
		relayers: [
			relayer('eip155:8453', [
				'0.01',
				'0.0005',
				'0.0004',
				'0.00001',
				new Error('rpc down'),
				'0.005'
			])
		],
		onChange: async (c) => void changes.push(c),
		now,
		log: (l) => lines.push(l)
	});
	const seen = [];
	for (let i = 0; i < 6; i += 1) {
		await watch.check();
		seen.push([watch.info()['eip155:8453'].level, watch.paused('eip155:8453')]);
	}
	assert.deepEqual(seen, [
		['ok', false],
		['low', false],
		['low', false],
		['paused', true],
		['paused', true], // a failed read changes nothing
		['ok', false]
	]);
	assert.deepEqual(
		changes.map((c) => [c.was, c.level, c.balance]),
		[
			['unknown', 'ok', '0.01'],
			['ok', 'low', '0.0005'],
			['low', 'paused', '0.00001'],
			['paused', 'ok', '0.005']
		]
	);
	assert.deepEqual(changes[1], {
		network: 'eip155:8453',
		name: 'Base',
		coin: 'ETH',
		address: ADDRESS,
		balance: '0.0005',
		warn: '0.001',
		pause: '0.00005',
		was: 'ok',
		level: 'low'
	});
	assert.ok(
		lines.some((l) => /balance not read \(Error\); the last verdict \(paused\) stands/.test(l))
	);
	assert.deepEqual(watch.info()['eip155:8453'], {
		level: 'ok',
		balance: '0.005 ETH',
		checked: '2026-11-06T10:00:00.000Z'
	});
});

test('a balance in the coin is written as viem writes it', async () => {
	for (const units of [0n, 1n, 10n ** 18n, 123456789n * 10n ** 12n, 10n ** 24n + 5n]) {
		const watch = createRelayerWatch({
			relayers: [{ ...relayer('eip155:8453', []), balance: async () => units }],
			log: () => {}
		});
		await watch.check();
		assert.equal(watch.info()['eip155:8453'].balance, `${formatUnits(units, 18)} ETH`);
	}
});

test('the lines: defaults per network, from the environment, and refused when they make no sense', () => {
	assert.deepEqual(
		linesFrom({ RELAYER_WARN_EIP155_314: '1', RELAYER_PAUSE_EIP155_314: '' }, ['eip155:314']),
		{ 'eip155:314': { warn: '1', pause: undefined } }
	);
	const base = [relayer('eip155:8453', [])];
	const lines = (/** @type {any} */ l) => ({ relayers: base, lines: { 'eip155:8453': l } });
	assert.throws(() => createRelayerWatch(lines({ warn: 'viel' })), /RELAYER_WARN_EIP155_8453/);
	assert.throws(
		() => createRelayerWatch(lines({ warn: '0.001', pause: '0.01' })),
		/above RELAYER_WARN/
	);
	assert.throws(
		() => createRelayerWatch({ relayers: [relayer('eip155:999', [])] }),
		/no warning and pause line/
	);
});

test('a paused network leaves the 402, and a payment on it is refused before it is verified', async (t) => {
	const watch = createRelayerWatch({ relayers: [relayer('eip155:314', ['0.001'])], log: () => {} });
	await watch.check();
	let asked = 0;
	const offers = {
		x402Version: 2,
		accepts: [{ network: 'eip155:314' }, { network: 'hedera:mainnet' }]
	};
	const pay = (/** @type {any} */ _req, /** @type {any} */ res) => {
		asked += 1;
		res.setHeader('PAYMENT-REQUIRED', Buffer.from(JSON.stringify(offers)).toString('base64'));
		res.status(402).json({});
	};
	const { post } = await serve(t, [/** @type {any} */ (watch.guard(/** @type {any} */ (pay)))]);
	const unpaid = await post('/paid');
	assert.equal(unpaid.status, 402);
	assert.deepEqual(required(unpaid).accepts, [{ network: 'hedera:mainnet' }]);
	const on = (/** @type {string} */ network) => ({
		'PAYMENT-SIGNATURE': Buffer.from(
			JSON.stringify({ x402Version: 2, accepted: { scheme: 'exact', network }, payload: {} })
		).toString('base64')
	});
	const refused = await post('/paid', {}, on('eip155:314'));
	assert.deepEqual([refused.status, refused.headers.get('retry-after')], [503, '3600']);
	assert.equal(asked, 1, 'the payment on the paused network was not looked at');
	assert.equal((await post('/paid', {}, on('hedera:mainnet'))).status, 402);
	assert.equal(asked, 2);

	// nothing left to offer, or a header that cannot be read: left as it is
	const only = Buffer.from(JSON.stringify({ accepts: [{ network: 'eip155:314' }] })).toString(
		'base64'
	);
	assert.equal(
		withoutPaused(only, () => true),
		only
	);
	assert.equal(
		withoutPaused('not base64 json', () => true),
		'not base64 json'
	);
});
