// A new passkey opens empty books, a booking survives a reload, what the
// browser keeps on disk is ciphertext, and no private key is kept at all.
//
// Structure and helpers follow Le-Space/simple-todo apps/invoice01
// (e2e/passkey-identity.spec.js) at 56647d5; the virtual authenticator comes
// from packages/e2e-kit (see ./webauthn.js) and supports PRF.
import { test, expect } from '@playwright/test';
import {
	addVirtualAuthenticator,
	forgetThisDevice,
	recordCeremonies,
	takeCeremonies
} from './webauthn.js';
import { everythingStoredAsText, spellings } from './storage-scan.js';
import { secretsSeen, spyOnSecrets } from './secret-spy.js';
import { acceptConsent } from './consent.js';

/** @param {import('@playwright/test').Page} page */
async function sessionFacts(page) {
	return page.evaluate(() => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		return {
			did: /** @type {string} */ (e2e.did()),
			identityHash: /** @type {string} */ (e2e.identityHash()),
			peerId: /** @type {string} */ (e2e.peerId()),
			secrets:
				/** @type {{ signingKey?: string, booksSecret: string, databaseKey: string, blobKey: string, peerKey: string }} */ (
					e2e.secrets()
				)
		};
	});
}

/** @param {import('@playwright/test').Page} page @param {string} counterparty */
async function book(page, counterparty) {
	await page.evaluate(
		(counterparty) =>
			/** @type {any} */ (window).__belegeE2E.addTransaction({
				bookedOn: '2026-08-22',
				counterparty,
				purpose: 'Abschlag August',
				amountCents: -5259
			}),
		counterparty
	);
}

/** The keystore database a PR #1 build wrote, with a record in it. */
async function plantLegacyKeystore(/** @type {import('@playwright/test').Page} */ page) {
	await page.evaluate(
		() =>
			new Promise((resolve, reject) => {
				const request = indexedDB.open('level-js-belege/orbitdb/keystore');
				request.onupgradeneeded = () => request.result.createObjectStore('belege/orbitdb/keystore');
				request.onsuccess = () => {
					const db = request.result;
					const tx = db.transaction('belege/orbitdb/keystore', 'readwrite');
					tx.objectStore('belege/orbitdb/keystore').put(new Uint8Array(32), 'private_legacy');
					tx.oncomplete = () => {
						db.close();
						resolve(undefined);
					};
					tx.onerror = () => reject(tx.error);
				};
				request.onerror = () => reject(request.error);
			})
	);
}

