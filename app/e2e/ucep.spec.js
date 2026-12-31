// Belege and the invoicing app over UCEP, end to end: Belege pairs with an
// invitation, asks the app for an Eigenbeleg for a payment without a receipt,
// and takes the PDF back as that payment's receipt. The app is played by a
// node that answers as Le-Space/invoice does — the PDF only over a direct
// (WebRTC) connection, since invoice 0.4.0 an XRechnung through the relay too
// — reached through a relay on this machine.
import { test, expect } from '@playwright/test';
import { createProvider } from '@le-space/ucep';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { CII_XRECHNUNG } from '../src/lib/receipts/einvoice.fixtures.js';

import { addVirtualAuthenticator } from './webauthn.js';
import { acceptConsent } from './consent.js';
import { relayAddr, startProviderNode } from './relay.js';
import { openIntegration } from './integrations.js';

/** A small real PDF, as the app would make one. */
async function eigenbelegPdf(/** @type {string} */ number) {
	const pdf = await PDFDocument.create();
	pdf.setCreationDate(new Date('2026-09-26T10:00:00Z'));
	pdf.setModificationDate(new Date('2026-09-26T10:00:00Z'));
	const page = pdf.addPage([595, 842]);
	page.drawText(`Eigenbeleg ${number}`, {
		x: 56,
		y: 780,
		size: 16,
		font: await pdf.embedFont(StandardFonts.Helvetica)
	});
	return pdf.save();
}

