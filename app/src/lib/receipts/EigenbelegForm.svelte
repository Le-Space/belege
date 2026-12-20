<script>
	// "Eigenbeleg erstellen" in the detail of a booking without a receipt
	// (self-receipt.js) — here, or by the paired invoicing app (ucep/consumer.js).
	// With `replacing`, "Eigenbeleg neu erstellen" for a booking whose linked
	// Eigenbeleg no longer fits (e.g. after a re-valuation): the new one names
	// the old number, the old one stays stored, marked replaced.
	import { resolve } from '$app/paths';
	import { app, currentBlobs, currentStore, currentUcep, refreshNow } from '#lib/session.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import {
		attachRemoteEigenbeleg,
		createEigenbeleg,
		eigenbelegDraft,
		eigenbelegReason,
		INCOME_KINDS
	} from './self-receipt.js';
	import { setIncomeKind } from './invoice-afterwards.js';
	import InvoiceAfterwards from './InvoiceAfterwards.svelte';

	/** @type {{ tx: Record<string, any>, account: Record<string, any> | null, replacing?: Record<string, any> | null }} */
	let { tx, account, replacing = null } = $props();

	/** Money coming in: the form speaks of the paying side and offers the kind of income. */
	let incoming = $derived(
		!(Number(tx.amountCents) < 0 || String(tx.quantity ?? '').startsWith('-'))
	);
	/** @type {import('./self-receipt.js').IncomeKind} */
	let income = $state('other');
	/** @type {{ number: string, receiptId: string } | null} the Eigenbeleg in force, after the guard said so */
	let existing = $state(null);
	/** Replace the Eigenbeleg in force: from the start (`replacing`) or after the guard offered it. */
	let replace = $derived(Boolean(replacing) || Boolean(existing));

	let open = $state(false);
	let busy = $state(false);
	let remote = $state(false);
	/** @type {string | null} */
	let error = $state(null);
	/** @type {string | null} */
	let done = $state(null);
	let counterparty = $state('');
	let description = $state('');
	let reason = $state('');

	function start() {
		// The kind said before, unless it was a service (that one is the invoice's).
		income = tx.incomeKind && tx.incomeKind !== 'service' ? tx.incomeKind : 'other';
		const draft = eigenbelegDraft(tx, app, { income });
		counterparty = draft.counterparty;
		description = draft.description;
		reason = draft.reason;
		error = null;
		existing = null;
		done = null;
		open = true;
	}

	/** A kind of income picked: its reason, in place of the one the form had. */
	function pickIncome() {
		reason = eigenbelegReason(tx, income);
	}

	/** @param {unknown} e */
	function failed(e) {
		error = e instanceof Error ? e.message : String(e);
		const code = /** @type {{ code?: string, number?: string, receiptId?: string }} */ (e ?? {});
		if (code.code === 'eigenbeleg-exists') {
			existing = { number: String(code.number ?? ''), receiptId: String(code.receiptId ?? '') };
		}
	}

	/** @param {string} number @param {Record<string, any> | null} replaced @param {string} key */
	const doneText = (number, replaced, key) =>
		replaced
			? t('zahlungen.detail.eigenbeleg.replaceDone', {
					number,
					old: String(replaced.selfNumber ?? '')
				})
			: t(key, { number });

	/** @param {SubmitEvent} event */
	async function submit(event) {
		event.preventDefault();
		const store = currentStore();
		const blobs = currentBlobs();
		if (!store || !blobs) return;
		busy = true;
		error = null;
		try {
			const { number, replaced } = await createEigenbeleg({
				store,
				blobs,
				tx,
				account,
				input: { counterparty, description, reason },
				issuer: app.matchingSettings?.companyNames?.[0] ?? '',
				createdBy: app.did ?? '',
				books: app,
				replace
			});
			if (incoming) await setIncomeKind(store, String(tx.id), income);
			done = doneText(number, replaced, 'zahlungen.detail.eigenbeleg.done');
			existing = null;
			open = false;
			await refreshNow();
		} catch (e) {
			failed(e);
		} finally {
			busy = false;
		}
	}

	/** The paired invoicing app makes it: its number range, its letterhead. */
	async function viaInvoiceApp() {
		const store = currentStore();
		const blobs = currentBlobs();
		const ucep = currentUcep();
		if (!store || !blobs || !ucep || !app.ucep.app) return;
		if (!description.trim() || reason.trim().length < 10) {
			error = !description.trim()
				? t('messages.eigenbeleg.needWhat')
				: t('messages.eigenbeleg.needWhy');
			return;
		}
		busy = true;
		remote = true;
		error = null;
		try {
			const { requestEigenbeleg } = await import('#lib/ucep/consumer.js');
			const input = { counterparty, description, reason };
			const made = await requestEigenbeleg({
				consumer: ucep.consumer,
				app: app.ucep.app,
				tx,
				input
			});
			const { number, replaced } = await attachRemoteEigenbeleg({
				store,
				blobs,
				tx,
				input,
				made,
				appPeerId: app.ucep.app.peerId,
				replace
			});
			if (incoming) await setIncomeKind(store, String(tx.id), income);
			done = doneText(number, replaced, 'zahlungen.detail.eigenbeleg.doneRemote');
			existing = null;
			open = false;
			await refreshNow();
		} catch (e) {
			failed(e);
		} finally {
			busy = false;
			remote = false;
		}
	}

	const button =
		'rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-2 hover:text-heading disabled:cursor-not-allowed disabled:opacity-50';
	const field =
		'mt-1 block w-full rounded-md border border-border bg-surface px-2 py-1 text-sm text-heading';
