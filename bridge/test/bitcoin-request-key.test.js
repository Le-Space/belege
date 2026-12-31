// A Bitcoin wallet read with the account key the app sends along (#1203), over
// the bridge's HTTP: only with a token and from the app's origin, checked like
// any caller's input, and in no answer, no log and no printed line. The keys
// are the published test vectors', the transactions made up.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { deriveAddress, keyFingerprint, parseExtendedKey } from '@le-space/chains';
import { btcTx, fakeBitcoinAddress, fakeEsplora } from '@le-space/chains/testing/bitcoin';
import { startBridge } from '../src/index.js';
import { defaultConfig, saveConfig } from '../src/config.js';
import { memoryKeychain } from '../src/keychain.js';
import { request } from './support/http.js';

const APP = 'http://localhost:5173';
const ZPUB =
	'zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs';
const YPUB =
	'ypub6Ww3ibxVfGzLrAH1PNcjyAWenMTbbAosGNB6VvmSEgytSER9azLDWCxoJwW7Ke7icmizBMXrzBx9979FfaHxHcrArf3zbeJJJUZPf663zsP';
const XPUB =
	'xpub6BosfCnifzxcFwrSzQiqu2DBVTshkCXacvNsWGYJVVhhawA7d4R5WSWGFNbi8Aw6ZRc1brxMyWMzG3DSSSSoekkudhUd9yLb6qx39T9nMdj';
const receive = (/** @type {string} */ key, /** @type {any} */ type) => {
	const k = parseExtendedKey(key, type);
	return deriveAddress(k.account, k.type, 0, 0);
};

