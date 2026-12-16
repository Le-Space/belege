// "Offene Posten" on the export page (#934, step 4): the invoice of one month
// is paid by the next month's direct debit, an advice comes between and is no
// invoice, and a payment has no invoice at all. As of the end of October the
// next invoice is open; as of a day before the debit both are. Every name,
// number and amount is made up.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

const VENDOR = 'Wolkenfabrik Hosting GmbH';

test('open items: invoices without a payment and payments without an invoice, as of a day', async ({
	page
}) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	await page.evaluate(async (vendor) => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		const bank = await e2e.addAccount({
			source: 'hibiscus',
			sourceAccountId: '0011',
			ibanLast4: '0011',
			name: 'Konto A',
			currency: 'EUR'
		});
		await e2e.addTransaction({
			accountId: bank.id,
			source: 'hibiscus',
			currency: 'EUR',
			bookedOn: '2026-10-22',
			amountCents: -1234,
			counterparty: vendor,
			purpose: 'Mandat M-0001 Rechnung RE-1001 Betrag 12,34',
			bookingType: 'Lastschrift'
		});
		await e2e.addTransaction({
			accountId: bank.id,
			source: 'hibiscus',
			currency: 'EUR',
			bookedOn: '2026-10-05',
			amountCents: -4999,
			counterparty: 'Stromwerk Test AG',
			purpose: 'Abschlag Oktober',
			bookingType: 'Lastschrift'
		});
		const invoice = (/** @type {Record<string, any>} */ x) => ({
			status: 'ausgelesen',
			source: 'upload',
			vendor,
			currency: 'EUR',
			...x,
			extraction: {
				document_type: x.kind ?? 'invoice',
				vendor,
				invoice_number: x.invoiceNumber,
				invoice_date: x.documentDate,
				gross: x.amountCents / 100,
				currency: 'EUR'
			}
		});
		await e2e.addReceipt(
			invoice({
				invoiceNumber: 'RE-1001',
				amountCents: 1234,
				documentDate: '2026-09-16',
				fileName: 're-1001.pdf'
			})
		);
		await e2e.addReceipt(
			invoice({
				kind: 'direct_debit_notice',
				invoiceNumber: 'RE-1001',
				amountCents: 1234,
				documentDate: '2026-10-15',
				fileName: 'avis-1001.pdf'
			})
		);
		await e2e.addReceipt(
			invoice({
				invoiceNumber: 'RE-1002',
				amountCents: 1284,
				documentDate: '2026-10-16',
				fileName: 're-1002.pdf'
			})
		);
		await e2e.runMatching();
	}, VENDOR);

	// The debit with the invoice its purpose names – by hand, if matching only suggested it.
	await page.getByRole('navigation').getByRole('link', { name: 'Zahlungen' }).click();
	await page.getByTestId('year-switch').selectOption('2026');
	await page.getByTestId('filter-all').click();
	await page.getByTestId('transaction').filter({ hasText: VENDOR }).click();
	const detail = page.getByTestId('tx-detail');
	if (await detail.getByTestId('tx-find').count()) {
		await detail.getByTestId('tx-find-tab-alle').click();
		await detail
			.getByTestId('tx-choice')
			.filter({ hasText: 'RE-1001' })
			.filter({ hasNotText: 'avis' })
			.first()
			.getByTestId('tx-choose')
			.click();
	}
	await detail.getByTestId('tx-detail-close').click();

	await page.getByRole('navigation').getByRole('link', { name: 'Export' }).click();
	await page.getByTestId('export-month-select').selectOption('2026-10');
	const open = page.getByTestId('export-open-items');
	await expect(open.getByTestId('export-open-as-of')).toHaveValue('2026-10-31');
	// End of October: RE-1002 is open, RE-1001 paid; the advice is no invoice; the
	// payment without a receipt is a payment without its invoice.
	await expect(open.getByTestId('export-open-summary')).toContainText(
		'1 Rechnungen ohne Zahlung (wir schulden 12,84 EUR'
	);
	await expect(open.getByTestId('export-open-summary')).toContainText('1 Zahlungen ohne Rechnung');
	const october = open.locator('[data-testid="export-open-month"][data-month="2026-10"]');
	await october.locator('summary').click();
	await expect(october.getByTestId('export-open-invoice')).toHaveCount(1);
	await expect(october.getByTestId('export-open-invoice')).toContainText('RE-1002');
	await expect(october.getByTestId('export-open-payment')).toContainText('Stromwerk Test AG');
	await expect(open.locator('[data-month="2026-09"]')).toHaveCount(0);

	// The day before the debit: September's invoice is open too.
	await open.getByTestId('export-open-as-of').fill('2026-10-20');
	await open.getByTestId('export-open-as-of').dispatchEvent('change');
	const september = open.locator('[data-testid="export-open-month"][data-month="2026-09"]');
	await september.locator('summary').click();
	await expect(september.getByTestId('export-open-invoice')).toContainText('RE-1001');
	await expect(open.getByTestId('export-open-summary')).toContainText('2 Rechnungen ohne Zahlung');

	// Before anything happened: nothing is open.
	await open.getByTestId('export-open-as-of').fill('2026-09-01');
	await open.getByTestId('export-open-as-of').dispatchEvent('change');
	await expect(open.getByTestId('export-open-none')).toContainText('nichts offen');
});
