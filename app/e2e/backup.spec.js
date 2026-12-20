// The backup on Aleph (issue #77), end to end: a fake Aleph on 127.0.0.1 (its
// IPFS host and its API), the real bridge in test mode with a made-up backup
// key, and the app. "Jetzt sichern" packs and seals the books in the browser
// and uploads them from the browser to the fake's IPFS host. The bridge signs
// the STORE message until its account allows this browser's own key
// (`pnpm setup:aleph -- --authorize`, run here as the command runs it); from
// then on the browser signs, for the bridge's account. Kept, and nothing
// readable on the way. Every key, address and amount is made up
// (@belege/bridge/testing/aleph).
import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';

import { memoryKeychain } from '@belege/bridge';
import { alephAccountOf, startFakeAleph } from '@belege/bridge/testing/aleph';
import { runAlephGrants } from '../../bridge/src/setup-aleph.js';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';
import { openBackupAdvanced, openIntegration } from './integrations.js';
import { pairBridge } from './bridge.js';
import { startBridge } from './bridge-process.js';

const KEY = createHash('sha256').update('belege e2e backup key').digest('hex');
const MARKER = 'Backupspur-Kieselweg';

/** @type {Awaited<ReturnType<typeof startFakeAleph>>} */ let aleph;
/** @type {import('./bridge-process.js').StartedBridge} */ let bridge;

test.beforeAll(async () => {
	// The fake answers the balance of the account the key pays from; the bridge
	// names it, so it is found by asking the bridge's status below.
	aleph = await startFakeAleph({ accounts: {} });
	bridge = await startBridge({
		name: 'backup',
		config: { alephBackup: { configured: true } },
		env: { BELEGE_BRIDGE_TEST_ALEPH_URL: aleph.url, BELEGE_BRIDGE_TEST_ALEPH_BACKUP_KEY: KEY }
	});
});

test.afterAll(async () => {
	await bridge?.stop();
	await aleph?.close();
});

