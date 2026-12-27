// The year's interest on a loan in the closing export (#1258): in the fiscal
// year's last month, one DATEV line per lender – interest expense against
// accrued interest, at the balance-sheet date, with the loan account's number
// in Belegfeld 1 – and the loan account as PDF in the ZIP. Held back, with
// the reason, while the rate or the accounts are missing. Made-up names and
// amounts only.
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

/** @param {import('@playwright/test').Page} page @param {string} name */
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name });

test('the interest of the year goes into the December export with its PDF', async ({ page }) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	await page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		const bank = await e2e.addAccount({
			source: 'hibiscus',
			sourceAccountId: '0011',
			ibanLast4: '0011',
			name: 'Konto A',
			currency: 'EUR',
			ledgerAccount: '1200'
		});
		const add = (/** @type {Record<string, any>} */ tx) =>
			e2e.addTransaction({
				accountId: bank.id,
				source: 'hibiscus',
				currency: 'EUR',
				counterparty: 'Erika Mustermann',
				booking: { account: '0730', taxKey: '', confirmedAt: '2026-12-20T10:00:00.000Z' },
				...tx
			});
		await add({ bookedOn: '2026-03-10', purpose: 'wie besprochen', amountCents: 150000 });
		await add({ bookedOn: '2026-12-15', purpose: 'Rückzahlung Darlehen', amountCents: -30000 });
	});

	// The payout is marked as her loan; the repayment is recognised by her name.
	await tab(page, 'Zahlungen').click();
	await page.getByTestId('year-switch').selectOption('2026');
	await page.getByTestId('filter-all').click();
	await page.getByTestId('transaction-month').filter({ hasText: 'März 2026' }).click();
	await page.getByTestId('transaction').filter({ hasText: 'wie besprochen' }).click();
	const detail = page.getByTestId('tx-detail');
	await detail.getByTestId('loan-mark-open').click();
	await detail.getByTestId('loan-mark-save').click();
	await expect(detail.getByTestId('loan-marked')).toBeVisible();
	await detail.getByTestId('tx-detail-close').click();

	// No rate yet: the December export holds the interest back and says why.
	await tab(page, 'Export').click();
	await page.getByTestId('export-month-select').selectOption('2026-12');
	await expect(page.getByTestId('export-loan-held')).toContainText(
		'Erika Mustermann: kein Zinssatz festgelegt'
	);

	// The default rate is saved: now the accounts are what is missing.
	await page.getByTestId('export-loan-held-loans').click();
	await page.getByRole('link', { name: 'Zum Standardzinssatz' }).click();
	await page.getByTestId('loan-default-rate').fill('2');
	await page.getByTestId('loan-default-rate-save').click();
	await expect(page.getByTestId('loan-default-rate-state')).toContainText('Standard: 2');
	await tab(page, 'Export').click();
	await page.getByTestId('export-month-select').selectOption('2026-12');
	await expect(page.getByTestId('export-loan-held')).toContainText('nicht als Konten gespeichert');

	// The proposed accounts are saved (SKR 03: 0730, 2114, 1665).
	await page.getByTestId('export-loan-held-accounts').click();
	await page.getByTestId('loan-accounts-confirm').click();
	await expect(page.getByTestId('loan-accounts-done')).toBeVisible();
	await tab(page, 'Export').click();
	await page.getByTestId('export-month-select').selectOption('2026-12');
	await expect(page.getByTestId('export-loan-held')).toHaveCount(0);
	// 1.500,00 × 2 % × 280/365 + 1.200,00 × 2 % × 16/365
	await expect(page.getByTestId('export-loan-interest')).toContainText('24,06');

	await page.getByTestId('export-ack').check();
	await expect(page.getByTestId('export-download')).toBeEnabled();
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByTestId('export-download').click()
	]);
	await expect(page.getByTestId('export-done')).toContainText('1 Zinsbuchung(en)');
	const zip = unzipSync(new Uint8Array(await readFile(await download.path())));
	const pdf = zip['Darlehen/Darlehenskonto_DK-2026-1.pdf'];
	expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe('%PDF-');
	const line = new TextDecoder('windows-1252')
		.decode(zip['DATEV/EXTF_Buchungsstapel_2026-12.csv'])
		.split('\r\n')
		.find((l) => l.includes('"DK-2026-1"'));
	const fields = String(line).split(';');
	// Umsatz, Soll/Haben, Konto, Gegenkonto, Belegdatum, Belegfeld 1
	expect([fields[0], fields[1], fields[6], fields[7], fields[9], fields[10]]).toEqual([
		'24,06',
		'"S"',
		'2114',
		'1665',
		'3112',
		'"DK-2026-1"'
	]);

	// A month that is not the fiscal year's last carries no interest.
	await page.getByTestId('export-month-select').selectOption('2026-03');
	await expect(page.getByTestId('export-loan-interest')).toHaveCount(0);
});
