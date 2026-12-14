<script>
	// "Bildschirm wach halten" next to the network and backup chips, on a phone
	// or tablet whose browser can hold the screen on (keep-screen.svelte.js).
	// A press switches the hand's hold on or off; a backup's, a restore's or a
	// move's own hold is shown ("läuft gerade") but not touched. While own
	// devices are connected and nothing holds the screen, the chip asks – it
	// never switches itself on. What it cannot do is said in its title and,
	// once switched on, in a line under the chips.
	import { onDestroy, onMount } from 'svelte';
	import { t } from './i18n/index.js';
	import { app } from './session.svelte.js';
	import { networkStatus } from './network-status.js';
	import { keepScreen, offerKeepScreen, setKeepScreenOn } from './keep-screen.svelte.js';

	let offered = $state(false);
	onMount(() => (offered = offerKeepScreen()));

	/** The line after switching on, for a few seconds: a phone shows no title. */
	let said = $state(false);
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let saidTimer;
	onDestroy(() => clearTimeout(saidTimer));

	const syncing = $derived(
		networkStatus(app).parts.some((p) => p.id === 'devices' && p.state === 'connected')
	);
	const mode = $derived(
		keepScreen.manual ? 'on' : keepScreen.automatic > 0 ? 'auto' : syncing ? 'suggest' : 'off'
	);
	const label = $derived(
		mode === 'on'
			? t('header.keepScreen.on')
			: mode === 'auto'
				? t('header.keepScreen.auto')
				: mode === 'suggest'
					? t('header.keepScreen.suggest')
					: t('header.keepScreen.label')
	);
	const refused = $derived(
		(keepScreen.manual || keepScreen.automatic > 0) &&
			!keepScreen.held &&
			typeof document !== 'undefined' &&
			document.visibilityState === 'visible'
	);
	const title = $derived(
		[
			mode === 'auto' ? t('header.keepScreen.autoTitle') : t('header.keepScreen.title'),
			...(refused ? [t('header.keepScreen.refused')] : [])
		].join('\n')
	);

	function toggle() {
		const on = !keepScreen.manual;
		setKeepScreenOn(on);
		clearTimeout(saidTimer);
		said = on;
		if (on) saidTimer = setTimeout(() => (said = false), 8000);
	}
</script>

{#if offered}
	<button
		type="button"
		onclick={toggle}
		aria-pressed={keepScreen.manual}
		{title}
		class="inline-flex max-w-full items-center gap-1.5 rounded-full border bg-surface px-2.5 py-1 text-xs hover:text-heading focus:ring-2 focus:ring-cyan focus:outline-none {mode ===
		'on'
			? 'border-cyan text-heading'
			: mode === 'suggest'
				? 'border-warning text-heading'
				: 'border-border text-text'}"
		data-testid="keep-screen"
		data-state={mode}
		data-held={keepScreen.held ? 'true' : 'false'}
	>
		<!-- a phone with a sun: the screen stays lit -->
		<svg
			width="14"
			height="14"
			viewBox="0 0 24 24"
			fill={mode === 'on' ? 'currentColor' : 'none'}
			fill-opacity="0.2"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<rect x="6" y="2" width="12" height="20" rx="2" />
			<path d="M11 18h2" />
		</svg>
		<span class="truncate">{label}</span>
	</button>
	{#if said}
		<p class="w-full text-xs text-faint" role="status" data-testid="keep-screen-said">
			{t('header.keepScreen.saidOn')}
		</p>
	{/if}
{/if}
