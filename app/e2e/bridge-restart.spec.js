// The bridge on this machine restarted while the app stays open and unlocked
// (#580): its node comes back armed, on a new port for its WebSocket. The
// app finds it there again, and "Kurs abrufen" goes over the stream – never
// over HTTP, which serves none of the bridge's functions without a token and
// answered 401, said as "nicht gekoppelt". Meanwhile the card does not say
// "gekoppelt" while the node is not connected. Made-up passkey, booking and
// rate; nothing is real.
import { test, expect } from '@playwright/test';

import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';
import { openIntegration } from './integrations.js';
import { viaStream } from './bridge.js';
import { startBridge } from './bridge-process.js';

const BRIDGE_PORT = Number(process.env.E2E_BRIDGE_PORT || 4392);

/** @type {import('./bridge-process.js').StartedBridge} */ let bridge;

test.skip(viaStream, 'device sync off: the bridge on this machine over a stream of its own');

test.beforeAll(async () => {
	bridge = await startBridge({
		name: 'bridge-restart',
		env: {
			BELEGE_BRIDGE_TEST_FIXED_RATES: JSON.stringify({ ATOM: '7.5' }),
			// Its node keeps the key it was handed across the restart, as the keychain does.
			BELEGE_BRIDGE_TEST_KEEP_BRIDGE_AUTH: '1'
		}
	});
});

test.afterAll(async () => {
	await bridge?.stop();
});

/** @param {import('@playwright/test').Page} page @param {string} name */
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name });

test('the bridge restarted while the app is open: the rate is still asked over the stream', async ({
	page
}) => {
	test.setTimeout(240_000);
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E Bridge Neustart');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	await openIntegration(page, 'bridge');
	await page.getByTestId('pairing-code').fill(bridge.code());
	await page.getByRole('button', { name: 'Koppeln', exact: true }).click();
	await expect.poll(() => bridge.out(), { timeout: 60_000 }).toMatch(/node is armed/);
	const status = page.getByTestId('bridge-status');
	await expect(status).toHaveAttribute('data-stream', 'up', { timeout: 60_000 });

	// Only the status goes over HTTP from now on – it tells where the node listens.
	/** @type {string[]} */
	const blocked = [];
	await page.context().route(`http://127.0.0.1:${BRIDGE_PORT}/**`, (route) => {
		const path = new URL(route.request().url()).pathname;
		if (path === '/health') return route.continue();
		blocked.push(path);
		return route.abort('connectionrefused');
	});

	// `pnpm bridge` run anew; the page stays open and unlocked.
	await bridge.restart();
	// Until the node is back, the card does not say "gekoppelt".
	await page.getByTestId('bridge-check').click();
	await expect(status).not.toContainText('dieses Gerät ist gekoppelt');
	// Found again, on its new port.
	await expect(status).toHaveAttribute('data-stream', 'up', { timeout: 90_000 });
	await expect(status).toContainText('über ihren eigenen Knoten');

	await page.evaluate(async () => {
		await /** @type {any} */ (window).__belegeE2E.addTransaction({
			bookedOn: '2026-03-04',
			source: 'nyx',
			movement: 'transfer',
			counterparty: 'Beispiel Wallet',
			purpose: 'Empfangen · Tx 0xabab…abab',
			amountCents: 0,
			currency: 'EUR',
			asset: 'ATOM',
			quantity: '2000000',
			decimals: 6,
			valuation: null,
			rateMissing: { reason: 'no rate found for ATOM on 2026-03-04' }
		});
	});
	await tab(page, 'Zahlungen').click();
	await page.getByTestId('filter-all').click();
	await page.getByTestId('transaction').filter({ hasText: 'Beispiel Wallet' }).click();
	const detail = page.getByTestId('tx-detail');
	await detail.getByTestId('tx-rate-fetch').click();
	await expect(detail.getByTestId('tx-rate-fetched')).toBeVisible({ timeout: 60_000 });
	await expect(detail.getByTestId('tx-rate-missing')).toHaveCount(0);
	await expect(detail).toContainText(/15,00\sEUR/);
	// Over the stream: the rate never went to HTTP. (Another page's call made
	// while the bridge was away may have tried HTTP then; that is not this one.)
	expect(blocked.filter((p) => p.startsWith('/rates'))).toEqual([]);
});
