// The Bitcoin wallets' account keys (xpub, ypub, zpub), #1203: a map from a
// wallet's fingerprint – its address in the wallet list – to its key, the
// address type and the look-ahead, in one setting only the owner opens
// (store/restricted-settings.js). An account key spends nothing, but it shows
// every address and payment of the wallet, past and future; so a member sees
// the wallet and its bookings, never the key, and a member's device cannot
// read the wallet: the owner's does.
//
// A wallet whose key is here says so in the list (`keyIn: 'books'`), which
// every member may see. One without is read with the key in the bridge's
// keychain (`pnpm setup:bitcoin`), as before there was a key here.
//
// No message of this file holds a key.

import { getSetting, setSetting } from '../store/settings.js';
import { t } from '../i18n/index.js';

/** The setting; sealed at the owner's tier (restricted-settings.js). */
export const BITCOIN_KEYS = 'wallets/bitcoin-keys';

/** @typedef {{ key: string, type: 'p2wpkh' | 'p2sh-p2wpkh' | 'p2pkh', lookAhead?: number }} AccountKey `lookAhead` only when it is not the usual 20 */

/** The derivation is loaded when a key is typed: no other wallet needs it. */
const bitcoin = () => import('@le-space/chains/bitcoin');

/** The usual look-ahead and the most a person may set (@le-space/chains bitcoin.js; bitcoin-keys.spec.js compares). */
export const LOOK_AHEAD = Object.freeze({ usual: 20, most: 200 });

export class BitcoinKeyError extends Error {
	/** @param {string} code @param {string} message */
	constructor(code, message) {
		super(message);
		this.name = 'BitcoinKeyError';
		this.code = code;
	}
}
/** @param {string} code `WALLET_KEY_…` @param {string} word its words (`messages.wallets.bitcoin.*`) @param {Record<string, string | number>} [params] */
const keyError = (code, word, params) =>
	new BitcoinKeyError(code, t(`messages.wallets.bitcoin.${word}`, params));

/**
 * The look-ahead as typed: a whole number from 20 to 200, empty for 20.
 *
 * @param {unknown} typed
 */
export function cleanLookAhead(typed) {
	const text = String(typed ?? '').trim();
	const n = text ? (/^\d+$/.test(text) ? Number(text) : NaN) : LOOK_AHEAD.usual;
	if (!(n >= LOOK_AHEAD.usual && n <= LOOK_AHEAD.most)) {
		throw keyError('WALLET_KEY_LOOK_AHEAD', 'lookAhead', {
			from: LOOK_AHEAD.usual,
			to: LOOK_AHEAD.most
		});
	}
	return n;
}

/**
 * A key as typed, checked: its form, its checksum, its address type and the
 * look-ahead. A seed phrase or a private key is refused.
 *
 * @param {{ key: string, type?: string, lookAhead?: unknown }} input
 * @returns {Promise<{ fingerprint: string, aliases: string[], entry: AccountKey }>}
 *   `aliases`: every fingerprint the same key can go by
 */
export async function checkAccountKey(input) {
	const lib = await bitcoin();
	const problem = lib.accountKeyProblem(input.key, input.type || undefined);
	if (problem) throw keyError(`WALLET_KEY_${problem.toUpperCase()}`, problem);
	const key = input.key.trim();
	const { type } = lib.parseExtendedKey(key, input.type || undefined);
	const lookAhead = cleanLookAhead(input.lookAhead);
	return {
		fingerprint: lib.keyFingerprint(key),
		aliases: lib.accountKeyFingerprints(key),
		entry: { key, type, ...(lookAhead === LOOK_AHEAD.usual ? {} : { lookAhead }) }
	};
}

/** @param {import('../store/repository.js').Collection} settings */
async function readKeys(settings) {
	const [record] = await settings.list({
		where: (/** @type {any} */ r) => r.key === BITCOIN_KEYS && !r.deleted
	});
	const value = record?.value;
	return {
		locked: Boolean(record?.locked),
		keys: /** @type {Record<string, AccountKey>} */ (
			value && typeof value === 'object' && !Array.isArray(value) ? value : {}
		)
	};
}

/**
 * Refuses a key the list has already: the same text, or the same key written
 * with another prefix – one wallet twice would book every payment twice.
 *
 * @param {import('../store/repository.js').Collection} settings
 * @param {import('./wallet-sync.js').Wallet[]} wallets
 * @param {string[]} fingerprints of the key to add
 */
