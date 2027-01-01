// A wallet's sync, and "Alle Wallets synchronisieren", as runs of the app
// rather than of the card: they go on, and say how far they are, while the
// person clicks elsewhere in Belege (the tab Integrationen shows the percent).
// Only a reload ends a run; the wallets synced so far stay synced.

import { updateAlerts } from '#lib/integrations/alerts.js';
import { bridgeClient } from '#lib/integrations/bridge-state.svelte.js';
import { app, currentStore, refreshNow, runMatchingNow } from '#lib/session.svelte.js';
import { t } from '#lib/i18n/index.js';
import { notifyInBackground } from '#lib/notify.js';
import { syncInTurn } from './sync-turn.js';
import { loadWallets, syncWallet } from './wallet-sync.js';
import { importedChain, walletChain } from './chains.js';
import { learnAlephPurchases } from '#lib/aleph/aleph.js';
import { walletErrorText } from './wallet-error.js';

/** @typedef {import('./wallet-sync.js').Wallet} Wallet */

/** A timestamp for the note, not reactive state. */
const isoNow = () => new Date().toISOString();
/** @typedef {Awaited<ReturnType<typeof syncWallet>>} WalletResult */

export const walletRun = $state({
	/** @type {string | null} the wallet being synced now */
	syncing: null,
	/** @type {{ done: number, count: number, current: string | null } | null} the turn through all wallets */
	progress: null,
	/** @type {Record<string, WalletResult>} each wallet's last result, by id */
	results: {},
	/** @type {Record<string, string>} each wallet's last error, by id */
	errors: {},
	/** @type {(import('./sync-turn.js').TurnSummary & { at: string }) | null} the last turn's, until dismissed */
	summary: null
});

/**
 * A Bitcoin wallet whose account key only the owner's device opens, on a
 * member's device: it is read there, not here.
 *
 * @param {Wallet} wallet
 */
export const ownerReads = (wallet) => Boolean(app.member) && wallet.keyIn === 'books';

/**
 * A wallet synced by its address (not Monero, whose history is a file) that
 * this device can read.
 *
 * @param {Wallet} wallet
 */
export const syncable = (wallet) =>
	!importedChain(walletChain(wallet.chain)) && !ownerReads(wallet);

/** The label a wallet goes by in the progress. @param {Wallet} wallet */
const labelOf = (wallet) => wallet.name || walletChain(wallet.chain)?.name || wallet.chain;

/**
 * One wallet: its history from the bridge into the books, its hints for
 * "Braucht dich". Throws on failure, after noting the error.
 *
 * @param {Wallet} wallet
 * @param {{ client?: ReturnType<typeof bridgeClient>, searchAgain?: boolean }} [p]
 * @returns {Promise<WalletResult>}
 */
async function syncOne(wallet, { client = bridgeClient(), searchAgain = false } = {}) {
	const store = currentStore();
	if (!store) throw new Error(t('messages.sync.off'));
	walletRun.syncing = wallet.id;
	walletRun.errors = Object.fromEntries(
		Object.entries(walletRun.errors).filter(([id]) => id !== wallet.id)
	);
	try {
		const result = await syncWallet({ client, store, wallet, searchAgain });
		walletRun.results = { ...walletRun.results, [wallet.id]: result };
		// What this sync leaves for the person, for "Braucht dich" (issue #152).
		const hints =
			result.unpriced.length +
			(result.history.pruned && result.history.completedBy !== 'indexer' ? 1 : 0) +
			((result.history.unknownAmounts ?? 0) ? 1 : 0) +
			((result.history.unbonding?.unread ?? 0) ? 1 : 0);
		await updateAlerts(store.settings, (a) => ({
			...a,
			wallets: { ...a.wallets, [wallet.id]: hints }
		}));
		await refreshNow();
		return result;
	} catch (e) {
		walletRun.errors = {
			...walletRun.errors,
			// In words a person can act on: quota, key, throttle (wallet-error.js).
			[wallet.id]: walletErrorText(e)
		};
		throw e;
	} finally {
		walletRun.syncing = null;
	}
}

/**
 * "Synchronisieren" on one wallet.
 *
 * @param {Wallet} wallet
 * @param {{ client?: ReturnType<typeof bridgeClient>, searchAgain?: boolean }} [p]
 */
