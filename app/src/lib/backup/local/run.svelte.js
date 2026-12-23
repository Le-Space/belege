// The free backups (#1198): "Backup herunterladen", "Automatisch in einen
// Ordner sichern" and "Aus Datei wiederherstellen". The same sealed files as
// the backup on Aleph (archive.js) – a full one, then increments – sealed
// with the books' backup key, so only a passkey of the books opens them.
// Nothing is sent anywhere: the file goes to the person's own disk.
//
// The folder is written by itself while the app is open: when the books are
// opened, and a moment after a write whenever the folder's chain lacks
// something – at most every FOLDER_EVERY_MS. No background writes: a closed
// tab writes nothing. Who only reads along backs nothing up (#641), as on Aleph.

import { t } from '#lib/i18n/index.js';
import { releaseName } from '#lib/build-info.js';
import {
	chainFitsBooks,
	currentStore,
	makeBackup,
	makeIncrement,
	readOnly,
	restoreBackup,
	unsavedCollections
} from '#lib/session.svelte.js';
import { ROOT_OF_FULL } from '../archive.js';
import { backupRun } from '../run.svelte.js';
import { restoreErrorText, restoreRun } from '../restore-flow.svelte.js';
import { getSetting, setSetting } from '../../store/settings.js';
import { deviceId, loadLocal, nextLocalFile, saveLocal } from './chain.js';
import {
	askFolderPermission,
	folderBackupSupported,
	folderNames,
	folderPermission,
	forgetBackupFolder,
	pickBackupFolder,
	removeFolderFiles,
	savedBackupFolder,
	writeFolderFile
} from './folder.js';
import { chainIdOf, namesToDelete, restoreOrder } from './naming.js';
import { keepAwake } from '#lib/wake-lock.js';

/** At most one folder backup in this time. */
export const FOLDER_EVERY_MS = 15 * 60_000;
/** How long after a write the folder's chain is compared with the books. */
const SETTLE_MS = 5_000;
/** A new chain once the full backup is this old, or has this many increments. */
export const CHAIN_MAX_DAYS = 30;
export const CHAIN_MAX_INCREMENTS = 50;

/** The books' choices for the free backups, in the sealed settings. */
export const OPTIONS_SETTING = 'backup/local-options';
/** @type {Readonly<{ keep: number, remindDays: number }>} */
export const DEFAULT_OPTIONS = Object.freeze({ keep: 3, remindDays: 7 });

/** Collections whose writes may want a folder backup. */
const COLLECTIONS = /** @type {const} */ ([
	'transactions',
	'receipts',
	'partners',
	'accounts',
	'matches',
	'questions',
	'events',
	'travel'
]);

export const localBackup = $state({
	/** @type {'' | 'download' | 'folder'} what is being written */
	busy: '',
	/** @type {import('../archive.js').BackupProgress | null} */
	progress: null,
	/** @type {string | null} */
	error: null,
	/** @type {import('./chain.js').LocalRecord | null} the file just written */
	made: null,
	/** The last run found nothing new. */
	nothingNew: false,
	/** A file built and waiting for a click on "Datei speichern" (the save picker wants one). */
	ready: /** @type {{ name: string, size: number } | null} */ (null),
	/** @type {import('./chain.js').LocalRecord | null} */
	lastDownload: null,
	options: { ...DEFAULT_OPTIONS },
	/** Counts the changes to `options`: the reminder reads them again. */
	revision: 0,
	folder: {
		supported: false,
		/** The folder's name, as the browser tells it; '' when none is picked. */
		name: '',
		/** @type {import('./folder.js').FolderPermission | ''} */
		permission: '',
		/** @type {import('./chain.js').LocalRecord | null} */
		last: null,
		/** When the next folder backup may start (ms), 0: none planned. */
		at: 0
	}
});

/** What would hold a backup up: no books, a reader, a run going. */
const mayBackUp = () =>
	Boolean(currentStore()) && !readOnly() && !localBackup.busy && !backupRun.step;

/** @type {import('./chain.js').Builder} */
const build = {
	makeBackup,
	makeIncrement,
	chainFits: (chain) => chainFitsBooks(chain)
};

const appVersion = () => releaseName() || 'dev';

/**
 * Whether the way's chain is due for a new one: none yet, or its full backup
 * older than CHAIN_MAX_DAYS, or CHAIN_MAX_INCREMENTS increments on it – a
 * restore reads every file of a chain, and the folder keeps whole chains.
 *
 * @param {import('./chain.js').LocalState} state
 */
export function startsOver(state, now = Date.now()) {
	if (!state.chain) return true;
	if (state.chain.sequence >= CHAIN_MAX_INCREMENTS) return true;
	const started = Date.parse(state.started ?? '');
	return Number.isFinite(started) && now - started > CHAIN_MAX_DAYS * 86_400_000;
}

