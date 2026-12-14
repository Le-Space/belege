// A USD invoice, read as if it were in euros, paid in three Monero
// instalments. Each payment is booked in euros at the day's XMR rate; the
// rate source (fixed here, as CoinGecko) also names the USD rate. While the
// receipt says EUR, the instalments are reckoned in euros and a part seems
// open. Corrected by hand to USD in the receipt's view, the instalments count
// at the payments' own USD rate, the invoice is paid, and the payment says
// which rate was used. Real bridge in test mode, fixed rates; every hash,
// address, amount and name is made up.
import { test, expect } from '@playwright/test';

import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';
import { openIntegration } from './integrations.js';
import { pairBridge } from './bridge.js';
import { startBridge } from './bridge-process.js';
import { makePdf } from '@belege/bridge/testing/pdf';

const ADDRESS = `4${'C'.repeat(94)}`;
const h = (/** @type {string} */ c) => c.repeat(64);
const epoch = (/** @type {string} */ iso) => Math.round(Date.parse(iso) / 1000);

// Three payments of 2 XMR: 300,00 € each at 150 €/XMR, 400,00 USD at 200 USD/XMR.
const EXPORT = [
	'blockHeight,epoch,date,direction,amount,atomicAmount,fee,txid,label,subaddrAccount,paymentId,description',
	`3400000,${epoch('2025-03-03T10:00:00Z')},2025-03-03 10:00,in,2,2000000000000,0.00003,${h('d')},"",0,,"Teil 1"`,
	`3410000,${epoch('2025-04-03T10:00:00Z')},2025-04-03 10:00,in,2,2000000000000,0.00003,${h('e')},"",0,,"Teil 2"`,
	`3420000,${epoch('2025-05-05T10:00:00Z')},2025-05-05 10:00,in,2,2000000000000,0.00003,${h('f')},"",0,,"Teil 3"`
].join('\n');

/** @type {import('./bridge-process.js').StartedBridge} */ let bridge;

test.beforeAll(async () => {
	bridge = await startBridge({
		name: 'instalments-crypto-usd',
		env: {
			BELEGE_BRIDGE_TEST_FIXED_RATES: JSON.stringify({
				XMR: { rate: '150', usdRate: '200', source: 'coingecko' },
				USD: '0.75'
			})
		}
	});
});

test.afterAll(async () => {
	await bridge?.stop();
});

test('a USD invoice read as euros: corrected by hand, its Monero instalments count at their USD rate', async ({
	page
}) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	await page.getByRole('link', { name: 'Integrationen' }).click();
	await pairBridge(page, bridge);

	await openIntegration(page, 'wallets');
	const card = page.getByTestId('wallets-card');
	await card.getByTestId('wallet-chain').selectOption('monero');
	await card.getByTestId('wallet-address-input').fill(ADDRESS);
	await card.getByTestId('wallet-add-button').click();
	const wallet = card.getByTestId('wallet').filter({ hasText: ADDRESS.slice(-6) });
	await wallet
		.getByTestId('wallet-import-file')
		.setInputFiles({ name: 'monero.csv', mimeType: 'text/csv', buffer: Buffer.from(EXPORT) });
	await expect(wallet.getByTestId('wallet-result')).toHaveText(
		'Neu: 3 · Aktualisiert: 0 · Übersprungen: 0'
	);

	// The invoice, 1.200,00 USD – but read with the euro's code.
	await page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		await e2e.addReceipt({
			source: 'upload',
			status: 'ausgelesen',
			fileName: 'rechnung-2099-001.pdf',
			vendor: 'Wolkenfabrik Hosting GmbH',
			invoiceNumber: '2099-001',
			amountCents: 120_000,
			currency: 'EUR',
			documentDate: '2025-03-01',
			extractionModel: 'test-model',
			extraction: {
				document_type: 'invoice',
				vendor: 'Wolkenfabrik Hosting GmbH',
				invoice_number: '2099-001',
				invoice_date: '2025-03-01',
				gross: 1200,
				currency: 'EUR'
			}
		});
	});

	await page.getByRole('navigation').getByRole('link', { name: 'Zahlungen' }).click();
	await page.getByTestId('year-switch').selectOption('2025');
	await page.getByTestId('filter-all').click();
	const detail = page.getByTestId('tx-detail');
	/** @param {string} month @param {string} memo */
	const open = async (month, memo) => {
		await page.locator(`[data-testid="transaction-month"][data-month="${month}"]`).click();
		await page.getByTestId('transaction').filter({ hasText: memo }).click();
		await detail.getByTestId('tx-find-tab-alle').click();
	};
	const invoice = () =>
		detail.getByTestId('tx-choice').filter({ hasText: 'Wolkenfabrik Hosting GmbH' });

	for (const [month, memo] of [
		['2025-03', 'Teil 1'],
		['2025-04', 'Teil 2'],
		['2025-05', 'Teil 3']
	]) {
		await open(month, memo);
		await invoice().getByTestId('tx-choose').click();
		await expect(detail.getByTestId('tx-instalment')).toBeVisible();
		if (memo !== 'Teil 3') await detail.getByTestId('tx-detail-close').click();
	}
	// Reckoned in "euros": 900,00 of 1.200,00 – a part seems open.
	await expect(detail.getByTestId('tx-instalment')).toHaveText(
		/Teilzahlung 3 von 3 · 2099-001 ·\s+300,00\sEUR offen/
	);
	await detail.getByTestId('tx-detail-close').click();

	// Corrected by hand in the receipt's view.
	await page.getByRole('navigation').getByRole('link', { name: 'Belege' }).click();
	await page.getByTestId('receipt').filter({ hasText: 'Wolkenfabrik Hosting GmbH' }).click();
	await page.getByTestId('total-correction-edit').click();
	await page.getByTestId('total-correction-amount').fill('1.200,00');
	await page.getByTestId('total-correction-currency').fill('USD');
	await page.getByTestId('total-correction-save').click();
	await expect(page.getByTestId('field-amount')).toHaveText(/1\.200,00\sUSD/);
	await expect(page.getByTestId('total-corrected')).toContainText('von Hand korrigiert');
	await expect(page.getByTestId('receipt-instalments')).toHaveText('in 3 Raten bezahlt');
	await expect(page.getByTestId('field-instalment-basis')).toHaveText(
		'Zahlungen in USD gerechnet: 3× USD-Kurs von CoinGecko am Tag der Zahlung'
	);

	// The last payment: paid, and which rate it was counted at.
	await page.getByRole('navigation').getByRole('link', { name: 'Zahlungen' }).click();
	await page.getByTestId('filter-all').click();
	await page.locator('[data-testid="transaction-month"][data-month="2025-05"]').click();
	await page.getByTestId('transaction').filter({ hasText: 'Teil 3' }).click();
	await expect(detail.getByTestId('tx-instalment')).toHaveText(
		/Teilzahlung 3 von 3 · 2099-001 ·\s+bezahlt/
	);
	await expect(detail.getByTestId('tx-instalment-basis')).toHaveText(
		'in USD gerechnet mit dem USD-Kurs von CoinGecko am Tag der Zahlung'
	);
});

