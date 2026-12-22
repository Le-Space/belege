// Keeping a backup on Aleph with this browser's own key (issue #77; the plan
// Belege shares with Le-Space/invoice#28).
//
// The bridge's account pays (`pnpm setup:aleph`). It lets the browser's key
// send STORE messages on BELEGE-BACKUP, once:
//
//   pnpm setup:aleph -- --authorize <address> --channel BELEGE-BACKUP
//
// From then on the browser keeps a backup alone: it uploads the sealed file to
// Aleph's IPFS host, signs the STORE for the account (`content.address`), paid
// in credits, and follows it until Aleph has decided. The bridge does not
// have to run. Until the grant, the bridge signs, as before.
//
// The key is made in this browser and kept in the sealed settings, as the
// bridge token is: it goes with the books to own devices and into every
// backup. Its address is public; it is what the grant names. A stolen key
// could only have Aleph keep files on that one channel at the account's cost.
// It opens no backup (they are sealed with the passkey's key) and moves no
// funds, and `pnpm setup:aleph -- --revoke <address>` takes the grant back.
//
// The backups are found by the paying account: Aleph lists the STORE messages
// whose `content.address` it is (`owners=`), whoever sent them, the bridge or
// this key (measured 2026-10-03). An empty browser needs that address, or a
// backup's CID; a paired bridge names the address.
//
// After Le-Space/invoice (app/src/lib/backup.js), by the same author. The
// storage bridge and the curve code are loaded only here, when they are used.

import { toHex } from '@le-space/ledger/bytes';

import { getSetting, setSetting } from '../store/settings.js';
import { isAlephKey, newAlephKey } from './aleph-key.js';
import { ingestUrlOf } from './history.js';
import { refusalOfAnswer } from './core/refusal.js';

/** The Aleph channel Belege's backups are kept on, and found by. */
export const BACKUP_CHANNEL = 'BELEGE-BACKUP';
/** The settings record with the paying account's address. */
export const OWNER_SETTING = 'backup/owner';
/** The settings record with this browser's Aleph key, as hex. */
export const KEY_SETTING = 'backup/aleph-key';
/** In E2E builds only: where a fake Aleph runs, set by the test. */
export const E2E_ALEPH_URL_KEY = 'belege.e2e.alephUrl';

const ALEPH = Object.freeze({
	ingestUrl: 'https://ipfs.aleph.cloud/api/v0/add',
	apiHost: 'https://api2.aleph.im',
	gateways: ['https://ipfs.aleph.cloud/ipfs']
});

/** @typedef {{ ingestUrl: string, apiHost: string, gateways: string[] }} AlephEndpoints */

/**
 * Where Aleph is: its own hosts, or the ones a paired bridge names (a fake on
 * 127.0.0.1 in tests). Only https, or http on 127.0.0.1, is taken.
 *
 * @param {{ ingestUrl?: string, apiHost?: string, gateways?: string[] } | null} [named]
 * @returns {AlephEndpoints}
 */
export function alephEndpoints(named) {
	/** @type {AlephEndpoints} */
	let own = ALEPH;
	// Written inline so every other build drops it.
	if (import.meta.env.VITE_E2E === 'true') {
		const base = globalThis.localStorage?.getItem(E2E_ALEPH_URL_KEY);
		if (base) own = { ingestUrl: `${base}/api/v0/add`, apiHost: base, gateways: [`${base}/ipfs`] };
	}
	const ingestUrl = ingestUrlOf(named?.ingestUrl);
	const apiHost = ingestUrlOf(named?.apiHost);
	const gateways = /** @type {string[]} */ (
		(named?.gateways ?? []).map(ingestUrlOf).filter(Boolean)
	);
	return {
		ingestUrl: ingestUrl ?? own.ingestUrl,
		apiHost: apiHost ? apiHost.replace(/\/+$/, '') : own.apiHost,
		gateways: gateways.length ? gateways : own.gateways
	};
}

/** @param {unknown} value */
export const isAddress = (value) =>
	typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value.trim());

/** @param {string} hex */
const fromHex = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));

/**
 * The paying account's address, as kept in the sealed settings.
 *
 * @param {import('../store/repository.js').Collection} settings
 * @returns {Promise<string | null>}
 */
export async function loadOwner(settings) {
	const value = await getSetting(settings, OWNER_SETTING);
	return isAddress(value) ? value : null;
}

