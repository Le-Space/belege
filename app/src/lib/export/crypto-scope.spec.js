// The DATEV export of one scope (#294): only the crypto bookings – wallets and
// exchange accounts – or only the others. "Alle Buchungen", the default, is
// byte for byte what it was before the choice existed: the files in golden/
// scope-all-* were written by the code of main before this change, from the
// books in crypto-scope.fixtures.js. Every name, number and amount is made up.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { strToU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { memoryCollection } from '../bank/test-support.js';
import { defaultDatevSettings } from '../booking/settings.js';
import { buildMonthZip, runMonthExport } from './build.js';
import { SCOPE_ACCOUNTS, scopeBooks } from './crypto-scope.fixtures.js';
import { overviewCsv } from './overview.js';
import { inScope, isCryptoAccount, planMonth } from './plan.js';

const SETTINGS = defaultDatevSettings();
const CREATED = new Date(Date.UTC(2026, 9, 2, 8, 30, 15, 123));
const MONTH = '2026-09';
const blobs = { get: async (/** @type {string} */ cid) => new TextEncoder().encode(cid) };
const golden = (/** @type {string} */ name) =>
	readFileSync(new URL(`./golden/${name}`, import.meta.url), 'utf8');

/** @param {Partial<Parameters<typeof planMonth>[0]>} [extra] */
async function exportOf(extra = {}) {
	const b = scopeBooks();
	const plan = planMonth({ month: MONTH, ...b, ...extra });
	const built = await buildMonthZip({
		plan,
		settings: SETTINGS,
		accounts: b.accounts,
		classifications: b.classifications,
		blobs,
		created: CREATED
	});
	return { plan, built, overview: overviewCsv(plan, b) };
}

/** Each line as [booking, Konto, Gegenkonto, cents]. @param {import('./plan.js').MonthPlan} plan */
const lines = (plan) =>
	plan.lines.map((l) => [l.tx.id, l.line.account, l.line.contra, l.line.amountCents]);

const [BANK, EXCHANGE, WALLET] = SCOPE_ACCOUNTS;

describe('which accounts are crypto', () => {
	it('a wallet and an exchange account are; a bank account and none are not', () => {
		expect(isCryptoAccount(WALLET)).toBe(true);
		expect(isCryptoAccount(EXCHANGE)).toBe(true);
		expect(isCryptoAccount(BANK)).toBe(false);
		expect(isCryptoAccount(null)).toBe(false);
	});

	it('each scope takes its accounts; "all" takes every one', () => {
		for (const a of [BANK, EXCHANGE, WALLET, null]) expect(inScope('all', a)).toBe(true);
		expect([BANK, EXCHANGE, WALLET, null].map((a) => inScope('crypto', a))).toEqual([
			false,
			true,
			true,
			false
		]);
		expect([BANK, EXCHANGE, WALLET, null].map((a) => inScope('bank', a))).toEqual([
			true,
			false,
			false,
			true
		]);
	});
});

describe('"Alle Buchungen": the export as before, byte for byte', () => {
	it('the Buchungsstapel, the overview and the ZIP equal what main wrote', async () => {
		const files = JSON.parse(golden('scope-all-2026-09.zip.json'));
		for (const extra of [{}, { scope: /** @type {const} */ ('all') }]) {
			const { built, overview } = await exportOf(extra);
			expect(built.csv).toBe(golden('scope-all-2026-09.csv'));
			expect(overview).toBe(golden('scope-all-2026-09.overview.csv'));
			expect({ fileName: built.fileName, paths: built.paths }).toEqual({
				fileName: files.fileName,
				paths: files.paths
			});
			// Every file in the ZIP, byte for byte (the ZIP's own bytes carry local times).
			const unzipped = unzipSync(built.zip);
			const sha = Object.fromEntries(
				Object.entries(unzipped).map(([path, bytes]) => [
					path,
					createHash('sha256').update(bytes).digest('hex')
				])
			);
			expect(sha).toEqual(files.sha256);
		}
	});

	it('a transfer bank ↔ exchange is exported once, from the lower ledger, as before', async () => {
		const { plan } = await exportOf();
		expect(plan.scope).toBe('all');
		expect(plan.transferSides.map((s) => s.tx.id)).toEqual(['T-EX-IN', 'T-WAL-IN']);
		expect(lines(plan)).toContainEqual(['T-BANK-OUT', '1200', '1340', -10000]);
	});
});

