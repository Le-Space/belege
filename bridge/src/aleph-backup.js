// The backup's copy on Aleph Cloud (issue #77): the app hands over a sealed
// file, the bridge puts it on Aleph's IPFS and asks Aleph to keep it.
//
// Two steps, both through @le-space/orbitdb-storage-bridge. The app does the
// first itself, from the browser (no key needed), and asks the bridge only for
// the second (`pin`). `put`, for a browser that cannot reach Aleph, sends
// the bytes to the API node with the signed STORE in the same request
// (`POST /api/v0/ipfs/add_file`, storage bridge 0.28.0), so the node keeps
// them at once and has nothing to fetch. The two steps:
//   1. `backends/aleph` uploads the bytes to Aleph's IPFS host, without a key
//      (`POST https://ipfs.aleph.cloud/api/v0/add`); the answer is the file's
//      CID. Uploaded is not kept: Aleph drops what nobody pays for.
//   2. `backends/aleph-pin` sends a STORE message naming that CID to the Aleph
//      API (`POST /api/v0/messages`), signed with the bridge's own backup key
//      and paid in credits. Aleph keeps the file for as long as that key's
//      account has credits, and refuses it when the account has less than a
//      day of it (about 54 credits per MiB, measured 2026-10-03). An answer of
//      `pending` is followed until Aleph has decided; a refusal is an error
//      that says how many credits were there and how many are needed.
//
// The key is the bridge's own, made by `pnpm setup:aleph` and kept in the
// keychain (account `aleph-backup`): a secp256k1 key whose Ethereum address is
// the Aleph account that pays. It is never anyone's wallet, so a leaked bridge
// key costs at most the credits put on it, and the setup prints the address
// to fund, never the key. The signature is `personal_sign` (EIP-191) over
// what aleph-pin hands in, as a browser wallet would sign it.
//
// To get a backup back, the app asks for the list of the STORE messages kept
// for this account on BELEGE-BACKUP (`list`, the public messages API by
// `owners`, no key) and fetches the file from Aleph's gateway itself
// (`gateways`). By `owners`, the list also holds what another key sent for
// this account once it is allowed to (`pnpm setup:aleph -- --authorize`).
//
// What leaves: the sealed bytes (the app seals them before they get here –
// the bridge never sees a book in the clear) to Aleph – its IPFS host when
// the app uploads, its API node when the bridge does (`put`) – and the
// signed message with the address and the CID to the Aleph API. The log gets
// sizes, never a CID or the address.

import { keccak_256 } from '@noble/hashes/sha3.js';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { createAlephBackend } from '@le-space/orbitdb-storage-bridge/backends/aleph';
import {
	DEFAULT_ALEPH_API_HOST as DEFAULT_API,
	createAlephPin,
	listAlephStores,
	waitForMessage
} from '@le-space/orbitdb-storage-bridge/backends/aleph-pin';

import { toChecksumAddress } from '@le-space/chains/evm';

export const ALEPH_INGEST = 'https://ipfs.aleph.cloud/api/v0/add';
/** The channel the STORE messages go to: belege's own, so they can be found again. */
export const BACKUP_CHANNEL = 'BELEGE-BACKUP';
/** The largest backup the bridge takes in one piece. */
export const MAX_BACKUP_BYTES = 256 * 1024 * 1024;

/** @param {string} hex */
const bytesOf = (hex) => Uint8Array.from(Buffer.from(hex.replace(/^0x/, ''), 'hex'));

/**
 * Whether a string is a secp256k1 private key in hex (64 digits, `0x` optional).
 *
 * @param {unknown} key
 */
export function isBackupKey(key) {
	const k = String(key ?? '').trim();
	if (!/^(0x)?[0-9a-fA-F]{64}$/.test(k)) return false;
	return secp256k1.utils.isValidSecretKey(bytesOf(k));
}

/**
 * A CID as Aleph's IPFS host answers it (CIDv0, `Qm…`) or a CIDv1 in base32.
 *
 * @param {unknown} cid
 */
export const isAlephCid = (cid) =>
	typeof cid === 'string' &&
	(/^Qm[1-9A-HJ-NP-Za-km-z]{44}$/.test(cid) || /^b[a-z2-7]{50,100}$/.test(cid));

/** A new backup key, as 64 hex digits. */
export const newBackupKey = () => Buffer.from(secp256k1.utils.randomSecretKey()).toString('hex');

/**
 * The Ethereum address of a key: what Aleph calls the account.
 *
 * @param {string} key hex
 */
export function addressOf(key) {
	const pub = secp256k1.getPublicKey(bytesOf(key.trim()), false).slice(1);
	return toChecksumAddress(`0x${Buffer.from(keccak_256(pub).slice(-20)).toString('hex')}`);
}

/**
 * `personal_sign`: EIP-191 over a UTF-8 message, `0x` + r ‖ s ‖ v (27 or 28).
 *
 * @param {string} key hex
 * @param {string} message
 */
