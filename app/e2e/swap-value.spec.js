// A swap over a swap service (issue #1115): XMR out of one own wallet, BTC
// into another, linked by hand as one swap. The BTC side values it; the XMR
// side, without a rate before, gets its rate derived from the swap. Made-up
// wallets and amounts.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

/** @param {import('@playwright/test').Page} page @param {string} name */
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name });

test('a linked swap is valued from the BTC side; the XMR side gets a derived rate', async ({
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
		const xmr = await e2e.addAccount({
			source: 'monero',
			name: 'Wallet XMR Beispiel',
			asset: 'XMR'
		});
		const btc = await e2e.addAccount({
			source: 'bitcoin',
			name: 'Wallet BTC Beispiel',
			asset: 'BTC'
		});
		await e2e.addTransaction({
			accountId: xmr.id,
			bookedOn: '2026-03-04',
			bookedAt: '2026-03-04T10:00:00Z',
			source: 'monero',
			movement: 'transfer',
			counterparty: 'Tauschdienst Beispiel',
			purpose: 'Gesendet · Tx aaaaaaaa…aaaa',
			amountCents: 0,
			currency: 'EUR',
			asset: 'XMR',
			quantity: '-500000000000',
			decimals: 12,
			valuation: null,
			rateMissing: { reason: 'no rate found for XMR on 2026-03-04' }
		});
		await e2e.addTransaction({
			accountId: btc.id,
			bookedOn: '2026-03-04',
			bookedAt: '2026-03-04T10:20:00Z',
			source: 'bitcoin',
			movement: 'transfer',
			counterparty: 'bc1q-beispiel',
			purpose: 'Empfangen · Tx bbbbbbbb…bbbb',
			amountCents: 7200,
			currency: 'EUR',
			asset: 'BTC',
			quantity: '120000',
			decimals: 8,
			valuation: {
				rate: '60000',
				currency: 'EUR',
				source: 'coingecko',
				at: '2026-03-04T00:00:00Z'
			}
		});
	});

	await tab(page, 'Zahlungen').click();
	await page.getByTestId('filter-all').click();
	const row = page.getByTestId('transaction').filter({ hasText: 'Tauschdienst Beispiel' });
	await expect(row).toContainText('Kurs fehlt');
	await row.click();
	const detail = page.getByTestId('tx-detail');
	await detail.getByTestId('tx-alt-toggle').click();
	await detail.getByTestId('tx-link-swap').click();
	const choice = detail
		.getByTestId('tx-link-transfer-choice')
		.filter({ hasText: 'Wallet BTC Beispiel' });
	await choice.getByTestId('tx-link-transfer-pick').click();

	// Valued from the BTC side: 72,00 EUR, 144 EUR per XMR, derived.
	await expect(detail.getByTestId('tx-rate-missing')).toHaveCount(0);
	await expect(detail).toContainText(/72,00\sEUR/);
	await expect(detail.getByTestId('tx-detail-valuation')).toContainText(
		'aus dem Tausch abgeleitet'
	);
	await expect(detail.getByTestId('tx-swap-value')).toContainText('BTC-Seite');
	// No market rate of its own: this side cannot value the swap.
	await expect(detail.getByTestId('tx-swap-value-here')).toHaveCount(0);

	// Unlinked, it has no rate again.
	await detail.getByTestId('tx-not-transfer').click();
	await expect(detail.getByTestId('tx-rate-missing')).toContainText('Kurs fehlt');
	await detail.getByTestId('tx-detail-close').click();
});
