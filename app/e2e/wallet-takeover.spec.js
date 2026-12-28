// The take-over of a wallet that existed before it was the company's, end to
// end: the real bridge in test mode with a fixed XMR rate, and the app. A
// made-up Monero export holds a private inflow before the hand-over, then a
// customer's payment and a payment out. "Übernommen am …" on the wallet sets
// the moment: what was held then comes in as one booking and is the lender's
// loan payout; the earlier inflow stays listed as "Vor der Übernahme"; the
// payment out, marked as a repayment, lowers the loan. Every hash, address,
// name and amount is made up.
import { test, expect } from '@playwright/test';

import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';
import { openIntegration } from './integrations.js';
import { pairBridge } from './bridge.js';
import { startBridge } from './bridge-process.js';

const ADDRESS = `4${'A'.repeat(94)}`;
const h = (/** @type {string} */ c) => c.repeat(64);
const epoch = (/** @type {string} */ iso) => Math.round(Date.parse(iso) / 1000);

const EXPORT = [
	'blockHeight,epoch,date,direction,amount,atomicAmount,fee,txid,label,subaddrAccount,paymentId,description',
	`3300000,${epoch('2025-03-01T10:00:00Z')},2025-03-01 10:00,in,1.5,1500000000000,0.00003,${h('a')},"Primary account",0,,"privat"`,
	`3310000,${epoch('2025-04-15T12:30:00Z')},2025-04-15 12:30,in,1.2,1200000000000,0.00002,${h('b')},"",0,,"Rechnung 2025-021"`,
	`3320000,${epoch('2025-05-02T08:00:00Z')},2025-05-02 08:00,out,0.7,700000000000,0.000061,${h('c')},"",0,,""`
].join('\n');

/** @type {import('./bridge-process.js').StartedBridge} */ let bridge;

test.beforeAll(async () => {
	bridge = await startBridge({
		name: 'wallet-takeover',
		env: { BELEGE_BRIDGE_TEST_FIXED_RATES: JSON.stringify({ XMR: '100' }) }
	});
});

test.afterAll(async () => {
	await bridge?.stop();
});

test('a wallet taken over at a moment: one inflow, the loan’s payout, nothing from before', async ({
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
		'Neu: 4 · Aktualisiert: 0 · Übersprungen: 0'
	);

	// The lender.
	await page.getByRole('navigation').getByRole('link', { name: 'Zahlungen' }).click();
	await page.getByTestId('payments-loans').click();
	await page.getByTestId('loan-lender-new').fill('Darlehensgeberin Beispiel');
	await page.getByTestId('loan-lender-add').click();
	await expect(page.getByTestId('loan-account-name')).toHaveText('Darlehensgeberin Beispiel');

	// The take-over: 01.04.2025, 12:00 in the books' time zone – after the private inflow.
	await openIntegration(page, 'wallets');
	await wallet.getByTestId('wallet-menu').click();
	await wallet.getByTestId('wallet-takeover').click();
	const form = wallet.getByTestId('takeover-form');
	await form.getByTestId('takeover-date').fill('2025-04-01');
	await form.getByTestId('takeover-time').fill('12:00');
	await expect(form.getByTestId('takeover-held')).toContainText('1,5 XMR aus 1 früheren Buchungen');
	await expect(form.getByTestId('takeover-contra')).toContainText(
		'Darlehen von Darlehensgeberin Beispiel'
	);
	// The loan account is not saved: said, and not guessed.
	await expect(form.getByTestId('takeover-no-loan-account')).toBeVisible();
	await form.getByTestId('takeover-save').click();
	const state = wallet.getByTestId('takeover-state');
	await expect(state).toContainText('Übernommen am 01.04.2025: 1,5 XMR · 150,00');
	await expect(state).toContainText('Darlehen von Darlehensgeberin Beispiel');
	await expect(wallet.getByTestId('takeover-before')).toContainText('1 frühere Buchungen');
	// The wallet's balance still adds up.
	await expect(wallet.getByTestId('wallet-account')).toContainText('1,999939 XMR');

	// Zahlungen: the earlier inflow named, the take-over a loan.
	await page.getByRole('navigation').getByRole('link', { name: 'Zahlungen' }).click();
	await page.getByTestId('filter-all').click();
	await page.getByTestId('year-switch').selectOption('2025');
	const rows = page.getByTestId('transaction');
	const month = (/** @type {string} */ name) =>
		page.getByTestId('transaction-month').filter({ hasText: name }).click();
	await month('März 2025');
	await expect(rows.getByTestId('coverage-badge')).toHaveText('Vor der Übernahme');
	await month('April 2025');
	const takeover = rows.filter({ hasText: 'Übernahme des Bestands' });
	await expect(takeover).toContainText('150,00');
	await expect(takeover.getByTestId('coverage-badge')).toHaveText('Darlehen');

	// Set before the loan account was saved: the booking has no account, and
	// its detail says why and where to save it.
	const detail = page.getByTestId('tx-detail');
	const hint = detail.getByTestId('tx-booking-takeover-hint');
	await takeover.click();
	await expect(hint).toHaveAttribute('data-accounts', 'missing');
	await expect(hint).toContainText('bevor das Darlehenskonto gespeichert war');
	await hint.getByTestId('tx-booking-takeover-accounts').click();
	await expect(page).toHaveURL(/\/einstellungen\/buchhaltung/);
	await page.getByTestId('loan-accounts-confirm').click();
	await expect(page.getByTestId('loan-accounts-done')).toBeVisible();
	// Saved: the loan account stands proposed, and one click takes it over.
	await page.getByRole('navigation').getByRole('link', { name: 'Zahlungen' }).click();
	await page.getByTestId('filter-all').click();
	await page.getByTestId('year-switch').selectOption('2025');
	await month('April 2025');
	await takeover.click();
	await expect(hint).toHaveAttribute('data-accounts', 'ready');
	await expect(hint).toContainText('„Übernehmen“');
	await detail.getByTestId('tx-booking-confirm').click();
	await expect(detail.getByTestId('tx-booking-confirmed')).toBeVisible();
	await expect(hint).toHaveCount(0);
	await detail.getByTestId('tx-detail-close').click();

	// The payment out is a repayment of that loan.
	await month('Mai 2025');
	await rows.filter({ hasText: '-70,00' }).click();
	await detail.getByTestId('loan-mark-open').click();
	await detail.getByTestId('loan-mark-save').click();
	await expect(detail.getByTestId('loan-marked')).toBeVisible();
	await detail.getByTestId('tx-detail-close').click();

	// The loan account: paid out by the take-over, lowered by the repayment.
	await page.getByTestId('payments-loans').click();
	await expect(page.getByTestId('loan-paid-out')).toContainText('150,00');
	await expect(page.getByTestId('loan-repaid')).toContainText('70,00');
	await expect(page.getByTestId('loan-closing')).toContainText('80,00');
	await expect(page.getByTestId('loan-overpaid')).toHaveCount(0);
	await expect(page.getByTestId('loan-row').first()).toContainText('Übernahme des Bestands');

	// Taken back: the earlier inflow is the company's booking again.
	await openIntegration(page, 'wallets');
	await wallet.getByTestId('takeover-undo').click();
	await expect(wallet.getByTestId('takeover-state')).toHaveCount(0);
	await expect(wallet.getByTestId('wallet-account')).toContainText('1,999939 XMR');
	expect(bridge.out()).not.toContain(ADDRESS);
});