/** Read what the card shows: the options, the last files, the folder. */
export async function loadLocalBackup() {
	const store = currentStore();
	if (!store) return;
	const device = deviceId();
	const kept = /** @type {any} */ (await getSetting(store.settings, OPTIONS_SETTING));
	localBackup.options = {
		keep: Math.max(1, Number(kept?.keep) || DEFAULT_OPTIONS.keep),
		remindDays: Number.isFinite(Number(kept?.remindDays ?? NaN))
			? Math.max(0, Number(kept.remindDays))
			: DEFAULT_OPTIONS.remindDays
	};
	localBackup.lastDownload = (await loadLocal(store.settings, device, 'download')).last;
	localBackup.folder.last = (await loadLocal(store.settings, device, 'folder')).last;
	localBackup.folder.supported = folderBackupSupported();
	const handle = await savedBackupFolder();
	localBackup.folder.name = handle?.name ?? '';
	localBackup.folder.permission = handle ? await folderPermission(handle) : '';
}

/** @param {{ keep?: number, remindDays?: number }} patch */
export async function setLocalOptions(patch) {
	const store = currentStore();
	if (!store) return;
	localBackup.options = { ...localBackup.options, ...patch };
	await setSetting(store.settings, OPTIONS_SETTING, { ...localBackup.options });
	localBackup.revision += 1;
}

/** @param {unknown} e */
const words = (e) => (e instanceof Error ? e.message : String(e));

// ——— Download ———

/** @type {{ bytes: Uint8Array, name: string, next: import('./chain.js').LocalState, record: import('./chain.js').LocalRecord } | null} */
let pending = null;

/**
 * Save a file: through the browser's save dialog where it has one (from a
 * click), else as a download.
 *
 * @param {Uint8Array} bytes @param {string} name
 * @returns {Promise<boolean>} false when the person closed the dialog
 */
async function saveFile(bytes, name) {
	const w = /** @type {any} */ (globalThis.window);
	if (typeof w?.showSaveFilePicker === 'function') {
		let handle;
		try {
			handle = await w.showSaveFilePicker({
				suggestedName: name,
				id: 'belege-backup-download',
				types: [
					{
						description: t('localBackup.fileType'),
						accept: { 'application/octet-stream': ['.belege'] }
					}
				]
			});
		} catch (e) {
			if (/** @type {any} */ (e)?.name === 'AbortError') return false;
			throw e;
		}
		const writable = await handle.createWritable();
		await writable.write(bytes);
		await writable.close();
		return true;
	}
	const url = URL.createObjectURL(
		new Blob([/** @type {BlobPart} */ (bytes)], { type: 'application/octet-stream' })
	);
	try {
		const a = document.createElement('a');
		a.href = url;
		a.download = name;
		a.rel = 'noopener';
		document.body.append(a);
		a.click();
		a.remove();
	} finally {
		setTimeout(() => URL.revokeObjectURL(url), 60_000);
	}
	return true;
}

/** The file saved: the chain moves on. */
async function commitDownload() {
	const store = currentStore();
	if (!store || !pending) return;
	await saveLocal(store.settings, deviceId(), 'download', pending.next);
	localBackup.made = pending.record;
	localBackup.lastDownload = pending.record;
	pending = null;
	localBackup.ready = null;
}

/**
 * "Backup herunterladen": the next file of this device's download chain –
 * a full backup, or what is new since the last file – built, then saved. A
 * save dialog needs a click still fresh: when building took longer, the card
 * shows "Datei speichern" for a second one (`saveReady`).
 *
 * @param {{ full?: boolean }} [opts]
 */
export async function downloadBackup({ full = false } = {}) {
	const store = currentStore();
	if (!store || !mayBackUp()) return;
	Object.assign(localBackup, {
		busy: 'download',
		error: null,
		made: null,
		nothingNew: false,
		ready: null,
		progress: null
	});
	pending = null;
	const letSleep = keepAwake();
	try {
		const device = deviceId();
		const state = await loadLocal(store.settings, device, 'download');
		const file = await nextLocalFile({
			state,
			build,
			appVersion: appVersion(),
			full: full || startsOver(state),
			onProgress: (p) => (localBackup.progress = p)
		});
		if (!file) {
			localBackup.nothingNew = true;
			return;
		}
		pending = file;
		const w = /** @type {any} */ (globalThis.window);
		const fresh = globalThis.navigator?.userActivation?.isActive ?? false;
		if (typeof w?.showSaveFilePicker === 'function' && !fresh) {
			localBackup.ready = { name: file.name, size: file.bytes.length };
			return;
		}
		if (await saveFile(file.bytes, file.name)) await commitDownload();
		else pending = null;
	} catch (e) {
		pending = null;
		localBackup.error = words(e);
	} finally {
		letSleep();
		Object.assign(localBackup, { busy: '', progress: null });
	}
}

