// A payment of interest is not a repayment (#1258): money out to a lender
// whose purpose names interest – or that a person marks so – pays off no
// loan. It is listed apart on the loan page and is not in the balance.
// Made-up names and amounts only.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

/** @param {import('@playwright/test').Page} page @param {string} name */
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name });

test('interest paid is recognised or marked, and kept out of the loan balance', async ({
	page
}) => {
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
		await add({ bookedOn: '2026-03-10', purpose: 'wie besprochen', amountCents: 150000 });
		await add({ bookedOn: '2026-07-15', purpose: 'Rückzahlung Teil 1', amountCents: -50000 });
		await add({ bookedOn: '2026-12-20', purpose: 'Zinsen 2026', amountCents: -2406 });
		await add({ bookedOn: '2026-12-21', purpose: 'wie vereinbart', amountCents: -1000 });
		await add({ bookedOn: '2026-12-22', purpose: 'Rest wie besprochen', amountCents: -32406 });
	});

	// The payout is marked as her loan.
	await tab(page, 'Zahlungen').click();
	await page.getByTestId('filter-all').click();
	await page.getByTestId('transaction-month').filter({ hasText: 'März 2026' }).click();
	await page.getByTestId('transaction').filter({ hasText: 'wie besprochen' }).click();
	const detail = page.getByTestId('tx-detail');
	await detail.getByTestId('loan-mark-open').click();
	await detail.getByTestId('loan-mark-save').click();
	await expect(detail.getByTestId('loan-marked')).toHaveAttribute('data-part', 'payout');
	await detail.getByTestId('tx-detail-close').click();

	// "Zinsen 2026" to her is interest by its purpose; the repayment pays the loan back.
	await page.getByTestId('payments-loans').click();
	const account = page.getByTestId('loan-account');
	await expect(account.getByTestId('loan-row-balance')).toHaveText([
		'1.500,00 EUR',
		'1.000,00 EUR'
	]);
	await expect(account.getByTestId('loan-repaid')).toHaveText('500,00 EUR');
	await expect(account.getByTestId('loan-closing')).toHaveText('1.000,00 EUR');
	await expect(account.getByTestId('loan-interest-paid-amount')).toHaveText(['24,06 EUR']);

	// "wie vereinbart" says nothing: marked by hand as a payment of interest.
	await page.getByRole('link', { name: 'Zurück zu den Zahlungen' }).click();
	await page.getByTestId('transaction-month').filter({ hasText: 'Dezember 2026' }).click();
	await page.getByTestId('transaction').filter({ hasText: 'wie vereinbart' }).click();
	await detail.getByTestId('loan-mark-open').click();
	await detail.getByTestId('loan-mark-what').selectOption('interest');
	await detail.getByTestId('loan-mark-save').click();
	await expect(detail.getByTestId('loan-marked')).toHaveAttribute('data-part', 'interest');
	await expect(detail.getByTestId('loan-marked')).toContainText('Zinszahlung');
	await detail.getByTestId('tx-detail-close').click();

	await page.getByTestId('payments-loans').click();
	await expect(account.getByTestId('loan-interest-paid-amount')).toHaveText([
		'24,06 EUR',
		'10,00 EUR'
	]);
	await expect(account.getByTestId('loan-interest-paid-sum')).toHaveText('34,06 EUR');
	// The balance is what it was: interest pays off no loan.
	await expect(account.getByTestId('loan-closing')).toHaveText('1.000,00 EUR');
	await expect(account.getByTestId('loan-repaid')).toHaveText('500,00 EUR');

	// One transfer pays both: 324,06 go back, of which 24,06 are interest.
	await page.getByRole('link', { name: 'Zurück zu den Zahlungen' }).click();
	await page.getByTestId('transaction-month').filter({ hasText: 'Dezember 2026' }).click();
	await page.getByTestId('transaction').filter({ hasText: 'Rest wie besprochen' }).click();
	await detail.getByTestId('loan-mark-open').click();
	await detail.getByTestId('loan-mark-what').selectOption('both');
	// The whole payment as interest is no split: refused.
	await detail.getByTestId('loan-mark-part').fill('324,06');
	await detail.getByTestId('loan-mark-save').click();
	await expect(detail.getByRole('alert')).toContainText('kleiner als die Zahlung');
	await detail.getByTestId('loan-mark-part').fill('24,06');
	await detail.getByTestId('loan-mark-save').click();
	await expect(detail.getByTestId('loan-marked')).toHaveAttribute('data-part', 'both');
	await expect(detail.getByTestId('loan-marked-parts')).toContainText('300,00');
	await expect(detail.getByTestId('loan-marked-parts')).toContainText('24,06');
	await detail.getByTestId('tx-detail-close').click();

	await page.getByTestId('payments-loans').click();
	// Only the 300,00 pay the loan back; the 24,06 stand with the interest paid.
	await expect(account.getByTestId('loan-row-balance')).toHaveText([
		'1.500,00 EUR',
		'1.000,00 EUR',
		'700,00 EUR'
	]);
	await expect(account.getByTestId('loan-repaid')).toHaveText('800,00 EUR');
	await expect(account.getByTestId('loan-interest-paid-amount')).toHaveText([
		'24,06 EUR',
		'10,00 EUR',
		'24,06 EUR'
	]);
	await expect(account.getByTestId('loan-interest-paid-sum')).toHaveText('58,12 EUR');
});
