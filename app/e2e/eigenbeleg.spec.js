// "Eigenbeleg erstellen" end to end, without a bridge: a made-up crypto
// payment without any receipt gets an Eigenbeleg from its detail view; the
// Eigenbeleg is linked, listed among the receipts, and in the Verlauf.
import { test, expect } from '@playwright/test';

import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

test('a payment without a receipt gets an Eigenbeleg, linked and in the Verlauf', async ({
	page
}) => {
	/** @param {string} name */
	const tab = (name) =>
		page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name });
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	await page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		await e2e.addTransaction({
			bookedOn: '2026-09-01',
			counterparty: 'Stromwerk Test AG',
			purpose: 'Lease-Zahlung',
			amountCents: -1234,
			currency: 'EUR',
			movement: 'transfer',
			txRef: 'ABC123',
			asset: 'AKT',
			quantity: '-4200000',
			decimals: 6,
			valuation: {
				rate: '2.938095',
				currency: 'EUR',
				source: 'coingecko',
				at: '2026-09-01T00:00:00Z'
			}
		});
	});

	await tab('Zahlungen').click();
	const row = page.getByTestId('transaction').filter({ hasText: 'Stromwerk Test AG' });
	await expect(row).toHaveCount(1);
	await row.click();
	await expect(page.getByTestId('tx-detail-quantity')).toContainText('-4,2');
	// The header: two tasks as chips; the rest of the facts behind "Details".
	await expect(page.getByTestId('tx-status-receipt')).toHaveAttribute('data-state', 'missing');
	await expect(page.getByTestId('tx-status-konto')).toHaveAttribute('data-state', 'missing');
	await expect(page.getByTestId('tx-details')).toBeHidden();
	await page.getByTestId('tx-details-toggle').click();
	await expect(page.getByTestId('tx-details')).toBeVisible();
	await expect(page.getByTestId('tx-detail-purpose')).toContainText('Lease-Zahlung');
	// Options for a payment without a counterparty's receipt: closed until asked for.
	await expect(page.getByTestId('tx-alt')).toHaveCount(0);

	// The Eigenbeleg is one of the "Kein fremder Beleg …" options.
	await page.getByTestId('tx-alt-toggle').click();
	await page.getByTestId('tx-eigenbeleg-open').click();
	await expect(page.getByTestId('tx-eigenbeleg-reason')).toHaveValue(/Blockchain/);
	await page.getByTestId('tx-eigenbeleg-description').fill('Rechenzeit für einen Monat (Lease)');
	await page.getByTestId('tx-eigenbeleg-create').click();

	await expect(page.getByTestId('tx-linked-vendor')).toContainText('Eigenbeleg');
	await expect(page.getByTestId('tx-status-receipt')).toHaveAttribute('data-state', 'done');
	await expect(page.getByTestId('tx-eigenbeleg')).toHaveCount(0);
	await page.getByTestId('tx-detail-close').click();

	await tab('Belege').click();
	// Visible ones only: the closed consent dialog stays in the page and names Eigenbelege too.
	await expect(page.getByText('Eigenbeleg').filter({ visible: true }).first()).toBeVisible();

	await tab('Home').click();
	await page.getByTestId('home-verlauf').click();
	await expect(
		page.getByTestId('verlauf-title').filter({ hasText: 'Eigenbeleg erstellt und zugeordnet' })
	).toHaveCount(1);
});

