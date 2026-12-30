// What the Integrationen overview is decided from (issue #152), gathered in one
// place so the overview and Home show the same "Braucht dich": the bridge
// (bridge-state), device sync and the books (session), and what the settings
// keep – wallets, Aleph accounts, the invoice app, the last runs' alerts.
import { app, currentStore } from '#lib/session.svelte.js';
import { getSetting } from '#lib/store/settings.js';
import { loadWallets } from '#lib/wallets/wallet-sync.js';
import { loadAleph } from '#lib/aleph/aleph.js';
import { loadBackups } from '#lib/backup/history.js';
import { allLocalRecords } from '#lib/backup/local/chain.js';
import { isWalletSource } from '#lib/wallets/chains.js';
import { loadAlerts } from './alerts.js';
import { bridge, bridgeClient, bridgePaired, loadBridge } from './bridge-state.svelte.js';
import { llmAttested } from './bridge-status.js';
import { describeMoment } from '#lib/moment.js';
import { hostsBridge } from './host.js';

const kept = $state({
	wallets: 0,
	aleph: 0,
	invoiceApp: false,
	/** @type {string | null} */
	lastBackup: null,
	deviceFlag: false,
	/** @type {{ model: string, time: string } | null} the model's enclave, attested as the bridge reports it */
	llm: null,
	/** @type {import('./alerts.js').Alerts} */
	alerts: { kraken: null, wallets: {}, enablebanking: [] }
});

/**
 * Read what the settings keep, and ask the bridge – again with `recheck`,
 * otherwise only if no page has asked yet.
 *
 * @param {{ recheck?: boolean }} [options]
 */
export async function loadIntegrationFacts({ recheck = false } = {}) {
	const store = currentStore();
	if (!store) return;
	try {
		kept.deviceFlag = localStorage.getItem('belege.device-sync') !== null;
	} catch {
		kept.deviceFlag = false;
	}
	const [w, a, inv, al, bk, local] = await Promise.all([
		loadWallets(store.settings),
		loadAleph(store.settings),
		getSetting(store.settings, 'ucepInvoiceApp'),
		loadAlerts(store.settings),
		loadBackups(store.settings),
		allLocalRecords(store.settings)
	]);
	// The newest backup of any kind: on Aleph, or a file into a folder or downloaded (#1198).
	kept.lastBackup =
		[bk[0]?.at, ...local.map((r) => r.at)]
			.filter((at) => typeof at === 'string')
			.sort()
			.at(-1) ?? null;
	kept.alerts = al;
	kept.wallets = w.length;
	kept.aleph = a.accounts.length;
	kept.invoiceApp = Boolean(inv);
	// No token yet: read it again. On a device that reaches the bridge through
	// another one, it comes with the books by sync, possibly after the first read.
	// The demo has no bridge, and its page may ask none (demo/guard.js).
	if (!app.demo && (recheck || !bridge.loaded || !bridgePaired())) await loadBridge();
	await loadLlmAttested();
}

/** Ask the bridge that answers whether its model's enclave is attested; anything else is "not". */
async function loadLlmAttested() {
	if (!bridgePaired() || bridge.state !== 'online' || !bridge.health.llm) {
		kept.llm = null;
		return;
	}
	try {
		const attested = llmAttested(await bridgeClient().llmStatus());
		kept.llm = attested && {
			model: attested.model || '—',
			time: describeMoment(attested.verifiedAt)?.local ?? attested.verifiedAt
		};
	} catch {
		kept.llm = null;
	}
}

/** @returns {import('./overview.js').Facts} */
export const integrationFacts = () => ({
	bridge: {
		token: bridge.token,
		paired: bridgePaired(),
		state: bridge.state,
		via: app.sync.bridgeRoute,
		node: Boolean(bridge.peerId),
		streamUp: app.sync.bridgeStreamUp,
		reconnecting: app.sync.bridgeReconnecting,
		health: bridge.health
	},
	hostsBridge: hostsBridge(),
	llm: kept.llm,
	devices: {
		flag: kept.deviceFlag,
		online: app.sync.online,
		removed: app.sync.removed,
		error: app.sync.error,
		connected: (app.sync.state?.devices ?? []).filter((d) => d.connected).length
	},
	accounts: app.accounts,
	events: app.events,
	wallets: kept.wallets,
	aleph: kept.aleph,
	invoiceApp: kept.invoiceApp,
	lastBackup: kept.lastBackup,
	alerts: kept.alerts,
	isWalletSource
});
