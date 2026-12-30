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
	// the same way, respecting the network pause. Where one has no closing rate,
	// nothing is made yet: the menu names the accounts and why, and the person
	// tries again or has the statements made without that value.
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
	/**
	 * Statements worked out but not made yet: some have no closing rate, and the person
	 * decides (#1220). `make` writes them as they are, `again` asks the rates once more.
	 *
	 * @type {{ unvalued: import('#lib/export/year-valuation.js').Unvalued[], make: () => Promise<void>, again: () => void } | null}
	 */
	let pending = $state.raw(null);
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
		// By the path of the click: a button of the question is gone from the page once it is pressed.
		if (open && box && !event.composedPath().includes(box)) close();
	}
	/** @param {KeyboardEvent} event */
	function escape(event) {
		if (open && event.key === 'Escape') close();
	}
	/** A question left open is dropped: the books may be others by the next time. */
	function close() {
		open = false;
		pending = null;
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

	/**
	 * Makes the files, or asks first where a closing balance would stay without a value for
	 * want of a rate. A balance of 0 needs none.
	 *
	 * @param {import('#lib/export/statement.js').Statement[]} statements
	 * @param {() => Promise<void>} make
	 * @param {() => void} again
	 */
	async function makeOrAsk(statements, make, again) {
		const { unvaluedStatements } = await import('#lib/export/year-valuation.js');
		const unvalued = unvaluedStatements(statements);
		if (unvalued.length) pending = { unvalued, make, again };
		else await make();
	}

	/** Why there is no rate: our own reasons in words, else what the source said. @param {string} why */
	function whyText(why) {
		if (why === 'paused' || why === 'no-bridge' || why === 'not-asked')
			return t(`zahlungen.export.why.${why}`);
		return why.replace(/[.\s]+$/, '');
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
		pending = null;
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
			const of = year;
			await makeOrAsk(
				statements,
				async () => {
					const { zip, fileName } = await yearStatementsZip(statements, of);
					await save(zip, 'application/zip', fileName);
					note = t('zahlungen.export.doneAll', { count: statements.length, file: fileName });
				},
				allAccounts
			);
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
			await makeOrAsk(
				[statement],
				async () => {
					const { bytes, fileName } = await yearStatementFile(statement);
					await save(bytes, 'application/pdf', fileName);
					note = t('zahlungen.export.doneOne', { file: fileName });
				},
				oneAccount
			);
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
		onclick={() => (open ? close() : (open = true))}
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
				onchange={(e) => {
					picked = Number(/** @type {HTMLSelectElement} */ (e.target).value);
					pending = null;
				}}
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
		{#if pending}
			{@const asked = pending}
			<div
				class="mt-2 rounded-md border border-border px-3 py-2 text-xs text-text"
				role="alert"
				data-testid="payments-export-unvalued"
			>
				<p class="font-semibold text-heading">{t('zahlungen.export.unvalued')}</p>
				<ul class="mt-1 max-h-40 list-disc space-y-1 overflow-y-auto pl-4">
					{#each asked.unvalued as u (u.accountId)}
						<li data-testid="payments-export-unvalued-account">
							{t('zahlungen.export.unvaluedAccount', {
								account: u.label,
								asset: u.asset,
								why: whyText(u.why)
							})}
						</li>
					{/each}
				</ul>
				<p class="mt-1">{t('zahlungen.export.unvaluedWhat')}</p>
				<div class="mt-2 flex flex-wrap gap-2">
					<button
						type="button"
						class="rounded-md border border-border px-2 py-1 text-heading hover:bg-surface-2"
						onclick={asked.again}
						data-testid="payments-export-again">{t('zahlungen.export.again')}</button
					>
					<button
						type="button"
						class="rounded-md border border-border px-2 py-1 text-heading hover:bg-surface-2"
						onclick={() => run(asked.make)}
						data-testid="payments-export-anyway">{t('zahlungen.export.anyway')}</button
					>
				</div>
			</div>
		{/if}
		{#if busy || note}
			<p class="px-3 pt-1 text-xs text-text" role="status" data-testid="payments-export-note">
				{busy ? t('zahlungen.export.busy') : note}
			</p>
		{/if}
	</div>
</div>
