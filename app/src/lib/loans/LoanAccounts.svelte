<script>
	// The ledger accounts of a loan to the company (#1258, accounts.js), in
	// Einstellungen → Buchhaltung: prefilled with a proposal, booked only once
	// saved. Saves its own group of the DATEV settings and nothing else.
	import { app, currentStore, refreshNow } from '#lib/session.svelte.js';
	import { cleanDatevSettings } from '#lib/booking/settings.js';
	import { chartSystem } from '#lib/holdings/year-end-accounts.js';
	import { setSetting } from '#lib/store/settings.js';
	import { t } from '#lib/i18n/index.js';
	import {
		LOAN_ACCOUNT_FIELDS,
		LOAN_ACCOUNT_PROPOSALS,
		LOAN_INTEREST_ALTERNATIVE,
		chartNamedLoanAccounts,
		cleanLoanAccounts,
		loanAccounts,
		loanAccountsValid
	} from './accounts.js';

	/** @type {{ chartList?: string }} the id of the page's datalist of chart accounts, if any */
	let { chartList = undefined } = $props();

	const input = 'mt-1 rounded-md border px-2 py-1.5 text-sm';

	let current = $derived(loanAccounts(app.datevSettings, app.chart));
	let saved = $derived(current.saved);
	let system = $derived(chartSystem(app.chart));

	/** @type {import('./accounts.js').LoanAccounts} */
	let draft = $state({ loan: '', interest: '', accrued: '' });
	// What is stored, or the proposal – read again when the stored value changes.
	let readFor = '';
	$effect(() => {
		const key = JSON.stringify([current.saved, current.proposal]);
		if (key === readFor) return;
		readFor = key;
		draft = { ...current.draft };
	});

	let busy = $state(false);
	/** @type {string | null} */
	let done = $state(null);
	/** @type {string | null} */
	let invalid = $state(null);

	/** @param {keyof import('./accounts.js').LoanAccounts} field */
	function proposalLabel(field) {
		const value = String(draft[field] ?? '').trim();
		if (!value || saved?.[field]) return '';
		if (value === chartNamedLoanAccounts(app.chart)[field])
			return t('anweisungen.books.yearEnd.proposalChart');
		if (value === LOAN_ACCOUNT_PROPOSALS[system][field])
			return t(
				system === 'skr04'
					? 'anweisungen.books.yearEnd.proposalSkr04'
					: 'anweisungen.books.yearEnd.proposalSkr03'
			);
		return '';
	}

	/** "Konten übernehmen": what is typed is saved, and booked to from now on. */
	async function confirm() {
		const store = currentStore();
		if (!store) return;
		done = null;
		invalid = null;
		const typed = $state.snapshot(draft);
		if (!loanAccountsValid(typed)) {
			invalid = t('anweisungen.books.loanAccounts.invalid');
			return;
		}
		busy = true;
		try {
			// Only this group: the rest of the DATEV settings as stored.
			const value = cleanDatevSettings({
				...cleanDatevSettings(app.datevSettings),
				loanAccounts: cleanLoanAccounts(typed)
			});
			await setSetting(store.settings, 'datev', value);
			await refreshNow();
			done = t('anweisungen.books.yearEnd.confirmed');
		} finally {
			busy = false;
		}
	}
</script>

<div
	class="mt-3 scroll-mt-4 rounded-md border border-border p-3"
	id="darlehen"
	data-testid="loan-accounts"
	data-saved={saved ? 'yes' : 'no'}
>
	<p class="font-medium text-heading">
		{t('anweisungen.books.loanAccounts.title')}
		<span
			class="ml-1 text-xs font-normal {saved ? 'text-success' : 'text-warning'}"
			data-testid="loan-accounts-state"
			>{saved
				? saved.interest && saved.accrued
					? t('anweisungen.books.yearEnd.saved')
					: t('anweisungen.books.loanAccounts.savedLoanOnly')
				: t('anweisungen.books.yearEnd.held')}</span
		>
	</p>
	<p class="mt-1 text-xs text-faint">{t('anweisungen.books.loanAccounts.intro')}</p>
	<div class="mt-2 flex flex-wrap items-start gap-3">
		{#each LOAN_ACCOUNT_FIELDS as field (field)}
			<label class="flex flex-col">
				<span class="text-faint">{t(`anweisungen.books.loanAccounts.${field}`)}</span>
				<input
					class="{input} w-28 font-mono"
					inputmode="numeric"
					list={chartList}
					bind:value={draft[field]}
					data-testid="loan-accounts-{field}"
				/>
				{#if proposalLabel(field)}
					<span class="mt-0.5 text-xs text-faint" data-testid="loan-accounts-proposal"
						>{proposalLabel(field)}</span
					>
				{/if}
			</label>
		{/each}
	</div>
	<p class="mt-2 text-xs text-faint">
		{t('anweisungen.books.loanAccounts.note', {
			other: LOAN_INTEREST_ALTERNATIVE[system],
			chart: system === 'skr04' ? 'SKR 04' : 'SKR 03'
		})}
	</p>
	<div class="mt-2 flex flex-wrap items-center gap-3">
		<button
			type="button"
			class="rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-2 hover:text-heading disabled:opacity-50"
			onclick={confirm}
			disabled={busy}
			data-testid="loan-accounts-confirm">{t('anweisungen.books.yearEnd.confirm')}</button
		>
		{#if done}
			<span class="text-xs text-success" role="status" data-testid="loan-accounts-done">{done}</span
			>
		{/if}
	</div>
	{#if invalid}
		<p class="mt-1 text-xs text-warning" data-testid="loan-accounts-invalid">{invalid}</p>
	{/if}
</div>
