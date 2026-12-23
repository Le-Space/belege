// The free backups (#1198), end to end, without Aleph and without a bridge:
//
//   - "Backup herunterladen" saves the same sealed file the Aleph backup
//     makes – a full one, then what is new – this browser forgets everything,
//     the same passkey opens empty books, and "Aus Datei wiederherstellen"
//     brings every payment back from the two files;
//   - "Automatisch in einen Ordner sichern" into a made-up folder (an
//     in-memory stand-in for the File System Access API's directory handle):
//     a full backup when the folder is chosen, an increment by itself after a
//     write, older chains deleted, a file that is not ours left alone, and
//     one clear button when the browser wants to be asked again.
//
// Every name and amount is made up.
import { test, expect } from '@playwright/test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { addVirtualAuthenticator, forgetThisDevice } from './webauthn.js';
import { acceptConsent } from './consent.js';
import { openIntegration } from './integrations.js';

const FIRST = 'Dateibackup-Probe-Wolkenfabrik';
const SECOND = 'Dateibackup-Probe-Stromwerk';
const LATER = 'Dateibackup-Probe-Nachtrag';

/** @param {import('@playwright/test').Page} page */
const transactions = (page) =>
	page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		return ((await e2e.transactions()) ?? []).map((/** @type {any} */ t) => t.counterparty);
	});

/** @param {import('@playwright/test').Page} page @param {string} counterparty @param {number} amountCents */
const addPayment = (page, counterparty, amountCents) =>
	page.evaluate(
		async ({ counterparty, amountCents }) => {
			const e2e = /** @type {any} */ (window).__belegeE2E;
			await e2e.addTransaction({
				bookedOn: new Date().toISOString().slice(0, 10),
				counterparty,
				purpose: 'Probe',
				amountCents
			});
		},
		{ counterparty, amountCents }
	);

/** @param {import('@playwright/test').Page} page */
async function newBooks(page) {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	return page.getByTestId('own-did').getAttribute('data-did');
}

/** @type {string} */ let dir;
test.beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), 'belege-e2e-file-backup-'));
});
test.afterAll(async () => {
	if (dir) await rm(dir, { recursive: true, force: true });
});

