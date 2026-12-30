<script>
	// Where a rate entered by hand comes from (rate-origin.js): the kind of
	// source and which one, both required; the kind of rate and a link, optional.
	import { t } from '../i18n/index.js';
	import { LINK_MAX, NOTE_MAX, RATE_KINDS, RATE_ORIGINS } from './rate-origin.js';

	/**
	 * `known`: what the books name already, offered again while typing.
	 * @type {{ value: { from: string, note: string, kind: string, link: string }, known?: string[] }}
	 */
	let { value = $bindable(), known = [] } = $props();

	const id = $props.id();
	const field =
		'mt-1 min-h-11 w-full rounded-md border border-border bg-surface px-2 text-sm text-heading';
</script>

<div class="grid grid-cols-1 gap-2 sm:grid-cols-2" data-testid="rate-origin-fields">
	<label class="flex min-w-0 flex-col text-xs text-faint"
		>{t('zahlungen.detail.rate.origin.from')}
		<select class={field} bind:value={value.from} data-testid="rate-origin-from">
			<option value="" disabled>{t('zahlungen.detail.rate.origin.choose')}</option>
			{#each RATE_ORIGINS as o (o)}
				<option value={o}>{t(`assets.origin.from.${o}`)}</option>
			{/each}
		</select></label
	>
	<label class="flex min-w-0 flex-col text-xs text-faint"
		>{t('zahlungen.detail.rate.origin.note')}
		<input
			class={field}
			maxlength={NOTE_MAX}
			autocomplete="off"
			list="{id}-known"
			placeholder={value.from ? t(`zahlungen.detail.rate.origin.example.${value.from}`) : ''}
			bind:value={value.note}
			data-testid="rate-origin-note"
		/></label
	>
	<datalist id="{id}-known">
		{#each known as note (note)}<option value={note}></option>{/each}
	</datalist>
	<label class="flex min-w-0 flex-col text-xs text-faint"
		>{t('zahlungen.detail.rate.origin.kind')}
		<select class={field} bind:value={value.kind} data-testid="rate-origin-kind">
			<option value="">{t('zahlungen.detail.rate.origin.noKind')}</option>
			{#each RATE_KINDS as k (k)}
				<option value={k}>{t(`assets.origin.kind.${k}`)}</option>
			{/each}
		</select></label
	>
	<label class="flex min-w-0 flex-col text-xs text-faint"
		>{t('zahlungen.detail.rate.origin.link')}
		<input
			class={field}
			inputmode="url"
			maxlength={LINK_MAX}
			autocomplete="off"
			placeholder="https://"
			bind:value={value.link}
			data-testid="rate-origin-link"
		/></label
	>
</div>
