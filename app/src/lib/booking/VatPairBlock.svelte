<script>
	// A fee and its VAT line that the bank booked as two (#927, vat-pair.js):
	// shown on both payments with the sum and the rate. Suggested: the ways to
	// book it (one gross booking with the input-VAT key, or the two lines apart;
	// only as expense when the books deduct no input tax), one click for both,
	// or "Kein Paar". Confirmed: what it was booked as, and "Paar aufheben".
	import { untrack } from 'svelte';
	import { app, currentStore, refreshNow } from '../session.svelte.js';
	import { findVatPairs, vatPairPlan } from './vat-pair.js';
	import { confirmVatPair, dismissVatPair, liftVatPair } from './vat-pair-actions.js';
	import { suggestBooking } from './suggest.js';
	import { cleanDatevSettings } from './settings.js';
	import { accountLabel } from './skr03.js';
	import { formatDate, formatMoney } from '../bank/format.js';
	import { t } from '../i18n/index.js';

	/**
	 * @type {{ tx: import('../store/repository.js').StoredRecord, onopen?: (id: string) => void }}
	 * `onopen`: opens the other booking of the pair in the detail.
	 */
	let { tx, onopen = () => {} } = $props();

	let pair = $derived(findVatPairs(app.transactions ?? []).get(tx.id) ?? null);
	let settings = $derived(cleanDatevSettings(app.datevSettings));
	let plans = $derived(
		pair
			? vatPairPlan(pair, {
					settings,
					chart: app.chart ?? null,
					feeAccount: suggestBooking(pair.fee, {
						classification: app.classifications[pair.fee.id] ?? null,
						partners: app.partners ?? [],
						keys: settings.taxKeys
					}).account
				})
			: []
	);
	/** @type {import('./vat-pair.js').VatPairMode} */
	let mode = $state('gross');
	$effect(() => {
		void pair?.fee.id;
		void plans.length;
		untrack(() => {
			mode = plans[0]?.mode ?? 'gross';
		});
	});
	let chosen = $derived(plans.find((p) => p.mode === mode) ?? plans[0] ?? null);
	let other = $derived(pair ? (pair.fee.id === tx.id ? pair.tax : pair.fee) : null);
	let busy = $state(false);
	/** @type {string | null} */
	let error = $state(null);

	const money = (/** @type {number} */ c) => formatMoney(c, 'EUR');
	const keyText = (/** @type {string} */ k) =>
		k ? t('booking.keyValue', { key: k }) : t('booking.keyNone');

	/** @param {import('./vat-pair.js').VatPairBooking} p */
	function planText(p) {
		return t(`booking.vatPair.mode.${p.mode}`, {
			fee: accountLabel(p.fee.account, app.chart),
			tax: accountLabel(p.tax.account, app.chart),
			key: keyText(p.fee.taxKey),
			gross: money(pair?.grossCents ?? 0)
		});
	}

	/** @param {(store: any) => Promise<void>} act */
	async function run(act) {
		const store = currentStore();
		if (!store || !pair) return;
		busy = true;
		error = null;
		try {
			await act(store);
			await refreshNow();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}
</script>

{#if pair && other}
	<section
		class="mt-4 rounded-lg border border-border bg-surface px-4 py-3 shadow-sm"
		data-testid="tx-vat-pair"
		data-state={pair.state}
		data-role={pair.fee.id === tx.id ? 'fee' : 'tax'}
	>
		<h3 class="text-sm font-semibold text-heading">
			{t(pair.state === 'confirmed' ? 'booking.vatPair.titleConfirmed' : 'booking.vatPair.title')}
		</h3>
		<p class="mt-1 text-sm text-text" data-testid="tx-vat-pair-sum">
			{t('booking.vatPair.sum', {
				fee: money(pair.netCents),
				rate: String(pair.rate),
				tax: money(pair.taxCents),
				gross: money(pair.grossCents)
			})}
		</p>
		<p class="mt-1 text-xs text-faint">
			<button
				type="button"
				class="underline hover:text-heading"
				onclick={() => onopen(other.id)}
				data-testid="tx-vat-pair-other"
				>{t(pair.fee.id === tx.id ? 'booking.vatPair.toTax' : 'booking.vatPair.toFee', {
					date: formatDate(String(other.bookedOn)),
					amount: money(Number(other.amountCents ?? 0))
				})}</button
			>
		</p>

		{#if pair.state === 'confirmed'}
			<p class="mt-2 text-sm text-success" data-testid="tx-vat-pair-confirmed">
				{t(`booking.vatPair.booked.${pair.mode ?? 'gross'}`)}
			</p>
			<button
				type="button"
				class="mt-2 rounded-md border border-border px-2 py-1 text-sm text-text hover:bg-surface-2 disabled:opacity-50"
				disabled={busy}
				onclick={() => run((s) => liftVatPair(s, /** @type {any} */ (pair)))}
				data-testid="tx-vat-pair-lift">{t('booking.vatPair.lift')}</button
			>
		{:else}
			<fieldset class="mt-2 space-y-1 text-sm">
				<legend class="sr-only">{t('booking.vatPair.how')}</legend>
				{#each plans as p (p.mode)}
					<label class="flex items-start gap-2">
						<input
							type="radio"
							name="vat-pair-mode-{tx.id}"
							value={p.mode}
							bind:group={mode}
							data-testid="tx-vat-pair-mode-{p.mode}"
						/>
						<span>{planText(p)}</span>
					</label>
				{/each}
			</fieldset>
			{#if plans.length > 1}
				<p class="mt-1 text-xs text-faint">{t('booking.vatPair.adviser')}</p>
			{:else}
				<p class="mt-1 text-xs text-faint">{t('booking.vatPair.smallBusiness')}</p>
			{/if}
			<div class="mt-2 flex flex-wrap gap-2">
				<button
					type="button"
					class="rounded-md bg-coral-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-coral-800 disabled:cursor-not-allowed disabled:opacity-50"
					disabled={busy || !chosen}
					onclick={() =>
						run((s) => confirmVatPair(s, /** @type {any} */ (pair), /** @type {any} */ (chosen)))}
					data-testid="tx-vat-pair-confirm">{t('booking.vatPair.confirm')}</button
				>
				<button
					type="button"
					class="rounded-md border border-border px-2 py-1 text-sm text-text hover:bg-surface-2 disabled:opacity-50"
					disabled={busy}
					onclick={() => run((s) => dismissVatPair(s, /** @type {any} */ (pair)))}
					data-testid="tx-vat-pair-dismiss">{t('booking.vatPair.dismiss')}</button
				>
			</div>
		{/if}
		{#if error}
			<p class="mt-2 text-sm text-danger" role="alert">{error}</p>
		{/if}
	</section>
{/if}