// An incoming crypto payment (made up): its Eigenbeleg speaks of the paying
// side; after the payment is valued again, the linked Eigenbeleg is flagged
// and made again – with a new number that names the old one, which stays
// stored, marked replaced.
test('an incoming payment valued again gets its Eigenbeleg made again, the old one kept', async ({
	page
}) => {
	/** @param {string} name */
	const tab = (name) =>
		page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name });
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	const txId = await page.evaluate(async () => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		const tx = await e2e.addTransaction({
			bookedOn: '2026-09-02',
			counterparty: 'Wolkenfabrik Hosting GmbH',
			purpose: 'Preisgeld',
			amountCents: 4321,
			currency: 'EUR',
			movement: 'transfer',
			txRef: 'DEF456',
			asset: 'FIL',
			quantity: '1234000000000000000',
			decimals: 18,
			valuation: {
				rate: '3.501620',
				currency: 'EUR',
				source: 'coingecko',
				at: '2026-09-02T00:00:00Z'
			}
		});
		return tx.id;
	});

	await tab('Zahlungen').click();
	const row = page.getByTestId('transaction').filter({ hasText: 'Wolkenfabrik Hosting GmbH' });
	await row.click();
	await page.getByTestId('tx-alt-toggle').click();
	await page.getByTestId('tx-eigenbeleg-open').click();
	// Money coming in: the reason speaks of the paying side; a kind of income fills its own.
	await expect(page.getByTestId('tx-eigenbeleg-reason')).toHaveValue(/zahlende Seite/);
	await page.getByTestId('tx-eigenbeleg-income').selectOption('prize');
	await expect(page.getByTestId('tx-eigenbeleg-reason')).toHaveValue(
		/^Preisgeld eines Wettbewerbs/
	);
	await page.getByTestId('tx-eigenbeleg-description').fill('Preisgeld eines Wettbewerbs');
	await page.getByTestId('tx-eigenbeleg-create').click();
	await expect(page.getByTestId('tx-linked-vendor')).toContainText('Eigenbeleg');
	await expect(page.getByTestId('tx-eigenbeleg-outdated')).toHaveCount(0);

	// The day's rate is taken again: the booking's EUR amount changes.
	await page.evaluate(
		async (id) =>
			/** @type {any} */ (window).__belegeE2E.updateTransaction(id, {
				amountCents: 4500,
				valuation: {
					rate: '3.646677',
					currency: 'EUR',
					source: 'coingecko',
					at: '2026-09-02T00:00:00Z'
				}
			}),
		txId
	);
	await expect(page.getByTestId('tx-eigenbeleg-outdated')).toContainText('EB-2026-001');
	await expect(page.getByTestId('tx-eigenbeleg-outdated')).toContainText('45,00');

	await page.getByTestId('tx-eigenbeleg-replace').click();
	// The kind of income said for the first one is kept on the booking (#1179): the new one starts from it.
	await expect(page.getByTestId('tx-eigenbeleg-income')).toHaveValue('prize');
	await expect(page.getByTestId('tx-eigenbeleg-reason')).toHaveValue(/Preisgeld eines Wettbewerbs/);
	await page.getByTestId('tx-eigenbeleg-description').fill('Preisgeld eines Wettbewerbs');
	await page.getByTestId('tx-eigenbeleg-create').click();
	// The flag and its form are gone with the old link; the new one is linked in its place.
	await expect(page.getByTestId('tx-eigenbeleg-outdated')).toHaveCount(0);
	await expect(page.getByTestId('tx-linked-receipt')).toHaveCount(1);
	await expect(page.getByTestId('tx-linked-receipt')).toContainText('EB-2026-002');
	await page.getByTestId('tx-detail-close').click();

	// The old one is still among the receipts, marked replaced.
	await tab('Belege').click();
	await page.getByTestId('receipt-search').fill('EB-2026-001');
	await expect(page.getByTestId('receipt')).toHaveCount(1);
	await page.getByTestId('receipt').click();
	await expect(page.getByTestId('receipt-replaced-note')).toContainText('EB-2026-002');
	await expect(page.getByTestId('receipt-restore')).toHaveCount(0);

	await tab('Home').click();
	await page.getByTestId('home-verlauf').click();
	await expect(
		page.getByTestId('verlauf-title').filter({ hasText: 'Eigenbeleg neu erstellt' })
	).toHaveCount(1);
});
