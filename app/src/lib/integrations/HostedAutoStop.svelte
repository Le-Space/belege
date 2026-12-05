<script>
	// "Selbst beenden" on the "Gehostete Bridge" card (#1059): after how long
	// without a request from a device, or at which daily time, the hosted
	// bridge's VM ends itself. Kept in the books' sealed settings; on saving,
	// a running VM gets it at once, with a new FORGET signed here.
	import { intlLocale, t } from '$lib/i18n/index.js';
	import { app, hostedAutoStop, keepHostedAutoStop } from '$lib/session.svelte.js';
	import { askAutoStop, autoStopWatch } from './hosted-auto-stop-watch.svelte.js';
	import { IDLE_CHOICES, MAX_IDLE, MIN_IDLE, ownZone } from './hosted-auto-stop.js';

	/** @type {{ instance: string | null }} the running VM these books unlocked, if any */
	let { instance } = $props();

	/** '' never, a choice in minutes, or 'other'. */
	let idle = $state('');
	let custom = $state(60);
	let daily = $state('');
	let postponeUntil = $state(0);
	let loaded = $state(false);
	let busy = $state(false);
	/** @type {string | null} */
	let done = $state(null);
	/** @type {string | null} */
	let error = $state(null);
	const zone = ownZone();

	$effect(() => {
		if (!app.sync.online || loaded) return;
		hostedAutoStop()
			.then((s) => {
				if (s?.idleMinutes) {
					if (IDLE_CHOICES.includes(s.idleMinutes)) idle = String(s.idleMinutes);
					else {
						idle = 'other';
						custom = s.idleMinutes;
					}
				}
				daily = s?.dailyAt ?? '';
				postponeUntil = s?.postponeUntil ?? 0;
				loaded = true;
			})
			.catch(() => (loaded = true));
	});

	const minutes = $derived(idle === 'other' ? Math.round(Number(custom)) : Number(idle) || null);
	const customValid = $derived(
		idle !== 'other' ||
			(Number.isInteger(minutes) &&
				/** @type {number} */ (minutes) >= MIN_IDLE &&
				/** @type {number} */ (minutes) <= MAX_IDLE)
	);
	const off = $derived(!minutes && !daily);

	async function save() {
		busy = true;
		done = null;
		error = null;
		try {
			// A changed setting starts anew: no postponement carried over.
			const r = await keepHostedAutoStop(
				off ? null : { idleMinutes: minutes, dailyAt: daily || null, tz: zone, postponeUntil: 0 }
			);
			postponeUntil = 0;
			done = r.handedOver
				? t('integrationen.hostedBridge.autoStop.savedHandedOver')
				: r.error
					? t('integrationen.hostedBridge.autoStop.savedNotHandedOver', { reason: r.error })
					: t('integrationen.hostedBridge.autoStop.saved');
			await askAutoStop(instance);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	const time = (/** @type {number} */ ms) =>
		new Date(ms).toLocaleString(intlLocale(), {
			hour: '2-digit',
			minute: '2-digit',
			day: '2-digit',
			month: '2-digit'
		});
	const mine = $derived(Boolean(instance) && autoStopWatch.instance === instance);
	// The card asks too, so the difference shows without waiting for the layout's minute (#1073).
	$effect(() => {
		if (app.sync.online && instance) askAutoStop(instance).catch(() => {});
	});
	/** What the running VM holds differs from what the books want: which way, and why. */
	const differs = $derived.by(() => {
		const view = mine ? autoStopWatch.view : null;
		if (!view?.differs) return null;
		if (view.code === 'not-handed' && view.why) return `notHanded.${view.why}`;
		return view.code === 'not-handed' ? 'notHanded.other' : view.code;
	});
	const field = 'mt-1 min-h-11 rounded-md border border-border bg-surface px-2 text-sm text-text';
</script>

<div class="mt-4 rounded-md border border-border px-4 py-3" data-testid="hosted-auto-stop">
	<h3 class="text-base font-semibold text-heading">
		{t('integrationen.hostedBridge.autoStop.title')}
	</h3>
	<p class="mt-1 text-sm text-text">{t('integrationen.hostedBridge.autoStop.intro')}</p>
	<p class="mt-1 text-xs text-faint">{t('integrationen.hostedBridge.autoStop.defaultOff')}</p>

	{#if app.member}
		<p class="mt-2 text-sm text-faint">{t('integrationen.hostedBridge.autoStop.ownerOnly')}</p>
	{:else}
		<div class="mt-3 flex flex-wrap items-end gap-3">
			<label class="flex flex-col text-sm text-text">
				{t('integrationen.hostedBridge.autoStop.idle')}
				<select class={field} bind:value={idle} data-testid="hosted-auto-stop-idle">
					<option value="">{t('integrationen.hostedBridge.autoStop.idleOff')}</option>
					{#each IDLE_CHOICES as m (m)}
						<option value={String(m)}
							>{m === 60
								? t('integrationen.hostedBridge.autoStop.idleOne')
								: m % 60 === 0
									? t('integrationen.hostedBridge.autoStop.idleHours', { hours: m / 60 })
									: t('integrationen.hostedBridge.autoStop.idleMinutes', { minutes: m })}</option
						>
					{/each}
					<option value="other">{t('integrationen.hostedBridge.autoStop.idleOther')}</option>
				</select>
			</label>
			{#if idle === 'other'}
				<label class="flex flex-col text-sm text-text">
					{t('integrationen.hostedBridge.autoStop.idleCustom', { min: MIN_IDLE, max: MAX_IDLE })}
					<input
						type="number"
						min={MIN_IDLE}
						max={MAX_IDLE}
						class="{field} w-28"
						bind:value={custom}
						data-testid="hosted-auto-stop-custom"
					/>
				</label>
			{/if}
			<label class="flex flex-col text-sm text-text">
				{t('integrationen.hostedBridge.autoStop.daily')}
				<input type="time" class={field} bind:value={daily} data-testid="hosted-auto-stop-daily" />
			</label>
			<button
				type="button"
				class="hover:bg-surface-muted min-h-11 rounded-md border border-border px-4 text-sm font-medium text-text disabled:opacity-50"
				disabled={busy || !loaded || !customValid}
				onclick={save}
				data-testid="hosted-auto-stop-save"
				>{busy
					? t('integrationen.hostedBridge.autoStop.saving')
					: t('integrationen.hostedBridge.autoStop.save')}</button
			>
		</div>
		{#if zone}
			<p class="mt-1 text-xs text-faint" data-testid="hosted-auto-stop-zone">
				{t('integrationen.hostedBridge.autoStop.zone', { zone })}
			</p>
		{/if}
	{/if}

	{#if loaded && off}
		<p class="mt-2 text-sm text-text" data-testid="hosted-auto-stop-off">
			{t('integrationen.hostedBridge.autoStop.off')}
		</p>
	{/if}
	{#if postponeUntil * 1000 > Date.now()}
		<p class="mt-2 text-sm text-text" data-testid="hosted-auto-stop-postponed">
			{t('integrationen.hostedBridge.autoStop.postponed', { date: time(postponeUntil * 1000) })}
		</p>
	{/if}
	{#if differs}
		<p
			class="mt-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-text"
			role="status"
			data-testid="hosted-auto-stop-differs"
			data-code={differs}
		>
			{t(`integrationen.hostedBridge.autoStop.differs.${differs}`)}
			{app.member
				? t('integrationen.hostedBridge.autoStop.differs.fixMember')
				: t('integrationen.hostedBridge.autoStop.differs.fixOwner')}
		</p>
	{/if}
	{#if mine && autoStopWatch.setting && autoStopWatch.knows === false}
		<p class="mt-2 text-sm text-warning" data-testid="hosted-auto-stop-image-cannot">
			{t('integrationen.hostedBridge.autoStop.imageCannot')}
		</p>
	{/if}
	{#if mine && autoStopWatch.state}
		<p class="mt-2 text-sm text-text" data-testid="hosted-auto-stop-due">
			{autoStopWatch.state.stopping
				? t('integrationen.hostedBridge.autoStop.stopping', { time: time(autoStopWatch.state.at) })
				: t(`integrationen.hostedBridge.autoStop.due.${autoStopWatch.state.reason}`, {
						time: time(autoStopWatch.state.at)
					})}
		</p>
	{/if}
	{#if done}
		<p class="mt-2 text-sm text-success" role="status" data-testid="hosted-auto-stop-done">
			{done}
		</p>
	{/if}
	{#if error}
		<p class="mt-2 text-sm text-danger" role="alert" data-testid="hosted-auto-stop-error">
			{error}
		</p>
	{/if}
</div>
