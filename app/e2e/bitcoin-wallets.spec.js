// Several Bitcoin wallets, each with its own account key entered in the app
// (#1203): the real bridge in test mode, with no Bitcoin key of its own, and a
// fake Esplora on 127.0.0.1. Two wallets are added and read, the transfer
// between them is an own transfer; no key is in anything this browser keeps,
// in the bridge's output or on its disk. A member sees wallets and bookings,
// not the keys, and is told that the owner's device reads them. The keys are
// the published test vectors' ("abandon … about"), the transactions made up.
import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';

import { deriveAddress, parseExtendedKey } from '@le-space/chains';
import { btcTx, fakeBitcoinAddress, fakeEsplora } from '@le-space/chains/testing/bitcoin';
import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';
import { openIntegration } from './integrations.js';
import { httpOnly, pairBridge } from './bridge.js';
import { startBridge } from './bridge-process.js';
import { cachedResponsesHolding, everythingStoredAsText, spellings } from './storage-scan.js';

const ZPUB =
	'zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs';
const XPUB =
	'xpub6BosfCnifzxcFwrSzQiqu2DBVTshkCXacvNsWGYJVVhhawA7d4R5WSWGFNbi8Aw6ZRc1brxMyWMzG3DSSSSoekkudhUd9yLb6qx39T9nMdj';
const Z = 'btc-e06675e6';
const X = 'btc-af4e1205';
/** What no place may hold: the keys as text and as bytes, and a stretch of each. */
const NEEDLES = [ZPUB, XPUB].flatMap((key) => [
	key.slice(4, 60),
	...spellings(Buffer.from(key).toString('hex'))
]);

/** @param {string} key @param {any} type @param {0 | 1} chain */
const at = (key, type, chain) => {
	const k = parseExtendedKey(key, type);
	return deriveAddress(k.account, k.type, chain, 0);
};

/** @type {ReturnType<typeof fakeEsplora>} */ let esplora;
/** @type {import('node:http').Server} */ let node;
/** @type {string} */ let api;
/** @type {import('./bridge-process.js').StartedBridge} */ let bridge;

test.beforeAll(async () => {
	const customer = fakeBitcoinAddress('a customer');
	const txs = [
		btcTx('e2e customer', 300, [[customer, 2_100_000]], [[at(ZPUB, undefined, 0), 2_000_000]]),
		btcTx(
			'e2e between own wallets',
			400,
			[[at(ZPUB, undefined, 0), 2_000_000]],
			[
				[at(XPUB, 'p2pkh', 0), 500_000],
				[at(ZPUB, undefined, 1), 1_490_000]
			]
		)
	];
	esplora = fakeEsplora({ txs });
	node = createServer(async (req, res) => {
		const answer = await esplora.fetch(`${esplora.url}${String(req.url).replace(/^\/api/, '')}`);
		res.writeHead(answer.status, { 'content-type': 'application/json' });
		res.end(await answer.text());
	});
	await new Promise((done) => node.listen(0, '127.0.0.1', () => done(undefined)));
	const address = /** @type {import('node:net').AddressInfo} */ (node.address());
	api = `http://127.0.0.1:${address.port}/api`;
});

// One bridge per test: its pairing code is good for one pairing.
test.beforeEach(async () => {
	bridge = await startBridge({
		name: 'bitcoin-wallets',
		env: { BELEGE_BRIDGE_TEST_FIXED_RATES: JSON.stringify({ BTC: '50000' }) }
	});
});

test.afterEach(() => bridge?.stop());

test.afterAll(async () => {
	node?.closeAllConnections();
	await new Promise((done) => (node ? node.close(done) : done(undefined)));
});

/** @param {import('@playwright/test').Page} page @param {string} label */
async function openBooks(page, label) {
	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill(label);
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();
}