test('a passkey opens sealed books that survive a reload', async ({ page, context }) => {
	const marker = `Marker-Stadtwerke-${Date.now().toString(36)}`;
	const afterReload = `Marker-Miete-${Date.now().toString(36)}`;
	await spyOnSecrets(context);
	await addVirtualAuthenticator(page);
	await recordCeremonies(page);

	// Create a passkey: the books open, empty.
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	const didBadge = page.getByTestId('own-did');
	await expect(didBadge).toBeVisible();
	const did = await didBadge.getAttribute('data-did');
	expect(did).toMatch(/^did:key:/);

	const created = await takeCeremonies(page);
	console.log('ceremonies on create:', JSON.stringify(created));
	expect(created.every((c) => c.ok)).toBe(true);
	// Two prompts: register, and one PRF evaluation (every key and the books'
	// own identity come from it, #496). No identity signature: the passkey signs
	// nothing for OrbitDB. The get names the new credential: no other passkey
	// of this origin can answer (#429).
	expect(created.map((c) => [c.kind, c.prf, c.allow])).toEqual([
		['create', true, 0],
		['get', true, 1]
	]);

	await page.getByRole('link', { name: 'Zahlungen' }).click();
	await expect(page.getByTestId('transactions-empty')).toContainText('Noch keine Zahlungen');

	const first = await sessionFacts(page);
	expect(first.did).toBe(did);
	// 32 bytes: the books' secret, their own identity's (#496). No passkey signing key.
	expect(first.secrets?.booksSecret).toMatch(/^[0-9a-f]{64}$/);
	expect(first.secrets?.signingKey).toBeUndefined();
	// The production build names no key (#536): its at-rest check listens where
	// keys pass instead (secret-spy.js). Here, where the build does name them,
	// the listener must have heard each one. Not the node's key: without
	// device sync it is made at random for the session and derived from
	// nothing; with device sync it is derived (`belege/device-peer/…`), which
	// the production spec waits to hear.
	const heard = (await secretsSeen(page)).map((s) => s.hex);
	const unheard = Object.entries(first.secrets ?? {})
		.filter(([name, hex]) => name !== 'peerKey' && !heard.includes(hex))
		.map(([name]) => name);
	expect(unheard).toEqual([]);

	// A booking, through the real store.
	await book(page, marker);
	await expect(page.getByTestId('transaction').filter({ hasText: marker })).toBeVisible();
	await expect(page.getByTestId('transaction-month')).toContainText('August 2026');
	await expect(page.getByTestId('transaction').filter({ hasText: marker })).toContainText('-52,59');

	// What an earlier build left behind: its keystore database. The next
	// unlock deletes it.
	await plantLegacyKeystore(page);

	// Reload (still on /zahlungen, served by the SPA fallback): the stored
	// passkey unlocks the same identity and the same books.
	/** @type {string[]} */
	const steps = [];
	page.on('console', (m) => {
		if (m.text().startsWith('unlock: ')) steps.push(m.text());
	});
	await page.reload();
	await page.getByRole('button', { name: 'Mit gespeichertem Passkey entsperren' }).click();
	await expect(didBadge).toHaveAttribute('data-did', /** @type {string} */ (did));
	await expect(page.getByTestId('transaction').filter({ hasText: marker })).toBeVisible();
	// Each step of the unlock timed in the console, nothing from the books.
	await expect.poll(() => steps.some((l) => /^unlock: ready after \d+\.\d s$/.test(l))).toBe(true);
	for (const step of [
		'keys',
		// the network step in its parts (#803); no relays are asked offline
		'network storage',
		'network node',
		'network start',
		'identity',
		'open transactions',
		'open events',
		'blobs',
		'books'
	]) {
		expect(steps.some((l) => l.startsWith(`unlock: ${step} took `))).toBe(true);
	}
	expect(steps.join('\n')).not.toContain(marker);
	await page.getByRole('link', { name: 'Home' }).click();
	await expect(page.getByTestId('count-transactions')).toHaveText('1');

	const unlocked = await takeCeremonies(page);
	console.log('ceremonies on unlock:', JSON.stringify(unlocked));
	// One prompt: the PRF evaluation. The books' identity is derived from it
	// again, so nothing else asks.
	expect(unlocked.map((c) => [c.kind, c.prf, c.allow])).toEqual([['get', true, 1]]);

	// The same identity: the key derived again is the key, and the identity
	// document is the same document. The peer key is new every session.
	const second = await sessionFacts(page);
	expect(second.did).toBe(did);
	expect(second.identityHash).toBe(first.identityHash);
	expect(second.secrets.booksSecret).toBe(first.secrets.booksSecret);
	expect(second.secrets.databaseKey).toBe(first.secrets.databaseKey);
	expect(second.secrets.blobKey).toBe(first.secrets.blobKey);
	expect(second.secrets.blobKey).not.toBe(first.secrets.databaseKey);
	expect(second.peerId).not.toBe(first.peerId);
	expect(second.secrets.peerKey).not.toBe(first.secrets.peerKey);

	// Writable with the key derived again: access control (`write: [did]`)
	// accepts the entry, and it is there after one more reload.
	await book(page, afterReload);
	await page.reload();
	await page.getByRole('button', { name: 'Mit gespeichertem Passkey entsperren' }).click();
	await expect(didBadge).toHaveAttribute('data-did', /** @type {string} */ (did));
	await expect(page.getByTestId('count-transactions')).toHaveText('2');
	await page.getByRole('link', { name: 'Zahlungen' }).click();
	await expect(page.getByTestId('transaction').filter({ hasText: marker })).toBeVisible();
	await expect(page.getByTestId('transaction').filter({ hasText: afterReload })).toBeVisible();
	const third = await sessionFacts(page);
	expect(third.identityHash).toBe(first.identityHash);
	expect(await takeCeremonies(page)).toHaveLength(1);

	// On disk: the belege databases exist and hold data, the DID is in there
	// in the clear (identity documents are public) — which proves the scan
	// reads what is stored — and the counterparty is not.
	const { inventory, text } = await everythingStoredAsText(page);
	console.log('IndexedDB inventory:', JSON.stringify(inventory));
	const belege = inventory.filter((db) => db.database.includes('belege/'));
	expect(belege.map((db) => db.database).join(' ')).toContain('belege/helia-blocks');
	expect(belege.reduce((sum, db) => sum + db.records, 0)).toBeGreaterThan(0);
	expect(text).toContain(/** @type {string} */ (did));
	expect(text).not.toContain(marker);
	expect(text).not.toContain(afterReload);
	expect(text).not.toContain('Abschlag August');

	// No private key at rest: no keystore database, and none of the keys this
	// session or the two before it held, in any spelling, anywhere.
	expect(inventory.map((db) => db.database)).not.toContain('level-js-belege/orbitdb/keystore');
	expect(inventory.some((db) => /keystore/i.test(db.database))).toBe(false);
	// Every log entry is sealed whole (the replication layer): none names its
	// identity document, its clock or the entries before it in the clear.
	expect(text).not.toContain(first.identityHash);
	const secrets = {
		'books secret': first.secrets.booksSecret,
		'database key': first.secrets.databaseKey,
		'replication key': first.secrets.replicationKey,
		'blob key': first.secrets.blobKey,
		'peer key (1st session)': first.secrets.peerKey,
		'peer key (2nd session)': second.secrets.peerKey,
		'peer key (3rd session)': third.secrets.peerKey
	};
	for (const [name, hex] of Object.entries(secrets)) {
		for (const spelling of spellings(hex)) {
			expect(text.includes(spelling), `${name} stored as ${spelling.slice(0, 12)}…`).toBe(false);
		}
	}
});

