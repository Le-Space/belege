<script>
	// While the demo opens, in place of the passkey: from here on this page keeps
	// nothing (guard.js), so no passkey and no books may be made on it. A demo
	// that did not open says so, and a reload is the way back.
	import { app } from '#lib/session.svelte.js';
	import { t } from '#lib/i18n/index.js';
</script>

<section class="mx-auto mt-12 max-w-md text-center" data-testid="demo-start">
	{#if app.demo === 'failed'}
		<p class="text-sm text-heading" role="alert">{t('demo.failed')}</p>
		<button
			type="button"
			class="mt-4 min-h-11 rounded-md border border-border px-4 text-sm hover:bg-surface-2"
			onclick={() => location.reload()}
			data-testid="demo-reload">{t('demo.reload')}</button
		>
	{:else}
		<p class="text-heading" role="status">{t('demo.opening')}</p>
	{/if}
</section>
