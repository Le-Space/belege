// The consent screen and the footer: what a first visit shows before anything
// else, that the decision is remembered and can be revisited, that the
// technical level stays out of the way until asked for, and that the footer
// names this repository as the source.
import { test, expect } from '@playwright/test';
import { acceptConsent } from './consent.js';

test('the consent screen opens on a first visit, and not after "Verstanden"', async ({ page }) => {
	/** @type {string[]} */
	const elsewhere = [];
	page.on('request', (r) => {
		if (!/^(localhost|127\.0\.0\.1)$/.test(new URL(r.url()).hostname)) elsewhere.push(r.url());
	});
	await page.goto('/');
	const dialog = page.getByTestId('consent-modal');
	await expect(dialog).toBeVisible();
	// What sets Belege apart, first and unfolded: local not cloud, crypto, bank and receipts.
	await expect(dialog).toContainText('lokal auf deinem Gerät, nicht in einer Cloud');
	const highlights = dialog.getByTestId('consent-highlights').locator('li');
	await expect(highlights).toHaveCount(3);
	await expect(highlights.nth(0)).toContainText('Lokal, nicht in der Cloud');
	await expect(highlights.nth(1)).toContainText('Krypto inklusive');
	await expect(highlights.nth(1)).toContainText('Bitcoin, Ethereum');
	await expect(highlights.nth(2)).toContainText('Bank und Belege, abgeglichen');
	// How anybody checks that this is the published app: in view, not folded (docs/verify.de.md).
	const verify = dialog.getByTestId('consent-verify');
	await expect(verify).toContainText('Ist das die echte App? Prüf es nach.');
	const guide = verify.getByTestId('consent-verify-link');
	await expect(guide).toBeVisible();
	await expect(guide).toHaveAttribute('href', /\/Le-Space\/belege\/.*\/docs\/verify\.de\.md$/);
	await expect(guide).toHaveAttribute('target', '_blank');
	// Who offers Belege and on what terms; the imprint and privacy policy of Le Space UG linked.
	const terms = dialog.getByTestId('consent-terms');
	// What a lost passkey means, in a new tab: the keys page in the reader's language.
	const keysDoc = dialog.getByTestId('consent-keys-doc');
	await expect(keysDoc).toBeVisible();
	await expect(keysDoc).toHaveAttribute('href', /\/docs\/keys\.de\.md$/);
	await expect(keysDoc).toHaveAttribute('target', '_blank');
	// A separate browser profile without extensions, recommended (docs/threat-model.md).
	await expect(dialog).toContainText('ein eigenes Browserprofil ohne Erweiterungen');
	// Folded, as are the coloured sections (#431); the loss stays in view.
	for (const id of ['consent-terms', 'consent-identity', 'consent-network', 'consent-ai']) {
		expect(await dialog.getByTestId(id).evaluate((d) => /** @type {any} */ (d).open)).toBe(false);
	}
	await expect(dialog.getByTestId('consent-loss')).toBeVisible();
	await terms.locator('summary').click();
	await expect(terms.getByTestId('consent-imprint')).toBeVisible();
	await expect(terms).toContainText('kostenlos zur Verfügung gestellt');
	await expect(terms).toContainText('nur für Vorsatz und grobe Fahrlässigkeit');
	await expect(terms.getByTestId('consent-imprint')).toHaveAttribute(
		'href',
		'https://le-space.de/#impressum'
	);
	await expect(terms.getByTestId('consent-company-privacy')).toHaveAttribute(
		'href',
		'https://credits.le-space.de/datenschutz'
	);
	// What Le Space and Stripe keep is said, not "nothing with us" (version 55).
	const where = dialog.getByTestId('consent-where');
	await expect(where).toContainText('nie deine Bücher, nie ein Beleg, kein Schlüssel');
	await expect(where).toContainText('Bei Stripe, nur wenn du mit Karte auflädst');
	await expect(where).not.toContainText('Bei uns: nichts');
	// What Belege works with, with logos drawn in the page: no third party is asked.
	const integrations = dialog.getByTestId('consent-integrations');
	await integrations.locator('summary').click();
	await expect(integrations.getByTestId('consent-integration-group')).toHaveCount(10);
	// Every chain, Monero too, and the backup service (#77) by name.
	await expect(integrations.locator('[data-integration="monero"]')).toContainText('Monero');
	await expect(integrations.locator('[data-integration="paperless"]')).toContainText(
		'Paperless-ngx'
	);
	await expect(integrations.locator('[data-integration="aleph-backup"]')).toContainText(
		'OrbitDB Storage Bridge'
	);
	await expect(
		integrations.locator('[data-integration="bitcoin"]').getByTestId('integration-logo')
	).toBeVisible();
	await expect(
		integrations.locator('[data-integration="kraken"]').getByTestId('integration-initials')
	).toHaveText('Kr');
	await expect(integrations).toContainText('Etherscan');
	expect(elsewhere).toEqual([]);
	// What Belege can do, folded until asked for.
	const features = dialog.getByTestId('consent-features');
	await expect(features.locator('h4')).toHaveCount(9);
	await expect(features.locator('h4').first()).toBeHidden();
	await features.locator('summary').click();
	await expect(features.getByRole('heading', { name: 'Krypto' })).toBeVisible();
	// Right after privacy in the list.
	await expect(features.locator('h4').nth(1)).toHaveText('Krypto');
	await expect(dialog.getByRole('heading', { name: 'Bevor du anfängst' })).toBeVisible();

	// A decision, not something to dismiss: no close control, and Escape does
	// not close it.
	await expect(dialog.getByTestId('consent-close')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(dialog).toBeVisible();

	// The four sections, in plain words.
	await expect(dialog.getByTestId('consent-identity')).toContainText('Ohne Passkey geht nichts');
	await expect(dialog.getByTestId('consent-loss')).toContainText(
		'Verlierst du alle Passkeys deiner Bücher und hast keine Wiederherstellungswörter, verlierst du den Zugang zu deinen Daten'
	);
	await expect(dialog.getByTestId('consent-network')).toContainText('Netzwerk: aus');
	// Collaboration (#6): with device sync, started under Integrationen, not switched here.
	const collaboration = dialog.getByTestId('consent-collaboration');
	await expect(collaboration).toContainText('mit Geräte-Sync');
	await expect(collaboration).toContainText('nie ihre Wurzel');
	await expect(dialog.getByTestId('consent-collaboration-switch')).toHaveCount(0);
	// Enable Banking and the LLM run only once they are set up on the bridge.
	await expect(
		dialog.locator('[data-service="enableBanking"]').getByTestId('consent-service-status')
	).toHaveText('aktiv, wenn eingerichtet');
	await expect(
		dialog.locator('[data-service="deepseek"]').getByTestId('consent-service-status')
	).toHaveText('aktiv, wenn eingerichtet');
	await expect(dialog.locator('[data-service="deepseek"]')).toContainText('außerhalb der EU');
	// Where KI helps: not ours, the model each installation sets up, only on a ✦ button.
	const ai = dialog.getByTestId('consent-ai');
	await expect(ai).toContainText('Le Space betreibt keine KI');
	await expect(ai).toContainText('lokales auf deinem eigenen Rechner');
	// Seven uses, "Konto vorschlagen" among them (docs/ai.md).
	const uses = ai.getByTestId('consent-ai-uses').locator('li');
	await expect(uses).toHaveCount(7);
	await expect(uses.filter({ hasText: '„Konto vorschlagen“' })).toHaveCount(1);
	await expect(ai).toContainText('Ohne KI, nach festen Regeln');
	// The customer portals: a browser on this Mac, only once set up.
	await expect(
		dialog.locator('[data-service="portals"]').getByTestId('consent-service-status')
	).toHaveText('aktiv, wenn eingerichtet');
	await expect(dialog.locator('[data-service="portals"]')).toContainText(
		'nur die Rechnungen herunter'
	);

	// Own wallets: a public node sees the address, only on "Synchronisieren".
	const blockchain = dialog.locator('[data-service="blockchain"]');
	await expect(blockchain.getByTestId('consent-service-status')).toHaveText(
		'aktiv, wenn eingerichtet'
	);
	await expect(blockchain).toContainText(
		'Blockchain-Abfrage (Nym/Cosmos, Ethereum/EVM, Bitcoin, Filecoin, NEAR, Solana, Hedera)'
	);
	await expect(blockchain).toContainText('IP-Adresse dieses Macs');
	// Hedera: the mainnet's Mirror Node, by name.
	await expect(blockchain).toContainText('mainnet.mirrornode.hedera.com');
	await expect(blockchain).toContainText('Synchronisieren');
	// Alchemy, when a key is set up; the key stays on the Mac.
	await expect(blockchain).toContainText('Alchemy, wenn du einen Alchemy-API-Schlüssel');

	// The invoicing app over UCEP: a relay sees the IP, only once paired.
	const ucep = dialog.locator('[data-service="ucep"]');
	await expect(ucep.getByTestId('consent-service-status')).toHaveText('aktiv, wenn gekoppelt');
	await expect(ucep).toContainText('Betreiber des Relays');

	// The relays: looked up on Aleph, only Le-Space's; what each party sees.
	const relays = dialog.locator('[data-service="relays"]');
	await expect(relays.getByTestId('consent-service-status')).toHaveText('aktiv, wenn eingerichtet');
	await expect(relays).toContainText('api.aleph.im');
	await expect(relays).toContainText('nie Inhalte');
	await expect(relays).toContainText('STUN');

	// Own devices: off until switched on here, per device.
	await expect(dialog.getByTestId('consent-devices')).toHaveAttribute('data-state', 'off');
	await expect(dialog.getByTestId('consent-devices-switch')).not.toBeChecked();
	// What goes through the relay without a direct connection, and what does not (version 70).
	await expect(dialog.getByTestId('consent-devices')).toContainText(
		'laufen die versiegelten Einträge der Bücher über das Relay, die Dateien der Belege nicht'
	);

	const before = await page.evaluate(() => Object.keys(localStorage).sort());
	await acceptConsent(page);
	// A flag, and nothing else.
	const after = await page.evaluate(() =>
		Object.fromEntries(Object.keys(localStorage).map((key) => [key, localStorage.getItem(key)]))
	);
	expect(Object.keys(after).filter((key) => !before.includes(key))).toEqual(['belege.consent']);
	// CONSENT_VERSION in src/lib/consent.js.
	expect(after['belege.consent']).toBe('70');
	await expect(page.getByTestId('passkey-onboarding')).toBeVisible();

	await page.reload();
	await expect(page.getByTestId('passkey-onboarding')).toBeVisible();
	await expect(dialog).toBeHidden();
});

test('the consent screen can be opened again, from the footer and the header', async ({ page }) => {
	await page.goto('/');
	await acceptConsent(page);
	const dialog = page.getByTestId('consent-modal');

	await expect(page.getByTestId('imprint-link')).toHaveAttribute(
		'href',
		'https://le-space.de/#impressum'
	);
	await expect(page.getByTestId('privacy-link')).toHaveAttribute(
		'href',
		'https://credits.le-space.de/datenschutz'
	);
	await page.getByTestId('consent-reopen').click();
	await expect(dialog).toBeVisible();
	await dialog.getByTestId('consent-close').click();
	await expect(dialog).toBeHidden();

	// Nothing switched on: the network is off, and the header says so.
	await expect(page.getByTestId('local-only')).toHaveAttribute('data-state', 'off');
	await expect(page.getByTestId('local-only')).toHaveText('Nur dieses Gerät');
	// The badge opens the network menu; its link opens the consent screen.
	await page.getByTestId('local-only').click();
	await expect(page.getByTestId('network-menu')).toBeVisible();
	await page.getByTestId('network-consent').click();
	await expect(dialog).toBeVisible();
	// Accepted already, so Escape may close it now.
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
});

test('the technical explanation stays hidden until "Technisch" is switched on', async ({
	page
}) => {
	await page.goto('/');
	const dialog = page.getByTestId('consent-modal');
	await expect(dialog).toBeVisible();
	const technical = dialog.locator('[data-testid^="consent-technical-"]');

	await expect(technical).toHaveCount(0);
	await expect(dialog).not.toContainText('HKDF-SHA-256');

	await dialog.getByTestId('consent-technical').click();
	await expect(dialog.getByTestId('consent-technical-identity')).toContainText('PRF-Erweiterung');
	await expect(dialog.getByTestId('consent-technical-storage')).toContainText('HKDF-SHA-256');
	await expect(dialog.getByTestId('consent-technical-network')).toContainText('ohne Transporte');
	await expect(dialog.getByTestId('consent-technical-service')).toHaveCount(12);
	await expect(
		dialog.locator('[data-service="portals"]').getByTestId('consent-technical-service')
	).toContainText('FileVault');

	// One switch for the page: the header's shows the same state.
	await dialog.getByTestId('consent-technical').click();
	await expect(technical).toHaveCount(0);
	await expect(dialog).not.toContainText('HKDF-SHA-256');
});

test('the footer credits Le Space and names this repository as the source', async ({ page }) => {
	await page.goto('/');
	await acceptConsent(page);
	const footer = page.getByTestId('app-footer');

	const source = footer.getByTestId('source-link');
	await expect(source).toHaveText('Quellcode');
	await expect(source).toHaveAttribute('href', 'https://github.com/Le-Space/belege');

	const credit = footer.getByTestId('le-space-credit');
	await expect(credit).toHaveAttribute('href', 'https://le-space.de');
	await expect(credit).toHaveAccessibleName('Le Space');
	await expect(footer).toContainText('Gebaut mit');
	const mark = credit.getByTestId('le-space-credit-mark');
	expect(await mark.getAttribute('width')).toBe('22');
	// The credit belongs to the footer only.
	await expect(page.locator('header').getByTestId('le-space-credit')).toHaveCount(0);

	// The build: the commit's instant, UTC on hover and for machines, and the
	// commit in this repository.
	const time = footer.getByTestId('build-stamp').locator('time');
	await expect(time).toHaveAttribute('datetime', /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.000Z$/);
	await expect(time).toHaveAttribute('title', /^\d{4}-\d\d-\d\d \d\d:\d\d UTC$/);
	await expect(footer.getByTestId('build-stamp').getByRole('link')).toHaveAttribute(
		'href',
		/^https:\/\/github\.com\/Le-Space\/belege\/commit\/[0-9a-f]{40}$/
	);
	// The release: v0.2.0 on a tag, v0.2.0+3 after it, linked to its GitHub release.
	const release = footer.getByTestId('release');
	await expect(release).toHaveText(/^v\d+\.\d+\.\d+(\+\d+)?$/);
	await expect(release).toHaveAttribute(
		'href',
		/^https:\/\/github\.com\/Le-Space\/belege\/releases\/tag\/v\d+\.\d+\.\d+$/
	);
});

test('"Hilfe & Support" in the footer, before any unlock: the addresses, the warning and a diagnosis', async ({
	page,
	context
}) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto('/');
	await acceptConsent(page);
	const panel = page.getByTestId('support');
	await expect(panel).toBeHidden();
	await page.getByTestId('support-link').click();
	await expect(panel).toBeVisible();
	await expect(panel.getByTestId('support-mail')).toHaveAttribute(
		'href',
		'mailto:belege@le-space.de'
	);
	await expect(panel.getByTestId('support-billing')).toHaveAttribute(
		'href',
		'mailto:support@le-space.de'
	);
	await expect(panel.getByTestId('support-never')).toContainText('Wiederherstellungswörtern');
	await expect(panel.getByTestId('support-security')).toHaveAttribute('href', /SECURITY\.md$/);
	await expect(panel.getByTestId('support-security-mail')).toHaveAttribute(
		'href',
		'mailto:security@le-space.de'
	);
	const diagnosis = panel.getByTestId('support-diagnosis');
	await expect(diagnosis).toContainText('status: locked');
	await panel.getByTestId('support-copy').click();
	await expect(panel.getByTestId('support-copied')).toHaveText('Kopiert.');
	const copied = await page.evaluate(() => navigator.clipboard.readText());
	expect(copied).toBe(await diagnosis.textContent());
	expect(copied).not.toMatch(/did:key/);
	await panel.getByTestId('support-close').click();
	await expect(panel).toBeHidden();
});
