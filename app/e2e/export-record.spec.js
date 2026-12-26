// What a DATEV export contained is kept (#1238): the export page compares the
// month with its last export and names what changed since – record and warn,
// no lock. Every booking is made up.
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

test('a month exported before says what changed since, and exports again when asked', async ({
	page
}) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	const txId = await page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		const bank = await e2e.addAccount({
			source: 'hibiscus',
			sourceAccountId: '0042',
			ibanLast4: '0042',
			name: 'Geschäftskonto Test',
			currency: 'EUR',
			ledgerAccount: '1200'
		});
		const tx = await e2e.addTransaction({
			accountId: bank.id,
			source: 'hibiscus',
			currency: 'EUR',
			bookedOn: '2025-03-12',
			amountCents: -2200,
			counterparty: 'Wolkenfabrik Hosting GmbH',
			purpose: 'Rechnung Beispiel',
			bookingType: 'Überweisung',
			booking: { account: '4930', taxKey: '', confirmedAt: '2025-04-01T10:00:00.000Z' }
		});
		return tx.id;
	});

	await page.getByRole('navigation').getByRole('link', { name: 'Export' }).click();
	await expect(page.getByTestId('export-month-select')).toHaveValue('2025-03');
	const record = page.getByTestId('export-record');
	const button = page.getByTestId('export-download');
	// Never exported: nothing to compare with.
	await expect(record).toHaveCount(0);
	await expect(button).toHaveText('DATEV-Export herunterladen');

	/** Confirm the notice, download, and give the Buchungsstapel's booking lines. */
	const exportMonth = async () => {
		await page.getByTestId('export-ack').check();
		const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
		const zip = unzipSync(new Uint8Array(await readFile(await download.path())));
		const batch = new TextDecoder('windows-1252').decode(
			zip['DATEV/EXTF_Buchungsstapel_2025-03.csv']
		);
		return batch.split('\r\n').slice(2).filter(Boolean);
	};

	const first = await exportMonth();
	expect(first).toHaveLength(1);
	expect(first[0].split(';').slice(0, 2)).toEqual(['22,00', '"H"']);

	// Exported, and unchanged since.
	await expect(record).toHaveAttribute('data-state', 'same');
	await expect(page.getByTestId('export-record-same')).toContainText('1 Zeilen');
	await expect(button).toHaveText('Erneut exportieren');

	// The booking changes after the export: the page says what a new export would hold instead.
	await page.evaluate(
		async (id) =>
			/** @type {any} */ (window).__belegeE2E.updateTransaction(id, { amountCents: -2500 }),
		txId
	);
	await expect(record).toHaveAttribute('data-state', 'changed');
	const difference = page.getByTestId('export-record-difference');
	await expect(difference).toHaveCount(1);
	await expect(difference).toHaveAttribute('data-what', 'changed');
	await expect(difference).toContainText('Wolkenfabrik Hosting GmbH');
	await expect(difference).toContainText('1200 / 4930');
	await expect(difference.locator('[data-field="amountCents"]')).toHaveText(
		/Betrag: 22,00\sEUR H → 25,00\sEUR H/
	);
	// Before a new import the old batch is to be deleted in DATEV (#1240).
	await expect(page.getByTestId('export-record-again')).toContainText('festgeschrieben');

	// Nothing is locked: the person exports again, and both exports stay on record.
	const second = await exportMonth();
	expect(second[0].split(';').slice(0, 2)).toEqual(['25,00', '"H"']);
	await expect(record).toHaveAttribute('data-state', 'same');
	const history = page.getByTestId('export-record-history');
	await history.locator('summary').click();
	await expect(history.locator('li')).toHaveCount(2);
	await expect(history.locator('li').first()).toContainText(/SHA-256 [0-9a-f]{64}/);

	// The record lies in the sealed books, not in the browser's open storage.
	const open = await page.evaluate(() =>
		Object.keys(localStorage)
			.map((k) => `${k}=${localStorage.getItem(k)}`)
			.join('\n')
	);
	const digest = /SHA-256 ([0-9a-f]{64})/.exec(
		(await history.locator('li').first().textContent()) ?? ''
	)?.[1];
	expect(digest).toBeTruthy();
	expect(open).not.toContain(String(digest));
	expect(open).not.toMatch(/"lines"|tx:/);

	// Kept across a reload: the comparison comes from the books.
	await page.reload();
	await page.getByTestId('passkey-unlock').click();
	await expect(record).toHaveAttribute('data-state', 'same');
});
