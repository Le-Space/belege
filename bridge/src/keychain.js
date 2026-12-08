// The bridge's secrets, in the operating system's own store: the macOS
// keychain here, the Windows Credential Manager in windows-keychain.js
// (`systemKeychain` picks). In a confidential VM (`--hosted`) they come with
// the unlock instead and stay in memory (`unlockedKeychain`). One entry per account:
//
//   service `belege-bridge`, account `hibiscus`  the Jameica master password
//                            account `imap`      the mail password or auth token
//                            account `llm`       the LLM provider's API key
//                            account `alchemy`   an optional Alchemy API key (own EVM wallets)
//                            account `helius`    an optional Helius API key (own Solana wallets)
//                            account `blockscout` an optional Blockscout API key (Filecoin Pay's events)
//                            account `portal:<id>` a customer portal's password (optional)
//                            account `enablebanking` the key to the sealed Enable Banking file
//                                                  (sealed-file.js: the application key is too
//                                                  large for the Credential Manager)
//                            account `aleph-backup` the bridge's own key for the backup on Aleph
//                                                  (aleph-backup.js; made by setup:aleph)
//
// The password never goes through argv (where `ps` would show it): reading
// uses `security find-generic-password -w`, which prints it on stdout;
// writing sends `add-generic-password … -w hex:<hex>` to `security -i` on
// stdin. Stored as `hex:` + UTF-8 hex, because `security -i` splits its input
// on whitespace and quotes, and `-w` prints non-ASCII data as hex on the way
// out: this way the round trip is exact. An entry made by hand in Keychain
// Access (plain text) is read as it is.
//
// Everything that touches the keychain goes through an object with `read()`
// and `write()`, so tests hand in a fake (`memoryKeychain`).

import { execFile, spawn } from 'node:child_process';
import { lstat, readFile } from 'node:fs/promises';

import { windowsKeychain } from './windows-keychain.js';

export const SERVICE = 'belege-bridge';
export const ACCOUNT = 'hibiscus';

/** What each account holds, and which setup command puts it there; for error messages. */
export const ACCOUNTS = /** @type {const} */ ({
	hibiscus: { what: 'Hibiscus password', setup: 'setup:hibiscus' },
	imap: { what: 'mail password', setup: 'setup:mail' },
	llm: { what: 'LLM API key', setup: 'setup:llm' },
	kraken: { what: 'Kraken API key', setup: 'setup:kraken' },
	paperless: { what: 'Paperless-ngx API token', setup: 'setup:paperless' },
	bitcoin: { what: 'Bitcoin zpub', setup: 'setup:bitcoin' },
	coingecko: { what: 'CoinGecko API key', setup: 'setup:coingecko' },
	alchemy: { what: 'Alchemy API key', setup: 'setup:alchemy' },
	helius: { what: 'Helius API key', setup: 'setup:helius' },
	blockscout: { what: 'Blockscout API key', setup: 'setup:blockscout' },
	enablebanking: { what: 'Enable Banking key', setup: 'setup:enablebanking' },
	'aleph-backup': { what: 'Aleph backup key', setup: 'setup:aleph' },
	'bridge-auth': { what: 'the bridge’s own key', setup: 'bridge (pairing by invitation)' },
	'device-auth': {
		what: 'the books’ device key (before #575)',
		setup: 'bridge (pairing by invitation)'
	},
	'portal:vodafone': { what: 'Vodafone password', setup: 'setup:portal vodafone' }
});

/** @param {string} account */
export function describeAccount(account) {
	return (
		/** @type {Record<string, { what: string, setup: string }>} */ (ACCOUNTS)[account] ?? {
			what: `${account} secret`,
			setup: 'setup'
		}
	);
}

export class KeychainError extends Error {
	/** @param {string} message @param {string} code */
	constructor(message, code) {
		super(message);
		this.name = 'KeychainError';
		this.code = code;
	}
}

/**
 * @typedef {object} Keychain
 * @property {() => Promise<string>} read the password; throws KeychainError when there is none
 * @property {(password: string) => Promise<void>} write
 * @property {() => Promise<void>} [remove] deletes the entry; no entry is fine
 */

/**
 * @param {{ service?: string, account?: string, platform?: string, securityPath?: string }} [options]
 * @returns {Keychain}
 */
