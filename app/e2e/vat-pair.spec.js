// A fee and its VAT that the bank books as two lines (#927): the payment shows
// the pair with the sum and the rate, one click books both, the other payment
// shows it too, and the DATEV export has one gross line with BU 9. "Paar
// aufheben" gives back two plain bookings. Every name and amount is made up.
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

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
	return new TextDecoder('windows-1252')
		.decode(zip['DATEV/EXTF_Buchungsstapel_2026-10.csv'])
		.split('\r\n')
		.slice(2)
		.filter(Boolean)
		.map((l) => l.split(';'));
}

test('a fee and its VAT line: recognised, booked as one, exported gross, undone', async ({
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
		const bank = await e2e.addAccount({
			source: 'hibiscus',
			sourceAccountId: '0011',
			ibanLast4: '0011',
			name: 'Konto A',
			currency: 'EUR',
			ledgerAccount: '1200'
		});
		const base = { accountId: bank.id, source: 'hibiscus', currency: 'EUR' };
		await e2e.addTransaction({
			...base,
			bookedOn: '2026-10-31',
			amountCents: -1234,
			counterparty: 'Musterbank Kontoführung',
			purpose: 'Abschluss per 31.10.',
			bookingType: 'Abschluss'
		});
		await e2e.addTransaction({
			...base,
			bookedOn: '2026-10-31',
			amountCents: -234,
			counterparty: 'Musterbank Umsatzsteuer',
			purpose: '19 % Umsatzsteuer auf EUR 12,34 – Abrechnung per 31.10.',
			bookingType: 'Abschluss'
		});
		await e2e.runMatching();
	});

	await page.getByRole('navigation').getByRole('link', { name: 'Zahlungen' }).click();
	await page.getByTestId('year-switch').selectOption('2026');
	await page.getByTestId('filter-all').click();
	await page.getByTestId('transaction').filter({ hasText: 'Musterbank Umsatzsteuer' }).click();
	const detail = page.getByTestId('tx-detail');
	const pair = detail.getByTestId('tx-vat-pair');
	await expect(pair).toHaveAttribute('data-state', 'suggested');
	await expect(pair).toHaveAttribute('data-role', 'tax');
	await expect(pair.getByTestId('tx-vat-pair-sum')).toContainText('19 %');
	await expect(pair.getByTestId('tx-vat-pair-sum')).toContainText('14,68');
	await expect(pair.getByTestId('tx-vat-pair-mode-gross')).toBeChecked();
	await expect(pair).toContainText('mit der Steuerberatung prüfen');

	await pair.getByTestId('tx-vat-pair-confirm').click();
	await expect(pair).toHaveAttribute('data-state', 'confirmed');
	await expect(detail.getByTestId('tx-booking')).toHaveAttribute('data-confirmed', 'true');

	// The fee shows the same pair.
	await pair.getByTestId('tx-vat-pair-other').click();
	const feePair = page.getByTestId('tx-detail').getByTestId('tx-vat-pair');
	await expect(feePair).toHaveAttribute('data-role', 'fee');
	await expect(feePair).toHaveAttribute('data-state', 'confirmed');
	await page.getByTestId('tx-detail').getByTestId('tx-detail-close').click();

	// One line: gross, bank against the fee account, BU 9, the day, a text that names both.
	const lines = await exportOctober(page);
	expect(lines).toHaveLength(1);
	expect(lines[0].slice(0, 2)).toEqual(['14,68', '"H"']);
	expect(lines[0].slice(6, 10)).toEqual(['1200', '4970', '"9"', '3110']);
	expect(lines[0].join(';')).toContain('inkl. 19% USt');

	// Undone: two plain bookings again, the pair only suggested.
	await page.getByRole('navigation').getByRole('link', { name: 'Zahlungen' }).click();
	await page.getByTestId('filter-all').click();
	await page.getByTestId('transaction').filter({ hasText: 'Musterbank Kontoführung' }).click();
	const again = page.getByTestId('tx-detail').getByTestId('tx-vat-pair');
	await again.getByTestId('tx-vat-pair-lift').click();
	await expect(again).toHaveAttribute('data-state', 'suggested');
	await expect(page.getByTestId('tx-detail').getByTestId('tx-booking')).toHaveAttribute(
		'data-confirmed',
		'false'
	);
});
