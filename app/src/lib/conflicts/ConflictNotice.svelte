<script>
	// "Changed on two devices at the same time" (detect.js): both versions side
	// by side, with who and when, and a button to keep one – or both, where
	// they go together. Who only reads sees it without the buttons.
	import { onMount } from 'svelte';
	import { intlLocale, t } from '#lib/i18n/index.js';
	import { formatMonth } from '#lib/bank/format.js';
	import { whose } from '#lib/members/whose.js';
	import { btn } from '#lib/ui/styles.js';
	import {
		app,
		currentStore,
		readOnly,
		refreshNow,
		runMatchingNow,
		writePending
	} from '#lib/session.svelte.js';
	import { settleConflict } from './settle.js';
	import { exportedMonths, valueText } from './view.js';

	/** @type {{ conflict: import('./detect.js').Conflict }} */
	let { conflict } = $props();

	let busy = $state(false);
	let error = $state('');
	/** @type {(writer: string) => string} a member's name by their write identity (#614) */
	let memberName = $state(() => '');
	onMount(() => {
		currentStore()
			?.settings.list({ includeDeleted: true })
			.then((records) => (memberName = whose(records).name))
			.catch(() => {});
	});

	let sides = $derived([conflict.current, ...conflict.others]);
	let exported = $derived(exportedMonths(conflict, /** @type {any} */ (app)));
	const time = $derived(
		new Intl.DateTimeFormat(intlLocale(), { dateStyle: 'medium', timeStyle: 'short' })
	);
	/** @param {string} iso */
	const when = (iso) => {
		const d = new Date(iso);
		return Number.isNaN(d.getTime()) ? '?' : time.format(d);
	};
	/** @param {import('./detect.js').Side} side */
	const who = (side) =>
		side.decided.length ? memberName(side.author) || t('conflict.owner') : t('conflict.run');

	/** @param {string} keep */
	async function settle(keep) {
		const store = currentStore();
		if (!store || busy) return;
		busy = true;
		error = '';
		try {
			await settleConflict(store, { ...conflict }, keep);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		}
		try {
			await refreshNow();
			// Links and receipts' states follow what was kept.
			if (!error) await runMatchingNow();
		} finally {
			busy = false;
		}
	}
</script>

<section
	class="mt-3 rounded-md border border-l-4 border-border border-l-warning bg-surface px-3 py-2 text-sm"
	aria-label={t('conflict.title')}
	data-testid="conflict"
	data-collection={conflict.collection}
>
	<p class="font-semibold text-heading">{t(`conflict.what.${conflict.collection}`)}</p>
	<p class="mt-0.5 text-text">{t('conflict.intro')}</p>
	{#if exported.length}
		<p class="mt-1 text-text" data-testid="conflict-exported">
			{t('conflict.exported', { months: exported.map((m) => formatMonth(m)).join(', ') })}
		</p>
	{/if}
	<div class="mt-2 grid gap-2 sm:grid-cols-2">
		{#each sides as side, i (side.hash)}
			<div
				class="flex min-w-0 flex-col rounded-md border border-border px-3 py-2"
				data-testid="conflict-version"
				data-current={i === 0}
			>
				<p class="font-medium text-heading">
					{t(i === 0 ? 'conflict.current' : 'conflict.other')}
				</p>
				<p class="text-xs text-faint">{who(side)}, {when(side.at)}</p>
				<dl class="mt-1 mb-2 min-w-0">
					{#each conflict.fields as field (field)}
						<dt class="mt-1 text-xs text-faint">{t(`conflict.field.${field}`)}</dt>
						<dd
							class="break-words text-heading {side.decided.includes(field) ? 'font-medium' : ''}"
							data-testid="conflict-value"
							data-field={field}
						>
							{valueText(field, side.record, /** @type {any} */ (app))}
						</dd>
					{/each}
				</dl>
				{#if !readOnly()}
					<button
						type="button"
						class="mt-auto {btn.secondary}"
						onclick={() => settle(i === 0 ? 'current' : side.hash)}
						disabled={busy || writePending()}
						data-testid="conflict-keep">{t('conflict.keep')}</button
					>
				{/if}
			</div>
		{/each}
	</div>
	{#if conflict.both && !readOnly()}
		<button
			type="button"
			class="mt-2 {btn.secondary}"
			onclick={() => settle('both')}
			disabled={busy || writePending()}
			data-testid="conflict-both">{t('conflict.both')}</button
		>
	{/if}
	{#if error}<p class="mt-2 text-danger" role="alert">{error}</p>{/if}
</section>