export function personalSign(key, message) {
	const body = new TextEncoder().encode(message);
	const prefix = new TextEncoder().encode(`\x19Ethereum Signed Message:\n${body.length}`);
	const digest = keccak_256(new Uint8Array([...prefix, ...body]));
	// `recovered` puts the recovery bit first; Ethereum wants it last, plus 27.
	const sig = secp256k1.sign(digest, bytesOf(key.trim()), { prehash: false, format: 'recovered' });
	return `0x${Buffer.from(sig.slice(1)).toString('hex')}${(27 + sig[0]).toString(16)}`;
}

/**
 * What Aleph said about a STORE once it had decided: `processed` is kept;
 * `rejected` throws, with what Aleph gave as the reason (in words, and as
 * data in `reason`); still `pending` when the time is up is returned as that.
 *
 * The message names no address and no CID: the server logs it.
 *
 * @param {{ itemHash: string, status: string }} kept as `createAlephPin` answered
 * @param {{ apiHost?: string, fetch: typeof fetch, timeout?: number, interval?: number }} options
 * @returns {Promise<{ itemHash: string, status: string }>}
 */
export async function settleStore(kept, { apiHost, fetch: f, timeout = 30_000, interval = 2_000 }) {
	const final =
		kept.status === 'pending'
			? await waitForMessage(kept.itemHash, { apiHost, fetch: f, timeout, interval })
			: kept;
	if (final.status !== 'rejected') return { itemHash: kept.itemHash, status: final.status };

	const why = /** @type {any} */ (final).details?.errors?.[0];
	const lack = why && typeof why === 'object' && why.required_credits !== undefined;
	const have = lack ? Math.floor(Number(why.account_credits)) : null;
	const need = lack ? Math.ceil(Number(why.required_credits)) : null;
	const message = lack
		? `Aleph did not keep the backup: the backup account has ${have} credits, and keeping this backup for a day needs ${need}. Put credits on it (app.aleph.cloud → Credits).`
		: `Aleph did not keep the backup (error ${/** @type {any} */ (final).errorCode ?? 'unknown'}).`;
	const errorCode = /** @type {any} */ (final).errorCode;
	const words = typeof why === 'string' ? why : why?.message;
	throw Object.assign(new Error(message), {
		status: 402,
		code: 'ALEPH_BACKUP_REJECTED',
		// Why, as data (#1067): Aleph's code, the amounts, its own words
		// (shortened), and the STORE it refused – the app keeps them on the
		// backup's row and can ask Aleph about that STORE again. In the answer
		// only: the log gets the message above (commands.js errorJson).
		reason: {
			itemHash: kept.itemHash,
			...(Number.isInteger(errorCode) ? { errorCode } : {}),
			...(lack ? { credits: have, required: need } : {}),
			...(typeof words === 'string' && words.trim() ? { message: words.trim().slice(0, 200) } : {})
		}
	});
}

/**
 * @param {object} options
 * @param {() => Promise<string>} options.getKey the backup key, from the keychain
 * @param {string} [options.ingestUrl] Aleph's IPFS host; tests point it at a fake
 * @param {string} [options.apiHost] the Aleph API; tests point it at a fake
 * @param {typeof fetch} [options.fetch]
 * @param {{ timeout?: number, interval?: number }} [options.settle] how long a
 *   pending STORE is followed; tests shorten it
 */
