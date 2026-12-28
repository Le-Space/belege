// A lender who is also on the employees list: a transfer to her is taken for
// a wage, and the person says it pays her loan back (#1258). The person's
// word wins over the recognition, and the detail shows it at once. Made-up
// names and amounts only.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';
import { openSettings } from './settings.js';

/** @param {import('@playwright/test').Page} page @param {string} name */
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name });

test('a payment taken for a wage, marked as the repayment of a loan', async ({ page }) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	await page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		await e2e.addTransaction({
			bookedOn: '2026-03-10',
			counterparty: 'Erika Mustermann',
			purpose: 'wie besprochen',
			amountCents: 150000,
			currency: 'EUR'
		});
		await e2e.addTransaction({
			bookedOn: '2026-03-20',
			counterparty: 'Erika Mustermann',
			purpose: 'Ueberweisung Maerz',
			amountCents: -100000,
			currency: 'EUR'
		});
	});

	await openSettings(page, 'firma');
	await page.getByTestId('employees').fill('Erika Mustermann');
	await page.getByTestId('matching-save').click();
	await expect(page.getByTestId('matching-saved')).toBeVisible();

	await tab(page, 'Zahlungen').click();
	await page.getByTestId('filter-all').click();
	await page.getByTestId('transaction-month').filter({ hasText: 'März 2026' }).click();
	const row = (/** @type {string} */ text) =>
		page.getByTestId('transaction').filter({ hasText: text });
	const detail = page.getByTestId('tx-detail');
	const close = () => detail.getByTestId('tx-detail-close').click();

	// The lender, set up by marking the money that came in.
	await row('wie besprochen').click();
	await detail.getByTestId('loan-mark-open').click();
	// Without a name the button is off, and a sentence says why.
	await detail.getByTestId('loan-mark-name').fill('');
	await expect(detail.getByTestId('loan-mark-save')).toBeDisabled();
	await expect(detail.getByTestId('loan-mark-missing')).toContainText('Namen des Darlehensgebers');
	await detail.getByTestId('loan-mark-name').fill('Erika Mustermann');
	await expect(detail.getByTestId('loan-mark-missing')).toHaveCount(0);
	await detail.getByTestId('loan-mark-save').click();
	await expect(detail.getByTestId('loan-marked')).toBeVisible();
	await close();

	// The transfer to her: a wage, by the employees list.
	await row('Ueberweisung Maerz').click();
	await expect(detail).toContainText('Lohnzahlung');
	await detail.getByTestId('loan-mark-open').click();
	await expect(detail.getByTestId('loan-mark-lender')).toContainText('Erika Mustermann');
	await detail.getByTestId('loan-mark-what').selectOption('repayment');
	// The button is ready: the mark before it does not hold it back.
	await expect(detail.getByTestId('loan-mark-save')).toBeEnabled();
	await detail.getByTestId('loan-mark-save').click();
	await expect(detail.getByTestId('loan-marked')).toContainText(
		'Darlehen von Erika Mustermann: Rückzahlung'
	);
	await expect(detail.getByTestId('loan-mark-error')).toHaveCount(0);
	await expect(detail).not.toContainText('Lohnzahlung');
	await close();
	await expect(row('Ueberweisung Maerz').getByTestId('coverage-badge')).toHaveText('Darlehen');
});
