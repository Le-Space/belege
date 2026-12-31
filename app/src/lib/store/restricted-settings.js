// Settings that are not every member's.
//
// Every record in the books is sealed with the database key, and a member's
// bundle carries that key (members/member-vault.js): whatever the settings
// hold, a member's device can open. Some settings are meant for fewer people
// than that – the accounts a hosted bridge reads, the books' own account
// keys –, so their value is sealed a second time, under a key of its tier,
// before it is written:
//
//   owner   from the books' root R, which no member bundle carries: the
//           hosted bridge's accounts and node keys, the books' NEAR key, the
//           Bitcoin wallets' account keys
//   backup  from the backup key: the owner, and a member who backs up – the
//           Aleph key the books' backups are signed with
//   bridge  from the bridge key's base: the owner, and a member allowed the
//           bridge – the pairing with its token
//
// A record of such a setting keeps its `key` readable; its `value` holds only
// what every member may see of it (`clearPartOf`: a peer id, the times – null
// for a key), and the whole value is in `sealed`. A device without the tier's
// key sees that part (`locked` says why), and refuses to write the setting. A record
// written before this seal existed holds its value in the clear: the owner's
// device seals it again at unlock (`sealRestrictedSettings`). Old versions
// stay in the log – what a member may have kept already has to be renewed at
// the service it opens.
//
// Nothing here is written anywhere but into the settings record; the keys
// live in memory for the session, like every other key.

import { deriveBackupKey, deriveBridgeAuthBase } from '../database-keys.js';

/** Bumping it makes every owner-only setting unreadable. */
export const OWNER_SETTINGS_INFO = 'belege/owner-settings/v1';
/** Under the backup key: bumping it makes the backup-tier settings unreadable. */
export const BACKUP_SETTINGS_INFO = 'belege/backup-settings/v1';
/** Under the bridge key's base: bumping it makes the bridge-tier settings unreadable. */
export const BRIDGE_SETTINGS_INFO = 'belege/bridge-settings/v1';

/** @typedef {'owner' | 'backup' | 'bridge'} Tier */
/** @typedef {Partial<Record<Tier, CryptoKey>>} RestrictedSettingsKeys */

/** @param {unknown} v */
const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
/** The value without these fields: what a member still sees. @param {string[]} fields */
const without =
	(...fields) =>
	(/** @type {unknown} */ value) =>
		isObject(value)
			? Object.fromEntries(
					Object.entries(/** @type {object} */ (value)).filter(([k]) => !fields.includes(k))
				)
			: null;

/**
 * Which settings are sealed under which tier, and what of them stays in the
 * clear for every member (`clear`; none: nothing). Every setting that holds a
 * secret is named here (restricted-settings.spec.js checks the list).
 *
 * @type {ReadonlyMap<string, { tier: Tier, clear?: (value: unknown) => unknown }>}
 */
export const RESTRICTED_SETTINGS = new Map([
	// The accounts a hosted bridge reads – mailbox, exchange, bank, indexers – and
	// the Enable Banking file; the integrations' settings beside them are no secret.
	[
		'bridge/hosted-settings',
		{
			tier: 'owner',
			clear: (/** @type {any} */ v) =>
				isObject(v) ? { config: isObject(v.config) ? v.config : {}, secrets: {}, files: {} } : null
		}
	],
	// The hosted bridge's node keys (Aleph, Phala); its peer id and times are no secret.
	['bridge/hosted', { tier: 'owner', clear: without('peerKey') }],
	['bridge/hosted-near', { tier: 'owner', clear: without('peerKey') }],
	// The books' NEAR account key.
	['bridge/near-key', { tier: 'owner' }],
	// The Bitcoin wallets' account keys (wallets/bitcoin-keys.js): each shows a whole wallet.
	['wallets/bitcoin-keys', { tier: 'owner' }],
	// The Aleph key the books' backups are signed with.
	['backup/aleph-key', { tier: 'backup' }],
	// The pairing: the bridge's peer and its key's generation in the clear, its HTTP token not.
	['bridge', { tier: 'bridge', clear: without('token') }]
]);

