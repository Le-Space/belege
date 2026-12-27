// A person's edit of a wallet – its name, ledger accounts, cost centre – and
// a sync of the same wallet at the same time: neither may undo the other. The
// sync gets the wallet as the page showed it, which may be from before the
// edit, and it takes a while; what it writes at its end are its own fields
// only. Every address, hash and amount is made up.
import { describe, expect, it } from 'vitest';

import { memoryCollection } from '../bank/test-support.js';
import {
	addWallet,
	loadWallets,
	noteAssetLedger,
	removeWallet,
	syncWallet,
	updateWalletMeta
} from './wallet-sync.js';

const ADDRESS = `akash1${'q'.repeat(38)}`;
const OTHER = `akash1${'p'.repeat(38)}`;
const now = new Date('2026-09-26T08:00:00Z');
const later = new Date('2026-09-27T08:00:00Z');

function store() {
	return {
		accounts: memoryCollection('accounts').collection,
		transactions: memoryCollection('transactions').collection,
		settings: memoryCollection('settings').collection,
		events: memoryCollection('events').collection
	};
}

/** One receipt of 3 AKT, and what the wallet holds. @param {string} balance */
const history = (balance) => ({
	source: 'node',
	addressUrl: `https://www.mintscan.io/akash/address/${ADDRESS}`,
	tipHeight: 1000,
	entries: [
		{
			id: `${'A'.repeat(64)}:m0:e1.0:AKT`,
			hash: 'A'.repeat(64),
			type: 'received',
			kind: 'transfer',
			asset: 'AKT',
			amount: '3',
			decimals: 6,
			date: '2026-09-01',
			time: '2026-09-01T10:00:00Z',
			success: true,
			counterparty: OTHER
		}
	],
	balances: [{ asset: 'AKT', amount: balance, decimals: 6 }],
	history: { earliestHeight: 1, earliestTime: null, pruned: false }
});

/**
 * A bridge client; `during` runs while the history is being read.
 *
 * @param {{ balance?: string, during?: () => Promise<unknown> }} [p]
 */
const clientOf = ({ balance = '3', during } = {}) =>
	/** @type {any} */ ({
		walletHistory: async () => {
			await during?.();
			return history(balance);
		},
		rate: async (/** @type {string} */ asset, /** @type {string} */ date) => ({
			asset,
			date,
			currency: 'EUR',
			rate: '2',
			usdRate: null,
			source: 'coingecko',
			at: `${date}T00:00:00Z`
		})
	});

/**
 * The store, with `edit` run once while the sync imports the bookings: after
 * it has read the asset's account, before it writes that account.
 *
 * @param {ReturnType<typeof store>} s
 * @param {() => Promise<unknown>} edit
 */
function editedDuringImport(s, edit) {
	let done = false;
	/** @type {typeof s.transactions.list} */
	const list = async (filter) => {
		if (filter?.includeDeleted && !done) {
			done = true;
			await edit();
		}
		return s.transactions.list(filter);
	};
	return { ...s, transactions: { ...s.transactions, list } };
}

const EDIT = { name: 'Projekt Nord', ledgerAccounts: { AKT: '1365' }, costCentre: 'P100' };
const KEPT = { name: 'Projekt Nord', ledgerAccounts: { AKT: '1365' }, costCentre: 'P100' };
const ACCOUNT = { name: 'Projekt Nord · AKT', ledgerAccount: '1365', costCentre: 'P100' };

/** @param {ReturnType<typeof store>} s */
const added = (s) => addWallet(s.settings, { chain: 'akash', address: ADDRESS });
/** @param {ReturnType<typeof store>} s */
const walletOf = async (s) =>
	(await loadWallets(s.settings)).find((w) => w.address === ADDRESS) ?? null;
/** @param {ReturnType<typeof store>} s */
const accountOf = async (s) => (await s.accounts.list({ where: (a) => a.asset === 'AKT' }))[0];

