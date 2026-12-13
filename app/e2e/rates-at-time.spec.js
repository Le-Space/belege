// A wallet booking valued at its own moment: a fake Nyx node, the real bridge
// in test mode with fixed rates (a day's rate and a price at any moment), and
// the app. The sync values the incoming transfer at its block's time and says
// so; a booking valued at its day's rate before keeps it on a new sync, until
// "Kurse neu bewerten (zur Uhrzeit)". All addresses, hashes, amounts and rates
// are made up (@belege/bridge/testing/chains).
import { test, expect } from '@playwright/test';

import { cosmosTx, NYX, startFakeCosmos } from '@belege/bridge/testing/chains';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';
import { openIntegration } from './integrations.js';
import { pairBridge } from './bridge.js';
import { startBridge } from './bridge-process.js';

const A = NYX.wallet;

// Yesterday at 20:05 UTC, whenever this runs: in the past, with a time of its own.
const MIDNIGHT = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
const PAID = new Date(MIDNIGHT - 4 * 3600_000 + 5 * 60_000).toISOString();
const DAY = PAID.slice(0, 10);
const shown = DAY.split('-').reverse().join('.');

/** @type {Awaited<ReturnType<typeof startFakeCosmos>>} */ let node;
/** @type {import('./bridge-process.js').StartedBridge} */ let bridge;

test.beforeAll(async () => {
	node = await startFakeCosmos({
		txs: [
			// Someone pays 250 NYM into wallet A in the evening (and pays the fee).
			cosmosTx({
				seed: 'e2e-rate-at-time',
				height: 1000,
				memo: 'E2E Zahlung abends',
				fee: { payer: NYX.exchange, amount: '4000unym' },
				transfers: [{ sender: NYX.exchange, recipient: A, amount: '250000000unym' }]
			})
		],
		time: () => PAID,
		balances: { [A]: [{ denom: 'unym', amount: '250000000' }] }
	});
	bridge = await startBridge({
		name: 'rates-at-time',
		env: {
			// The day opens at 0.05 EUR; at the moment of the payment it is 0.06 EUR.
			BELEGE_BRIDGE_TEST_FIXED_RATES: JSON.stringify({
				NYM: {
					rate: '0.05',
					source: 'coingecko',
					timeRate: '0.06',
					timeSource: 'kraken',
					timeRef: 'kraken-trade:4242'
				}
			})
		}
	});
});

test.afterAll(async () => {
	await bridge?.stop();
	await node?.close();
});

test('a wallet booking at the price of its moment; an old day rate stays until revalued', async ({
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
	await card.getByTestId('wallet-chain').selectOption('nyx');
	await card.getByTestId('wallet-address-input').fill(A);
	await card.getByTestId('wallet-endpoint-rpc').fill(node.url);
	await card.getByTestId('wallet-endpoint-rest').fill(node.url);
	await card.getByTestId('wallet-add-button').click();
	const wallet = card.getByTestId('wallet').filter({ hasText: A });
	await wallet.getByTestId('wallet-sync').click();
	await expect(wallet.getByTestId('wallet-result')).toHaveText(
		'Neu: 1 · Aktualisiert: 0 · Übersprungen: 0'
	);

	/** The booking's detail: its amount and its rate line. */
	async function rateLine() {
		await page.getByTestId('tab-zahlungen').click();
		await page.getByTestId('filter-all').click();
		await page.getByTestId('transaction').filter({ hasText: '250 NYM' }).first().click();
		const detail = page.getByTestId('tx-detail');
		const line = (await detail.getByTestId('tx-detail-valuation').textContent()) ?? '';
		const amount = (await detail.textContent()) ?? '';
		await detail.getByTestId('tx-detail-close').click();
		return { line: line.replace(/\s+/g, ' ').trim(), amount };
	}

	// 250 NYM at 0.06 EUR, the price at 20:05 UTC: 15,00 EUR, and the line says so.
	let seen = await rateLine();
	expect(seen.line).toBe(`0,06 EUR je NYM · Kurs um 20:05 UTC, ${shown} (Kraken, Handel 4242)`);
	expect(seen.amount).toMatch(/15,00\sEUR/);

	// A booking as an older Belege valued it: at its day's opening price.
	await page.evaluate(async (day) => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		const [tx] = (await e2e.transactions()).filter(
			(/** @type {any} */ t) => t.asset === 'NYM' && !t.deleted
		);
		await e2e.addTransaction({
			...tx,
			amountCents: 1250,
			valuation: { rate: '0.05', currency: 'EUR', source: 'coingecko', at: `${day}T00:00:00Z` }
		});
		// The lists are read again after the matching ran.
		await e2e.runMatching();
	}, DAY);
	seen = await rateLine();
	expect(seen.line).toBe(`0,05 EUR je NYM · Tageskurs (Eröffnung) · CoinGecko, ${shown}`);
	expect(seen.amount).toMatch(/12,50\sEUR/);

	// A new sync leaves it at its day's rate.
	await openIntegration(page, 'wallets');
	await wallet.getByTestId('wallet-sync').click();
	await expect(wallet.getByTestId('wallet-result')).toHaveText(
		'Neu: 0 · Aktualisiert: 0 · Übersprungen: 1'
	);
	expect((await rateLine()).line).toContain('Tageskurs (Eröffnung)');

	// "Kurse neu bewerten (zur Uhrzeit)": at its moment now.
	await openIntegration(page, 'wallets');
	await wallet.getByTestId('wallet-menu').click();
	await wallet.getByTestId('wallet-revalue-at-time').click();
	await expect(wallet.getByTestId('wallet-rate-note')).toHaveText(
		'Neu bewertet: 1 zum Kurs ihrer Uhrzeit, 0 behalten den Tageskurs.'
	);
	seen = await rateLine();
	expect(seen.line).toBe(`0,06 EUR je NYM · Kurs um 20:05 UTC, ${shown} (Kraken, Handel 4242)`);
	expect(seen.amount).toMatch(/15,00\sEUR/);
});
