// SPDX-License-Identifier: AGPL-3.0-or-later
// Coinbase's hosted facilitator for Base (src/x402/cdp.js): the token it is asked with, what of it the
// server learns, and that nothing else changes. No network: keys are made for the test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';

import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

import {
	CDP_FACILITATOR_URL,
	CDP_NETWORK,
	SETTLE_FAILED,
	cdpForBase,
	cdpJwt,
	cdpSigner,
	createX402
} from '../../src/x402/index.js';
import { facilitatorStub, offline, paying, payment, required, serve, settlement } from './serve.js';

const payTo = '0x1111111111111111111111111111111111111111';
/** A made-up key in an error's URL, to see that it reaches no log and no answer. Put together here, so a secret scanner does not take it for one. */
const MADE_UP = 'made-up-0123456789'.repeat(2);
/** The first line of a PEM, likewise put together: the test's "key" below is not one. */
const PEM_HEAD = ['-----BEGIN', 'PRIVATE', 'KEY-----'].join(' ');

/** An Ed25519 API key as the CDP portal hands it out: base64 of seed and public key. */
function ed25519Key() {
	const { privateKey, publicKey } = generateKeyPairSync('ed25519');
	const jwk = privateKey.export({ format: 'jwk' });
	const raw = [jwk.d, jwk.x].map((p) => Buffer.from(/** @type {string} */ (p), 'base64url'));
	return { secret: Buffer.concat(raw).toString('base64'), publicKey };
}

/** @param {string} jwt */
const parts = (jwt) => {
	const [h, c, s] = jwt.split('.');
	const json = (/** @type {string} */ p) => JSON.parse(Buffer.from(p, 'base64url').toString());
	return {
		header: json(h),
		claims: json(c),
		signed: Buffer.from(`${h}.${c}`),
		signature: Buffer.from(s, 'base64url')
	};
};

/** Coinbase's facilitator as a stub. Its GET /supported names far more than Base, as the real one does. */
const coinbase = (
	/** @type {{ verify?: () => Promise<any>, settle?: () => Promise<any> }} */ o = {}
) =>
	facilitatorStub({
		kinds: [
			{ x402Version: 1, scheme: 'exact', network: 'base' },
			{ x402Version: 2, scheme: 'exact', network: CDP_NETWORK },
			{ x402Version: 2, scheme: 'upto', network: CDP_NETWORK },
			{ x402Version: 2, scheme: 'exact', network: 'eip155:137' },
			{ x402Version: 2, scheme: 'exact', network: 'eip155:1' }
		],
		...o
	});

/** A route for five thousandths of a dollar on every network of a setup. @param {any} t @param {any} x */
const selling = (t, x) =>
	serve(t, [
		payment(x.server, {
			'POST /paid': {
				accepts: x.offers.map((/** @type {any} */ o) => x.accept(o.network, '$0.005'))
			}
		}),
		() => ({ ok: true })
	]);

