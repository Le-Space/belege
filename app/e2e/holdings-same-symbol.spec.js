// Two different tokens of one symbol at the balance-sheet date, end to end:
// two rows and two sums with the contract, a rate by hand for one of them only,
// then joined by a person as one coin and taken apart again. No bridge, so no
// rate is asked. Every contract, address, amount and rate is made up.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

const A = `0x${'a1'.repeat(20)}`;
const B = `0x${'b2'.repeat(20)}`;
const EVM = '0x00000000000000000000000000000000000000b0';

test('two tokens of one symbol: apart, joined by hand, apart again', async ({ page }) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	await page.evaluate(
		async ({ tokens, EVM }) => {
			const e2e = /** @type {any} */ (window).__belegeE2E;
			for (const { name, source, contract, cents } of tokens) {
				const a = await e2e.addAccount({
					source,
					sourceAccountId: `${EVM}:XYZ`,
					ibanLast4: '',
					name,
					currency: 'EUR',
					kind: 'wallet',
					asset: 'XYZ',
					decimals: 0,
					walletAddress: EVM,
					tokenContract: contract,
					ledgerAccount: '1520'
				});
				await e2e.addTransaction({
					currency: 'EUR',
					counterpartyIban: '',
					endToEndId: '',
					bankCode: '',
					accountId: a.id,
					source,
					sourceId: `made-up-${source}`,
					bookedOn: '2025-03-01',
					bookedAt: '2025-03-01T10:00:00Z',
					amountCents: cents,
					counterparty: '0x00000000000000000000000000000000000000c0',
					purpose: 'Eingang',
					movement: 'transfer',
					asset: 'XYZ',
					quantity: '10',
					decimals: 0,
					rateMissing: null
				});
			}
			await e2e.runMatching();
		},
		{
			EVM,
			tokens: [
				{ name: 'Wallet A', source: 'ethereum', contract: A, cents: 100000 },
				{ name: 'Wallet B', source: 'base', contract: B, cents: 1000 }
			]
		}
	);

	await page.getByTestId('tab-zahlungen').click();
	await page.getByTestId('payments-export').click();
	await page.getByTestId('payments-export-holdings').click();
	await page.getByTestId('holdings-year').selectOption('2025');

	const cost = page.getByTestId('holdings-cost');
	const nameB = 'XYZ (Base 0xb2b2…b2b2)';
	await expect(page.getByTestId('holdings-token')).toHaveText([
		nameB,
		'XYZ (Ethereum 0xa1a1…a1a1)'
	]);
	await expect(cost).toHaveText([/^10,00/, /^1\.000,00/]);
	await expect(page.getByTestId('holdings-asset-total')).toHaveCount(2);

	// A rate by hand is the one token's.
	await page.getByTestId('holdings-manual-asset').selectOption({ label: nameB });
	await page.getByTestId('holdings-manual-rate-input').fill('0,50');
	await page.getByTestId('holdings-manual-reason').fill('erfundener Kurs für den Test');
	await page.getByTestId('holdings-manual-save').click();
	await expect(page.getByTestId('holdings-manual-rate')).toContainText(nameB);
	await expect(page.getByTestId('holdings-value')).toHaveText([/^5,00/, '—']);

	// Joined: one pool, one sum, and the rate counts for both. It asks first.
	await page.getByTestId('holdings-join').click();
	await expect(page.getByTestId('holdings-coins-confirm')).toContainText('schon exportierten');
	await expect(cost).toHaveText([/^10,00/, /^1\.000,00/]);
	await page.getByTestId('holdings-coins-yes').click();
	await expect(cost).toHaveText([/^505,00/, /^505,00/]);
	await expect(page.getByTestId('holdings-asset-total')).toHaveCount(1);
	await expect(page.getByTestId('holdings-value')).toHaveText([/^5,00/, /^5,00/]);
	await expect(page.getByTestId('holdings-token')).toHaveCount(0);

	await page.getByTestId('holdings-separate').click();
	await page.getByTestId('holdings-coins-yes').click();
	await expect(cost).toHaveText([/^10,00/, /^1\.000,00/]);
	await expect(page.getByTestId('holdings-same-symbol')).toContainText('Wallet A');
	await page.getByTestId('holdings-same-symbol').screenshot({
		path: test.info().outputPath('same-symbol.png')
	});
});
