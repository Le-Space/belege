// A Hedera account end to end: a fake Mirror Node on 127.0.0.1, the real
// bridge in test mode with fixed HBAR and USDC rates, and the app. Add an own
// Hedera account by its id with the fake as its own API endpoint → synchronise
// → HBAR received, a payment in HBAR and its fee, USDC received; accounts for
// HBAR and USDC, the link to HashScan, no account id in the bridge's log.
// Accounts, tokens and amounts are made up (@belege/bridge/testing/hedera).
import { test, expect } from '@playwright/test';

import { hederaTx, startFakeHedera } from '@belege/bridge/testing/hedera';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';
import { openIntegration } from './integrations.js';
import { pairBridge } from './bridge.js';
import { startBridge } from './bridge-process.js';

const OURS = '0.0.1234567';
const CUSTOMER = '0.0.1234568';
const SHOP = '0.0.1234569';
const USDC = '0.0.456858';
const HBAR = 100_000_000;
const day = (/** @type {number} */ ago) =>
	new Date(Date.now() - ago * 86400_000).toISOString().slice(0, 10);

/** @type {Awaited<ReturnType<typeof startFakeHedera>>} */ let node;
/** @type {import('./bridge-process.js').StartedBridge} */ let bridge;

test.beforeAll(async () => {
	node = await startFakeHedera({
		txs: [
			hederaTx({
				day: day(3),
				payer: CUSTOMER,
				transfers: [
					[CUSTOMER, -50 * HBAR],
					[OURS, 50 * HBAR]
				]
			}),
			hederaTx({
				day: day(2),
				payer: OURS,
				transfers: [
					[OURS, -12.5 * HBAR],
					[SHOP, 12.5 * HBAR]
				]
			}),
			hederaTx({
				day: day(1),
				payer: CUSTOMER,
				tokens: [
					[USDC, CUSTOMER, -12_340_000],
					[USDC, OURS, 12_340_000]
				]
			})
		],
		accounts: { [OURS]: { hbar: 37.5 * HBAR - 100_000, tokens: { [USDC]: [12_340_000, 6] } } },
		now: day(-1)
	});
	bridge = await startBridge({
		name: 'hbar',
		env: { BELEGE_BRIDGE_TEST_FIXED_RATES: JSON.stringify({ HBAR: '0.2', USDC: '0.9' }) }
	});
});

test.afterAll(async () => {
	await bridge?.stop();
	await node?.close();
});

test('a Hedera account is read: HBAR in, a payment and its fee, USDC in', async ({ page }) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E Hedera');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	await page.getByRole('link', { name: 'Integrationen' }).click();
	await pairBridge(page, bridge);

	await openIntegration(page, 'wallets');
	const card = page.getByTestId('wallets-card');
	const open = card.getByTestId('wallet-add-open');
	if (await open.isVisible()) await open.click();
	await card.getByTestId('wallet-chain').selectOption('hedera');
	// Mainnet only, said beside the address: a testnet id names someone else's account.
	await expect(card.getByTestId('wallet-chain').locator('option[value="hedera"]')).toHaveText(
		'Hedera (Mainnet)'
	);
	await expect(card.getByTestId('wallet-hedera-mainnet')).toContainText('Testnetz');
	await expect(card.getByTestId('wallet-address-input')).toHaveAttribute(
		'placeholder',
		'0.0.… · 0x…'
	);
	await card.getByTestId('wallet-address-input').fill('wolkenfabrik.near');
	await card.getByTestId('wallet-add-button').click();
	await expect(card.getByTestId('wallet-add-error')).toBeVisible();
	await card.getByTestId('wallet-address-input').fill(OURS);
	await card.getByTestId('wallet-endpoint-api').fill(node.url);
	await card.getByTestId('wallet-add-button').click();
	const wallet = card.getByTestId('wallet').filter({ hasText: OURS.slice(-6) });
	await wallet.getByTestId('wallet-sync').click();
	await expect(wallet.getByTestId('wallet-result')).toHaveText(
		'Neu: 4 · Aktualisiert: 0 · Übersprungen: 0'
	);
	await expect(
		wallet.getByTestId('wallet-account').filter({ hasText: 'Wallet HBAR' })
	).toContainText(`Wallet HBAR ${OURS}`);
	await expect(
		wallet.getByTestId('wallet-account').filter({ hasText: 'Wallet USDC' })
	).toContainText(`Wallet USDC ${OURS}`);
	await expect(wallet.getByTestId('wallet-explorer')).toHaveAttribute(
		'href',
		`https://hashscan.io/mainnet/account/${OURS}`
	);
	// Only the Mirror Node's API was asked, and the log names no account.
	expect(node.calls.length).toBeGreaterThan(0);
	expect(node.calls.every((c) => c.startsWith('/api/v1/'))).toBe(true);
	expect(bridge.out()).not.toContain(OURS);
});
