// What the last backup does not have yet, and – when switched on, on this
// device – an increment for it once the books have been quiet for a while.
//
// "Nicht gesichert": a collection whose heads are not the ones the chain last
// shipped (session `unsavedCollections`). Asked again a moment after every
// write – an import, a receipt, an AI result, a link, entries that came by
// sync – and after every backup, here or on an own device (the chain is in the
// sealed settings and travels with them).
//
// Automatic: an increment, never a full backup (that costs credits every day
// it is kept, and asks first). It runs only where "Jetzt sichern" would run
// without a question: a chain this device can go on with, the network not
// paused, a key that may keep it – this browser's own once granted, else a
// paired bridge that answers – and credits for more than ASK_BELOW_DAYS.
// Not after Aleph refused the chain's newest increment, or does not know it
// (core/auto.js stalledIncrement): the chain went back, the next one would
// ship all of it again, and be refused again – every five minutes, megabytes
// each time. A backup by hand that Aleph keeps ends that. And a run that
// failed for another reason is not tried again five minutes later either
// (#1068): later each time, and after three in a row only when a person has
// backed up by hand. Whether and when it runs is decided in core/auto.js;
// this file gathers the facts and keeps the timers. Otherwise the header says
// the backup needs the person. On for this device only (localStorage): two
// devices backing up the same chain at once would both write its next
// increment.

import { app, chainFitsBooks, currentStore, unsavedCollections } from '$lib/session.svelte.js';
import { bridgeClient, bridgePaired } from '$lib/integrations/bridge-state.svelte.js';
import { loadBackups } from './history.js';
import { loadChain } from './chain.js';
import { settlePending } from './recheck.js';
import {
	alephEndpoints,
	backupAddressOf,
	creditsOf,
	createBackupUploader,
	creditsPerDay,
	ensureBackupKey,
	isGranted,
	loadOwner
} from './keeper.js';
import { backupRun, runBackup } from './run.svelte.js';
import {
	autoDecision,
	autoPlan,
	failuresAfter,
	failuresFrom,
	stalledIncrement
} from './core/auto.js';

/** Below this many days of credits, a backup asks first: never automatic then. */
export const ASK_BELOW_DAYS = 30;
/** How long the books stay quiet before an automatic increment. */
export const AUTO_DELAY_MS = 5 * 60_000;
/** Every collection a write in which may want a backup; settings for a backup made elsewhere. */
const COLLECTIONS = /** @type {const} */ ([
	'transactions',
	'receipts',
	'partners',
	'accounts',
	'matches',
	'questions',
	'events',
	'settings',
	'travel'
]);
/** How long after a write the books are compared with the last backup. */
const SETTLE_MS = 2_000;

export const backupDue = $state({
	/** The collections the last backup does not have yet; empty: all saved. */
	collections: /** @type {string[]} */ ([]),
	/** There is a chain to compare with (a full backup was made). */
	known: false,
	/** Automatic increments, on this device. */
	auto: false,
	/** When the next automatic increment starts (ms), 0: none planned. */
	at: 0,
	/** @type {'' | import('./core/auto.js').AutoBlocked} why it does not run by itself */
	blocked: ''
});

/** @param {string} did */
const autoKey = (did) => `belege.backup-auto:${did}`;

/** Whether this device backs up by itself, for these books. */
function readAuto() {
	try {
		return app.did ? globalThis.localStorage?.getItem(autoKey(app.did)) === 'on' : false;
	} catch {
		return false;
	}
}

/** @param {string} did */
const failedKey = (did) => `belege.backup-auto-failed:${did}`;

/**
 * The automatic runs that failed in a row (core/auto.js): kept on this device,
 * so a reload does not start the count – and the uploads – over. Nothing of
 * the books is in it: a count, a time, a word.
 *
 * @type {import('./core/auto.js').AutoFailures | null}
 */
let failures = null;
/** What the chain's newest increment keeps automatic backup from, as last read. */
let stalled = /** @type {'refused' | 'unknown' | null} */ (null);

function readFailures() {
	try {
		const kept = app.did ? globalThis.localStorage?.getItem(failedKey(app.did)) : null;
		return failuresFrom(kept ? JSON.parse(kept) : null);
	} catch {
		return null;
	}
}

/** @param {import('./core/auto.js').AutoFailures | null} now */
function keepFailures(now) {
	failures = now;
	try {
		if (app.did) {
			if (now) globalThis.localStorage?.setItem(failedKey(app.did), JSON.stringify(now));
			else globalThis.localStorage?.removeItem(failedKey(app.did));
		}
	} catch {
		// Private mode: for this tab only.
	}
}

