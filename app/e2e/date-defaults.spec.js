// A page's default day must not replace a day the person has chosen: the
// settings the default waits for can arrive later than the first input. The
// reads of the settings are held here (`holdSettings`, an E2E hook), so the
// input always comes first – no race and no waiting for a time. Tagessalden:
// a day typed, a day cleared on purpose, and the default – yesterday in the
// books' time zone – while the field is left alone. Bestände: a day typed.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

/** @param {import('@playwright/test').Page} page */
async function openBooks(page) {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	// A made-up wallet: the export menu names both pages only with one.
	await page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		await e2e.addAccount({
			source: 'filecoin',
			sourceAccountId: 'f1madeupwalletaaaaaaaaaaaaaaaaaaaaaaaaaa:FIL',
			ibanLast4: '',
			name: 'Wallet A',
			currency: 'EUR',
			kind: 'wallet',
			asset: 'FIL',
			decimals: 18,
			walletAddress: 'f1madeupwalletaaaaaaaaaaaaaaaaaaaaaaaaaa'
		});
		await e2e.runMatching();
	});
	await page.getByTestId('tab-zahlungen').click();
	await page.getByTestId('payments-export').click();
}

/** @param {import('@playwright/test').Page} page */
const hold = (page) => page.evaluate(() => /** @type {any} */ (window).__belegeE2E.holdSettings());
/** @param {import('@playwright/test').Page} page */
const release = (page) =>
	page.evaluate(() => /** @type {any} */ (window).__belegeE2E.releaseSettings());

/** The day before today in a time zone. @param {string} timeZone */
function yesterdayIn(timeZone) {
	const today = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
	return new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

test('Tagessalden: a day typed before the settings are read stays', async ({ page }) => {
	await openBooks(page);
	await hold(page);
	await page.getByTestId('payments-export-daily').click();
	const input = page.getByTestId('daily-date-input');
	await input.fill('2025-02-15');
	await expect(page.getByTestId('daily-day-end')).toHaveCount(0);
	await release(page);
	// The day's view is there once the settings are read: for the day typed.
	await expect(page.getByTestId('daily-day-end')).toContainText('2025-02-15T22:59:59.999Z');
	await expect(input).toHaveValue('2025-02-15');
});

test('Tagessalden: a field cleared before the settings are read stays empty', async ({ page }) => {
	await openBooks(page);
	await hold(page);
	await page.getByTestId('payments-export-daily').click();
	const input = page.getByTestId('daily-date-input');
	await input.fill('2025-02-15');
	await input.fill('');
	await release(page);
	// The page reads two settings, one after the other; two writes, each with a
	// read of its own that began later, are done only after them.
	await page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		await e2e.putSetting('madeUp', 1);
		await e2e.putSetting('madeUp', 2);
	});
	await expect(input).toHaveValue('');
	await expect(page.getByTestId('daily-day-end')).toHaveCount(0);
	// The page is ready: a day typed now is shown.
	await input.fill('2025-02-15');
	await expect(page.getByTestId('daily-day-end')).toBeVisible();
});

test('Tagessalden: left alone, the day is yesterday in the books’ time zone', async ({ page }) => {
	await openBooks(page);
	// One of the two has another day than Berlin at any hour.
	const zone = ['Pacific/Kiritimati', 'Pacific/Pago_Pago'].find(
		(z) => yesterdayIn(z) !== yesterdayIn('Europe/Berlin')
	);
	expect(zone).toBeTruthy();
	await page.evaluate(
		(timeZone) => /** @type {any} */ (window).__belegeE2E.putSetting('holdings', { timeZone }),
		zone
	);
	await hold(page);
	await page.getByTestId('payments-export-daily').click();
	await expect(page.getByTestId('daily-date-input')).toBeVisible();
	await release(page);
	await expect(page.getByTestId('daily-day-end')).toContainText(String(zone));
	await expect(page.getByTestId('daily-date-input')).toHaveValue(
		yesterdayIn(/** @type {string} */ (zone))
	);
});

test('Bestände: a day typed before the settings are read stays', async ({ page }) => {
	await openBooks(page);
	await hold(page);
	await page.getByTestId('payments-export-holdings').click();
	const input = page.getByTestId('holdings-date-input');
	await input.fill('2025-06-30');
	await release(page);
	await expect(page.getByTestId('holdings-cutoff')).toContainText('2025-06-30T21:59:59Z');
	await expect(input).toHaveValue('2025-06-30');
});
