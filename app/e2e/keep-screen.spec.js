// "Bildschirm wach halten" on a phone: next to the chips at the top, it
// switches the hand's hold of the screen on and off. The browser's wake lock
// is a stand-in that counts what it is asked, as headless Chromium may refuse
// the real one. Not on a desktop: no touch screen, no switch.
import { test, expect, devices } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

// A describe group may not choose the browser: the rest of the phone.
const phone = /** @type {Record<string, unknown>} */ ({ ...devices['Pixel 7'] });
delete phone.defaultBrowserType;

/** @param {import('@playwright/test').Page} page */
async function fakeWakeLock(page) {
	await page.addInitScript(() => {
		const w = /** @type {any} */ (window);
		w.__wake = { requests: 0, released: 0, held: false };
		Object.defineProperty(navigator, 'wakeLock', {
			configurable: true,
			value: {
				request: async () => {
					w.__wake.requests += 1;
					w.__wake.held = true;
					/** @type {(() => void)[]} */
					const listeners = [];
					return {
						addEventListener: (/** @type {string} */ _e, /** @type {() => void} */ l) =>
							listeners.push(l),
						release: async () => {
							w.__wake.released += 1;
							w.__wake.held = false;
							for (const l of listeners) l();
						}
					};
				}
			}
		});
	});
}

/** @param {import('@playwright/test').Page} page */
async function openBooks(page) {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E Wach');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
}

test.describe('on a phone', () => {
	test.use(phone);

	test('the switch is at the top and keeps the screen awake until switched off', async ({
		page
	}) => {
		test.setTimeout(120_000);
		await fakeWakeLock(page);
		await openBooks(page);
		const toggle = page.getByTestId('keep-screen');
		await expect(toggle).toBeVisible();
		await expect(toggle).toHaveAttribute('aria-pressed', 'false');
		await expect(toggle).toHaveText('Bildschirm wach halten');
		// In view without scrolling, beside the other chips.
		await expect(toggle).toBeInViewport();

		// Opening the books held the screen for a moment by itself; that is over.
		const before = await page.evaluate(() => ({ .../** @type {any} */ (window).__wake }));
		expect(before.held).toBe(false);
		await toggle.click();
		await expect(toggle).toHaveAttribute('aria-pressed', 'true');
		await expect(toggle).toHaveAttribute('data-held', 'true');
		await expect(toggle).toHaveText('Bildschirm bleibt wach');
		await expect(page.getByTestId('keep-screen-said')).toContainText('im Vordergrund');
		expect(await page.evaluate(() => /** @type {any} */ (window).__wake)).toMatchObject({
			requests: before.requests + 1,
			held: true
		});

		await toggle.click();
		await expect(toggle).toHaveAttribute('aria-pressed', 'false');
		await expect(toggle).toHaveAttribute('data-held', 'false');
		await expect(page.getByTestId('keep-screen-said')).toHaveCount(0);
		expect(await page.evaluate(() => /** @type {any} */ (window).__wake)).toMatchObject({
			released: before.released + 1,
			held: false
		});
	});
});

test('no switch on a desktop', async ({ page }) => {
	test.setTimeout(120_000);
	await fakeWakeLock(page);
	await openBooks(page);
	await expect(page.getByTestId('keep-screen')).toHaveCount(0);
});
