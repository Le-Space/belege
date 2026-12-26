// The launcher against a fake contract and a fake Phala: a start is
// provisioned, the env is taken only when signed by a key of the books, the
// quote becomes register_bridge, the secrets sealed to the attested VM are
// held for it, a stop deletes the VM, a start nobody finishes is given up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { base58 } from '@scure/base';

import {
	START_TIMEOUT_MS,
	createLauncher,
	envMessage,
	secretsMessage,
	verifyEd25519
} from '../src/launcher.js';
import { launcherServer } from '../src/server.js';

function keypair() {
	const { publicKey, privateKey } = generateKeyPairSync('ed25519');
	const raw = publicKey.export({ format: 'der', type: 'spki' }).subarray(12);
	return {
		publicKey: `ed25519:${base58.encode(raw)}`,
		/** @param {string} m */
		sign: (m) => sign(null, Buffer.from(m), privateKey).toString('base64')
	};
}

/** @param {{ legacyFetch?: boolean }} [options] */
function world(options = {}) {
	const books = keypair();
	/** @type {any[]} */
	const open = [];
	/** @type {any[]} */
	const calls = [];
	let t = 1_000_000;
	const near = /** @type {any} */ ({
		requests: async () => open,
		keyBelongsTo: async (/** @type {string} */ owner, /** @type {string} */ key) =>
			owner === 'books-a.testnet' && key === books.publicKey,
		registerBridge: async (/** @type {any} */ a) => {
			calls.push(['register', a]);
			open.length = 0;
		},
		ack: async (/** @type {any} */ a) => {
			calls.push(['ack', a]);
			open.length = 0;
		}
	});
	const phala = /** @type {any} */ ({
		provision: async (/** @type {any} */ body) => {
			calls.push(['provision', body.name]);
			return {
				appId: 'app1',
				composeHash: 'c'.repeat(64),
				envPublicKey: 'e'.repeat(64),
				kms: 'pha1-prod3',
				envKeySignature: 'f'.repeat(130)
			};
		},
		create: async (/** @type {any} */ a) => {
			calls.push(['create', a]);
			return { id: 'cvm_1' };
		},
		remove: async (/** @type {string} */ id) => calls.push(['remove', id]),
		collateral: async () => ({ tcb_info: '{}', pck_crl: 'aa' })
	});
	const launcher = createLauncher({
		near,
		phala,
		provisionBody: (b) => ({ name: `belege-bridge-${b.length}` }),
		...options,
		now: () => t,
		log: () => {}
	});
	return {
		books,
		open,
		calls,
		phala,
		launcher,
		/** @param {number} ms */
		advance: (ms) => (t += ms)
	};
}

const start = {
	books: 'books-a.testnet',
	request: { kind: 'Start', by: 'books-a.testnet', at_ms: '2000' }
};

test('the books sign what they hand over; ed25519 as NEAR keys are', () => {
	const k = keypair();
	const m = envMessage('books-a.testnet', '2000', 'abcd');
	assert.match(m, /^belege-bridge\/env\/1\nbooks-a\.testnet\n2000\n[0-9a-f]{64}$/);
	assert.equal(verifyEd25519(k.publicKey, m, k.sign(m)), true);
	assert.equal(verifyEd25519(k.publicKey, m + 'x', k.sign(m)), false);
	assert.equal(verifyEd25519('ed25519:nope', m, k.sign(m)), false);
});

const INTAKE = '0a'.repeat(32);
/** The VM's fetch key, and what the launcher is told of it. */
const FETCH_KEY = '0f'.repeat(32);
const FETCH_KEY_HASH = createHash('sha256').update(Buffer.from(FETCH_KEY, 'hex')).digest('hex');

