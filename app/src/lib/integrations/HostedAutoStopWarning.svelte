<script>
	// On every page while the app is open (#1059): the hosted bridge is about
	// to stop itself – after a quiet time or at the daily hour – and "1 Stunde
	// später" moves it. Reads the running VM's status page once a minute, only
	// while these books keep an auto-stop and the network is on.
	import { intlLocale, t } from '$lib/i18n/index.js';
	import { app, keepHostedAutoStop } from '$lib/session.svelte.js';
	import { hosted, loadAleph } from './hosted-status.svelte.js';
	import { askAutoStop, autoStopWatch, resetAutoStop } from './hosted-auto-stop-watch.svelte.js';
	import { autoStopWarning, postponed } from './hosted-auto-stop.js';

	const POLL_MS = 60_000;

	const online = $derived(app.sync.online && !app.network.paused);
	$effect(() => {
		if (app.sync.online) loadAleph().catch(() => {});
	});
	/** The VM these books started and unlocked, while it runs. */
	const instance = $derived.by(() => {
		const { vm, kept } = hosted.aleph;
		return vm && !vm.stoppedAt && kept?.instance === vm.instance ? vm.instance : null;
	});
	$effect(() => {
		const id = instance;
		if (!online || !id) {
			resetAutoStop();
			return;
		}
		const ask = () => askAutoStop(id).catch(() => {});
		ask();
		const timer = setInterval(ask, POLL_MS);
		return () => clearInterval(timer);
	});

	let now = $state(Date.now());
	$effect(() => {
		const timer = setInterval(() => (now = Date.now()), 15_000);
		return () => clearInterval(timer);
	});
	const warning = $derived(
		autoStopWatch.instance === instance ? autoStopWarning(autoStopWatch.state, now) : null
	);

	let busy = $state(false);
	/** @type {string | null} */
	let problem = $state(null);

	async function later() {
		// What the books want, an hour later; when they want none by now and the VM still
		// holds one (#1073), "off" is handed over again.
		const setting = autoStopWatch.setting;
		if (!setting && !autoStopWatch.view?.effective) return;
		busy = true;
		problem = null;
		try {
			const r = await keepHostedAutoStop(setting ? postponed(setting, autoStopWatch.state) : null);
			if (!r.handedOver)
				problem = t('integrationen.hostedBridge.autoStop.laterFailed', { reason: r.error ?? '' });
			await askAutoStop(instance);
		} catch (e) {
			problem = t('integrationen.hostedBridge.autoStop.laterFailed', {
				reason: e instanceof Error ? e.message : String(e)
			});
		} finally {
			busy = false;
		}
	}

	const time = (/** @type {number} */ ms) =>
		new Date(ms).toLocaleTimeString(intlLocale(), { hour: '2-digit', minute: '2-digit' });
</script>

{#if warning}
	<div
		class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
		role="alert"
		data-testid="hosted-auto-stop-warning"
		data-reason={warning.reason}
	>
		<span
			>{t(`integrationen.hostedBridge.autoStop.warning.${warning.reason}`, {
				time: time(warning.at)
			})}</span
		>
		{#if !app.member}
			<button
				type="button"
				class="min-h-11 rounded-md border border-amber-400 px-3 font-medium hover:bg-amber-100 disabled:opacity-50 dark:border-amber-600 dark:hover:bg-amber-900"
				disabled={busy}
				onclick={later}
				data-testid="hosted-auto-stop-later"
				>{t('integrationen.hostedBridge.autoStop.later')}</button
			>
		{/if}
		{#if problem}
			<span class="w-full" data-testid="hosted-auto-stop-later-error">{problem}</span>
		{/if}
	</div>
{/if}
