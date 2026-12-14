<script>
	// Receipts read before the currency check, held against their own text
	// once more (currency-recheck.js): here in the browser, on a click, then
	// matching and instalments run again.
	import { t } from '$lib/i18n/index.js';
	import { btn, card } from '$lib/ui/styles.js';
	import {
		app,
		currentBlobs,
		currentStore,
		readOnly,
		refreshNow,
		runMatchingNow
	} from '$lib/session.svelte.js';
	import { needsCurrencyCheck, recheckCurrencies } from './currency-recheck.js';

	let toCheck = $derived(needsCurrencyCheck(app.receipts));
	/** @type {{ done: number, count: number } | null} */
	let progress = $state(null);
	/** @type {{ checked: number, changed: number, failed: number } | null} */
	let result = $state(null);

	async function run() {
		const store = currentStore();
		const blobs = currentBlobs();
		if (!store || !blobs || progress) return;
		const ids = toCheck.map((r) => String(r.id));
		progress = { done: 0, count: ids.length };
		try {
			result = await recheckCurrencies({
				receipts: store.receipts,
				blobs,
				ids,
				progress: (done, count) => (progress = { done, count })
			});
			await refreshNow();
			await runMatchingNow();
		} finally {
			progress = null;
		}
	}
</script>

{#if !readOnly() && (toCheck.length > 0 || progress)}
	<div class="flex flex-wrap items-center gap-2 text-sm {card}" data-testid="currency-recheck">
		<p class="min-w-0 flex-1 text-faint">
			{t('belege.recheck.hint', { count: progress?.count ?? toCheck.length })}
		</p>
		<button
			type="button"
			class={btn.secondary}
			onclick={run}
			disabled={progress !== null}
			data-testid="currency-recheck-run"
			>{progress
				? t('belege.recheck.running', progress)
				: t('belege.recheck.run', { count: toCheck.length })}</button
		>
	</div>
{/if}
{#if result && !progress}
	<p class="mt-2 text-sm text-faint" role="status" data-testid="currency-recheck-done">
		{t('belege.recheck.done', result)}
		{#if result.failed}{t('belege.recheck.failed', result)}{/if}
	</p>
{/if}
