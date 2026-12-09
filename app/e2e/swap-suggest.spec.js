// A swap over a swap service, suggested (issue #1115): XMR out of one own
// wallet, BTC into another 20 minutes later. The booking detail suggests the
// pair; "Nein" keeps it from coming back, "Ja" links it as a swap. Made-up
// wallets and amounts.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

/** @param {import('@playwright/test').Page} page @param {string} name */
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name });

test('a suggested swap: declined once, then linked from the other side', async ({ page }) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	/** @param {string} day */
	const seed = (day) =>
		page.evaluate(async (d) => {
			const e2e = /** @type {any} */ (window).__belegeE2E;
			const accounts = await e2e.accounts();
			const xmr =
				accounts.find((/** @type {any} */ a) => a.asset === 'XMR') ??
				(await e2e.addAccount({ source: 'monero', name: 'Wallet XMR Beispiel', asset: 'XMR' }));
			const btc =
				accounts.find((/** @type {any} */ a) => a.asset === 'BTC') ??
				(await e2e.addAccount({ source: 'bitcoin', name: 'Wallet BTC Beispiel', asset: 'BTC' }));
			await e2e.addTransaction({
				accountId: xmr.id,
				bookedOn: d,
				bookedAt: `${d}T10:00:00Z`,
				source: 'monero',
				movement: 'transfer',
				counterparty: `Tauschdienst Beispiel ${d}`,
				counterpartyAddress: '8BeispielTauschdienstDepositAdresse',
				purpose: 'Gesendet',
				amountCents: -7500,
				currency: 'EUR',
				asset: 'XMR',
				quantity: '-500000000000',
				decimals: 12,
				valuation: { rate: '150', currency: 'EUR', source: 'coingecko', at: `${d}T00:00:00Z` }
			});
			await e2e.addTransaction({
				accountId: btc.id,
				bookedOn: d,
				bookedAt: `${d}T10:20:00Z`,
				source: 'bitcoin',
				movement: 'transfer',
				counterparty: `Eingang Beispiel ${d}`,
				purpose: 'Empfangen',
				amountCents: 7200,
				currency: 'EUR',
				asset: 'BTC',
				quantity: '120000',
				decimals: 8,
				valuation: { rate: '60000', currency: 'EUR', source: 'coingecko', at: `${d}T00:00:00Z` }
			});
		}, day);
	await seed('2026-03-04');

	await tab(page, 'Zahlungen').click();
	await page.getByTestId('filter-all').click();
	const detail = page.getByTestId('tx-detail');

	await page
		.getByTestId('transaction')
		.filter({ hasText: 'Tauschdienst Beispiel 2026-03-04' })
		.click();
	const offer = detail.getByTestId('tx-swap-offer');
	await expect(offer).toContainText('Sieht nach einem Tausch aus');
	await expect(offer).toContainText('20 Min. später auf Wallet BTC Beispiel');
	await detail.getByTestId('tx-swap-offer-no').click();
	await expect(offer).toHaveCount(0);
	await detail.getByTestId('tx-detail-close').click();
	// Not suggested from the other side either.
	await page.getByTestId('transaction').filter({ hasText: 'Eingang Beispiel 2026-03-04' }).click();
	await expect(detail.getByTestId('tx-swap-offer')).toHaveCount(0);
	await detail.getByTestId('tx-detail-close').click();

	// A second swap, a day later: confirmed from the incoming side.
	await seed('2026-03-05');
	await page.getByTestId('transaction').filter({ hasText: 'Eingang Beispiel 2026-03-05' }).click();
	await expect(detail.getByTestId('tx-swap-offer')).toBeVisible();
	await detail.getByTestId('tx-swap-offer-yes').click();
	await expect(detail.getByTestId('tx-swap-offer')).toHaveCount(0);
	await expect(detail.getByTestId('tx-counter-open')).toBeVisible();
	await detail.getByTestId('tx-detail-close').click();
});
