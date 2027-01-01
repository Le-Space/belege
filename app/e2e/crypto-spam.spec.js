// A fake token's "transfer" out of an own wallet (address poisoning): a
// token without any rate, logged as sent from this wallet in a transaction
// someone else sent, to an address that starts and ends like one this wallet
// really paid. It needs no receipt and no rate, and the payment says to
// never send there. Every address, hash and amount is made up.
import { test, expect } from '@playwright/test';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';

const OWN = '0x1111111111111111111111111111111111111111';
const EXCHANGE = '0xabcd000000000000000000000000000000009876';
// Same first and last four characters as EXCHANGE.
const POISON = '0xabcd555555555555555555555555555555559876';
const STRANGER = '0x7777000000000000000000000000000000003333';

test('a fake token sent "from" the wallet needs no receipt, and warns about its address', async ({
	page
}) => {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	await page.evaluate(
		async ({ OWN, EXCHANGE, POISON, STRANGER }) => {
			const e2e = /** @type {any} */ (window).__belegeE2E;
			const wallet = await e2e.addAccount({
				source: 'ethereum',
				sourceAccountId: `${OWN}:ETH`,
				ibanLast4: '',
				name: `Wallet ETH ···${OWN.slice(-6)}`,
				currency: 'EUR',
				kind: 'wallet',
				asset: 'ETH',
				decimals: 18,
				walletAddress: OWN
			});
			const common = {
				accountId: wallet.id,
				source: 'ethereum',
				currency: 'EUR',
				counterpartyIban: '',
				endToEndId: '',
				bankCode: '',
				movement: 'transfer',
				decimals: 18
			};
			// A real payment to the exchange, earlier.
			await e2e.addTransaction({
				...common,
				sourceId: `0x${'a'.repeat(64)}:value`,
				bookedOn: '2026-10-01',
				amountCents: -8000,
				counterparty: EXCHANGE,
				counterpartyAddress: EXCHANGE,
				purpose: 'Gesendet · Tx 0xaaaa…aaaa',
				bookingType: 'Gesendet',
				txRef: `0x${'a'.repeat(64)}`,
				asset: 'ETH',
				quantity: '-50000000000000000',
				valuation: {
					rate: '1600',
					currency: 'EUR',
					source: 'coingecko',
					at: '2026-10-01T00:00:00Z'
				},
				rateMissing: null
			});
			// The fake: 1.400 "ERC" to the lookalike, in a stranger's transaction.
			await e2e.addTransaction({
				...common,
				sourceId: `0x${'b'.repeat(64)}:log:2171`,
				bookedOn: '2026-10-15',
				amountCents: 0,
				counterparty: POISON,
				counterpartyAddress: POISON,
				purpose: 'Gesendet · Tx 0xbbbb…bbbb',
				bookingType: 'Gesendet',
				txRef: `0x${'b'.repeat(64)}`,
				asset: 'ERC',
				quantity: '-1400000000000000000000',
				valuation: null,
				rateMissing: { reason: 'no rate found for ERC on 2026-10-15' },
				movedByOther: { by: STRANGER }
			});
			await e2e.runMatching();
		},
		{ OWN, EXCHANGE, POISON, STRANGER }
	);

	await page.getByRole('navigation').getByRole('link', { name: 'Zahlungen' }).click();
	await page.getByTestId('year-switch').selectOption('2026');
	// Not among the payments, but counted and one click away.
	await page.getByTestId('filter-all').click();
	await expect(page.getByTestId('filter-all')).toContainText('(1)');
	await page.getByTestId('filter-fake-tokens').click();
	await page.locator('[data-testid="transaction-month"][data-month="2026-10"]').click();
	await page.getByTestId('transaction').filter({ hasText: '0xabcd5' }).click();
	const detail = page.getByTestId('tx-detail');
	await expect(detail.getByTestId('tx-status-receipt')).toHaveAttribute(
		'data-state',
		'none-needed'
	);
	await expect(detail.getByTestId('tx-detail-classification')).toContainText(
		'Fake-Token (Adressvergiftung) – nichts bewegt, kein Beleg nötig'
	);
	const warning = detail.getByTestId('tx-spam-warning');
	await expect(warning).toContainText('Achtung: mögliche Adressvergiftung');
	await expect(warning).toContainText(POISON);
	await expect(warning).toContainText(`Sie beginnt und endet wie ${EXCHANGE}`);
	// No rate to find, none to enter.
	await expect(detail.getByTestId('tx-rate-missing')).toHaveCount(0);
	await expect(detail.getByTestId('tx-rate-input')).toHaveCount(0);
});

