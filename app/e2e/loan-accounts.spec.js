// The ledger accounts of a loan to the company (#1258): proposed in
// Einstellungen → Buchhaltung, booked only once saved; then a loan booking is
// proposed against the loan account. Made-up names and amounts only.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';
import { openSettings } from './settings.js';

/** @param {import('@playwright/test').Page} page @param {string} name */
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name });

test('loan accounts: a proposal until saved, then the loan booking’s account', async ({ page }) => {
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
			purpose: 'Gesellschafterdarlehen Tranche 1',
			amountCents: 150000,
			currency: 'EUR'
		});
	});

	const open = async () => {
		await tab(page, 'Zahlungen').click();
		await page.getByTestId('filter-all').click();
		await page.getByTestId('transaction-month').filter({ hasText: 'März 2026' }).click();
		await page.getByTestId('transaction').filter({ hasText: 'Tranche 1' }).click();
	};
	const detail = page.getByTestId('tx-detail');

	// Nothing saved: the loan booking has no account proposed.
	await open();
	await expect(detail.getByTestId('tx-booking-account')).toHaveValue('');
	await detail.getByTestId('tx-detail-close').click();

	// The proposals of SKR 03, held back until taken over.
	await openSettings(page, 'buchhaltung');
	const group = page.getByTestId('loan-accounts');
	await expect(group).toHaveAttribute('data-saved', 'no');
	await expect(group.getByTestId('loan-accounts-loan')).toHaveValue('0730');
	await expect(group.getByTestId('loan-accounts-interest')).toHaveValue('2114');
	await expect(group.getByTestId('loan-accounts-accrued')).toHaveValue('1665');
	await expect(group.getByTestId('loan-accounts-proposal')).toHaveCount(3);

	// A wrong number is refused; the loan account alone can be saved.
	await group.getByTestId('loan-accounts-interest').fill('21');
	await group.getByTestId('loan-accounts-confirm').click();
	await expect(group.getByTestId('loan-accounts-invalid')).toBeVisible();
	await group.getByTestId('loan-accounts-interest').fill('');
	await group.getByTestId('loan-accounts-accrued').fill('');
	await group.getByTestId('loan-accounts-confirm').click();
	await expect(group.getByTestId('loan-accounts-done')).toBeVisible();
	await expect(group).toHaveAttribute('data-saved', 'yes');
	await expect(group.getByTestId('loan-accounts-state')).toContainText('Zinskonten fehlen');

	// The page's own save leaves the group as it was saved.
	await page.getByTestId('matching-save').click();
	await expect(page.getByTestId('matching-saved')).toBeVisible();
	await tab(page, 'Zahlungen').click();
	await openSettings(page, 'buchhaltung');
	await expect(page.getByTestId('loan-accounts')).toHaveAttribute('data-saved', 'yes');
	await expect(page.getByTestId('loan-accounts-loan')).toHaveValue('0730');

	// Now the loan booking is proposed against the loan account.
	await open();
	await expect(detail.getByTestId('tx-booking-account')).toHaveValue('0730');
	await expect(detail.getByTestId('tx-booking-source')).toContainText('Darlehenskonto');
});
