// The batched block reader (#1110) against a real blockstore-level on disk:
// it finds the blocks Helia's blockstore put there, by the key
// blockstore-level files them under, and says `undefined` for one not there.
import { describe, expect, it } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { LevelBlockstore } from 'blockstore-level';
import * as dagCbor from '@ipld/dag-cbor';
import { CID } from 'multiformats/cid';
import { sha256 } from 'multiformats/hashes/sha2';
import { base58btc } from 'multiformats/bases/base58';

import { levelBlockReader } from './block-reader.js';

/** @param {any} value */
async function block(value) {
	const bytes = dagCbor.encode(value);
	return { cid: CID.create(1, dagCbor.code, await sha256.digest(bytes)), bytes };
}

describe('levelBlockReader', () => {
	it('reads many blocks at once, in order, undefined where one is missing', async () => {
		const directory = await mkdtemp(join(tmpdir(), 'belege-blocks-'));
		const store = new LevelBlockstore(directory);
		try {
			await store.open();
			const blocks = await Promise.all([1, 2, 3].map((n) => block({ n })));
			for (const b of blocks) await store.put(b.cid, b.bytes);
			const missing = await block({ n: 'not here' });
			const read = levelBlockReader(/** @type {any} */ (store));
			const got = await read([
				blocks[2].cid.toString(base58btc),
				missing.cid.toString(base58btc),
				blocks[0].cid.toString(base58btc)
			]);
			expect([...(got[0] ?? [])]).toEqual([...blocks[2].bytes]);
			expect(got[1]).toBeUndefined();
			expect([...(got[2] ?? [])]).toEqual([...blocks[0].bytes]);
		} finally {
			await store.close();
			await rm(directory, { recursive: true, force: true });
		}
	});
});
