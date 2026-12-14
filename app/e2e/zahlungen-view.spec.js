// Zahlungen keeps what it shows while the books are open: the receipt filter
// survives a visit to another tab, a sum on Home that leads to its bookings
// still sets its own filter, and the next unlock starts again with "Nur ohne
// Beleg". In memory only (zahlungen/view.js). Made-up bookings.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

const day = new Date().toISOString().slice(0, 10);
const BOOKINGS = [
	{ counterparty: 'Kundin Beispiel AG', amountCents: 500_00, source: 'hibiscus' },
	{ counterparty: 'Wolkenfabrik Hosting GmbH', amountCents: -12_34, source: 'hibiscus' }
];

test('Zahlungen keeps its filter across tabs; a link from Home wins', async ({ page }) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E Ansicht');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	await page.evaluate(
		async ({ bookings, day }) => {
			const e2e = /** @type {any} */ (window).__belegeE2E;
			for (const b of bookings) await e2e.addTransaction({ bookedOn: day, purpose: 'Test', ...b });
		},
		{ bookings: BOOKINGS, day }
	);
	await page.reload();
	await page.getByTestId('passkey-unlock').click();

	const nav = page.getByRole('navigation');
	const all = page.getByTestId('filter-all');
	const withoutReceipt = page.getByTestId('filter-without-receipt');
	const withoutAccount = page.getByTestId('filter-without-account');

	await nav.getByRole('link', { name: 'Zahlungen' }).click();
	await expect(withoutReceipt).toHaveAttribute('aria-pressed', 'true');
	await all.click();
	await expect(all).toHaveAttribute('aria-pressed', 'true');

	// Another tab and back: still "Alle".
	await nav.getByRole('link', { name: 'Integrationen' }).click();
	await expect(page).toHaveURL(/\/integrationen/);
	await nav.getByRole('link', { name: 'Zahlungen' }).click();
	await expect(all).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByTestId('transaction')).toHaveCount(BOOKINGS.length);

	// "Ohne Konto", then a sum on Home: the link's filter wins.
	await withoutAccount.click();
	await expect(withoutAccount).toHaveAttribute('aria-pressed', 'true');
	await nav.getByRole('link', { name: 'Home', exact: true }).click();
	await page.getByTestId('home-totals').getByTestId('totals-bank-expenses').click();
	await expect(page.getByTestId('flow-filter')).toHaveAttribute('data-flow', 'bank-expenses');
	await expect(all).toHaveAttribute('aria-pressed', 'true');
	await expect(page.getByTestId('transaction')).toHaveCount(1);

	// Locked and opened again (from another tab, not the link): the default.
	await nav.getByRole('link', { name: 'Integrationen' }).click();
	await expect(page).toHaveURL(/\/integrationen/);
	await page.reload();
	await page.getByTestId('passkey-unlock').click();
	await nav.getByRole('link', { name: 'Zahlungen' }).click();
	await expect(withoutReceipt).toHaveAttribute('aria-pressed', 'true');
});
