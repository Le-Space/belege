// Daily balances (#1208), end to end: two made-up wallets – Wallet A with
// 12,5 FIL since 1 March 2025, Wallet B with 1.000 USDC since 1 June 2025 –
// and the page "Tagessalden" from the export menu on Zahlungen. No bridge in
// this run: a value only where the books have the day's rate. A date before
// the first bookings lists both accounts without a balance, and one stated by
// hand to exist only since its first booking leaves that list; Wallet B day by
// day takes a balance typed by hand, compared with the bookings, kept in the
// sealed settings across a reload; the date's CSV has the table's numbers.
// Every address, amount and rate is made up.
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

const FIL_ADDRESS = 'f1madeupwalletaaaaaaaaaaaaaaaaaaaaaaaaaa';
const EVM = '0x00000000000000000000000000000000000000b0';

test('the balances of a day, the accounts without one, and a balance by hand', async ({ page }) => {
	test.setTimeout(180_000);
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	await page.evaluate(
		async ({ FIL_ADDRESS, EVM }) => {
			const e2e = /** @type {any} */ (window).__belegeE2E;
			const common = { currency: 'EUR', counterpartyIban: '', endToEndId: '', bankCode: '' };
			const a = await e2e.addAccount({
				source: 'filecoin',
				sourceAccountId: `${FIL_ADDRESS}:FIL`,
				ibanLast4: '',
				name: 'Wallet A',
				currency: 'EUR',
				kind: 'wallet',
				asset: 'FIL',
				decimals: 18,
				walletAddress: FIL_ADDRESS
			});
			const b = await e2e.addAccount({
				source: 'base',
				sourceAccountId: `${EVM}:USDC`,
				ibanLast4: '',
				name: 'Wallet B',
				currency: 'EUR',
				kind: 'wallet',
				asset: 'USDC',
				decimals: 6,
				walletAddress: EVM
			});
			await e2e.addTransaction({
				...common,
				accountId: a.id,
				source: 'filecoin',
				sourceId: 'made-up-fil-1',
				bookedOn: '2025-03-01',
				bookedAt: '2025-03-01T10:00:00Z',
				amountCents: 5000,
				counterparty: 'f1madeupsender',
				purpose: 'Eingang',
				movement: 'transfer',
				asset: 'FIL',
				quantity: '12500000000000000000',
				decimals: 18,
				valuation: { rate: '4', currency: 'EUR', source: 'kraken', at: '2025-03-01T10:00:00Z' },
				rateMissing: null
			});
			await e2e.addTransaction({
				...common,
				accountId: b.id,
				source: 'base',
				sourceId: 'made-up-usdc-1',
				bookedOn: '2025-06-01',
				bookedAt: '2025-06-01T09:00:00Z',
				amountCents: 92000,
				counterparty: '0x00000000000000000000000000000000000000c0',
				purpose: 'Eingang',
				movement: 'transfer',
				asset: 'USDC',
				quantity: '1000000000',
				decimals: 6,
				valuation: {
					rate: '0.92',
					currency: 'EUR',
					source: 'coingecko',
					at: '2025-06-01T00:00:00Z'
				},
				rateMissing: null
			});
			await e2e.runMatching();
		},
		{ FIL_ADDRESS, EVM }
	);

	await page.getByTestId('tab-zahlungen').click();
	await page.getByTestId('payments-export').click();
	await page.getByTestId('payments-export-daily').click();
	await expect(page).toHaveURL(/\/tagessalden/);

	// Before the first bookings: no balance, and why.
	await page.getByTestId('daily-date-input').fill('2025-02-15');
	await expect(page.getByTestId('daily-empty')).toBeVisible();
	await expect(page.getByTestId('daily-without-item')).toHaveCount(2);
	await expect(page.getByTestId('daily-without')).toContainText('erste Buchung am 01.03.2025');
	// Nothing proves when the wallets first appeared: nothing is hidden.
	await expect(page.getByTestId('daily-not-yet')).toHaveCount(0);

	// Stated by hand for one of them, with a reason: it did not exist yet on
	// that day, and leaves the list for one quiet line. Kept across a reload.
	await page.getByTestId('daily-without').locator('summary').click();
	await page.getByTestId('daily-start-open').first().click();
	await expect(page.getByTestId('daily-start-save')).toBeDisabled();
	await page.getByTestId('daily-start-date').fill('2025-03-01');
	await page.getByTestId('daily-start-reason').fill('angelegt am Tag der ersten Einzahlung');
	await page.getByTestId('daily-start-save').click();
	await expect(page.getByTestId('daily-without-item')).toHaveCount(1);
	await expect(page.getByTestId('daily-not-yet')).toContainText('1 Konto gab es am 15.02.2025');
	await page.reload();
	await page.getByRole('button', { name: 'Mit gespeichertem Passkey entsperren' }).click();
	await page.getByTestId('daily-date-input').fill('2025-02-15');
	await expect(page.getByTestId('daily-not-yet-item')).toContainText('eigene Angabe');
	await expect(page.getByTestId('daily-not-yet-item')).toContainText(
		'angelegt am Tag der ersten Einzahlung'
	);
	await expect(page.getByTestId('daily-without-item')).toHaveCount(1);

	// The day of the USDC booking: its rate values it; FIL has no rate that day.
	await page.getByTestId('daily-date-input').fill('2025-06-01');
	await expect(page.getByTestId('daily-day-end')).toContainText('2025-06-01T21:59:59.999Z');
	await expect(page.getByTestId('daily-row')).toHaveCount(2);
	await expect(page.getByTestId('daily-blocked')).toContainText('Keine Bridge');
	const balances = page.getByTestId('daily-balance');
	await expect(balances.nth(0)).toContainText('12,5');
	await expect(balances.nth(1)).toContainText('1.000');
	const values = page.getByTestId('daily-value');
	await expect(values.nth(0)).toContainText('—');
	await expect(values.nth(1)).toContainText('920,00');
	await expect(page.getByTestId('daily-total')).toContainText('ohne die Konten ohne Kurs');
	await expect(page.getByTestId('daily-without')).toContainText('kein Kurs für diesen Tag');

	const [csv] = await Promise.all([
		page.waitForEvent('download'),
		page.getByTestId('daily-csv').click()
	]);
	expect(csv.suggestedFilename()).toBe('Tagessalden_2025-06-01.csv');
	const rows = (await readFile(/** @type {string} */ (await csv.path()), 'utf8'))
		.replace('\uFEFF', '')
		.trimEnd()
		.split('\r\n')
		.map((r) => r.split(';'));
	const usdc = Object.fromEntries(rows[2].map((v, i) => [rows[0][i], v]));
	expect(usdc).toMatchObject({
		datum: '2025-06-01',
		konto: 'Wallet B',
		asset: 'USDC',
		saldo: '1000',
		veraenderung: '1000',
		kurs_eur: '0,92',
		wert_eur: '920,00'
	});

	// Wallet B day by day, and a balance by hand that differs from the bookings.
	await page.getByTestId('daily-open').nth(1).click();
	const account = page.getByTestId('daily-account');
	await expect(account.getByTestId('daily-account-day')).toHaveCount(30);
	await account.getByTestId('daily-manual-date').fill('2025-06-10');
	await account.getByTestId('daily-manual-balance').fill('900');
	await account.getByTestId('daily-manual-reason').fill('erfundener Saldo für den Test');
	await account.getByTestId('daily-manual-save').click();
	await expect(account.getByTestId('daily-manual-item')).toHaveCount(1);
	await expect(account.getByTestId('daily-account-check')).toContainText(
		'weicht um -100 USDC von dem Saldo von Hand ab'
	);

	// Kept in the books: there after a reload.
	await page.reload();
	await page.getByRole('button', { name: 'Mit gespeichertem Passkey entsperren' }).click();
	await page.getByTestId('daily-date-input').fill('2025-06-10');
	await expect(page.getByTestId('daily-check').nth(1)).toContainText('weicht um -100');
});