</script>

<div class="mt-3 border-t border-border pt-3" data-testid="tx-eigenbeleg">
	{#if !open}
		<button
			type="button"
			class={button}
			onclick={start}
			data-testid={replacing ? 'tx-eigenbeleg-replace' : 'tx-eigenbeleg-open'}
			>{replacing
				? t('zahlungen.detail.eigenbeleg.replace')
				: t('zahlungen.detail.eigenbeleg.open')}</button
		>
		<p class="mt-1 text-xs text-faint">
			{replacing
				? t('zahlungen.detail.eigenbeleg.replaceHint')
				: t('zahlungen.detail.eigenbeleg.hint')}
		</p>
		{#if incoming}
			<!-- Income for a service of ours: our own invoice, written afterwards (#1179). -->
			<InvoiceAfterwards {tx} />
		{/if}
	{:else}
		<form onsubmit={submit} class="space-y-2" data-testid="tx-eigenbeleg-form">
			{#if replacing}
				<p class="text-sm font-medium text-heading">
					{t('zahlungen.detail.eigenbeleg.replaceTitle')}
				</p>
				<p class="text-xs text-faint">{t('zahlungen.detail.eigenbeleg.replaceHint')}</p>
			{/if}
			{#if incoming}
				<label class="block text-sm text-text">
					{t('zahlungen.detail.eigenbeleg.income.label')}
					<select
						class={field}
						bind:value={income}
						onchange={pickIncome}
						data-testid="tx-eigenbeleg-income"
					>
						{#each INCOME_KINDS as kind (kind)}
							<option value={kind}>{t(`zahlungen.detail.eigenbeleg.income.${kind}`)}</option>
						{/each}
					</select>
				</label>
			{/if}
			{#if incoming && income === 'service'}
				<p class="text-xs text-faint" data-testid="tx-eigenbeleg-service">
					{t('zahlungen.detail.eigenbeleg.income.serviceHint')}
				</p>
			{:else}
				<label class="block text-sm text-text">
					{t('zahlungen.detail.eigenbeleg.counterparty')}
					<input class={field} bind:value={counterparty} data-testid="tx-eigenbeleg-counterparty" />
				</label>
				<label class="block text-sm text-text">
					{t('zahlungen.detail.eigenbeleg.description')}
					<input
						class={field}
						required
						bind:value={description}
						data-testid="tx-eigenbeleg-description"
					/>
				</label>
				<label class="block text-sm text-text">
					{t('zahlungen.detail.eigenbeleg.reason')}
					<textarea
						class={field}
						rows="2"
						required
						bind:value={reason}
						data-testid="tx-eigenbeleg-reason"
					></textarea>
				</label>
				<div class="flex flex-wrap gap-2">
					<button
						type="submit"
						class="rounded-md bg-coral-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-coral-800 disabled:cursor-not-allowed disabled:opacity-50"
						disabled={busy}
						data-testid="tx-eigenbeleg-create"
						>{busy && !remote
							? t('zahlungen.detail.eigenbeleg.creating')
							: replace
								? t('zahlungen.detail.eigenbeleg.replaceCreate')
								: t('zahlungen.detail.eigenbeleg.create')}</button
					>
					{#if app.ucep.app}
						<button
							type="button"
							class={button}
							disabled={busy}
							onclick={viaInvoiceApp}
							data-testid="tx-eigenbeleg-remote"
							>{remote
								? t('zahlungen.detail.eigenbeleg.creatingRemote')
								: t('zahlungen.detail.eigenbeleg.createRemote')}</button
						>
					{/if}
					<button type="button" class={button} onclick={() => (open = false)} disabled={busy}
						>{t('zahlungen.detail.eigenbeleg.cancel')}</button
					>
				</div>
			{/if}
		</form>
		{#if incoming && income === 'service'}
			<!-- Its own form, beside this one: forms do not nest. -->
			<InvoiceAfterwards {tx} startOpen />
		{/if}
	{/if}
	{#if done}
		<p class="mt-2 text-sm text-heading" role="status" data-testid="tx-eigenbeleg-done">{done}</p>
	{/if}
	{#if error}
		<p class="mt-2 text-sm text-danger" role="alert" data-testid="tx-eigenbeleg-error">{error}</p>
		{#if existing && open}
			<!-- Not a dead end: the Eigenbeleg in force can be opened, or replaced by this form. -->
			<div class="mt-1 flex flex-wrap gap-3 text-sm">
				{#if existing.receiptId}
					<a
						class="underline"
						href={`${resolve('/belege')}?receipt=${encodeURIComponent(existing.receiptId)}`}
						data-testid="tx-eigenbeleg-existing"
						>{t('zahlungen.detail.eigenbeleg.openExisting', { number: existing.number })}</a
					>
				{/if}
				<span class="text-faint">{t('zahlungen.detail.eigenbeleg.replaceHint')}</span>
			</div>
		{/if}
	{/if}
</div>
