// A date typed right after the page opened is kept: the daily balances and
// the holdings read their settings first and then set a date of their own,
// which must not replace what a person has typed by then.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

for (const { name, field, link, typed, read } of [
	{
		name: 'Tagessalden',
		field: 'daily-date-input',
		link: 'payments-export-daily',
		typed: '2025-02-15',
		read: 'daily-day-end'
	},
	{
		name: 'Krypto-Bestände',
		field: 'holdings-date-input',
		link: 'payments-export-holdings',
		typed: '2025-06-30',
		read: 'holdings-cutoff'
	}
]) {
	test(`${name}: a date typed as soon as the field is there stays`, async ({ page }) => {
		await addVirtualAuthenticator(page);
		await page.goto('/');
		await acceptConsent(page);
		await page.getByTestId('passkey-label').fill('E2E');
		await page.getByRole('button', { name: 'Passkey anlegen' }).click();
		await expect(page.getByTestId('own-did')).toBeVisible();
		await page.evaluate(() =>
			/** @type {any} */ (window).__belegeE2E.addAccount({
				source: 'filecoin',
				sourceAccountId: 'f1madeupwallet:FIL',
				ibanLast4: '',
				name: 'Wallet A',
				currency: 'EUR',
				kind: 'wallet',
				asset: 'FIL',
				decimals: 18
			})
		);
		// Typed in the moment the field is in the page, before anything is read from the books.
		await page.evaluate(
			({ field, typed }) => {
				const seen = new MutationObserver(() => {
					const input = /** @type {HTMLInputElement | null} */ (
						document.querySelector(`[data-testid="${field}"]`)
					);
					if (!input) return;
					seen.disconnect();
					input.value = typed;
					input.dispatchEvent(new Event('input', { bubbles: true }));
					input.dispatchEvent(new Event('change', { bubbles: true }));
					document.body.dataset.typed = 'yes';
				});
				seen.observe(document.body, { childList: true, subtree: true });
			},
			{ field, typed }
		);
		await page.getByTestId('tab-zahlungen').click();
		await page.getByTestId('payments-export').click();
		await page.getByTestId(link).click();
		await expect(page.locator('body')).toHaveAttribute('data-typed', 'yes');
		// Shown once the page has read its settings: for the day typed, not one of its own.
		const [y, m, d] = typed.split('-');
		await expect(page.getByTestId(read)).toContainText(`${d}.${m}.${y}`);
		await expect(page.getByTestId(field)).toHaveValue(typed);
	});
}
