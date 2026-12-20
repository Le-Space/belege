<script>
	// "Rechnung nachträglich erstellen" (#1179) in the detail of an incoming
	// payment without a receipt: propose our own invoice to the paired
	// invoicing app (invoice-afterwards.js). The person completes and issues it
	// there; "Rechnungen abgleichen" links it here.
	import { resolve } from '$app/paths';
	import { app, currentStore, currentUcep, refreshNow } from '#lib/session.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { eigenbelegDraft } from './self-receipt.js';
	import { paidVia, rememberInvoiceRequest } from './invoice-afterwards.js';

	/** @type {{ tx: Record<string, any>, startOpen?: boolean }} */
	let { tx, startOpen = false } = $props();

	let open = $state(false);
	let busy = $state(false);
	/** @type {string | null} */
	let error = $state(null);
	let customer = $state('');
	let description = $state('');
	let via = $state('');

	function start() {
		customer = eigenbelegDraft(tx, app, { income: 'service' }).counterparty;
		description = '';
		via = paidVia(tx);
		error = null;
		open = true;
	}

	$effect(() => {
		if (startOpen && !open && !tx.invoiceRequest) start();
	});

	/** @param {SubmitEvent} event */
	async function submit(event) {
		event.preventDefault();
		const store = currentStore();
		const ucep = currentUcep();
		if (!store || !ucep || !app.ucep.app) return;
		if (!customer.trim() || !description.trim()) {
			error = t('zahlungen.detail.invoiceAfterwards.needFields');
			return;
		}
		busy = true;
		error = null;
		try {
			const { requestDraft } = await import('#lib/ucep/consumer.js');
			const made = await requestDraft({
				consumer: ucep.consumer,
				app: app.ucep.app,
				tx,
				input: { customer, description, via }
			});
			await rememberInvoiceRequest(store, String(tx.id), made);
			open = false;
			await refreshNow();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	const button =
		'rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-2 hover:text-heading disabled:cursor-not-allowed disabled:opacity-50';
	const field =
		'mt-1 block w-full rounded-md border border-border bg-surface px-2 py-1 text-sm text-heading';
</script>

<div class="mt-3" data-testid="tx-invoice-afterwards">
	{#if tx.invoiceRequest}
		<p class="text-sm text-heading" role="status" data-testid="tx-invoice-afterwards-requested">
			{t('zahlungen.detail.invoiceAfterwards.requested')}
		</p>
	{:else if !app.ucep.app}
		<p class="text-xs text-faint" data-testid="tx-invoice-afterwards-unpaired">
			{t('zahlungen.detail.invoiceAfterwards.unpaired')}
			<a class="underline" href={resolve('/integrationen/[id]', { id: 'rechnungs-app' })}
				>{t('zahlungen.detail.invoiceAfterwards.pair')}</a
			>
		</p>
	{:else if !open}
		<button type="button" class={button} onclick={start} data-testid="tx-invoice-afterwards-open"
			>{t('zahlungen.detail.invoiceAfterwards.open')}</button
		>
		<p class="mt-1 text-xs text-faint">{t('zahlungen.detail.invoiceAfterwards.hint')}</p>
	{:else}
		<form onsubmit={submit} class="space-y-2" data-testid="tx-invoice-afterwards-form">
			<p class="text-xs text-faint">{t('zahlungen.detail.invoiceAfterwards.formHint')}</p>
			<label class="block text-sm text-text">
				{t('zahlungen.detail.invoiceAfterwards.customer')}
				<input
					class={field}
					required
					bind:value={customer}
					data-testid="tx-invoice-afterwards-customer"
				/>
			</label>
			<label class="block text-sm text-text">
				{t('zahlungen.detail.invoiceAfterwards.description')}
				<input
					class={field}
					required
					bind:value={description}
					data-testid="tx-invoice-afterwards-description"
				/>
			</label>
			<label class="block text-sm text-text">
				{t('zahlungen.detail.invoiceAfterwards.via')}
				<input class={field} bind:value={via} data-testid="tx-invoice-afterwards-via" />
			</label>
			<div class="flex flex-wrap gap-2">
				<button
					type="submit"
					class="rounded-md bg-coral-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-coral-800 disabled:cursor-not-allowed disabled:opacity-50"
					disabled={busy}
					data-testid="tx-invoice-afterwards-send"
					>{busy
						? t('zahlungen.detail.invoiceAfterwards.sending')
						: t('zahlungen.detail.invoiceAfterwards.send')}</button
				>
				<button type="button" class={button} onclick={() => (open = false)} disabled={busy}
					>{t('zahlungen.detail.eigenbeleg.cancel')}</button
				>
			</div>
		</form>
	{/if}
	{#if error}
		<p class="mt-2 text-sm text-danger" role="alert" data-testid="tx-invoice-afterwards-error">
			{error}
		</p>
	{/if}
</div>