test('a start: provision, signed env, VM, quote, register_bridge, sealed secrets', async () => {
	const w = world();
	w.open.push(start);
	await w.launcher.tick();
	assert.deepEqual(w.launcher.startInfo('books-a.testnet'), {
		at_ms: '2000',
		app_id: 'app1',
		compose_hash: 'c'.repeat(64),
		env_public_key: 'e'.repeat(64),
		kms: 'pha1-prod3',
		env_key_signature: 'f'.repeat(130),
		phase: 'waiting for env'
	});
	await w.launcher.tick();
	assert.equal(w.calls.filter((c) => c[0] === 'provision').length, 1, 'provisioned once');

	const env = 'ab'.repeat(40);
	const stranger = keypair();
	const bad = await w.launcher.uploadEnv('books-a.testnet', {
		at_ms: '2000',
		encrypted_env: env,
		public_key: stranger.publicKey,
		signature: stranger.sign(envMessage('books-a.testnet', '2000', env))
	});
	assert.equal(bad.status, 403, 'a key that is not the books’');
	const wrongStart = await w.launcher.uploadEnv('books-a.testnet', {
		at_ms: '1999',
		encrypted_env: env
	});
	assert.equal(wrongStart.status, 409);

	const ok = await w.launcher.uploadEnv('books-a.testnet', {
		at_ms: '2000',
		encrypted_env: env,
		public_key: w.books.publicKey,
		signature: w.books.sign(envMessage('books-a.testnet', '2000', env))
	});
	assert.equal(ok.status, 202);
	assert.deepEqual(w.calls.find((c) => c[0] === 'create')?.[1], {
		appId: 'app1',
		composeHash: 'c'.repeat(64),
		encryptedEnv: env
	});

	const q = await w.launcher.quote({
		books: 'books-a.testnet',
		start_at_ms: '2000',
		intake_key: INTAKE,
		fetch_key_hash: FETCH_KEY_HASH,
		quote: '0x0102',
		tcb_info: JSON.stringify({
			mrtd: 'aa',
			event_log: [{ imr: 3, event_type: 1, digest: 'd', event: 'e', event_payload: 'p', extra: 1 }]
		})
	});
	assert.equal(q.status, 200);
	const reg = w.calls.find((c) => c[0] === 'register')?.[1];
	assert.equal(reg.books, 'books-a.testnet');
	assert.equal(
		reg.intakeKeyHash,
		createHash('sha256').update(Buffer.from(INTAKE, 'hex')).digest('hex'),
		'the contract gets the hash of the key the VM showed'
	);
	assert.deepEqual(reg.attestation.quote, [1, 2]);
	assert.deepEqual(reg.attestation.tcb_info.event_log, [
		{ imr: 3, event_type: 1, digest: 'd', event: 'e', event_payload: 'p' }
	]);
	assert.deepEqual(w.launcher.state().running, { 'books-a.testnet': 'cvm_1' });

	// Phase 2: the browser sees the VM attested and seals the secrets to its key.
	assert.deepEqual(w.launcher.startInfo('books-a.testnet'), {
		at_ms: '2000',
		phase: 'attested',
		intake_key: INTAKE
	});
	assert.equal(w.launcher.secretsFor('books-a.testnet', '2000', FETCH_KEY), null, 'nothing yet');
	const sealed = '5e'.repeat(60);
	/** @param {any} who @param {string} message */
	const upload = (who, message) =>
		w.launcher.uploadSecrets('books-a.testnet', {
			at_ms: '2000',
			sealed,
			public_key: who.publicKey,
			signature: who.sign(message)
		});
	const right = secretsMessage('books-a.testnet', '2000', sealed);
	assert.equal((await upload(keypair(), right)).status, 403, 'a key that is not the books’');
	assert.equal(
		(await upload(w.books, envMessage('books-a.testnet', '2000', sealed))).status,
		403,
		'an env signature is not a secrets signature'
	);
	assert.equal((await upload(w.books, right)).status, 202);
	assert.deepEqual(w.launcher.secretsFor('books-a.testnet', '2000', FETCH_KEY), { sealed });
	assert.equal(
		w.launcher.secretsFor('books-a.testnet', '1999', FETCH_KEY),
		null,
		'only for its start'
	);
	assert.equal(w.launcher.secretsFor('books-a.testnet', '2000'), null, 'not without the fetch key');
	assert.equal(
		w.launcher.secretsFor('books-a.testnet', '2000', '1f'.repeat(32)),
		null,
		'not with another key'
	);
	assert.equal(
		w.launcher.secretsFor('books-a.testnet', '2000', FETCH_KEY_HASH),
		null,
		'the hash the launcher holds is not the key'
	);
	assert.equal((await upload(w.books, right)).status, 409, 'once');
});

