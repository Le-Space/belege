<script>
	// "Übernommen am …" for a wallet's accounts (takeover.js): what is set, with
	// its booking; and the form – the moment in the books' time zone, what the
	// account held then by its bookings, the other side (a lender's loan or a
	// ledger account) and the value (the price of that moment, or by hand with
	// a reason). Changing sets it anew; taking it back deletes the booking.
	import { resolve } from '$app/paths';
	import { cutoffAt, localDay } from '@le-space/holdings/cutoff';
	import { app, currentStore, refreshNow, runMatchingNow } from '#lib/session.svelte.js';
	import { btn } from '#lib/ui/styles.js';
	import { t } from '#lib/i18n/index.js';
	import { formatDate, formatMoney } from '#lib/bank/format.js';
	import { formatQuantity } from '#lib/assets/quantity.js';
	import { booksZone } from '#lib/holdings/books-day.js';
	import { parseAmount } from '#lib/receipts/correction.js';
	import { isAccountNumber } from '#lib/booking/skr03.js';
	import {
		beforeTakeover,
		changeTakeover,
		heldAt,
		takeOverAccount,
		takeoverDrift,
		takeoverOf,
		undoTakeover
	} from './takeover.js';

	/** @type {{ accounts: Record<string, any>[], client: { rate: (asset: string, date: string, options?: any) => Promise<any> } | null, editing?: boolean }} */
	let { accounts, client, editing = $bindable(false) } = $props();

	const OTHER = '#';
	const field =
		'min-h-11 rounded-md border border-border bg-bg px-3 py-2 text-sm text-heading sm:min-h-0';

	const zone = $derived(booksZone(app.holdingsSettings));
	const lenders = $derived(app.loanSettings.lenders);
	/** The accounts a take-over is for: a crypto asset with its decimals. */
	const eligible = $derived(
		accounts.filter(
			(a) => !a.deleted && a.asset && a.asset !== 'EUR' && Number.isInteger(a.decimals)
		)
	);
	const taken = $derived(
		eligible.flatMap((a) => {
			const set = takeoverOf(a);
			if (!set) return [];
			const booking = app.transactions.find((tx) => tx.id === set.transactionId) ?? null;
			const before = beforeTakeover([a]);
			return [
				{
					account: a,
					set,
					booking,
					earlier: app.transactions.filter((tx) => before(tx)).length,
					drift: takeoverDrift(a, app.transactions)
				}
			];
		})
	);

	let accountId = $state('');
	let date = $state('');
	let time = $state('12:00');
	let who = $state(OTHER);
	let ledger = $state('');
	/** @type {'rate' | 'manual'} */
	let how = $state('rate');
	let amount = $state('');
	let reason = $state('');
	let busy = $state(false);
	/** @type {string | null} */
	let error = $state(null);
	/** @type {string | null} */
	let note = $state(null);

	const account = $derived(eligible.find((a) => a.id === accountId) ?? null);
	const existing = $derived(account ? takeoverOf(account) : null);
	/** The moment as typed, in the books' time zone; null while it cannot be read. */
	const moment = $derived.by(() => {
		try {
			return new Date(cutoffAt({ date, time, timeZone: zone }).ms).toISOString();
		} catch {
			return null;
		}
	});
	const held = $derived(
		account && moment ? heldAt(app.transactions, String(account.id), moment) : null
	);
	const quantity = (/** @type {Record<string, any>} */ a, /** @type {bigint | string} */ units) =>
		formatQuantity(String(units), Number(a.decimals), String(a.asset));
	const dayOf = (/** @type {string} */ iso) => formatDate(localDay(Date.parse(iso), zone));
	const timeOf = (/** @type {string} */ iso) =>
		new Intl.DateTimeFormat('en-GB', {
			timeZone: zone,
			hour: '2-digit',
			minute: '2-digit',
			hour12: false
		}).format(new Date(iso));
	const loanAccountSaved = $derived(Boolean(app.datevSettings?.loanAccounts?.loan));

	// Opened: the first account, or the one already taken over, with what was set.
	let wasEditing = false;
	$effect(() => {
		if (editing === wasEditing) return;
		wasEditing = editing;
		if (!editing) return;
		error = null;
		note = null;
		const first = taken[0]?.account ?? eligible[0] ?? null;
		pick(first ? String(first.id) : '');
	});

	/** @param {string} id */
	function pick(id) {
		accountId = id;
		const set = takeoverOf(eligible.find((a) => a.id === id));
		if (set) {
			date = localDay(Date.parse(set.at), zone);
			time = timeOf(set.at);
			who = 'lenderId' in set.contra ? set.contra.lenderId : OTHER;
			ledger = 'account' in set.contra ? set.contra.account : '';
		} else {
			who = lenders[0]?.id ?? OTHER;
			ledger = '';
		}
		how = 'rate';
		amount = '';
		reason = '';
	}

	/** @param {() => Promise<unknown>} fn */
	async function act(fn) {
		busy = true;
		error = null;
		note = null;
		try {
			await fn();
			// Shown as soon as the lists are read again; the matching run that
			// follows goes on by itself, and the buttons do not wait for it.
			await refreshNow();
			void runMatchingNow();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	/** @param {SubmitEvent} event */
	function save(event) {
		event.preventDefault();
		void act(async () => {
			if (!account || !moment) throw new Error(t('takeover.error.moment'));
			const cents = how === 'manual' ? parseAmount(amount) : null;
			if (how === 'manual' && (cents === null || cents <= 0))
				throw new Error(t('takeover.error.value'));
			const input = {
				store: currentStore(),
				client,
				accountId: String(account.id),
				at: moment,
				contra: who === OTHER ? { account: ledger.trim() } : { lenderId: who },
				value: how === 'manual' ? { cents: /** @type {number} */ (cents), reason } : null
			};
			const done = existing ? await changeTakeover(input) : await takeOverAccount(input);
			if (done.unpriced) note = t('takeover.unpriced');
			editing = false;
		});
	}

	/** @param {Record<string, any>} a */
	const drop = (a) => act(() => undoTakeover({ store: currentStore(), accountId: String(a.id) }));

	/** @param {Record<string, any>} a */
	function edit(a) {
		editing = true;
		wasEditing = true;
		error = null;
		note = null;
		pick(String(a.id));
	}
</script>

{#each taken as row (row.account.id)}
	<div class="mx-3 mb-2 text-sm sm:ml-11" data-testid="takeover-state">
		<p class="text-heading">
			{#if row.booking && !row.booking.rateMissing}
				{t('takeover.state', {
					date: dayOf(row.set.at),
					quantity: quantity(row.account, row.booking.quantity),
					value: formatMoney(Number(row.booking.amountCents))
				})}
			{:else}
				{t('takeover.stateUnpriced', {
					date: dayOf(row.set.at),
					quantity: row.booking ? quantity(row.account, row.booking.quantity) : '?'
				})}
			{/if}
			·
			{'lenderId' in row.set.contra
				? t('takeover.stateLoan', {
						name:
							lenders.find((l) => l.id === /** @type {any} */ (row.set.contra).lenderId)?.name ??
							'?'
					})
				: t('takeover.stateAccount', { account: row.set.contra.account })}
		</p>
		{#if row.earlier}
			<p class="mt-1 text-xs text-text" data-testid="takeover-before">
				{t('takeover.before', { count: row.earlier })}
			</p>
		{/if}
		{#if row.drift}
			<p class="mt-1 text-xs text-warning" role="status" data-testid="takeover-drift">
				{t('takeover.drift', {
					held: quantity(row.account, row.drift.held),
					booked: quantity(row.account, row.drift.booked)
				})}
			</p>
		{/if}
		<p class="mt-1 flex flex-wrap gap-x-3 text-xs">
			{#if row.booking}
				<a
					class="text-text underline"
					href={resolve(`/zahlungen?tx=${encodeURIComponent(row.booking.id)}`)}
					data-testid="takeover-open">{t('takeover.open')}</a
				>
			{/if}
			<button
				type="button"
				class="text-text underline"
				onclick={() => edit(row.account)}
				disabled={busy}
				data-testid="takeover-change">{t('takeover.change')}</button
			>
			<button
				type="button"
				class="text-faint underline"
				onclick={() => drop(row.account)}
				disabled={busy}
				data-testid="takeover-undo">{t('takeover.undo')}</button
			>
		</p>
	</div>
{/each}

{#if note}
	<p class="mx-3 mb-2 text-sm text-warning sm:ml-11" role="status" data-testid="takeover-note">
		{note}
	</p>
{/if}

{#if editing}
	<form
		class="mx-3 mb-3 flex flex-col gap-3 rounded-md border border-border bg-surface-2 px-3 py-3 text-sm sm:ml-11"
		onsubmit={save}
		data-testid="takeover-form"
	>
		<div>
			<p class="font-medium text-heading">{t('takeover.title')}</p>
			<p class="mt-1 text-xs text-text">{t('takeover.intro')}</p>
		</div>
		<div class="flex flex-wrap items-end gap-2">
			{#if eligible.length > 1}
				<label class="flex flex-col gap-1 text-xs text-text">
					{t('takeover.account')}
					<select
						class={field}
						value={accountId}
						onchange={(e) => pick(e.currentTarget.value)}
						data-testid="takeover-account"
					>
						{#each eligible as a (a.id)}
							<option value={a.id}>{a.name}</option>
						{/each}
					</select>
				</label>
			{/if}
			<label class="flex flex-col gap-1 text-xs text-text">
				{t('takeover.date')}
				<input class={field} type="date" bind:value={date} required data-testid="takeover-date" />
			</label>
			<label class="flex flex-col gap-1 text-xs text-text">
				{t('takeover.time')}
				<input class={field} type="time" bind:value={time} required data-testid="takeover-time" />
			</label>
			<p class="pb-2 text-xs text-faint">{t('takeover.zone', { zone })}</p>
		</div>
		{#if account && held}
			<p class="text-heading" data-testid="takeover-held">
				{#if held.units > 0n}
					{t('takeover.held', { quantity: quantity(account, held.units), count: held.count })}
					{#if held.last}
						{t('takeover.last', {
							date: formatDate(String(held.last.bookedOn ?? ''))
						})}
					{/if}
				{:else}
					{t('takeover.heldNone')}
				{/if}
			</p>
		{/if}
		<div class="flex flex-wrap items-end gap-2">
			<label class="flex flex-col gap-1 text-xs text-text">
				{t('takeover.contra')}
				<select class={field} bind:value={who} data-testid="takeover-contra">
					{#each lenders as l (l.id)}
						<option value={l.id}>{t('takeover.contraLoan', { name: l.name })}</option>
					{/each}
					<option value={OTHER}>{t('takeover.contraAccount')}</option>
				</select>
			</label>
			{#if who === OTHER}
				<label class="flex flex-col gap-1 text-xs text-text">
					{t('takeover.ledger')}
					<input
						class="{field} w-32"
						inputmode="numeric"
						bind:value={ledger}
						data-testid="takeover-ledger"
					/>
				</label>
			{/if}
		</div>
		{#if !lenders.length}
			<p class="text-xs text-text">{t('takeover.noLender')}</p>
		{:else if who !== OTHER && !loanAccountSaved}
			<p class="text-xs text-warning" data-testid="takeover-no-loan-account">
				{t('takeover.noLoanAccount')}
			</p>
		{/if}
		<fieldset class="flex flex-col gap-2">
			<legend class="text-xs text-text">{t('takeover.value')}</legend>
			<label class="flex items-center gap-2">
				<input type="radio" bind:group={how} value="rate" data-testid="takeover-how-rate" />
				{t('takeover.valueRate')}
			</label>
			<label class="flex items-center gap-2">
				<input type="radio" bind:group={how} value="manual" data-testid="takeover-how-manual" />
				{t('takeover.valueManual')}
			</label>
			{#if how === 'manual'}
				<div class="flex flex-wrap items-end gap-2">
					<label class="flex flex-col gap-1 text-xs text-text">
						{t('takeover.amount')}
						<input
							class="{field} w-36"
							inputmode="decimal"
							bind:value={amount}
							data-testid="takeover-amount"
						/>
					</label>
					<label class="flex min-w-0 flex-1 flex-col gap-1 text-xs text-text">
						{t('takeover.reason')}
						<input
							class={field}
							type="text"
							maxlength="400"
							bind:value={reason}
							data-testid="takeover-reason"
						/>
					</label>
				</div>
				<p class="text-xs text-faint">{t('takeover.reasonHint')}</p>
			{/if}
		</fieldset>
		<div class="flex flex-wrap items-center gap-3">
			<button
				type="submit"
				class={btn.primary}
				disabled={busy ||
					!account ||
					!moment ||
					!held ||
					held.units <= 0n ||
					(who === OTHER && !isAccountNumber(ledger.trim())) ||
					(how === 'manual' && (!amount.trim() || !reason.trim()))}
				aria-busy={busy}
				data-testid="takeover-save"
				>{busy
					? t('takeover.saving')
					: t(existing ? 'takeover.saveChange' : 'takeover.save')}</button
			>
			<button
				type="button"
				class="text-faint underline hover:text-heading"
				onclick={() => (editing = false)}>{t('takeover.cancel')}</button
			>
		</div>
		<p class="text-xs text-faint">{t('takeover.hint')}</p>
	</form>
{/if}
{#if error}
	<p class="mx-3 mb-2 text-sm text-danger sm:ml-11" role="alert" data-testid="takeover-error">
		{error}
	</p>
{/if}