/** Switch automatic increments on or off, on this device. @param {boolean} on */
export function setAutoBackup(on) {
	try {
		if (app.did) {
			if (on) globalThis.localStorage?.setItem(autoKey(app.did), 'on');
			else globalThis.localStorage?.removeItem(autoKey(app.did));
		}
	} catch {
		// Private mode: on for this tab only.
	}
	backupDue.auto = on;
	// Switched by a person: what failed before does not hold it back.
	keepFailures(null);
	backupDue.blocked = '';
	plan();
	// Aleph may have refused the last increment: then it waits for a person.
	check().catch((e) => console.warn('backup due:', e));
}

/** The quiet time, shorter in the end-to-end tests (only in a build for them). */
const delay = () =>
	(import.meta.env.VITE_E2E === 'true' &&
		Number(/** @type {any} */ (globalThis).__belegeBackupAutoDelayMs)) ||
	AUTO_DELAY_MS;

/** @type {ReturnType<typeof setTimeout> | null} */
let settleTimer = null;
/** @type {ReturnType<typeof setTimeout> | null} */
let autoTimer = null;
/** @type {(() => void)[]} */
let stops = [];
let lastFinished = 0;

/** Compare again, a moment after the last write. */
function soon() {
	if (settleTimer) clearTimeout(settleTimer);
	settleTimer = setTimeout(() => {
		settleTimer = null;
		check().catch((e) => console.warn('backup due:', e));
	}, SETTLE_MS);
}

/** What the last backup does not have yet. */
export async function check() {
	const store = currentStore();
	if (!store) return;
	const chain = await loadChain(store.settings);
	backupDue.known = Boolean(chain);
	backupDue.collections = chain && chainFitsBooks(chain) ? await unsavedCollections(chain) : [];
	// A refusal, or an increment Aleph does not know, shows at once, not when
	// the quiet time is over; a backup Aleph keeps after it – by hand, or that
	// one kept again – lifts it.
	stalled = backupDue.auto
		? stalledIncrement(await loadBackups(store.settings), chain?.base)
		: null;
	if (!stalled && (backupDue.blocked === 'refused' || backupDue.blocked === 'unknown')) {
		backupDue.blocked = '';
	}
	plan();
}

/**
 * Writes restart the quiet time; with nothing unsaved, nothing is planned –
 * nor while the chain's newest increment waits for a person, nor after runs
 * that failed, before their time (core/auto.js autoPlan).
 */
function plan() {
	if (autoTimer) clearTimeout(autoTimer);
	autoTimer = null;
	backupDue.at = 0;
	const now = Date.now();
	const planned = autoPlan({
		auto: backupDue.auto,
		unsaved: backupDue.collections.length,
		running: Boolean(backupRun.step),
		// Who only reads backs nothing up (#641).
		reader: app.member?.role === 'reader',
		stalled,
		failures,
		delay: delay(),
		now
	});
	// What this question knows; what only shows when a run is due (paused, the
	// key, the chain) stays as the last try left it.
	if (planned.blocked) backupDue.blocked = planned.blocked;
	if (planned.at === null) return;
	backupDue.at = planned.at;
	autoTimer = setTimeout(
		() => {
			autoTimer = null;
			backupDue.at = 0;
			backUpByItself().catch((e) => console.warn('automatic backup:', e));
		},
		Math.max(0, planned.at - now)
	);
}

/**
 * Everything a backup needs without the card: the account, this browser's
 * key, whether it may keep, the bridge where it signs instead.
 */
async function context() {
	const store = currentStore();
	if (!store) return null;
	const owner = await loadOwner(store.settings);
	if (!owner) return null;
	const key = await ensureBackupKey(store.settings, { create: !app.member });
	if (!key) return null;
	const address = await backupAddressOf(key);
	const client = bridgePaired() ? bridgeClient() : null;
	/** @type {any} */
	const status = client
		? await client.backupStatus().then(
				(s) => s.aleph,
				() => null
			)
		: null;
	const endpoints = alephEndpoints(status);
	const granted = await isGranted({ owner, address, endpoints }).catch(() => null);
	const bridgeSigns = Boolean(client && status?.configured);
	if (granted !== true && !bridgeSigns) return { store, owner, endpoints, uploader: null };
	const uploader = await createBackupUploader({
		owner,
		key,
		granted: granted === true,
		endpoints,
		bridge: bridgeSigns
			? {
					keep: (cid, ref, size) => /** @type {any} */ (client).alephKeep(cid, ref, size),
					...(status?.putRef
						? {
								put: (
									/** @type {Uint8Array} */ bytes,
									/** @type {string} */ name,
									/** @type {string | undefined} */ ref
								) => /** @type {any} */ (client).alephPut(bytes, name, ref)
							}
						: {}),
					address: status?.address
				}
			: null
	});
	return { store, owner, endpoints, uploader };
}