test('a restored passkey derives the same books secret and keeps none', async ({ page }) => {
	// Aleph's indexes hold no books for this new passkey. Answered here, not by
	// the live API: when that is out of reach from CI, the restore fails before
	// it asks, and the test with it.
	await page.route('**/api/v0/aggregates/**', (route) =>
		route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
	);
	await addVirtualAuthenticator(page);
	await recordCeremonies(page);

	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	const created = await sessionFacts(page);
	await takeCeremonies(page);

	// A device that has never seen this passkey: nothing stored, no credential.
	await forgetThisDevice(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-restore').click();
	// No books for it here or on Aleph: asked before any are made (#555). "Abbrechen"
	// opens nothing, keeps nothing, and the screen offers the restore again.
	await expect(page.getByTestId('new-books-dialog')).toBeVisible();
	await page.getByTestId('new-books-cancel').click();
	await expect(page.getByTestId('passkey-error')).toContainText('keine angelegt');
	await expect(page.getByTestId('own-did')).toHaveCount(0);
	expect(await page.evaluate(() => localStorage.getItem('belege.vaults.v1'))).toBeNull();
	expect(await page.evaluate(() => localStorage.getItem('belege.webauthnCredential'))).toBeNull();
	await takeCeremonies(page);
	await page.getByTestId('passkey-restore').click();
	await page.getByTestId('new-books-open').click();
	await expect(page.getByTestId('own-did')).toHaveAttribute('data-did', created.did);

	const restoring = await takeCeremonies(page);
	console.log('ceremonies on restore:', JSON.stringify(restoring));
	expect(restoring.every((c) => c.ok)).toBe(true);
	// Three prompts: the provider's two restore touches that find the passkey
	// and its DID, and the PRF read for the keys and the books' identity. No
	// identity signature since the books sign as themselves (#496). Only the
	// first touch is open to any passkey of the origin: it is how the passkey
	// is found. The other two name it (#429).
	expect(restoring.map((c) => [c.kind, c.prf, c.allow])).toEqual([
		['get', true, 0],
		['get', false, 1],
		['get', true, 1]
	]);
	const restored = await sessionFacts(page);
	expect(restored.secrets.booksSecret).toBe(created.secrets.booksSecret);
	expect(restored.secrets.databaseKey).toBe(created.secrets.databaseKey);

	// Writable, and no key on this device either.
	await book(page, 'Marker-Restore');
	await page.getByRole('link', { name: 'Home' }).click();
	await expect(page.getByTestId('count-transactions')).toHaveText('1');
	const { inventory, text } = await everythingStoredAsText(page);
	expect(inventory.some((db) => /keystore/i.test(db.database))).toBe(false);
	for (const spelling of [
		...spellings(restored.secrets.booksSecret),
		...spellings(restored.secrets.databaseKey),
		...spellings(restored.secrets.blobKey),
		...spellings(restored.secrets.peerKey)
	]) {
		expect(text.includes(spelling), `stored as ${spelling.slice(0, 12)}…`).toBe(false);
	}
});

test('a passkey the invoicing app made has no books here: asked, named, nothing made', async ({
	page
}) => {
	// The invoicing app registers its passkeys under Belege's relying party
	// (related origins, #1100), so the passkey picker here offers them too. One
	// made outside Belege, as that app does, has no slot in any vault.
	await page.route('**/api/v0/aggregates/**', (route) =>
		route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
	);
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.evaluate(async () => {
		await navigator.credentials.create({
			publicKey: {
				challenge: crypto.getRandomValues(new Uint8Array(32)),
				rp: { id: location.hostname, name: 'Rechnungen' },
				user: {
					id: crypto.getRandomValues(new Uint8Array(64)),
					name: 'Rechnungen – E2E',
					displayName: 'Rechnungen – E2E'
				},
				pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
				authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
				extensions: { prf: {} }
			}
		});
	});

	await page.getByTestId('passkey-restore').click();
	await expect(page.getByTestId('new-books-dialog')).toBeVisible();
	await expect(page.getByTestId('new-books-invoicing')).toContainText('rechnung.le-space.de');
	await page.getByTestId('new-books-cancel').click();
	await expect(page.getByTestId('passkey-error')).toContainText('keine angelegt');
	await expect(page.getByTestId('own-did')).toHaveCount(0);
	expect(await page.evaluate(() => localStorage.getItem('belege.vaults.v1'))).toBeNull();
	expect(await page.evaluate(() => localStorage.getItem('belege.webauthnCredential'))).toBeNull();
});

test('without PRF the books stay shut, with a clear message', async ({ page }) => {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			ctap2Version: 'ctap2_1',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: true,
			hasPrf: false,
			automaticPresenceSimulation: true
		}
	});
	// As addVirtualAuthenticator does: no "Weiter" between the prompts (#429).
	await page.addInitScript(() => {
		/** @type {any} */ (window).__belegeSkipPasskeySteps = true;
	});

	await page.goto('/');
	await acceptConsent(page);
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();

	await expect(page.getByTestId('passkey-error')).toContainText('kein PRF-Geheimnis');
	await expect(page.getByTestId('own-did')).toHaveCount(0);
	const { inventory } = await everythingStoredAsText(page);
	expect(inventory.filter((db) => db.database.includes('belege/'))).toEqual([]);
});