test('the token of a request to Coinbase: signed with the API key, bound to method, host and path, two minutes', () => {
	const { secret, publicKey } = ed25519Key();
	const request = {
		keyId: 'key-id-0001',
		method: /** @type {const} */ ('POST'),
		host: 'api.cdp.coinbase.com',
		path: '/platform/v2/x402/settle'
	};
	const jwt = parts(cdpJwt({ ...request, signer: cdpSigner(secret), now: 1_800_000_000 }));
	const { nonce, ...header } = jwt.header;
	assert.deepEqual(header, { alg: 'EdDSA', kid: 'key-id-0001', typ: 'JWT' });
	assert.match(nonce, /^[0-9a-f]{32}$/);
	assert.deepEqual(jwt.claims, {
		sub: 'key-id-0001',
		iss: 'cdp',
		uris: ['POST api.cdp.coinbase.com/platform/v2/x402/settle'],
		iat: 1_800_000_000,
		nbf: 1_800_000_000,
		exp: 1_800_000_120
	});
	assert.ok(verify(null, jwt.signed, publicKey, jwt.signature));

	// an ECDSA key (PEM, P-256), also on one line with \n as an environment variable holds it: ES256, r || s
	const ec = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
	const pem = /** @type {string} */ (ec.privateKey.export({ format: 'pem', type: 'pkcs8' }));
	for (const text of [pem, pem.trim().replace(/\n/g, '\\n')]) {
		const es = parts(cdpJwt({ ...request, signer: cdpSigner(text) }));
		assert.equal(es.header.alg, 'ES256');
		assert.equal(es.signature.length, 64);
		const key = /** @type {any} */ ({
			key: createPublicKey(ec.privateKey),
			dsaEncoding: 'ieee-p1363'
		});
		assert.ok(verify('sha256', es.signed, key, es.signature));
	}

	// a value that is no key is refused by the variable's name; the value is in no error
	for (const bad of [
		'',
		'not-a-key-but-a-long-secret-text',
		Buffer.alloc(40, 7).toString('base64'),
		`${PEM_HEAD}\\nAAAAsecretAAAA\\n${PEM_HEAD.replace('BEGIN', 'END')}`
	])
		assert.throws(
			() => cdpSigner(bad),
			(/** @type {Error} */ e) =>
				/CDP_API_KEY_SECRET is neither/.test(e.message) &&
				(bad.length < 8 || !e.message.includes(bad)) &&
				!e.message.includes('secretAAAA')
		);
});

test('of all Coinbase supports, the server learns x402 v2 exact on Base only; when it does not answer, Base stays its own', async () => {
	const base = [{ x402Version: 2, scheme: 'exact', network: CDP_NETWORK }];
	/** @type {string[]} */
	const lines = [];
	const kinds = async (/** @type {any} */ client) =>
		(await cdpForBase(client, (l) => lines.push(l)).getSupported()).kinds;
	assert.deepEqual(await kinds(coinbase()), base);
	assert.deepEqual(lines, []);
	const url = `https://api.cdp.coinbase.com/platform/v2/x402/supported?key=${MADE_UP}`;
	const down = { getSupported: async () => Promise.reject(new Error(`fetch failed: ${url}`)) };
	assert.deepEqual(await kinds(down), base);
	const other = [{ x402Version: 2, scheme: 'exact', network: 'eip155:137' }];
	assert.deepEqual(await kinds(facilitatorStub({ kinds: other })), base);
	assert.equal(lines.length, 2);
	assert.match(lines[0], /did not answer at the start .*payments on Base fail until it does/s);
	assert.ok(!lines[0].includes(MADE_UP), 'a key in an error text does not reach the log');
	assert.match(lines[1], /does not list x402 v2 exact on eip155:8453/);
});

