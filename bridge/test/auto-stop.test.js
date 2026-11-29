// The hosted bridge stops itself (#1059): the bridge counts the devices'
// commands (activity.js), and the image's belege-bridge-auto-stop decides
// each minute whether the stop the person chose is due and then sends the
// FORGET the owner's browser signed for this VM. With a fake clock (the
// script takes "now" as its argument) and the fake Aleph, which checks the
// signature and the signer's right when the FORGET comes. Made-up keys, VMs
// and times; nothing is real.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { QUIET_COMMANDS, createActivity } from '../src/activity.js';
import { addressOf, personalSign } from '../src/aleph-backup.js';
import { startFakeAleph } from './support/fake-aleph.js';
import { emptyCommands } from './support/commands.js';

const SCRIPT = fileURLToPath(new URL('../rootfs/files/belege-bridge-auto-stop', import.meta.url));
const SELF_REASON = 'belege: hosted bridge stopped itself';

describe('activity.js: what counts as a device using the bridge', () => {
	test('a command counts from its start to its end; a status read does not count', async () => {
		let clock = 1_000_000;
		const activity = createActivity({ now: () => clock });
		assert.equal(activity.snapshot().lastCommandAt, null);
		for (const quiet of QUIET_COMMANDS) activity.begin(quiet)();
		assert.equal(activity.snapshot().lastCommandAt, null);
		assert.equal(activity.snapshot().running, 0);

		const end = activity.begin('mail.messages');
		clock += 30_000;
		const second = activity.begin('bank.transactions');
		let s = activity.snapshot();
		assert.equal(s.running, 2);
		assert.equal(s.runningSince, 1000);
		assert.equal(s.lastCommandAt, 1030);
		clock += 120_000;
		end();
		end(); // twice is once
		s = activity.snapshot();
		assert.equal(s.running, 1);
		assert.equal(s.runningSince, 1030);
		assert.equal(s.lastCommandAt, 1150);
		second();
		assert.equal(activity.snapshot().running, 0);
		assert.equal(activity.snapshot().runningSince, null);
	});

	test('written to its file: times and counts, no command name, mode 0600', async () => {
		const dir = await mkdtemp(join(tmpdir(), 'belege-activity-'));
		try {
			const file = join(dir, 'activity.json');
			const activity = createActivity({ file, now: () => 5_000_000 });
			await activity.start();
			const end = activity.begin('mail.messages');
			end();
			await activity.stop();
			const text = await readFile(file, 'utf8');
			const written = JSON.parse(text);
			assert.deepEqual(Object.keys(written).sort(), [
				'at',
				'lastCommandAt',
				'pid',
				'running',
				'runningSince',
				'startedAt',
				'v'
			]);
			assert.equal(written.lastCommandAt, 5000);
			assert.equal(written.running, 0);
			assert.ok(!text.includes('mail'));
			if (process.platform !== 'win32') assert.equal((await stat(file)).mode & 0o777, 0o600);
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});
});

/**
 * A FORGET of `instance`, signed with `key` for `payer`, as the app signs it
 * (app/src/lib/integrations/hosted-vm.js `signedMessage`).
 *
 * @param {{ key: string, payer: string, instance: string, time: number, hashes?: string[] }} p
 */
function signedForget({ key, payer, instance, time, hashes = [instance] }) {
	const item_content = JSON.stringify({
		address: payer,
		time,
		hashes,
		aggregates: [],
		reason: SELF_REASON
	});
	const unsigned = {
		sender: addressOf(key),
		chain: 'ETH',
		type: 'FORGET',
		item_hash: createHash('sha256').update(item_content).digest('hex'),
		item_type: 'inline',
		item_content,
		time,
		channel: 'belege-bridge'
	};
	const signature = personalSign(
		key,
		[unsigned.chain, unsigned.sender, unsigned.type, unsigned.item_hash].join('\n')
	);
	return { ...unsigned, signature };
}

describe('belege-bridge-auto-stop: the VM ends itself', () => {
	/** @type {Awaited<ReturnType<typeof startFakeAleph>>} */
	let aleph;
	/** @type {string} */ let dir;
	/** @type {{ secrets: string, run: string, state: string }} */ let dirs;
	const books = randomBytes(32).toString('hex');
	const owner = addressOf(books);
	let vmCount = 0;
	/** @type {string} */ let vm;

	before(async () => {
		aleph = await startFakeAleph({ accounts: {} });
	});
	after(async () => {
		await aleph.close();
	});
	beforeEach(async () => {
		if (dir) await rm(dir, { recursive: true, force: true });
		dir = await mkdtemp(join(tmpdir(), 'belege-auto-stop-'));
		dirs = { secrets: join(dir, 'secrets'), run: join(dir, 'run'), state: join(dir, 'state') };
		await mkdir(dirs.secrets);
		await mkdir(dirs.run);
		vm = createHash('sha256').update(`made-up vm ${++vmCount}`).digest('hex');
	});

	/** The VM, as Aleph holds it: paid by `payer`. @param {string} payer */
	function holdVm(payer) {
		aleph.instances.set(vm, {
			status: 'processed',
			content: { address: payer, metadata: { name: 'made-up' } },
			sender: payer,
			address: payer,
			time: 1,
			placed: true
		});
	}

	/** What the browser hands over. @param {Record<string, unknown>} setting @param {any} [forget] */
	async function handOver(setting, forget) {
		const message =
			forget ?? signedForget({ key: books, payer: owner, instance: vm, time: 1_700_000_000 });
		await writeFile(
			join(dirs.secrets, 'auto_stop'),
			JSON.stringify({ v: 1, ...setting, forget: { api: 'https://api2.aleph.im', message } })
		);
		return message;
	}

	/** @param {Partial<import('../src/activity.js').ActivitySnapshot>} a */
	const activity = (a) =>
		writeFile(join(dirs.run, 'activity.json'), JSON.stringify({ v: 1, running: 0, ...a }));

	/**
	 * One round at `now`, without blocking: the fake Aleph answers in this process.
	 * @param {number} now @param {{ api?: string }} [o]
	 */
	async function round(now, { api = aleph.url } = {}) {
		const { stdout } = await promisify(execFile)('sh', [SCRIPT, String(now)], {
			env: {
				...process.env,
				BELEGE_SECRETS_DIR: dirs.secrets,
				BELEGE_BRIDGE_RUN_DIR: dirs.run,
				BELEGE_AUTO_STOP_DIR: dirs.state,
				BELEGE_AUTO_STOP_TEST_API: api
			},
			encoding: 'utf8',
			timeout: 60_000
		});
		return stdout;
	}

	const json = async (/** @type {string} */ name) => {
		const path = join(dirs.state, name);
		return existsSync(path) ? JSON.parse(await readFile(path, 'utf8')) : null;
	};
	const forgotten = () => aleph.instances.get(vm)?.status === 'forgotten';

	test('no setting: nothing is due, nothing is said', async () => {
		holdVm(owner);
		await round(1_000_000);
		assert.equal(await json('public.json'), null);
		await handOver({ idleMinutes: null, dailyAt: null });
		await round(1_000_060);
		assert.equal(await json('public.json'), null);
		assert.equal(forgotten(), false);
	});

	test('the hand-over leaves /tmp/secrets for a directory only root reads', async () => {
		holdVm(owner);
		await handOver({ idleMinutes: 60, dailyAt: null });
		await round(2_000_000);
		assert.equal(existsSync(join(dirs.secrets, 'auto_stop')), false);
		assert.ok(existsSync(join(dirs.state, 'auto_stop')));
		assert.equal((await stat(dirs.state)).mode & 0o777, 0o700);
		assert.equal((await stat(join(dirs.state, 'auto_stop'))).mode & 0o777, 0o600);
	});

	test('idle: due after the quiet minutes since the last command, then sent once and seen processed', async () => {
		holdVm(owner);
		const t0 = 3_000_000;
		const message = await handOver({ idleMinutes: 15, dailyAt: null });
		await round(t0);
		await activity({ lastCommandAt: t0 + 120, at: t0 + 120 });
		await activity({ lastCommandAt: t0 + 120, at: t0 + 1000 });
		const before = await round(t0 + 120 + 899);
		assert.equal(before, '');
		assert.equal(forgotten(), false);
		// The status page may say when, and why: nothing else.
		assert.deepEqual(await json('public.json'), {
			reason: 'idle',
			at: t0 + 120 + 900,
			stopping: false
		});

		await activity({ lastCommandAt: t0 + 120, at: t0 + 1020 });
		const out = await round(t0 + 120 + 900);
		assert.equal(out.trim(), 'belege-bridge-auto-stop: sent the FORGET (idle)');
		// Never the message itself.
		assert.ok(!out.includes(message.item_hash) && !out.includes(message.signature));
		assert.equal(forgotten(), true);
		assert.equal((await json('forget.json')).status, 'sent');
		assert.deepEqual(await json('public.json'), {
			reason: 'idle',
			at: t0 + 1020,
			stopping: true
		});
		await round(t0 + 1080);
		assert.equal((await json('forget.json')).status, 'done');
		// Aleph knows when it came: the FORGET's own time is its signing time.
		const said = await (await fetch(`${aleph.url}/api/v0/messages/${message.item_hash}`)).json();
		assert.equal(said.status, 'processed');
		assert.equal(said.message.time, 1_700_000_000);
		assert.ok(Date.parse(said.reception_time) > Date.parse('2026-01-01'));
		// Sent once: another round sends nothing.
		assert.equal(await round(t0 + 1140), '');
	});

	test('never while a command runs; a bridge that stopped writing, or a hung command, does not keep it up', async () => {
		holdVm(owner);
		const t0 = 4_000_000;
		await handOver({ idleMinutes: 15, dailyAt: null });
		await round(t0);
		await activity({ lastCommandAt: t0, running: 1, runningSince: t0, at: t0 + 1000 });
		await round(t0 + 1000);
		assert.equal(forgotten(), false);
		assert.equal((await json('public.json')).stopping, false);
		// The file is old: the bridge writes no more, so nothing runs.
		await round(t0 + 1000 + 301);
		assert.equal(forgotten(), true);

		vm = createHash('sha256').update('made-up vm hung').digest('hex');
		holdVm(owner);
		await handOver({ idleMinutes: 15, dailyAt: null });
		const t1 = 5_000_000;
		await activity({ lastCommandAt: t1, running: 1, runningSince: t1, at: t1 });
		await round(t1);
		assert.equal(forgotten(), false);
		await activity({ lastCommandAt: t1, running: 1, runningSince: t1, at: t1 + 3 * 3600 });
		await round(t1 + 3 * 3600);
		assert.equal(forgotten(), false);
		await activity({ lastCommandAt: t1, running: 1, runningSince: t1, at: t1 + 3 * 3600 + 1 });
		await round(t1 + 3 * 3600 + 1);
		assert.equal(forgotten(), true);
	});

	test('postponed: nothing before "postponed until"; the same setting handed over again keeps its count', async () => {
		holdVm(owner);
		const t0 = 6_000_000;
		await handOver({ idleMinutes: 15, dailyAt: null });
		await round(t0);
		await handOver({ idleMinutes: 15, dailyAt: null, postponeUntil: t0 + 3600 });
		await round(t0 + 600);
		assert.deepEqual(await json('public.json'), {
			reason: 'idle',
			at: t0 + 3600,
			stopping: false
		});
		await round(t0 + 3599);
		assert.equal(forgotten(), false);
		await round(t0 + 3600);
		assert.equal(forgotten(), true);
	});

	test('a changed setting starts the count anew', async () => {
		holdVm(owner);
		const t0 = 7_000_000;
		await handOver({ idleMinutes: 15, dailyAt: null });
		await round(t0);
		await handOver({ idleMinutes: 30, dailyAt: null });
		await round(t0 + 600);
		await round(t0 + 1800);
		assert.equal(forgotten(), false);
		await round(t0 + 600 + 1800);
		assert.equal(forgotten(), true);
	});

	for (const [season, day, utcHour] of /** @type {const} */ ([
		['winter', '2026-01-14', 17],
		['summer', '2026-07-14', 16]
	])) {
		test(`the daily hour in the person's zone (${season}), after ten quiet minutes`, async () => {
			holdVm(owner);
			const at = (/** @type {string} */ hhmm) => Date.parse(`${day}T${hhmm}:00Z`) / 1000;
			const eighteen = at(`${String(utcHour).padStart(2, '0')}:00`);
			await handOver({ idleMinutes: null, dailyAt: '18:00', tz: 'Europe/Berlin' });
			await round(eighteen - 3 * 3600);
			// A command at 17:55 local: due at 18:05.
			await activity({ lastCommandAt: eighteen - 300, at: eighteen });
			await round(eighteen);
			assert.deepEqual(await json('public.json'), {
				reason: 'schedule',
				at: eighteen + 300,
				stopping: false
			});
			await round(eighteen + 299);
			assert.equal(forgotten(), false);
			await activity({ lastCommandAt: eighteen - 300, at: eighteen + 300 });
			assert.equal(
				(await round(eighteen + 300)).trim(),
				'belege-bridge-auto-stop: sent the FORGET (schedule)'
			);
			assert.equal(forgotten(), true);
		});
	}

	test('a setting that came after the daily hour waits for the next day', async () => {
		holdVm(owner);
		const eighteen = Date.parse('2026-01-14T17:00:00Z') / 1000;
		await handOver({ idleMinutes: null, dailyAt: '18:00', tz: 'Europe/Berlin' });
		await round(eighteen + 3600);
		await round(eighteen + 7200);
		assert.equal(forgotten(), false);
		assert.equal((await json('public.json')).at, eighteen + 86400);
		await round(eighteen + 86400);
		assert.equal(forgotten(), true);
	});

	test("the payer's delegate signs: an older time is taken, the right is checked when it comes", async () => {
		const payer = addressOf(randomBytes(32).toString('hex'));
		holdVm(payer);
		aleph.authorize(payer, owner, ['INSTANCE', 'FORGET', 'AGGREGATE'], ['port-forwarding']);
		// Signed three days before it is sent.
		const old = Math.floor(Date.now() / 1000) - 3 * 86400;
		const message = signedForget({ key: books, payer, instance: vm, time: old });
		await handOver({ idleMinutes: 15, dailyAt: null }, message);
		const t0 = 8_000_000;
		await round(t0);
		await round(t0 + 900);
		assert.equal(forgotten(), true);
		const said = await (await fetch(`${aleph.url}/api/v0/messages/${message.item_hash}`)).json();
		assert.equal(said.status, 'processed');
		assert.equal(said.message.time, old);
	});

	test('a delegation taken back before the stop: Aleph rejects it, the VM runs on, nothing is sent again', async () => {
		const payer = addressOf(randomBytes(32).toString('hex'));
		holdVm(payer);
		aleph.authorize(payer, owner, ['INSTANCE', 'FORGET']);
		const message = signedForget({ key: books, payer, instance: vm, time: 1_700_000_000 });
		await handOver({ idleMinutes: 15, dailyAt: null }, message);
		const t0 = 9_000_000;
		await round(t0);
		aleph.revoke(payer, owner);
		await round(t0 + 900);
		assert.equal((await json('forget.json')).status, 'sent');
		await round(t0 + 960);
		assert.equal((await json('forget.json')).status, 'refused');
		assert.equal(forgotten(), false);
		assert.equal(await json('public.json'), null);
		assert.equal(await round(t0 + 1020), '');
	});

	test('Aleph out of reach: tried again after five minutes', async () => {
		holdVm(owner);
		const t0 = 10_000_000;
		await handOver({ idleMinutes: 15, dailyAt: null });
		await round(t0);
		await round(t0 + 900, { api: 'http://127.0.0.1:9' });
		assert.equal((await json('forget.json')).status, 'failed');
		await round(t0 + 960);
		assert.equal(forgotten(), false);
		await round(t0 + 1200);
		assert.equal(forgotten(), true);
	});

	test('a FORGET that would forget more than this one VM, or none, is not taken', async () => {
		holdVm(owner);
		const other = createHash('sha256').update('made-up other vm').digest('hex');
		await handOver(
			{ idleMinutes: 15, dailyAt: null },
			signedForget({ key: books, payer: owner, instance: vm, time: 1, hashes: [vm, other] })
		);
		await round(11_000_000);
		await round(11_000_000 + 900);
		assert.equal(forgotten(), false);
		assert.equal(await json('public.json'), null);
	});
});

describe('enablebanking.sealed: what a hosted bridge linked survives a stop', () => {
	test('only on a hosted bridge, over the stream only, with the scope that links', async () => {
		assert.equal(
			emptyCommands().some((c) => c.name === 'enablebanking.sealed'),
			false
		);
		let sealed = /** @type {string | null} */ (null);
		const command = emptyCommands({ bankSessionsSealed: async () => sealed }).find(
			(c) => c.name === 'enablebanking.sealed'
		);
		assert.ok(command);
		assert.equal(command.streamOnly, true);
		assert.equal(command.scope, 'bridge:bank:link');
		const run = () =>
			command.run({ query: new URLSearchParams(), params: {}, body: {}, token: null });
		assert.equal((await run()).status, 503);
		sealed = '{"v":1,"data":"made-up"}';
		const answer = /** @type {any} */ (await run());
		assert.equal(answer.status, 200);
		assert.deepEqual(answer.json, { sealed });
	});
});
