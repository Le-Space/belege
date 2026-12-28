// A loan from before the books: the lender's opening balance, typed under
// "Darlehensgeber bearbeiten". It is the balance before the year, bears
// interest from the first day, and is taken away again. Made-up names and
// amounts only.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

/** @param {import('@playwright/test').Page} page @param {string} name */
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name });

test('a lender’s opening balance counts in the balance and the interest', async ({ page }) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	await page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		const add = (/** @type {Record<string, any>} */ tx) =>
			e2e.addTransaction({ currency: 'EUR', counterparty: 'Erika Mustermann', ...tx });
		await add({ bookedOn: '2026-03-10', purpose: 'Darlehen Tranche 2', amountCents: 50000 });
		await add({ bookedOn: '2026-09-20', purpose: 'Rückzahlung Darlehen', amountCents: -20000 });
	});

	await tab(page, 'Zahlungen').click();
	await page.getByTestId('payments-loans').click();
	await page.getByTestId('loan-lender-new').fill('Erika Mustermann');
	await page.getByTestId('loan-lender-add').click();
	const account = page.getByTestId('loan-account');
	// 3 % for every loan, in the settings.
	await account.getByRole('link', { name: 'Zum Standardzinssatz' }).click();
	await page.getByTestId('loan-default-rate').fill('3');
	await page.getByTestId('loan-default-rate-save').click();
	await expect(page.getByTestId('loan-default-rate-state')).toContainText('Standard: 3');
	await tab(page, 'Zahlungen').click();
	await page.getByTestId('payments-loans').click();
	// As the bookings say: nothing before the year.
	await expect(account.getByTestId('loan-opening')).toHaveText('0,00 EUR');
	await expect(account.getByTestId('loan-closing')).toHaveText('300,00 EUR');
	await expect(account.getByTestId('loan-carried')).toHaveCount(0);

	// An amount without its day and source is refused.
	await account.getByTestId('loan-lender-edit').click();
	await account.getByTestId('loan-lender-opening-amount').fill('1.000,00');
	await account.getByTestId('loan-lender-save').click();
	await expect(page.getByTestId('loans-error')).toContainText('Anfangsbestand');

	await account.getByTestId('loan-lender-opening-date').fill('2025-12-31');
	await account
		.getByTestId('loan-lender-opening-source')
		.fill('Saldo laut Jahresabschluss des Vorjahrs');
	await account.getByTestId('loan-lender-save').click();
	await expect(account.getByTestId('loan-opening')).toHaveText('1.000,00 EUR');
	await expect(account.getByTestId('loan-closing')).toHaveText('1.300,00 EUR');
	await expect(account.getByTestId('loan-row-balance')).toHaveText([
		'1.500,00 EUR',
		'1.300,00 EUR'
	]);
	await expect(account.getByTestId('loan-carried')).toContainText(
		'Saldo laut Jahresabschluss des Vorjahrs'
	);
	await expect(account.getByTestId('loan-carried')).toContainText('keine Buchung im DATEV-Export');
	// 1.000,00 × 3 % × 69/365, 1.500,00 × 3 % × 194/365, 1.300,00 × 3 % × 102/365
	await expect(account.getByTestId('loan-interest-line-amount')).toHaveText([
		'5,67 EUR',
		'23,92 EUR',
		'10,90 EUR'
	]);
	await expect(account.getByTestId('loan-interest-sum')).toHaveText('40,49 EUR');

	// The form shows what was saved; emptied, the account is as before.
	await account.getByTestId('loan-lender-edit').click();
	await expect(account.getByTestId('loan-lender-opening-amount')).toHaveValue('1000,00');
	await expect(account.getByTestId('loan-lender-opening-date')).toHaveValue('2025-12-31');
	await account.getByTestId('loan-lender-opening-amount').fill('');
	await account.getByTestId('loan-lender-opening-date').fill('');
	await account.getByTestId('loan-lender-opening-source').fill('');
	await account.getByTestId('loan-lender-save').click();
	await expect(account.getByTestId('loan-opening')).toHaveText('0,00 EUR');
	await expect(account.getByTestId('loan-closing')).toHaveText('300,00 EUR');
	await expect(page.getByTestId('loans-error')).toHaveCount(0);
});
