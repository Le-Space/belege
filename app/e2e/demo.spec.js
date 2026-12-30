// The demo without a passkey (src/lib/demo/): sample books in memory only.
// They can be looked at, matched and exported; nothing of them, and no key, is
// ever in the browser's storage; no other host is asked; no file is taken; and
// leaving ends them, with the way to real books as it was.
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator, takeCeremonies, recordCeremonies } from './webauthn.js';
import { everythingStoredAsText, spellings } from './storage-scan.js';
import { acceptConsent } from './consent.js';

// The sample lies in the month before today's.
const now = new Date();
const before = new Date(now.getFullYear(), now.getMonth() - 1, 15);
const MONTH = `${before.getFullYear()}-${String(before.getMonth() + 1).padStart(2, '0')}`;

/** @param {import('@playwright/test').Page} page */
async function openDemo(page) {
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('demo-open').click();
	await expect(page.getByTestId('demo-banner')).toBeVisible({ timeout: 60_000 });
}

/** @param {import('@playwright/test').Page} page @param {string} name */
const tab = (page, name) => page.getByTestId(`tab-${name}`);

/**
 * What the browser really keeps, read from another tab: the demo's own page
 * answers from memory.
 *
 * @param {import('@playwright/test').BrowserContext} context
 */
async function storedNow(context) {
	const other = await context.newPage();
	await other.goto('/');
	const { inventory, text } = await everythingStoredAsText(other);
	const keys = await other.evaluate(() => Object.keys(localStorage).sort());
	await other.close();
	return { inventory, text, keys };
}

/**
 * Neither a name from the sample books nor a key of theirs, in any spelling.
 *
 * @param {{ secrets: Record<string, string>, names: string[] }} demo
 * @param {string} text
 */
function expectNothingOf(demo, text) {
	for (const name of demo.names) expect(text).not.toContain(name);
	for (const [key, hex] of Object.entries(demo.secrets)) {
		for (const spelling of spellings(hex)) {
			expect(text.includes(spelling), `${key} stored`).toBe(false);
		}
	}
}

test('sample books without a passkey: seen, matched, exported, and nothing kept', async ({
	page,
	context
}) => {
	/** @type {string[]} */
	const elsewhere = [];
	const origin = new URL(test.info().project.use.baseURL ?? 'http://localhost').origin;
	context.on('request', (r) => {
		if (/^(https?|wss?):/.test(r.url()) && new URL(r.url()).origin !== origin)
			elsewhere.push(r.url());
	});
	page.on('websocket', (ws) => elsewhere.push(ws.url()));
	await addVirtualAuthenticator(page);
	await recordCeremonies(page);
	await openDemo(page);

	// No passkey asked, no identity shown, nothing to set up.
	expect(await takeCeremonies(page)).toEqual([]);
	for (const id of ['own-did', 'setup-home', 'setup-start', 'sample-banner', 'upload-open']) {
		await expect(page.getByTestId(id), id).toHaveCount(0);
	}
	await expect(page.getByTestId('home-totals')).toBeVisible();
	const facts = await page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		return {
			secrets: /** @type {Record<string, string>} */ (e2e.secrets()),
			names: /** @type {string[]} */ (
				(await e2e.transactions()).map((/** @type {any} */ t) => t.counterparty).filter(Boolean)
			),
			protocols: /** @type {string[]} */ (e2e.protocols())
		};
	});
	expect(facts.names.length).toBeGreaterThan(5);

	// Seen: payments and receipts.
	await tab(page, 'zahlungen').click();
	await page.getByTestId('filter-all').click();
	await expect(page.getByTestId('transaction').first()).toBeVisible();
	await expect(page.getByTestId('demo-banner')).toBeVisible();
	await tab(page, 'belege').click();
	await expect(page.getByTestId('receipt').first()).toBeVisible();

	// Matched: a question answered is gone, and matching runs again.
	await tab(page, 'home').click();
	await page.getByRole('link', { name: 'Rückfragen beantworten' }).click();
	const questions = page.getByTestId('question');
	await expect(questions).toHaveCount(3);
	const first = questions.first();
	await first.getByTestId('answer-no-receipt').click();
	await first.getByTestId('answer-reason').fill('Beispiel');
	await first.getByRole('button', { name: 'Speichern' }).click();
	await expect(questions).toHaveCount(2);
	// … and a receipt given to a payment by hand.
	await questions
		.filter({ hasText: 'Büromaterial Muster GmbH' })
		.getByTestId('answer-open-tx')
		.click();
	const detail = page.getByTestId('tx-detail');
	await detail
		.getByTestId('tx-choice')
		.filter({ hasText: 'Stromwerk Test AG' })
		.first()
		.getByTestId('tx-choose')
		.click();
	await expect(detail.getByTestId('tx-linked-vendor')).toHaveText('Stromwerk Test AG');
	await detail.getByTestId('tx-detail-close').click();

	await tab(page, 'export').click();
	await page.getByTestId('export-month-select').selectOption(MONTH);
	// No account given yet: the bookings go onto the suspense account, when asked.
	await expect(page.getByTestId('export-download')).toBeDisabled();
	await page.getByTestId('export-with-suspense').check();
	await page.getByTestId('export-ack').check();
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByTestId('export-download').click()
	]);
	expect(download.suggestedFilename()).toMatch(/^BEISPIEL_/);
	const zip = unzipSync(new Uint8Array(await readFile(await download.path())));
	expect(Object.keys(zip).some((name) => name.includes('EXTF_Buchungsstapel'))).toBe(true);

	// Kept while it is open: the consent, and nothing of the demo – not the export's choice either.
	const open = await storedNow(context);
	expect(open.inventory).toEqual([]);
	expect(open.keys).toEqual(['belege.consent']);
	expectNothingOf(facts, open.text);

	// No other host was asked, and the page could not: neither the web nor the bridge here.
	expect(elsewhere).toEqual([]);
	expect(facts.protocols.some((p) => p.includes('circuit'))).toBe(false);
	const bridge = `http://127.0.0.1:${process.env.E2E_BRIDGE_PORT}/health`;
	const refused = await page.evaluate(
		(urls) =>
			Promise.all(
				urls.map((url) =>
					fetch(url, { mode: 'no-cors' }).then(
						() => 'answered',
						() => 'refused'
					)
				)
			),
		['https://example.com/', bridge]
	);
	expect(refused).toEqual(['refused', 'refused']);
	expect(await page.evaluate(() => 'RTCPeerConnection' in window)).toBe(false);

	// Leaving: back at the introduction, and the passkey makes empty books that are kept.
	await page.getByTestId('demo-leave').click();
	await expect(page.getByTestId('visitor-intro')).toBeVisible();
	await expect(page.getByTestId('demo-banner')).toHaveCount(0);
	const left = await storedNow(context);
	expect(left.inventory).toEqual([]);
	expectNothingOf(facts, left.text);

	await page.getByTestId('passkey-create').click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	await expect(page.getByTestId('count-transactions')).toHaveText('0');
	const own = await page.evaluate(() => /** @type {any} */ (window).__belegeE2E.secrets());
	for (const key of Object.values(facts.secrets)) expect(Object.values(own)).not.toContain(key);
	const real = await storedNow(context);
	expect(real.inventory.length).toBeGreaterThan(0);
	expectNothingOf(facts, real.text);
	await page.reload();
	await expect(page.getByTestId('passkey-unlock')).toBeVisible();
	await expect(page.getByTestId('demo-open')).toHaveCount(0);
});

