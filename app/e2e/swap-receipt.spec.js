// A swap service's confirmation mail as the receipt of both legs (issue #1115):
// XMR out, BTC in, linked as a swap; the mail names both amounts, they match,
// and the receipt goes to the other side too. Made-up wallets, mail and amounts.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

/** @param {import('@playwright/test').Page} page @param {string} name */
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name });

test('the mail of a swap: amounts checked, the receipt of both sides', async ({ page }) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	const ids = await page.evaluate(async () => {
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
		const value = (/** @type {string} */ rate) => ({
			rate,
			currency: 'EUR',
			source: 'coingecko',
			at: '2026-03-04T00:00:00Z'
		});
		const out = await e2e.addTransaction({
			accountId: xmr.id,
			bookedOn: '2026-03-04',
			bookedAt: '2026-03-04T10:00:00Z',
			source: 'monero',
			movement: 'transfer',
			counterparty: 'Tauschdienst Beispiel',
			purpose: 'Gesendet',
			amountCents: -7500,
			currency: 'EUR',
			asset: 'XMR',
			quantity: '-500000000000',
			decimals: 12,
			valuation: value('150')
		});
		await e2e.addTransaction({
			accountId: btc.id,
			bookedOn: '2026-03-04',
			bookedAt: '2026-03-04T10:20:00Z',
			source: 'bitcoin',
			movement: 'transfer',
			counterparty: 'Eingang Beispiel',
			purpose: 'Empfangen',
			amountCents: 7200,
			currency: 'EUR',
			asset: 'BTC',
			quantity: '120000',
			decimals: 8,
			valuation: value('60000')
		});
		const receipt = await e2e.addReceipt({
			source: 'mail',
			status: 'ausgelesen',
			authVerdict: 'pass',
			from: 'Tauschdienst Beispiel <noreply@example.com>',
			subject: 'Tauschdienst Beispiel: Ihr Tausch ist abgeschlossen',
			excerpt: 'Sie haben 0,5 XMR gesendet und 0,0012 BTC erhalten.',
			vendor: 'Tauschdienst Beispiel',
			documentDate: '2026-03-04'
		});
		return { out: out.id, receipt: receipt.id };
	});

	await tab(page, 'Zahlungen').click();
	await page.getByTestId('filter-all').click();
	const detail = page.getByTestId('tx-detail');
	await page.getByTestId('transaction').filter({ hasText: 'Tauschdienst Beispiel' }).click();
	await detail.getByTestId('tx-alt-toggle').click();
	await detail.getByTestId('tx-link-swap').click();
	await detail
		.getByTestId('tx-link-transfer-choice')
		.filter({ hasText: 'Wallet BTC Beispiel' })
		.getByTestId('tx-link-transfer-pick')
		.click();
	await expect(detail.getByTestId('tx-counter-open')).toBeVisible();
	await detail.getByTestId('tx-detail-close').click();

	// The mail linked to the outgoing side, as "Beleg finden" would.
	await page.evaluate(async ({ out, receipt }) => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		await e2e.bench.putMany('matches', [
			{
				transactionId: out,
				receiptId: receipt,
				state: 'confirmed',
				reasons: ['manual'],
				score: null
			}
		]);
		await e2e.bench.refresh();
	}, ids);

	await page.getByTestId('transaction').filter({ hasText: 'Tauschdienst Beispiel' }).click();
	const box = detail.getByTestId('tx-swap-receipt');
	await expect(box.getByTestId('tx-swap-receipt-match')).toContainText('0,5 XMR → 0,0012 BTC');
	await box.getByTestId('tx-swap-receipt-both').click();
	await expect(box.getByTestId('tx-swap-receipt-both')).toHaveCount(0);

	await expect(detail.getByTestId('tx-instalment')).toHaveCount(0);
	await expect(detail.getByTestId('tx-linked-state')).toContainText('Tauschbeleg');

	// The incoming side has the same receipt now, and says so.
	await detail.getByTestId('tx-related-chip').filter({ hasText: 'Tausch' }).click();
	await expect(detail).toContainText('Eingang Beispiel');
	await expect(detail.getByTestId('tx-swap-receipt-match')).toBeVisible();
	await expect(detail.getByTestId('tx-swap-receipt-both')).toHaveCount(0);
	await detail.getByTestId('tx-detail-close').click();
});
