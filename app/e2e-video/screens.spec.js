// The install dialog's screenshots (issue #1061), and the README's: a passkey
// makes the books, "Look around first" fills them with the made-up sample
// data (lib/sample/sample.js), and every screen lib/web-manifest.js names is
// photographed at its form factor's size into static/screenshots/. The sample
// banner stays in the picture: it says what the data is.
//
//   pnpm screens            # both languages (playwright.screens.config.js)
//
// optipng, where it is on the PATH, makes the files smaller afterwards.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';

import { addVirtualAuthenticator } from '../e2e/webauthn.js';
import { acceptConsent } from '../e2e/consent.js';
import de from '../src/lib/i18n/de.js';
import en from '../src/lib/i18n/en.js';
import { SCREENSHOTS, SCREENSHOT_SIZES, screenshotFile } from '../src/lib/web-manifest.js';

const CATALOGUES = /** @type {const} */ ({ de, en });
/** The sample's node operator, paid in ETH (lib/sample/sample.js). */
const SAMPLE_NODE = { de: 'Nodebetrieb Beispiel', en: 'Sample Node Operations' };
const STATIC = fileURLToPath(new URL('../static/', import.meta.url));

test('the install dialog’s screenshots, from the sample books', async ({ page }, testInfo) => {
	const lang = /** @type {'de' | 'en'} */ (testInfo.project.name);
	await page.setViewportSize(SCREENSHOT_SIZES.wide);
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('Laptop');
	await page.getByRole('button', { name: CATALOGUES[lang].onboarding.create, exact: true }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	await page.getByTestId('setup-start-ack').check();
	await page.getByTestId('setup-start-look').click();
	await expect(page.getByTestId('sample-banner')).toBeVisible({ timeout: 60_000 });
	await expect(page.getByTestId('coverage-percent')).toBeVisible({ timeout: 60_000 });
	// The reminders a new person sees first stand in front of what the pictures
	// are about: put aside, as a person would. The sample banner stays.
	await page.getByTestId('words-offer-later').click();
	await page.getByTestId('cloud-banner-ok').click();
	await expect(page.getByTestId('cloud-banner-ok')).toHaveCount(0);

	/** Inside the app: a reload would ask for the passkey again. @param {string} path */
	const go = async (path) => {
		await page.evaluate((href) => {
			const a = document.createElement('a');
			a.href = href;
			document.body.append(a);
			a.click();
			a.remove();
		}, path);
		await page.waitForURL((url) => url.pathname === path);
	};

	/**
	 * Scroll a part of the page to the window's top (with a little above it),
	 * or to its bottom (above the tab bar).
	 * @param {import('@playwright/test').Locator} part
	 * @param {'top' | 'bottom'} edge
	 */
	const scrollTo = async (part, edge) => {
		await expect(part).toBeVisible();
		await part.evaluate((el, edge) => {
			const box = el.getBoundingClientRect();
			const y =
				edge === 'top'
					? box.top + window.scrollY - 24
					: box.bottom + window.scrollY - window.innerHeight + 96;
			window.scrollTo({ top: Math.max(0, y), behavior: 'instant' });
		}, edge);
	};

	/** @type {Record<string, (form: 'narrow' | 'wide') => Promise<void>>} */
	const screens = {
		// What is open (the questions) and how much has a receipt, below it.
		home: async () => {
			await go('/');
			await expect(page.getByTestId('coverage-percent')).toBeVisible();
			await scrollTo(page.getByTestId('agent-card'), 'top');
		},
		// A phone: the month's bookings down to one that has its receipt. A
		// desktop: that booking open, with its receipt beside it.
		payments: async (form) => {
			await go('/zahlungen');
			await page.getByTestId('filter-all').click();
			const matched = page
				.getByTestId('transaction')
				.filter({ has: page.locator('[data-testid="coverage-badge"][data-kind="receipt"]') })
				.first();
			if (form === 'narrow') return scrollTo(matched, 'bottom');
			await matched.click();
			await expect(page.getByTestId('tx-detail-amount')).toBeVisible();
		},
		// The payment to the node operator: a quantity of ETH, its euros, and
		// the day's rate with its source in the details.
		crypto: async () => {
			await go('/zahlungen');
			await page.getByTestId('filter-all').click();
			await page.getByTestId('transaction').filter({ hasText: SAMPLE_NODE[lang] }).first().click();
			await page.getByTestId('tx-details-toggle').first().click();
			await expect(page.getByTestId('tx-detail-valuation')).toBeVisible();
		},
		export: async () => {
			await go('/export');
			await expect(page.getByTestId('export-month-select')).toBeVisible();
		}
	};

	for (const shot of SCREENSHOTS) {
		await page.setViewportSize(SCREENSHOT_SIZES[shot.form]);
		await page.mouse.move(0, 0);
		await screens[shot.name](shot.form);
		// Fonts, the layout after the resize, and no animation half-way.
		await page.evaluate(() => document.fonts.ready);
		await page.waitForTimeout(600);
		const path = `${STATIC}${screenshotFile(shot, lang)}`;
		await page.screenshot({ path, animations: 'disabled', caret: 'hide' });
		try {
			execFileSync('optipng', ['-quiet', '-o2', '-strip', 'all', path]);
		} catch {
			// No optipng here: the file as Playwright wrote it.
		}
		await page.keyboard.press('Escape');
	}
});