test('secrets before the VM is attested are refused', async () => {
	const w = world();
	w.open.push(start);
	await w.launcher.tick();
	const sealed = '5e'.repeat(60);
	const r = await w.launcher.uploadSecrets('books-a.testnet', {
		at_ms: '2000',
		sealed,
		public_key: w.books.publicKey,
		signature: w.books.sign(secretsMessage('books-a.testnet', '2000', sealed))
	});
	assert.equal(r.status, 409);
});

test('a quote for another start is refused', async () => {
	const w = world();
	w.open.push(start);
	await w.launcher.tick();
	const r = await w.launcher.quote({
		books: 'books-a.testnet',
		start_at_ms: '2000',
		intake_key: INTAKE,
		quote: 'aa',
		tcb_info: {}
	});
	assert.equal(r.status, 409, 'no VM yet');
});

test('a stop deletes the VM and answers the request', async () => {
	const w = world();
	w.open.push(start);
	await w.launcher.tick();
	const env = 'cd'.repeat(10);
	await w.launcher.uploadEnv('books-a.testnet', {
		at_ms: '2000',
		encrypted_env: env,
		public_key: w.books.publicKey,
		signature: w.books.sign(envMessage('books-a.testnet', '2000', env))
	});
	w.open.length = 0;
	w.open.push({
		books: 'books-a.testnet',
		request: { kind: 'Stop', by: 'books-a.testnet', at_ms: '40000' }
	});
	await w.launcher.tick();
	assert.ok(w.calls.some((c) => c[0] === 'remove' && c[1] === 'cvm_1'));
	assert.deepEqual(w.calls.find((c) => c[0] === 'ack')?.[1], {
		books: 'books-a.testnet',
		atMs: '40000',
		outcome: 'stopped'
	});
});

test('a start nobody finishes is given up', async () => {
	const w = world();
	w.open.push(start);
	await w.launcher.tick();
	w.advance(START_TIMEOUT_MS + 1);
	await w.launcher.tick();
	assert.deepEqual(w.calls.find((c) => c[0] === 'ack')?.[1], {
		books: 'books-a.testnet',
		atMs: '2000',
		outcome: 'no env in time'
	});
	assert.equal(w.launcher.startInfo('books-a.testnet'), null);
});

/**
 * A world whose VM was created and whose secrets the books uploaded, up to the quote.
 *
 * @param {{ legacyFetch?: boolean }} [options]
 */
async function booted(options) {
	const w = world(options);
	w.open.push(start);
	await w.launcher.tick();
	const env = 'ab'.repeat(40);
	await w.launcher.uploadEnv('books-a.testnet', {
		at_ms: '2000',
		encrypted_env: env,
		public_key: w.books.publicKey,
		signature: w.books.sign(envMessage('books-a.testnet', '2000', env))
	});
	const sealed = '5e'.repeat(60);
	/** @param {object} [extra] what the quote names besides the intake key */
	const quoteAndUpload = async (extra = {}) => {
		const q = await w.launcher.quote({
			books: 'books-a.testnet',
			start_at_ms: '2000',
			intake_key: INTAKE,
			quote: '0x0102',
			tcb_info: {},
			...extra
		});
		if (q.status !== 200) return q;
		return w.launcher.uploadSecrets('books-a.testnet', {
			at_ms: '2000',
			sealed,
			public_key: w.books.publicKey,
			signature: w.books.sign(secretsMessage('books-a.testnet', '2000', sealed))
		});
	};
	return { ...w, sealed, quoteAndUpload };
}

test('a quote that names no fetch key is refused, or not a fetch key', async () => {
	const w = await booted();
	assert.equal((await w.quoteAndUpload()).status, 400);
	assert.equal((await w.quoteAndUpload({ fetch_key_hash: 'zz' })).status, 400);
	assert.equal(
		w.calls.filter((c) => c[0] === 'register').length,
		0,
		'nothing went to the contract'
	);
	assert.equal((await w.quoteAndUpload({ fetch_key_hash: FETCH_KEY_HASH })).status, 202);
});

test('an image from before the fetch key is served only when the launcher is told so', async () => {
	const w = await booted({ legacyFetch: true });
	assert.equal((await w.quoteAndUpload()).status, 202);
	assert.deepEqual(w.launcher.secretsFor('books-a.testnet', '2000'), { sealed: w.sealed });
});