export async function syncOneWallet(wallet, p = {}) {
	if (walletRun.syncing || walletRun.progress) return;
	let done = false;
	try {
		await syncOne(wallet, p);
		done = true;
	} catch {
		// Noted in walletRun.errors.
	}
	if (done) {
		if (walletChain(wallet.chain)?.kind === 'evm') await alephPurchases(p);
		await runMatchingNow();
	}
}

/**
 * Aleph credits are bought from an EVM wallet: after such a wallet's sync the
 * accounts' purchases are read again (aleph/aleph.js), before the matching
 * looks at the new bookings.
 *
 * @param {{ client?: ReturnType<typeof bridgeClient> }} [p]
 * @returns {Promise<number>} the purchases newly known
 */
async function alephPurchases({ client = bridgeClient() } = {}) {
	const store = currentStore();
	if (!store) return 0;
	const wallets = await loadWallets(store.settings);
	const learned = await learnAlephPurchases({ client, settings: store.settings, wallets });
	if (learned) await refreshNow();
	return learned;
}

/**
 * "Alle Wallets synchronisieren": every wallet synced by its address, one
 * after the other; the matching once at the end; a note, and a system
 * notification when Belege is in the background and new bookings came.
 *
 * "Kette synchronisieren" (#1019) is the same turn over one chain's wallets.
 *
 * @param {{ client?: ReturnType<typeof bridgeClient>, chain?: string }} [options]
 */
export async function syncAllWallets({ chain, ...p } = {}) {
	if (walletRun.syncing || walletRun.progress) return;
	const store = currentStore();
	if (!store) return;
	const wallets = (await loadWallets(store.settings)).filter(
		(w) => syncable(w) && (!chain || w.chain === chain)
	);
	if (!wallets.length) return;
	walletRun.summary = null;
	walletRun.progress = { done: 0, count: wallets.length, current: null };
	try {
		const summary = await syncInTurn({
			wallets,
			syncOne: (wallet) => syncOne(wallet, p),
			countsOf: (result) => ({
				new: result.totals.new,
				updated: result.totals.updated,
				unpriced: result.unpriced.length,
				superseded: result.superseded
			}),
			onProgress: ({ done, count, current }) => {
				walletRun.progress = { done, count, current: current ? labelOf(current) : null };
			},
			// A store closed (the books locked) ends the turn.
			stopped: () => currentStore() !== store
		});
		walletRun.summary = { ...summary, at: isoNow() };
		if (summary.newEntries > 0 || summary.failed > 0) {
			await notifyInBackground({
				title: t('integrationen.wallets.all.notifyTitle'),
				body: [
					summary.newEntries > 0
						? t('integrationen.wallets.all.notifyNew', {
								count: summary.newEntries,
								wallets: summary.withNew
							})
						: t('integrationen.wallets.all.notifyNone'),
					summary.failed > 0
						? t('integrationen.wallets.all.notifyFailed', { count: summary.failed })
						: ''
				]
					.filter(Boolean)
					.join(' '),
				tag: 'belege-wallets',
				url: summary.newEntries > 0 ? '/zahlungen' : '/integrationen/wallets'
			});
		}
	} finally {
		walletRun.progress = null;
	}
	const learned = wallets.some((w) => walletChain(w.chain)?.kind === 'evm')
		? await alephPurchases(p)
		: 0;
	const s = walletRun.summary;
	if ((s?.newEntries ?? 0) + (s?.updated ?? 0) + (s?.superseded ?? 0) + learned > 0) {
		await runMatchingNow();
	}
}

/**
 * The note of a turn, in words: new bookings, rates missing, wallets not read.
 *
 * @param {import('./sync-turn.js').TurnSummary} s
 */
export function walletSummaryText(s) {
	return [
		s.newEntries > 0
			? t('integrationen.wallets.all.summaryNew', { count: s.newEntries, wallets: s.withNew })
			: t('integrationen.wallets.all.summaryNone', { wallets: s.wallets }),
		s.updated > 0 ? t('integrationen.wallets.all.summaryUpdated', { count: s.updated }) : '',
		s.unpriced > 0 ? t('integrationen.wallets.all.summaryUnpriced', { count: s.unpriced }) : '',
		s.failed > 0 ? t('integrationen.wallets.all.summaryFailed', { count: s.failed }) : ''
	]
		.filter(Boolean)
		.join(' · ');
}

/** The note of the last turn, closed. */
export function dismissWalletSummary() {
	walletRun.summary = null;
}