describe('POST /bitcoin/wallet with a key in the body', () => {
	/** @type {Awaited<ReturnType<typeof startBridge>>} */ let bridge;
	/** @type {string} */ let dir;
	/** @type {import('node:http').Server} */ let node;
	/** @type {string} */ let api;
	/** @type {string} */ let token;
	/** @type {string[]} */ const lines = [];
	/** @type {string[]} */ const answers = [];
	const keychain = memoryKeychain(JSON.stringify({ key: YPUB, type: 'p2sh-p2wpkh' }), 'bitcoin');
	const payer = fakeBitcoinAddress('a customer');
	const esplora = fakeEsplora({
		txs: [
			btcTx('first', 300, [[payer, 20_000]], [[receive(ZPUB, undefined), 11_000]]),
			btcTx('second', 301, [[payer, 30_000]], [[receive(XPUB, 'p2pkh'), 22_000]]),
			btcTx('third', 302, [[payer, 40_000]], [[receive(YPUB, undefined), 33_000]])
		]
	});

	before(async () => {
		node = http.createServer(async (req, res) => {
			const answer = await esplora.fetch(`${esplora.url}${String(req.url).replace(/^\/api/, '')}`);
			res.writeHead(answer.status, { 'content-type': 'application/json' });
			res.end(await answer.text());
		});
		await new Promise((done) => node.listen(0, '127.0.0.1', () => done(undefined)));
		api = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (node.address()).port}/api`;
		dir = await mkdtemp(join(tmpdir(), 'belege-bridge-btc-'));
		const configPath = join(dir, 'bridge.json');
		await saveConfig({ ...defaultConfig(), appOrigins: [APP] }, configPath);
		const keep = (/** @type {unknown[]} */ ...said) => void lines.push(JSON.stringify(said));
		bridge = await startBridge({
			legacyRoutes: true,
			node: false,
			configPath,
			keychain: memoryKeychain(null),
			bitcoinKeychain: keychain,
			bitcoinPauseMs: 0,
			walletLoopback: true,
			port: 0,
			print: keep,
			log: keep
		});
		const code = /Pairing code[^:]*: ([^\s"\\]+)/.exec(lines.join('\n'))?.[1];
		const paired = await request(bridge.address.port, '/pair', {
			method: 'POST',
			headers: { origin: APP },
			body: { code }
		});
		token = paired.json.token;
		assert.ok(token);
	});

	after(async () => {
		await bridge?.close();
		await new Promise((done) => node.close(done));
		await rm(dir, { recursive: true, force: true });
	});

	/** @param {any} body @param {Record<string, string>} [headers] */
	async function wallet(body, headers = { origin: APP, authorization: `Bearer ${token}` }) {
		const answer = await request(bridge.address.port, '/bitcoin/wallet', {
			method: 'POST',
			headers,
			body: { endpoints: { api }, ...body }
		});
		answers.push(answer.text + JSON.stringify(answer.headers));
		return answer;
	}
	const amounts = (/** @type {any} */ a) => a.json.entries.map((/** @type {any} */ e) => e.amount);

	test('no token or a foreign origin: refused, and no node is asked', async () => {
		const body = { address: keyFingerprint(ZPUB), accountKey: { key: ZPUB } };
		assert.equal((await wallet(body, { origin: APP })).status, 401);
		assert.equal(
			(await wallet(body, { origin: APP, authorization: `Bearer ${'A'.repeat(43)}` })).status,
			401
		);
		const foreign = await wallet(body, {
			origin: 'https://example.com',
			authorization: `Bearer ${token}`
		});
		assert.equal(foreign.status, 403);
		assert.equal(esplora.calls.length, 0);
	});

	test('two wallets by their own keys, the third by the keychain’s as before', async () => {
		const first = await wallet({ address: keyFingerprint(ZPUB), accountKey: { key: ZPUB } });
		assert.equal(first.status, 200, first.text);
		assert.deepEqual([amounts(first), first.json.keyFrom], [['0.00011'], 'request']);
		const second = await wallet({
			address: keyFingerprint(XPUB),
			accountKey: { key: XPUB, type: 'p2pkh', lookAhead: 25 }
		});
		assert.deepEqual([amounts(second), second.json.keyFrom], [['0.00022'], 'request']);
		const third = await wallet({ address: keyFingerprint(YPUB) });
		assert.deepEqual([amounts(third), third.json.keyFrom], [['0.00033'], 'keychain']);
		// A key sent once is not there the next time.
		const gone = await wallet({ address: keyFingerprint(ZPUB) });
		assert.deepEqual([gone.status, gone.json.code], [409, 'WALLET_KEY_CHANGED']);
	});

	test('a key of another wallet, and what is no public key, are refused', async () => {
		const asked = esplora.calls.length;
		const other = await wallet({ address: keyFingerprint(ZPUB), accountKey: { key: YPUB } });
		assert.deepEqual([other.status, other.json.code], [409, 'WALLET_KEY_MISMATCH']);
		for (const accountKey of [
			{ key: XPUB },
			{ key: `${ZPUB.slice(0, -1)}t` },
			{ key: ZPUB, lookAhead: 5000 },
			{ key: 'zprv' + ZPUB.slice(4) },
			{ key: 'abandon '.repeat(11) + 'about' },
			{}
		]) {
			const bad = await wallet({ address: keyFingerprint(ZPUB), accountKey });
			assert.deepEqual([bad.status, bad.json.code], [400, 'WALLET_KEY_INVALID'], bad.text);
		}
		// Not an object: the command's schema refuses it.
		assert.equal((await wallet({ address: keyFingerprint(ZPUB), accountKey: ZPUB })).status, 400);
		assert.equal(esplora.calls.length, asked);
	});

	test('no key in an answer, a log line, a request to the node or the bridge’s directory', async () => {
		const files = await Promise.all(
			(await readdir(dir, { recursive: true, withFileTypes: true }))
				.filter((f) => f.isFile())
				.map((f) => readFile(join(f.parentPath, f.name), 'utf8'))
		);
		assert.ok(answers.length > 10 && lines.length > 0 && files.length > 0);
		for (const text of [...answers, ...lines, ...esplora.calls, ...files]) {
			assert.doesNotMatch(text, /[xyz]pub6|zprv|abandon/);
		}
	});
});