/** @param {unknown} key @returns {Tier | null} */
export const tierOf = (key) =>
	typeof key === 'string' ? (RESTRICTED_SETTINGS.get(key)?.tier ?? null) : null;

/**
 * What every member may see of a restricted setting's value; null for one
 * that shows nothing.
 *
 * @param {string} key @param {unknown} value
 */
export const clearPartOf = (key, value) => {
	const clear = RESTRICTED_SETTINGS.get(key)?.clear;
	return clear && value !== null && value !== undefined ? (clear(value) ?? null) : null;
};

const SEAL_VERSION = 1;

export class RestrictedSettingError extends Error {
	/** @param {string} key @param {Tier} tier */
	constructor(key, tier) {
		super(`The setting ${key} is not this device's to write (${tier}).`);
		this.name = 'RestrictedSettingError';
		this.key = key;
		this.tier = tier;
	}
}

/** @param {Uint8Array} secret @param {string} info */
async function aesKeyOf(secret, info) {
	if (!(secret instanceof Uint8Array) || secret.length < 32) {
		throw new Error('A settings key is derived from 32 secret bytes.');
	}
	const base = await crypto.subtle.importKey(
		'raw',
		/** @type {BufferSource} */ (secret),
		'HKDF',
		false,
		['deriveKey']
	);
	return crypto.subtle.deriveKey(
		{
			name: 'HKDF',
			hash: 'SHA-256',
			salt: new Uint8Array(0),
			info: new TextEncoder().encode(info)
		},
		base,
		{ name: 'AES-GCM', length: 256 },
		false,
		['encrypt', 'decrypt']
	);
}

/**
 * The keys of the tiers this device may open: all three from the books'
 * root on the owner's device; on a member's, those its bundle's keys give.
 *
 * @param {{ root?: Uint8Array | null, backup?: Uint8Array | null, bridgeAuth?: Uint8Array | null }} from
 * @returns {Promise<RestrictedSettingsKeys>}
 */
export async function restrictedSettingsKeys({ root, backup, bridgeAuth }) {
	/** @type {RestrictedSettingsKeys} */
	const keys = {};
	const backupKey = root ? await deriveBackupKey(root) : backup;
	const bridgeBase = root ? await deriveBridgeAuthBase(root) : bridgeAuth;
	if (root) keys.owner = await aesKeyOf(root, OWNER_SETTINGS_INFO);
	if (backupKey) keys.backup = await aesKeyOf(backupKey, BACKUP_SETTINGS_INFO);
	if (bridgeBase) keys.bridge = await aesKeyOf(bridgeBase, BRIDGE_SETTINGS_INFO);
	return keys;
}

/** @param {Uint8Array} bytes */
const toBase64 = (bytes) => {
	let s = '';
	for (const b of bytes) s += String.fromCharCode(b);
	return btoa(s);
};
/** @param {string} text */
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** What the seal is bound to: the setting's key and tier, so a sealed value cannot pose as another setting. */
const aadOf = (/** @type {string} */ key, /** @type {Tier} */ tier) =>
	new TextEncoder().encode(`belege/restricted-setting/v${SEAL_VERSION}:${tier}:${key}`);

/**
 * @param {CryptoKey} aes
 * @param {string} key the setting
 * @param {Tier} tier
 * @param {unknown} value
 */
export async function sealSettingValue(aes, key, tier, value) {
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const plain = new TextEncoder().encode(JSON.stringify(value));
	const ct = new Uint8Array(
		await crypto.subtle.encrypt(
			{ name: 'AES-GCM', iv, additionalData: aadOf(key, tier) },
			aes,
			plain
		)
	);
	return { v: SEAL_VERSION, tier, iv: toBase64(iv), ct: toBase64(ct) };
}

/**
 * @param {CryptoKey} aes
 * @param {string} key the setting
 * @param {{ v: number, tier: Tier, iv: string, ct: string }} sealed
 */
export async function openSettingValue(aes, key, sealed) {
	if (sealed?.v !== SEAL_VERSION) throw new Error('A sealed setting of another version.');
	const plain = await crypto.subtle.decrypt(
		{ name: 'AES-GCM', iv: fromBase64(sealed.iv), additionalData: aadOf(key, sealed.tier) },
		aes,
		fromBase64(sealed.ct)
	);
	return JSON.parse(new TextDecoder().decode(plain));
}

