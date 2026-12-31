// A member whose write right arrives late in one collection (#612): the
// owner's payment is readable, an import waits – nothing half written – and
// works by itself once the right is here. Two browsers, made-up data; one
// access list is held back by an E2E-only hook (node.js).
import { test, expect } from '@playwright/test';

import { madeUpStatement } from '../../e2e-remote/statement.mjs';
import { acceptConsent } from './consent.js';
import { openIntegration } from './integrations.js';
import { addVirtualAuthenticator } from './webauthn.js';

/**
 * @param {import('@playwright/test').Browser} browser
 * @param {string} label
 * @param {number} seed
 * @param {string} [holdList] the collection whose access list waits
 */
async function online(browser, label, seed, holdList = '') {
	const context = await browser.newContext();
	await context.addInitScript(
		({ prf, holdList }) => {
			const page = /** @type {any} */ (globalThis);
			page.__belegeTestPrf = prf;
			page.__belegeSkipPasskeySteps = true;
			if (holdList) page.__belegeHoldAccessList = holdList;
			localStorage.setItem('belege.device-sync', 'on');
		},
		{ prf: Array.from({ length: 32 }, (_, i) => (i * 13 + seed) % 256), holdList }
	);
	const page = await context.newPage();
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill(label);
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
	return { context, page };
}

test('a member reads at once and writes once their write right is here', async ({ browser }) => {
	test.setTimeout(300_000);
	const owner = await online(browser, 'E2E Inhaber', 17);
	const keeper = await online(browser, 'E2E Buchhaltung', 101, 'transactions');
	try {
		await owner.page.getByRole('link', { name: 'Zahlungen', exact: true }).click();
		await owner.page.getByTestId('add-test-transaction').click();
		await expect(owner.page.getByTestId('transaction')).toHaveCount(1);
		// The owner writes from the start.
		await expect(owner.page.getByTestId('write-access')).toHaveCount(0);

		await openIntegration(keeper.page, 'zusammenarbeit');
		await keeper.page.getByTestId('member-join-name').fill('Buchhaltung Test');
		await keeper.page.getByTestId('member-join-button').click();
		const code = await keeper.page.getByTestId('member-join-code').inputValue();
		await openIntegration(owner.page, 'zusammenarbeit');
		await owner.page.getByTestId('member-admit-name').fill('Buchhaltung Test');
		await owner.page.getByTestId('member-admit-books').fill('Wolkenfabrik Hosting GmbH');
		await owner.page.getByTestId('member-admit-code').fill(code);
		await owner.page.getByTestId('member-admit-read').click();
		await owner.page.getByTestId('member-admit-match').check();
		await owner.page.getByTestId('member-admit-button').click();
		const answer = await owner.page.getByTestId('member-answer').inputValue();
		await keeper.page.getByTestId('member-join-answer').fill(answer);
		await keeper.page.getByTestId('member-join-read').click();
		await keeper.page.getByTestId('member-join-match').check();
		await keeper.page.getByTestId('member-join-finish').click();
		await expect(keeper.page.getByTestId('member-joined')).toBeVisible();
		await keeper.page.reload();
		await keeper.page.getByTestId('open-books-member').check();
		await keeper.page.getByTestId('passkey-unlock').click();
		const books = keeper.page.getByTestId('member-books');
		await expect(books).toContainText('Wolkenfabrik Hosting GmbH');

		// Readable: the owner's payment is listed. Not writable, and the page says so.
		await keeper.page.getByRole('link', { name: 'Zahlungen', exact: true }).click();
		await expect(keeper.page.getByTestId('transaction')).toHaveCount(1, { timeout: 120_000 });
		await expect(books).toHaveAttribute('data-write-access', 'arriving');
		await expect(keeper.page.getByTestId('write-access')).toContainText(
			'Schreibrechte werden noch übertragen'
		);
		await expect(keeper.page.getByTestId('add-test-transaction')).toBeDisabled();
		await openIntegration(keeper.page, 'bank');
		const file = keeper.page.getByTestId('camt-file');
		await expect(file).toBeDisabled();
		// What no button holds back is refused as a whole, with words the person reads.
		const refused = await keeper.page.evaluate(() =>
			/** @type {any} */ (window).__belegeE2E
				.addTransaction({
					bookedOn: '2026-10-03',
					counterparty: 'Stromwerk Test AG',
					amountCents: -1
				})
				.then(
					() => '',
					(/** @type {any} */ e) => String(e?.message ?? e)
				)
		);
		expect(refused).toContain('Es wurde nichts gespeichert');

		// The right arrives: the hint goes and the import opens, without a reload.
		await keeper.page.evaluate(() => /** @type {any} */ (globalThis).__belegeReleaseAccessList());
		await expect(books).toHaveAttribute('data-write-access', 'ready', { timeout: 60_000 });
		await expect(keeper.page.getByTestId('write-access')).toHaveCount(0);
		await expect(file).toBeEnabled();
		await file.setInputFiles(
			madeUpStatement({
				runId: 'e2e',
				iban: 'DE00000000000000002222',
				owner: 'Wolkenfabrik Hosting GmbH',
				counterparty: 'Stromwerk Test AG',
				amount: '56.78',
				purpose: 'Strom Oktober'
			})
		);
		await expect(keeper.page.getByTestId('camt-result')).toContainText('Neu: 1');
		await expect(keeper.page.getByTestId('camt-error')).toHaveCount(0);

		// And the owner gets it.
		await owner.page.getByRole('link', { name: 'Zahlungen', exact: true }).click();
		await expect(owner.page.getByTestId('transaction')).toHaveCount(2, { timeout: 120_000 });
	} finally {
		await owner.context.close();
		await keeper.context.close();
	}
});
