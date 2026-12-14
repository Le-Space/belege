<script>
	// What the currency check of older readings (currency-recheck-run.svelte.js)
	// does by itself: while it runs, and what it changed since unlock.
	import { t } from '$lib/i18n/index.js';
	import { card } from '$lib/ui/styles.js';
	import { currencyRecheck } from './currency-recheck-run.svelte.js';

	let progress = $derived(currencyRecheck.progress);
	let result = $derived(currencyRecheck.result);
</script>

{#if progress}
	<p class="text-sm text-faint {card}" role="status" data-testid="currency-recheck">
		{t('belege.recheck.running', progress)}
	</p>
{:else if result.changed > 0 || result.failed > 0}
	<p class="text-sm text-faint {card}" role="status" data-testid="currency-recheck-done">
		{#if result.changed > 0}{t('belege.recheck.done', result)}{/if}
		{#if result.failed > 0}{t('belege.recheck.failed', result)}{/if}
	</p>
{/if}