/**
 * Keep the paying account's address, in EIP-55 form: Aleph keys accounts by it.
 *
 * @param {import('../store/repository.js').Collection} settings
 * @param {string} address
 * @returns {Promise<string>} the address as kept
 */
export async function saveOwner(settings, address) {
	if (!isAddress(address)) throw new Error('Not an address: 0x and 40 hex digits.');
	const { toChecksumAddress } = await import('./aleph-signer.js');
	const owner = toChecksumAddress(address.trim());
	await setSetting(settings, OWNER_SETTING, owner);
	return owner;
}

/**
 * This browser's Aleph key: the one in the sealed settings, or a new one, kept there.
 *
 * The first key made for these books wins. A browser that made one before
 * its books came back from a backup, or before an own device synced in, finds
 * two records; it takes the older, which the account may already allow.
 *
 * A member's device makes none (#613): the key is the books', and the owner's
 * device makes it; until it has come by sync, there is none here (null).
 *
 * @param {import('../store/repository.js').Collection} settings
 * @param {{ create?: boolean }} [options]
 * @returns {Promise<Uint8Array | null>} null only with `create: false`
 */
export async function ensureBackupKey(settings, { create } = {}) {
	// Newest first, as the collection lists them (by ULID).
	const records = await settings.list({ where: (r) => r.key === KEY_SETTING });
	for (const { value } of [...records].reverse()) {
		if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value)) continue;
		const key = fromHex(value);
		if (isAlephKey(key)) return key;
	}
	// A key this device may not open (restricted-settings.js) is still the books': none made beside it.
	if (create === false || records.some((r) => r.locked)) return null;
	const key = newAlephKey();
	await settings.put({ key: KEY_SETTING, value: toHex(key) });
	return key;
}

/** The key's address: what the grant names. @param {Uint8Array} key */
export async function backupAddressOf(key) {
	const { alephAddressOf } = await import('./aleph-signer.js');
	return alephAddressOf(key);
}

/**
 * Has the paying account let this key send STORE on BELEGE-BACKUP? Read from
 * its `security` aggregate on Aleph, which anyone may read.
 *
 * @param {{ owner: string, address: string, endpoints?: AlephEndpoints, fetch?: typeof fetch }} params
 * @returns {Promise<boolean>}
 */
export async function isGranted({ owner, address, endpoints = alephEndpoints(), fetch: f }) {
	const { createAlephAuthorizer } = await import(
		'@le-space/orbitdb-storage-bridge/backends/aleph-pin'
	);
	const authorizer = createAlephAuthorizer({
		owner,
		// Only read here; the account's key is the bridge's, never this page's.
		sign: async () => {
			throw new Error('reading only');
		},
		apiHost: endpoints.apiHost,
		...(f ? { fetch: f } : {})
	});
	const same = (/** @type {unknown} */ a, /** @type {unknown} */ b) =>
		String(a).toLowerCase() === String(b).toLowerCase();
	return (await authorizer.read()).some(
		(grant) =>
			same(grant.address, address) &&
			(!grant.types?.length || grant.types.includes('STORE')) &&
			(!grant.channels?.length || grant.channels.includes(BACKUP_CHANNEL))
	);
}

/**
 * The paying account's credits, or null when Aleph does not say.
 *
 * @param {{ owner: string, endpoints?: AlephEndpoints, fetch?: typeof fetch }} params
 * @returns {Promise<number | null>}
 */
export async function creditsOf({ owner, endpoints = alephEndpoints(), fetch: f }) {
	const { alephCredits } = await import('@le-space/orbitdb-storage-bridge/backends/aleph-pin');
	return alephCredits(owner, { apiHost: endpoints.apiHost, ...(f ? { fetch: f } : {}) });
}

/**
 * Aleph did not keep a backup; `reason` says why, when Aleph said (its error
 * code, the amounts for too few credits, its words – core/refusal.js reads
 * it), and `itemHash` names the STORE it refused, so the history's row can
 * ask Aleph about it again later.
 */
export class BackupRefusedError extends Error {
	/**
	 * @param {'credits' | 'rejected'} kind
	 * @param {Record<string, unknown>} reason
	 * @param {string} [itemHash] the refused STORE
	 */
	constructor(kind, reason, itemHash) {
		super(
			kind === 'credits'
				? 'Aleph wants more credits for a day of this backup.'
				: 'Aleph did not keep the backup.'
		);
		this.name = 'BackupRefusedError';
		this.kind = kind;
		this.reason = reason;
		if (itemHash) this.itemHash = itemHash;
	}
}