describe('a wallet edited while it is synced', () => {
	it('a sync given the wallet from before the edit keeps the edit', async () => {
		const s = store();
		const before = await added(s);
		await updateWalletMeta(s, before.id, EDIT);
		await syncWallet({ client: clientOf(), store: s, wallet: before, now });

		// The person's fields as edited, the sync's own fields from the sync.
		expect(await walletOf(s)).toMatchObject({
			...KEPT,
			lastSyncedAt: now.toISOString(),
			tipHeight: 1000,
			addressUrl: `https://www.mintscan.io/akash/address/${ADDRESS}`
		});
		expect(await accountOf(s)).toMatchObject({ ...ACCOUNT, balance: '3' });
	});

	it('an edit while the history is read is kept, on the wallet and on its new account', async () => {
		const s = store();
		const wallet = await added(s);
		const client = clientOf({ during: () => updateWalletMeta(s, wallet.id, EDIT) });
		await syncWallet({ client, store: s, wallet, now });
		expect(await walletOf(s)).toMatchObject({ ...KEPT, lastSyncedAt: now.toISOString() });
		expect(await accountOf(s)).toMatchObject(ACCOUNT);
	});

	it('an edit not awaited before the sync starts is kept: save, then sync at once', async () => {
		const s = store();
		const wallet = await added(s);
		await Promise.all([
			updateWalletMeta(s, wallet.id, EDIT),
			syncWallet({ client: clientOf(), store: s, wallet, now })
		]);
		expect(await walletOf(s)).toMatchObject({ ...KEPT, lastSyncedAt: now.toISOString() });
		expect(await accountOf(s)).toMatchObject(ACCOUNT);
	});

	it('an edit while the bookings are imported is kept, also what it takes away', async () => {
		const s = store();
		const wallet = await added(s);
		await syncWallet({ client: clientOf(), store: s, wallet, now });

		const first = /** @type {any} */ (await walletOf(s));
		await syncWallet({
			client: clientOf({ balance: '4' }),
			store: editedDuringImport(s, () => updateWalletMeta(s, wallet.id, EDIT)),
			wallet: first,
			now: later
		});
		expect(await walletOf(s)).toMatchObject({ ...KEPT, lastSyncedAt: later.toISOString() });
		expect(await accountOf(s)).toMatchObject({ ...ACCOUNT, balance: '4' });

		// Name, ledger account and cost centre taken away: the sync does not bring them back.
		const named = /** @type {any} */ (await walletOf(s));
		await syncWallet({
			client: clientOf({ balance: '5' }),
			store: editedDuringImport(s, () =>
				updateWalletMeta(s, wallet.id, { name: '', ledgerAccounts: { AKT: '' }, costCentre: '' })
			),
			wallet: named,
			now: later
		});
		const bare = await walletOf(s);
		expect(bare).not.toHaveProperty('name');
		expect(bare).not.toHaveProperty('ledgerAccounts');
		expect(bare).not.toHaveProperty('costCentre');
		expect(await accountOf(s)).toMatchObject({
			name: `Wallet AKT ···${ADDRESS.slice(-6)}`,
			ledgerAccount: null,
			costCentre: null,
			balance: '5'
		});
	});

	it('a ledger account changed in the DATEV settings during a sync is kept, and the sync’s balance too', async () => {
		const s = store();
		const wallet = await updateWalletMeta(s, (await added(s)).id, EDIT);
		await syncWallet({ client: clientOf(), store: s, wallet, now });
		// The settings page holds the account as it was when the page was opened.
		const shown = await accountOf(s);
		await syncWallet({
			client: clientOf({ balance: '4' }),
			store: editedDuringImport(s, () => noteAssetLedger(s, { ...shown, ledgerAccount: '1366' })),
			wallet,
			now: later
		});
		expect(await accountOf(s)).toMatchObject({ ledgerAccount: '1366', balance: '4' });
		expect((await walletOf(s))?.ledgerAccounts).toEqual({ AKT: '1366' });

		// Saved after the sync from the page as it still was: the balance stays the sync's.
		await noteAssetLedger(s, { ...shown, ledgerAccount: '1367' });
		expect(await accountOf(s)).toMatchObject({ ledgerAccount: '1367', balance: '4' });
	});

	it('a wallet taken off the list during its sync stays off', async () => {
		const s = store();
		const wallet = await added(s);
		const client = clientOf({ during: () => removeWallet(s.settings, wallet.id) });
		await syncWallet({ client, store: s, wallet, now });
		expect(await loadWallets(s.settings)).toEqual([]);
	});

	it('changes to the list made at the same time are all kept', async () => {
		const s = store();
		const wallet = await added(s);
		const gone = await addWallet(s.settings, { chain: 'nyx', address: `n1${'q'.repeat(38)}` });
		await Promise.all([
			updateWalletMeta(s, wallet.id, EDIT),
			addWallet(s.settings, { chain: 'akash', address: OTHER }),
			removeWallet(s.settings, gone.id)
		]);
		expect((await loadWallets(s.settings)).map((w) => [w.address, w.name ?? null])).toEqual([
			[ADDRESS, 'Projekt Nord'],
			[OTHER, null]
		]);
	});
});
