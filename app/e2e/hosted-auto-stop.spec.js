// The hosted bridge stops itself (#1059): the setting under "Gehostete
// Bridge", kept sealed; at the start, after the attestation, the VM gets it
// as `auto_stop` with a FORGET of exactly this VM signed in the browser; ten
// minutes before a stop the app warns, and "1 Stunde später" hands the VM a
// later time after attesting it again; when the VM has sent its FORGET, the
// next opening says it stopped by itself and takes the bridge off the
// devices. A fake Aleph (it checks the signature and the signer's right when
// the FORGET comes), a stand-in for the VM's attestation agent behind a fake
// attest relay, and a stand-in for the VM's status page. Made-up passkey,
// passphrase and times; nothing is real.
import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';

import { FAKE_INSTANCE_CREDITS_PER_HOUR, startFakeAleph } from '@belege/bridge/testing/aleph';
import {
	FAKE_POLICY,
	startFakeAttestAgent,
	startFakeAttestRelay
} from '@belege/bridge/testing/attest-agent';
import { acceptConsent } from './consent.js';
import { openIntegration } from './integrations.js';
import { device } from './devices.js';

const PUBLISHED = '11'.repeat(48);
const published = {
	policy: FAKE_POLICY,
	measurements: [{ platform: 'sev_snp', registers: { launch: PUBLISHED } }]
};

/**
 * The VM's status page (belege-bridge-status), as a test serves it: `autoStop` is what the test
 * sets, the rest says the bridge is ready.
 */