describe('"Nur Krypto-Buchungen"', () => {
	it('only the wallet and exchange lines; bank ↔ exchange once, on the crypto side', async () => {
		const { plan } = await exportOf({ scope: 'crypto' });
		expect(lines(plan)).toEqual([
			['T-WAL-FEE', '1341', '4970', -12],
			['T-WAL-PAY', '1341', '4930', -1234],
			// The bank's side is not exported: this line holds the transfer, against the bank's ledger.
			['T-EX-IN', '1340', '1200', 10000],
			['T-EX-REWARD', '1340', '8100', 321],
			// Exchange → wallet: one line, as with all bookings.
			['T-EX-OUT', '1340', '1341', -5000]
		]);
		expect(plan.transferSides.map((s) => s.tx.id)).toEqual(['T-WAL-IN']);
		expect(plan.bookings.every((t) => t.accountId !== 'ACC-BANK')).toBe(true);
		// The crypto side carries its statement's number, the statement is in the ZIP.
		expect(plan.lines.find((l) => l.tx.id === 'T-EX-IN')?.line.receiptNumber).toBe(
			'KA-2026-09-1340'
		);
	});

	it('receipts of the exported bookings only; statements of the crypto accounts only', async () => {
		const { plan, built } = await exportOf({ scope: 'crypto' });
		expect(plan.receipts.map((r) => r.id)).toEqual(['R-WAL']);
		expect(plan.statements.map((s) => s.number)).toEqual(['KA-2026-09-1340', 'KA-2026-09-1341']);
		expect(built.fileName).toBe('DATEV_2026-09_Krypto.zip');
		expect(built.paths).toEqual([
			'HINWEIS.txt',
			'DATEV/EXTF_Buchungsstapel_2026-09.csv',
			'Belege/2026-09-001_Wolkenfabrik_Hosting_GmbH.pdf',
			'Kontoauszuege/KA-2026-09-1340_Boerse_Beispiel.pdf',
			'Kontoauszuege/KA-2026-09-1341_Wallet_Beispiel.pdf',
			'Uebersicht_2026-09_Krypto.csv'
		]);
		const without = await exportOf({ scope: 'crypto', withStatements: false });
		expect(without.plan.statements).toEqual([]);
	});

	it('the overview lists the same lines and says where the other side of a transfer went', async () => {
		const { built, overview } = await exportOf({ scope: 'crypto' });
		expect(unzipSync(built.zip)['Uebersicht_2026-09_Krypto.csv']).toEqual(strToU8(overview));
		expect(overview).not.toContain('Stromwerk');
		const transfer = overview.split('\r\n').find((r) => r.includes(';1340;1200;'));
		expect(transfer).toContain('nicht in diesem Paket');
		expect(transfer).toContain('Konto A');
	});

	it('a bank booking without an account, or a booking on no account, does not block', () => {
		const b = scopeBooks();
		const transactions = [
			...b.transactions,
			{ id: 'T-OPEN', accountId: 'ACC-BANK', bookedOn: '2026-09-25', amountCents: -100 },
			{ id: 'T-NOACC', accountId: 'ACC-GONE', bookedOn: '2026-09-26', amountCents: -200 }
		];
		const all = planMonth({ month: MONTH, ...b, transactions });
		expect(all.blocked).toBe(true);
		const crypto = planMonth({ month: MONTH, ...b, transactions, scope: 'crypto' });
		expect(crypto.blocked).toBe(false);
		expect(crypto.checks.unassigned).toEqual([]);
		expect(crypto.checks.noBankAccount).toEqual([]);
	});

	it('a bank account without its ledger does not block; the transfer then stays on Geldtransit', () => {
		const b = scopeBooks();
		const accounts = [{ ...BANK, ledgerAccount: '' }, EXCHANGE, WALLET];
		const plan = planMonth({ month: MONTH, ...b, accounts, scope: 'crypto' });
		expect(plan.blocked).toBe(false);
		expect(lines(plan)).toContainEqual(['T-EX-IN', '1340', '1360', 10000]);
	});

	it('receipt numbers stay unique: what a crypto export numbered, the full one keeps', () => {
		const b = scopeBooks();
		const crypto = planMonth({ month: MONTH, ...b, scope: 'crypto' });
		const kept = b.receipts.map((r) => {
			const n = crypto.newNumbers.find((x) => x.receiptId === r.id);
			return n ? { ...r, exportNumber: n.number } : r;
		});
		const all = planMonth({ month: MONTH, ...b, receipts: kept });
		expect(all.numbers.get('R-WAL')).toBe('2026-09-001');
		expect(all.numbers.get('R-BANK')).toBe('2026-09-002');
	});

	it('the Verlauf records the scope', async () => {
		const b = scopeBooks();
		const events = memoryCollection('events').collection;
		const store = {
			receipts: { get: async () => null, put: async (/** @type {any} */ r) => r },
			events
		};
		const plan = planMonth({ month: MONTH, ...b, scope: 'crypto' });
		await runMonthExport({
			store: /** @type {any} */ (store),
			blobs,
			plan,
			settings: SETTINGS,
			accounts: b.accounts,
			classifications: b.classifications,
			now: () => CREATED
		});
		const [event] = await events.list();
		expect(event).toMatchObject({ kind: 'export', month: MONTH, scope: 'crypto', bookings: 5 });
	});
});

describe('"Ohne Krypto"', () => {
	it('only the bank lines; bank ↔ exchange once, on the bank side', async () => {
		const { plan, built } = await exportOf({ scope: 'bank' });
		expect(lines(plan)).toEqual([
			['T-BANK', '1200', '4240', -5950],
			['T-BANK-OUT', '1200', '1340', -10000]
		]);
		expect(plan.receipts.map((r) => r.id)).toEqual(['R-BANK']);
		expect(plan.statements.map((s) => s.number)).toEqual(['KA-2026-09-1200']);
		expect(built.fileName).toBe('DATEV_2026-09_ohne_Krypto.zip');
	});
});

describe('with two bookings per invoice (#934)', () => {
	it('an invoice paid from the wallet goes in with its payment; one paid by the bank stays out', () => {
		const b = scopeBooks();
		const plan = planMonth({
			month: MONTH,
			...b,
			scope: 'crypto',
			invoiceBookings: { creditor: '70000', debtor: '10000', vatBasis: 'soll', isOwn: () => false }
		});
		const ids = plan.lines.map((l) => [l.tx.id, l.invoice ?? null]);
		expect(ids).toContainEqual(['T-WAL-PAY', 'invoice']);
		expect(ids).toContainEqual(['T-WAL-PAY', 'payment']);
		expect(ids.some(([id]) => id === 'T-BANK')).toBe(false);
	});
});
