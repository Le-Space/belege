// The DATEV export of only the crypto bookings (#294): for a bookkeeping
// program that reads the bank itself. A bank account, an exchange account and
// a wallet; a month with an expense on the bank still without its account (it
// blocks "Alle Buchungen", not the crypto part), a payment from the wallet, a
// staking reward and an own transfer bank → exchange. "Nur Krypto-Buchungen"
// gives a ZIP with the crypto lines only, the transfer on the exchange's side
// against Geldtransit (1360, the bank's side is booked there by the program
// that reads the bank), and only the crypto accounts'
// statements; the choice is kept after a reload. Every booking is made up.
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync, strFromU8 } from 'fflate';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

const MONTH = '2025-03';

test('export a month with only the crypto bookings', async ({ page }) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	await page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		const booking = (/** @type {string} */ account, taxKey = '') => ({
			account,
			taxKey,
			confirmedAt: '2025-04-01T10:00:00.000Z'
		});
		const bank = await e2e.addAccount({
			source: 'hibiscus',
			sourceAccountId: '0011',
			ibanLast4: '0011',
			name: 'Konto A',
			currency: 'EUR',
			ledgerAccount: '1200'
		});
		const exchange = await e2e.addAccount({
			source: 'kraken',
			sourceAccountId: 'boerse:EUR',
			ibanLast4: '',
			name: 'Börse Beispiel',
			currency: 'EUR',
			kind: 'exchange',
			ledgerAccount: '1340'
		});
		const wallet = await e2e.addAccount({
			source: 'evm',
			sourceAccountId: 'wallet:ETH',
			ibanLast4: '',
			name: 'Wallet Beispiel',
			currency: 'EUR',
			kind: 'wallet',
			asset: 'ETH',
			decimals: 18,
			ledgerAccount: '1341'
		});
		const valuation = {
			rate: '2000',
			currency: 'EUR',
			source: 'coingecko',
			at: '2025-03-05T00:00:00Z'
		};
		for (const tx of [
			// On the bank, no account yet: blocks all bookings, not the crypto part.
			{
				accountId: bank.id,
				source: 'hibiscus',
				bookedOn: '2025-03-03',
				amountCents: -5950,
				counterparty: 'Stromwerk Test AG',
				purpose: 'Abschlag'
			},
			{
				accountId: wallet.id,
				source: 'evm',
				bookedOn: '2025-03-05',
				amountCents: -1000,
				counterparty: 'Wolkenfabrik Hosting GmbH',
				asset: 'ETH',
				decimals: 18,
				quantity: '-5000000000000000',
				valuation,
				booking: booking('4930', '9')
			},
			{
				accountId: exchange.id,
				source: 'kraken',
				bookedOn: '2025-03-15',
				amountCents: 321,
				movement: 'reward',
				purpose: 'Staking',
				booking: booking('8100')
			},
			{
				accountId: bank.id,
				source: 'hibiscus',
				bookedOn: '2025-03-10',
				amountCents: -10000,
				counterparty: 'Börse Beispiel',
				purpose: 'Einzahlung',
				booking: booking('1360')
			},
			{
				accountId: exchange.id,
				source: 'kraken',
				bookedOn: '2025-03-10',
				amountCents: 10000,
				counterparty: 'Konto A',
				purpose: 'Einzahlung',
				booking: booking('1360')
			}
		]) {
			await e2e.addTransaction({ currency: 'EUR', ...tx });
		}
	});

	const nav = page.getByRole('navigation');
	await nav.getByRole('link', { name: 'Export' }).click();
	await expect(page.getByTestId('export-month-select')).toHaveValue(MONTH);
	// All bookings, the default: the bank booking without an account blocks.
	await expect(page.getByTestId('export-scope')).toHaveValue('all');
	await expect(page.getByTestId('export-summary')).toContainText('5 Buchungen');
	await page.getByTestId('export-ack').check();
	await expect(page.getByTestId('export-download')).toBeDisabled();

	await page.getByTestId('export-scope').selectOption('crypto');
	await expect(page.getByTestId('export-scope-hint')).toContainText('Wallets und Börsenkonten');
	await expect(page.getByTestId('export-scope-hint')).toContainText('gegen Geldtransit');
	await expect(page.getByTestId('export-summary')).toContainText('3 Buchungen');
	await expect(page.getByTestId('export-summary')).toContainText('2 Kontoauszüge');
	await expect(page.getByTestId('export-download')).toBeEnabled();
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByTestId('export-download').click()
	]);
	expect(download.suggestedFilename()).toBe(`DATEV_${MONTH}_Krypto.zip`);
	const zip = unzipSync(new Uint8Array(await readFile(await download.path())));
	const batch = new TextDecoder('windows-1252').decode(
		zip[`DATEV/EXTF_Buchungsstapel_${MONTH}.csv`]
	);
	const lines = batch
		.split('\r\n')
		.slice(2)
		.filter(Boolean)
		.map((l) => {
			const f = l.split(';');
			return [f[0], f[6], f[7]];
		});
	// Konto, Gegenkonto: the wallet's payment, the transfer on the exchange's side via Geldtransit, the reward.
	expect(lines).toEqual([
		['10,00', '1341', '4930'],
		['100,00', '1340', '1360'],
		['3,21', '1340', '8100']
	]);
	expect(batch).not.toContain('Stromwerk');
	expect(Object.keys(zip).filter((f) => f.startsWith('Kontoauszuege/'))).toEqual([
		`Kontoauszuege/KA-${MONTH}-1340_Boerse_Beispiel.pdf`,
		`Kontoauszuege/KA-${MONTH}-1341_Wallet_Beispiel.pdf`
	]);
	const overview = strFromU8(zip[`Uebersicht_${MONTH}_Krypto.csv`]);
	expect(overview).toContain('nicht in diesem Paket');
	expect(overview).toContain('gegen das Geldtransitkonto 1360 buchen');
	expect(overview).not.toContain('Stromwerk');

	// The Verlauf says the package held crypto bookings only.
	await page.getByTestId('footer-verlauf').click();
	await page.locator('[data-testid="verlauf-filter"][data-group="entscheidungen"]').click();
	await expect(
		page
			.getByTestId('verlauf-event')
			.filter({ hasText: 'DATEV-Export' })
			.getByTestId('verlauf-text')
	).toHaveText(`DATEV-Export ${MONTH}: 3 Buchungen, 0 Belege · Nur Krypto-Buchungen`);

	// The choice is kept in this browser.
	await page.reload();
	await page.getByRole('button', { name: 'Mit gespeichertem Passkey entsperren' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	await nav.getByRole('link', { name: 'Export' }).click();
	await expect(page.getByTestId('export-scope')).toHaveValue('crypto');
});
