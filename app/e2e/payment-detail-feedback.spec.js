// A click in a payment's detail never ends in silence: what went wrong
// stands in the status line at the panel's foot, in view wherever the person
// has scrolled to, and can be closed; a decision shows at once and leaves
// the buttons ready for the next one. Made-up data.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

/** @param {import('@playwright/test').Page} page @param {string} name */
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name });

test('the status line of a payment: an error in view, a decision at once', async ({ page }) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	await page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		await e2e.addTransaction({
			bookedOn: '2026-07-02',
			source: 'ethereum',
			movement: 'transfer',
			counterparty: 'Beispiel Token-Projekt',
			purpose: 'Empfangen · Tx 0xcdcdcdcd…cdcd',
			amountCents: 0,
			currency: 'EUR',
			asset: 'NEW',
			quantity: '140000000000000000000',
			decimals: 18,
			valuation: null,
			rateMissing: { reason: 'no rate found for NEW on 2026-07-02' }
		});
		await e2e.addTransaction({
			bookedOn: '2026-07-03',
			counterparty: 'Stromwerk Test AG',
			purpose: 'Abschlag Juli',
			amountCents: -1234,
			currency: 'EUR'
		});
	});

	await tab(page, 'Zahlungen').click();
	await page.getByTestId('filter-all').click();
	const row = (/** @type {string} */ text) =>
		page.getByTestId('transaction').filter({ hasText: text });
	const detail = page.getByTestId('tx-detail');

	// What is no rate: refused, and the reason stays in view at the panel's foot.
	await row('Beispiel Token-Projekt').click();
	await detail.getByTestId('tx-rate-input').fill('kein Kurs');
	await detail.getByTestId('rate-origin-from').selectOption('other');
	await detail.getByTestId('rate-origin-note').fill('Beispielkurs');
	await detail.getByTestId('tx-rate-save').click();
	const status = detail.getByTestId('tx-detail-status');
	await expect(status.getByTestId('tx-detail-error')).not.toBeEmpty();
	await expect(status).toBeInViewport();
	await detail.getByTestId('tx-detail-close').scrollIntoViewIfNeeded();
	await expect(status).toBeInViewport();
	// The buttons are ready again, and the line can be closed.
	await expect(detail.getByTestId('tx-rate-save')).toBeEnabled();
	await status.getByTestId('tx-detail-error-close').click();
	await expect(status).toHaveCount(0);
	// The next try clears nothing it should keep: a rate is taken.
	await detail.getByTestId('tx-rate-input').fill('1,5');
	await detail.getByTestId('tx-rate-save').click();
	await expect(detail.getByTestId('tx-rate-missing')).toHaveCount(0);
	await expect(status).toHaveCount(0);
	await detail.getByTestId('tx-detail-close').click();

	// A decision shows at once, and the next one can follow it.
	await row('Stromwerk Test AG').click();
	await detail.getByTestId('tx-alt-toggle').click();
	await detail.getByTestId('tx-bank-fee').click();
	await expect(detail.getByTestId('tx-detail-no-receipt')).toContainText('Bankgebühr');
	const again = detail.getByRole('button', { name: 'Doch einen Beleg zuordnen' });
	await expect(again).toBeEnabled();
	await again.click();
	await expect(detail.getByTestId('tx-detail-no-receipt')).toHaveCount(0);
	await expect(status).toHaveCount(0);

	// "Übernehmen" is off for a reason, and the reason is said: no account,
	// one that is none, and – once taken over – nothing changed.
	const off = detail.getByTestId('tx-booking-off');
	await detail.getByTestId('tx-booking-account').fill('');
	await expect(detail.getByTestId('tx-booking-confirm')).toBeDisabled();
	await expect(off).toContainText('Trag ein Konto ein');
	await detail.getByTestId('tx-booking-account').fill('x');
	await expect(off).toContainText('nicht gültig');
	await detail.getByTestId('tx-booking-account').fill('4240');
	await expect(off).toHaveCount(0);
	await detail.getByTestId('tx-booking-confirm').click();
	await expect(detail.getByTestId('tx-booking-confirmed')).toBeVisible();
	await expect(detail.getByTestId('tx-booking-confirm')).toBeDisabled();
	await expect(off).toContainText('Nichts geändert');
});
