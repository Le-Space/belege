// A part of the app that does not arrive. The unlock fetches chunks
// it has not needed before (node.js, the vault, sync); on a bad connection
// one such fetch fails. The app tries again instead of failing the passkey
// flow; a chunk a new version replaced reloads the page once, and a second
// time it says so in plain words instead of reloading in a loop.
//
// The service worker is blocked: a first visit has none, and with one the
// chunks would come from its cache, past the routes below.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

test.use({ serviceWorkers: 'block' });

const CHUNK = /\/_app\/immutable\/(chunks|nodes)\/[^/]+\.js(\?.*)?$/;

/** Passkey made, books open, then a reload: the unlock screen, chunks of the unlock not yet fetched. @param {import('@playwright/test').Page} page */
async function toUnlockScreen(page) {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	await page.reload();
	await expect(page.getByTestId('passkey-unlock')).toBeVisible();
}

/**
 * The page's document loads from here on (a reload is one; a same-document
 * navigation, like the layout tidying the address, is none).
 *
 * @param {import('@playwright/test').Page} page
 */
function documentLoads(page) {
	/** @type {string[]} */
	const loads = [];
	page.on('request', (request) => {
		if (request.isNavigationRequest() && request.frame() === page.mainFrame())
			loads.push(request.url());
	});
	return loads;
}

/** The file the build made of one of the app's modules (the client build's manifest). @param {string} source */
function chunkOf(source) {
	const manifest = JSON.parse(
		readFileSync(
			new URL('../.svelte-kit/output/client/.vite/manifest.json', import.meta.url),
			'utf8'
		)
	);
	return `/${manifest[source].file}`;
}

test('a chunk that fails once on the way does not break the unlock', async ({ page }) => {
	// The vault's index on Aleph: imported by the unlock, a chunk of its own.
	const chunk = chunkOf('src/lib/backup/vault-index.js');
	await toUnlockScreen(page);

	/** @type {string[]} */
	const asked = [];
	await page.route(CHUNK, async (route) => {
		const url = new URL(route.request().url());
		if (url.pathname !== chunk) return route.continue();
		asked.push(url.search);
		return asked.length === 1 ? route.abort('connectionreset') : route.continue();
	});
	const navigations = documentLoads(page);

	await page.getByTestId('passkey-unlock').click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	await expect(page.getByTestId('passkey-error')).toHaveCount(0);
	// Failed once, then fetched again under a new URL (the browser would not
	// fetch the old one again); not by a reload.
	expect(asked).toEqual(['', '?retry=1']);
	expect(navigations).toEqual([]);
	expect(await page.evaluate(() => sessionStorage.getItem('belege.chunk-reload'))).toBeNull();
});

test('a chunk a new version replaced reloads the page once, then says so', async ({ page }) => {
	await toUnlockScreen(page);
	const version = await page.evaluate(async () => {
		const r = await fetch('/_app/version.json', { cache: 'no-store' });
		return /** @type {{ version: string }} */ (await r.json()).version;
	});

	// A new deploy: the version moved on, and a chunk the unlock asks for is
	// gone from the server – each time it is asked for.
	const chunk = chunkOf('src/lib/backup/vault-index.js');
	await page.route('**/_app/version.json', (route) =>
		route.fulfill({ json: { version: `${version}-next` } })
	);
	let goneAsked = 0;
	await page.route(CHUNK, async (route) => {
		if (new URL(route.request().url()).pathname !== chunk) return route.continue();
		goneAsked += 1;
		return route.fulfill({ status: 404, body: 'Not Found' });
	});
	const navigations = documentLoads(page);

	await page.getByTestId('passkey-unlock').click();
	// One reload; the unlock screen again, with a note holding only the version.
	await expect.poll(() => navigations.length, { timeout: 30_000 }).toBe(1);
	await expect(page.getByTestId('passkey-unlock')).toBeVisible();
	expect(await page.evaluate(() => sessionStorage.getItem('belege.chunk-reload'))).toBe(version);
	// Vite's own signal (vite:preloadError) found the new version at the first failure.
	expect(goneAsked).toBeGreaterThanOrEqual(1);

	// Still gone after the reload (the server still serves this version's page):
	// no second reload, the words instead.
	await page.getByTestId('passkey-unlock').click();
	await expect(page.getByTestId('passkey-error')).toContainText('Lade die Seite neu', {
		timeout: 30_000
	});
	expect(navigations).toHaveLength(1);
	await expect(page.getByTestId('own-did')).toHaveCount(0);
});