// A receipt read before the currency check: the dollar total taken with the
// euro's code. "Währungen prüfen" holds it against the PDF's own total line,
// here in the browser, and the receipt says USD, with the euro conversion
// below it kept apart.
const OLD_PDF = makePdf([
	'Wolkenfabrik Hosting GmbH',
	'Invoice 2099-002',
	'Invoice date 2025-06-01',
	'Total USD 1,234.56',
	'Total EUR 1,111.11'
]);

test('a receipt read before the currency check is put right by "Währungen prüfen"', async ({
	page
}) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	await page.evaluate(async (bytes) => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		await e2e.addReceiptFile(bytes, {
			source: 'upload',
			status: 'ausgelesen',
			mime: 'application/pdf',
			fileName: 'invoice-2099-002.pdf',
			vendor: 'Wolkenfabrik Hosting GmbH',
			invoiceNumber: '2099-002',
			amountCents: 123_456,
			currency: 'EUR',
			documentDate: '2025-06-01',
			extractionModel: 'test-model',
			extractedAt: '2025-06-02T10:00:00.000Z',
			extraction: {
				document_type: 'invoice',
				vendor: 'Wolkenfabrik Hosting GmbH',
				invoice_number: '2099-002',
				invoice_date: '2025-06-01',
				gross: 1234.56,
				currency: 'EUR'
			}
		});
	}, Array.from(OLD_PDF));

	await page.getByRole('navigation').getByRole('link', { name: 'Belege' }).click();
	const recheck = page.getByTestId('currency-recheck');
	await expect(recheck).toContainText('ohne Bridge und ohne Modell');
	await recheck.getByTestId('currency-recheck-run').click();
	await expect(page.getByTestId('currency-recheck-done')).toHaveText(
		'1 Belege geprüft, 1 auf die Währung ihrer Summenzeile umgestellt.'
	);
	await expect(recheck).toHaveCount(0);

	await page.getByTestId('year-switch').selectOption('2025');
	await page.getByTestId('receipt').filter({ hasText: 'Wolkenfabrik Hosting GmbH' }).click();
	await expect(page.getByTestId('field-amount')).toHaveText(/1\.234,56\sUSD/);
	await expect(page.getByTestId('field-currency-fixed')).toContainText('das Modell las EUR');
	await expect(page.getByTestId('field-converted')).toHaveText(/1\.111,11\s€|1\.111,11\sEUR/);
});