/**
 * The pin Aleph takes beside an upload (storage bridge `createAlephBackend`,
 * `putBlob`): the STORE message signed with this browser's key for the
 * paying account, which Aleph's API node then keeps in the same call as the
 * upload. Also what `keepWithKey` sends on its own.
 *
 * @param {{ owner: string, key: Uint8Array, endpoints?: AlephEndpoints, fetch?: typeof fetch }} params
 */
export async function backupPin({ owner, key, endpoints = alephEndpoints(), fetch: f }) {
	const [{ createAlephPin }, { alephAddressOf, alephSign }] = await Promise.all([
		import('@le-space/orbitdb-storage-bridge/backends/aleph-pin'),
		import('./aleph-signer.js')
	]);
	return createAlephPin({
		sender: alephAddressOf(key),
		owner,
		sign: async (_address, message) => alephSign(key, message),
		apiHost: endpoints.apiHost,
		channel: BACKUP_CHANNEL,
		...(f ? { fetch: f } : {})
	});
}

/** How long a STORE is followed until Aleph decides; shorter in the end-to-end tests (only in a build for them). */
const followFor = () =>
	(import.meta.env.VITE_E2E === 'true' &&
		Number(/** @type {any} */ (globalThis).__belegeBackupSettleMs)) ||
	60_000;

/**
 * Aleph's final word on a STORE it was sent: followed while pending; a
 * refusal thrown with its amounts.
 *
 * @param {{ itemHash: string, status: string }} sent
 * @param {{ endpoints?: AlephEndpoints, fetch?: typeof fetch, settle?: { timeout?: number, interval?: number } }} [options]
 * @returns {Promise<{ itemHash: string, status: string }>}
 * @throws {BackupRefusedError} when Aleph refuses to keep it
 */
export async function settleKept(
	sent,
	{ endpoints = alephEndpoints(), fetch: f, settle = {} } = {}
) {
	const { waitForMessage } = await import('@le-space/orbitdb-storage-bridge/backends/aleph-pin');
	/** @type {any} */
	const final =
		sent.status === 'pending'
			? await waitForMessage(sent.itemHash, {
					apiHost: endpoints.apiHost,
					timeout: settle.timeout ?? followFor(),
					interval: settle.interval ?? 2_000,
					...(f ? { fetch: f } : {})
				})
			: sent;
	const why = refusalOfAnswer(final);
	if (why) {
		throw new BackupRefusedError(
			why.code === 'credits' ? 'credits' : 'rejected',
			{
				errorCode: why.alephCode ?? null,
				...(why.credits !== undefined ? { credits: why.credits } : {}),
				...(why.required !== undefined ? { required: why.required } : {}),
				...(why.message !== undefined ? { message: why.message } : {})
			},
			sent.itemHash
		);
	}
	return { itemHash: sent.itemHash, status: final.status };
}

/**
 * Have Aleph keep an uploaded backup: a STORE signed with this key for the
 * paying account, paid in credits, followed until Aleph has decided.
 *
 * @param {object} params
 * @param {string} params.cid what Aleph answered for the upload
 * @param {string} params.owner the paying account
 * @param {Uint8Array} params.key this browser's Aleph key
 * @param {AlephEndpoints} [params.endpoints]
 * @param {string} [params.ref] an increment's: the CID of the full backup it builds on
 * @param {number} [params.size] the file's bytes, into the STORE (`content.size`): a
 *   restore then knows what it fetches, and refuses a download that came back short
 * @param {typeof fetch} [params.fetch]
 * @param {{ timeout?: number, interval?: number }} [params.settle]
 * @returns {Promise<{ itemHash: string, status: string, sender: string, address: string, ref?: string }>}
 * @throws {BackupRefusedError} when Aleph refuses to keep it
 */
export async function keepWithKey({
	cid,
	owner,
	key,
	endpoints = alephEndpoints(),
	ref,
	size,
	fetch: f,
	settle = {}
}) {
	const { alephAddressOf } = await import('./aleph-signer.js');
	const pin = await backupPin({ owner, key, endpoints, fetch: f });
	const sent = await pin(cid, {
		...(ref ? { ref } : {}),
		...(Number.isInteger(size) ? { size } : {})
	});
	const final = await settleKept(sent, { endpoints, fetch: f, settle });
	return {
		itemHash: sent.itemHash,
		status: final.status,
		sender: alephAddressOf(key),
		address: owner,
		...(ref ? { ref } : {})
	};
}

