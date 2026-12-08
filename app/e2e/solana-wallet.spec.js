// A Solana wallet end to end: a fake Solana RPC node on 127.0.0.1, the real
// bridge in test mode with fixed SOL and EURC rates, and the app. Add an own
// Solana address with the fake as its own RPC endpoint → synchronise → SOL
// received, EURC received into a token account the wallet's address is not
// named in, a payment in SOL and its fee; accounts for SOL and EURC, the link
// to Solscan, no address in the bridge's log. Addresses, signatures and
// amounts are made up (@belege/bridge/testing/solana).
import { test, expect } from '@playwright/test';

import { fakeAddress, solanaTx, startFakeSolana } from '@belege/bridge/testing/solana';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';
import { openIntegration } from './integrations.js';
import { pairBridge } from './bridge.js';
import { startBridge } from './bridge-process.js';

const OURS = fakeAddress('e2e own wallet');
const OURS_EURC = fakeAddress('e2e own eurc account');
const CUSTOMER = fakeAddress('e2e customer');
const CUSTOMER_EURC = fakeAddress('e2e customer eurc account');
const SHOP = fakeAddress('e2e shop');
const EURC = 'HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr';
const SOL = 1_000_000_000;
const day = (/** @type {number} */ ago) =>
	new Date(Date.now() - ago * 86400_000).toISOString().slice(0, 10);

/** @type {Awaited<ReturnType<typeof startFakeSolana>>} */ let node;
/** @type {import('./bridge-process.js').StartedBridge} */ let bridge;

test.beforeAll(async () => {
	node = await startFakeSolana({
		txs: [
			solanaTx({
				day: day(3),
				payer: CUSTOMER,
				sol: [
					[CUSTOMER, -SOL],
					[OURS, SOL]
				]
			}),
			solanaTx({
				day: day(2),
				payer: CUSTOMER,
				tokens: [
					{
						mint: EURC,
						account: CUSTOMER_EURC,
						owner: CUSTOMER,
						pre: 50_000_000,
						post: 37_660_000
					},
					{ mint: EURC, account: OURS_EURC, owner: OURS, pre: 0, post: 12_340_000 }
				]
			}),
			solanaTx({
				day: day(1),
				payer: OURS,
				sol: [
					[OURS, -0.1 * SOL],
					[SHOP, 0.1 * SOL]
				]
			})
		],
		balances: { [OURS]: SOL - 0.1 * SOL - 5000 },
		tokenAccounts: [{ owner: OURS, address: OURS_EURC, mint: EURC, amount: 12_340_000 }]
	});
	bridge = await startBridge({
		name: 'sol',
		env: { BELEGE_BRIDGE_TEST_FIXED_RATES: JSON.stringify({ SOL: '100', EURC: '1' }) }
	});
});

test.afterAll(async () => {
	await bridge?.stop();
	await node?.close();
});

test('a Solana wallet is read: SOL, EURC into its token account, a payment and its fee', async ({
	page
}) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E Solana');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	await page.getByRole('link', { name: 'Integrationen' }).click();
	await pairBridge(page, bridge);

	await openIntegration(page, 'wallets');
	const card = page.getByTestId('wallets-card');
	const open = card.getByTestId('wallet-add-open');
	if (await open.isVisible()) await open.click();
	await card.getByTestId('wallet-chain').selectOption('solana');
	await expect(card.getByTestId('wallet-address-input')).toHaveAttribute('placeholder', 'base58…');
	await card.getByTestId('wallet-address-input').fill('0xkeineSolanaAdresse');
	await card.getByTestId('wallet-add-button').click();
	await expect(card.getByTestId('wallet-add-error')).toBeVisible();
	await card.getByTestId('wallet-address-input').fill(OURS);
	await card.getByTestId('wallet-endpoint-rpc').fill(node.url);
	await card.getByTestId('wallet-add-button').click();
	const wallet = card.getByTestId('wallet').filter({ hasText: OURS.slice(-6) });
	await wallet.getByTestId('wallet-sync').click();
	// SOL received, EURC received, SOL paid and its fee.
	await expect(wallet.getByTestId('wallet-result')).toHaveText(
		'Neu: 4 · Aktualisiert: 0 · Übersprungen: 0'
	);
	await expect(
		wallet.getByTestId('wallet-account').filter({ hasText: 'Wallet SOL' })
	).toContainText(`Wallet SOL ···${OURS.slice(-6)}`);
	await expect(
		wallet.getByTestId('wallet-account').filter({ hasText: 'Wallet EURC' })
	).toContainText(`Wallet EURC ···${OURS.slice(-6)}`);
	await expect(wallet.getByTestId('wallet-explorer')).toHaveAttribute(
		'href',
		`https://solscan.io/account/${OURS}`
	);
	// The token account was asked too: the EURC transfer does not name the wallet.
	expect(
		node.calls.some((c) => c.method === 'getSignaturesForAddress' && c.params[0] === OURS_EURC)
	).toBe(true);
	expect(bridge.out()).not.toContain(OURS);
});