test('the demo takes no file, keeps the setup shut, and a reload ends it', async ({ page }) => {
	await openDemo(page);
	await expect(page.getByTestId('demo-refused')).toHaveCount(0);

	// Dropped on the page, and handed to a file field: neither becomes a receipt.
	await tab(page, 'belege').click();
	await expect(page.getByTestId('receipt').first()).toBeVisible();
	const receipts = await page.getByTestId('receipt').count();
	await page.evaluate(() => {
		const data = new DataTransfer();
		data.items.add(
			new File(['%PDF-1.4 made up'], 'eigener-beleg.pdf', { type: 'application/pdf' })
		);
		for (const type of ['dragenter', 'dragover', 'drop']) {
			document
				.querySelector('main')
				?.dispatchEvent(
					new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data })
				);
		}
	});
	await expect(page.getByTestId('demo-refused')).toBeVisible();
	await tab(page, 'zahlungen').click();
	await page.getByTestId('filter-all').click();
	await page.getByTestId('transaction').first().click();
	await page
		.locator('input[type="file"]')
		.first()
		.setInputFiles({
			name: 'eigener-beleg.pdf',
			mimeType: 'application/pdf',
			buffer: Buffer.from('%PDF-1.4 made up')
		});
	await page.getByTestId('tx-detail-close').click();
	await tab(page, 'belege').click();
	await expect(page.getByTestId('receipt')).toHaveCount(receipts);

	// A link into the settings leads to a page that says what it takes.
	await expect(page.getByTestId('tab-integrationen')).toHaveCount(0);
	await tab(page, 'export').click();
	await page.getByRole('link', { name: 'ändern unter Einstellungen' }).click();
	await expect(page.getByTestId('demo-shut')).toBeVisible();

	await page.reload();
	await expect(page.getByTestId('visitor-intro')).toBeVisible();
	await expect(page.getByTestId('demo-open')).toBeEnabled();
});

test('a demo that does not open offers no passkey on its page, only a reload', async ({ page }) => {
	// The page is the demo's already when this fails: a vault made on it would be lost.
	await page.addInitScript(() => {
		Object.defineProperty(IDBFactory.prototype, 'open', {
			value: IDBFactory.prototype.open,
			writable: false
		});
	});
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('demo-open').click();
	await expect(page.getByTestId('demo-start').getByRole('alert')).toBeVisible();
	await expect(page.getByTestId('passkey-onboarding')).toHaveCount(0);
	await page.getByTestId('demo-reload').click();
	await expect(page.getByTestId('passkey-create')).toBeEnabled();
});

test('in English, at the width of a phone', async ({ browser }) => {
	const context = await browser.newContext({
		locale: 'en-GB',
		viewport: { width: 344, height: 860 }
	});
	const page = await context.newPage();
	await page.goto('/');
	await acceptConsent(page);
	await page.getByRole('button', { name: 'Look around with sample data' }).click();
	await expect(page.getByTestId('demo-banner')).toContainText('Everything here is made up');
	for (const name of ['home', 'zahlungen', 'belege', 'export']) {
		await tab(page, name).click();
		await expect(tab(page, name)).toHaveAttribute('data-active', 'true');
		expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBe(344);
	}
	await context.close();
});
