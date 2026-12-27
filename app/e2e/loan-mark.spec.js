// A loan to the company (#1258): a booking is marked as a lender's loan in its
// detail, the lender set up there by name; afterwards a repayment to that
// lender is recognised by its purpose. Made-up names and amounts only.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

/** @param {import('@playwright/test').Page} page @param {string} name */
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name });

test('a loan: marked by hand with a new lender, its repayment recognised', async ({ page }) => {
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
			counterparty: 'Mustermann, Erika',
			purpose: 'Rückzahlung Teil 1',
			amountCents: -100000,
			currency: 'EUR'
		});
	});

	await tab(page, 'Zahlungen').click();
	await page.getByTestId('filter-all').click();
	await page.getByTestId('transaction-month').filter({ hasText: 'März 2026' }).click();
	const row = (/** @type {string} */ text) =>
		page.getByTestId('transaction').filter({ hasText: text });
	const detail = page.getByTestId('tx-detail');
	const close = () => detail.getByTestId('tx-detail-close').click();

	// Nothing says loan yet: the repayment is an ordinary payment.
	await row('Rückzahlung Teil 1').click();
	await expect(detail.getByTestId('loan-mark-open')).toBeVisible();
	await expect(detail).not.toContainText('als Darlehensgeber eingerichtet');
	await close();

	// The money that came in: a loan of a lender set up here, her name proposed.
	await row('wie besprochen').click();
	await detail.getByTestId('loan-mark-open').click();
	await expect(detail.getByTestId('loan-mark-name')).toHaveValue('Erika Mustermann');
	await detail.getByTestId('loan-mark-save').click();
	await expect(detail.getByTestId('loan-marked')).toContainText(
		'Darlehen von Erika Mustermann: Auszahlung an die Firma'
	);
	await close();
	await expect(row('wie besprochen').getByTestId('coverage-badge')).toHaveText('Darlehen');

	// Now the repayment is recognised: the lender is known, the purpose says so.
	await row('Rückzahlung Teil 1').click();
	await expect(detail).toContainText('Erika Mustermann ist als Darlehensgeber eingerichtet');
	await close();

	// Taken back: an ordinary booking again, the lender stays to pick.
	await row('wie besprochen').click();
	await detail.getByTestId('loan-unmark').click();
	await expect(detail.getByTestId('loan-marked')).toHaveCount(0);
	await detail.getByTestId('loan-mark-open').click();
	await expect(detail.getByTestId('loan-mark-lender')).toContainText('Erika Mustermann');
});
