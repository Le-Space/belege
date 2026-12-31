// SPDX-License-Identifier: AGPL-3.0-or-later
// A Bitcoin account key as a person types it or a read brings it along
// (#1203): what is refused, that no message repeats it, and that a read uses
// the key it was sent. The keys are the public test vectors' ("abandon …
// about"), the transactions made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { HDKey } from '@scure/bip32';

import {
	accountKeyFingerprints,
	accountKeyProblem,
	createWalletService,
	deriveAddress,
	keyFingerprint,
	parseAccountKey,
	parseExtendedKey
} from '../src/index.js';
import { btcTx, fakeBitcoinAddress, fakeEsplora } from './support/fake-esplora.js';

const ZPUB =
	'zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs';
const YPUB =
	'ypub6Ww3ibxVfGzLrAH1PNcjyAWenMTbbAosGNB6VvmSEgytSER9azLDWCxoJwW7Ke7icmizBMXrzBx9979FfaHxHcrArf3zbeJJJUZPf663zsP';
const XPUB =
	'xpub6BosfCnifzxcFwrSzQiqu2DBVTshkCXacvNsWGYJVVhhawA7d4R5WSWGFNbi8Aw6ZRc1brxMyWMzG3DSSSSoekkudhUd9yLb6qx39T9nMdj';
/** A private key of the same made-up kind, with a valid checksum. */
const privateKey = (/** @type {number} */ version) =>
	HDKey.fromMasterSeed(new Uint8Array(32).fill(7), { private: version, public: 0x0488b21e })
		.privateExtendedKey;
const SEED =
	'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

test('a public account key is taken; an xpub needs its address type', () => {
	assert.equal(accountKeyProblem(ZPUB), null);
	assert.equal(accountKeyProblem(` ${YPUB}\n`), null);
	assert.equal(accountKeyProblem(XPUB), 'type');
	assert.equal(accountKeyProblem(XPUB, 'p2pkh'), null);
	assert.equal(accountKeyProblem(XPUB, 'p2wpkh'), null);
	assert.equal(accountKeyProblem(XPUB, 'p2tr'), 'type');
	assert.equal(accountKeyProblem(ZPUB, 'p2pkh'), 'type');
});