// An incoming token nobody asked for: Belege suggests the mark, a person
// decides, by contract; taken back, everything is as before.
test('an unasked token is suggested as fake, marked by a person, and taken back', async ({
	page
}) => {
	const FAKE = `0x${'fa'.repeat(20)}`;
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('E2E');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	await page.evaluate(
		async ({ OWN, STRANGER, FAKE }) => {
			const e2e = /** @type {any} */ (window).__belegeE2E;
			const wallet = await e2e.addAccount({
				source: 'base',
				sourceAccountId: `${OWN}:FAKE`,
				ibanLast4: '',
				name: 'Wallet FAKE',
				currency: 'EUR',
				kind: 'wallet',
				asset: 'FAKE',
				decimals: 18,
				walletAddress: OWN,
				tokenContract: FAKE
			});
			await e2e.addTransaction({
				accountId: wallet.id,
				source: 'base',
				sourceId: `0x${'c'.repeat(64)}:log:3`,
				bookedOn: '2026-10-15',
				amountCents: 0,
				currency: 'EUR',
				counterparty: STRANGER,
				counterpartyIban: '',
				counterpartyAddress: STRANGER,
				purpose: 'Erhalten · Tx 0xcccc…cccc',
				endToEndId: '',
				bookingType: 'Erhalten',
				bankCode: '',
				movement: 'transfer',
				txRef: `0x${'c'.repeat(64)}`,
				asset: 'FAKE',
				quantity: '500000000000000000000',
				decimals: 18,
				valuation: null,
				rateMissing: { reason: 'no rate source for FAKE' },
				unlistedToken: { contract: FAKE, block: 7 }
			});
			await e2e.runMatching();
		},
		{ OWN, STRANGER, FAKE }
	);

	await page.getByRole('navigation').getByRole('link', { name: 'Zahlungen' }).click();
	await page.getByTestId('year-switch').selectOption('2026');
	await page.getByTestId('filter-all').click();
	// Suggested only: it stands among the payments, its rate still missing.
	await expect(page.getByTestId('filter-fake-tokens')).toHaveCount(0);
	const month = page.locator('[data-testid="transaction-month"][data-month="2026-10"]');
	await month.click();
	await page.getByTestId('transaction').click();
	const detail = page.getByTestId('tx-detail');
	await expect(detail.getByTestId('tx-rate-missing')).toBeVisible();
	await expect(detail.getByTestId('tx-fake-suggested')).toBeVisible();
	await detail.getByTestId('tx-fake-mark').click();
	await expect(detail.getByTestId('tx-fake-effect')).toBeVisible();
	await detail.getByTestId('tx-fake-confirm').click();

	// Out of the payments, findable under its own filter.
	await expect(page.getByTestId('filter-all')).toContainText('(0)');
	await detail.getByTestId('tx-detail-close').click();
	await page.getByTestId('filter-fake-tokens').click();
	const row = page.getByTestId('transaction');
	if (!(await row.isVisible())) await month.click();
	await expect(row.getByTestId('amount')).toHaveText('kein Wert');
	await expect(row.getByTestId('no-account-badge')).toHaveCount(0);
	await row.click();
	await expect(detail.getByTestId('tx-fake-marked')).toBeVisible();
	await expect(detail.getByTestId('tx-rate-missing')).toHaveCount(0);
	await expect(detail.getByTestId('tx-detail-amount')).toHaveText('kein Wert');
	await expect(detail.getByTestId('tx-status-konto')).toHaveCount(0);
	await expect(detail.getByTestId('tx-status-receipt')).toHaveAttribute(
		'data-state',
		'none-needed'
	);
	await detail.getByTestId('tx-fake-undo').click();
	await expect(page.getByTestId('filter-all')).toContainText('(1)');
	// The filter stays while it is the one chosen, now empty.
	await expect(page.getByTestId('filter-fake-tokens')).toContainText('(0)');
});
