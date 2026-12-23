// "Automatisch in einen Ordner sichern" (#1198): a folder the person picks
// once, written with the File System Access API (Chromium on a desktop; the
// option is hidden elsewhere).
//
// As with the receipt folder (receipts/folder.js), the directory handle is
// kept in a small IndexedDB database of its own (`belege/backup-folder`),
// unsealed: it is the browser's permission token for one folder, not a
// secret, and holds nothing of the books. Where the browser will not store
// it, it is kept for this tab only.
//
// Write permission is the browser's to give: Chrome keeps it across visits
// when the person chose "Bei jedem Besuch zulassen" (Chrome 122+); otherwise
// it asks again in each session, and only from a click.

const DB = 'belege/backup-folder';
const STORE = 'handles';
const KEY = 'backups';

/** @typedef {'granted' | 'prompt' | 'denied'} FolderPermission */

/** @type {any} a handle the browser would not store */
let inMemory = null;

/** Whether this browser can write into a folder the person picks. */
export function folderBackupSupported() {
	return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

/** @returns {Promise<IDBDatabase>} */
function openDb() {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(DB, 1);
		request.onupgradeneeded = () => request.result.createObjectStore(STORE);
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

/**
 * @param {'readonly' | 'readwrite'} mode
 * @param {(store: IDBObjectStore) => IDBRequest} fn
 */
async function withStore(mode, fn) {
	const db = await openDb();
	try {
		return await new Promise((resolve, reject) => {
			const request = fn(db.transaction(STORE, mode).objectStore(STORE));
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
	} finally {
		db.close();
	}
}

/** @returns {Promise<any | null>} the folder picked before, a FileSystemDirectoryHandle */
export async function savedBackupFolder() {
	if (!folderBackupSupported()) return null;
	if (inMemory) return inMemory;
	try {
		return (await withStore('readonly', (s) => s.get(KEY))) ?? null;
	} catch {
		return null;
	}
}

/** Ask the person for a folder (needs a click) and remember it. */
export async function pickBackupFolder() {
	const handle = await /** @type {any} */ (window).showDirectoryPicker({
		id: 'belege-backups',
		mode: 'readwrite'
	});
	try {
		await withStore('readwrite', (s) => s.put(handle, KEY));
		inMemory = null;
	} catch {
		// Not storable here: for this tab.
		inMemory = handle;
	}
	return handle;
}

export async function forgetBackupFolder() {
	inMemory = null;
	await withStore('readwrite', (s) => s.delete(KEY)).catch(() => {});
}

/**
 * Whether this page may write into the folder now.
 *
 * @param {any} handle
 * @returns {Promise<FolderPermission>}
 */
export async function folderPermission(handle) {
	const state = await handle?.queryPermission?.({ mode: 'readwrite' }).catch(() => 'denied');
	return state === 'granted' || state === 'prompt' ? state : state ? 'denied' : 'granted';
}

/**
 * Ask for write permission: only from a click.
 *
 * @param {any} handle
 * @returns {Promise<FolderPermission>}
 */
export async function askFolderPermission(handle) {
	const state = await handle?.requestPermission?.({ mode: 'readwrite' }).catch(() => 'denied');
	return state === 'granted' || state === 'prompt' ? state : 'denied';
}

/**
 * Write a file into the folder. The browser writes into a file beside it and
 * puts it in place when it is closed: a file cut short by a closed tab never
 * carries the name.
 *
 * @param {any} handle @param {string} name @param {Uint8Array} bytes
 */
export async function writeFolderFile(handle, name, bytes) {
	const file = await handle.getFileHandle(name, { create: true });
	const writable = await file.createWritable();
	try {
		await writable.write(bytes);
		await writable.close();
	} catch (error) {
		await writable.abort?.().catch(() => {});
		throw error;
	}
}

/** The names of the files in the folder (not its subfolders). @param {any} handle */
export async function folderNames(handle) {
	/** @type {string[]} */
	const names = [];
	for await (const entry of handle.values()) if (entry.kind === 'file') names.push(entry.name);
	return names;
}

/** @param {any} handle @param {string[]} names */
export async function removeFolderFiles(handle, names) {
	for (const name of names) await handle.removeEntry(name).catch(() => {});
}
