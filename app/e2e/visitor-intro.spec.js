// The introduction on the unlock screen: a browser without books learns what
// Belege is before it is asked for a passkey, on a phone and on a desktop, in
// both languages. Whoever has books here sees the unlock button first, as ever.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

const LANGUAGES = [
	{
		locale: 'de-DE',
		title: 'Zahlungen und Belege, fertig für die Buchhaltung',
		start: 'Loslegen',
		create: 'Passkey anlegen',
		product: 'https://www.belege.le-space.de/de/',
		picture: /\/screenshots\/payments-wide-de\.png$/
	},
	{
		locale: 'en-GB',
		title: 'Payments and receipts, ready for your bookkeeping',
		start: 'Get started',
		create: 'Create passkey',
		product: 'https://www.belege.le-space.de/',
		picture: /\/screenshots\/payments-wide-en\.png$/
	}
];
const SCREENS = {
	phone: { width: 390, height: 844 },
	folded: { width: 344, height: 860 },
	desktop: { width: 1280, height: 800 }
};

for (const words of LANGUAGES) {
	test.describe(words.locale, () => {
		test.use({ locale: words.locale });

		test('a first visit reads what Belege is, beside the passkey', async ({ page }) => {
			/** @type {string[]} */
			const elsewhere = [];
			page.on('request', (r) => {
				if (!/^(localhost|127\.0\.0\.1)$/.test(new URL(r.url()).hostname)) elsewhere.push(r.url());
			});
			await page.goto('/');
			// The consent screen stays first, and in front.
			await acceptConsent(page);

			const intro = page.getByTestId('visitor-intro');
			await expect(intro.getByRole('heading', { level: 1 })).toHaveText(words.title);
			await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
			await expect(intro.getByTestId('visitor-fact')).toHaveCount(4);
			await expect(intro).toContainText('DATEV');
			const link = intro.getByTestId('visitor-product-page');
			await expect(link).toHaveAttribute('href', words.product);
			await expect(link).toHaveAttribute('target', '_blank');
			await expect(link).toHaveAttribute('rel', 'noopener noreferrer');

			const card = page.getByTestId('passkey-onboarding');
			await expect(card.getByRole('heading', { name: words.start })).toBeVisible();
			await expect(card.getByTestId('passkey-unlock')).toHaveCount(0);
			const create = card.getByRole('button', { name: words.create });
			const image = page.getByTestId('visitor-picture').getByRole('img');

			for (const [name, size] of Object.entries(SCREENS)) {
				await page.setViewportSize(size);
				const wide = await page.evaluate(() => document.documentElement.scrollWidth);
				expect(wide, name).toBeLessThanOrEqual(size.width);
				const [i, c] = [await intro.boundingBox(), await card.boundingBox()];
				if (!i || !c) throw new Error(`${name}: the intro or the passkey is not on the page`);
				if (name === 'desktop') {
					// Side by side, the passkey in view without scrolling.
					expect(c.x).toBeGreaterThanOrEqual(i.x + i.width);
					await expect(create).toBeInViewport({ ratio: 1 });
				} else {
					expect(c.y, name).toBeGreaterThanOrEqual(i.y + i.height);
				}
				// The picture last on a phone, and really loaded.
				await image.scrollIntoViewIfNeeded();
				await expect(image).toHaveAttribute('src', words.picture);
				await expect
					.poll(() => image.evaluate((el) => /** @type {HTMLImageElement} */ (el).naturalWidth))
					.toBe(1280);
				await page.evaluate(() => scrollTo(0, 0));
			}

			// Reading it keeps nothing but the consent, and asks nobody else.
			expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(['belege.consent']);
			expect(elsewhere).toEqual([]);
		});
	});
}

test('on a phone the books open at the top, not where the passkey button was', async ({ page }) => {
	await page.setViewportSize(SCREENS.phone);
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-create').scrollIntoViewIfNeeded();
	expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
	await page.getByTestId('passkey-create').click();
	await expect(page.getByTestId('own-did')).toBeInViewport();
	expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('with books in this browser the unlock button comes first, and no introduction', async ({
	page
}) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await expect(page.getByTestId('visitor-intro')).toBeVisible();
	await page.getByTestId('passkey-label').fill('E2E Besuch');
	await page.getByTestId('passkey-create').click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	await page.reload();
	const card = page.getByTestId('passkey-onboarding');
	await expect(card.getByRole('heading', { level: 1 })).toHaveText('Deine Bücher aufschließen');
	await expect(card.getByRole('button').first()).toHaveAttribute('data-testid', 'passkey-unlock');
	await expect(page.getByTestId('visitor-intro')).toHaveCount(0);
	await expect(page.getByTestId('visitor-picture')).toHaveCount(0);

	// Not for a moment while the books open, either: every node that is added is looked at.
	await page.evaluate(() => {
		const seen = /** @type {any} */ (window);
		seen.introSeen = false;
		new MutationObserver(() => {
			if (document.querySelector('[data-testid="visitor-intro"]')) seen.introSeen = true;
		}).observe(document.body, { childList: true, subtree: true });
	});
	await page.getByTestId('passkey-unlock').click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	expect(await page.evaluate(() => /** @type {any} */ (window).introSeen)).toBe(false);
});
