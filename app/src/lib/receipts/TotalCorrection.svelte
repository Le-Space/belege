<script>
	// A receipt's total and currency, corrected by hand (correction.js): the
	// model may read a dollar invoice's total as euros. Kept over a new
	// reading; matching and instalments run again after a change.
	import { t } from '#lib/i18n/index.js';
	import { formatMoney } from '#lib/bank/format.js';
	import { btn } from '#lib/ui/styles.js';
	import { currentStore, readOnly, refreshNow, runMatchingNow } from '#lib/session.svelte.js';
	import { correctTotal, isCurrencyCode, parseAmount, undoCorrection } from './correction.js';

	/** @type {{ receipt: Record<string, any> }} */
	let { receipt } = $props();

	let editing = $state(false);
	let amountText = $state('');
	let currencyText = $state('');
	let error = $state('');
	let busy = $state(false);

	let corrected = $derived(receipt?.correctedByHand ?? null);
	/** What the reading said before the correction, as text. */
	let before = $derived(
		corrected?.before && typeof corrected.before.amountCents === 'number'
			? formatMoney(corrected.before.amountCents, corrected.before.currency ?? 'EUR')
			: '—'
	);

	function start() {
		const cents = typeof receipt?.amountCents === 'number' ? receipt.amountCents : null;
		amountText = cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',');
		currencyText = String(receipt?.currency ?? 'EUR');
		error = '';
		editing = true;
	}

	async function after() {
		await refreshNow();
		await runMatchingNow();
	}

	async function save() {
		const amountCents = parseAmount(amountText);
		const currency = currencyText.trim().toUpperCase();
		if (amountCents === null || amountCents === 0) {
			error = t('belege.correct.badAmount');
			return;
		}
		if (!isCurrencyCode(currency)) {
			error = t('belege.correct.badCurrency');
			return;
		}
		const store = currentStore();
		if (!store) return;
		busy = true;
		try {
			await correctTotal(store.receipts, receipt.id, { amountCents, currency });
			editing = false;
			await after();
		} finally {
			busy = false;
		}
	}

	async function undo() {
		const store = currentStore();
		if (!store) return;
		busy = true;
		try {
			await undoCorrection(store.receipts, receipt.id);
			await after();
		} finally {
			busy = false;
		}
	}
</script>

{#if editing}
	<form
		class="mt-1 flex flex-wrap items-end gap-2"
		data-testid="total-correction-form"
		onsubmit={(e) => {
			e.preventDefault();
			save();
		}}
	>
		<label class="flex flex-col text-xs text-faint">
			{t('belege.correct.amount')}
			<input
				class="mt-0.5 w-32 rounded-md border border-border bg-surface px-2 py-1 font-mono text-sm text-heading"
				inputmode="decimal"
				bind:value={amountText}
				data-testid="total-correction-amount"
			/>
		</label>
		<label class="flex flex-col text-xs text-faint">
			{t('belege.correct.currency')}
			<input
				class="mt-0.5 w-20 rounded-md border border-border bg-surface px-2 py-1 font-mono text-sm text-heading uppercase"
				maxlength="3"
				autocomplete="off"
				list="total-correction-currencies"
				bind:value={currencyText}
				data-testid="total-correction-currency"
			/>
			<datalist id="total-correction-currencies">
				{#each ['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'AUD', 'JPY', 'PLN', 'CZK', 'SEK'] as code (code)}
					<option value={code}></option>
				{/each}
			</datalist>
		</label>
		<button type="submit" class={btn.primary} disabled={busy} data-testid="total-correction-save"
			>{t('belege.correct.save')}</button
		>
		<button type="button" class={btn.link} onclick={() => (editing = false)}
			>{t('belege.correct.cancel')}</button
		>
		{#if error}
			<p class="w-full text-xs text-danger" role="alert">{error}</p>
		{/if}
	</form>
{:else}
	{#if corrected}
		<span class="ml-1 text-xs text-faint" data-testid="total-corrected"
			>{t('belege.correct.byHand', { before })}</span
		>
	{/if}
	{#if !readOnly()}
		<button
			type="button"
			class="ml-1 text-xs underline"
			onclick={start}
			data-testid="total-correction-edit">{t('belege.correct.edit')}</button
		>
		{#if corrected}
			<button
				type="button"
				class="ml-1 text-xs underline"
				disabled={busy}
				onclick={undo}
				data-testid="total-correction-undo">{t('belege.correct.undo')}</button
			>
		{/if}
	{/if}
{/if}