/**
 * @typedef {{ itemHash: string, status: string, sender?: string, address?: string, ref?: string }} Kept
 *   what keeps a backup on Aleph, as the history records it
 * @typedef {{ backend: ReturnType<typeof import('@le-space/orbitdb-storage-bridge/backends/aleph').createAlephBackend>,
 *   endpoints: AlephEndpoints, keep: (handle: any, ref?: string) => Promise<Kept> }} BackupUploader
 */

/**
 * What a backup goes up with (backup/run.svelte.js): the storage bridge's
 * Aleph backend – the IPFS host, else an API node (since 2026-10-26 the
 * host takes no uploads) – and what keeps the upload afterwards.
 *
 * - This browser's key, granted: the backend gets the pin, Aleph's API node
 *   keeps the file in the same call as the upload, up to 1 GiB; `keep` only
 *   follows the message to its final status.
 * - Else the bridge signs: an upload without a message, up to 25 MiB on the
 *   API node, and the bridge's STORE afterwards.
 *
 * @param {object} params
 * @param {string} params.owner the paying account
 * @param {Uint8Array | null} params.key this browser's Aleph key
 * @param {boolean} params.granted whether the account lets that key keep backups
 * @param {AlephEndpoints} [params.endpoints]
 * @param {{ keep: (cid: string, ref?: string, size?: number) => Promise<{ itemHash: string, status: string, address?: string, ref?: string }>, put?: (bytes: Uint8Array, name: string, ref?: string) => Promise<{ cid: string, itemHash: string, status: string, address: string, ref?: string }>, address?: string } | null} [params.bridge]
 *   the paired bridge, when it signs instead; with `put`, it uploads too
 * @param {typeof fetch} [params.fetch]
 * @returns {Promise<BackupUploader>}
 */
export async function createBackupUploader({
	owner,
	key,
	granted,
	endpoints = alephEndpoints(),
	bridge = null,
	fetch: f
}) {
	const [{ createAlephBackend }, { alephAddressOf }] = await Promise.all([
		import('@le-space/orbitdb-storage-bridge/backends/aleph'),
		import('./aleph-signer.js')
	]);
	const signs = granted && key ? await backupPin({ owner, key, endpoints, fetch: f }) : null;
	let backend = createAlephBackend({
		// With a pin that signs, the storage bridge sends the file to Aleph's API
		// node with its STORE in the same request (0.28.0), and the node keeps it
		// at once; the IPFS host is for an upload nothing here can sign for.
		ingestUrl: endpoints.ingestUrl,
		apiHost: endpoints.apiHost,
		gateways: endpoints.gateways,
		...(signs ? { pin: signs } : {}),
		...(f ? { fetch: f } : {})
	});
	// The bridge signs, and can take the bytes: through it, the file goes to
	// Aleph with its STORE in one request. Uploaded to the IPFS host by the app
	// and kept by a STORE afterwards, Aleph's nodes have to fetch the file from
	// the host, which has failed since November 2026 ("File not found"). A
	// bridge that cannot be given the bytes (another device's, an older one, a
	// backup above its limit) leaves the two steps.
	if (!signs && typeof bridge?.put === 'function') {
		const put = bridge.put;
		const inner = backend;
		const direct = inner.putBlob.bind(inner);
		/** @param {Uint8Array} bytes @param {any} [meta] */
		const putBlob = async (bytes, meta = {}) => {
			if (bytes.length <= BRIDGE_PUT_LIMIT) {
				try {
					const kept = await put(bytes, String(meta.name ?? 'belege-backup'), meta.ref);
					return {
						backend: 'aleph',
						id: kept.cid,
						size: bytes.length,
						...(meta.name ? { name: meta.name } : {}),
						retained: kept.status === 'processed',
						status: kept.status,
						itemHash: kept.itemHash,
						viaBridge: { address: kept.address, ...(kept.ref ? { ref: kept.ref } : {}) }
					};
				} catch (/** @type {any} */ e) {
					// Not reachable for bytes, or does not know the route: the two steps.
					if (![0, 401, 403, 404, 405, 413].includes(e?.status)) throw e;
				}
			}
			return direct(bytes, meta);
		};
		// The backend is frozen: the same one, with this upload in front.
		backend = Object.create(inner, { putBlob: { value: putBlob, enumerable: true } });
	}
	return {
		backend,
		endpoints,
		async keep(handle, ref) {
			// The bridge uploaded and kept it in one go: its answer is Aleph's word.
			if (handle?.viaBridge) {
				return {
					itemHash: String(handle.itemHash),
					status: String(handle.status),
					sender: handle.viaBridge.address,
					address: handle.viaBridge.address,
					...(handle.viaBridge.ref ? { ref: handle.viaBridge.ref } : {})
				};
			}
			// Kept in the same call as the upload: Aleph's word on it is what is left to get.
			if (handle?.itemHash && key) {
				const final = await settleKept(
					{ itemHash: String(handle.itemHash), status: String(handle.status ?? 'pending') },
					{ endpoints, fetch: f }
				);
				return {
					itemHash: final.itemHash,
					status: final.status,
					sender: alephAddressOf(key),
					address: owner,
					...(ref ? { ref } : {})
				};
			}
			// The size goes into the STORE, so a restore knows what it fetches.
			const size = Number.isInteger(handle?.size) ? handle.size : undefined;
			if (granted && key)
				return keepWithKey({ cid: handle.id, owner, key, endpoints, ref, size, fetch: f });
			if (bridge) return { ...(await bridge.keep(handle.id, ref, size)), sender: bridge.address };
			throw new Error('Nothing can keep this backup: no granted key and no bridge.');
		}
	};
}

