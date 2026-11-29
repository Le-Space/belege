// "Bridge on a confidential node" with auto-stop (#1059, phase 3): the secret
// `auto_stop` attest-live.mjs hands over (rootfs/test/auto-stop-secret.mjs,
// built with the app's own code), taken by the image's
// belege-bridge-auto-stop against the fake Aleph, and the try's wait for the
// VM's own FORGET (rootfs/test/wait-self-stop.mjs). Made-up keys, VMs and
// times; nothing is real.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import { addressOf, personalSign } from '../src/aleph-backup.js';
import { startFakeAleph } from './support/fake-aleph.js';

// The app's modules import @le-space/ledger, which the bridge's own install
// does not link (bridge.yml installs the bridge alone); the workflow links it
// next to them. Here it resolves to the workspace's package.
const LEDGER_BYTES = pathToFileURL(
	fileURLToPath(new URL('../../packages/ledger/src/bytes.js', import.meta.url))
).href;
registerHooks({
	resolve: (specifier, context, next) =>
		specifier === '@le-space/ledger/bytes'
			? { url: LEDGER_BYTES, shortCircuit: true }
			: next(specifier, context)
});
const { SELF_STOP_REASON, TRY_MAX_IDLE, TRY_MIN_IDLE, tryAutoStopSecret } = await import(
	'../rootfs/test/auto-stop-secret.mjs'
);
const { waitSelfStop } = await import('../rootfs/test/wait-self-stop.mjs');

const SCRIPT = fileURLToPath(new URL('../rootfs/files/belege-bridge-auto-stop', import.meta.url));
const API = 'https://api2.aleph.im';
const key = randomBytes(32).toString('hex');
const owner = addressOf(key);
const sign = (/** @type {string} */ payload) => personalSign(key, payload);
const vmOf = (/** @type {string} */ name) => createHash('sha256').update(name).digest('hex');

describe('auto-stop-secret.mjs: what the try hands over', () => {
	const vm = vmOf('made-up try vm');

	test('the idle minutes a try may ask for, a real INSTANCE hash, an https API', async () => {
		const base = { instance: vm, payer: owner, sender: owner, sign, apiHost: API };
		for (const idleMinutes of [TRY_MIN_IDLE - 1, TRY_MAX_IDLE + 1, 30.5, NaN]) {
			await assert.rejects(tryAutoStopSecret({ ...base, idleMinutes }), /idle minutes/);
		}
		await assert.rejects(
			tryAutoStopSecret({ ...base, instance: 'nope', idleMinutes: 15 }),
			/INSTANCE/
		);
		await assert.rejects(
			tryAutoStopSecret({ ...base, apiHost: 'http://api2.aleph.im', idleMinutes: 15 }),
			/https/
		);
	});

	test('the shape the app hands over: the setting, and a FORGET of exactly this VM with the fixed reason', async () => {
		const now = Date.parse('2026-01-15T10:00:00Z');
		const { secret, forgetHash } = await tryAutoStopSecret({
			instance: vm,
			payer: owner,
			sender: owner,
			idleMinutes: 15,
			sign,
			apiHost: API,
			now
		});
		const s = JSON.parse(secret);
		assert.deepEqual(Object.keys(s).sort(), [
			'dailyAt',
			'forget',
			'idleMinutes',
			'postponeUntil',
			'tz',
			'utcOffsetMinutes',
			'v'
		]);
		assert.equal(s.v, 1);
		assert.equal(s.idleMinutes, 15);
		assert.equal(s.dailyAt, null);
		assert.equal(s.postponeUntil, 0);
		assert.equal(s.forget.api, API);
		const m = s.forget.message;
		assert.equal(m.type, 'FORGET');
		assert.equal(m.sender, owner);
		assert.equal(m.chain, 'ETH');
		assert.equal(m.item_hash, forgetHash);
		assert.equal(m.item_hash, createHash('sha256').update(m.item_content).digest('hex'));
		assert.match(m.signature, /^0x[0-9a-f]{130}$/);
		assert.deepEqual(JSON.parse(m.item_content), {
			address: owner,
			time: now / 1000,
			hashes: [vm],
			aggregates: [],
			reason: 'belege: hosted bridge stopped itself'
		});
		assert.equal(SELF_STOP_REASON, 'belege: hosted bridge stopped itself');
		// What attest-live prints of it: the idle time and the FORGET's hash, never the message.
		assert.ok(!JSON.stringify({ idleMinutes: 15, forgetHash }).includes(m.signature));
	});
});

