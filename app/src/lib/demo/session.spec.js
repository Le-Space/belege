// The demo's books against the real store: sealed like any books, under keys of
// their own each time, and nothing on disk – the access lists included.
// @vitest-environment node
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { addSample } from '../sample/sample.js';
import { startDemoSession } from './session.js';

/** @type {string} */
let dir;
const cwd = process.cwd();
/** @type {(() => Promise<void>)[]} */
let stops = [];

// OrbitDB's default storages write into `./orbitdb`: an empty folder shows it.
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'belege-demo-'));
	process.chdir(dir);
});
afterEach(async () => {
	for (const stop of stops) await stop();
	stops = [];
	process.chdir(cwd);
	rmSync(dir, { recursive: true, force: true });
});

/** @param {Awaited<ReturnType<typeof startDemoSession>>['blockstore']} blockstore */
async function blocksAsText(blockstore) {
	let text = '';
	let count = 0;
	for await (const { bytes } of /** @type {any} */ (blockstore).getAll()) {
		const parts = bytes instanceof Uint8Array ? [bytes] : bytes;
		for await (const part of parts) text += Buffer.from(part).toString('latin1');
		count++;
	}
	return { text, count };
}

it('holds the sample books sealed, and writes nothing to disk', async () => {
	const { session, blockstore } = await startDemoSession();
	stops.push(session.stop);
	await addSample(session.store, '2026-08-20', 'de');
	const transactions = await session.store.transactions.list();
	const receipts = await session.store.receipts.list();
	expect(transactions.length).toBeGreaterThan(5);
	expect(receipts.length).toBeGreaterThan(0);

	const { text, count } = await blocksAsText(blockstore);
	expect(count).toBeGreaterThan(transactions.length);
	// The identity document is public, in books of any kind: the scan reads what is there.
	expect(text).toContain(session.did);
	for (const tx of transactions) {
		if (tx.counterparty) expect(text).not.toContain(tx.counterparty);
		expect(text).not.toContain(tx.id);
	}
	expect(text).not.toContain('counterparty');

	expect(readdirSync(dir)).toEqual([]);
	expect(existsSync(join(dir, 'orbitdb'))).toBe(false);
}, 60_000);

it('makes other books each time, without a vault, a network or a backup', async () => {
	const [a, b] = [await startDemoSession(), await startDemoSession()];
	stops.push(a.session.stop, b.session.stop);
	expect(a.session.did).not.toBe(b.session.did);
	expect(a.session.store.transactions.address).not.toBe(b.session.store.transactions.address);
	expect(a.session.vault).toBeNull();
	expect(a.session.online).toBe(false);
	expect(a.session.libp2p.getMultiaddrs()).toEqual([]);
	await expect(a.session.makeBackup({ appVersion: 'x' })).rejects.toThrow('Not in the demo');
}, 60_000);
