// The year's statements from the export icon on Zahlungen (#1193), end to
// end: two made-up bank accounts, one with bookings in 2025, one with its
// only booking in 2024 – it gets a statement too, as the confirmation of its
// balance. All accounts as one ZIP, the chosen account as one PDF. Every
// name and amount is made up.
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

test('yearly statements of all accounts, also one without a booking in the year', async ({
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
		const common = {
			currency: 'EUR',
			counterpartyIban: '',
			endToEndId: '',
			bankCode: '',
			source: 'camt',
			counterparty: 'Wolkenfabrik Hosting GmbH',
			purpose: 'Rechnung 1'
		};
		const a = await e2e.addAccount({
			source: 'camt',
			sourceAccountId: 'DE00000000000000000001',
			ibanLast4: '0001',
			name: 'Account A',
			currency: 'EUR',
			ledgerAccount: '1200'
		});
		const b = await e2e.addAccount({
			source: 'camt',
			sourceAccountId: 'DE00000000000000000002',
			ibanLast4: '0002',
			name: 'Account B',
			currency: 'EUR',
			ledgerAccount: '1201',
			decimals: 2,
			balance: '25.00',
			balanceOn: '2026-12-01'
		});
		for (const [id, accountId, day, cents] of [
			['y-1', a.id, '2025-02-10', -1234],
			['y-2', a.id, '2025-08-20', 5000],
			['y-3', b.id, '2024-11-05', 2500]
		])
			await e2e.addTransaction({
				...common,
				accountId,
				sourceId: id,
				bookedOn: day,
				valueDate: day,
				amountCents: cents
			});
	});

	await page.getByRole('navigation').getByRole('link', { name: 'Zahlungen' }).click();
	await page.getByTestId('payments-export').click();
	await expect(page.getByTestId('payments-export-menu')).toBeVisible();
	await page.getByTestId('payments-export-year').selectOption('2025');

	const zipDownload = page.waitForEvent('download');
	await page.getByTestId('payments-export-year-all').click();
	const zip = await zipDownload;
	expect(zip.suggestedFilename()).toBe('Jahresauszuege_2025.zip');
	const files = unzipSync(new Uint8Array(await readFile(/** @type {string} */ (await zip.path()))));
	expect(Object.keys(files).sort()).toEqual([
		'Jahresauszug_KJ-2025-1200_Account_A.pdf',
		'Jahresauszug_KJ-2025-1201_Account_B.pdf'
	]);
	for (const bytes of Object.values(files))
		expect(new TextDecoder('latin1').decode(bytes.subarray(0, 5))).toBe('%PDF-');
	await expect(page.getByTestId('payments-export-note')).toContainText('2 Jahresauszüge');

	// The chosen account's own statement of the year.
	await page.keyboard.press('Escape');
	const accountB = await page
		.getByTestId('account-filter')
		.locator('option', { hasText: 'Account B' })
		.getAttribute('value');
	await page.getByTestId('account-filter').selectOption(/** @type {string} */ (accountB));
	await page.getByTestId('payments-export').click();
	const pdfDownload = page.waitForEvent('download');
	await page.getByTestId('payments-export-year-one').click();
	const pdf = await pdfDownload;
	expect(pdf.suggestedFilename()).toBe('Jahresauszug_KJ-2025-1201_Account_B.pdf');
	const bytes = await readFile(/** @type {string} */ (await pdf.path()));
	expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
});

test('a crypto account without a closing rate: named with the reason before anything is made', async ({
	page
}) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	// Wallet A still holds something at the end of 2025, Wallet B nothing: a rate for it is not needed.
	await page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		for (const [name, address, ledgerAccount, amounts] of [
			['Wallet A', 'f1madeupwalletaaaaaaaaaaaaaaaaaaaaaaaaaa', '1520', ['12500000000000000000']],
			[
				'Wallet B',
				'f1madeupwalletbbbbbbbbbbbbbbbbbbbbbbbbbb',
				'1521',
				['1000000000000000000', '-1000000000000000000']
			]
		]) {
			const account = await e2e.addAccount({
				source: 'filecoin',
				sourceAccountId: `${address}:FIL`,
				ibanLast4: '',
				name,
				currency: 'EUR',
				kind: 'wallet',
				asset: 'FIL',
				decimals: 18,
				walletAddress: address,
				ledgerAccount,
				balance: name === 'Wallet A' ? '12.5' : '0',
				balanceOn: '2026-01-02'
			});
			for (const [i, quantity] of amounts.entries())
				await e2e.addTransaction({
					currency: 'EUR',
					counterpartyIban: '',
					endToEndId: '',
					bankCode: '',
					accountId: account.id,
					source: 'filecoin',
					sourceId: `${ledgerAccount}-${i}`,
					bookedOn: `2025-0${i + 3}-01`,
					bookedAt: `2025-0${i + 3}-01T10:00:00Z`,
					amountCents: i ? -400 : 5000,
					counterparty: 'f1madeupsender',
					purpose: 'made up',
					movement: 'transfer',
					asset: 'FIL',
					quantity,
					decimals: 18,
					valuation: {
						rate: '4',
						currency: 'EUR',
						source: 'kraken',
						at: `2025-0${i + 3}-01T10:00:00Z`
					},
					rateMissing: null
				});
		}
	});

	await page.getByRole('navigation').getByRole('link', { name: 'Zahlungen' }).click();
	await page.getByTestId('payments-export').click();
	await page.getByTestId('payments-export-year').selectOption('2025');

	/** @type {string[]} */
	const made = [];
	page.on('download', (d) => made.push(d.suggestedFilename()));
	await page.getByTestId('payments-export-year-all').click();
	const question = page.getByTestId('payments-export-unvalued');
	const named = page.getByTestId('payments-export-unvalued-account');
	await expect(named).toHaveCount(1);
	await expect(named).toContainText('Wallet A');
	await expect(named).toContainText('keine Bridge verbunden');

	// Asked again: still no bridge, so the question stands again, and the menu with it.
	await page.getByTestId('payments-export-again').click();
	await expect(named).toHaveCount(1);
	await expect(page.getByTestId('payments-export-menu')).toBeVisible();
	expect(made).toEqual([]);

	const download = page.waitForEvent('download');
	await page.getByTestId('payments-export-anyway').click();
	const zip = await download;
	expect(zip.suggestedFilename()).toBe('Jahresauszuege_2025.zip');
	const files = unzipSync(new Uint8Array(await readFile(/** @type {string} */ (await zip.path()))));
	expect(Object.keys(files)).toHaveLength(2);
	await expect(question).toHaveCount(0);
	await expect(page.getByTestId('payments-export-note')).toContainText('2 Jahresauszüge');
});
