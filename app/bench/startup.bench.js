// Opening large books (#1110): made-up books of STARTUP_TX bookings over 24
// months on twelve accounts, STARTUP_RC receipts in three versions each
// (imported, read with the redacted text that went out, linked), matches and
// a Verlauf, written through the real store; then the page is reloaded and
// unlocked STARTUP_RUNS times, and each unlock timed from the click until
// Home shows its numbers – with the steps the unlock logs (unlock-progress.js).
// Results go to bench/results/<date>-startup-<tx>[-<label>].json.
//
// Every name, amount and number here is made up.
import { test, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { cpus, totalmem } from 'node:os';

import { addVirtualAuthenticator } from '../e2e/webauthn.js';
import { acceptConsent } from '../e2e/consent.js';

const TX = Number(process.env.STARTUP_TX || 10000);
const RC = Number(process.env.STARTUP_RC || 2000);
const RUNS = Number(process.env.STARTUP_RUNS || 2);
const BATCH = 250;

/** A small deterministic PRNG, so every run writes the same books. @param {number} seed */
function prng(seed) {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const WORDS = [
	'Rechnung',
	'Leistung',
	'Position',
	'Menge',
	'Einzelpreis',
	'Summe',
	'netto',
	'brutto',
	'Umsatzsteuer',
	'Hosting',
	'Paket',
	'Wartung'
];
/** Made-up receipt text of about `n` characters. @param {() => number} rnd @param {number} n */
function text(rnd, n) {
	let out = '';
	while (out.length < n) out += WORDS[Math.floor(rnd() * WORDS.length)] + ' ';
	return out;
}

test.use({ locale: 'de-DE' });

test(`open books of ${TX} bookings and ${RC} receipts`, async ({ page }) => {
	const rnd = prng(TX);
	const say = (/** @type {string} */ s) => process.stderr.write(`[startup] ${s}\n`);
	/** @type {string[]} */
	const logs = [];
	page.on('console', (m) => logs.push(m.text()));

	await addVirtualAuthenticator(page);
	await page.goto('/');
	await acceptConsent(page);
	await page.getByTestId('passkey-label').fill('Bench');
	await page.getByRole('button', { name: 'Passkey anlegen' }).click();
	await expect(page.getByTestId('own-did')).toBeVisible();

	/** @param {string} name @param {Record<string, any>[]} records @returns {Promise<string[]>} */
	async function write(name, records) {
		const t0 = Date.now();
		/** @type {string[]} */
		const ids = [];
		for (let i = 0; i < records.length; i += BATCH) {
			ids.push(
				...(await page.evaluate(
					([n, c]) => /** @type {any} */ (window).__belegeE2E.bench.putMany(n, c),
					/** @type {const} */ ([name, records.slice(i, i + BATCH)])
				))
			);
		}
		say(`wrote ${records.length} ${name} in ${Date.now() - t0} ms`);
		return ids;
	}

	// Six bank accounts and six wallets.
	const accounts = await write(
		'accounts',
		Array.from({ length: 12 }, (_, i) => ({
			source: i < 6 ? 'hibiscus' : 'wallet',
			sourceAccountId: `bench-${i}`,
			ibanLast4: String(i).padStart(4, '0'),
			name: `Konto ${String.fromCharCode(65 + i)}`,
			currency: 'EUR'
		}))
	);
	const vendors = Array.from(
		{ length: 300 },
		(_, i) => `Wolkenfabrik ${String(i).padStart(3, '0')} GmbH`
	);
	await write(
		'partners',
		vendors.map((name) => ({ name, kind: 'vendor' }))
	);
	const day = (/** @type {number} */ i, /** @type {number} */ n) =>
		new Date(Date.UTC(2025, 0, 1) + Math.floor((i / n) * 730) * 864e5).toISOString().slice(0, 10);
	const txs = Array.from({ length: TX }, (_, i) => ({
		accountId: accounts[i % 12],
		source: i % 12 < 6 ? 'hibiscus' : 'wallet',
		sourceId: `bench-${i}`,
		bookedOn: day(i, TX),
		valueDate: day(i, TX),
		amountCents: -Math.round(500 + rnd() * 150000),
		currency: 'EUR',
		counterparty: vendors[Math.floor(rnd() * vendors.length)],
		purpose: `Rechnung RE-${100000 + i} Kunde 4711`,
		bookingType: 'Basislastschrift',
		receiptId: null,
		deleted: false
	}));
	const txIds = await write('transactions', txs);
	const txOf = (/** @type {number} */ i) => Math.floor((i / RC) * TX);
	const rcs = Array.from({ length: RC }, (_, i) => ({
		source: 'mail',
		status: 'neu',
		subject: `Ihre Rechnung RE-${100000 + txOf(i)}`,
		from: 'rechnung@example.com',
		vendor: txs[txOf(i)].counterparty,
		documentDate: txs[txOf(i)].bookedOn,
		deleted: false
	}));
	const rcIds = await write('receipts', rcs);
	await write(
		'receipts',
		rcs.map((r, i) => ({
			...r,
			id: rcIds[i],
			status: 'ausgelesen',
			amountCents: -txs[txOf(i)].amountCents,
			extraction: {
				document_type: 'invoice',
				vendor: r.vendor,
				invoice_number: `RE-${100000 + txOf(i)}`,
				gross: -txs[txOf(i)].amountCents / 100,
				currency: 'EUR',
				invoice_date: r.documentDate
			},
			extractionSent: text(rnd, 3000),
			extractedAt: '2026-01-01T00:00:00.000Z'
		}))
	);
	const linked = Math.floor(RC * 0.8);
	await write(
		'matches',
		Array.from({ length: linked }, (_, i) => ({
			receiptId: rcIds[i],
			transactionId: txIds[txOf(i)],
			status: 'confirmed',
			score: 0.9
		}))
	);
	await write(
		'receipts',
		rcIds.slice(0, linked).map((id) => ({ id, status: 'zugeordnet' }))
	);
	await write(
		'transactions',
		rcIds.slice(0, linked).map((id, i) => ({ id: txIds[txOf(i)], receiptId: id }))
	);
	await write('events', [
		...Array.from({ length: 730 * 6 }, (_, i) => ({
			kind: 'bank-sync',
			at: `${day(i, 730 * 6)}T08:00:00.000Z`,
			source: 'hibiscus',
			accounts: 1,
			new: 3,
			updated: 0,
			skipped: 0
		})),
		...rcIds.map((id) => ({ kind: 'extract', receiptId: id, ok: true, model: 'bench', ms: 1000 }))
	]);
	const estimate = await page.evaluate(() => navigator.storage.estimate());

	/** @type {Record<string, any>[]} */
	const runs = [];
	for (let run = 0; run < RUNS; run++) {
		await page.reload();
		logs.length = 0;
		const t0 = Date.now();
		await page.getByRole('button', { name: 'Mit gespeichertem Passkey entsperren' }).click();
		await page.getByRole('link', { name: 'Home' }).click();
		// Home counts the year it shows: any number, once the books are read.
		await expect(page.getByTestId('count-transactions')).toHaveText(/^[1-9]\d*$/);
		const homeMs = Date.now() - t0;
		// The steps as the unlock logs them, no names or numbers from the books.
		const steps = logs.filter((l) => l.startsWith('unlock: ') || l.startsWith('TEMP'));
		runs.push({ run, homeMs, steps });
		say(`unlock ${run}: Home after ${homeMs} ms`);
	}

	const date = new Date().toISOString().slice(0, 10);
	const label = (process.env.BENCH_LABEL ?? '').replace(/[^a-z0-9-]/gi, '').slice(0, 40);
	const result = {
		date,
		...(label ? { label } : {}),
		machine: {
			cpus: cpus()[0]?.model ?? '?',
			cores: cpus().length,
			memGB: Math.round(totalmem() / 2 ** 30)
		},
		bookings: TX,
		receipts: RC,
		storageMB: Math.round(((estimate.usage ?? 0) / 1e6) * 10) / 10,
		runs
	};
	await mkdir(new URL('./results/', import.meta.url), { recursive: true });
	await writeFile(
		new URL(`./results/${date}-startup-${TX}${label ? `-${label}` : ''}.json`, import.meta.url),
		JSON.stringify(result, null, '\t') + '\n'
	);
	console.log(JSON.stringify(result));
});