test('download, forget everything, restore from the files: the same payments', async ({ page }) => {
	// A browser without a save dialog: the file comes as a download.
	await page.addInitScript(() => {
		/** @type {any} */ (window).showSaveFilePicker = undefined;
	});
	const did = await newBooks(page);
	await addPayment(page, FIRST, -1234);
	await addPayment(page, SECOND, -5678);

	await openIntegration(page, 'backup');
	const card = page.getByTestId('local-backup-card');
	await expect(card.getByTestId('local-backup-passkey')).toContainText('Passkey');
	await expect(card.getByTestId('local-backup-never')).toBeVisible();

	/** @returns {Promise<string>} the saved file's path */
	const download = async (/** @type {string} */ button) => {
		const [file] = await Promise.all([
			page.waitForEvent('download', { timeout: 30_000 }),
			card.getByTestId(button).click()
		]);
		const name = file.suggestedFilename();
		const path = join(dir, name);
		await file.saveAs(path);
		return path;
	};
	const full = await download('local-backup-download');
	// A neutral name: the day and the chain, nothing about whose books.
	expect(full).toMatch(/Belege-Backup_\d{4}-\d{2}-\d{2}_[a-z2-7]{8}\.belege$/);
	await expect(card.getByTestId('local-backup-made')).toContainText('Gespeichert');
	await expect(card.getByTestId('local-backup-never')).toBeHidden();

	// Nothing new: no second file.
	await card.getByTestId('local-backup-download').click();
	await expect(card.getByTestId('local-backup-nothing-new')).toBeVisible({ timeout: 30_000 });

	await addPayment(page, LATER, -815);
	const increment = await download('local-backup-download');
	expect(increment).toMatch(/_[a-z2-7]{8}_1\.belege$/);

	// Everything this browser had is gone; the passkey is not.
	await forgetThisDevice(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-restore').click();
	await page.getByTestId('new-books-open').click();
	await expect(page.getByTestId('own-did')).toHaveAttribute('data-did', String(did));
	expect(await transactions(page)).toEqual([]);

	await openIntegration(page, 'backup');
	const restore = page.getByTestId('local-backup-card');
	// In any order: the restore finds the full backup by opening the files.
	await restore.getByTestId('local-restore-input').setInputFiles([increment, full]);
	await expect(restore.getByTestId('local-restore-done')).toContainText('Wiederhergestellt', {
		timeout: 60_000
	});
	await expect(restore.getByTestId('local-restore-done')).toContainText(
		'Folgedateien nach dem vollen Backup: 1'
	);

	// The page reloads by itself; the passkey opens the books with every payment.
	await expect(page.getByTestId('passkey-unlock')).toBeVisible({ timeout: 30_000 });
	await page.getByRole('button', { name: 'Mit gespeichertem Passkey entsperren' }).click();
	await expect(page.getByTestId('own-did')).toHaveAttribute('data-did', String(did));
	await expect
		.poll(async () => (await transactions(page)).sort(), { timeout: 30_000 })
		.toEqual([FIRST, LATER, SECOND].sort());
});

test('a file of other books is refused before anything changes', async ({ page }) => {
	await page.addInitScript(() => {
		/** @type {any} */ (window).showSaveFilePicker = undefined;
	});
	await newBooks(page);
	await addPayment(page, FIRST, -1234);
	await openIntegration(page, 'backup');
	const card = page.getByTestId('local-backup-card');
	const [file] = await Promise.all([
		page.waitForEvent('download', { timeout: 30_000 }),
		card.getByTestId('local-backup-download').click()
	]);
	const path = join(dir, `other-${file.suggestedFilename()}`);
	await file.saveAs(path);

	// Other books, under another passkey: the file does not open.
	await forgetThisDevice(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E zwei');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	await openIntegration(page, 'backup');
	await page.getByTestId('local-restore-input').setInputFiles([path]);
	await expect(page.getByTestId('local-restore-error')).toContainText('Passkey', {
		timeout: 30_000
	});
	expect(await transactions(page)).toEqual([]);
});

test('into a folder by itself: full, then increments, older chains deleted', async ({ page }) => {
	await page.addInitScript(() => {
		// The folder backup's rate, short for the test (E2E builds only).
		/** @type {any} */ (window).__belegeFolderBackupEveryMs = 1000;
		/** @type {Map<string, Uint8Array>} */
		const files = new Map();
		// Chains of before, and a file of the person's own.
		for (const name of [
			'Belege-Backup_2026-01-01_aaaaaaaa.belege',
			'Belege-Backup_2026-01-02_aaaaaaaa_1.belege',
			'Belege-Backup_2026-02-01_bbbbbbbb.belege',
			'Belege-Backup_2026-03-01_cccccccc.belege',
			'Notizen.txt'
		])
			files.set(name, new Uint8Array([1]));
		const folder = {
			kind: 'directory',
			name: 'Belege-Sicherung',
			state: 'prompt',
			asked: 0,
			files,
			queryPermission: async () => folder.state,
			requestPermission: async () => {
				folder.asked++;
				folder.state = 'granted';
				return folder.state;
			},
			getFileHandle: async (/** @type {string} */ name) => ({
				kind: 'file',
				name,
				createWritable: async () => {
					/** @type {Uint8Array[]} */
					const parts = [];
					return {
						write: async (/** @type {any} */ b) => void parts.push(new Uint8Array(b)),
						close: async () => void files.set(name, parts[0] ?? new Uint8Array()),
						abort: async () => {}
					};
				}
			}),
			async *values() {
				for (const name of [...files.keys()]) yield { kind: 'file', name };
			},
			removeEntry: async (/** @type {string} */ name) => void files.delete(name)
		};
		/** @type {any} */ (window).__mockFolder = folder;
		/** @type {any} */ (window).showDirectoryPicker = async () => folder;
	});
	await newBooks(page);
	await addPayment(page, FIRST, -1234);
	await openIntegration(page, 'backup');
	const card = page.getByTestId('local-backup-card');
	const names = () =>
		page.evaluate(() => [.../** @type {any} */ (window).__mockFolder.files.keys()].sort());

	await card.getByTestId('local-backup-folder-choose').click();
	await expect(card.getByTestId('local-backup-folder-name')).toContainText('Belege-Sicherung');
	await expect(card.getByTestId('local-backup-folder-last')).toContainText('Belege-Backup_', {
		timeout: 30_000
	});
	// The full backup, the two newest chains of before; the oldest chain went, the notes stayed.
	await expect.poll(names).toHaveLength(4);
	const afterFull = await names();
	expect(afterFull).toContain('Notizen.txt');
	expect(afterFull).toContain('Belege-Backup_2026-02-01_bbbbbbbb.belege');
	expect(afterFull).toContain('Belege-Backup_2026-03-01_cccccccc.belege');
	expect(afterFull.some((n) => n.startsWith('Belege-Backup_2026-01'))).toBe(false);
	const own = /** @type {string} */ (
		afterFull.find((n) => /_[a-z2-7]{8}\.belege$/.test(n) && !/_(bbbbbbbb|cccccccc)\./.test(n))
	);
	expect(own).toBeTruthy();
	// The sealed file: the magic, then nothing readable.
	const head = await page.evaluate(
		(n) => [.../** @type {any} */ (window).__mockFolder.files.get(n).subarray(0, 8)],
		own
	);
	expect(String.fromCharCode(...head)).toBe('belegeB2');

	// A payment: an increment, by itself.
	await addPayment(page, SECOND, -5678);
	const inc = own.replace(/\.belege$/, '_1.belege');
	await expect.poll(names, { timeout: 30_000 }).toContain(inc);
	await expect(card.getByTestId('local-backup-folder-last')).toContainText(inc);

	// The browser wants to be asked again: one button, then it goes on.
	await page.evaluate(() => {
		/** @type {any} */ (window).__mockFolder.state = 'prompt';
	});
	await addPayment(page, LATER, -815);
	await expect(card.getByTestId('local-backup-folder-allow')).toBeVisible({ timeout: 30_000 });
	expect(await names()).not.toContain(own.replace(/\.belege$/, '_2.belege'));
	await card.getByTestId('local-backup-folder-allow').click();
	await expect.poll(names, { timeout: 30_000 }).toContain(own.replace(/\.belege$/, '_2.belege'));
	await expect(card.getByTestId('local-backup-folder-allow')).toBeHidden();
});

test('a browser without a directory picker hides the folder and points to the download', async ({
	page
}) => {
	await page.addInitScript(() => {
		delete (/** @type {any} */ (window).showDirectoryPicker);
		delete (/** @type {any} */ (Window.prototype).showDirectoryPicker);
	});
	await newBooks(page);
	await openIntegration(page, 'backup');
	const card = page.getByTestId('local-backup-card');
	await expect(card.getByTestId('local-backup-folder-unsupported')).toContainText(
		'Backup herunterladen'
	);
	await expect(card.getByTestId('local-backup-folder-choose')).toHaveCount(0);
	await expect(card.getByTestId('local-backup-download')).toBeVisible();
});