/** "Datei speichern": the built file through the save dialog, from this click. */
export async function saveReady() {
	if (!pending) return;
	localBackup.error = null;
	try {
		if (await saveFile(pending.bytes, pending.name)) await commitDownload();
	} catch (e) {
		localBackup.error = words(e);
	}
}

/** The built file not wanted after all. */
export function dropReady() {
	pending = null;
	localBackup.ready = null;
}

// ——— Folder ———

/** @type {any} */
let folder = null;
/** When the folder was last written, in this tab (ms). */
let lastWrite = 0;
/** @type {ReturnType<typeof setTimeout> | null} */
let settleTimer = null;
/** @type {ReturnType<typeof setTimeout> | null} */
let laterTimer = null;
/** @type {(() => void)[]} */
let stops = [];

/** The rate, shorter in the end-to-end tests (only in a build for them). */
const every = () =>
	(import.meta.env.VITE_E2E === 'true' &&
		Number(/** @type {any} */ (globalThis).__belegeFolderBackupEveryMs)) ||
	FOLDER_EVERY_MS;

/** "Ordner wählen": pick the folder (a click), and write into it at once. */
export async function chooseFolder() {
	localBackup.error = null;
	try {
		folder = await pickBackupFolder();
	} catch (e) {
		if (/** @type {any} */ (e)?.name === 'AbortError') return;
		localBackup.error = words(e);
		return;
	}
	localBackup.folder.name = folder?.name ?? '';
	localBackup.folder.permission = await folderPermission(folder);
	if (localBackup.folder.permission !== 'granted') {
		localBackup.folder.permission = await askFolderPermission(folder);
	}
	if (localBackup.folder.permission === 'granted') await folderBackupNow();
}

/** "Schreiben erlauben": the browser asks again (a click). */
export async function allowFolder() {
	folder ??= await savedBackupFolder();
	if (!folder) return;
	localBackup.folder.permission = await askFolderPermission(folder);
	if (localBackup.folder.permission === 'granted') await folderBackupNow();
}

/** "Ordner nicht mehr verwenden": the handle goes; the files in the folder stay. */
export async function stopFolder() {
	folder = null;
	await forgetBackupFolder();
	localBackup.folder.name = '';
	localBackup.folder.permission = '';
	localBackup.folder.at = 0;
	if (laterTimer) clearTimeout(laterTimer);
	laterTimer = null;
}

/**
 * Write the folder's next file, when there is something new – or a full
 * backup, when there is no chain yet or it is due for a new one – and
 * delete the chains past the newest `keep`.
 *
 * @param {{ full?: boolean }} [opts]
 */
export async function folderBackupNow({ full = false } = {}) {
	const store = currentStore();
	if (!store || !mayBackUp()) return;
	folder ??= await savedBackupFolder();
	if (!folder) return;
	const permission = await folderPermission(folder);
	localBackup.folder.permission = permission;
	if (permission !== 'granted') return;
	Object.assign(localBackup, {
		busy: 'folder',
		error: null,
		made: null,
		nothingNew: false,
		progress: null
	});
	try {
		const device = deviceId();
		const state = await loadLocal(store.settings, device, 'folder');
		const file = await nextLocalFile({
			state,
			build,
			appVersion: appVersion(),
			full: full || startsOver(state),
			onProgress: (p) => (localBackup.progress = p)
		});
		lastWrite = Date.now();
		if (!file) {
			localBackup.nothingNew = true;
			return;
		}
		await writeFolderFile(folder, file.name, file.bytes);
		await saveLocal(store.settings, device, 'folder', file.next);
		localBackup.made = file.record;
		localBackup.folder.last = file.record;
		const old = namesToDelete(
			await folderNames(folder),
			localBackup.options.keep,
			chainIdOf(file.record.root)
		);
		await removeFolderFiles(folder, old);
	} catch (e) {
		localBackup.error = t('localBackup.folder.failed', { error: words(e) });
	} finally {
		Object.assign(localBackup, { busy: '', progress: null });
	}
}

/** Whether the folder's chain lacks something the books have. */
async function folderBehind() {
	const store = currentStore();
	if (!store) return false;
	const state = await loadLocal(store.settings, deviceId(), 'folder');
	if (!state.chain || !chainFitsBooks(state.chain) || startsOver(state)) return true;
	return (await unsavedCollections(state.chain)).length > 0;
}

