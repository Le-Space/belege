// New receipts of another year than the one shown: in January, December's mail
// or Eigenbeleg belongs to the year before. Belege says so and shows that year
// on a click. The browser's clock is fixed in January; all data is made up.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

test('new receipts of last year: Belege names them and shows their year', async ({ page }) => {
	await page.clock.install({ time: new Date('2027-01-08T10:00:00Z') });
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	/** @param {string} vendor @param {string} documentDate */
	const addReceipt = (vendor, documentDate) =>
		page.evaluate(
			([vendor, documentDate]) =>
				/** @type {any} */ (window).__belegeE2E.addReceipt({
					source: 'upload',
					status: 'ausgelesen',
					fileName: `${vendor}.pdf`,
					vendor,
					amountCents: 1000,
					currency: 'EUR',
					documentDate
				}),
			[vendor, documentDate]
		);
	// The new year's first payment: the pages show 2027.
	await page.evaluate(() =>
		/** @type {any} */ (window).__belegeE2E.addTransaction({
			bookedOn: '2027-01-05',
			counterparty: 'Stromwerk Test AG',
			purpose: 'Abschlag',
			amountCents: -1234
		})
	);
	await addReceipt('Januar Beispiel GmbH', '2027-01-04');
	await page.getByRole('navigation').getByRole('link', { name: 'Belege' }).click();
	const rows = page.getByTestId('receipt');
	const hint = page.getByTestId('receipts-elsewhere');
	await expect(page.getByTestId('year-switch')).toHaveValue('2027');
	await expect(rows).toHaveCount(1);
	await expect(hint).toHaveCount(0);

	await addReceipt('Dezember Beispiel AG', '2026-12-30');
	await addReceipt('Silvester Beispiel KG', '2026-12-31');
	await expect(hint).toContainText('Neue Belege in 2026: 2');
	await expect(rows).toHaveCount(1);

	// A search that would hide them is cleared as well.
	await page.getByTestId('receipt-search').fill('Januar');
	await hint.getByTestId('receipts-elsewhere-show').click();
	await expect(page.getByTestId('year-switch')).toHaveValue('2026');
	await expect(rows).toHaveCount(2);
	await expect(page.getByTestId('receipt-search')).toHaveValue('');
	// Now the one of 2027 is the one out of sight.
	await expect(hint).toHaveCount(1);
	await expect(hint).toContainText('Neue Belege in 2027: 1');
});
