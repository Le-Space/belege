// Reading many log entries from this browser's blockstore at once (#1110).
//
// Through Helia, every block is read on its own, and twice: its blockstore
// first asks `has` – in blockstore-level a whole read – and then `get`, each
// an IndexedDB transaction of its own. At unlock, when every collection's
// index is built from its log, that is what the time goes to: on 10 000
// bookings about 25 000 entries, ~2 000 a second at best. Here the blocks are
// read straight from the LevelBlockstore, many keys in one `getMany` – one
// IndexedDB transaction per batch. Only what is on this device is read; a
// block missing here comes back `undefined`, and the caller reads it the
// usual way. The bytes are sealed blocks, as stored: nothing is opened here.

import { CID } from 'multiformats/cid';
import { base32upper } from 'multiformats/bases/base32';
import { base58btc } from 'multiformats/bases/base58';

/**
 * @typedef {(hashes: string[]) => Promise<(Uint8Array | undefined)[]>} ReadBlocks
 *   the blocks of these entry hashes, in their order; `undefined` where a block is not here
 */

/**
 * The key blockstore-level files a block under: its multihash, base32 upper case,
 * after a slash (blockstore-level `#encode`).
 *
 * @param {string} hash an entry's hash as OrbitDB writes it (base58btc CID)
 */
export function levelKeyOf(hash) {
	return `/${base32upper.encoder.encode(CID.parse(hash, base58btc).multihash.bytes)}`;
}

/**
 * A batched reader over a LevelBlockstore (`blockstore-level`), opened.
 *
 * @param {{ db: { getMany: (keys: string[]) => Promise<(Uint8Array | undefined)[]> } }} blockstore
 * @returns {ReadBlocks}
 */
export function levelBlockReader(blockstore) {
	return async (hashes) => {
		const values = await blockstore.db.getMany(hashes.map(levelKeyOf));
		return values.map((v) => (v instanceof Uint8Array && v.length ? v : undefined));
	};
}
