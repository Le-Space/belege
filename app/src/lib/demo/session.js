// The demo's books: the same sealed store as real books (store/repository.js,
// both encryption layers, the sealed access lists), under a root made at random
// for this page and kept nowhere, on storages in memory, on the libp2p node that
// talks to nobody (network.js). No passkey, no vault, no move, no sync, no
// backup: not `startSession` (node.js) with exceptions, but a way of its own
// that never touches what real books are opened from.

import { MemoryBlockstore } from 'blockstore-core';
import * as dagCbor from '@ipld/dag-cbor';
import { createHeliaLight } from 'helia';
import { withBitswap } from '@helia/bitswap';
import { withLibp2p } from '@helia/libp2p';
import { MemoryStorage, createOrbitDB, useIdentityProvider } from '@orbitdb/core';
import {
	OrbitDBWebAuthnIdentityProviderFunction,
	createSecretSigner
} from '@le-space/orbitdb-identity-provider-webauthn-did';
import {
	deriveBlobKey,
	deriveBooksSecret,
	deriveDatabaseKey,
	deriveReplicationKey
} from '../database-keys.js';
import { sealedEncryption } from '../entry-encryption.js';
import { createOfflineLibp2p } from '../network.js';
import { createBlobStore } from '../receipts/blob-store.js';
import { BOOKS_IDENTITY_INFO, createBooksIdentities } from '../session-identities.js';
import { booksAccessController, sealAccessLists } from '../store/books-access.js';
import { openStore } from '../store/repository.js';
import { restrictedSettingsKeys } from '../store/restricted-settings.js';

/** Fresh storages for one database: OrbitDB's default ones are on disk. */
const inMemory = async () => ({
	headsStorage: await MemoryStorage(),
	indexStorage: await MemoryStorage()
});

/**
 * Open empty demo books. Every call makes others.
 *
 * @returns {Promise<{ session: import('../node.js').Session, blockstore: MemoryBlockstore }>}
 *   `blockstore`: every block the books wrote, for the test that looks for plaintext
 */
export async function startDemoSession() {
	const root = crypto.getRandomValues(new Uint8Array(32));
	const [encryptionKey, replicationKey, blobKey, booksSecret] = await Promise.all([
		deriveDatabaseKey(root),
		deriveReplicationKey(root),
		deriveBlobKey(root),
		deriveBooksSecret(root)
	]);
	const blockstore = new MemoryBlockstore();
	const libp2p = await createOfflineLibp2p();
	const helia = await withBitswap(
		withLibp2p(
			// Two major versions of one interface; their types differ, as in blob-store.js.
			createHeliaLight({ codecs: [dagCbor], blockstore: /** @type {any} */ (blockstore) }),
			libp2p
		)
	).start();
	try {
		try {
			useIdentityProvider(OrbitDBWebAuthnIdentityProviderFunction);
		} catch {
			// Already registered.
		}
		const signer = await createSecretSigner(booksSecret, { info: BOOKS_IDENTITY_INFO });
		const identities = await createBooksIdentities(helia, signer);
		const identity = await identities.createIdentity({
			provider: OrbitDBWebAuthnIdentityProviderFunction({ signer })
		});
		const orbitdb = await createOrbitDB({
			ipfs: helia,
			// @ts-expect-error `identities` is a documented option the bundled types omit
			identities,
			identity
		});
		sealAccessLists(await sealedEncryption(encryptionKey, replicationKey), inMemory);
		const store = await openStore({
			orbitdb,
			encryptionKey,
			replicationKey,
			prfOutput: root,
			accessController: booksAccessController(identity.id),
			settingsKeys: await restrictedSettingsKeys({ root }),
			openOptions: inMemory
		});
		const no = async () => {
			throw new Error('Not in the demo.');
		};
		/** Only what the pages of the demo read; the rest is absent, as nothing there may work. */
		const session = {
			did: identity.id,
			booksDid: identity.id,
			identityHash: identity.hash,
			peerId: libp2p.peerId.toString(),
			vault: null,
			member: null,
			moved: null,
			store,
			blobs: await createBlobStore({ blockstore: helia.blockstore, key: blobKey }),
			online: false,
			relays: [],
			mode: 'public',
			libp2p,
			deviceGate: null,
			bridgeAuthBase: null,
			imageBase: null,
			devicePeerKey: null,
			bridgeAuth: { peerId: null, key: null },
			makeBackup: no,
			makeIncrement: no,
			restoreBackup: no,
			// Only in E2E builds, as in node.js: the test looks for these bytes on disk.
			...(import.meta.env.VITE_E2E === 'true'
				? {
						secretsForE2E: {
							booksSecret,
							databaseKey: encryptionKey,
							replicationKey,
							blobKey,
							peerKey: root
						}
					}
				: {}),
			async stop() {
				await store.close();
				sealAccessLists(null);
				await orbitdb.stop();
				await helia.stop();
			}
		};
		return { session: /** @type {any} */ (session), blockstore };
	} catch (error) {
		sealAccessLists(null);
		await helia.stop().catch(() => {});
		throw error;
	}
}