export async function refuseSameKey(settings, wallets, fingerprints) {
	const own = wallets.filter((w) => w.chain === 'bitcoin');
	if (!own.length) return;
	const { keys } = await readKeys(settings);
	const lib = await bitcoin();
	for (const w of own) {
		const names = keys[w.address]
			? [w.address, ...lib.accountKeyFingerprints(keys[w.address].key)]
			: [w.address];
		if (!names.some((n) => fingerprints.includes(n))) continue;
		throw keyError('WALLET_KEY_KNOWN', w.keyIn === 'books' ? 'known' : 'knownInBridge', {
			name: w.name || w.address
		});
	}
}

/**
 * Keeps a wallet's key. Only the owner's device can.
 *
 * @param {import('../store/repository.js').Collection} settings
 * @param {string} fingerprint
 * @param {AccountKey} entry
 */
export async function keepKey(settings, fingerprint, entry) {
	const { locked, keys } = await readKeys(settings);
	// Not opened here: writing would drop the keys that are in it.
	if (locked) throw keyError('WALLET_KEY_OWNER', 'ownerChanges');
	await write(settings, { ...keys, [fingerprint]: entry });
}

/**
 * Takes a wallet's key out. The setting's earlier versions stay in the
 * database's log, sealed for the owner like this one.
 *
 * @param {import('../store/repository.js').Collection} settings
 * @param {string} fingerprint
 */
export async function forgetKey(settings, fingerprint) {
	const { locked, keys } = await readKeys(settings);
	if (locked) throw keyError('WALLET_KEY_OWNER', 'ownerChanges');
	if (!Object.hasOwn(keys, fingerprint)) return;
	const { [fingerprint]: gone, ...rest } = keys;
	if (gone) await write(settings, rest);
}

/** @param {import('../store/repository.js').Collection} settings @param {Record<string, AccountKey>} keys */
async function write(settings, keys) {
	try {
		await setSetting(settings, BITCOIN_KEYS, Object.keys(keys).length ? keys : null);
	} catch (/** @type {any} */ error) {
		if (error?.name === 'RestrictedSettingError')
			throw keyError('WALLET_KEY_OWNER', 'ownerChanges');
		throw error;
	}
}

/**
 * The key a wallet's sync sends along; null for a wallet that is read with the
 * key in the bridge's keychain. Throws where the key is the owner's, or gone:
 * never read with another one instead.
 *
 * @param {import('../store/repository.js').Collection} settings
 * @param {import('./wallet-sync.js').Wallet} wallet
 * @returns {Promise<AccountKey | null>}
 */
export async function keyForSync(settings, wallet) {
	const { locked, keys } = await readKeys(settings);
	if (Object.hasOwn(keys, wallet.address)) return keys[wallet.address];
	if (wallet.keyIn !== 'books') return null;
	throw locked
		? keyError('WALLET_KEY_OWNER', 'ownerReads')
		: keyError('WALLET_KEY_MISSING', 'missing');
}

/** A wallet's look-ahead; null where its key is not here to read. @param {import('../store/repository.js').Collection} settings @param {string} fingerprint */
export async function lookAheadOf(settings, fingerprint) {
	const keys = (await getSetting(settings, BITCOIN_KEYS)) ?? {};
	return Object.hasOwn(keys, fingerprint)
		? (keys[fingerprint].lookAhead ?? LOOK_AHEAD.usual)
		: null;
}

/**
 * Whether a history was read with the key the app sent. A bridge from before
 * #1203 passes the parameter over and reads with its keychain's key, which may
 * be the same key with another address type; what it answers is not booked.
 *
 * @param {{ keyFrom?: string }} result
 */
export function requireKeyUsed(result) {
	if (result?.keyFrom !== 'request') throw keyError('WALLET_BRIDGE_OUTDATED', 'bridgeOutdated');
}

/** What such a bridge refuses with: it knows only its keychain's key. @param {any} error */
export function outdatedOr(error) {
	return ['WALLET_NOT_SET_UP', 'WALLET_KEY_CHANGED'].includes(error?.code)
		? keyError('WALLET_BRIDGE_OUTDATED', 'bridgeOutdated')
		: error;
}
