// An exchange account and a wallet that keep one asset with different numbers
// of decimals: both count on the Bestände page, and a booking that cannot be
// counted is named there and in the export's check list, each with a link to
// it. Made-up accounts, amounts and rates; no bridge in this run.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

test('mixed decimals all count, and a booking left out is named', async ({ page }) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	const broken = await page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		const account = (/** @type {Record<string, any>} */ o) =>
			e2e.addAccount({ ibanLast4: '', currency: 'EUR', asset: 'FIL', ...o });
		const a = await account({
			source: 'kraken',
			sourceAccountId: 'FIL',
			name: 'Konto A',
			kind: 'exchange',
			decimals: 10,
			ledgerAccount: '1520'
		});
		const b = await account({
			source: 'filecoin',
			sourceAccountId: 'f1madeupwalletaaaaaaaaaaaaaaaaaaaaaaaaaa:FIL',
			walletAddress: 'f1madeupwalletaaaaaaaaaaaaaaaaaaaaaaaaaa',
			name: 'Wallet B',
			kind: 'wallet',
			decimals: 8,
			ledgerAccount: '1521'
		});
		const book = (/** @type {Record<string, any>} */ o) =>
			e2e.addTransaction({
				currency: 'EUR',
				counterpartyIban: '',
				endToEndId: '',
				bankCode: '',
				counterparty: 'Wolkenfabrik Hosting GmbH',
				purpose: 'Eingang',
				movement: 'transfer',
				asset: 'FIL',
				valuation: { rate: '4', currency: 'EUR', source: 'kraken', at: `${o.bookedOn}T10:00:00Z` },
				rateMissing: null,
				bookedAt: `${o.bookedOn}T10:00:00Z`,
				...o
			});
		await book({
			accountId: a.id,
			source: 'kraken',
			sourceId: 'made-up-a',
			bookedOn: '2025-03-01',
			amountCents: 5000,
			quantity: '125000000000',
			decimals: 10
		});
		await book({
			accountId: b.id,
			source: 'filecoin',
			sourceId: 'made-up-b',
			bookedOn: '2025-03-02',
			amountCents: 3000,
			quantity: '750000000',
			decimals: 8
		});
		const c = await book({
			accountId: b.id,
			source: 'filecoin',
			sourceId: 'made-up-c',
			bookedOn: '2025-03-03',
			amountCents: 1000,
			quantity: '250000000',
			decimals: null
		});
		await e2e.runMatching();
		return c.id;
	});

	await page.getByTestId('tab-zahlungen').click();
	await page.getByTestId('payments-export').click();
	await page.getByTestId('payments-export-holdings').click();
	await page.getByTestId('holdings-year').selectOption('2025');
	await expect(page.getByTestId('holdings-row')).toHaveCount(2);
	await expect(page.getByTestId('holdings-quantity').filter({ hasText: '12,5' })).toHaveCount(1);
	await expect(page.getByTestId('holdings-quantity').filter({ hasText: '7,5' })).toHaveCount(1);
	const warning = page.locator('[data-testid="holdings-warning"][data-code="invalid"]');
	await expect(warning).toHaveCount(1);
	await expect(warning).toContainText('Wallet B');
	await expect(warning).toContainText('nicht mitgezählt');
	await expect(warning.getByRole('link')).toHaveAttribute('href', new RegExp(`tx=${broken}`));

	await page.goto('/export?month=2025-03');
	const unlock = page.getByRole('button', { name: 'Mit gespeichertem Passkey entsperren' });
	await unlock.click();
	await page.getByTestId('export-month-select').selectOption('2025-03');
	const check = page.locator('[data-testid="export-check"][data-check="holdings-left-out"]');
	await expect(check).toHaveAttribute('data-state', 'warning');
	await expect(check.getByTestId('export-check-text')).toContainText('1 Krypto-Buchungen');
});
