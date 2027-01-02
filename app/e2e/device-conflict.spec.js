// One payment changed on two devices while they could not reach each other:
// both say so once they meet again, with both versions; a person keeps one on
// the phone, and the notice goes on the Mac too. Then both write no more.
// Made-up data.
import { test, expect } from '@playwright/test';

import { acceptConsent } from './consent.js';
import { openIntegration } from './integrations.js';
import { device, samePasskey } from './devices.js';

/** @param {import('@playwright/test').Page} page @param {string} name */
const tab = (page, name) => page.getByRole('link', { name, exact: true }).click();

const DAY = new Date().toISOString().slice(0, 10);

/** @param {import('@playwright/test').Page} page */
const payments = (page) =>
	page.evaluate(() => /** @type {any} */ (window).__belegeE2E.transactions());

/** The person's account for the payment. @param {import('@playwright/test').Page} page @param {string} account */
const book = (page, account) =>
	page.evaluate(async (account) => {
		const e2e = /** @type {any} */ (window).__belegeE2E;
		const [tx] = await e2e.transactions();
		await e2e.updateTransaction(tx.id, {
			booking: { account, taxKey: '', confirmedAt: new Date().toISOString() }
		});
	}, account);

test('a payment changed on two devices at once: both say so, one choice settles it', async ({
	browser
}) => {
	test.setTimeout(300_000);
	const mac = await device(browser);
	const phone = await device(browser);
	try {
		await mac.page.goto('/');
		await acceptConsent(mac.page);
		await mac.page.getByTestId('passkey-label').fill('E2E Gleichzeitig');
		await mac.page.getByRole('button', { name: 'Passkey anlegen' }).click();
		await expect(mac.page.getByTestId('own-did')).toBeVisible();
		const did = String(await mac.page.getByTestId('own-did').getAttribute('data-did'));
		await samePasskey(mac, phone, did);

		// Connected, as device-sync.spec.js does it: the Mac's id scanned on the phone.
		await openIntegration(mac.page, 'geraete');
		await expect(mac.page.getByTestId('devices-reachable')).toContainText(
			'über den Relay erreichbar',
			{ timeout: 30_000 }
		);
		await mac.page.getByTestId('devices-qr-toggle').click();
		const code = String(await mac.page.getByTestId('devices-qr').getAttribute('data-code'));
		await openIntegration(phone.page, 'geraete');
		await expect(phone.page.getByTestId('devices-reachable')).toContainText(
			'über den Relay erreichbar',
			{ timeout: 30_000 }
		);
		await phone.page.getByTestId('devices-scan').click();
		await phone.page.evaluate((c) => {
			/** @type {any} */ (globalThis).__scanValue = c;
		}, code);
		const badge = phone.page.getByTestId('local-only');
		await expect(badge).toHaveAttribute('data-state', 'connected', { timeout: 60_000 });

		await mac.page.evaluate(
			(bookedOn) =>
				/** @type {any} */ (window).__belegeE2E.addTransaction({
					bookedOn,
					counterparty: 'Wolkenfabrik Hosting GmbH',
					purpose: 'Hosting',
					amountCents: -1234,
					currency: 'EUR'
				}),
			DAY
		);
		await expect.poll(async () => (await payments(phone.page)).length, { timeout: 90_000 }).toBe(1);

		// The phone goes off the network; each device books another account.
		await badge.click();
		await phone.page.getByTestId('network-pause').click();
		await expect(badge).toHaveAttribute('data-state', 'paused');
		await expect(mac.page.getByTestId('devices-item-state').first()).toContainText(
			'nicht verbunden',
			{ timeout: 60_000 }
		);
		await book(mac.page, '4980');
		await book(phone.page, '4964');
		await tab(mac.page, 'Home');
		await expect(mac.page.getByTestId('home-conflicts')).toHaveCount(0);

		// They meet again: both name the payment on Home.
		await phone.page.getByTestId('network-resume').click();
		await expect(badge).toHaveAttribute('data-state', 'connected', { timeout: 90_000 });
		await phone.page.keyboard.press('Escape');
		await tab(phone.page, 'Home');
		for (const d of [mac, phone]) {
			await expect(d.page.getByTestId('home-conflict')).toHaveCount(1, { timeout: 90_000 });
			await expect(d.page.getByTestId('home-conflict')).toContainText('Wolkenfabrik Hosting GmbH');
		}

		// On the phone: both versions, side by side; the one that was replaced is kept.
		await phone.page.getByTestId('home-conflict').click();
		const notice = phone.page.getByTestId('conflict');
		await expect(notice).toContainText('auf zwei Geräten gleichzeitig geändert');
		await expect(notice.getByTestId('conflict-version')).toHaveCount(2);
		await expect(notice).toContainText('Konto 4980');
		await expect(notice).toContainText('Konto 4964');
		const replaced = notice.locator('[data-testid="conflict-version"][data-current="false"]');
		const wanted = String(await replaced.getByTestId('conflict-value').textContent()).trim();
		await replaced.getByTestId('conflict-keep').click();
		await expect(notice).toHaveCount(0);

		// Settled on the Mac too, with the same account on both.
		await expect(mac.page.getByTestId('home-conflicts')).toHaveCount(0, { timeout: 90_000 });
		for (const d of [mac, phone]) {
			const [tx] = await payments(d.page);
			expect(`Konto ${tx.booking.account}`).toBe(wanted);
		}

		// At rest: after the run that follows an arriving change, nothing is written any more.
		const written = async () => {
			const [tx] = await payments(mac.page);
			const [same] = await payments(phone.page);
			return [tx.updatedAt, same.updatedAt];
		};
		await mac.page.waitForTimeout(8000);
		const before = await written();
		expect(before[0]).toBe(before[1]);
		await mac.page.waitForTimeout(8000);
		expect(await written()).toEqual(before);
	} finally {
		await mac.context.close();
		await phone.context.close();
	}
});