async function startStatusPage() {
	/** @type {{ reason: string, inSeconds: number, stopping?: boolean } | null} */
	let autoStop = null;
	const server = createServer((req, res) => {
		res.setHeader('access-control-allow-origin', '*');
		if (req.url !== '/bridge/status.json') {
			res.writeHead(404).end();
			return;
		}
		const now = Math.floor(Date.now() / 1000);
		res.writeHead(200, { 'content-type': 'application/json' });
		res.end(
			JSON.stringify({
				v: 1,
				phase: 'ready',
				node: { peerId: 'made-up', armed: true, addrs: [], relayed: true },
				timeline: { unlocked: now - 60, bridge: now - 50, node: now - 50, relay: now - 40 },
				capabilities: { autoStop: 1 },
				...(autoStop
					? {
							autoStop: {
								reason: autoStop.reason,
								at: now + autoStop.inSeconds,
								stopping: autoStop.stopping === true
							}
						}
					: {}),
				at: now
			})
		);
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
	const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
	return {
		url: `http://127.0.0.1:${port}`,
		/** @param {typeof autoStop} next */
		set(next) {
			autoStop = next;
		},
		close: () => new Promise((resolve) => server.close(() => resolve(undefined)))
	};
}

test('the hosted bridge stops itself: the setting, the signed FORGET at the start, the warning, "1 Stunde später", and the next opening', async ({
	browser
}) => {
	test.setTimeout(240_000);
	const aleph = await startFakeAleph({ accounts: {} });
	const status = await startStatusPage();
	const mac = await device(browser);
	await mac.page.addInitScript(
		([alephUrl, statusUrl]) => {
			localStorage.setItem('belege.e2e.alephUrl', alephUrl);
			localStorage.setItem('belege.e2e.hostedStatusUrl', statusUrl);
		},
		[aleph.url, status.url]
	);
	/** @type {Awaited<ReturnType<typeof startFakeAttestAgent>> | undefined} */
	let vmAgent;
	/** @type {Awaited<ReturnType<typeof startFakeAttestRelay>> | undefined} */
	let vmRelay;
	try {
		await mac.page.goto('/');
		await acceptConsent(mac.page);
		await mac.page.getByTestId('passkey-label').fill('E2E Selbst beenden');
		await mac.page.getByRole('button', { name: 'Passkey anlegen' }).click();
		await expect(mac.page.getByTestId('own-did')).toBeVisible();
		await openIntegration(mac.page, 'geraete');
		await expect(mac.page.getByTestId('devices-reachable')).toContainText(
			'über den Relay erreichbar',
			{ timeout: 30_000 }
		);
		const owner = await mac.page.evaluate(() =>
			/** @type {any} */ (window).__belegeE2E.alephAddress()
		);
		vmAgent = await startFakeAttestAgent({ measurement: PUBLISHED, owner });
		vmRelay = await startFakeAttestRelay(vmAgent);
		await mac.page.evaluate(
			([url, pins]) => {
				localStorage.setItem('belege.e2e.attestUrl', url);
				localStorage.setItem('belege.e2e.hostedPins', pins);
				localStorage.setItem('belege.e2e.hostedPatience', JSON.stringify({ delayMs: 1_000 }));
			},
			[vmRelay.url, JSON.stringify(published)]
		);
		await openIntegration(mac.page, 'bridge');

		// Off by default; set to half an hour without a request, kept sealed in the books.
		const form = mac.page.getByTestId('hosted-auto-stop');
		await expect(form.getByTestId('hosted-auto-stop-off')).toBeVisible();
		await form.getByTestId('hosted-auto-stop-idle').selectOption('30');
		await form.getByTestId('hosted-auto-stop-save').click();
		await expect(form.getByTestId('hosted-auto-stop-done')).toHaveText('Gespeichert.');
		await expect(form.getByTestId('hosted-auto-stop-off')).toHaveCount(0);

		// Start: the VM gets the setting and its FORGET only after the attestation, with the rest.
		aleph.fund(owner, 30 * FAKE_INSTANCE_CREDITS_PER_HOUR);
		await mac.page.getByTestId('hosted-bridge-start-passphrase').fill('not-the-real-passphrase');
		await mac.page.getByTestId('hosted-bridge-start').click();
		await expect
			.poll(
				async () => {
					const error = mac.page.getByTestId('hosted-bridge-error');
					if (await error.isVisible())
						throw new Error(`start failed: ${await error.textContent()}`);
					return mac.page.getByTestId('hosted-bridge-state').isVisible();
				},
				{ timeout: 90_000, intervals: [500] }
			)
			.toBe(true);
		const [[instance]] = [...aleph.instances];
		expect(vmAgent.received.luks_passphrase).toBe('not-the-real-passphrase');
		const first = JSON.parse(vmAgent.received.auto_stop);
		expect(first).toMatchObject({ v: 1, idleMinutes: 30, dailyAt: null, postponeUntil: 0 });
		expect(first.forget.api).toBe(aleph.url);
		const message = first.forget.message;
		expect(message.type).toBe('FORGET');
		expect(message.sender.toLowerCase()).toBe(owner.toLowerCase());
		expect(JSON.parse(message.item_content)).toMatchObject({
			address: owner,
			hashes: [instance],
			aggregates: [],
			reason: 'belege: hosted bridge stopped itself'
		});
		// Nothing was sent to Aleph: the VM holds the FORGET until a stop is due.
		expect(aleph.instances.get(instance)?.status).toBe('processed');

		// The books record that this VM holds the setting: nothing differs (#1073).
		await expect(form.getByTestId('hosted-auto-stop-due')).toHaveCount(0);
		await expect(form.getByTestId('hosted-auto-stop-differs')).toHaveCount(0);

		// As if it had been unlocked on a member's device, which cannot sign the VM's FORGET:
		// the books say "on", the VM holds none – and the card says so instead of showing it as on.
		await mac.page.evaluate(
			(handed) => /** @type {any} */ (window).__belegeE2E.setHostedAutoStopHanded(handed),
			{ at: new Date().toISOString(), setting: null, why: 'member' }
		);
		await openIntegration(mac.page, 'geraete');
		await openIntegration(mac.page, 'bridge');
		const differs = mac.page
			.getByTestId('hosted-auto-stop')
			.getByTestId('hosted-auto-stop-differs');
		await expect(differs).toHaveAttribute('data-code', 'notHanded.member', { timeout: 30_000 });
		await expect(differs).toContainText('nicht bekommen');
		// "Speichern" on the owner's device hands it over, attested again: the difference is gone.
		const before = vmAgent.received.auto_stop;
		await mac.page.getByTestId('hosted-auto-stop').getByTestId('hosted-auto-stop-save').click();
		await expect(
			mac.page.getByTestId('hosted-auto-stop').getByTestId('hosted-auto-stop-done')
		).toContainText('übergeben', { timeout: 60_000 });
		await expect(differs).toHaveCount(0);
		expect(vmAgent.received.auto_stop).not.toBe(before);
		expect(JSON.parse(vmAgent.received.auto_stop).idleMinutes).toBe(30);

		// The VM says a quiet stop is five minutes away: the app warns on every page.
		status.set({ reason: 'idle', inSeconds: 300 });
		await mac.page.reload();
		await mac.page.getByRole('button', { name: 'Mit gespeichertem Passkey entsperren' }).click();
		await expect(mac.page.getByTestId('own-did')).toBeVisible({ timeout: 30_000 });
		await mac.page
			.getByRole('navigation', { name: 'Hauptnavigation' })
			.getByRole('link', { name: 'Belege' })
			.click();
		const warning = mac.page.getByTestId('hosted-auto-stop-warning');
		await expect(warning).toContainText('beendet sich gegen', { timeout: 60_000 });
		await expect(warning).toHaveAttribute('data-reason', 'idle');

		// "1 Stunde später": attested again, and the VM gets a later time and a new FORGET.
		const askedAt = Math.floor(Date.now() / 1000);
		status.set({ reason: 'idle', inSeconds: 3900 });
		await warning.getByTestId('hosted-auto-stop-later').click();
		await expect
			.poll(() => JSON.parse(/** @type {any} */ (vmAgent).received.auto_stop).postponeUntil, {
				timeout: 60_000
			})
			.toBeGreaterThanOrEqual(askedAt + 300 + 3600 - 5);
		const later = JSON.parse(vmAgent.received.auto_stop);
		expect(later.idleMinutes).toBe(30);
		expect(later.forget.message.item_hash).not.toBe(message.item_hash);
		await expect(warning).toHaveCount(0, { timeout: 30_000 });

		// The VM sends its FORGET, as belege-bridge-auto-stop does: Aleph takes it, the VM is gone.
		const sent = await fetch(`${aleph.url}/api/v0/messages`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ sync: false, message: later.forget.message })
		});
		expect(sent.ok).toBe(true);
		expect(aleph.instances.get(instance)?.status).toBe('forgotten');
		status.set(null);

		// The next opening: stopped by itself, and its bridge is no device any more.
		await mac.page.reload();
		await mac.page.getByRole('button', { name: 'Mit gespeichertem Passkey entsperren' }).click();
		await expect(mac.page.getByTestId('own-did')).toBeVisible({ timeout: 30_000 });
		await openIntegration(mac.page, 'bridge');
		await expect(mac.page.getByTestId('hosted-bridge-vm')).toContainText('selbst beendet', {
			timeout: 60_000
		});
		await expect(mac.page.getByTestId('hosted-bridge-start')).toBeVisible();
		await openIntegration(mac.page, 'geraete');
		await expect(
			mac.page.getByTestId('devices-item').filter({ hasText: 'Gehostete Bridge' })
		).toHaveCount(0, { timeout: 30_000 });
	} finally {
		await vmRelay?.close();
		await vmAgent?.close();
		await status.close();
		await aleph.close();
	}
});
