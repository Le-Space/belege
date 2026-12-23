// The chains of the backups this device writes into a folder or downloads
// (#1198): the same sealed files as on Aleph (archive.js), a full one first,
// then increments – but chains of their own. An increment is worth only as
// much as the files before it, and those are in this device's folder or
// downloads, not on Aleph nor on another device. So each device keeps one
// chain per way (`folder`, `download`), apart from Aleph's (chain.js), and a
// chain is named by its full backup's root (archive.js `backupRoot`), as the
// restore checks it.
//
// Kept in the sealed settings, one record per device and way: its heads and
// files – CIDs, nothing of the books in the clear – and the last file made,
// which the backup card shows and the reminder counts (reminder.js). The
// device is a random name kept in this browser (nothing of the books in it).

import { CID } from 'multiformats/cid';
import { sha256 } from 'multiformats/hashes/sha2';

import { getSetting, setSetting } from '../../store/settings.js';
import { backupRoot } from '../archive.js';
import { chainAfter, chainFromBase } from '../chain.js';
import { backupFileName } from './naming.js';

/** @typedef {'folder' | 'download'} LocalTarget */

/**
 * The last file a way wrote.
 *
 * @typedef {object} LocalRecord
 * @property {string} at ISO
 * @property {string} name the file's
 * @property {number} size bytes
 * @property {'full' | 'increment'} kind
 * @property {number} sequence 0 for the full backup
 * @property {string} root the chain's: its full backup's root CID
 */

/**
 * @typedef {object} LocalState
 * @property {import('../archive.js').BackupChain | null} chain
 * @property {LocalRecord | null} last
 * @property {string | null} [started] when the chain's full backup was made, ISO
 */

export const LOCAL_PREFIX = 'backup/local/';
const RAW = 0x55;
const DEVICE_KEY = 'belege.backup-device';

/** @param {string} device @param {LocalTarget} target */
export const localKey = (device, target) => `${LOCAL_PREFIX}${device}/${target}`;

/**
 * This browser's name for itself among the books' devices: random, kept
 * here. Without storage (a private window), one for this tab.
 *
 * @param {Storage | undefined} [storage]
 */
export function deviceId(storage = globalThis.localStorage) {
	try {
		const kept = storage?.getItem(DEVICE_KEY);
		if (kept && /^[0-9a-f]{12}$/.test(kept)) return kept;
	} catch {
		// Private mode.
	}
	const made = [...crypto.getRandomValues(new Uint8Array(6))]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
	try {
		storage?.setItem(DEVICE_KEY, made);
	} catch {
		// For this tab only.
	}
	return made;
}

/**
 * @param {import('../../store/repository.js').Collection} settings
 * @param {string} device @param {LocalTarget} target
 * @returns {Promise<LocalState>}
 */
export async function loadLocal(settings, device, target) {
	const v = /** @type {any} */ (await getSetting(settings, localKey(device, target)));
	return {
		chain: v?.chain && typeof v.chain.base === 'string' ? v.chain : null,
		last: v?.last && typeof v.last.at === 'string' ? v.last : null,
		started: typeof v?.started === 'string' ? v.started : null
	};
}

/**
 * @param {import('../../store/repository.js').Collection} settings
 * @param {string} device @param {LocalTarget} target @param {LocalState} state
 */
export const saveLocal = (settings, device, target, state) =>
	setSetting(settings, localKey(device, target), state);

/**
 * Every way's last file, on every device of the books: for "the last backup
 * of any kind" (reminder.js).
 *
 * @param {import('../../store/repository.js').Collection} settings
 * @returns {Promise<(LocalRecord & { device: string, target: string })[]>}
 */
export async function allLocalRecords(settings) {
	const records = await settings.list({
		where: (r) => typeof r.key === 'string' && r.key.startsWith(LOCAL_PREFIX)
	});
	return records.flatMap((r) => {
		const last = /** @type {any} */ (r.value)?.last;
		if (!last || typeof last.at !== 'string') return [];
		const [device = '', target = ''] = String(r.key).slice(LOCAL_PREFIX.length).split('/');
		return [{ ...last, device, target }];
	});
}

/**
 * What the session can build (session.svelte.js), handed in.
 *
 * @typedef {object} Builder
 * @property {(meta: { appVersion: string, onProgress?: (p: any) => void }) => Promise<{ sealed: Uint8Array, manifest: import('../archive.js').BackupManifest } | null | undefined>} makeBackup
 * @property {(meta: { chain: import('../archive.js').BackupChain, appVersion: string, onProgress?: (p: any) => void }) => Promise<any>} makeIncrement
 * @property {(chain: import('../archive.js').BackupChain) => boolean} chainFits whether the chain goes on in these databases
 */

/**
 * The next file of a way's chain: an increment when the chain goes on (and
 * null when nothing is new), else a full backup, which starts a new chain.
 * The chain moves only when `commit` is called – once the file is written.
 *
 * @param {object} params
 * @param {LocalState} params.state
 * @param {Builder} params.build
 * @param {string} params.appVersion
 * @param {boolean} [params.full] a full backup even when the chain could go on
 * @param {() => Date} [params.now]
 * @param {(p: any) => void} [params.onProgress]
 * @returns {Promise<{ bytes: Uint8Array, name: string, record: LocalRecord, next: LocalState } | null>}
 */
export async function nextLocalFile({
	state,
	build,
	appVersion,
	full = false,
	now = () => new Date(),
	onProgress
}) {
	const at = now();
	const chain = !full && state.chain && build.chainFits(state.chain) ? state.chain : null;
	if (chain) {
		const built = await build.makeIncrement({ chain, appVersion, onProgress });
		if (!built) return null;
		const sequence = chain.sequence + 1;
		// The increment's own name in the chain (`previous`): the CID of its bytes.
		const id = CID.createV1(RAW, await sha256.digest(built.sealed)).toString();
		const name = backupFileName({ at, root: chain.base, sequence });
		const record = /** @type {LocalRecord} */ ({
			at: at.toISOString(),
			name,
			size: built.sealed.length,
			kind: 'increment',
			sequence,
			root: chain.base
		});
		return {
			bytes: built.sealed,
			name,
			record,
			next: {
				chain: await chainAfter(chain, built, id, 'processed'),
				last: record,
				started: state.started ?? null
			}
		};
	}
	const built = await build.makeBackup({ appVersion, onProgress });
	if (!built) return null;
	const root = await backupRoot(built.manifest);
	const name = backupFileName({ at, root, sequence: 0 });
	const record = /** @type {LocalRecord} */ ({
		at: at.toISOString(),
		name,
		size: built.sealed.length,
		kind: 'full',
		sequence: 0,
		root
	});
	return {
		bytes: built.sealed,
		name,
		record,
		next: { chain: chainFromBase(built.manifest, root), last: record, started: record.at }
	};
}