test('the HTTP API hands the sealed secrets to the fetch key only', async () => {
	const w = await booted();
	assert.equal((await w.quoteAndUpload({ fetch_key_hash: FETCH_KEY_HASH })).status, 202);
	const server = launcherServer(w.launcher, { origins: [], log: () => {} });
	await new Promise((r) => server.listen(0, '127.0.0.1', () => r(undefined)));
	const url = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}/v1/bridge-secrets/books-a.testnet/2000`;
	try {
		assert.equal((await fetch(url)).status, 404, 'as if nothing were there');
		const wrong = await fetch(url, { headers: { authorization: `Bearer ${'1f'.repeat(32)}` } });
		assert.equal(wrong.status, 404);
		const right = await fetch(url, { headers: { authorization: `Bearer ${FETCH_KEY}` } });
		assert.equal(right.status, 200);
		assert.deepEqual(await right.json(), { sealed: w.sealed });
	} finally {
		server.close();
	}
});

test('the HTTP API logs why it refused a quote, and nothing from the quote', async () => {
	const w = await booted();
	/** @type {string[]} */
	const logged = [];
	const server = launcherServer(w.launcher, { origins: [], log: (l) => logged.push(l) });
	await new Promise((r) => server.listen(0, '127.0.0.1', () => r(undefined)));
	const url = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}/v1/bridge-quote`;
	try {
		// An image from before the fetch key: its quote names none.
		const res = await fetch(url, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				books: 'books-a.testnet',
				start_at_ms: '2000',
				intake_key: INTAKE,
				quote: '0x0102',
				tcb_info: {}
			})
		});
		assert.equal(res.status, 400);
		assert.deepEqual(logged, ['quote refused: HTTP 400 (bad fetch key)']);
	} finally {
		server.close();
	}
});