test('"Jetzt sichern": sealed in the browser, uploaded from it, kept by the bridge’s key, then by the browser’s own', async ({
	page
}) => {
	await addVirtualAuthenticator(page);
	// Aleph is the fake, also in the moment after a reload in which the bridge
	// has not named its hosts yet: the card would ask Aleph's real ones about
	// the backups, and they know none of them.
	await page.addInitScript((url) => localStorage.setItem('belege.e2e.alephUrl', url), aleph.url);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	await page.getByRole('link', { name: 'Integrationen' }).click();
	await pairBridge(page, bridge);

	// Something in the books to back up: a payment with a marker in it.
	await page.evaluate(async (marker) => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		await e2e.addTransaction({
			bookedOn: new Date().toISOString().slice(0, 10),
			counterparty: marker,
			purpose: 'Backup-Probe',
			amountCents: -1234
		});
	}, MARKER);

	await openIntegration(page, 'backup');
	const card = page.getByTestId('backup-card');
	await openBackupAdvanced(card);
	// Before anything goes up: where it lies and what that is good for, what of it
	// is public, and where to wait for the other way.
	const notice = card.getByTestId('backup-public');
	await expect(notice).toContainText('Wo dein Backup liegt');
	await expect(notice).toContainText('Verteilt statt an einem Ort');
	await expect(notice).toContainText('öffentlicher Nachrichtenverlauf');
	await expect(notice.getByTestId('backup-public-alternative')).toHaveAttribute(
		'href',
		'https://github.com/Le-Space/belege/issues/459'
	);
	// The account that pays is the bridge's; this browser has a key of its own,
	// not allowed yet, so the bridge signs and the page shows the command.
	await expect(card.getByTestId('backup-address')).toContainText(alephAccountOf(KEY));
	await expect(card.getByTestId('backup-key-address')).toContainText(/0x[0-9a-fA-F]{40}/);
	const browserKey = /** @type {string} */ (
		await card.getByTestId('backup-key-address-value').textContent()
	).trim();
	await expect(card.getByTestId('backup-not-granted')).toContainText(
		'bis dahin unterschreibt die Bridge'
	);
	await expect(card.getByTestId('backup-grant-command')).toContainText(
		`pnpm setup:aleph -- --authorize ${browserKey} --channel BELEGE-BACKUP`
	);
	await expect(card.getByTestId('backup-no-credits')).toBeVisible();
	// Where credits are bought or transferred, and where the key can be let in without a terminal.
	await expect(card.getByTestId('backup-credits-link')).toHaveAttribute(
		'href',
		'https://app.aleph.cloud/console/credits/'
	);
	await expect(card.getByTestId('backup-grant-dashboard')).toContainText('Kanal BELEGE-BACKUP');
	await expect(card.getByTestId('backup-grant-dashboard').locator('a')).toHaveAttribute(
		'href',
		'https://app.aleph.cloud/console/permissions/'
	);
	// Without credits the page asks before it uploads a copy that costs every day.
	await card.getByTestId('backup-now').click();
	await expect(card.getByTestId('backup-ask')).toContainText(
		/Credits pro Tag, solange Aleph es aufbewahrt.*reichen die Credits dann etwa 0 Tage/,
		{ timeout: 30_000 }
	);
	// The run is the app's, not the card's: elsewhere in Belege the header says
	// it is waiting, and leads back to the question.
	await page.getByTestId('tab-zahlungen').click();
	const badge = page.getByTestId('backup-badge');
	await expect(badge).toHaveAttribute('data-step', 'asking');
	await expect(badge).toContainText('Backup wartet auf dich');
	await badge.click();
	await expect(card.getByTestId('backup-ask')).toBeVisible();
	// Without credits Aleph keeps nothing (a STORE is paid in credits since
	// storage bridge 0.17.0), and the app says how many it takes.
	await card.getByTestId('backup-upload').click();
	await expect(card.getByTestId('backup-error')).toContainText(
		/Aleph hat die Sicherung nicht behalten: Auf dem Konto der Bridge sind 0 Credits, für einen Tag braucht diese Sicherung \d+/,
		{ timeout: 30_000 }
	);
	// The refused backup has a row, and the row says why (#1067) – over HTTP,
	// where the bridge sends the file to Aleph with its order in one request,
	// and over the stream, where the app uploads and the bridge only signs.
	const refusedRow = card.getByTestId('backup-row');
	await expect(refusedRow).toHaveCount(1);
	await expect(refusedRow).toContainText('Aleph hat abgelehnt');
	const why = refusedRow.getByTestId('backup-refusal');
	await expect(why).toHaveAttribute('data-code', 'credits');
	await expect(why).toHaveText(
		/Grund: Auf dem zahlenden Konto waren 0 Credits, für einen Tag braucht dieses Backup \d+\./
	);
	await expect(refusedRow.getByTestId('backup-refusal-first')).toContainText(
		'Erst Credits aufladen'
	);
	await expect(card.getByTestId('backup-status')).toHaveAttribute('data-level', 'danger');
	// It is kept with the row, not only said once: there after a reload too.
	await page.reload();
	await page.getByRole('button', { name: 'Mit gespeichertem Passkey entsperren' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible({ timeout: 30_000 });
	await openIntegration(page, 'backup');
	await openBackupAdvanced(card);
	await expect(card.getByTestId('backup-error')).toHaveCount(0);
	await expect(why).toHaveText(/Auf dem zahlenden Konto waren 0 Credits/, { timeout: 30_000 });
	await refusedRow.getByTestId('backup-row-details').locator('summary').click();
	await expect(refusedRow.getByTestId('backup-row-aleph-code')).toHaveText('Alephs Fehlercode: 6');
	await refusedRow.getByTestId('backup-row-details').locator('summary').click();
	// No chain yet: Aleph keeps nothing.
	await expect(card.getByTestId('backup-chain-current-badge')).toHaveCount(0);
	// Credits on the account, and "Aleph erneut beauftragen": the same file,
	// a new order – nothing packed or uploaded again. The row says kept, and
	// nothing of the refusal any more.
	aleph.fund(alephAccountOf(KEY), 1_000_000);
	await card.getByTestId('backup-check').click();
	await refusedRow.getByTestId('backup-rekeep').click();
	await expect(refusedRow).toContainText('von Aleph aufbewahrt', { timeout: 30_000 });
	await expect(card.getByTestId('backup-error')).toHaveCount(0);
	await expect(card.getByTestId('backup-rekeep')).toHaveCount(0);
	await expect(card.getByTestId('backup-refusal')).toHaveCount(0);
	await expect(card.getByTestId('backup-row')).toHaveCount(1);
	// The chain starts with it, as if the run had been kept (#1069): the books
	// are saved, and "Jetzt sichern" finds nothing new instead of making the
	// same full backup once more.
	await expect(card.getByTestId('backup-chain-current-badge')).toBeVisible();
	await expect(card.getByTestId('backup-status')).toHaveAttribute('data-level', 'ok');
	await card.getByTestId('backup-now').click();
	await expect(card.getByTestId('backup-nothing-new')).toBeVisible({ timeout: 30_000 });
	await expect(card.getByTestId('backup-row')).toHaveCount(1);
	// What went in, per database: the one payment, and no receipt file yet.
	const first = card.getByTestId('backup-row-details').first();
	await first.locator('summary').click();
	await expect(
		first.locator('[data-testid="backup-contents-row"][data-collection="transactions"] td')
	).toHaveText('1');
	await expect(first.getByTestId('backup-contents-row')).toHaveCount(9);
	await expect(first.getByTestId('backup-contents-files')).toHaveText('0');
	await expect(first.getByTestId('backup-row-aleph-code')).toHaveCount(0);

	// It went up through the bridge, sealed in the browser: nothing readable.
	// One upload: the one Aleph refused first and keeps now.
	expect(aleph.added.size).toBe(1);
	const [cid, bytes] = /** @type {[string, Uint8Array]} */ ([...aleph.added].at(-1));
	expect(Buffer.from(bytes.subarray(0, 8)).toString()).toBe('belegeB2');
	expect(Buffer.from(bytes).toString('latin1')).not.toContain(MARKER);
	await expect(first.getByTestId('backup-row-cid')).toContainText(cid);
	await first.locator('summary').click();
	const store = aleph.stores.at(-1);
	expect(store?.cid).toBe(cid);
	expect(store?.status).toBe('processed');
	expect(store?.channel).toBe('BELEGE-BACKUP');
	// Kept by the bridge's order: the log says so, never the CID.
	expect(bridge.out()).toMatch(/backup: kept on Aleph, processed/);
	expect(bridge.out()).not.toContain(cid);
	expect(bridge.out()).not.toContain(KEY);
	// "Wer hält es?": the peers announcing the backup's CID, named where they are
	// Aleph's core nodes, and placed – all from the fake here, all made up.
	aleph.holders({
		nodes: [
			{
				name: 'Beispielknoten Nord',
				multiaddress: '/ip4/203.0.113.7/tcp/4025/p2p/QmX',
				status: 'active'
			},
			{
				name: 'Beispielknoten Süd',
				multiaddress: '/ip4/198.51.100.10/tcp/4025/p2p/QmY',
				status: 'active'
			}
		],
		providers: {
			[cid]: [
				{
					ID: 'QmNnooDu7bfjPFoTZYxMNLWUQJyrVwtbZg5gBMjTezGAJN',
					Addrs: ['/ip4/203.0.113.7/tcp/4001']
				},
				{
					ID: 'QmQCU2EcMqAqQPR2i9bChDtGNJchTbq5TbXJJ16u19uLTa',
					Addrs: ['/ip4/198.51.100.20/tcp/4001']
				}
			]
		},
		places: {
			'203.0.113.7': {
				country: 'Finnland',
				country_code: 'FI',
				city: 'Helsinki',
				org: 'Beispiel Hosting Oy'
			}
		}
	});
	await card.getByTestId('backup-holders').first().click();
	const held = card.getByTestId('backup-holders-result');
	await expect(held.getByTestId('backup-holders-summary')).toHaveText(
		'2 IPFS-Knoten bieten dieses Backup gerade an, davon 1 Aleph-Kernknoten (Aleph hat 2 aktive).',
		{ timeout: 30_000 }
	);
	await expect(held.getByTestId('backup-holder')).toHaveCount(2);
	await expect(held.getByTestId('backup-holder').first()).toContainText('Beispielknoten Nord');
	await expect(held.getByTestId('backup-holder').first()).toContainText('Helsinki, Finnland');
	await expect(held.getByTestId('backup-holder').first()).toContainText('Beispiel Hosting Oy');
	await expect(held.getByTestId('backup-holder').nth(1)).toContainText('kein Aleph-Knoten');
	await expect(held.getByTestId('backup-holder').nth(1)).toContainText('unbekannt');
	await expect(held.getByTestId('backup-holders-spread')).toHaveText(
		'Nach Netz: Beispiel Hosting Oy 1. Nach Land: Finnland 1.'
	);
	expect(aleph.calls).toContain(`/routing/v1/providers/${cid}`);

	// With credits for years, no question; what the kept backups cost a day shows.
	await expect(card.getByTestId('backup-ask')).toHaveCount(0);
	await expect(card.getByTestId('backup-cost')).toContainText('länger als ein Jahr');
	// The paying account shows once; its field only to change it.
	await expect(card.getByTestId('backup-owner')).toHaveCount(0);
	await card.getByTestId('backup-owner-change').click();
	await expect(card.getByTestId('backup-owner')).toHaveValue(alephAccountOf(KEY));
	await card.getByTestId('backup-owner-cancel').click();
	await expect(card.getByTestId('backup-owner')).toHaveCount(0);

	// A STORE Aleph never took (it does not know the item hash): "Erneut
	// prüfen" asks, says so, and the same file is kept again, not uploaded again.
	const row = card.getByTestId('backup-row').first();
	await expect(row.getByTestId('backup-row-order')).toContainText(/[0-9a-f]{64}/);
	// The order that keeps it: the newer of the two for this file (the first was refused).
	aleph.stores.splice(
		aleph.stores.findLastIndex((s) => s.cid === cid),
		1
	);
	await card.getByTestId('backup-check').click();
	await expect(row).toContainText('Aleph kennt den Auftrag nicht');
	await row.getByTestId('backup-rekeep').click();
	await expect(row).toContainText('von Aleph aufbewahrt', { timeout: 30_000 });
	await expect(row.getByTestId('backup-rekeep')).toHaveCount(0);
	expect(aleph.added.size).toBe(1);
	expect(aleph.stores.at(-1)).toMatchObject({ cid, status: 'processed' });

	// The account allows this browser's key, with the command the page showed.
	/** @type {string[]} */ const printed = [];
	expect(
		await runAlephGrants({
			io: { print: (line) => printed.push(line) },
			keychain: memoryKeychain(KEY, 'aleph-backup'),
			action: 'authorize',
			address: browserKey,
			channel: 'BELEGE-BACKUP',
			apiHost: aleph.url,
			settle: { timeout: 5_000, interval: 50 }
		})
	).toBe(true);
	await card.getByTestId('backup-check').click();
	await expect(card.getByTestId('backup-granted')).toBeVisible();

	// From now on the browser signs, for the bridge's account; the bridge only
	// watches. Something new first: after the full backup, only that goes up,
	// as an increment naming the full backup (#454).
	await page.evaluate(async () => {
		await /** @type {any} */ (window).__belegeE2E.addTransaction({
			bookedOn: new Date().toISOString().slice(0, 10),
			counterparty: 'Zweite Probe',
			purpose: 'Backup-Probe',
			amountCents: -99
		});
	});
	// Aleph's answer held for a moment: the upload goes on while the person is
	// elsewhere, and the header shows it. Signed by this browser, the file goes
	// to Aleph's API node with its STORE (`add_file`, storage bridge 0.28),
	// which lets the upload be counted: the bytes are out while the answer is
	// held, so the header counts in per cent. (It said "wird hochgeladen" only until
	// the browser's first progress event – a race the test lost on a slow
	// runner. The uncounted upload to the IPFS host is the one without a key.)
	/** @type {() => void} */ let release = () => {};
	const holding = new Promise((resolve) => (release = () => resolve(undefined)));
	aleph.cors.holdUploads = holding;
	await card.getByTestId('backup-now').click();
	await page.getByTestId('tab-zahlungen').click();
	await expect(page.getByTestId('backup-badge')).toHaveAttribute('data-step', 'uploading', {
		timeout: 30_000
	});
	await expect(page.getByTestId('backup-badge')).toHaveText(/Backup \d+\s?%/);
	await expect(page.getByTestId('backup-badge')).not.toContainText('{');
	release();
	await expect(page.getByTestId('backup-badge')).toHaveCount(0, { timeout: 30_000 });
	aleph.cors.holdUploads = null;
	await openIntegration(page, 'backup');
	await expect(card.getByTestId('backup-row')).toHaveCount(2, { timeout: 30_000 });
	await expect(card.getByTestId('backup-made')).toContainText('Zuwachs 1 gesichert');
	await expect(card.getByTestId('backup-made')).toContainText('von Aleph aufbewahrt');
	const own = aleph.stores.at(-1);
	expect(own).toMatchObject({
		sender: browserKey,
		owner: alephAccountOf(KEY),
		channel: 'BELEGE-BACKUP',
		payment: 'credit',
		status: 'processed',
		ref: cid
	});
	// By the bridge: keeping the first backup after its refusal, and again
	// when Aleph did not know the order; none since the grant.
	expect(bridge.out().match(/backup: kept on Aleph/g)).toHaveLength(2);

	// One chain so far: nothing older to delete.
	await expect(card.getByTestId('backup-older-chain')).toHaveCount(0);

	// "Neues Vollbackup" starts a new chain; the first – the bridge's full
	// backup and the browser's increment – costs credits until it is deleted,
	// and says so.
	await card.getByTestId('backup-full').click();
	await expect(card.getByTestId('backup-row')).toHaveCount(3, { timeout: 30_000 });
	const older = card.getByTestId('backup-older-chain');
	await expect(older).toHaveCount(1);
	await expect(older).toContainText(/Vollbackup vom .* · 1 Zuwachs · .* Credits am Tag/);
	const newFull = /** @type {any} */ (aleph.stores.at(-1));
	expect(newFull).toMatchObject({ sender: browserKey, status: 'processed' });
	expect(newFull.ref).toBeUndefined();
	// Asked first; "Abbrechen" deletes nothing.
	await older.getByTestId('backup-older-forget').click();
	await expect(older.getByTestId('backup-older-confirm')).toContainText(
		'aus ihr lässt sich danach nichts mehr wiederherstellen'
	);
	await older.getByTestId('backup-older-no').click();
	expect(aleph.stores.filter((s) => s.status === 'forgotten')).toHaveLength(0);
	// "Endgültig löschen": this browser's key forgets every STORE of that
	// chain, the bridge's too; the new chain stays.
	await older.getByTestId('backup-older-forget').click();
	await older.getByTestId('backup-older-yes').click();
	await expect(card.getByTestId('backup-older-done')).toContainText(
		'Gelöscht: 2 Aufträge bei Aleph freigegeben',
		{ timeout: 30_000 }
	);
	await expect(card.getByTestId('backup-older-chain')).toHaveCount(0);
	const firstChain = aleph.stores.filter((s) => s.cid === cid || s.ref === cid);
	expect(firstChain.filter((s) => s.status === 'forgotten')).toHaveLength(2);
	expect(firstChain.filter((s) => s.status === 'processed')).toHaveLength(0);
	expect(aleph.stores.find((s) => s.itemHash === newFull.itemHash)?.status).toBe('processed');
	await expect(
		card.getByTestId('backup-row').filter({ hasText: 'bei Aleph gelöscht' })
	).toHaveCount(2);

	// Something new after the backup: the header says it is not backed up yet,
	// and what changed.
	await page.evaluate(async () => {
		await /** @type {any} */ (window).__belegeE2E.addTransaction({
			bookedOn: new Date().toISOString().slice(0, 10),
			counterparty: 'Dritte Probe',
			purpose: 'Backup-Probe',
			amountCents: -77
		});
	});
	const due = page.getByTestId('backup-badge');
	await expect(due).toHaveAttribute('data-step', 'unsaved', { timeout: 30_000 });
	await expect(due).toContainText('Nicht gesichert (1)');
	await expect(due).toHaveAttribute('title', /Seit dem letzten Backup geändert: Zahlungen/);
	await expect(card.getByTestId('backup-unsaved')).toContainText('Noch nicht gesichert: Zahlungen');
	// "Automatisch sichern", with a short quiet time for the test: the
	// increment goes up by itself, on the new chain, and the header clears.
	// Aleph's IPFS host takes no uploads (404, as since 2026-10-26): the
	// increment, small, goes through an API node's add_file instead.
	aleph.cors.ingestGone = true;
	await page.evaluate(() => {
		/** @type {any} */ (window).__belegeBackupAutoDelayMs = 1500;
	});
	await card.getByTestId('backup-auto-toggle').check();
	await expect(card.getByTestId('backup-row')).toHaveCount(4, { timeout: 30_000 });
	expect(aleph.calls).toContain('/api/v0/ipfs/add_file');
	aleph.cors.ingestGone = false;
	await expect(due).toHaveCount(0, { timeout: 30_000 });
	await expect(card.getByTestId('backup-made')).toContainText('Zuwachs 1 gesichert');
	expect(aleph.stores.at(-1)).toMatchObject({
		sender: browserKey,
		status: 'processed',
		ref: newFull.cid
	});
	// An increment Aleph refuses – the account has run dry – and keeps after
	// all once credits are there (#1069): "Aleph erneut beauftragen" moves the
	// chain to it, so the next backup does not ship the same entries again
	// under the same number. By hand, with automatic backup held off: without
	// credits it would not run anyway.
	const storesBefore = aleph.stores.length;
	aleph.fund(alephAccountOf(KEY), 0);
	await page.evaluate(async () => {
		/** @type {any} */ (window).__belegeBackupAutoDelayMs = 10 * 60_000;
		await /** @type {any} */ (window).__belegeE2E.addTransaction({
			bookedOn: new Date().toISOString().slice(0, 10),
			counterparty: 'Probe ohne Credits',
			purpose: 'Backup-Probe',
			amountCents: -66
		});
	});
	await expect(card.getByTestId('backup-unsaved')).toBeVisible({ timeout: 30_000 });
	await card.getByTestId('backup-now').click();
	await expect(card.getByTestId('backup-row')).toHaveCount(5, { timeout: 30_000 });
	const dry = card.getByTestId('backup-row').first();
	await expect(dry).toContainText('Zuwachs 2');
	await expect(dry.getByTestId('backup-refusal')).toHaveAttribute('data-code', 'credits');
	await expect(dry.getByTestId('backup-refusal')).toContainText('waren 0 Credits');
	expect(aleph.stores.at(-1)).toMatchObject({ status: 'rejected', ref: newFull.cid });
	// The chain did not move: the books are still not saved.
	await expect(card.getByTestId('backup-unsaved')).toBeVisible();
	aleph.fund(alephAccountOf(KEY), 1_000_000);
	await card.getByTestId('backup-check').click();
	await dry.getByTestId('backup-rekeep').click();
	await expect(dry).toContainText('von Aleph aufbewahrt', { timeout: 30_000 });
	await expect(dry.getByTestId('backup-refusal')).toHaveCount(0);
	// A new order for the same file: one STORE more, nothing uploaded again.
	expect(aleph.stores.length).toBe(storesBefore + 2);
	expect(aleph.stores.at(-1)).toMatchObject({
		cid: aleph.stores.at(-2)?.cid,
		status: 'processed',
		ref: newFull.cid
	});
	// The chain stands at increment 2 now: saved, and nothing new to ship.
	await expect(card.getByTestId('backup-unsaved')).toHaveCount(0, { timeout: 30_000 });
	await expect(due).toHaveCount(0);
	await card.getByTestId('backup-now').click();
	await expect(card.getByTestId('backup-nothing-new')).toBeVisible({ timeout: 30_000 });
	expect(aleph.stores.length).toBe(storesBefore + 2);
	await expect(card.getByTestId('backup-row')).toHaveCount(5);
	await page.evaluate(() => {
		/** @type {any} */ (window).__belegeBackupAutoDelayMs = 1500;
	});

	// Aleph answers "pending" first and decides later: the headline says so,
	// not "Alles gesichert", and the page asks Aleph again by itself (on a
	// short schedule here) – its decision shows without a reload.
	const headline = card.getByTestId('backup-status');
	await expect(headline).toHaveAttribute('data-level', 'ok');
	await page.evaluate(() => {
		// Not followed for a minute while it is pending, as with Aleph.
		/** @type {any} */ (window).__belegeBackupSettleMs = 1_000;
		/** @type {any} */ (window).__belegeBackupRecheckMs = [2_000, 4_000, 60_000];
	});
	aleph.judge.pending = true;
	await page.evaluate(async () => {
		await /** @type {any} */ (window).__belegeE2E.addTransaction({
			bookedOn: new Date().toISOString().slice(0, 10),
			counterparty: 'Vierte Probe',
			purpose: 'Backup-Probe',
			amountCents: -55
		});
	});
	await expect(card.getByTestId('backup-row')).toHaveCount(6, { timeout: 30_000 });
	aleph.judge.pending = false;
	const waiting = /** @type {any} */ (aleph.stores.at(-1));
	expect(waiting).toMatchObject({ sender: browserKey, status: 'pending', ref: newFull.cid });
	await expect(headline).toHaveAttribute('data-level', 'pending');
	await expect(headline).toContainText('Gesichert – Aleph bestätigt noch');
	await expect(card.getByTestId('backup-made')).toContainText('Aleph hat noch nicht bestätigt');
	// Aleph decides: kept.
	waiting.status = 'processed';
	await expect(headline).toHaveAttribute('data-level', 'ok');
	await expect(headline).toContainText('Alles gesichert');
	await expect(card.getByTestId('backup-made')).toContainText('von Aleph aufbewahrt');

	// Aleph takes the next increment "pending" and refuses it later: it could
	// not fetch the file (errorCode 4). The chain goes back to what Aleph
	// keeps, so the books look unsaved again – but automatic backup does not
	// ship everything since then again (and again): the header says Aleph
	// refused, and it waits for a person.
	// Made by hand here: an automatic run asks the bridge first, and over the
	// stream those calls are counted (ten an hour).
	aleph.judge.pending = true;
	await page.evaluate(async () => {
		/** @type {any} */ (window).__belegeBackupAutoDelayMs = 10 * 60_000;
		await /** @type {any} */ (window).__belegeE2E.addTransaction({
			bookedOn: new Date().toISOString().slice(0, 10),
			counterparty: 'Fünfte Probe',
			purpose: 'Backup-Probe',
			amountCents: -33
		});
	});
	await expect(card.getByTestId('backup-unsaved')).toBeVisible({ timeout: 30_000 });
	await card.getByTestId('backup-now').click();
	await expect(card.getByTestId('backup-row')).toHaveCount(7, { timeout: 30_000 });
	aleph.judge.pending = false;
	await page.evaluate(() => {
		/** @type {any} */ (window).__belegeBackupAutoDelayMs = 1500;
	});
	const refusedLater = /** @type {any} */ (aleph.stores.at(-1));
	expect(refusedLater).toMatchObject({ sender: browserKey, status: 'pending', ref: newFull.cid });
	refusedLater.status = 'rejected';
	refusedLater.errorCode = 4;
	await expect(due).toHaveAttribute('data-blocked', 'refused', { timeout: 30_000 });
	await expect(due).toContainText('Nicht gesichert (1)');
	await expect(due).toHaveAttribute('title', /Aleph hat den letzten Zuwachs abgelehnt/);
	await expect(card.getByTestId('backup-auto-blocked')).toContainText(
		'Aleph hat den letzten Zuwachs abgelehnt'
	);
	// The quiet time (1.5 s here) passes a few times: nothing new goes up.
	const storesAfterRefusal = aleph.stores.length;
	await page.waitForTimeout(5_000);
	expect(aleph.stores.length).toBe(storesAfterRefusal);
	await expect(card.getByTestId('backup-row')).toHaveCount(7);
	// The row says why, and that a new order for a file Aleph could not fetch
	// does not help: no button for it.
	const gone = card.getByTestId('backup-row').first();
	await expect(gone.getByTestId('backup-file-gone')).toContainText(
		'Aleph konnte die Datei nicht holen'
	);
	await expect(gone.getByTestId('backup-rekeep')).toHaveCount(0);
	// "Jetzt sichern" by hand still goes; once Aleph keeps it, the wait ends.
	await card.getByTestId('backup-now').click();
	await expect(card.getByTestId('backup-row')).toHaveCount(8, { timeout: 30_000 });
	await expect(card.getByTestId('backup-made')).toContainText('von Aleph aufbewahrt');
	expect(aleph.stores.at(-1)).toMatchObject({ status: 'processed', ref: newFull.cid });
	await expect(due).toHaveCount(0, { timeout: 30_000 });
	await expect(card.getByTestId('backup-auto-blocked')).toHaveCount(0);

	// An automatic backup that fails for another reason than a refusal – here
	// Aleph cannot be reached for the upload – is not tried again after every
	// quiet time (#1068): each try would pack and upload everything since the
	// last kept backup. The header says it failed and comes later; the next
	// try is six quiet times away (half an hour, 9 s here).
	let posts = 0;
	/** @param {import('@playwright/test').Route} route */
	const unreachable = (route) => {
		if (route.request().method() !== 'POST') return route.continue();
		posts += 1;
		return route.abort();
	};
	await page.route(`${aleph.url}/**`, unreachable);
	await page.evaluate(async () => {
		await /** @type {any} */ (window).__belegeE2E.addTransaction({
			bookedOn: new Date().toISOString().slice(0, 10),
			counterparty: 'Probe ohne Netz',
			purpose: 'Backup-Probe',
			amountCents: -22
		});
	});
	await expect(due).toHaveAttribute('data-blocked', 'retrying', { timeout: 30_000 });
	await expect(due).toHaveAttribute('title', /versucht es später noch einmal/);
	await expect(card.getByTestId('backup-auto-blocked')).toContainText(
		'Das letzte automatische Backup ist fehlgeschlagen'
	);
	const tried = posts;
	expect(tried).toBeGreaterThan(0);
	const storesAfterFailure = aleph.stores.length;
	// The quiet time (1.5 s) passes three times: no second try.
	await page.waitForTimeout(5_000);
	expect(posts).toBe(tried);
	expect(aleph.stores.length).toBe(storesAfterFailure);
	await expect(card.getByTestId('backup-row')).toHaveCount(8);
	// Aleph is back; "Jetzt sichern" by hand goes, and ends the wait.
	await page.unroute(`${aleph.url}/**`, unreachable);
	await card.getByTestId('backup-now').click();
	await expect(card.getByTestId('backup-row')).toHaveCount(9, { timeout: 30_000 });
	await expect(card.getByTestId('backup-made')).toContainText('von Aleph aufbewahrt');
	await expect(card.getByTestId('backup-error')).toHaveCount(0);
	await expect(due).toHaveCount(0, { timeout: 30_000 });
	expect(
		await page.evaluate(() =>
			Object.keys(localStorage).filter((k) => k.startsWith('belege.backup-auto-failed:'))
		)
	).toEqual([]);

	// It stays on for this device, after a reload too.
	await page.reload();
	await page.getByRole('button', { name: 'Mit gespeichertem Passkey entsperren' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible({ timeout: 30_000 });
	await openIntegration(page, 'backup');
	await expect(card.getByTestId('backup-auto-toggle')).toBeChecked();

	// The overview says so.
	await page.getByTestId('integration-back').click();
	await expect(page.locator('[data-testid="integration-row"][data-id="backup"]')).toContainText(
		'gesichert'
	);
});