/** What the bridge takes in one upload (bridge/src/aleph-backup.js MAX_BACKUP_BYTES). */
export const BRIDGE_PUT_LIMIT = 256 * 1024 * 1024;

/** STOREs per page of Aleph's list; the pages are read until the list ends. */
export const BACKUPS_PAGE = 50;
/** No more pages than this: 5,000 STOREs, years of increments. */
const BACKUPS_PAGES = 100;

/**
 * The backups kept for the paying account, newest first, from Aleph's public
 * messages API: those the bridge sent and those this key sent alike. A full
 * backup carries no `ref`; an increment carries its full backup's CID, and
 * with `ref` only that chain's increments are listed.
 *
 * Every page: Aleph answers 50 at a time, and an account that backs up by
 * itself passes that within weeks – a chain's older increments, and the full
 * backups before them, are on the later pages. A host that ignores `page`
 * answers the same STOREs again; that ends the reading too.
 *
 * @param {{ owner: string, ref?: string, endpoints?: AlephEndpoints, fetch?: typeof fetch }} params
 * @returns {Promise<{ cid: string, itemHash: string, sender: string, owner: string, time: number, ref?: string, size?: number }[]>}
 *   `size`: the bytes the STORE names (absent on backups made before 0.26.2)
 */
export async function findBackups({ owner, ref, endpoints = alephEndpoints(), fetch: f }) {
	const { listAlephStores } = await import('@le-space/orbitdb-storage-bridge/backends/aleph-pin');
	/** @type {Awaited<ReturnType<typeof listAlephStores>>['stores']} */
	const all = [];
	const seen = new Set();
	for (let page = 1; page <= BACKUPS_PAGES; page++) {
		const { stores, total } = await listAlephStores({
			owner,
			channel: BACKUP_CHANNEL,
			apiHost: endpoints.apiHost,
			pagination: BACKUPS_PAGE,
			page,
			...(ref ? { ref } : {}),
			...(f ? { fetch: f } : {})
		});
		let fresh = 0;
		for (const store of stores) {
			if (seen.has(store.itemHash)) continue;
			seen.add(store.itemHash);
			all.push(store);
			fresh++;
		}
		if (fresh === 0 || stores.length < BACKUPS_PAGE || (total !== null && all.length >= total)) {
			break;
		}
	}
	return all;
}