/** One increment, when nothing stands in its way. */
async function backUpByItself() {
	if (!backupDue.auto || backupRun.step || !backupDue.collections.length) return;
	backupDue.blocked = '';
	if (app.network.paused) return void (backupDue.blocked = 'paused');
	const ctx = await context();
	if (!ctx) return;
	// Increments Aleph had not decided on: asked first, so a refusal stops
	// this run instead of being shipped past (run.svelte.js would ask too,
	// and then send everything since again).
	if ((await loadChain(ctx.store.settings))?.pending?.length) {
		await settlePending(ctx.store.settings, ctx.endpoints).catch(() => null);
	}
	const chain = await loadChain(ctx.store.settings);
	const backups = await loadBackups(ctx.store.settings);
	const base = chain ? backups.find((b) => b.cid === chain.base) : undefined;
	stalled = stalledIncrement(backups, chain?.base);
	const decision = autoDecision({
		auto: backupDue.auto,
		unsaved: backupDue.collections.length,
		running: Boolean(backupRun.step),
		reader: app.member?.role === 'reader',
		paused: app.network.paused,
		chainUsable:
			Boolean(chain) &&
			chainFitsBooks(chain) &&
			!['unknown', 'rejected', 'forgotten'].includes(base?.status ?? ''),
		stalled,
		canKeep: Boolean(ctx.uploader)
	});
	if (!decision.run || !chain || !ctx.uploader) {
		// Nothing to do, or a reader: no word in the header for that.
		const why = decision.run ? '' : decision.blocked;
		return void (backupDue.blocked = why === 'nothing' || why === 'reader' ? '' : why);
	}
	const credits = await creditsOf({ owner: ctx.owner, endpoints: ctx.endpoints }).catch(() => null);
	const kept = backups.filter((b) => b.status === 'processed').reduce((n, b) => n + b.size, 0);
	let held = false;
	await runBackup({
		continuing: chain,
		uploader: ctx.uploader,
		// It never asks: what would ask stops it, and the header says so.
		askFor: (bytes) => {
			const perDay = creditsPerDay(kept) + creditsPerDay(bytes);
			const days = credits === null || perDay <= 0 ? Infinity : credits / perDay;
			if (days >= ASK_BELOW_DAYS) return null;
			held = true;
			return { perDay: creditsPerDay(bytes), days };
		},
		unattended: true
	});
	// It made no backup: the next try comes later, not after the usual five
	// minutes, and after three in a row none (core/auto.js). An increment the
	// bridge kept without its chain (`made` and an error: an older bridge) is
	// kept and paid for, and the next would be the same: no further try.
	if (backupRun.error || held) {
		keepFailures(
			failuresAfter(failures, {
				now: Date.now(),
				final: Boolean(backupRun.error && backupRun.made),
				...(held && !backupRun.error ? { held: /** @type {const} */ ('credits') } : {})
			})
		);
		backupDue.blocked = /** @type {import('./core/auto.js').AutoFailures} */ (failures).blocked;
	}
}

/**
 * Watch the books while they are open: every collection's writes, and the
 * end of every backup run. Returns the stop.
 */
export function watchBackupDue() {
	const store = currentStore();
	if (!store) return () => {};
	backupDue.auto = readAuto();
	failures = backupDue.auto ? readFailures() : null;
	stalled = null;
	backupDue.blocked = failures?.blocked ?? '';
	stops = COLLECTIONS.map((name) => store[name].onChange(soon));
	soon();
	return () => {
		for (const stop of stops) stop();
		stops = [];
		if (settleTimer) clearTimeout(settleTimer);
		if (autoTimer) clearTimeout(autoTimer);
		settleTimer = autoTimer = null;
		backupDue.at = 0;
	};
}

/** A run ended (here, by hand or by itself): compare again. */
export function afterRun() {
	if (backupRun.finished === lastFinished) return;
	lastFinished = backupRun.finished;
	// A backup was made, or there was nothing to back up – by hand or by
	// itself: what failed before is over.
	if (failures && !backupRun.error && (backupRun.made || backupRun.nothingNew)) {
		keepFailures(null);
		if (['retrying', 'error', 'credits'].includes(backupDue.blocked)) backupDue.blocked = '';
	}
	soon();
}