/** Compare and write, within the rate; else plan it for when the rate allows. */
async function maybeWrite() {
	folder ??= await savedBackupFolder();
	if (!folder || !mayBackUp()) return;
	if ((await folderPermission(folder)) !== 'granted') {
		localBackup.folder.permission = await folderPermission(folder);
		return;
	}
	if (!(await folderBehind())) return;
	const wait = lastWrite + every() - Date.now();
	if (wait > 0) {
		if (laterTimer) return;
		localBackup.folder.at = Date.now() + wait;
		laterTimer = setTimeout(() => {
			laterTimer = null;
			localBackup.folder.at = 0;
			maybeWrite().catch((e) => console.warn('folder backup:', e));
		}, wait);
		return;
	}
	await folderBackupNow();
}

function soon() {
	if (settleTimer) clearTimeout(settleTimer);
	settleTimer = setTimeout(() => {
		settleTimer = null;
		maybeWrite().catch((e) => console.warn('folder backup:', e));
	}, SETTLE_MS);
}

/**
 * While the books are open: the folder written when they open, and after
 * writes whenever its chain lacks something. Returns the stop.
 */
export function watchFolderBackup() {
	const store = currentStore();
	if (!store || !folderBackupSupported()) return () => {};
	let stopped = false;
	// Watched from the start: a folder chosen later is written after writes too.
	stops = COLLECTIONS.map((name) => store[name].onChange(soon));
	(async () => {
		await loadLocalBackup().catch(() => {});
		if (!stopped) await maybeWrite();
	})().catch((e) => console.warn('folder backup:', e));
	return () => {
		stopped = true;
		for (const stop of stops) stop();
		stops = [];
		if (settleTimer) clearTimeout(settleTimer);
		if (laterTimer) clearTimeout(laterTimer);
		settleTimer = laterTimer = null;
		localBackup.folder.at = 0;
	};
}

// ——— Restore from a file ———

export const fileRestore = $state({
	/** @type {'' | 'reading' | 'restoring' | 'done'} */
	phase: '',
	/** Bytes read of the file being read. */
	bytes: /** @type {{ read: number, total: number, file: number, files: number } | null} */ (null),
	/** @type {{ collection: string, joined: number }[]} */
	result: [],
	increments: 0,
	/** @type {string | null} */
	error: null,
	/** @type {string | null} */
	detail: null
});

/**
 * A file's bytes as they are read, in pieces: a backup of several hundred
 * megabytes is never held whole (archive.js opens it frame by frame).
 *
 * @param {Blob} file @param {(read: number) => void} onRead
 * @returns {AsyncIterable<Uint8Array>}
 */
export async function* readFile(file, onRead) {
	const reader = file.stream().getReader();
	let read = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) return;
			read += value.length;
			onRead(read);
			yield value;
		}
	} finally {
		reader.releaseLock();
	}
}

/**
 * "Aus Datei wiederherstellen": the files the person chose – a full backup
 * and its increments – opened and checked as on Aleph (the key first, every
 * frame as it is read, each increment against the full backup's root) and
 * put back; the page reloads at the end. Which file is the full one is
 * found by opening them: the names only sort them.
 *
 * @param {File[]} files
 */
export async function restoreFromFiles(files) {
	if (!files.length || fileRestore.phase || restoreRun.phase) return;
	Object.assign(fileRestore, {
		phase: 'reading',
		bytes: null,
		result: [],
		increments: 0,
		error: null,
		detail: null
	});
	const letSleep = keepAwake();
	try {
		const ordered = restoreOrder(files);
		/** @param {File} file @param {number} index */
		const sourceOf = (file, index) => () =>
			readFile(file, (read) => {
				fileRestore.bytes = { read, total: file.size, file: index + 1, files: ordered.length };
			});
		/** @type {any} */
		let done = null;
		for (const [i, full] of ordered.entries()) {
			const rest = ordered.filter((_, j) => j !== i);
			try {
				done = await restoreBackup(
					sourceOf(full, 0),
					(p) => {
						if (p.stage === 'joining' || p.stage === 'database') {
							fileRestore.phase = 'restoring';
							fileRestore.bytes = null;
						}
					},
					{
						...(rest.length
							? { increments: rest.map((f, j) => sourceOf(f, j + 1)), base: ROOT_OF_FULL }
							: {})
					}
				);
				break;
			} catch (e) {
				// An increment opened first: try the next file as the full one.
				if (/** @type {any} */ (e)?.name === 'IncrementWithoutBaseError' && i < ordered.length - 1)
					continue;
				throw e;
			}
		}
		if (!done) throw new Error(t('restore.isIncrement'));
		fileRestore.result = done.databases;
		fileRestore.increments = done.increments ?? 0;
		fileRestore.phase = 'done';
		setTimeout(() => location.reload(), 2500);
	} catch (e) {
		fileRestore.phase = '';
		if (/** @type {any} */ (e)?.booksClosed) setTimeout(() => location.reload(), 4000);
		fileRestore.error = restoreErrorText(e);
		fileRestore.detail =
			e instanceof Error && e.message && e.message !== fileRestore.error ? e.message : null;
	} finally {
		letSleep();
	}
}