export function createAlephBackup({
	getKey,
	ingestUrl = ALEPH_INGEST,
	apiHost,
	fetch: f = fetch,
	settle = {}
}) {
	/** @returns {Promise<string>} */
	async function key() {
		const k = String(await getKey()).trim();
		if (!isBackupKey(k)) {
			throw Object.assign(new Error('the Aleph backup key is not a key: run `pnpm setup:aleph`'), {
				status: 503,
				code: 'ALEPH_BACKUP_KEY'
			});
		}
		return k;
	}

	/**
	 * A STORE message for a CID, signed with the key; with a `ref`, the label an
	 * increment carries: the CID of the full backup it builds on.
	 *
	 * @param {string} k @param {string} cid @param {string} [ref]
	 */
	function storeFor(k, cid, ref, size) {
		return createAlephPin({
			sender: addressOf(k),
			sign: async (_address, message) => personalSign(k, message),
			apiHost,
			channel: BACKUP_CHANNEL,
			fetch: f
		})(cid, { ...(ref ? { ref } : {}), ...(size != null ? { size } : {}) });
	}

	return {
		/** Where the app uploads a backup itself: Aleph's IPFS host (tests: a fake). */
		ingestUrl,
		/** Where the app fetches one back: the gateway on the same host. */
		gateways: [`${new URL(ingestUrl).origin}/ipfs`],
		/** The Aleph API, where the app sends its own STORE and lists the backups. */
		apiHost: apiHost ?? DEFAULT_API,

		/**
		 * The backups kept for this account, newest first: the STORE messages on
		 * BELEGE-BACKUP whose paying account it is, from Aleph's public messages
		 * API. By `owners`, not `addresses`: those a key it has allowed sent for
		 * it are among them (measured 2026-10-03).
		 *
		 * @returns {Promise<{ cid: string, at: string, itemHash: string }[]>}
		 */
		async list() {
			const owner = addressOf(await key());
			let found;
			try {
				found = await listAlephStores({
					owner,
					channel: BACKUP_CHANNEL,
					apiHost: apiHost ?? DEFAULT_API,
					fetch: f
				});
			} catch (/** @type {any} */ error) {
				throw Object.assign(new Error(`Aleph did not list the backups: ${error.message}`), {
					status: 502,
					code: 'ALEPH_BACKUP_LIST'
				});
			}
			return found.stores
				.filter((s) => isAlephCid(s.cid))
				.map((s) => ({
					cid: s.cid,
					at: new Date(s.time * 1000).toISOString(),
					itemHash: s.itemHash
				}));
		},

		/** The account that pays for keeping the backups. */
		async address() {
			return addressOf(await key());
		},

		/**
		 * Ask Aleph to keep what the app has already uploaded to its IPFS host.
		 * An increment names the full backup it builds on as its `ref`, so the
		 * chain is found by Aleph's `refs=` without downloading anything.
		 *
		 * @param {string} cid the id Aleph's IPFS host answered
		 * @param {{ ref?: string, size?: number }} [meta] `size`: the file's bytes, into
		 *   the STORE (`content.size`), so a restore knows what it fetches and refuses
		 *   a download that came back short
		 * @returns {Promise<{ cid: string, address: string, itemHash: string, status: string, ref?: string, size?: number }>}
		 */
		async pin(cid, { ref, size } = {}) {
			if (!isAlephCid(cid)) {
				throw Object.assign(new Error('not a CID'), { status: 400, code: 'ALEPH_BACKUP_CID' });
			}
			if (ref !== undefined && !isAlephCid(ref)) {
				throw Object.assign(new Error('the ref is not a CID'), {
					status: 400,
					code: 'ALEPH_BACKUP_REF'
				});
			}
			if (size !== undefined && !(Number.isInteger(size) && size >= 0)) {
				throw Object.assign(new Error('the size is not a number of bytes'), {
					status: 400,
					code: 'ALEPH_BACKUP_SIZE'
				});
			}
			const k = await key();
			const address = addressOf(k);
			const { itemHash, status } = await settleStore(await storeFor(k, cid, ref, size), {
				apiHost,
				fetch: f,
				...settle
			});
			return {
				cid,
				address,
				itemHash,
				status,
				...(ref ? { ref } : {}),
				...(size !== undefined ? { size } : {})
			};
		},

		/**
		 * Upload one sealed backup and ask Aleph to keep it.
		 *
		 * @param {Uint8Array} bytes
		 * @param {{ name: string, ref?: string }} meta `ref`: an increment's full backup, into the STORE
		 * @returns {Promise<{ cid: string, size: number, address: string, itemHash: string, status: string, ref?: string }>}
		 */
		async put(bytes, { name, ref }) {
			if (ref !== undefined && !isAlephCid(ref)) {
				throw Object.assign(new Error('the ref is not a CID'), {
					status: 400,
					code: 'ALEPH_BACKUP_REF'
				});
			}
			const k = await key();
			const sender = addressOf(k);
			// The storage bridge's backend with the bridge's own pin: on the IPFS
			// host an upload, then the STORE; on an API node (the host takes none
			// since 2026-10-26) both in one call, up to 1 GiB.
			const pin = createAlephPin({
				sender,
				sign: async (_address, message) => personalSign(k, message),
				apiHost,
				channel: BACKUP_CHANNEL,
				fetch: f
			});
			const backend = createAlephBackend({ ingestUrl, apiHost, fetch: f, pin });
			const handle = await backend.putBlob(bytes, {
				name,
				contentType: 'application/octet-stream',
				...(ref ? { ref } : {})
			});
			const sent = handle.itemHash
				? { itemHash: String(handle.itemHash), status: String(handle.status ?? 'pending') }
				: await pin(handle.id, { size: bytes.length, ...(ref ? { ref } : {}) });
			const { itemHash, status } = await settleStore(sent, {
				apiHost,
				fetch: f,
				...settle
			}).catch((/** @type {any} */ error) => {
				// The app did not upload this file and does not know its CID: named
				// in the refusal, so the backup's row can say what was refused.
				if (error?.code === 'ALEPH_BACKUP_REJECTED')
					error.reason = { ...error.reason, cid: handle.id };
				throw error;
			});
			return {
				cid: handle.id,
				size: bytes.length,
				address: sender,
				itemHash,
				status,
				...(ref ? { ref } : {})
			};
		}
	};
}