/**
 * Forget a chain of backups on Aleph (FORGET): its full backup – every STORE
 * that keeps that CID, a backup kept again has two – and every increment
 * that names it as `ref`, whoever sent them. Signed with this browser's key:
 * Aleph lets a FORGET's sender forget what it could have sent itself
 * (aleph-im/pyaleph#1156, live since 0.11), and the grant lets this key send
 * STORE on BELEGE-BACKUP for the account – also the bridge's own STOREs. The
 * files are unpinned and cost nothing from then on; nothing of that chain
 * can be restored again.
 *
 * @param {object} params
 * @param {string} params.base the chain's full backup's CID
 * @param {string} params.owner the paying account
 * @param {Uint8Array} params.key this browser's Aleph key
 * @param {AlephEndpoints} [params.endpoints]
 * @param {typeof fetch} [params.fetch]
 * @param {{ timeout?: number, interval?: number }} [params.settle]
 * @returns {Promise<{ forgotten: string[], rejected: string[], pending: string[], failed: string[] }>} item hashes
 */
export async function forgetChain({
	base,
	owner,
	key,
	endpoints = alephEndpoints(),
	fetch: f,
	settle = {}
}) {
	const [{ createAlephForget, forgetAlephStores }, { alephAddressOf, alephSign }] =
		await Promise.all([
			import('@le-space/orbitdb-storage-bridge/backends/aleph-pin'),
			import('./aleph-signer.js')
		]);
	const withFetch = f ? { fetch: f } : {};
	const forget = createAlephForget({
		sender: alephAddressOf(key),
		owner,
		sign: async (_address, message) => alephSign(key, message),
		apiHost: endpoints.apiHost,
		channel: BACKUP_CHANNEL,
		...withFetch
	});
	const common = {
		owner,
		channel: BACKUP_CHANNEL,
		forget,
		reason: `Belege: backup chain ${base} removed by its owner`,
		apiHost: endpoints.apiHost,
		settle: { timeout: settle.timeout ?? 60_000, interval: settle.interval ?? 2_000 },
		...withFetch
	};
	// The increments first: should the full backup's FORGET not go through,
	// what is left is still a backup one can restore.
	const increments = await forgetAlephStores({ ...common, ref: base });
	const full = await forgetAlephStores({
		...common,
		keep: (/** @type {{ cid: string, ref?: string }} */ s) => !(s.cid === base && !s.ref)
	});
	return {
		forgotten: [...increments.forgotten, ...full.forgotten],
		rejected: [...increments.rejected, ...full.rejected].map((r) => r.itemHash),
		pending: [...increments.pending, ...full.pending].map((r) => r.itemHash),
		failed: [...increments.failed, ...full.failed].map((r) => r.itemHash)
	};
}

/**
 * Credits a day for keeping one MiB on Aleph, paid in credits: what Aleph
 * asked for a day of a file when an account had too few (measured 2026-10-03,
 * the same rate as the fake in bridge/test/support/fake-aleph.js). An
 * estimate: Aleph sets the price, and says the real one only when it refuses.
 */
export const CREDITS_PER_MIB_DAY = 54;

/** About what keeping `bytes` costs a day, in credits. @param {number} bytes */
export const creditsPerDay = (bytes) => (bytes / 1048576) * CREDITS_PER_MIB_DAY;

/**
 * What Aleph says about a STORE now: `processed`, `pending`, `rejected`,
 * `forgotten` – or `unknown` when it does not know the message at all (a
 * request that never arrived, or was dropped before it was checked).
 *
 * @param {{ itemHash: string, endpoints?: AlephEndpoints, fetch?: typeof fetch }} params
 * @returns {Promise<string>}
 */
export async function storeStatus({ itemHash, endpoints = alephEndpoints(), fetch: f }) {
	return (await storeAnswer({ itemHash, endpoints, ...(f ? { fetch: f } : {}) })).status;
}

/**
 * The same, with why Aleph refused it, when it did: its error code and what
 * it said beside it (core/refusal.js `refusalOfAnswer` reads both).
 *
 * @param {{ itemHash: string, endpoints?: AlephEndpoints, fetch?: typeof fetch }} params
 * @returns {Promise<{ status: string, errorCode?: number, details?: unknown }>}
 */
export async function storeAnswer({ itemHash, endpoints = alephEndpoints(), fetch: f }) {
	const { messageStatus } = await import('@le-space/orbitdb-storage-bridge/backends/aleph-pin');
	const { status, errorCode, details } = await messageStatus(itemHash, {
		apiHost: endpoints.apiHost,
		...(f ? { fetch: f } : {})
	});
	return {
		status,
		...(Number.isInteger(errorCode) ? { errorCode: Number(errorCode) } : {}),
		...(status === 'rejected' && details != null ? { details } : {})
	};
}
