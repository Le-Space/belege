<script>
	import { loanAccounts } from '#lib/loans/accounts.js';
	// The export icon on Zahlungen (#1193): the holdings list at the
	// balance-sheet date (the page /bestaende), the daily balances (/tagessalden,
	// #1208), the year's statements of every
	// account as one ZIP, and the chosen account's statement of the year –
	// each with the balance at the start and the end of the fiscal year, also
	// for an account without a booking in it. The statement code and the PDF
	// are loaded on the click. A crypto account's closing balance is valued at
	// the Bestandsliste's closing rate (#1220): the holdings settings, asked
	// the same way, respecting the network pause.
	import { resolve } from '$app/paths';
	import { app, currentStore, pairedClient } from '#lib/session.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { accountLabel } from '#lib/bank/format.js';
	import { shownYear, startMonth, yearChoices } from '#lib/year/year.svelte.js';
	import { yearLabel } from '#lib/year/year.js';
	import { isForeignBankAccount } from '#lib/holdings/foreign.js';
	import { booksZone } from '#lib/holdings/books-day.js';
	import { transferCosts } from '#lib/holdings/transfers.js';
	import { costMethodOf, holdingsSettings } from '#lib/holdings/settings.js';
	import { transitAccounts } from '#lib/booking/chart.js';

	/** @type {{ accountId?: string }} */
	let { accountId = '' } = $props();

	let open = $state(false);
	/** @type {HTMLElement | undefined} */
	let box = $state();
	let busy = $state(false);
	/** @type {string | null} */
	let note = $state(null);
	/** @type {number | null} a year picked here; else the year the pages show */
	let picked = $state(null);

	let years = $derived(yearChoices());
	let year = $derived(picked ?? shownYear());
	let crypto = $derived(
		app.accounts.some((a) => !a.deleted && (a.kind === 'wallet' || a.kind === 'exchange'))
	);
	/** Something for the holdings page: a crypto account, or a bank account in another currency (#1222). */
	let holdings = $derived(crypto || app.accounts.some(isForeignBankAccount));
	let account = $derived(app.accounts.find((a) => a.id === accountId && !a.deleted) ?? null);

	/** @param {MouseEvent} event */
	function outside(event) {
		if (open && box && !box.contains(/** @type {Node} */ (event.target))) open = false;
	}
	/** @param {KeyboardEvent} event */
	function escape(event) {
		if (open && event.key === 'Escape') open = false;
	}

	const books = () => ({
		year,
		startMonth: startMonth(),
		transactions: app.transactions,
		accounts: app.accounts,
		receipts: app.receipts,
		matches: app.matches,
		classifications: app.classifications,
		timeZone: booksZone(app.holdingsSettings),
		// Geldtransit as the chart names it (SKR 04: 1460), as on the export page (#1256).
		transitAccounts: transitAccounts(app.chart),
		// The interest part of a split loan payment, as the export books it (#1258).
		loanInterestAccount: loanAccounts(app.datevSettings, app.chart).saved?.accrued ?? '',
		// An own crypto transfer stands at cost, as the export books it (#1234).
		transfers: transferCosts(
			{
				transactions: app.transactions,
				accounts: app.accounts,
				classifications: app.classifications
			},
			{
				method: costMethodOf(app.datevSettings, app.holdingsSettings),
				scope: holdingsSettings(app.holdingsSettings).scope
			}
		)
	});

	/**
	 * The statements with each crypto account's closing balance valued at the
	 * balance-sheet date, as the Bestandsliste values it (#1220).
	 *
	 * @param {import('#lib/export/statement.js').Statement[]} statements
	 */
	async function valued(statements) {
		const [{ withClosingValuations }, { fetchClosingRates }, settingsMod, { getSetting }] =
			await Promise.all([
				import('#lib/export/year-valuation.js'),
				import('#lib/holdings/closing-rates.js'),
				import('#lib/holdings/settings.js'),
				import('#lib/store/settings.js')
			]);
		const store = currentStore();
		const settings = settingsMod.holdingsSettings(
			store ? await getSetting(store.settings, settingsMod.SETTINGS_KEY) : null,
			// The cost method is the books' (Einstellungen → Buchhaltung, #1224).
			app.datevSettings
		);
		const paused = Boolean(app.network.paused);
		const b = books();
		return withClosingValuations(statements, {
			books: b,
			settings,
			fetchRates: async (assets, cutoff, manual) =>
				fetchClosingRates({
					client: paused ? null : await pairedClient(),
					paused,
					assets,
					cutoff,
					manual,
					pegged: settings.pegged,
					accounts: b.accounts
				})
		});
	}

	/** The note on closing balances left without a value, or ''. @param {import('#lib/export/statement.js').Statement[]} statements */
	function unvaluedNote(statements) {
		const count = statements.filter((s) => s.closingValuation?.cents === null).length;
		return count ? ` ${t('zahlungen.export.unvalued', { count })}` : '';
	}

	/** @param {Uint8Array} bytes @param {string} type @param {string} name */
	async function save(bytes, type, name) {
		const { saveFile } = await import('#lib/ui/save-file.js');
		saveFile(new Blob([/** @type {BlobPart} */ (bytes)], { type }), name);
	}

	/** @param {() => Promise<void>} work */
	async function run(work) {
		if (busy) return;
		busy = true;
		note = null;
		try {
			await work();
		} catch (e) {
			note = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	const allAccounts = () =>
		run(async () => {
			const { statementsOfYear, yearStatementsZip } = await import(
				'#lib/export/year-statements.js'
			);
			const plain = statementsOfYear(books());
			if (!plain.length) {
				note = t('zahlungen.export.noneAll');
				return;
			}
			const statements = await valued(plain);
			const { zip, fileName } = await yearStatementsZip(statements, year);
			await save(zip, 'application/zip', fileName);
			note =
				t('zahlungen.export.doneAll', { count: statements.length, file: fileName }) +
				unvaluedNote(statements);
		});

	const oneAccount = () =>
		run(async () => {
			const { accountYearStatement, yearStatementFile } = await import(
				'#lib/export/year-statements.js'
			);
			const plain = accountYearStatement({ ...books(), accountId });
			if (!plain) {
				note = t('zahlungen.export.noneOne');
				return;
			}
			const [statement] = await valued([plain]);
			const { bytes, fileName } = await yearStatementFile(statement);
			await save(bytes, 'application/pdf', fileName);
			note = t('zahlungen.export.doneOne', { file: fileName }) + unvaluedNote([statement]);
		});

	const item =
		'block w-full rounded px-3 py-1.5 text-left text-sm text-heading hover:bg-surface-2 disabled:opacity-60';
</script>

<svelte:window onclick={outside} onkeydown={escape} />

<div class="relative" bind:this={box}>
	<button
		type="button"
		class="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-heading hover:bg-surface"
		aria-haspopup="menu"
		aria-expanded={open}
		title={t('zahlungen.export.title')}
		onclick={() => (open = !open)}
		data-testid="payments-export"
		><svg
			viewBox="0 0 16 16"
			class="h-4 w-4"
			aria-hidden="true"
			fill="none"
			stroke="currentColor"
			stroke-width="1.6"
			stroke-linecap="round"
			stroke-linejoin="round"><path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M2.5 13.5h11" /></svg
		>{t('zahlungen.export.button')}</button
	>
	<div
		class="absolute top-full right-0 z-20 mt-1 w-80 rounded-md border border-border bg-surface p-2 shadow-lg"
		role="menu"
		hidden={!open}
		data-testid="payments-export-menu"
	>
		{#if holdings}
			<a
				role="menuitem"
				class={item}
				href={resolve('/bestaende')}
				onclick={() => (open = false)}
				data-testid="payments-export-holdings">{t('zahlungen.export.holdings')}</a
			>
		{/if}
		{#if crypto}
			<a
				role="menuitem"
				class={item}
				href={resolve('/tagessalden')}
				onclick={() => (open = false)}
				data-testid="payments-export-daily">{t('zahlungen.export.daily')}</a
			>
		{/if}
		{#if holdings}
			<hr class="my-1 border-border" />
		{/if}
		<label class="flex items-center justify-between gap-2 px-3 py-1 text-sm text-text">
			<span>{t('zahlungen.export.year')}</span>
			<select
				class="rounded-md border px-2 py-1 text-sm"
				value={year}
				onchange={(e) => (picked = Number(/** @type {HTMLSelectElement} */ (e.target).value))}
				data-testid="payments-export-year"
			>
				{#each years.includes(year) ? years : [year, ...years] as y (y)}
					<option value={y}>{yearLabel(y, startMonth())}</option>
				{/each}
			</select>
		</label>
		<hr class="my-1 border-border" />
		<button
			type="button"
			role="menuitem"
			class={item}
			disabled={busy}
			onclick={allAccounts}
			data-testid="payments-export-year-all">{t('zahlungen.export.all')}</button
		>
		{#if account}
			<button
				type="button"
				role="menuitem"
				class={item}
				disabled={busy}
				onclick={oneAccount}
				data-testid="payments-export-year-one"
				>{t('zahlungen.export.one', { account: accountLabel(account) })}</button
			>
		{/if}
		<p class="px-3 pt-1 text-xs text-faint">{t('zahlungen.export.what')}</p>
		{#if busy || note}
			<p class="px-3 pt-1 text-xs text-text" role="status" data-testid="payments-export-note">
				{busy ? t('zahlungen.export.busy') : note}
			</p>
		{/if}
	</div>
</div>