test("without the key Base is this server's; with it Coinbase settles Base and only Base", async (t) => {
	const relayerKey = generatePrivateKey();
	const evm = { payTo, relayerKey, fetch: offline };
	const settings = { networks: ['eip155:1', 'eip155:8453'], evm };
	const relayer = privateKeyToAccount(relayerKey).address;
	/** @type {string[]} */
	const lines = [];
	const log = (/** @type {string} */ l) => void lines.push(l);
	// empty values are no key (a line left empty), and say nothing
	const plain = await createX402({ ...settings, cdp: { keyId: '', keySecret: ' ' }, log });
	assert.deepEqual([plain.cdp, plain.hosted, lines], [false, {}, []]);
	assert.deepEqual(plain.relayers, { 'eip155:1': relayer, 'eip155:8453': relayer });
	const cdp = coinbase();
	const x = await createX402({ ...settings, cdp: { facilitator: cdp }, log });
	assert.deepEqual([x.cdp, x.hosted], [true, { [CDP_NETWORK]: CDP_FACILITATOR_URL }]);
	assert.deepEqual(x.relayers, { 'eip155:1': relayer });
	assert.deepEqual(
		x.gasRelayers.map((r) => r.network),
		['eip155:1'],
		'no relayer of this server on Base, so none to watch'
	);
	// the same offers either way
	const [a, b] = [await selling(t, plain), await selling(t, x)];
	const asked = required(await b.post('/paid'));
	assert.deepEqual(asked.accepts, required(await a.post('/paid')).accepts);
	const paid = await b.post('/paid', {}, paying(asked, asked.accepts[1]));
	assert.equal(paid.status, 200);
	assert.equal(settlement(paid).network, CDP_NETWORK);
	assert.deepEqual([cdp.seen.verified.length, cdp.seen.settled.length], [1, 1]);
	// a payment on Ethereum is this server's own to check: Coinbase is not asked
	assert.equal((await b.post('/paid', {}, paying(asked, asked.accepts[0]))).status, 402);
	assert.equal(cdp.seen.verified.length, 1);
	lines.length = 0;

	// half a key is a mistake, said before anything listens; a key without Base settles nothing, and says so
	const { secret } = ed25519Key();
	for (const half of [{ keyId: 'key-id-0001' }, { keySecret: secret }])
		await assert.rejects(createX402({ ...settings, cdp: half }), /go together/);
	await assert.rejects(
		createX402({ ...settings, cdp: { keyId: 'key-id-0001', keySecret: 'this-is-no-key-at-all' } }),
		(/** @type {Error} */ e) =>
			/CDP_API_KEY_SECRET is neither/.test(e.message) && !e.message.includes('this-is-no-key')
	);
	const noBase = await createX402({
		...settings,
		networks: ['eip155:1'],
		cdp: { keyId: 'key-id-0001', keySecret: secret },
		log
	});
	assert.deepEqual([noBase.cdp, noBase.hosted, lines.length], [false, {}, 1]);
	assert.match(lines[0], /eip155:8453 \(Base\) is not in PAY_NETWORKS/);
	assert.ok(!lines[0].includes('key-id-0001'));
});

test('Coinbase declines or does not answer: the payment fails, nothing is settled here instead, no text of its answer reaches the payer', async (t) => {
	/** @type {string[]} */
	const lines = [];
	const good = { isValid: true, payer: '0x2222222222222222222222222222222222222222' };
	/** @type {{ verify: () => Promise<any>, settle: () => Promise<any> }} */
	const acts = { verify: async () => good, settle: async () => ({ success: true }) };
	const cdp = coinbase({ verify: () => acts.verify(), settle: () => acts.settle() });
	// Base alone, with Coinbase's facilitator: this server needs no relayer key, and has none to fall back on
	const x = await createX402({
		networks: [CDP_NETWORK],
		evm: { payTo },
		cdp: { facilitator: cdp },
		log: (l) => lines.push(l)
	});
	assert.deepEqual([x.gasRelayers, x.relayers], [[], {}]);
	const { post } = await selling(t, x);
	const asked = required(await post('/paid'));
	const pay = async () => {
		const r = await post('/paid', {}, paying(asked, asked.accepts[0]));
		const all = `${await r.text()} ${[...r.headers].join(' ')} ${JSON.stringify(required(r))} ${JSON.stringify(settlement(r))}`;
		return { status: r.status, error: required(r).error, settled: settlement(r), all };
	};

	// declined by the screening: Coinbase answers 403 with a reason code, which the client throws
	const text = 'address 0x2222 is on list SECRET-LIST-NAME';
	acts.verify = () =>
		Promise.reject(
			Object.assign(new Error(`kyt_risk_detected: ${text}`), {
				name: 'VerifyError',
				statusCode: 403,
				invalidReason: 'kyt_risk_detected',
				invalidMessage: text
			})
		);
	const declined = await pay();
	assert.deepEqual([declined.status, declined.error], [402, 'kyt_risk_detected']);
	assert.ok(!declined.all.includes('SECRET-LIST-NAME'));
	assert.match(
		lines.join('\n'),
		/verify refused by the CDP facilitator on eip155:8453: .*kyt_risk_detected/
	);

	// not reachable: a fixed text for the payer, the cause (without a key) in the log
	acts.verify = () =>
		Promise.reject(new Error(`fetch failed: ${CDP_FACILITATOR_URL}/verify?token=${MADE_UP}`));
	const down = await pay();
	assert.deepEqual([down.status, down.error], [402, 'unexpected_verify_error']);
	assert.ok(!down.all.includes('fetch failed') && !down.all.includes(MADE_UP));
	assert.ok(!lines.join('\n').includes(MADE_UP));
	assert.equal(cdp.seen.settled.length, 0);

	// verified, then the settlement fails: no goods, and again only the fixed text
	acts.verify = async () => good;
	acts.settle = async () => ({
		success: false,
		errorReason: 'settle_exact_node_failure',
		errorMessage: `node https://rpc.example/v2/${MADE_UP} said no`,
		transaction: '',
		network: CDP_NETWORK
	});
	const unsettled = await pay();
	assert.equal(unsettled.status, 402);
	const { success, errorReason, errorMessage } = unsettled.settled;
	assert.deepEqual(
		[success, errorReason, errorMessage],
		[false, 'settle_exact_node_failure', SETTLE_FAILED]
	);
	assert.ok(!unsettled.all.includes('rpc.example'));
});