test('private keys, seed phrases, typing mistakes and other text are told apart', () => {
	for (const version of [0x0488ade4, 0x049d7878, 0x04b2430c]) {
		const key = privateKey(version);
		assert.match(key, /^[xyz]prv/);
		assert.equal(accountKeyProblem(key), 'private');
		assert.equal(accountKeyProblem(`my key: ${key}`), 'private');
	}
	assert.equal(accountKeyProblem('ab'.repeat(32)), 'private');
	assert.equal(accountKeyProblem(SEED), 'seed');
	assert.equal(
		accountKeyProblem(
			SEED.split(' ')
				.map((w, i) => `${i + 1}. ${w}`)
				.join('\n')
		),
		'seed'
	);
	assert.equal(
		accountKeyProblem(
			SEED.split(' ')
				.map((w, i) => `${i + 1} ${w}`)
				.join(' ')
		),
		'seed'
	);
	assert.equal(accountKeyProblem(SEED.replaceAll(' ', '')), 'seed');
	assert.equal(accountKeyProblem(`${ZPUB.slice(0, -1)}t`), 'checksum');
	assert.equal(accountKeyProblem(ZPUB.slice(0, 80)), 'checksum');
	for (const other of ['', null, 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu', 'btc-0a1b2c3d']) {
		assert.equal(accountKeyProblem(other), 'format');
	}
});

test('one key written as xpub, ypub or zpub shares its fingerprints', () => {
	const z = accountKeyFingerprints(ZPUB);
	assert.equal(new Set(z).size, 3);
	assert.ok(z.includes(keyFingerprint(ZPUB)));
	assert.equal(z.filter((f) => accountKeyFingerprints(YPUB).includes(f)).length, 0);
});

test('a key sent along is checked, and no message repeats it', () => {
	assert.equal(parseAccountKey({ key: ZPUB }).lookAhead, 20);
	assert.equal(parseAccountKey({ key: XPUB, type: 'p2pkh', lookAhead: 100 }).lookAhead, 100);
	const bad = [
		ZPUB,
		[ZPUB],
		7,
		{},
		{ key: 7 },
		{ key: 'zpub' + 'x'.repeat(400) },
		{ key: XPUB },
		{ key: XPUB, type: 7 },
		{ key: ZPUB, type: 'p2pkh' },
		{ key: ZPUB, lookAhead: 19 },
		{ key: ZPUB, lookAhead: 201 },
		{ key: ZPUB, lookAhead: '100' },
		{ key: `${ZPUB.slice(0, -1)}t` },
		{ key: privateKey(0x04b2430c) },
		{ key: SEED }
	];
	for (const given of bad) {
		assert.throws(
			() => parseAccountKey(given),
			(/** @type {any} */ e) => {
				assert.equal(e.code, 'WALLET_KEY_INVALID');
				assert.equal(e.status, 400);
				assert.doesNotMatch(e.message, /zpub6|xpub6|zprv|abandon|xxxx/);
				return true;
			}
		);
	}
});

test('two wallets, each read with the key sent along; the keychain’s stays what it was', async () => {
	const address = (/** @type {string} */ key, /** @type {any} */ type, /** @type {number} */ i) => {
		const k = parseExtendedKey(key, type);
		return deriveAddress(k.account, k.type, 0, i);
	};
	const payer = fakeBitcoinAddress('a customer');
	const api = fakeEsplora({
		txs: [
			btcTx('to the first', 300, [[payer, 20_000]], [[address(ZPUB, undefined, 0), 11_000]]),
			btcTx('to the second', 301, [[payer, 30_000]], [[address(XPUB, 'p2pkh', 1), 22_000]]),
			btcTx('to the third', 302, [[payer, 40_000]], [[address(YPUB, undefined, 0), 33_000]])
		]
	});
	const service = createWalletService({
		fetch: api.fetch,
		bitcoinPauseMs: 0,
		sleep: async () => {},
		getZpub: async () => YPUB
	});
	const sync = (/** @type {string} */ key, /** @type {any} */ accountKey) =>
		service.sync({
			chain: 'bitcoin',
			address: keyFingerprint(key),
			endpoints: { api: api.url },
			...(accountKey ? { accountKey } : {})
		});
	const amounts = (/** @type {any} */ r) => r.entries.map((/** @type {any} */ e) => e.amount);

	const first = await sync(ZPUB, { key: ZPUB });
	assert.deepEqual([amounts(first), first.keyFrom], [['0.00011'], 'request']);
	const second = await sync(XPUB, { key: XPUB, type: 'p2pkh' });
	assert.deepEqual([amounts(second), second.keyFrom], [['0.00022'], 'request']);
	// Nothing of them stays: without a key the keychain's is read, and only its wallet.
	const third = await sync(YPUB, null);
	assert.deepEqual([amounts(third), third.keyFrom], [['0.00033'], 'keychain']);
	await assert.rejects(sync(ZPUB, null), { code: 'WALLET_KEY_CHANGED' });
	// Another wallet's key is not read for this one, and no chain is asked.
	const asked = api.calls.length;
	await assert.rejects(sync(ZPUB, { key: YPUB }), { code: 'WALLET_KEY_MISMATCH', status: 409 });
	assert.equal(api.calls.length, asked);
	for (const answer of [first, second, third]) {
		assert.doesNotMatch(JSON.stringify(answer), /[xyz]pub6/);
	}
	assert.ok(api.calls.every((url) => !/[xyz]pub6/.test(url)));
	await assert.rejects(service.sync({ chain: 'nyx', address: 'n1x', accountKey: { key: ZPUB } }), {
		code: 'WALLET_KEY_INVALID'
	});
});
