// A bank account in a foreign currency at the balance-sheet date (#1222),
// end to end: a made-up USD account (Konto A USD) with two bookings, each in
// dollars and valued at its day's rate. No bridge in this run, so the ECB
// reference rate is not asked: the row says so, a rate is set by hand with a
// reason (a made-up figure), and the section shows balance, value, book value
// and the exchange difference. With the setting "also as DATEV bookings" and
// the two accounts set, the page counts the line the export will carry.
// Every amount and rate is made up.
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

test('a foreign-currency bank account valued at the balance-sheet date', async ({ page }) => {
	test.setTimeout(180_000);
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	await page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		const a = await e2e.addAccount({
			source: 'camt',
			sourceAccountId: 'made-up-usd-account',
			ibanLast4: '0000',
			name: 'Konto A USD',
			currency: 'USD',
			asset: 'USD',
			decimals: 2,
			ledgerAccount: '1210'
		});
		const common = {
			accountId: a.id,
			source: 'camt',
			currency: 'EUR',
			counterparty: 'Wolkenfabrik Hosting GmbH',
			counterpartyIban: '',
			endToEndId: '',
			bankCode: '',
			purpose: 'Beispiel',
			asset: 'USD',
			decimals: 2,
			rateMissing: null
		};
		await e2e.addTransaction({
			...common,
			sourceId: 'made-up-usd-1',
			bookedOn: '2025-03-01',
			amountCents: 92000,
			quantity: '100000',
			valuation: { rate: '0.92', currency: 'EUR', source: 'ecb', at: '2025-03-01' }
		});
		await e2e.addTransaction({
			...common,
			sourceId: 'made-up-usd-2',
			bookedOn: '2025-09-01',
			amountCents: -18000,
			quantity: '-20000',
			valuation: { rate: '0.90', currency: 'EUR', source: 'ecb', at: '2025-09-01' }
		});
		await e2e.runMatching();
	});

	await page.getByTestId('tab-zahlungen').click();
	await page.getByTestId('payments-export').click();
	// No wallet or exchange account: the daily balances are crypto-only, the holdings page is not.
	await expect(page.getByTestId('payments-export-daily')).toHaveCount(0);
	await page.getByTestId('payments-export-holdings').click();
	await expect(page).toHaveURL(/\/bestaende/);
	await page.getByTestId('holdings-year').selectOption('2025');
	const fx = page.getByTestId('holdings-fx');
	await expect(fx.getByTestId('holdings-fx-row')).toHaveCount(1);
	await expect(fx.getByTestId('holdings-fx-balance')).toContainText('800,00');
	await expect(fx.getByTestId('holdings-fx-book')).toContainText('740,00');
	await expect(fx.getByTestId('holdings-fx-value')).toContainText('—');

	// A made-up rate by hand, with its reason.
	const manual = page.getByTestId('holdings-manual');
	await manual.getByTestId('holdings-manual-asset').selectOption('USD');
	await manual.getByTestId('holdings-manual-rate-input').fill('0,95');
	await manual.getByTestId('holdings-manual-reason').fill('erfundener Kurs für den Test');
	await manual.getByTestId('holdings-manual-save').click();

	// 800 USD × 0,95 = 760,00 € against 740,00 € booked: a gain of 20,00 €.
	await expect(fx.getByTestId('holdings-fx-value')).toContainText('760,00');
	await expect(fx.getByTestId('holdings-fx-difference')).toContainText('Gewinn 20,00');
	await expect(fx.getByTestId('holdings-fx-change')).toContainText('20,00');
	await expect(fx.getByTestId('holdings-fx-rate-source')).toContainText('von Hand');
	await expect(fx.getByTestId('holdings-fx-mode')).toContainText('nur angezeigt');

	// Also as DATEV bookings: held back until the accounts are saved in Einstellungen →
	// Buchhaltung (#1230), where they are prefilled with the SKR 03 proposal.
	await page.getByTestId('holdings-settings-open').click();
	await expect(page.getByTestId('holdings-fx-gain-input')).toHaveCount(0);
	await page.getByTestId('holdings-fx-difference-select').selectOption('datev');
	await page.getByTestId('holdings-settings-save').click();
	await expect(fx.getByTestId('holdings-fx-mode')).toContainText('noch nicht gebucht');
	await fx.getByTestId('holdings-fx-accounts-link').click();
	await expect(page).toHaveURL(/\/einstellungen\/buchhaltung/);
	const kind = page.locator('[data-testid="year-end-kind"][data-kind="fx"]');
	await expect(kind).toHaveAttribute('data-saved', 'no');
	await expect(page.getByTestId('year-end-fx-gain')).toHaveValue('2660');
	await expect(page.getByTestId('year-end-fx-loss')).toHaveValue('2150');
	await expect(kind.getByTestId('year-end-proposal').first()).toContainText('SKR 03');
	await page.getByTestId('year-end-confirm').click();
	await expect(page.getByTestId('year-end-done')).toBeVisible();
	await expect(kind).toHaveAttribute('data-saved', 'yes');

	// Back on the Bestandsliste: one line for the export.
	await page.goBack();
	await expect(page).toHaveURL(/\/bestaende/);
	await page.getByTestId('holdings-year').selectOption('2025');
	await expect(fx.getByTestId('holdings-fx-mode')).toContainText('1 DATEV-Buchung');
	await expect(page.getByTestId('holdings-fx-skipped')).toHaveCount(0);

	// The Bestandsliste's CSV carries the row.
	const [csv] = await Promise.all([
		page.waitForEvent('download'),
		page.getByTestId('holdings-csv').click()
	]);
	const rows = (await readFile(/** @type {string} */ (await csv.path()), 'utf8'))
		.replace('\uFEFF', '')
		.trimEnd()
		.split('\r\n')
		.map((r) => r.split(';'));
	const usd = Object.fromEntries(rows[1].map((v, i) => [rows[0][i], v]));
	expect(usd).toMatchObject({
		nr: '1',
		konto: 'Konto A USD ···0000',
		asset: 'USD',
		menge: '800',
		kurs_eur: '0,95',
		kurs_grundlage: 'manual',
		art: 'fremdwaehrung',
		buchwert_eur: '740,00',
		kursdifferenz_eur: '20,00'
	});
});
