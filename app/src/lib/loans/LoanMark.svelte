<script>
	// A booking of a lender's loan (#1258, mark.js), in a payment's detail:
	// - on a marked one: whose loan it is and which way it goes – a payout, a
	//   repayment, or money out that pays interest – to be let go;
	// - on any other that may be one: "Darlehen …", the lenders to pick from –
	//   the one recognised on the other side picked – or a new one by name.
	import { app, currentStore, refreshNow, runMatchingNow } from '#lib/session.svelte.js';
	import { btn } from '#lib/ui/styles.js';
	import { t } from '#lib/i18n/index.js';
	import { formatMoney } from '#lib/bank/format.js';
	import { parseAmount } from '#lib/receipts/correction.js';
	import { lenderOf, loanDirection, loanMark, splitInterestCents } from './lenders.js';
	import { markLoan, markLoanOfNewLender, mayMarkLoan, unmarkLoan } from './mark.js';
	import { isTakeoverBooking } from '#lib/takeover/rule.js';

	/** @type {{ tx: Record<string, any> }} */
	let { tx } = $props();

	const NEW = '+';
	const field =
		'min-h-11 rounded-md border border-border bg-bg px-3 py-2 text-sm text-heading sm:min-h-0';

	let lenders = $derived(app.loanSettings.lenders);
	let mark = $derived(loanMark(tx));
	let marked = $derived(mark ? (lenders.find((l) => l.id === mark.lenderId) ?? null) : null);
	let direction = $derived(loanDirection(tx));
	/** What a marked booking is: money out can pay interest instead of the loan back. */
	let markedAs = $derived(mark?.interest ? 'interest' : direction);
	// A take-over's booking gets its other side where the take-over is set (TakeoverForm).
	let offered = $derived(!mark && mayMarkLoan(tx) && !isTakeoverBooking(tx));

	let choosing = $state(false);
	let who = $state(NEW);
	let name = $state('');
	/** Money out: the loan paid back, interest paid, or both. @type {'repayment' | 'interest' | 'both'} */
	let what = $state('repayment');
	/** Of a payment that pays both: the part that is interest, as typed. */
	let interestPart = $state('');
	let split = $derived(splitInterestCents(tx.amountCents, parseAmount(interestPart)));
	let busy = $state(false);
	/** @type {string | null} */
	let error = $state(null);

	// Another payment: the choice closed (the same payment comes back as a new
	// object after every refresh, so only its id counts).
	let shownFor = '';
	$effect(() => {
		const id = String(tx.id);
		if (id === shownFor) return;
		shownFor = id;
		choosing = false;
		error = null;
	});

	function choose() {
		choosing = !choosing;
		if (!choosing) return;
		const known =
			lenders.find((l) => l.id === app.classifications[tx.id]?.lenderId) ?? lenderOf(tx, lenders);
		who = known?.id ?? lenders[0]?.id ?? NEW;
		name = lenders.length ? '' : String(tx.counterparty ?? '').trim();
		what = app.classifications[tx.id]?.part === 'interest' ? 'interest' : 'repayment';
		interestPart = '';
	}

	/** @param {() => Promise<unknown>} fn */
	async function act(fn) {
		busy = true;
		error = null;
		try {
			await fn();
			// The person's word shows as soon as the lists are read again. The
			// matching run that follows takes its time (a minute and more in large
			// books, longer behind a run already under way): it goes on by itself,
			// and the button does not wait for it.
			await refreshNow();
			void runMatchingNow();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	const save = () =>
		act(async () => {
			const out = direction === 'repayment';
			if (out && what === 'both' && !split) throw new Error(t('zahlungen.detail.loan.partInvalid'));
			const o = {
				interest: out && what === 'interest',
				interestCents: out && what === 'both' ? split : 0
			};
			if (who === NEW) await markLoanOfNewLender(currentStore(), String(tx.id), name, o);
			else await markLoan(currentStore(), String(tx.id), who, o);
			choosing = false;
		});
	const drop = () => act(() => unmarkLoan(currentStore(), String(tx.id)));
	/** Why the mark cannot be saved yet; null when it can. */
	let missing = $derived(
		who === NEW && !name.trim() ? t('zahlungen.detail.loan.nameNeeded') : null
	);
</script>

{#if mark}
	<div
		class="mt-2 text-sm"
		data-testid="loan-marked"
		data-part={mark.interestCents ? 'both' : markedAs}
	>
		<p class="font-medium text-heading">
			{t(`zahlungen.detail.loan.${markedAs}`, {
				name: marked?.name ?? t('zahlungen.detail.loan.unknownLender')
			})}
		</p>
		{#if mark.interestCents}
			<p class="mt-1 text-xs text-text" data-testid="loan-marked-parts">
				{t('zahlungen.detail.loan.parts', {
					principal: formatMoney(-Number(tx.amountCents) - mark.interestCents),
					interest: formatMoney(mark.interestCents)
				})}
			</p>
		{/if}
		<p class="mt-1 text-xs text-text">
			{t(mark.interest ? 'zahlungen.detail.loan.interestHint' : 'zahlungen.detail.loan.markedHint')}
		</p>
		{#if !isTakeoverBooking(tx)}
			<button
				type="button"
				class="mt-1 text-xs text-faint underline"
				onclick={drop}
				disabled={busy}
				data-testid="loan-unmark"
				>{busy ? t('zahlungen.detail.loan.saving') : t('zahlungen.detail.loan.unmark')}</button
			>
		{/if}
		{#if error}
			<p class="mt-1 text-sm text-danger" role="alert" data-testid="loan-mark-error">{error}</p>
		{/if}
	</div>
{:else if offered}
	<div class="mt-2 text-sm" data-testid="loan-mark">
		<button
			type="button"
			class={btn.secondary}
			onclick={choose}
			aria-expanded={choosing}
			title={t('zahlungen.detail.loan.offerTitle')}
			data-testid="loan-mark-open">{t('zahlungen.detail.loan.offer')}</button
		>
		{#if choosing}
			<div class="mt-2 flex flex-wrap items-end gap-2">
				{#if lenders.length}
					<label class="flex flex-col gap-1 text-xs text-text">
						{t('zahlungen.detail.loan.lender')}
						<select class={field} bind:value={who} data-testid="loan-mark-lender">
							{#each lenders as l (l.id)}
								<option value={l.id}>{l.name}</option>
							{/each}
							<option value={NEW}>{t('zahlungen.detail.loan.newLender')}</option>
						</select>
					</label>
				{/if}
				{#if who === NEW}
					<label class="flex flex-col gap-1 text-xs text-text">
						{t('zahlungen.detail.loan.name')}
						<input
							class={field}
							type="text"
							maxlength="120"
							bind:value={name}
							data-testid="loan-mark-name"
						/>
					</label>
				{/if}
				{#if direction === 'repayment'}
					<label class="flex flex-col gap-1 text-xs text-text">
						{t('zahlungen.detail.loan.what')}
						<select class={field} bind:value={what} data-testid="loan-mark-what">
							<option value="repayment">{t('zahlungen.detail.loan.whatRepayment')}</option>
							<option value="interest">{t('zahlungen.detail.loan.whatInterest')}</option>
							{#if Number(tx.amountCents ?? 0) < 0}
								<option value="both">{t('zahlungen.detail.loan.whatBoth')}</option>
							{/if}
						</select>
					</label>
					{#if what === 'both'}
						<label class="flex flex-col gap-1 text-xs text-text">
							{t('zahlungen.detail.loan.part')}
							<input
								class="{field} w-32"
								inputmode="decimal"
								bind:value={interestPart}
								data-testid="loan-mark-part"
							/>
						</label>
					{/if}
				{/if}
				<button
					type="button"
					class={btn.primary}
					onclick={save}
					disabled={busy || Boolean(missing)}
					aria-busy={busy}
					data-testid="loan-mark-save"
					>{busy
						? t('zahlungen.detail.loan.saving')
						: t(
								`zahlungen.detail.loan.save.${direction === 'repayment' && what !== 'repayment' ? what : direction}`
							)}</button
				>
			</div>
			{#if busy && app.matching}
				<p class="mt-1 text-xs text-text" role="status" data-testid="loan-mark-waiting">
					{t('zahlungen.detail.loan.savingWhileMatching')}
				</p>
			{:else if missing && !busy}
				<p class="mt-1 text-xs text-text" data-testid="loan-mark-missing">{missing}</p>
			{/if}
			{#if error}
				<p class="mt-1 text-sm text-danger" role="alert" data-testid="loan-mark-error">{error}</p>
			{/if}
			<p class="mt-1 text-xs text-faint">{t('zahlungen.detail.loan.hint')}</p>
		{/if}
	</div>
{/if}
