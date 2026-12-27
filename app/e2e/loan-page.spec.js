// The loan page (#1258): reached from the payments page, per lender the
// payouts and repayments in date order with the running balance; the lender's
// own IBAN typed there recognises a booking. Made-up names and amounts only.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

/** @param {import('@playwright/test').Page} page @param {string} name */
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name });

test('the loan account of a lender: movements, running balance, the lender edited', async ({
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
		await add({ bookedOn: '2026-05-02', purpose: 'Darlehen Tranche 2', amountCents: 60000 });
		await add({ bookedOn: '2026-07-15', purpose: 'Rückzahlung Teil 1', amountCents: -100000 });
		// Her name is not on this one: only her IBAN says who it went to.
		await add({
			bookedOn: '2026-09-20',
			counterparty: 'E. M.',
			counterpartyIban: 'DE00000000000000000001',
			purpose: 'Tilgung',
			amountCents: -30000
		});
	});

	await tab(page, 'Zahlungen').click();
	await page.getByTestId('payments-loans').click();
	await expect(page.getByRole('heading', { name: 'Darlehen', level: 1 })).toBeVisible();
	// No lender yet: the page says how; two bookings name a loan and belong to nobody.
	await expect(page.getByTestId('loans-empty')).toBeVisible();
	await expect(page.getByTestId('loans-unassigned').getByRole('listitem')).toHaveCount(2);

	// The first payout is marked by hand, the lender set up there.
	await page.getByRole('link', { name: 'Zurück zu den Zahlungen' }).click();
	await page.getByTestId('filter-all').click();
	await page.getByTestId('transaction-month').filter({ hasText: 'März 2026' }).click();
	await page.getByTestId('transaction').filter({ hasText: 'wie besprochen' }).click();
	const detail = page.getByTestId('tx-detail');
	await detail.getByTestId('loan-mark-open').click();
	await detail.getByTestId('loan-mark-save').click();
	await expect(detail.getByTestId('loan-marked')).toBeVisible();
	await detail.getByTestId('tx-detail-close').click();

	// Her account: the marked payout, and what her name and the purpose recognise.
	await page.getByTestId('payments-loans').click();
	const account = page.getByTestId('loan-account');
	await expect(account.getByTestId('loan-account-name')).toHaveText('Erika Mustermann');
	const balances = account.getByTestId('loan-row-balance');
	await expect(balances).toHaveText(['1.500,00 EUR', '2.100,00 EUR', '1.100,00 EUR']);
	await expect(account.getByTestId('loan-closing')).toHaveText('1.100,00 EUR');
	// The "Tilgung" names a loan, but nothing says whose.
	await expect(page.getByTestId('loans-unassigned').getByRole('listitem')).toHaveCount(1);

	// Her IBAN typed in: now that repayment is hers too.
	await account.getByTestId('loan-lender-edit').click();
	await account.getByTestId('loan-lender-ibans').fill('DE00 0000 0000 0000 0000 01');
	await account.getByTestId('loan-lender-save').click();
	await expect(balances).toHaveText(['1.500,00 EUR', '2.100,00 EUR', '1.100,00 EUR', '800,00 EUR']);
	await expect(account.getByTestId('loan-paid-out')).toHaveText('2.100,00 EUR');
	await expect(account.getByTestId('loan-repaid')).toHaveText('1.300,00 EUR');
	await expect(account.getByTestId('loan-closing')).toHaveText('800,00 EUR');
	await expect(page.getByTestId('loans-unassigned')).toHaveCount(0);

	// No rate anywhere: nothing is computed, and the page says so.
	await expect(account.getByTestId('loan-interest-held')).toContainText('kein Zinssatz');
	await expect(account.getByTestId('loan-rate')).toHaveText('Kein Zinssatz festgelegt');

	// The default rate, in the settings: 2 % for the whole year.
	await account.getByRole('link', { name: 'Zum Standardzinssatz' }).click();
	await page.getByTestId('loan-default-rate').fill('2');
	await page.getByTestId('loan-default-rate-save').click();
	await expect(page.getByTestId('loan-default-rate-state')).toContainText('Standard: 2');
	await tab(page, 'Zahlungen').click();
	await page.getByTestId('payments-loans').click();
	const amounts = account.getByTestId('loan-interest-line-amount');
	// 1.500,00 × 2 % × 53/365, 2.100,00 × 2 % × 74/365, 1.100,00 × 2 % × 67/365, 800,00 × 2 % × 102/365
	await expect(amounts).toHaveText(['4,36 EUR', '8,52 EUR', '4,04 EUR', '4,47 EUR']);
	await expect(account.getByTestId('loan-interest-sum')).toHaveText('21,39 EUR');
	await expect(account.getByTestId('loan-rate')).toContainText('2 % (Standard)');

	// Her own rate from 01.07.: from then on 3,5 % on the whole balance.
	await account.getByTestId('loan-lender-edit').click();
	await account.getByTestId('loan-lender-rate-add').click();
	await account.getByTestId('loan-lender-rate-from').fill('2026-07-01');
	await account.getByTestId('loan-lender-rate-percent').fill('3,5');
	await account.getByTestId('loan-lender-save').click();
	// … × 2 % × 59/365 until 30.06., then 3,5 %: 15, 67 and 102 days.
	await expect(amounts).toHaveText(['4,36 EUR', '6,79 EUR', '3,02 EUR', '7,07 EUR', '7,82 EUR']);
	await expect(account.getByTestId('loan-interest-sum')).toHaveText('29,06 EUR');
	await expect(account.getByTestId('loan-rate')).toContainText('3,5 % seit 01.07.2026');

	// The account as PDF, numbered by fiscal year and lender.
	await expect(account.getByTestId('loan-pdf-number')).toContainText('DK-2026-1');
	const download = page.waitForEvent('download');
	await account.getByTestId('loan-pdf').click();
	expect((await download).suggestedFilename()).toBe('Darlehenskonto_DK-2026-1.pdf');
	await expect(page.getByTestId('loans-error')).toHaveCount(0);

	// A second lender has an account of their own, empty.
	await page.getByTestId('loan-lender-new').fill('Max Mustermann');
	await page.getByTestId('loan-lender-add').click();
	await expect(page.getByTestId('loan-account')).toHaveCount(2);
	await expect(page.getByTestId('loan-no-rows')).toHaveCount(1);

	// A row leads to its booking.
	await account.first().getByRole('link', { name: 'Rückzahlung Teil 1' }).click();
	await expect(page.getByTestId('tx-detail')).toContainText('Rückzahlung Teil 1');
});
