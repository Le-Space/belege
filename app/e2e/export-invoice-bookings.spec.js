// An invoice before its payment as two bookings in the DATEV export (#934,
// step 3). Off by default: one line per payment, as before. Switched on under
// Einstellungen → Buchhaltung: the invoice on its date against Kreditoren
// 70000 with its BU key, the payment on its day against the bank, both with
// the invoice number in Belegfeld 1, the difference left on 70000. Every
// name, number and amount is made up.
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';
import { openSettings } from './settings.js';

const VENDOR = 'Wolkenfabrik Hosting GmbH';

/** @param {import('@playwright/test').Page} page */
async function exportOctober(page) {
	await page.getByRole('navigation').getByRole('link', { name: 'Export' }).click();
	await page.getByTestId('export-month-select').selectOption('2026-10');
	await page.getByTestId('export-ack').check();
	await expect(page.getByTestId('export-download')).toBeEnabled();
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByTestId('export-download').click()
	]);
	await expect(page.getByTestId('export-done')).toBeVisible();
	const zip = unzipSync(new Uint8Array(await readFile(await download.path())));
	const batch = new TextDecoder('windows-1252').decode(
		zip['DATEV/EXTF_Buchungsstapel_2026-10.csv']
	);
	return {
		lines: batch
			.split('\r\n')
			.slice(2)
			.filter(Boolean)
			.map((l) => l.split(';')),
		overview: strFromU8(zip['Uebersicht_2026-10.csv'])
	};
}

test('invoice and payment as two bookings, only when the books are set to it', async ({ page }) => {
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
			currency: 'EUR',
			ledgerAccount: '1200'
		});
		await e2e.addTransaction({
			accountId: bank.id,
			source: 'hibiscus',
			currency: 'EUR',
			bookedOn: '2026-10-22',
			amountCents: -1284,
			counterparty: vendor,
			purpose: 'Mandat M-0001 Rechnung RE-1001',
			bookingType: 'Lastschrift',
			booking: { account: '4930', taxKey: '9', confirmedAt: '2026-10-23T10:00:00.000Z' }
		});
		await e2e.addReceipt({
			status: 'ausgelesen',
			source: 'upload',
			vendor,
			invoiceNumber: 'RE-1001',
			amountCents: 1234,
			currency: 'EUR',
			documentDate: '2026-10-02',
			fileName: 're-1001.pdf',
			extraction: {
				document_type: 'invoice',
				vendor,
				invoice_number: 'RE-1001',
				invoice_date: '2026-10-02',
				due_or_debit_date: '2026-10-15',
				service_period: { from: '2026-09-01', to: '2026-09-30' },
				gross: 12.34,
				currency: 'EUR',
				payment: 'direct_debit'
			}
		});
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
			.first()
			.getByTestId('tx-choose')
			.click();
	}
	await detail.getByTestId('tx-detail-close').click();

	// Off (the default): one line, bank against expense, on the booking day.
	const off = await exportOctober(page);
	await expect(page.getByTestId('export-invoice-bookings')).toHaveCount(0);
	expect(off.lines).toHaveLength(1);
	expect(off.lines[0].slice(0, 2)).toEqual(['12,84', '"H"']);
	expect(off.lines[0].slice(6, 11)).toEqual(['1200', '4930', '"9"', '2210', '"2026-10-001"']);

	// Switched on, with the collective accounts offered.
	await openSettings(page, 'buchhaltung');
	await page.getByTestId('datev-invoice-bookings').check();
	await expect(page.getByTestId('datev-creditor-account')).toHaveValue('70000');
	await expect(page.getByTestId('datev-debtor-account')).toHaveValue('10000');
	await page.getByTestId('matching-save').click();
	await expect(page.getByTestId('matching-saved')).toBeVisible();

	const on = await exportOctober(page);
	await expect(page.getByTestId('export-invoice-bookings')).toContainText('70000');
	expect(on.lines).toHaveLength(2);
	const [invoice, payment] = on.lines;
	// The invoice: its date and amount, supplier against expense with the BU key,
	// Leistungsdatum the end of its period, the ZIP's number as Beleginfo.
	expect(invoice.slice(0, 2)).toEqual(['12,34', '"H"']);
	expect(invoice.slice(6, 11)).toEqual(['70000', '4930', '"9"', '0210', '"RE-1001"']);
	expect(invoice).toContain('30092026');
	expect(invoice).toContain('"2026-10-001"');
	// The payment: its day and amount, bank against supplier, no BU key.
	expect(payment.slice(0, 2)).toEqual(['12,84', '"H"']);
	expect(payment.slice(6, 11)).toEqual(['1200', '70000', '', '2210', '"RE-1001"']);
	expect(on.overview).toContain('Rechnung vom 02.10.2026 gegen 70000, bezahlt am 22.10.2026');
});
