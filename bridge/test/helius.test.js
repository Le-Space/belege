// SPDX-License-Identifier: AGPL-3.0-or-later
// `pnpm setup:helius`: the optional Helius key for own Solana wallets goes
// into the keychain only when Helius accepts it, is never printed, and
// GET /chains says only whether one is set up. The key is made up.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { createWalletService } from '@le-space/chains';
import { memoryKeychain } from '../src/keychain.js';
import { runHeliusSetup } from '../src/setup-helius.js';

const KEY = '00000000-0000-4000-8000-000000000000';

/** @param {string[]} hidden @param {string[]} [plain] */
const io = (hidden, plain = []) => {
	/** @type {string[]} */
	const printed = [];
	return {
		printed,
		io: {
			askHidden: async () => hidden.shift() ?? '',
			ask: async () => plain.shift() ?? '',
			print: (/** @type {string} */ line) => printed.push(line)
		}
	};
};

describe('pnpm setup:helius', () => {
	test('stores a key Helius accepts, never prints it', async () => {
		const keychain = memoryKeychain(null, 'helius');
		const { io: fake, printed } = io([KEY]);
		assert.equal(await runHeliusSetup({ io: fake, keychain, check: async () => 'ok' }), true);
		assert.equal(await keychain.read(), KEY);
		assert.ok(printed.some((l) => /Helius answers/.test(l)));
		assert.ok(printed.every((l) => !l.includes(KEY)));
	});

	test('a key Helius refuses, or not a UUID, is not stored', async () => {
		const keychain = memoryKeychain(null, 'helius');
		const refused = io([KEY]);
		assert.equal(
			await runHeliusSetup({ io: refused.io, keychain, check: async () => 'refused-key' }),
			false
		);
		assert.match(refused.printed.join('\n'), /did not accept/);
		let called = false;
		assert.equal(
			await runHeliusSetup({
				io: io(['not-a-key']).io,
				keychain,
				check: async () => {
					called = true;
					return 'ok';
				}
			}),
			false
		);
		assert.equal(called, false);
		await assert.rejects(keychain.read(), { code: 'KEYCHAIN_MISSING' });
	});

	test('Enter keeps the stored key; "-" deletes it after asking', async () => {
		const keychain = memoryKeychain(KEY, 'helius');
		const ok = async () => /** @type {const} */ ('ok');
		assert.equal(await runHeliusSetup({ io: io(['']).io, keychain, check: ok }), true);
		assert.equal(await runHeliusSetup({ io: io(['-'], ['n']).io, keychain, check: ok }), true);
		assert.equal(await keychain.read(), KEY);
		const del = io(['-'], ['y']);
		assert.equal(await runHeliusSetup({ io: del.io, keychain, check: ok }), false);
		await assert.rejects(keychain.read(), { code: 'KEYCHAIN_MISSING' });
	});
});

test('the wallet service says whether a Helius key is set up, never the key', async () => {
	const keychain = memoryKeychain(KEY, 'helius');
	const service = createWalletService({ heliusKey: () => keychain.read().catch(() => null) });
	assert.equal(await service.helius(), true);
	const none = createWalletService({ heliusKey: async () => null });
	assert.equal(await none.helius(), false);
	assert.ok(service.chains().some((c) => c.id === 'solana' && c.kind === 'solana'));
	assert.ok(!JSON.stringify(service.chains()).includes(KEY));
});
