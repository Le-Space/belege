// Crypto holdings at the balance-sheet date (#1193), end to end: two made-up
// wallets in the books – Wallet A with 12,5 FIL, Wallet B with 1.000 USDC –
// the page "Krypto-Bestände zum Stichtag" from the export menu on Zahlungen. No
// bridge in this run, so no rate is asked: the page says so, the rates are
// set by hand with a reason (made-up figures), and the table shows the
// quantity, the value to recognise (lower of cost and market) and the
// write-down. FIFO is the default; the method chosen in Einstellungen →
// Buchhaltung is kept in the sealed settings, survives a reload and is the
// one the Bestandsliste uses (#1224). Every address, amount and rate is made up.
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';
import { openSettings } from './settings.js';

const FIL_ADDRESS = 'f1madeupwalletaaaaaaaaaaaaaaaaaaaaaaaaaa';
const EVM = '0x00000000000000000000000000000000000000b0';

test('the holdings at the balance-sheet date with rates set by hand', async ({ page }) => {
	// Two downloads and a reload with unlock: more than the default on a busy runner.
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
				walletAddress: FIL_ADDRESS,
				ledgerAccount: '1520'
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
				walletAddress: EVM,
				ledgerAccount: '1521'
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
	await page.getByTestId('payments-export-holdings').click();
	await expect(page).toHaveURL(/\/bestaende/);

	// The year whose balance-sheet date has passed; Berlin's end of the day, also in UTC.
	await page.getByTestId('holdings-year').selectOption('2025');
	await expect(page.getByTestId('holdings-cutoff')).toContainText('2025-12-31T22:59:59Z');
	await expect(page.getByTestId('holdings-cutoff')).toContainText('Europe/Berlin');
	await expect(page.getByTestId('holdings-blocked')).toContainText('Keine Bridge');
	await expect(page.getByTestId('holdings-row')).toHaveCount(2);
	await expect(page.getByTestId('holdings-missing-rate')).toHaveCount(2);
	await expect(page.getByTestId('holdings-quantity').first()).toContainText('12,5');

	// Made-up rates by hand, each with its reason.
	const manual = page.getByTestId('holdings-manual');
	await manual.getByTestId('holdings-manual-asset').selectOption('FIL');
	await manual.getByTestId('holdings-manual-rate-input').fill('3,20');
	await manual.getByTestId('holdings-manual-reason').fill('erfundener Kurs für den Test');
	await manual.getByTestId('holdings-manual-save').click();
	await manual.getByTestId('holdings-manual-asset').selectOption('USDC');
	await manual.getByTestId('holdings-manual-rate-input').fill('0,95');
	await manual.getByTestId('holdings-manual-reason').fill('erfundener Kurs für den Test');
	await manual.getByTestId('holdings-manual-save').click();
	await expect(page.getByTestId('holdings-manual-rate')).toHaveCount(2);
	await expect(page.getByTestId('holdings-missing-rate')).toHaveCount(0);

	// FIL: cost 50,00 €, market 12,5 × 3,20 = 40,00 € → value 40,00 €, write-down 10,00 €.
	// USDC: cost 920,00 €, market 950,00 € → stays at cost.
	const values = page.getByTestId('holdings-value');
	await expect(values.nth(0)).toContainText('40,00');
	await expect(values.nth(1)).toContainText('920,00');
	await expect(page.getByTestId('holdings-change').first()).toContainText('Abschreibung 10,00');
	await expect(page.getByTestId('holdings-total-value')).toContainText('960,00');
	await expect(page.getByTestId('holdings-rate-source').first()).toContainText('von Hand');
	await expect(page.getByTestId('holdings-adviser')).toContainText('Steuerberatung');

	// The Bestandsliste: the CSV has the table's numbers, the PDF its number in the name.
	const [csv] = await Promise.all([
		page.waitForEvent('download'),
		page.getByTestId('holdings-csv').click()
	]);
	expect(csv.suggestedFilename()).toBe('Bestandsliste_2025-12-31.csv');
	const rows = (await readFile(/** @type {string} */ (await csv.path()), 'utf8'))
		.replace('\uFEFF', '')
		.trimEnd()
		.split('\r\n')
		.map((r) => r.split(';'));
	const head = rows[0];
	const fil = Object.fromEntries(rows[1].map((v, i) => [head[i], v]));
	expect(fil).toMatchObject({
		bestandsliste: 'BL-2025-12-31',
		stichtag_utc: '2025-12-31T22:59:59Z',
		konto: 'Wallet A',
		menge: '12,5',
		kurs_eur: '3,20',
		kurs_grundlage: 'manual',
		kurs_begruendung: 'erfundener Kurs für den Test',
		ak_eur: '50,00',
		ansatz_eur: '40,00',
		abschreibung_jetzt_eur: '10,00'
	});
	const [pdf] = await Promise.all([
		page.waitForEvent('download'),
		page.getByTestId('holdings-pdf').click()
	]);
	expect(pdf.suggestedFilename()).toBe('Bestandsliste_2025-12-31.pdf');
	const bytes = await readFile(/** @type {string} */ (await pdf.path()));
	expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
	expect(bytes.toString('latin1')).toContain('pdfaid:part');

	// The DATEV lines (#1221): none until the two accounts are saved – in Einstellungen →
	// Buchhaltung (#1230), prefilled with the SKR 03 proposal, booked only once saved.
	await expect(page.getByTestId('holdings-datev-state')).toContainText('noch nicht gespeichert');
	await expect(page.getByTestId('holdings-datev')).toBeDisabled();
	await page.getByTestId('holdings-accounts-link').click();
	await expect(page).toHaveURL(/\/einstellungen\/buchhaltung/);
	const valuation = page.locator('[data-testid="year-end-kind"][data-kind="valuation"]');
	await expect(valuation).toHaveAttribute('data-saved', 'no');
	await expect(page.getByTestId('year-end-valuation-writeDown')).toHaveValue('4880');
	await expect(page.getByTestId('year-end-valuation-writeUp')).toHaveValue('2715');
	await expect(valuation.getByTestId('year-end-proposal').first()).toContainText('SKR 03');
	// The general save confirms no proposal.
	await page.getByTestId('matching-save').click();
	await expect(page.getByTestId('matching-saved')).toBeVisible();
	await expect(valuation).toHaveAttribute('data-saved', 'no');
	await page.getByTestId('year-end-confirm').click();
	await expect(page.getByTestId('year-end-done')).toBeVisible();
	await expect(valuation).toHaveAttribute('data-saved', 'yes');
	await page.goBack();
	await expect(page).toHaveURL(/\/bestaende/);
	await page.getByTestId('holdings-year').selectOption('2025');
	await expect(page.getByTestId('holdings-datev-state')).toContainText('BL-2025-12-31');
	const [datev] = await Promise.all([
		page.waitForEvent('download'),
		page.getByTestId('holdings-datev').click()
	]);
	expect(datev.suggestedFilename()).toBe('EXTF_Buchungsstapel_Bewertung_BL-2025-12-31.csv');
	const stapel = (await readFile(/** @type {string} */ (await datev.path()))).toString('latin1');
	const lines = stapel.trimEnd().split('\r\n');
	// Header, headings, one line: FIL written down by 10,00 € against 4880, the rate by hand named.
	expect(lines).toHaveLength(3);
	expect(lines[2]).toMatch(
		/^10,00;"H";;;;;1520;4880;;3112;"BL-2025-12-31\/1";;;"Abschreibung FIL 31\.12\.2025 BL Z\. 1; Kurs manuell: /
	);
	expect(lines[2]).toContain('"Kurs manuell";"erfundener Kurs für den Test"');

	// FIFO unless the books chose otherwise (#1224); the method is a setting of the books,
	// in Einstellungen → Buchhaltung, which the Bestandsliste's own settings point to.
	await expect(page.getByTestId('holdings-method')).toContainText('FIFO');
	await page.getByTestId('holdings-settings-open').click();
	await expect(page.getByTestId('holdings-method-setting')).toContainText('Buchhaltung');
	await openSettings(page, 'buchhaltung');
	await expect(page.getByTestId('datev-cost-method')).toHaveValue('fifo');
	await page.getByTestId('datev-cost-method').selectOption('average');
	// a change is warned about: consistency, the tax adviser's call
	await expect(page.getByTestId('datev-cost-method-warning')).toContainText('Stetigkeit');
	await page.getByTestId('matching-save').click();
	await expect(page.getByTestId('matching-saved')).toBeVisible();
	await expect(page.getByTestId('datev-cost-method-warning')).toHaveCount(0);

	// Kept in the books, there after a reload, and the Bestandsliste reads it.
	await page.reload();
	await page.getByRole('button', { name: 'Mit gespeichertem Passkey entsperren' }).click();
	await expect(page.getByTestId('datev-cost-method')).toHaveValue('average');
	await page.getByTestId('tab-zahlungen').click();
	await page.getByTestId('payments-export').click();
	await page.getByTestId('payments-export-holdings').click();
	await page.getByTestId('holdings-year').selectOption('2025');
	await expect(page.getByTestId('holdings-method')).toContainText('gleitender Durchschnitt');
	await expect(page.getByTestId('holdings-total-value')).toContainText('960,00');
});