describe('the try: the image takes the hand-over, the VM forgets itself, the wait sees it', () => {
	/** @type {Awaited<ReturnType<typeof startFakeAleph>>} */
	let aleph;
	/** @type {string} */ let dir;
	before(async () => {
		aleph = await startFakeAleph({ accounts: {} });
		dir = await mkdtemp(join(tmpdir(), 'belege-try-auto-stop-'));
	});
	after(async () => {
		await aleph.close();
		await rm(dir, { recursive: true, force: true });
	});

	test('idle 15 minutes, no command: the VM sends the FORGET it was given, the wait reports when Aleph took it', async () => {
		const vm = vmOf('made-up try vm, round trip');
		aleph.instances.set(vm, {
			status: 'processed',
			content: { address: owner, metadata: { name: 'made-up' } },
			sender: owner,
			address: owner,
			time: 1,
			placed: true
		});
		const dirs = {
			secrets: join(dir, 'secrets'),
			run: join(dir, 'run'),
			state: join(dir, 'state')
		};
		await mkdir(dirs.secrets);
		await mkdir(dirs.run);
		const { secret, forgetHash } = await tryAutoStopSecret({
			instance: vm,
			payer: owner,
			sender: owner,
			idleMinutes: 15,
			sign,
			apiHost: API
		});
		await writeFile(join(dirs.secrets, 'auto_stop'), secret);
		// The bridge writes its activity file; the try's checks send it no command.
		const t0 = 9_000_000;
		const activity = (/** @type {number} */ at) =>
			writeFile(
				join(dirs.run, 'activity.json'),
				JSON.stringify({ v: 1, running: 0, lastCommandAt: null, at })
			);
		const round = (/** @type {number} */ now) =>
			promisify(execFile)('sh', [SCRIPT, String(now)], {
				env: {
					...process.env,
					BELEGE_SECRETS_DIR: dirs.secrets,
					BELEGE_BRIDGE_RUN_DIR: dirs.run,
					BELEGE_AUTO_STOP_DIR: dirs.state,
					BELEGE_AUTO_STOP_TEST_API: aleph.url
				},
				encoding: 'utf8',
				timeout: 60_000
			});

		await activity(t0);
		await round(t0);
		assert.equal(existsSync(join(dirs.secrets, 'auto_stop')), false);
		const statusPage = async () => {
			const path = join(dirs.state, 'public.json');
			const a = existsSync(path) ? JSON.parse(await readFile(path, 'utf8')) : undefined;
			return { phase: 'ready', capabilities: { autoStop: 1 }, ...(a ? { autoStop: a } : {}) };
		};
		assert.deepEqual((await statusPage()).autoStop, {
			reason: 'idle',
			at: t0 + 900,
			stopping: false
		});

		// The wait: a fake clock; each poll lets the guest run its minute.
		let clock = t0 * 1000;
		const statusUrl = 'https://made-up.example.com/bridge/status.json';
		/** @type {typeof fetch} */
		const f = async (url, init) =>
			String(url) === statusUrl
				? new Response(JSON.stringify(await statusPage()))
				: fetch(String(url).replace(API, aleph.url), init);
		const result = await waitSelfStop({
			instance: vm,
			statusUrl,
			apiHost: API,
			idleMinutes: 15,
			pollMs: 60_000,
			fetch: f,
			now: () => clock,
			sleep: async (ms) => {
				clock += ms;
				await activity(clock / 1000);
				await round(clock / 1000);
			}
		});
		assert.equal(result.ok, true, result.error);
		assert.equal(result.forget?.hash, forgetHash);
		assert.equal(result.forget?.sender, owner);
		assert.ok(Date.parse(result.forget?.at ?? '') > Date.parse('2026-01-01'));
		assert.deepEqual(result.autoStop.first && { ...result.autoStop.first, seenAt: 0 }, {
			reason: 'idle',
			at: (t0 + 900) * 1000,
			stopping: false,
			seenAt: 0
		});
		assert.equal(result.autoStop.last?.stopping, true);
		assert.ok(result.waitedMs >= 15 * 60_000 && result.waitedMs <= 17 * 60_000);
		assert.equal(aleph.instances.get(vm)?.status, 'forgotten');
	});
});