export function macosKeychain({
	service = SERVICE,
	account = ACCOUNT,
	platform = process.platform,
	securityPath = '/usr/bin/security'
} = {}) {
	const { what, setup } = describeAccount(account);
	function assertMac() {
		if (platform !== 'darwin') {
			throw new KeychainError(
				`The bridge keeps the ${what} in the macOS keychain or the Windows Credential Manager; this is ${platform}, which has no store yet.`,
				'KEYCHAIN_UNSUPPORTED'
			);
		}
	}

	return {
		async read() {
			assertMac();
			return new Promise((resolve, reject) => {
				execFile(
					securityPath,
					['find-generic-password', '-s', service, '-a', account, '-w'],
					{ encoding: 'utf8', timeout: 30_000 },
					(error, stdout) => {
						if (error) {
							const code = /** @type {any} */ (error).code;
							if (code === 'ENOENT') {
								return reject(
									new KeychainError(
										`${securityPath} not found: no macOS keychain here.`,
										'KEYCHAIN_UNSUPPORTED'
									)
								);
							}
							// 44: errSecItemNotFound
							return reject(
								new KeychainError(
									code === 44
										? `No ${what} in the keychain (service ${service}, account ${account}). Run \`pnpm ${setup}\`.`
										: `The keychain refused to hand out the ${what} (exit ${code}).`,
									code === 44 ? 'KEYCHAIN_MISSING' : 'KEYCHAIN_DENIED'
								)
							);
						}
						const stored = stdout.replace(/\n$/, '');
						const password = /^hex:([0-9a-f]{2})+$/.test(stored)
							? Buffer.from(stored.slice(4), 'hex').toString('utf8')
							: stored;
						if (!password)
							return reject(new KeychainError('The keychain entry is empty.', 'KEYCHAIN_MISSING'));
						resolve(password);
					}
				);
			});
		},

		/** @param {string} password */
		async write(password) {
			assertMac();
			if (!password)
				throw new KeychainError('Refusing to store an empty password.', 'KEYCHAIN_EMPTY');
			const hex = Buffer.from(password, 'utf8').toString('hex');
			await new Promise((resolve, reject) => {
				const child = spawn(securityPath, ['-i'], { stdio: ['pipe', 'ignore', 'pipe'] });
				let stderr = '';
				child.stderr.on('data', (d) => (stderr += d));
				child.on('error', (e) =>
					reject(
						new KeychainError(`Cannot run ${securityPath}: ${e.message}`, 'KEYCHAIN_UNSUPPORTED')
					)
				);
				child.on('close', (code) => {
					// `security -i` exits 0 even when a command failed; it says so on stderr.
					if (code !== 0 || /error|returned -?\d+/i.test(stderr)) {
						return reject(
							new KeychainError(
								`Storing the password failed: ${stderr.trim() || `exit ${code}`}`,
								'KEYCHAIN_WRITE'
							)
						);
					}
					resolve(undefined);
				});
				child.stdin.end(
					`add-generic-password -U -s ${service} -a ${account} -l belege-bridge-${account} -w hex:${hex}\n`
				);
			});
		},

		async remove() {
			assertMac();
			await new Promise((resolve, reject) => {
				execFile(
					securityPath,
					['delete-generic-password', '-s', service, '-a', account],
					{ encoding: 'utf8', timeout: 30_000 },
					(error) => {
						const code = /** @type {any} */ (error)?.code;
						// 44: errSecItemNotFound – nothing to delete is what was wanted.
						if (!error || code === 44) return resolve(undefined);
						reject(
							new KeychainError(
								`The keychain refused to delete the ${what} (exit ${code}).`,
								'KEYCHAIN_DENIED'
							)
						);
					}
				);
			});
		}
	};
}

/**
 * A secret's file name in the hosted VM's secrets directory: the account with
 * everything but `a-z0-9_` as `_` (`aleph-backup` → `aleph_backup`,
 * `portal:vodafone` → `portal_vodafone`), since the attestation agent stores
 * each secret under its name and takes plain names only.
 *
 * @param {string} account
 */
export const secretFileOf = (account) => account.toLowerCase().replace(/[^a-z0-9_]/g, '_');

