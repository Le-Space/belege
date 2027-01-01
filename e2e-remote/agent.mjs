// One person in front of Belege, driven through the UI only (#625).
//
// A production build has no test hooks: no `window.__belegeE2E`, no PRF
// override, no "Testbuchung anlegen", no skipping of the passkey steps. So the
// agent does what a person does: Chrome's virtual authenticator (over CDP)
// answers the passkey prompts, "Weiter" is clicked between them, a booking
// comes in as a bank statement file, and everything it checks is what the page
// shows. The same code drives a local Chromium and one on an Aleph VM.

import { RefusedPartError, isRefusedPart, pastRefusals } from './refused.mjs';

const DEFAULT_TIMEOUT = 120_000;

/** Timestamped live progress line, so the CI log shows what the run is doing. */
export function progress(message) {
	console.log(`[remote-collab ${new Date().toISOString()}] ${message}`);
}

const PEER_ID = /\b(12D3KooW[1-9A-HJ-NP-Za-km-z]{44,48}|Qm[1-9A-HJ-NP-Za-km-z]{44})\b/;

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class BelegeAgent {
	/**
	 * @param {{ name: string, browser: import('playwright').Browser, appUrl: string, timeout?: number, debug?: string }} options
	 *   `debug`: libp2p's log namespaces to switch on in the page (`libp2p:webrtc*,…`); what they print is kept in `debugLog`
	 */
	constructor({ name, browser, appUrl, timeout = DEFAULT_TIMEOUT, debug = '' }) {
		this.name = name;
		this.browser = browser;
		this.appUrl = appUrl;
		this.timeout = timeout;
		/** @type {import('playwright').BrowserContext | null} */
		this.context = null;
		/** @type {import('playwright').Page | null} */
		this.page = null;
		/** @type {string[]} */
		this.log = [];
		this.debug = debug;
		/** What libp2p's logger printed, when `debug` names namespaces. @type {string[]} */
		this.debugLog = [];
		/** @type {Record<string, unknown>} */
		this.facts = {};
		/** Unlocked as a member (the books of another), for an unlock after a reload. */
		this.member = false;
		/** A page's code failed to load since the last reload (see waitForBooking). */
		this.routeFailed = false;
		this.routeReloads = 0;
		/** Requests the web host answered with HTTP 429. */
		this.refusals = 0;
	}

	/** A fresh profile, a virtual authenticator with PRF, the app opened. */
	async open() {
		// German, as the app's own E2E suite reads it; the texts asserted below are German.
		this.context = await this.browser.newContext({
			locale: 'de-DE',
			viewport: { width: 1280, height: 900 }
		});
		// libp2p's logger reads the namespaces from localStorage.debug, in a
		// production build too: how a connection came about, or did not.
		if (this.debug) {
			await this.context.addInitScript((namespaces) => {
				try {
					localStorage.setItem('debug', namespaces);
				} catch {
					// No storage on this page: no log.
				}
				// What the browser's own WebRTC does behind libp2p: which servers it
				// asks, which candidates it finds, how far ICE gets. libp2p logs
				// only that a candidate failed, not why.
				const Native = window.RTCPeerConnection;
				if (!Native || /** @type {any} */ (window).__rtcWatched) return;
				/** @type {any} */ (window).__rtcWatched = true;
				let count = 0;
				const say = (/** @type {string} */ text) => console.debug(`rtc ${text}`);
				window.RTCPeerConnection = new Proxy(Native, {
					construct(target, args) {
						const pc = new target(...args);
						const id = ++count;
						const servers = (args[0]?.iceServers ?? []).flatMap((/** @type {any} */ s) => s.urls);
						say(`#${id} new, ice servers: ${servers.join(' ') || 'none'}`);
						pc.addEventListener('icecandidate', (e) =>
							say(`#${id} candidate ${e.candidate ? e.candidate.candidate : '(end)'}`)
						);
						pc.addEventListener('icecandidateerror', (/** @type {any} */ e) =>
							say(`#${id} candidate error ${e.errorCode} ${e.url} ${e.errorText}`)
						);
						pc.addEventListener('iceconnectionstatechange', () =>
							say(`#${id} ice ${pc.iceConnectionState}`)
						);
						pc.addEventListener('connectionstatechange', () =>
							say(`#${id} connection ${pc.connectionState}`)
						);
						const addIce = pc.addIceCandidate.bind(pc);
						pc.addIceCandidate = (/** @type {any} */ candidate, ...rest) => {
							say(`#${id} remote candidate ${candidate?.candidate ?? '(end)'}`);
							return addIce(candidate, ...rest);
						};
						return pc;
					}
				});
			}, this.debug);
		}
		this.page = await this.context.newPage();
		this.page.on('console', (message) => {
			const type = message.type();
			const text = message.text();
			if (this.debug && (type === 'debug' || type === 'log') && this.debugLog.length < 40_000) {
				this.debugLog.push(
					`${new Date().toISOString()} ${text.replace(/%c|color: [^ ]+|font-weight: [a-z]+/g, '').slice(0, 1500)}`
				);
			}
			if (type !== 'error' && type !== 'warning' && !/relay|dial|sync|libp2p/i.test(text)) return;
			this.log.push(`[${type}] ${text.slice(0, 500)}`);
			if (this.log.length > 200) this.log.shift();
			// The gateway answers 429 now and then; a page whose code was refused
			// stays broken in this document, however often it is opened again.
			if (isRefusedPart(text)) this.routeFailed = true;
			// The app looks for a bridge on this machine; there is none here.
			const bridgeProbe = /127\.0\.0\.1:8765|net::ERR_FAILED|status of 404/.test(text);
			if (type === 'error' && !bridgeProbe) {
				progress(`[${this.name} console.${type}] ${text.slice(0, 300)}`);
			}
		});
		this.page.on('response', (response) => {
			if (response.status() === 429) this.facts.refusals = ++this.refusals;
		});
		this.page.on('pageerror', (error) => progress(`[${this.name} pageerror] ${error.message}`));

		await this.addVirtualAuthenticator();
		progress(`[${this.name}] opening ${this.appUrl}`);
		await this.page.goto(this.appUrl, { waitUntil: 'domcontentloaded', timeout: this.timeout });
		this.facts.userAgent = await this.page.evaluate(() => navigator.userAgent);
		this.facts.release = await this.release();
		progress(`[${this.name}] app release ${this.facts.release || 'unknown'}`);
	}

	/**
	 * A platform authenticator with PRF, resident keys and user verification
	 * (as app/e2e/webauthn.js, without the E2E-only skip of the steps). It needs
	 * a CDP session: over `chromium.connect` to the Aleph VM that goes through
	 * the Playwright protocol, and if it does not, the run says so here.
	 */
	async addVirtualAuthenticator() {
		const page = /** @type {import('playwright').Page} */ (this.page);
		let cdp;
		try {
			cdp = await page.context().newCDPSession(page);
			await cdp.send('WebAuthn.enable');
			const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
				options: {
					protocol: 'ctap2',
					ctap2Version: 'ctap2_1',
					transport: 'internal',
					hasResidentKey: true,
					hasUserVerification: true,
					isUserVerified: true,
					hasLargeBlob: true,
					hasPrf: true,
					automaticPresenceSimulation: true
				}
			});
			this.facts.virtualAuthenticator = 'ok';
			this.facts.authenticatorId = authenticatorId;
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			this.facts.virtualAuthenticator = `failed: ${message}`;
			throw new Error(
				`${this.name}: no virtual authenticator over this browser connection (CDP WebAuthn): ${message}`
			);
		}
		this.cdp = cdp;
	}

	/** The release the footer names (`v0.28.0`), or '' when it names none. */
	async release() {
		const page = /** @type {import('playwright').Page} */ (this.page);
		const footer = page.getByTestId('release');
		await footer.waitFor({ state: 'attached', timeout: 30_000 }).catch(() => {});
		return ((await footer.textContent().catch(() => '')) ?? '').trim();
	}

	/** The consent screen: "Eigene Geräte" switched on, then "Verstanden". */
	async acceptConsentWithDevices() {
		const page = /** @type {import('playwright').Page} */ (this.page);
		const dialog = page.getByTestId('consent-modal');
		await dialog.waitFor({ state: 'visible', timeout: this.timeout });
		// The switch sits in the network section, folded on a first visit.
		const network = dialog.getByTestId('consent-network');
		if ((await network.getAttribute('open')) === null) {
			await network.locator('summary').first().click();
		}
		const devices = dialog.getByTestId('consent-devices');
		if ((await devices.getAttribute('data-state')) !== 'on') {
			await devices.locator('label').first().click();
			await waitForAttribute(devices, 'data-state', 'on', 15_000);
		}
		// "Ich habe Nutzung und Haftung gelesen" (#1053): "Verstanden" stays
		// disabled until it is ticked.
		await dialog.getByTestId('consent-read').check();
		await dialog.getByTestId('consent-proceed').click();
		await dialog.waitFor({ state: 'hidden', timeout: 30_000 });
		this.facts.deviceSyncAtConsent = 'on';
	}

	/**
	 * "Passkey anlegen", and "Weiter" between the prompts (the steps dialog of
	 * #429, which only E2E builds can skip).
	 *
	 * @param {string} label
	 */
	async createPasskey(label) {
		const page = /** @type {import('playwright').Page} */ (this.page);
		const create = async () => {
			await page.getByTestId('passkey-label').fill(label);
			await page.getByTestId('passkey-create').click();
			await this.throughPasskeySteps(page.getByTestId('own-did'));
		};
		await pastRefusals(create, {
			...this.onRefusal(),
			again: async () => {
				this.routeFailed = false;
				await page.reload({ waitUntil: 'domcontentloaded' });
				await page
					.getByTestId('passkey-create')
					.waitFor({ state: 'visible', timeout: this.timeout });
				// The passkey may have been made before the part was missing: then the
				// page offers to unlock with it, and a second one would be another person.
				const unlock = page.getByTestId('passkey-unlock');
				if (!(await unlock.isVisible())) return create();
				await unlock.click();
				await this.throughPasskeySteps(page.getByTestId('own-did'));
			}
		});
		this.facts.did = await page.getByTestId('own-did').getAttribute('data-did');
	}

	/**
	 * Unlock after a reload: the books chosen on the unlock screen.
	 *
	 * @param {{ member?: boolean }} [options]
	 */
	async reloadAndUnlock({ member = false } = {}) {
		const unlock = () => this.#reloadAndUnlock(member);
		await pastRefusals(unlock, { ...this.onRefusal(), again: unlock });
	}

	/** What `pastRefusals` tells while it waits. */
	onRefusal() {
		return {
			onWait: (/** @type {number} */ ms, /** @type {number} */ attempt) => {
				this.facts.refusedReloads = Number(this.facts.refusedReloads ?? 0) + 1;
				progress(
					`[${this.name}] the web host refused a part of the app (HTTP 429 so far: ${this.refusals}); reload ${attempt} in ${ms / 1000} s`
				);
			}
		};
	}

	/** @param {boolean} member */
	async #reloadAndUnlock(member) {
		const page = /** @type {import('playwright').Page} */ (this.page);
		this.member = member;
		this.routeFailed = false;
		await page.reload({ waitUntil: 'domcontentloaded' });
		await page.getByTestId('passkey-unlock').waitFor({ state: 'visible', timeout: this.timeout });
		if (member) await page.getByTestId('open-books-member').check();
		await page.getByTestId('passkey-unlock').click();
		await this.throughPasskeySteps(
			member ? page.getByTestId('member-books') : page.getByTestId('own-did')
		);
	}

	/**
	 * Click "Weiter" on every step until `done` shows; a passkey error ends it.
	 *
	 * @param {import('playwright').Locator} done
	 */
	async throughPasskeySteps(done) {
		const page = /** @type {import('playwright').Page} */ (this.page);
		const deadline = Date.now() + this.timeout;
		let steps = 0;
		while (Date.now() < deadline) {
			if (await done.isVisible().catch(() => false)) {
				this.facts.passkeySteps = steps;
				return;
			}
			const error = page.getByTestId('passkey-error');
			if (await error.isVisible().catch(() => false)) {
				const text = (await error.textContent())?.trim() ?? '';
				if (isRefusedPart(text)) {
					throw new RefusedPartError(
						`${this.name}: a part of the app did not arrive from the web host (HTTP 429: ${this.refusals}), not a sync failure: ${text}`
					);
				}
				throw new Error(`${this.name}: passkey error: ${text}`);
			}
			const next = page.getByTestId('passkey-step-continue');
			if (await next.isVisible().catch(() => false)) {
				await next.click();
				steps += 1;
			}
			await sleep(250);
		}
		throw new Error(`${this.name}: the passkey flow did not finish within ${this.timeout} ms`);
	}

	/** @param {string} id e.g. 'bank', 'geraete', 'zusammenarbeit' */
	async openIntegration(id) {
		const page = /** @type {import('playwright').Page} */ (this.page);
		await page.getByTestId('tab-integrationen').click();
		await page.waitForURL(/\/integrationen\/?$/, { timeout: 30_000 });
		await page.getByTestId(`integration-${id}`).click();
		await page.getByTestId('integration-title').waitFor({ state: 'visible', timeout: 30_000 });
	}

	/**
	 * A booking, entered as a person does without a bank connection: a
	 * statement file chosen under Integrationen → Bank.
	 *
	 * @param {{ name: string, mimeType: string, buffer: Buffer }} file
	 */
	async importStatement(file) {
		const page = /** @type {import('playwright').Page} */ (this.page);
		await this.openIntegration('bank');
		await page.getByTestId('camt-file').setInputFiles(file);
		const result = page.getByTestId('camt-result').last();
		const error = page.getByTestId('camt-error');
		const deadline = Date.now() + 60_000;
		while (Date.now() < deadline) {
			if (await error.isVisible().catch(() => false)) {
				throw new Error(`${this.name}: statement refused: ${(await error.textContent())?.trim()}`);
			}
			const text = (await result.textContent().catch(() => '')) ?? '';
			if (/Neu: 1\b/.test(text)) return text.trim();
			await sleep(250);
		}
		throw new Error(`${this.name}: the statement did not import within 60 s`);
	}

	/**
	 * Wait until the page says this member may write. Payments can be here before
	 * the write right has arrived in every collection; until then the app takes
	 * no import. A release from before the app said so is reported, not failed.
	 *
	 * @param {number} [timeout]
	 */
	async waitForWriteAccess(timeout = this.timeout) {
		const page = /** @type {import('playwright').Page} */ (this.page);
		const books = page.getByTestId('member-books');
		const deadline = Date.now() + timeout;
		let state = await books.getAttribute('data-write-access');
		if (state === null) {
			progress(`[${this.name}] this release does not show whether write access is here`);
			return;
		}
		while (state !== 'ready') {
			if (Date.now() > deadline) {
				const said = await page
					.getByTestId('write-access')
					.textContent({ timeout: 2_000 })
					.catch(() => '');
				throw new Error(
					`${this.name}: no write access within ${timeout} ms (${state}): ${(said ?? '').trim()}`
				);
			}
			await sleep(250);
			state = await books.getAttribute('data-write-access');
		}
	}

	/** Zahlungen, every payment listed (an empty list has no filter yet). */
	async openPayments() {
		const page = /** @type {import('playwright').Page} */ (this.page);
		await page.getByTestId('tab-zahlungen').click();
		await page.waitForURL(/\/zahlungen\/?$/, { timeout: 30_000 });
		await this.showAllPayments();
	}

	async showAllPayments() {
		const page = /** @type {import('playwright').Page} */ (this.page);
		const all = page.getByTestId('filter-all');
		if (
			(await all.isVisible().catch(() => false)) &&
			(await all.getAttribute('aria-pressed')) !== 'true'
		) {
			await all.click().catch(() => {});
		}
	}

	/**
	 * Wait until Zahlungen lists a payment with this text.
	 *
	 * @param {string} text
	 * @param {number} [timeout]
	 */
	async waitForBooking(text, timeout = this.timeout) {
		const page = /** @type {import('playwright').Page} */ (this.page);
		await this.openPayments();
		const row = page.getByTestId('transaction').filter({ hasText: text });
		const deadline = Date.now() + timeout;
		let reopened = Date.now();
		while (Date.now() < deadline) {
			if (
				await row
					.first()
					.isVisible()
					.catch(() => false)
			)
				return;
			// Zahlungen's code was refused (a 429 from the gateway): only a reload
			// brings it back, and with it the unlock. Not the sync's fault.
			if (this.routeFailed && this.routeReloads < 3) {
				this.routeReloads += 1;
				this.facts.routeReloads = this.routeReloads;
				progress(`[${this.name}] a page's code did not load; reloading (${this.routeReloads}/3)`);
				await sleep(10_000);
				await this.reloadAndUnlock({ member: this.member });
				await this.openPayments();
				reopened = Date.now();
				continue;
			}
			// The first payment brings the filter along.
			await this.showAllPayments();
			// The list follows the books live; opening it again now and then
			// costs nothing and rules out a filter that changed under it.
			if (Date.now() - reopened > 30_000) {
				await this.openPayments();
				reopened = Date.now();
			}
			await sleep(500);
		}
		if (this.routeFailed) {
			throw new RefusedPartError(
				`${this.name}: a part of the app did not arrive from the web host (HTTP 429: ${this.refusals}) after ${this.routeReloads} reloads, not a sync failure; Zahlungen could not be read`
			);
		}
		throw new Error(`${this.name}: no payment "${text}" in Zahlungen within ${timeout} ms`);
	}

	/**
	 * What the network menu says: the badge's state, own devices, the relay
	 * lights of the mode the node runs in (their title names the relays).
	 */
	async networkStatus() {
		const page = /** @type {import('playwright').Page} */ (this.page);
		const badge = page.getByTestId('local-only');
		const status = {
			badge: await badge.getAttribute('data-state').catch(() => null),
			title: await badge.getAttribute('title').catch(() => null),
			/** @type {string | null} */
			devices: null,
			/** @type {{ kind: string | null, state: string | null, text: string, relays: string }[]} */
			lights: []
		};
		await badge.click();
		const menu = page.getByTestId('network-menu');
		try {
			await menu.waitFor({ state: 'visible', timeout: 10_000 });
			status.devices =
				(await menu
					.getByTestId('network-devices-state')
					.textContent({ timeout: 2_000 })
					.catch(() => null)) ?? null;
			for (const light of await menu.locator('[data-testid^="relay-light-"]').all()) {
				status.lights.push({
					kind: ((await light.getAttribute('data-testid')) ?? '').replace('relay-light-', ''),
					state: await light.getAttribute('data-state'),
					text: ((await light.textContent()) ?? '').trim(),
					relays: (await light.getAttribute('title')) ?? ''
				});
			}
		} finally {
			if (await menu.isVisible().catch(() => false)) await badge.click();
		}
		return status;
	}

	/**
	 * Wait for a place at a public Le Space relay, as the network menu's light
	 * shows it (since #609). A build without the light is reported, not failed,
	 * unless `require` is set.
	 *
	 * @param {{ require?: boolean, timeout?: number }} [options]
	 */
	async waitForPublicRelay({ require = false, timeout = this.timeout } = {}) {
		const started = Date.now();
		const deadline = started + timeout;
		let status = await this.networkStatus();
		while (Date.now() < deadline) {
			const light = status.lights.find((l) => l.kind === 'public');
			if (light?.state === 'up') return status;
			// A light that never appears in 20 s: a build from before #609.
			if (!status.lights.length && !require && Date.now() - started > 20_000) {
				progress(`[${this.name}] this build shows no relay light; not waiting for it`);
				return status;
			}
			await sleep(2_000);
			status = await this.networkStatus();
		}
		throw new Error(
			`${this.name}: no public relay within ${timeout} ms (network menu: ${JSON.stringify(status)})`
		);
	}

	/**
	 * Integrationen → Eigene Geräte: this device's id, the devices it knows and
	 * how they are connected, how many entries came and went.
	 */
	async devices() {
		const page = /** @type {import('playwright').Page} */ (this.page);
		await this.openIntegration('geraete');
		const self =
			(await page
				.getByTestId('devices-self')
				.textContent({ timeout: 10_000 })
				.catch(() => '')) ?? '';
		const items = [];
		for (const item of await page.getByTestId('devices-item').all()) {
			const text = ((await item.textContent()) ?? '').replace(/\s+/g, ' ').trim();
			items.push({
				peerId: PEER_ID.exec(text)?.[1] ?? null,
				state: ((await item.getByTestId('devices-item-state').textContent()) ?? '').trim(),
				last: ((await item.getByTestId('devices-item-last').textContent()) ?? '').trim()
			});
		}
		const log = page.getByTestId('sync-log-line');
		// Which collections the entries were of, each way (the line's third part).
		/** @type {{ in: Record<string, number>, out: Record<string, number> }} */
		const collections = { in: {}, out: {} };
		for (const line of (await log.all()).slice(0, 100)) {
			const direction = (await line.getAttribute('data-direction')) === 'in' ? 'in' : 'out';
			const name = ((await line.locator('span').nth(2).textContent().catch(() => '')) ?? '').trim();
			if (name) collections[direction][name] = (collections[direction][name] ?? 0) + 1;
		}
		return {
			self: PEER_ID.exec(self)?.[1] ?? (self.trim() || null),
			reachable: (
				(await page
					.getByTestId('devices-reachable')
					.textContent({ timeout: 2_000 })
					.catch(() => '')) ?? ''
			).trim(),
			devices: items,
			syncLog: {
				in: await log.and(page.locator('[data-direction="in"]')).count(),
				out: await log.and(page.locator('[data-direction="out"]')).count(),
				collections
			}
		};
	}

	/** What a failed run keeps: the network menu, the devices, the console's tail. */
	async diagnostics() {
		/** @type {Record<string, unknown>} */
		const out = { facts: this.facts, url: this.page?.url() ?? null, log: this.log.slice(-60) };
		if (!this.page) return out;
		// One after the other: both open menus and pages of the same tab.
		out.network = await this.networkStatus().catch((error) => `unavailable: ${error.message}`);
		out.devices = await this.devices().catch((error) => `unavailable: ${error.message}`);
		return out;
	}

	/** @param {string} path */
	async screenshot(path) {
		await this.page?.screenshot({ path, fullPage: true });
	}

	async close() {
		await this.context?.close();
	}
}

/**
 * @param {import('playwright').Locator} locator
 * @param {string} name
 * @param {string} value
 * @param {number} timeout
 */
async function waitForAttribute(locator, name, value, timeout) {
	const deadline = Date.now() + timeout;
	while (Date.now() < deadline) {
		if ((await locator.getAttribute(name).catch(() => null)) === value) return;
		await sleep(200);
	}
	throw new Error(`${name} did not become "${value}" within ${timeout} ms`);
}