/** @param {any} record whether it holds a restricted setting's value in the clear */
export const heldInClear = (record) =>
	Boolean(tierOf(record?.key)) &&
	!record.sealed &&
	record.value !== null &&
	record.value !== undefined;

/**
 * The settings collection, sealing and opening restricted settings on the
 * way: what callers read and write stays `{ key, value }`.
 *
 * @param {import('./repository.js').Collection} inner
 * @param {RestrictedSettingsKeys} keys
 * @returns {import('./repository.js').Collection}
 */
export function withRestrictedSettings(inner, keys) {
	/** A record as callers see it: opened when this device has its tier's key, else unset and `locked`. */
	async function opened(/** @type {any} */ record) {
		const tier = tierOf(record?.key);
		if (!record || !tier) return record;
		if (!record.sealed) {
			// Written before the seal: shown whole only to whom the tier is.
			return keys[tier]
				? record
				: { ...record, value: clearPartOf(record.key, record.value), locked: tier };
		}
		const locked = { ...record, value: clearPartOf(record.key, record.value), locked: tier };
		const aes = keys[/** @type {Tier} */ (record.sealed.tier)];
		if (!aes || record.sealed.tier !== tier) return locked;
		try {
			const value = await openSettingValue(aes, record.key, record.sealed);
			const { sealed, ...rest } = record;
			return sealed ? { ...rest, value } : record;
		} catch {
			return locked;
		}
	}

	/** What goes into the log for a record callers hand in. */
	async function sealed(/** @type {Record<string, any>} */ input) {
		const tier = tierOf(input?.key);
		if (!tier) return input;
		const aes = keys[tier];
		const { locked, sealed: kept, ...rest } = input;
		if (!aes) {
			// Handed back exactly as it is stored, unopened: kept as it is (a soft delete).
			const stored = locked && kept && input.id ? await inner.get(input.id) : null;
			if (
				stored &&
				stored.key === input.key &&
				stored.sealed?.ct === kept.ct &&
				JSON.stringify(stored.value ?? null) === JSON.stringify(rest.value ?? null)
			) {
				return { ...rest, value: stored.value ?? null, sealed: stored.sealed };
			}
			throw new RestrictedSettingError(input.key, tier);
		}
		if (rest.value === null || rest.value === undefined) {
			return { ...rest, value: null, sealed: null };
		}
		return {
			...rest,
			value: clearPartOf(input.key, rest.value),
			sealed: await sealSettingValue(aes, input.key, tier, rest.value)
		};
	}

	return {
		...inner,
		async get(id) {
			return opened(await inner.get(id));
		},
		async list({ includeDeleted = false, where } = {}) {
			const all = await Promise.all((await inner.list({ includeDeleted })).map(opened));
			return where ? all.filter(where) : all;
		},
		async put(input) {
			const stored = await inner.put(await sealed(input));
			return opened(stored);
		},
		async softDelete(id) {
			return opened(await inner.softDelete(id));
		},
		async restore(input) {
			// A record from a backup or a move as it came, sealed already: kept.
			const stored =
				input?.sealed && tierOf(input.key) && !input.locked
					? await inner.restore(input)
					: await inner.restore(/** @type {any} */ (await sealed(input)));
			return opened(stored);
		}
	};
}

/**
 * The owner's device seals what was written in the clear before (and every
 * deleted version's value is cleared too). A member's device does not: its
 * write would count as the member's.
 *
 * @param {import('./repository.js').Collection} settings wrapped by `withRestrictedSettings`
 * @param {import('./repository.js').Collection} inner the same collection unwrapped
 * @returns {Promise<string[]>} the settings sealed
 */
export async function sealRestrictedSettings(settings, inner) {
	/** @type {string[]} */
	const done = [];
	for (const record of await inner.list({ includeDeleted: true })) {
		if (!heldInClear(record)) continue;
		await settings.put(record.deleted ? { ...record, value: null } : record);
		done.push(record.key);
	}
	return done;
}