/** The form open, Bitcoin chosen. @param {import('@playwright/test').Page} page */
async function bitcoinForm(page) {
	const card = page.getByTestId('wallets-card');
	await expect(card).toBeVisible();
	const open = card.getByTestId('wallet-add-open');
	if (await open.isVisible()) await open.click();
	await card.getByTestId('wallet-chain').selectOption('bitcoin');
	return card;
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {{ key: string, name: string, fingerprint: string, type?: string }} w
 */
async function addKey(page, { key, name, fingerprint, type }) {
	const card = await bitcoinForm(page);
	await card.getByTestId('wallet-bitcoin-input').fill(key);
	if (type) await card.getByTestId('wallet-bitcoin-type').selectOption(type);
	await card.getByTestId('wallet-new-name').fill(name);
	await card.getByTestId('wallet-endpoint-api').fill(api);
	await card.getByTestId('wallet-add-button').click();
	const row = card.getByTestId('wallet').filter({ hasText: fingerprint });
	await expect(row).toHaveCount(1);
	return row;
}

/** Neither key in what this browser keeps. @param {import('@playwright/test').Page} page */
async function nothingKept(page) {
	const { inventory, text } = await everythingStoredAsText(page);
	expect(inventory.length).toBeGreaterThan(0);
	expect(NEEDLES.filter((n) => text.includes(n))).toEqual([]);
	expect((await cachedResponsesHolding(page, { needles: NEEDLES })).hits).toEqual([]);
}

test('two Bitcoin wallets, each by its own key: read, paired, and no key left anywhere', async ({
	page
}) => {
	test.setTimeout(120_000);
	await openBooks(page, 'E2E');
	await page.getByRole('link', { name: 'Integrationen' }).click();
	await pairBridge(page, bridge);
	await openIntegration(page, 'wallets');

	// What is no public key is refused, and a seed phrase leaves the screen.
	const card = await bitcoinForm(page);
	const input = card.getByTestId('wallet-bitcoin-input');
	const error = card.getByTestId('wallet-add-error');
	await input.fill('abandon '.repeat(11) + 'about');
	await card.getByTestId('wallet-add-button').click();
	await expect(error).toContainText('Seed-Phrase');
	await expect(input).toHaveValue('');
	await input.fill(`${ZPUB.slice(0, -1)}t`);
	await card.getByTestId('wallet-add-button').click();
	await expect(error).toContainText('Prüfsumme');
	await input.fill(XPUB);
	await card.getByTestId('wallet-add-button').click();
	await expect(error).toContainText('Adressart');

	const first = await addKey(page, { key: ZPUB, name: 'Kasse', fingerprint: Z });
	await first.getByTestId('wallet-sync').click();
	// Received, sent on, one fee.
	await expect(first.getByTestId('wallet-result')).toHaveText(
		'Neu: 3 · Aktualisiert: 0 · Übersprungen: 0'
	);
	const second = await addKey(page, { key: XPUB, type: 'p2pkh', name: 'Shop', fingerprint: X });
	await second.getByTestId('wallet-sync').click();
	await expect(second.getByTestId('wallet-result')).toHaveText(
		'Neu: 1 · Aktualisiert: 0 · Übersprungen: 0'
	);

	// The same key again: refused, with the wallet it belongs to.
	await bitcoinForm(page);
	await input.fill(ZPUB);
	await card.getByTestId('wallet-add-button').click();
	await expect(error).toContainText('gehört zur Wallet Kasse');
	await expect(card.getByTestId('wallet')).toHaveCount(2);

	// The transfer between the two is an own transfer on both sides; the fee is there once.
	const legs = await page.evaluate(async () => {
		const all = await /** @type {any} */ (window).__belegeE2E.transactions();
		const out = all.find((/** @type {any} */ t) => t.quantity === '-500000');
		return all
			.filter((/** @type {any} */ t) => t.txRef === out?.txRef)
			.map((/** @type {any} */ t) => [t.movement, t.quantity])
			.sort();
	});
	expect(legs).toEqual([
		['fee', '-10000'],
		['transfer', '-500000'],
		['transfer', '500000']
	]);
	await page.getByTestId('tab-zahlungen').click();
	await page.getByTestId('filter-all').click();
	const rows = page.getByTestId('transaction');
	await expect(rows).toHaveCount(4);
	await expect(rows.filter({ hasText: 'Eigene Umbuchung' })).toHaveCount(2);

	// Nowhere in the clear: this browser, the bridge's output and directory, the node's requests.
	await nothingKept(page);
	const files = (await readdir(bridge.dir, { recursive: true, withFileTypes: true })).filter((f) =>
		f.isFile()
	);
	const kept = await Promise.all(
		files.map((f) => readFile(join(f.parentPath, f.name), 'latin1').catch(() => ''))
	);
	for (const text of [bridge.out(), esplora.calls.join('\n'), ...kept]) {
		expect(NEEDLES.some((n) => text.includes(n))).toBe(false);
	}

	// Removing one deletes its key, says so, and leaves the other readable.
	await openIntegration(page, 'wallets');
	await first.getByTestId('wallet-menu').click();
	await expect(first.getByTestId('wallet-remove')).toContainText('Schlüssel wird gelöscht');
	await first.getByTestId('wallet-remove').click();
	await expect(card.getByTestId('wallet')).toHaveCount(1);
	await second.getByTestId('wallet-sync').click();
	await expect(second.getByTestId('wallet-result')).toHaveText(
		'Neu: 0 · Aktualisiert: 0 · Übersprungen: 1'
	);
});

test('a member sees the wallet, not its key, and that the owner’s device reads it', async ({
	browser
}) => {
	httpOnly('the member’s device takes the owner’s pairing with the bridge over HTTP');
	test.setTimeout(300_000);
	/** @param {string} label @param {number} seed */
	const online = async (label, seed) => {
		const context = await browser.newContext();
		await context.addInitScript(
			(prf) => {
				/** @type {any} */ (globalThis).__belegeTestPrf = prf;
				/** @type {any} */ (globalThis).__belegeSkipPasskeySteps = true;
				localStorage.setItem('belege.device-sync', 'on');
			},
			Array.from({ length: 32 }, (_, i) => (i * 13 + seed) % 256)
		);
		const page = await context.newPage();
		await openBooks(page, label);
		return { context, page };
	};
	const owner = await online('E2E Inhaber', 7);
	const keeper = await online('E2E Buchhaltung', 91);
	try {
		await owner.page.getByRole('link', { name: 'Integrationen' }).click();
		await pairBridge(owner.page, bridge);
		// With device sync on every call goes over the bridge's node: wait until it is there.
		await expect
			.poll(
				async () => {
					const status = owner.page.getByTestId('bridge-status');
					const state = `${await status.getAttribute('data-state')}/${await status.getAttribute('data-route')}`;
					if (state !== 'online/stream') await owner.page.getByTestId('bridge-check').click();
					return state;
				},
				{ timeout: 60_000, intervals: [1_000, 2_000] }
			)
			.toBe('online/stream');
		await openIntegration(owner.page, 'wallets');
		const row = await addKey(owner.page, { key: ZPUB, name: 'Kasse', fingerprint: Z });
		await row.getByTestId('wallet-sync').click();
		await expect(row.getByTestId('wallet-result')).toContainText('Neu: 3');

		// The bookkeeping joins, allowed the bridge (members.spec.js tests the joining).
		await openIntegration(keeper.page, 'zusammenarbeit');
		await keeper.page.getByTestId('member-join-name').fill('Buchhaltung Test');
		await keeper.page.getByTestId('member-join-button').click();
		const code = await keeper.page.getByTestId('member-join-code').inputValue();
		await openIntegration(owner.page, 'zusammenarbeit');
		await owner.page.getByTestId('member-admit-name').fill('Buchhaltung Test');
		await owner.page.getByTestId('member-admit-books').fill('Wolkenfabrik Hosting GmbH');
		await owner.page.getByTestId('member-admit-code').fill(code);
		await owner.page.getByTestId('member-role-bookkeeping').check();
		await owner.page.getByTestId('member-admit-bridge').check();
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
		await expect(keeper.page.getByTestId('member-books')).toContainText(
			'Wolkenfabrik Hosting GmbH'
		);

		// The bookings come over; the wallet is there, and says who reads it.
		await expect
			.poll(
				() =>
					keeper.page
						.evaluate(
							async () =>
								(await /** @type {any} */ (window).__belegeE2E?.transactions())?.length ?? 0
						)
						.catch(() => 0),
				{ timeout: 120_000 }
			)
			.toBe(3);
		await openIntegration(keeper.page, 'wallets');
		const theirs = keeper.page.getByTestId('wallet').filter({ hasText: Z });
		await expect(theirs).toHaveCount(1, { timeout: 120_000 });
		await expect(theirs.getByTestId('wallet-owner-reads')).toContainText('Gerät des Inhabers');
		await expect(theirs.getByTestId('wallet-sync')).toHaveCount(0);
		const form = await bitcoinForm(keeper.page);
		await expect(form.getByTestId('wallet-bitcoin-owner')).toContainText('nur der Inhaber');
		await expect(form.getByTestId('wallet-bitcoin-input')).toHaveCount(0);
		await nothingKept(keeper.page);
		await nothingKept(owner.page);
	} finally {
		await owner.context.close();
		await keeper.context.close();
	}
});
