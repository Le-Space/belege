// Where a rate entered by hand comes from: required with a new rate, added
// later to one that lacks it, named by the export's check list. Made-up data.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

/** @param {import('@playwright/test').Page} page @param {string} name */
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name });

/** Books with these bookings, each 2 ABC received. @param {import('@playwright/test').Page} page @param {Record<string, any>[]} bookings */
async function books(page, bookings) {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	await page.evaluate(async (list) => {
		for (const b of list) {
			await /** @type {any} */ (window).__belegeE2E.addTransaction({
				bookedOn: '2026-07-02',
				source: 'ethereum',
				movement: 'transfer',
				purpose: 'Empfangen · Tx 0xcdcdcdcd…cdcd',
				currency: 'EUR',
				asset: 'ABC',
				quantity: '2000000000000000000',
				decimals: 18,
				...b
			});
		}
	}, bookings);
	await tab(page, 'Zahlungen').click();
	await page.getByTestId('filter-all').click();
}

const byHand = { rate: '6.17', currency: 'EUR', source: 'manual', at: '2026-07-05T08:00:00.000Z' };

test('a new rate by hand needs its origin, and the payment then shows it', async ({ page }) => {
	await books(page, [
		{
			counterparty: 'Beispiel Token-Projekt',
			amountCents: 0,
			valuation: null,
			rateMissing: { reason: 'no rate found' }
		}
	]);
	await page.getByTestId('transaction').filter({ hasText: 'Beispiel Token-Projekt' }).click();
	const detail = page.getByTestId('tx-detail');
	const save = detail.getByTestId('tx-rate-save');

	// A rate of 0 is no exception.
	await detail.getByTestId('tx-rate-input').fill('0');
	await expect(save).toBeDisabled();
	await detail.getByTestId('rate-origin-from').selectOption('exchange');
	await expect(save).toBeDisabled();
	await detail.getByTestId('rate-origin-note').fill('Musterbörse, ABC/EUR');
	await expect(save).toBeEnabled();

	// Only an https link is taken; what was typed stays.
	await detail.getByTestId('tx-rate-input').fill('6,17');
	await detail.getByTestId('rate-origin-link').fill('javascript:alert(1)');
	await save.click();
	await expect(detail.getByTestId('tx-detail-error')).toContainText('https://');
	await expect(detail.getByTestId('tx-rate-input')).toHaveValue('6,17');
	await detail.getByTestId('rate-origin-link').fill('https://example.com/abc');
	await detail.getByTestId('rate-origin-kind').selectOption('close');
	await save.click();

	await expect(detail.getByTestId('tx-rate-origin')).toContainText(
		'Kurs von Hand: Börse: Musterbörse, ABC/EUR · Tagesschluss'
	);
	await expect(detail).toContainText(/12,34\sEUR/);
	const link = detail.getByTestId('tx-rate-origin-link');
	await expect(link).toHaveAttribute('href', 'https://example.com/abc');
	await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
	await detail.getByTestId('tx-detail-close').click();

	await expect(page.getByTestId('filter-rate-origin')).toHaveCount(0);
	await tab(page, 'Home').click();
	await page.getByTestId('home-verlauf').click();
	await expect(page.getByRole('main')).toContainText('Börse: Musterbörse, ABC/EUR · Tagesschluss');
});

test('a rate from before: listed, named by the export, its origin added without the rate', async ({
	page
}) => {
	await books(page, [
		{ counterparty: 'Wolkenfabrik Hosting GmbH', amountCents: 1234, valuation: byHand },
		{
			counterparty: 'Stromwerk Test AG',
			amountCents: 1234,
			// As a changed or broken device could write it: text only, and no link.
			valuation: {
				...byHand,
				origin: { from: 'other', note: '<img src=x onerror=alert(1)>', link: 'javascript:alert(1)' }
			}
		}
	]);
	const rows = page.getByTestId('transaction');
	const detail = page.getByTestId('tx-detail');

	await rows.filter({ hasText: 'Stromwerk Test AG' }).click();
	await expect(detail.getByTestId('tx-rate-origin')).toContainText('<img src=x onerror=alert(1)>');
	await expect(detail.getByTestId('tx-rate-origin').locator('img, a')).toHaveCount(0);
	await detail.getByTestId('tx-detail-close').click();

	// The export names the one that lacks it, as a hint.
	await tab(page, 'Export').click();
	await page.getByTestId('export-month-select').selectOption('2026-07');
	const check = page.locator('[data-testid="export-check"][data-check="rate-origin"]');
	await expect(check).toHaveAttribute('data-state', 'warning');
	await expect(check.getByTestId('export-check-text')).toContainText('1 Krypto-Buchungen');
	await expect(check).toContainText('Wolkenfabrik Hosting GmbH');

	await tab(page, 'Zahlungen').click();
	const filter = page.getByTestId('filter-rate-origin');
	await expect(filter).toContainText('(1)');
	await filter.click();
	await expect(rows).toHaveCount(1);
	await rows.click();
	await expect(detail.getByTestId('tx-rate-origin-missing')).toBeVisible();
	await detail.getByTestId('tx-rate-origin-edit').click();
	// Only the origin is asked, not the rate.
	await expect(detail.getByTestId('tx-rate-input')).toHaveCount(0);
	await detail.getByTestId('rate-origin-from').selectOption('contract');
	await detail.getByTestId('rate-origin-note').fill('Beispielvertrag');
	await detail.getByTestId('tx-rate-origin-save').click();
	await expect(detail.getByTestId('tx-rate-origin')).toContainText(
		'Vertrag oder frühere Buchhaltung: Beispielvertrag'
	);
	await expect(detail).toContainText(/12,34\sEUR/);
	await detail.getByTestId('tx-detail-close').click();
	await expect(filter).toContainText('(0)');
	await page.getByTestId('filter-all').click();
	await expect(filter).toHaveCount(0);
});