test('the HTTP API: CORS for the app only, a body limit, accounts checked', async () => {
	const w = world();
	w.open.push(start);
	await w.launcher.tick();
	const server = launcherServer(w.launcher, {
		origins: ['https://belege.example.com'],
		log: () => {}
	});
	await new Promise((r) => server.listen(0, '127.0.0.1', () => r(undefined)));
	const base = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`;
	try {
		const ok = await fetch(`${base}/v1/starts/books-a.testnet`, {
			headers: { origin: 'https://belege.example.com' }
		});
		assert.equal(ok.status, 200);
		assert.equal(ok.headers.get('access-control-allow-origin'), 'https://belege.example.com');
		assert.equal((await ok.json()).env_public_key, 'e'.repeat(64));
		const other = await fetch(`${base}/v1/starts/books-a.testnet`, {
			headers: { origin: 'https://evil.example.com' }
		});
		assert.equal(other.headers.get('access-control-allow-origin'), null);
		assert.equal((await fetch(`${base}/v1/starts/Not%20An%20Account`)).status, 400);
		assert.equal((await fetch(`${base}/v1/starts/books-b.testnet`)).status, 404);
		const big = await fetch(`${base}/v1/bridge-quote`, {
			method: 'POST',
			body: 'x'.repeat(5 * 1024 * 1024)
		}).catch(() => null);
		assert.ok(!big || big.status === 413);
	} finally {
		server.close();
	}
});

/** Brings the books' start to a registered VM (cvm_1). @param {ReturnType<typeof world>} w @param {string} atMs */
async function registered(w, atMs) {
	const env = 'ab'.repeat(40);
	await w.launcher.uploadEnv('books-a.testnet', {
		at_ms: atMs,
		encrypted_env: env,
		public_key: w.books.publicKey,
		signature: w.books.sign(envMessage('books-a.testnet', atMs, env))
	});
	const q = await w.launcher.quote({
		books: 'books-a.testnet',
		start_at_ms: atMs,
		intake_key: INTAKE,
		fetch_key_hash: FETCH_KEY_HASH,
		quote: '0x0102',
		tcb_info: '{}'
	});
	assert.equal(q.status, 200);
	const sealed = 'cd'.repeat(40);
	const r = await w.launcher.uploadSecrets('books-a.testnet', {
		at_ms: atMs,
		sealed,
		public_key: w.books.publicKey,
		signature: w.books.sign(secretsMessage('books-a.testnet', atMs, sealed))
	});
	assert.equal(r.status, 202);
}

test('testnet limits: VMs at once, a VM’s run time, the VM hours of a day', async () => {
	const hour = 3_600_000;
	const w = world({ limits: { maxVms: 1, maxDayMs: hour, maxRunMs: hour } });
	const acks = () => w.calls.filter((c) => c[0] === 'ack').map((c) => c[1].outcome);
	w.open.push(start);
	await w.launcher.tick();
	// A second books while the first runs: refused on chain, with the reason.
	w.open.push({
		books: 'books-b.testnet',
		request: { kind: 'Start', by: 'books-b.testnet', at_ms: '2100' }
	});
	await w.launcher.tick();
	assert.deepEqual(acks(), ['testnet limit: at most 1 bridges at once']);
	assert.equal(w.calls.filter((c) => c[0] === 'provision').length, 1);

	await registered(w, '2000');
	w.advance(hour - 1000);
	await w.launcher.tick();
	assert.ok(!w.calls.some((c) => c[0] === 'remove'), 'within its run time');
	w.advance(2000);
	await w.launcher.tick();
	assert.deepEqual(
		w.calls.filter((c) => c[0] === 'remove').map((c) => c[1]),
		['cvm_1'],
		'deleted after its run time'
	);
	assert.deepEqual(w.launcher.state().running, {});
	assert.equal(w.launcher.state().usedTodayMs, hour + 1000);

	// The day's hours are used: the next start is refused, without a VM.
	w.open.push({ ...start, request: { ...start.request, at_ms: '3000' } });
	await w.launcher.tick();
	assert.equal(acks().at(-1), "testnet limit: today's 1 VM hours are used");
	assert.equal(w.calls.filter((c) => c[0] === 'provision').length, 1);
});

test('without limits (mainnet, gated by mayStart) nothing is capped', async () => {
	const w = world({ mayStart: async (/** @type {string} */ b) => b === 'books-a.testnet' });
	w.open.push({
		books: 'books-b.testnet',
		request: { kind: 'Start', by: 'books-b.testnet', at_ms: '2100' }
	});
	await w.launcher.tick();
	assert.deepEqual(
		w.calls.filter((c) => c[0] === 'ack').map((c) => c[1].outcome),
		['no credits']
	);
	w.open.push(start);
	await w.launcher.tick();
	assert.equal(w.calls.filter((c) => c[0] === 'provision').length, 1);
	assert.equal(w.launcher.state().usedTodayMs, undefined);
});

test('after a restart the bridges’ VMs on Phala are found: counted, capped, stopped as the books’', async () => {
	const hour = 3_600_000;
	const w = world({ limits: { maxVms: 1, maxDayMs: 3 * hour, maxRunMs: hour } });
	const nameA = `belege-bridge-${'books-a.testnet'.length}`;
	const nameB = `belege-bridge-${'books-bb.testnet'.length}`;
	w.phala.list = async () => [
		{ id: 'cvm_old_a', name: nameA, createdMs: 1_000_000 - 10 * 60_000 },
		{ id: 'cvm_old_b', name: nameB, createdMs: null }
	];
	assert.equal(await w.launcher.recover(), 2);
	assert.deepEqual(w.launcher.state().found, { [nameA]: 'cvm_old_a', [nameB]: 'cvm_old_b' });
	assert.equal(w.launcher.state().usedTodayMs, 10 * 60_000, 'counted from its creation');

	// Another books over the cap: the found VMs are bridges at once.
	w.open.push({
		books: 'books-ccc.testnet',
		request: { kind: 'Start', by: 'books-ccc.testnet', at_ms: '2100' }
	});
	await w.launcher.tick();
	assert.deepEqual(
		w.calls.filter((c) => c[0] === 'ack').map((c) => c[1].outcome),
		['testnet limit: at most 1 bridges at once']
	);

	// The books' stop deletes its VM from before the restart.
	w.open.push({ ...start, request: { ...start.request, kind: 'Stop', at_ms: '2200' } });
	await w.launcher.tick();
	assert.deepEqual(
		w.calls.filter((c) => c[0] === 'remove').map((c) => c[1]),
		['cvm_old_a']
	);
	assert.equal(w.calls.filter((c) => c[0] === 'ack').at(-1)[1].outcome, 'stopped');

	// The other is deleted after its run time (counted from the restart, its creation unknown).
	w.advance(hour + 1);
	await w.launcher.tick();
	assert.deepEqual(
		w.calls.filter((c) => c[0] === 'remove').map((c) => c[1]),
		['cvm_old_a', 'cvm_old_b']
	);
	assert.equal(w.launcher.state().found, undefined);
});