/**
 * The accounts a hosted bridge takes from the unlock: a name of its own
 * (`imap`, `aleph-backup`) or `portal:<id>`, in lower case, words joined by
 * `-`, never `_`. So `secretFileOf` is one to one on them: no two accounts
 * share a file, and one portal never reads another's password.
 */
const HOSTED_ACCOUNT =
	/^(?!portal(?:$|-))[a-z0-9]+(?:-[a-z0-9]+)*$|^portal:[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A secret larger than this is not one the bridge keeps (the sealed Enable Banking file is apart). */
const MAX_SECRET_BYTES = 64 * 1024;

/** What the bridge wrote or removed while it runs in the VM: in memory only, per directory and account. */
const hostedOverlay = new Map();

/**
 * The secret store of the bridge in a confidential VM (#583, #584): there is
 * no keychain there, and nothing secret goes onto a disk. The secrets come
 * with the unlock, after the owner's browser has checked the VM's attestation:
 * Aleph's attestation agent writes each one to `<dir>/<name>` (`/tmp/secrets`,
 * a tmpfs in the measured init). This reads them from there; what the bridge
 * writes (a handover's key) or removes stays in memory and is gone at the next
 * start, when the owner's browser hands everything over again.
 *
 * @param {{ dir: string, account?: string }} options
 * @returns {Keychain}
 */
export function unlockedKeychain({ dir, account = ACCOUNT }) {
	const { what, setup } = describeAccount(account);
	if (!HOSTED_ACCOUNT.test(account)) {
		throw new KeychainError(
			`The hosted bridge keeps no ${what} under that name.`,
			'KEYCHAIN_DENIED'
		);
	}
	const key = `${dir}\0${account}`;
	const file = `${dir.replace(/\/+$/, '')}/${secretFileOf(account)}`;
	return {
		async read() {
			if (hostedOverlay.has(key)) {
				const value = hostedOverlay.get(key);
				if (value) return value;
				throw new KeychainError(`No ${what} came with the unlock.`, 'KEYCHAIN_MISSING');
			}
			let text;
			try {
				// One plain file per secret: a link is refused, not followed.
				const info = await lstat(file);
				if (!info.isFile() || info.size > MAX_SECRET_BYTES) {
					throw new KeychainError(
						`The ${what} that came with the unlock is not one secret.`,
						'KEYCHAIN_DENIED'
					);
				}
				text = await readFile(file, 'utf8');
			} catch (/** @type {any} */ error) {
				if (error instanceof KeychainError) throw error;
				throw new KeychainError(
					`No ${what} came with the unlock (it is set in the app, not with \`pnpm ${setup}\` in the VM).`,
					'KEYCHAIN_MISSING'
				);
			}
			const password = text.replace(/\r?\n$/, '');
			if (!password)
				throw new KeychainError(
					`The ${what} that came with the unlock is empty.`,
					'KEYCHAIN_MISSING'
				);
			return password;
		},
		/** @param {string} password */
		async write(password) {
			if (!password)
				throw new KeychainError('Refusing to store an empty password.', 'KEYCHAIN_EMPTY');
			hostedOverlay.set(key, password);
		},
		async remove() {
			hostedOverlay.set(key, null);
		}
	};
}

/**
 * The secret store of this operating system: the Credential Manager on
 * Windows (issue #205), the keychain on macOS. Anywhere else the keychain's
 * `KEYCHAIN_UNSUPPORTED` says so at the first use.
 *
 * @param {{ service?: string, account?: string, platform?: string }} [options]
 * @returns {Keychain}
 */
export function systemKeychain(options = {}) {
	const platform = options.platform ?? process.platform;
	return platform === 'win32'
		? windowsKeychain({ ...options, platform })
		: macosKeychain({ ...options, platform });
}

/**
 * For tests and `--test-mode`: a keychain in memory that counts its reads.
 *
 * @param {string | null} [initial]
 * @param {string} [account] only for the error message
 */
export function memoryKeychain(initial = null, account = ACCOUNT) {
	let value = initial;
	const keychain = {
		reads: 0,
		async read() {
			keychain.reads++;
			if (!value)
				throw new KeychainError(
					`No ${describeAccount(account).what} in the (test) keychain.`,
					'KEYCHAIN_MISSING'
				);
			return value;
		},
		/** @param {string} password */
		async write(password) {
			value = password;
		},
		async remove() {
			value = null;
		}
	};
	return keychain;
}
