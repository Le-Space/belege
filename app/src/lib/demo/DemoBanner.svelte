<script>
	// On every page of the demo: what this is, that nothing stays, and the way
	// out. Leaving loads the page anew – the demo's keys and books lived only here.
	import { resolve } from '$app/paths';
	import { app } from '#lib/session.svelte.js';
	import { t } from '#lib/i18n/index.js';

	const leave = () => location.replace(resolve('/'));
</script>

<section
	class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
	aria-label={t('demo.title')}
	data-testid="demo-banner"
>
	<div class="min-w-0 flex-1 basis-64">
		<p><span class="font-semibold">{t('demo.title')}</span> {t('demo.what')}</p>
		<p role="status">
			{#if app.demoRefused}<span class="font-semibold" data-testid="demo-refused"
					>{t('demo.refused')}</span
				>{/if}
		</p>
	</div>
	<button
		type="button"
		class="min-h-11 rounded-md border border-amber-400 px-3 font-medium hover:bg-amber-100 dark:border-amber-600 dark:hover:bg-amber-900"
		onclick={leave}
		data-testid="demo-leave">{t('demo.leave')}</button
	>
</section>