test('the real client: each request to Coinbase carries a token for exactly that request; the key is in no answer and no log', async (t) => {
	const { secret, publicKey } = ed25519Key();
	const keyId = '11111111-2222-4333-8444-555555555555';
	/** @type {string[]} */
	const lines = [];
	/** @type {{ url: string, method: string, authorization: string, body: any }[]} */
	const calls = [];
	// x402's client takes no fetch of its own: the process's is stood in for, and put back
	const realFetch = globalThis.fetch;
	t.after(() => void (globalThis.fetch = realFetch));
	globalThis.fetch = /** @type {any} */ (
		async (/** @type {any} */ input, /** @type {any} */ init) => {
			const url = String(input?.url ?? input);
			if (!url.startsWith(CDP_FACILITATOR_URL)) return realFetch(input, init);
			const authorization = new Headers(init?.headers).get('authorization') ?? '';
			const body = init?.body ? JSON.parse(init.body) : null;
			calls.push({ url, method: init?.method ?? 'GET', authorization, body });
			if (url.endsWith('/supported'))
				return Response.json({
					kinds: [{ x402Version: 2, scheme: 'exact', network: CDP_NETWORK }],
					extensions: [],
					signers: {}
				});
			const payer = '0x2222222222222222222222222222222222222222';
			if (url.endsWith('/verify')) return Response.json({ isValid: true, payer });
			const transaction = `0x${'cd'.repeat(32)}`;
			return Response.json({ success: true, transaction, network: CDP_NETWORK, payer });
		}
	);
	const x = await createX402({
		networks: [CDP_NETWORK],
		evm: { payTo },
		cdp: { keyId, keySecret: secret },
		log: (l) => lines.push(l)
	});
	const { post } = await selling(t, x);
	const unpaid = await post('/paid', { order: 'the body stays here' });
	const asked = required(unpaid);
	const paid = await post(
		'/paid',
		{ order: 'the body stays here' },
		paying(asked, asked.accepts[0])
	);
	assert.equal(paid.status, 200);
	assert.deepEqual(
		calls.map((c) => [c.method, c.url.slice(CDP_FACILITATOR_URL.length)]),
		[
			['GET', '/supported'],
			['POST', '/verify'],
			['POST', '/settle']
		]
	);
	for (const c of calls) {
		const jwt = parts(c.authorization.replace(/^Bearer /, ''));
		assert.equal(jwt.header.kid, keyId);
		const path = `/platform/v2/x402${c.url.slice(CDP_FACILITATOR_URL.length)}`;
		assert.deepEqual(jwt.claims.uris, [`${c.method} api.cdp.coinbase.com${path}`]);
		assert.ok(verify(null, jwt.signed, publicKey, jwt.signature));
	}
	const sent = JSON.stringify(calls.map((c) => c.body));
	assert.ok(!sent.includes('the body stays here'));
	const answers = [unpaid, paid].map(
		(r) => `${[...r.headers].join(' ')} ${JSON.stringify(required(r))}`
	);
	for (const text of [...answers, await unpaid.text(), await paid.text(), lines.join('\n'), sent])
		assert.ok(!text.includes(secret.slice(0, 24)) && !text.includes(keyId));
});
