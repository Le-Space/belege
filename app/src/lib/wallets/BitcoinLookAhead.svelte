<script>
	// After how many unused receive addresses in a row a Bitcoin wallet's
	// search ends (#1314): the same field when the wallet is added and changed.
	import { t } from '#lib/i18n/index.js';
	import { LOOK_AHEAD } from './bitcoin-keys.js';

	/** @type {{ value: string, id: string }} `id`: the prefix of the test id */
	let { value = $bindable(), id } = $props();
	const range = { from: LOOK_AHEAD.usual, to: LOOK_AHEAD.most };
</script>

<label class="flex flex-col gap-1">
	{t('integrationen.wallets.bitcoin.lookAhead', range)}
	<input
		class="w-24 rounded-md border border-border bg-surface px-2 py-1 font-mono text-heading"
		bind:value
		inputmode="numeric"
		autocomplete="off"
		data-testid={`${id}-look-ahead`}
	/>
</label>
<p class="text-xs text-faint">{t('integrationen.wallets.bitcoin.lookAheadHint')}</p>