/** @param {Uint8Array} bytes */
async function sha256(bytes) {
	const d = new Uint8Array(
		await crypto.subtle.digest('SHA-256', /** @type {BufferSource} */ (bytes))
	);
	return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

test('the invoicing app makes the Eigenbeleg, Belege links it', async ({ page }) => {
	const relay = await relayAddr();
	const node = await startProviderNode(relay);
	/** @type {any[]} */
	const asked = [];
	/** @type {boolean[]} */
	const direct = [];
	const provider = createProvider({
		libp2p: node,
		manifest: {
			id: 'invoice',
			name: 'Rechnungen',
			version: '0.1.0',
			scopes: [
				{ name: 'invoice:eigenbeleg:create', description: 'Eigenbelege' },
				{ name: 'invoice:document:read', description: 'Lesen' }
			]
		},
		commands: {
			'create-eigenbeleg': {
				scope: 'invoice:eigenbeleg:create',
				idempotent: true,
				handler: async ({ argsJson }) => {
					asked.push(argsJson);
					const bytes = await eigenbelegPdf('EB-2026-0001');
					return {
						documentId: 'doc-1',
						number: 'EB-2026-0001',
						state: 'created',
						file: { mime: 'application/pdf', size: bytes.length, sha256: await sha256(bytes) }
					};
				}
			},
			'get-pdf': {
				scope: 'invoice:document:read',
				handler: async ({ limited }) => {
					direct.push(!limited);
					const bytes = await eigenbelegPdf('EB-2026-0001');
					return {
						mime: 'application/pdf',
						size: bytes.length,
						sha256: await sha256(bytes),
						// As the app: inline only over a direct connection.
						...(limited ? {} : { base64: Buffer.from(bytes).toString('base64') })
					};
				}
			}
		}
	});
	try {
		await provider.start();
		const { uri } = await provider.createInvitation({
			scopes: ['invoice:eigenbeleg:create', 'invoice:document:read']
		});

		/** @param {string} name */
		const tab = (name) =>
			page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name });
		await addVirtualAuthenticator(page);
		await page.goto('/');
		await acceptConsent(page);
		await page.getByTestId('passkey-label').fill('E2E');
		await page.getByRole('button', { name: 'Passkey anlegen' }).click();
		await expect(page.getByTestId('own-did')).toBeVisible();

		// Pair with the invitation the app showed.
		await openIntegration(page, 'rechnungs-app');
		const card = page.getByTestId('invoice-app-card');
		// Nothing connects to the relay before the person asks for it.
		await card.getByTestId('invoice-app-start').click();
		await card.getByTestId('invoice-app-invitation').fill(uri);
		await card.getByTestId('invoice-app-pair').click();
		await expect(card.getByTestId('invoice-app-paired')).toBeVisible();
		await expect(card).toContainText(node.peerId.toString());
		expect((await provider.grants())[0]).toMatchObject({ label: 'Belege' });

		// A made-up Akash fee without any receipt.
		await page.evaluate(async () => {
			await /** @type {any} */ (window).__belegeE2E.addTransaction({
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
		await page.getByTestId('transaction').filter({ hasText: 'Stromwerk Test AG' }).click();
		// The Eigenbeleg is one of the "Kein fremder Beleg …" options.
		await page.getByTestId('tx-alt-toggle').click();
		await page.getByTestId('tx-eigenbeleg-open').click();
		await page.getByTestId('tx-eigenbeleg-description').fill('Rechenzeit für einen Monat (Lease)');
		await page.getByTestId('tx-eigenbeleg-remote').click();

		// Linked: the form gives way to the receipt, the app's number in its name.
		await expect(page.getByTestId('tx-linked-vendor')).toContainText('Eigenbeleg', {
			timeout: 60_000
		});
		await expect(page.getByRole('dialog')).toContainText('EB-2026-0001.pdf');
		await expect(page.getByTestId('tx-eigenbeleg')).toHaveCount(0);

		// What the app was asked for, and how the PDF came: directly.
		expect(asked[0]).toMatchObject({
			date: '2026-09-01',
			direction: 'outgoing',
			amount: { value: '12.34', currency: 'EUR' },
			crypto: { chain: 'cosmos:akashnet-2', symbol: 'AKT', quantity: '4.2', txRef: 'ABC123' },
			reference: { system: 'belege' }
		});
		expect(direct).toContain(true);

		// Unpaired: the app forgets the grant, and Belege goes offline again.
		await page.getByTestId('tx-detail-close').click();
		await openIntegration(page, 'rechnungs-app');
		// Belege's node: whatever the app is connected to other than the relay.
		const belege = node
			.getConnections()
			.map((/** @type {any} */ c) => c.remotePeer.toString())
			.filter((/** @type {string} */ p) => !String(relay).includes(p));
		expect(belege.length).toBeGreaterThan(0);
		await card.getByTestId('invoice-app-unpair').click();
		await expect(card.getByTestId('invoice-app-start')).toBeVisible();
		expect(await provider.grants()).toEqual([]);
		await expect
			.poll(() =>
				node
					.getConnections()
					.some((/** @type {any} */ c) => belege.includes(c.remotePeer.toString()))
			)
			.toBe(false);
	} finally {
		await provider.stop().catch(() => {});
		await node.stop().catch(() => {});
	}
});

test('issued invoices come in, the matching links the payment, the app learns it is paid', async ({
	page
}) => {
	const relay = await relayAddr();
	const node = await startProviderNode(relay);
	const bytes = await eigenbelegPdf('RE-2026-0004');
	const xml = new TextEncoder().encode(CII_XRECHNUNG);
	/** A made-up issued invoice, as the app keeps it: issued as XRechnung. */
	const inv = {
		documentId: 'doc-4',
		number: 'RE-2026-0004',
		state: 'issued',
		issuedOn: '2026-09-01',
		dueOn: '2026-09-15',
		customer: { name: 'Beispiel Kunde GmbH' },
		formats: ['pdf', 'xrechnung'],
		total: { value: '119.00', currency: 'EUR' },
		paid: { value: '0.00', currency: 'EUR' },
		/** @type {any[]} */
		payments: []
	};
	/** @type {any[]} */
	const recorded = [];
	const provider = createProvider({
		libp2p: node,
		manifest: {
			id: 'invoice',
			name: 'Rechnungen',
			version: '0.4.0',
			scopes: [
				{ name: 'invoice:eigenbeleg:create', description: 'Eigenbelege' },
				{ name: 'invoice:document:read', description: 'Lesen' },
				{ name: 'invoice:issued:read', description: 'Rechnungen lesen' },
				{ name: 'invoice:payment:record', description: 'Zahlungen melden' }
			]
		},
		commands: {
			'list-issued': {
				scope: 'invoice:issued:read',
				handler: async () => ({ invoices: [structuredClone(inv)], next: null })
			},
			'get-pdf': {
				scope: 'invoice:issued:read',
				handler: async ({ argsJson, limited }) => {
					if (argsJson?.documentId !== inv.documentId) throw new Error('documentId');
					return {
						mime: 'application/pdf',
						size: bytes.length,
						sha256: await sha256(bytes),
						...(limited ? {} : { base64: Buffer.from(bytes).toString('base64') })
					};
				}
			},
			// Small enough for the relay: inline on any connection.
			'get-xml': {
				scope: 'invoice:issued:read',
				handler: async ({ argsJson }) => {
					if (argsJson?.documentId !== inv.documentId) throw new Error('documentId');
					return {
						mime: 'application/xml',
						size: xml.length,
						sha256: await sha256(xml),
						base64: Buffer.from(xml).toString('base64')
					};
				}
			},
			'record-payment': {
				scope: 'invoice:payment:record',
				idempotent: true,
				handler: async ({ argsJson }) => {
					recorded.push(argsJson);
					if (argsJson.documentId !== inv.documentId) throw new Error('documentId');
					if (argsJson.amount?.currency !== 'EUR') throw new Error('currency');
					inv.payments = [
						...inv.payments.filter((p) => p.reference.id !== argsJson.reference.id),
						{ paidOn: argsJson.paidOn, amount: argsJson.amount, reference: argsJson.reference }
					];
					return { documentId: inv.documentId, state: 'paid' };
				}
			}
		}
	});
	try {
		await provider.start();
		const { uri } = await provider.createInvitation({
			scopes: ['invoice:issued:read', 'invoice:payment:record']
		});
		await addVirtualAuthenticator(page);
		await page.goto('/');
		await acceptConsent(page);
		await page.getByTestId('passkey-label').fill('E2E');
		await page.getByRole('button', { name: 'Passkey anlegen' }).click();
		await expect(page.getByTestId('own-did')).toBeVisible();

		// The customer paid: a made-up incoming payment naming the invoice.
		await page.evaluate(async () => {
			await /** @type {any} */ (window).__belegeE2E.addTransaction({
				bookedOn: '2026-09-12',
				counterparty: 'Beispiel Kunde GmbH',
				purpose: 'Rechnung RE-2026-0004',
				amountCents: 11900,
				currency: 'EUR'
			});
		});

		await openIntegration(page, 'rechnungs-app');
		const card = page.getByTestId('invoice-app-card');
		await card.getByTestId('invoice-app-start').click();
		await card.getByTestId('invoice-app-invitation').fill(uri);
		await card.getByTestId('invoice-app-pair').click();
		await expect(card.getByTestId('invoice-app-paired')).toBeVisible();

		// The PDF comes only once the connection is direct: again until it did.
		await expect
			.poll(
				async () => {
					await card.getByTestId('invoice-app-sync').click();
					await expect(card.getByTestId('invoice-app-sync-result')).toBeVisible({
						timeout: 30_000
					});
					return recorded.length;
				},
				{ timeout: 90_000, intervals: [3_000] }
			)
			.toBeGreaterThan(0);
		await expect(card.getByTestId('invoice-app-sync-result')).toContainText('1 bezahlt');
		// Its XRechnung came with the PDF, as the original beside it.
		await expect(card.getByTestId('invoice-app-sync-xml')).toContainText('1 XRechnungen');

		// The app learns the day and the amount, keyed by the booking – nothing of the bank.
		expect(recorded[0]).toMatchObject({
			documentId: 'doc-4',
			paidOn: '2026-09-12',
			amount: { value: '119', currency: 'EUR' },
			reference: { system: 'belege' }
		});
		expect(JSON.stringify(recorded)).not.toMatch(/Beispiel Kunde|RE-2026-0004|IBAN|purpose/i);

		// The invoice is the payment's receipt now.
		await page
			.getByRole('navigation', { name: 'Hauptnavigation' })
			.getByRole('link', { name: 'Zahlungen' })
			.click();
		// No longer among those without a receipt.
		await expect(page.getByTestId('transaction')).toHaveCount(0);
		await page.getByTestId('filter-all').click();
		await page.getByTestId('transaction').filter({ hasText: 'Beispiel Kunde GmbH' }).click();
		await expect(page.getByRole('dialog')).toContainText('RE-2026-0004.pdf');

		// The receipt says that the XML beside its PDF is the original.
		await page.keyboard.press('Escape');
		await page.getByRole('navigation').getByRole('link', { name: 'Belege' }).click();
		await page.getByTestId('year-switch').selectOption('2026');
		const all = page.locator('[data-month="all"]');
		if (await all.count()) await all.first().click();
		await page.getByTestId('receipt').filter({ hasText: 'RE-2026-0004' }).click();
		await expect(page.getByTestId('einvoice-original')).toContainText('Das XML ist das Original');
	} finally {
		await provider.stop().catch(() => {});
		await node.stop().catch(() => {});
	}
});

test('an incoming payment for a service of ours gets its invoice afterwards (#1179)', async ({
	page
}) => {
	const relay = await relayAddr();
	const node = await startProviderNode(relay);
	const bytes = await eigenbelegPdf('RE-2026-0009');
	/** @type {any[]} */
	const proposed = [];
	/** @type {any} the invoice once the person issued the draft in the app */
	let issued = null;
	const provider = createProvider({
		libp2p: node,
		manifest: {
			id: 'invoice',
			name: 'Rechnungen',
			version: '0.5.0',
			scopes: [
				{ name: 'invoice:draft:create', description: 'Entwürfe' },
				{ name: 'invoice:issued:read', description: 'Ausgestellte' },
				{ name: 'invoice:payment:record', description: 'Zahlungen' }
			]
		},
		commands: {
			'create-draft': {
				scope: 'invoice:draft:create',
				idempotent: true,
				handler: async ({ argsJson }) => {
					proposed.push(argsJson);
					return { documentId: 'doc-9', state: 'draft' };
				}
			},
			'list-issued': {
				scope: 'invoice:issued:read',
				handler: async () => ({ invoices: issued ? [structuredClone(issued)] : [], next: null })
			},
			'get-pdf': {
				scope: 'invoice:issued:read',
				handler: async ({ limited }) => ({
					mime: 'application/pdf',
					size: bytes.length,
					sha256: await sha256(bytes),
					...(limited ? {} : { base64: Buffer.from(bytes).toString('base64') })
				})
			},
			'record-payment': {
				scope: 'invoice:payment:record',
				idempotent: true,
				handler: async ({ argsJson }) => ({ documentId: argsJson.documentId, state: 'paid' })
			}
		}
	});
	try {
		await provider.start();
		const { uri } = await provider.createInvitation({
			scopes: ['invoice:draft:create', 'invoice:issued:read', 'invoice:payment:record']
		});
		await addVirtualAuthenticator(page);
		await page.goto('/');
		await acceptConsent(page);
		await page.getByTestId('passkey-label').fill('E2E');
		await page.getByRole('button', { name: 'Passkey anlegen' }).click();
		await expect(page.getByTestId('own-did')).toBeVisible();

		// A made-up crypto income without any receipt: 4.2 AKT, 12,34 €.
		await page.evaluate(async () => {
			await /** @type {any} */ (window).__belegeE2E.addTransaction({
				bookedOn: '2026-10-18',
				counterparty: 'Wolkenfabrik Hosting GmbH',
				purpose: 'Eingang',
				amountCents: 1234,
				currency: 'EUR',
				movement: 'transfer',
				txRef: 'DEF456',
				asset: 'AKT',
				quantity: '4200000',
				decimals: 6,
				valuation: {
					rate: '2.938095',
					currency: 'EUR',
					source: 'coingecko',
					at: '2026-10-18T00:00:00Z'
				}
			});
		});

		await openIntegration(page, 'rechnungs-app');
		const card = page.getByTestId('invoice-app-card');
		await card.getByTestId('invoice-app-start').click();
		await card.getByTestId('invoice-app-invitation').fill(uri);
		await card.getByTestId('invoice-app-pair').click();
		await expect(card.getByTestId('invoice-app-paired')).toBeVisible();

		const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
		await nav.getByRole('link', { name: 'Zahlungen' }).click();
		// Among the incoming payments that may lack our invoice.
		await page.getByTestId('filter-incoming-to-check').click();
		await expect(page.getByTestId('filter-incoming-to-check')).toContainText('(1)');
		await page.getByTestId('transaction').filter({ hasText: 'Wolkenfabrik' }).click();
		await page.getByTestId('tx-alt-toggle').click();
		// The kind of income: a service of ours leads to the invoice, not an Eigenbeleg.
		await page.getByTestId('tx-eigenbeleg-open').click();
		await page.getByTestId('tx-eigenbeleg-income').selectOption('service');
		await expect(page.getByTestId('tx-eigenbeleg-service')).toBeVisible();
		await expect(page.getByTestId('tx-eigenbeleg-create')).toHaveCount(0);
		await page.getByTestId('tx-invoice-afterwards-customer').fill('Beispiel Kunde GmbH');
		await page.getByTestId('tx-invoice-afterwards-description').fill('Hosting, Oktober 2026');
		await page.getByTestId('tx-invoice-afterwards-send').click();
		await expect(page.getByTestId('tx-invoice-afterwards-requested').first()).toBeVisible({
			timeout: 60_000
		});

		// What the app was asked for: gross, paid, keyed by the booking – nothing of the bank.
		expect(proposed[0]).toMatchObject({
			customer: { name: 'Beispiel Kunde GmbH' },
			prices: 'gross',
			lines: [
				{
					description: 'Hosting, Oktober 2026',
					unitPrice: { value: '12.34', currency: 'EUR' },
					crypto: { chain: 'cosmos:akashnet-2', symbol: 'AKT', quantity: '4.2', txRef: 'DEF456' }
				}
			],
			paid: { on: '2026-10-18', reference: 'DEF456' },
			reference: { system: 'belege' }
		});
		expect(JSON.stringify(proposed)).not.toMatch(/Wolkenfabrik|Eingang/);

		// The person issues the draft in the app; it lists it, paid under the booking's id.
		issued = {
			documentId: 'doc-9',
			number: 'RE-2026-0009',
			state: 'issued',
			issuedOn: '2026-11-02',
			customer: { name: 'Beispiel Kunde GmbH' },
			total: { value: '12.34', currency: 'EUR' },
			paid: { value: '12.34', currency: 'EUR' },
			payments: [
				{
					paidOn: '2026-10-18',
					amount: { value: '12.34', currency: 'EUR' },
					reference: proposed[0].reference
				}
			]
		};
		await page.getByTestId('tx-detail-close').click();
		await openIntegration(page, 'rechnungs-app');
		await expect
			.poll(
				async () => {
					await card.getByTestId('invoice-app-sync').click();
					await expect(card.getByTestId('invoice-app-sync-result')).toBeVisible({
						timeout: 30_000
					});
					return card.getByTestId('invoice-app-sync-requested').count();
				},
				{ timeout: 90_000, intervals: [3_000] }
			)
			.toBe(1);

		// Linked: the invoice is the payment's receipt, and the filter is empty now.
		await nav.getByRole('link', { name: 'Zahlungen' }).click();
		await page.getByTestId('filter-incoming-to-check').click();
		await expect(page.getByTestId('filter-incoming-to-check')).toContainText('(0)');
		await page.getByTestId('filter-all').click();
		await page.getByTestId('transaction').filter({ hasText: 'Wolkenfabrik' }).click();
		await expect(page.getByRole('dialog')).toContainText('RE-2026-0009.pdf');
	} finally {
		await provider.stop().catch(() => {});
		await node.stop().catch(() => {});
	}
});

test('a cancelled invoice and its Storno come in as a pair, and both go into the export (#1319)', async ({
	page
}) => {
	const relay = await relayAddr();
	const node = await startProviderNode(relay);
	const listed = (/** @type {Record<string, any>} */ over) => ({
		customer: { name: 'Wolkenfabrik Hosting GmbH' },
		formats: ['pdf'],
		paid: { value: '0.00', currency: 'EUR' },
		payments: [],
		...over
	});
	/** Made up, and as an app that does not name the cancelled document sends them. */
	const documents = [
		listed({
			documentId: 'doc-1',
			number: 'RE-1001',
			state: 'cancelled',
			issuedOn: '2026-09-02',
			total: { value: '119.00', currency: 'EUR' }
		}),
		listed({
			documentId: 'doc-2',
			number: 'RE-1002',
			state: 'issued',
			issuedOn: '2026-09-20',
			total: { value: '-119.00', currency: 'EUR' }
		})
	];
	const provider = createProvider({
		libp2p: node,
		manifest: {
			id: 'invoice',
			name: 'Rechnungen',
			version: '0.5.0',
			scopes: [
				{ name: 'invoice:issued:read', description: 'Rechnungen lesen' },
				{ name: 'invoice:payment:record', description: 'Zahlungen melden' }
			]
		},
		commands: {
			'list-issued': {
				scope: 'invoice:issued:read',
				handler: async () => ({ invoices: structuredClone(documents), next: null })
			},
			'get-pdf': {
				scope: 'invoice:issued:read',
				handler: async ({ argsJson, limited }) => {
					const doc = documents.find((d) => d.documentId === argsJson?.documentId);
					if (!doc) throw new Error('documentId');
					const bytes = await eigenbelegPdf(doc.number);
					return {
						mime: 'application/pdf',
						size: bytes.length,
						sha256: await sha256(bytes),
						...(limited ? {} : { base64: Buffer.from(bytes).toString('base64') })
					};
				}
			}
		}
	});
	try {
		await provider.start();
		const { uri } = await provider.createInvitation({
			scopes: ['invoice:issued:read', 'invoice:payment:record']
		});
		await addVirtualAuthenticator(page);
		await page.goto('/');
		await acceptConsent(page);
		await page.getByTestId('passkey-label').fill('E2E');
		await page.getByRole('button', { name: 'Passkey anlegen' }).click();
		await expect(page.getByTestId('own-did')).toBeVisible();
		// Another booking of the month, so there is a month to export.
		await page.evaluate(async () => {
			await /** @type {any} */ (window).__belegeE2E.addTransaction({
				bookedOn: '2026-09-12',
				counterparty: 'Stromwerk Test AG',
				purpose: 'Abschlag',
				amountCents: -4000,
				currency: 'EUR'
			});
		});

		await openIntegration(page, 'rechnungs-app');
		const card = page.getByTestId('invoice-app-card');
		await card.getByTestId('invoice-app-start').click();
		await card.getByTestId('invoice-app-invitation').fill(uri);
		await card.getByTestId('invoice-app-pair').click();
		await expect(card.getByTestId('invoice-app-paired')).toBeVisible();

		// The PDFs come only once the connection is direct: again until both did.
		await expect
			.poll(
				async () => {
					await card.getByTestId('invoice-app-sync').click();
					await expect(card.getByTestId('invoice-app-sync-result')).toBeVisible({
						timeout: 30_000
					});
					return card.getByTestId('invoice-app-sync-pairs').count();
				},
				{ timeout: 90_000, intervals: [3_000] }
			)
			.toBe(1);

		// Both under Belege, not as open, each naming the other.
		const tab = (/** @type {string} */ name) =>
			page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name });
		await tab('Belege').click();
		await page.getByTestId('year-switch').selectOption('2026');
		const all = page.locator('[data-month="all"]');
		if (await all.count()) await all.first().click();
		const row = (/** @type {string} */ text) =>
			page.getByTestId('receipt').filter({ hasText: text });
		await expect(page.getByTestId('receipt')).toHaveCount(2);
		await expect(page.getByTestId('receipt-status')).toHaveText(['Storniert', 'Storniert']);
		await row('RE-1001').click();
		const note = page.getByTestId('receipt-cancellation');
		await expect(note).toHaveAttribute('data-state', 'settled');
		await expect(note).toContainText('storniert durch RE-1002');
		await note.getByTestId('receipt-cancellation-open').click();
		await expect(note).toContainText('Storno zu Rechnung RE-1001');

		// Both in the month's export; none left without a payment.
		await tab('Export').click();
		await page.getByTestId('export-month-select').selectOption('2026-09');
		const check = (/** @type {string} */ kind) =>
			page.locator(`[data-testid="export-check"][data-check="${kind}"]`);
		await expect(check('cancelled')).toContainText('2 Belege dieses Monats');
		await expect(check('cancelled')).toContainText('RE-1001');
		await expect(check('cancelled')).toContainText('RE-1002');
		await expect(check('unlinked')).toHaveAttribute('data-state', 'ok');
	} finally {
		await provider.stop().catch(() => {});
		await node.stop().catch(() => {});
	}
});