describe('wait-self-stop.mjs: passes only if the VM forgot itself', () => {
	const vm = vmOf('made-up try vm, waits');
	const forget = vmOf('made-up forget');
	const statusUrl = 'https://made-up.example.com/bridge/status.json';
	const due = { reason: 'idle', at: 1_800_000_000, stopping: false };

	/**
	 * Aleph and the status page, made up.
	 * @param {{ page?: () => any, aleph?: () => any, forgetMessage?: any }} o
	 * @returns {typeof fetch}
	 */
	const fake =
		({
			page = () => ({ capabilities: { autoStop: 1 }, autoStop: due }),
			aleph = () => ({ status: 'processed' }),
			forgetMessage
		}) =>
		async (url) => {
			const u = String(url);
			if (u === statusUrl) {
				const p = page();
				return p ? new Response(JSON.stringify(p)) : new Response('', { status: 502 });
			}
			if (u === `${API}/api/v0/messages/${vm}`) return new Response(JSON.stringify(aleph()));
			if (u === `${API}/api/v0/messages/${forget}`)
				return new Response(JSON.stringify(forgetMessage));
			return new Response('', { status: 404 });
		};
	/** @param {typeof fetch} f @param {Record<string, unknown>} [o] */
	const wait = (f, o = {}) => {
		let clock = 0;
		return waitSelfStop({
			instance: vm,
			statusUrl,
			apiHost: API,
			idleMinutes: 15,
			pollMs: 30_000,
			fetch: f,
			now: () => clock,
			sleep: async (ms) => {
				clock += ms;
			},
			...o
		});
	};

	test('forgotten by another FORGET (the workflow, a person): fails', async () => {
		const r = await wait(
			fake({
				aleph: () => ({ status: 'forgotten', forgotten_by: [forget] }),
				forgetMessage: {
					message: { sender: owner, content: { reason: 'belege bridge try 1', hashes: [vm] } },
					reception_time: '2026-01-15T10:20:00Z'
				}
			})
		);
		assert.equal(r.ok, false);
		assert.match(r.error ?? '', /another FORGET/);
	});

	test('the reason, but of another VM: fails', async () => {
		const r = await wait(
			fake({
				aleph: () => ({ status: 'forgotten', forgotten_by: [forget] }),
				forgetMessage: {
					message: {
						sender: owner,
						content: { reason: SELF_STOP_REASON, hashes: [vmOf('another')] }
					},
					reception_time: '2026-01-15T10:20:00Z'
				}
			})
		);
		assert.equal(r.ok, false);
	});

	test('its own FORGET: passes, with the time Aleph received it', async () => {
		let polls = 0;
		const r = await wait(
			fake({
				aleph: () =>
					++polls < 4 ? { status: 'processed' } : { status: 'forgotten', forgotten_by: [forget] },
				page: () => (polls < 3 ? { capabilities: { autoStop: 1 }, autoStop: due } : null),
				forgetMessage: {
					message: { sender: owner, time: 1, content: { reason: SELF_STOP_REASON, hashes: [vm] } },
					reception_time: '2026-01-15T10:20:00Z'
				}
			})
		);
		assert.equal(r.ok, true, r.error);
		assert.deepEqual(r.forget, { hash: forget, sender: owner, at: '2026-01-15T10:20:00.000Z' });
		assert.equal(r.waitedMs, 3 * 30_000);
	});

	test('an image that cannot stop itself: fails at once', async () => {
		const r = await wait(fake({ page: () => ({ phase: 'ready' }) }));
		assert.equal(r.ok, false);
		assert.match(r.error ?? '', /capabilities\.autoStop/);
		assert.equal(r.waitedMs, 0);
	});

	test('the setting never shows on the status page: fails after five minutes, not after the idle time', async () => {
		const r = await wait(fake({ page: () => ({ capabilities: { autoStop: 1 } }) }));
		assert.equal(r.ok, false);
		assert.match(r.error ?? '', /hand-over/);
		assert.equal(r.waitedMs, 5 * 60_000);
	});

	test('nothing happens: fails after idle minutes + 15', async () => {
		const r = await wait(fake({}));
		assert.equal(r.ok, false);
		assert.match(r.error ?? '', /not forgotten after 30 minutes/);
		assert.equal(r.waitedMs, 30 * 60_000);
	});

	test('Aleph out of reach for a while is no verdict', async () => {
		let polls = 0;
		/** @type {typeof fetch} */
		const flaky = async (url, init) => {
			if (String(url).startsWith(API) && ++polls < 3) throw new Error('made-up outage');
			return fake({
				aleph: () => ({ status: 'forgotten', forgotten_by: [forget] }),
				forgetMessage: {
					message: { sender: owner, content: { reason: SELF_STOP_REASON, hashes: [vm] } },
					reception_time: '2026-01-15T10:20:00Z'
				}
			})(url, init);
		};
		const r = await wait(flaky);
		assert.equal(r.ok, true, r.error);
	});
});
