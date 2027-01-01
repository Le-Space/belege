<script>
	// Tagessalden (#1208): every crypto account's balance at the end of a day,
	// from the bookings, in euros at the day's rate, checked against what the
	// sources reported; the accounts without a balance on the day, and why –
	// those established not to have existed yet apart, as one quiet line;
	// one account day by day for a month, with a balance typed by hand. Both
	// as CSV. The rates the books do not have are asked through the bridge,
	// never while the network is paused.
	import { onMount } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { resolve } from '$app/paths';
	import { app, currentStore, pairedClient } from '#lib/session.svelte.js';
	import { getSetting, setSetting } from '#lib/store/settings.js';
	import { intlLocale, t } from '#lib/i18n/index.js';
	import { formatMoney } from '#lib/bank/format.js';
	import { formatQuantity, toUnits } from '#lib/assets/quantity.js';
	import { formatRate } from '#lib/assets/valuation.js';
	import { localDay } from '@le-space/holdings/cutoff';
	import { addDays } from '@le-space/holdings/daily';
	import { SETTINGS_KEY, holdingsSettings } from '#lib/holdings/settings.js';
	import { movementsOf, withoutFakeAccounts } from '#lib/holdings/books.js';
	import {
		DAILY_KEY,
		accountRateNeeds,
		accountView,
		dailySettings,
		dayRateNeeds,
		dayView,
		monthPeriod,
		withManualBalance,
		withManualStart
	} from '#lib/holdings/daily.js';
	import { accountCsv, dayCsv } from '#lib/holdings/daily-csv.js';
	import { loadRates } from '#lib/wallets/value-chart.js';
	import { saveFile } from '#lib/ui/save-file.js';

	let timeZone = $state('Europe/Berlin');
	/** @type {import('#lib/holdings/daily.js').DailySettings} */
	let settings = $state(dailySettings(null));
	/** Yesterday in the books' time zone: the day shown until another is chosen. */
	const yesterday = () => addDays(localDay(Date.now(), timeZone), -1);
	let date = $state(yesterday());
	/** The person changed the day, also by clearing it: no default replaces it any more. */
	let dateChosen = false;
	let month = $state('');
	/** @type {string | null} */
	let openAccount = $state(null);
	let ready = $state(false);
	/** `<rate key>@<day>` → EUR per unit, asked through the bridge */
	const fetched = new SvelteMap();
	/** @type {{ done: number, count: number } | null} */
	let loading = $state(null);
	/** @type {'paused' | 'no-bridge' | null} */
	let blocked = $state(null);
	let manualDate = $state('');
	let manualBalance = $state('');
	let manualReason = $state('');

	// Without what only ever held a fake token: no balance, and no rate to ask for.
	let accounts = $derived(withoutFakeAccounts(app.accounts, app.transactions, app.classifications));
	let movements = $derived(
		movementsOf({
			transactions: app.transactions,
			accounts,
			classifications: app.classifications
		})
	);
	let today = $derived(localDay(Date.now(), timeZone));

	/** @type {{ view: import('#lib/holdings/daily.js').DayView | null, error: string | null }} */
	let day = $derived.by(() => {
		if (!ready || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { view: null, error: null };
		try {
			return {
				view: dayView({
					movements,
					accounts,
					transactions: app.transactions,
					settings,
					date,
					timeZone,
					fetched
				}),
				error: null
			};
		} catch (error) {
			return { view: null, error: error instanceof Error ? error.message : String(error) };
		}
	});

	let period = $derived(/^\d{4}-\d{2}$/.test(month) ? monthPeriod(`${month}-01`, today) : null);

	/** @type {import('#lib/holdings/daily.js').AccountView | null} */
	let detail = $derived.by(() => {
		if (!ready || !openAccount || !period) return null;
		try {
			return accountView({
				movements,
				accounts,
				transactions: app.transactions,
				settings,
				accountId: openAccount,
				from: period.from,
				to: period.to,
				timeZone,
				fetched
			});
		} catch {
			return null;
		}
	});

	onMount(async () => {
		const store = currentStore();
		if (store) {
			timeZone = holdingsSettings(await getSetting(store.settings, SETTINGS_KEY)).timeZone;
			settings = dailySettings(await getSetting(store.settings, DAILY_KEY));
		}
		// The field was there while the settings were read: a day chosen meanwhile stays.
		if (!dateChosen) date = yesterday();
		ready = true;
	});

	/**
	 * What was asked already in this visit, answered or not. Bookkeeping only:
	 * a reactive set would start the asking again whenever it changes.
	 */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const asked = new Set();
	let run = 0;
	/** Asks the bridge for what the views lack, once per need. */
	$effect(() => {
		const needs = [
			...(day.view ? dayRateNeeds(day.view, accounts, fetched) : []),
			...(detail ? accountRateNeeds(detail, accounts) : [])
		].filter((n) => !fetched.has(`${n.key}@${n.day}`) && !asked.has(`${n.key}@${n.day}`));
		if (!needs.length) return;
		for (const n of needs) asked.add(`${n.key}@${n.day}`);
		const mine = ++run;
		void ask(needs, mine);
	});
	/**
	 * @param {import('#lib/wallets/value-chart.js').RateNeed[]} needs
	 * @param {number} mine
	 */
	async function ask(needs, mine) {
		const paused = Boolean(app.network.paused);
		const client = paused ? null : await pairedClient();
		blocked = paused ? 'paused' : client ? null : 'no-bridge';
		if (!client) {
			for (const n of needs) asked.delete(`${n.key}@${n.day}`);
			return;
		}
		loading = { done: 0, count: needs.length };
		await loadRates({
			needs,
			getRate: (n) =>
				client.rate(n.symbol, n.day, n.contract ? { contract: n.contract, chain: n.chain } : {}),
			getRange: (span) => client.rateRange(span.symbol, span.from, span.to),
			onRate: (key, d, rate) => fetched.set(`${key}@${d}`, rate),
			onProgress: (done, count) => {
				if (mine === run) loading = { done, count };
			}
		});
		if (mine === run) loading = null;
	}

	/** @param {string} id */
	function showAccount(id) {
		openAccount = id;
		month = date.slice(0, 7);
		manualDate = date;
		manualBalance = '';
		manualReason = '';
	}

	/** @type {Promise<unknown>} */
	let writing = Promise.resolve();

	/** @param {import('#lib/holdings/daily.js').DailySettings} next */
	async function save(next) {
		settings = dailySettings(next);
		const store = currentStore();
		const value = $state.snapshot(settings);
		if (store) {
			writing = writing.catch(() => {}).then(() => setSetting(store.settings, DAILY_KEY, value));
			await writing;
		}
	}

	let manualUnits = $derived.by(() => {
		if (!detail) return null;
		try {
			return toUnits(manualBalance.trim().replace(',', '.'), detail.accountDecimals);
		} catch {
			return null;
		}
	});
	let manualValid = $derived(
		manualUnits !== null &&
			/^\d{4}-\d{2}-\d{2}$/.test(manualDate) &&
			manualDate <= today &&
			manualReason.trim().length > 0
	);

	async function setManual() {
		if (!detail || !manualValid || manualUnits === null) return;
		const next = withManualBalance($state.snapshot(settings), detail.accountId, manualDate, {
			units: manualUnits,
			reason: manualReason
		});
		manualBalance = '';
		manualReason = '';
		await save(next);
	}

	/** @param {string} d */
	async function removeManual(d) {
		if (!detail) return;
		await save(withManualBalance($state.snapshot(settings), detail.accountId, d, null));
	}

	let manualHere = $derived(
		detail ? Object.entries(settings.manual[detail.accountId] ?? {}).sort() : []
	);

	function downloadDay() {
		if (!day.view) return;
		saveFile(
			new Blob([dayCsv($state.snapshot(day.view))], { type: 'text/csv;charset=utf-8' }),
			`Tagessalden_${day.view.date}.csv`
		);
	}

	function downloadAccount() {
		if (!detail) return;
		const name = detail.account.replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(0, 60);
		saveFile(
			new Blob([accountCsv($state.snapshot(detail))], { type: 'text/csv;charset=utf-8' }),
			`Tagessalden_${name}_${detail.from.slice(0, 7)}.csv`
		);
	}

	/** @param {number | null} cents */
	const money = (cents) => (cents === null ? '—' : formatMoney(cents));
	/** @param {string} units @param {number} decimals @param {string} [asset] */
	const qty = (units, decimals, asset = '') => formatQuantity(units, decimals, asset);
	/** @param {string} d YYYY-MM-DD */
	const dayText = (d) =>
		new Intl.DateTimeFormat(intlLocale(), {
			day: '2-digit',
			month: '2-digit',
			year: 'numeric',
			timeZone: 'UTC'
		}).format(Date.parse(`${d}T00:00:00Z`));
	/** @param {string} iso */
	const when = (iso) =>
		new Intl.DateTimeFormat(intlLocale(), {
			day: '2-digit',
			month: '2-digit',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			timeZone
		}).format(Date.parse(iso));
	/** @param {string} source */
	const sourceName = (source) => {
		const key = `tagessalden.sources.${source}`;
		const name = t(key);
		return name === key ? source : name;
	};
	/**
	 * @param {import('@le-space/holdings/balance-check').BalanceCheck} c
	 * @param {number} decimals
	 * @param {string} asset
	 */
	const checkText = (c, decimals, asset) =>
		c.ok
			? t('tagessalden.check.ok', { source: sourceName(c.source) })
			: t('tagessalden.check.off', {
					difference: qty(c.difference, c.decimals ?? decimals, asset),
					source: sourceName(c.source)
				});
	/** @param {import('#lib/holdings/daily.js').WithoutLine} w */
	const startVars = (w) => ({
		first: w.first ? dayText(w.first) : '',
		start: w.start ? dayText(w.start) : '',
		source: w.startSource ? t(`tagessalden.startSources.${w.startSource}`) : ''
	});
	/** @param {import('#lib/holdings/daily.js').WithoutLine} w */
	const withoutText = (w) =>
		t(
			w.reason === 'history-missing' && !w.first
				? 'tagessalden.without.history-missing-none'
				: `tagessalden.without.${w.reason}`,
			startVars(w)
		);

	// Established not to have existed on the day: nothing is missing there.
	let notYet = $derived((day.view?.without ?? []).filter((w) => w.reason === 'not-yet'));
	let missing = $derived((day.view?.without ?? []).filter((w) => w.reason !== 'not-yet'));

	// Since when an account exists, stated by hand: only where no source proves it.
	/** @type {string | null} */
	let startAccount = $state(null);
	let startDate = $state('');
	let startReason = $state('');
	let startLine = $derived(
		(day.view?.without ?? []).find((w) => w.accountId === startAccount) ?? null
	);
	let startValid = $derived(
		/^\d{4}-\d{2}-\d{2}$/.test(startDate) && startDate <= today && startReason.trim().length > 0
	);
	/** @param {import('#lib/holdings/daily.js').WithoutLine} w */
	const canState = (w) =>
		w.reason !== 'no-rate' && (w.startSource === null || w.startSource === 'manual');

	/** @param {string} accountId */
	function openStart(accountId) {
		const known = settings.starts[accountId];
		startAccount = accountId;
		startDate = known?.on ?? '';
		startReason = known?.reason ?? '';
	}

	async function setStart() {
		if (!startAccount || !startValid) return;
		const next = withManualStart($state.snapshot(settings), startAccount, {
			on: startDate,
			reason: startReason
		});
		startAccount = null;
		await save(next);
	}

	async function removeStart() {
		if (!startAccount) return;
		const next = withManualStart($state.snapshot(settings), startAccount, null);
		startAccount = null;
		await save(next);
	}

	const card = 'rounded-lg border border-border bg-surface px-5 py-4 shadow-sm';
	const button =
		'rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-2 hover:text-heading disabled:opacity-50';
	const input = 'rounded-md border border-border bg-surface px-2 py-1 text-sm text-heading';
</script>

<div class="flex flex-wrap items-center justify-between gap-3">
	<h1 class="text-2xl font-bold text-heading">{t('tagessalden.title')}</h1>
	<a class="text-sm text-text underline" href={resolve('/zahlungen')}>{t('tagessalden.back')}</a>
</div>
<p class="mt-1 text-sm text-faint">{t('tagessalden.intro')}</p>

<section class="mt-4 {card}" data-testid="daily-date">
	<div class="flex flex-wrap items-end gap-4">
		<label class="text-sm text-faint">
			{t('tagessalden.date')}
			<input
				type="date"
				class="mt-1 block {input}"
				max={today}
				bind:value={date}
				oninput={() => (dateChosen = true)}
				data-testid="daily-date-input"
			/>
		</label>
		<button
			type="button"
			class={button}
			onclick={downloadDay}
			disabled={!day.view?.lines.length}
			data-testid="daily-csv">{t('tagessalden.csv')}</button
		>
	</div>
	{#if day.view}
		<p class="mt-3 text-sm text-text" data-testid="daily-day-end">
			{t('tagessalden.dayEnd', {
				local: when(day.view.instant),
				zone: day.view.timeZone,
				utc: day.view.instant
			})}
		</p>
		<p class="mt-1 text-xs text-faint">{t('tagessalden.zoneNote')}</p>
	{/if}
</section>

{#if loading}
	<p class="mt-4 text-sm text-faint" data-testid="daily-loading">
		{t('tagessalden.rates.loading', loading)}
	</p>
{/if}
{#if blocked}
	<p
		class="mt-4 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-heading"
		data-testid="daily-blocked"
	>
		{t(`tagessalden.rates.${blocked}`)}
	</p>
{/if}
{#if day.error}
	<p class="mt-4 text-sm text-danger" data-testid="daily-failed">
		{t('tagessalden.failed', { error: day.error })}
	</p>
{/if}

{#if day.view}
	{@const view = day.view}
	{#if missing.length}
		<details class="mt-4 {card}" data-testid="daily-without">
			<summary class="cursor-pointer text-sm font-semibold text-heading">
				{missing.length === 1
					? t('tagessalden.without.summaryOne', { date: dayText(view.date) })
					: t('tagessalden.without.summary', {
							count: missing.length,
							date: dayText(view.date)
						})}
			</summary>
			<ul class="mt-2 list-disc space-y-1 pl-5 text-sm text-text">
				{#each missing as w (w.accountId + w.asset + w.reason)}
					<li data-testid="daily-without-item" data-reason={w.reason}>
						<span class="text-heading">{w.account}</span> · {withoutText(w)}
						{#if w.startReason}<span class="text-faint"> – {w.startReason}</span>{/if}
						{#if canState(w)}
							<button
								type="button"
								class="ml-1 text-xs text-text underline"
								onclick={() => openStart(w.accountId)}
								data-testid="daily-start-open"
								>{t(w.startSource ? 'tagessalden.start.change' : 'tagessalden.start.open')}</button
							>
						{/if}
					</li>
				{/each}
			</ul>
		</details>
	{/if}
	{#if notYet.length}
		<details class="mt-2 px-1 text-xs text-faint" data-testid="daily-not-yet">
			<summary class="cursor-pointer">
				{notYet.length === 1
					? t('tagessalden.notYet.summaryOne', { date: dayText(view.date) })
					: t('tagessalden.notYet.summary', { count: notYet.length, date: dayText(view.date) })}
			</summary>
			<ul class="mt-1 list-disc space-y-0.5 pl-5">
				{#each notYet as w (w.accountId + w.asset)}
					<li data-testid="daily-not-yet-item">
						{w.account} · {t('tagessalden.notYet.item', startVars(w))}
						{#if w.startReason}– {w.startReason}{/if}
						{#if canState(w)}
							<button
								type="button"
								class="ml-1 underline"
								onclick={() => openStart(w.accountId)}
								data-testid="daily-start-open">{t('tagessalden.start.change')}</button
							>
						{/if}
					</li>
				{/each}
			</ul>
		</details>
	{/if}
	{#if startLine}
		<section class="mt-2 {card}" data-testid="daily-start">
			<h2 class="text-sm font-semibold text-heading">
				{t('tagessalden.start.title', { account: startLine.account })}
			</h2>
			<p class="mt-1 text-xs text-faint">{t('tagessalden.start.intro')}</p>
			<div class="mt-3 flex flex-wrap items-end gap-2">
				<label class="text-sm text-faint">
					{t('tagessalden.start.date')}
					<input
						type="date"
						class="mt-1 block {input}"
						max={today}
						bind:value={startDate}
						data-testid="daily-start-date"
					/>
				</label>
				<label class="min-w-48 flex-1 text-sm text-faint">
					{t('tagessalden.start.reason')}
					<input
						type="text"
						maxlength="500"
						class="mt-1 block w-full {input}"
						bind:value={startReason}
						data-testid="daily-start-reason"
					/>
				</label>
				<button
					type="button"
					class={button}
					onclick={setStart}
					disabled={!startValid}
					data-testid="daily-start-save">{t('tagessalden.start.save')}</button
				>
				{#if settings.starts[startLine.accountId]}
					<button
						type="button"
						class={button}
						onclick={removeStart}
						data-testid="daily-start-remove">{t('tagessalden.start.remove')}</button
					>
				{/if}
				<button type="button" class={button} onclick={() => (startAccount = null)}
					>{t('tagessalden.start.cancel')}</button
				>
			</div>
		</section>
	{/if}

	<section class="mt-4 {card} overflow-x-auto" data-testid="daily-table">
		{#if !view.lines.length}
			<p class="text-sm text-faint" data-testid="daily-empty">{t('tagessalden.empty')}</p>
		{:else}
			<table class="w-full text-sm">
				<thead>
					<tr class="border-b border-border text-left text-xs text-faint">
						<th class="py-1 pr-3">{t('tagessalden.col.account')}</th>
						<th class="py-1 pr-3 text-right">{t('tagessalden.col.balance')}</th>
						<th class="py-1 pr-3 text-right">{t('tagessalden.col.change')}</th>
						<th class="py-1 pr-3 text-right">{t('tagessalden.col.rate')}</th>
						<th class="py-1 pr-3 text-right">{t('tagessalden.col.value')}</th>
						<th class="py-1 pr-3 text-right">{t('tagessalden.col.check')}</th>
						<th class="py-1"></th>
					</tr>
				</thead>
				<tbody>
					{#each view.lines as l (l.accountId + l.asset)}
						<tr class="border-b border-border align-top" data-testid="daily-row">
							<td class="py-1.5 pr-3 text-heading">
								{l.account}
								{#if l.ledger}<span class="block text-xs text-faint">{l.ledger}</span>{/if}
							</td>
							<td class="py-1.5 pr-3 text-right tabular-nums" data-testid="daily-balance"
								>{qty(l.units, l.decimals, l.asset)}</td
							>
							<td class="py-1.5 pr-3 text-right text-faint tabular-nums"
								>{BigInt(l.change) === 0n ? '—' : qty(l.change, l.decimals, l.asset)}</td
							>
							<td class="py-1.5 pr-3 text-right tabular-nums">
								{l.rate ? formatRate(l.rate) : '—'}
								{#if l.carried}<span class="block text-xs text-faint"
										>{t('tagessalden.carried')}</span
									>{/if}
							</td>
							<td class="py-1.5 pr-3 text-right tabular-nums" data-testid="daily-value"
								>{money(l.cents)}</td
							>
							<td class="py-1.5 pr-3 text-right text-xs" data-testid="daily-check">
								{#each l.checks as c (c.source + c.at)}
									<span class="block {c.ok ? 'text-success' : 'text-danger'}"
										>{checkText(c, l.decimals, l.asset)}</span
									>
								{:else}<span class="text-faint">{t('tagessalden.check.none')}</span>{/each}
							</td>
							<td class="py-1.5 text-right">
								<button
									type="button"
									class="text-xs text-text underline"
									onclick={() => showAccount(l.accountId)}
									data-testid="daily-open">{t('tagessalden.account.open')}</button
								>
							</td>
						</tr>
					{/each}
				</tbody>
				<tfoot>
					<tr class="font-semibold text-heading" data-testid="daily-total">
						<td class="py-1.5 pr-3"
							>{view.complete ? t('tagessalden.total') : t('tagessalden.totalIncomplete')}</td
						>
						<td colspan="3"></td>
						<td class="py-1.5 pr-3 text-right tabular-nums" data-testid="daily-total-value"
							>{money(view.totalCents)}</td
						>
						<td colspan="2"></td>
					</tr>
				</tfoot>
			</table>
		{/if}
	</section>
{/if}

{#if detail}
	<section class="mt-4 {card} overflow-x-auto" data-testid="daily-account">
		<div class="flex flex-wrap items-end justify-between gap-3">
			<h2 class="text-sm font-semibold text-heading">
				{t('tagessalden.account.title', { account: detail.account })}
			</h2>
			<div class="flex flex-wrap items-end gap-2">
				<label class="text-sm text-faint">
					{t('tagessalden.account.month')}
					<input
						type="month"
						class="mt-1 block {input}"
						max={today.slice(0, 7)}
						bind:value={month}
						data-testid="daily-account-month"
					/>
				</label>
				<button
					type="button"
					class={button}
					onclick={downloadAccount}
					data-testid="daily-account-csv">{t('tagessalden.account.csv')}</button
				>
				<button type="button" class={button} onclick={() => (openAccount = null)}
					>{t('tagessalden.account.close')}</button
				>
			</div>
		</div>
		{#if detail.first}
			<p class="mt-1 text-xs text-faint">
				{t('tagessalden.account.first', { first: dayText(detail.first) })}
			</p>
		{/if}
		<table class="mt-3 w-full text-sm">
			<thead>
				<tr class="border-b border-border text-left text-xs text-faint">
					<th class="py-1 pr-3">{t('tagessalden.col.date')}</th>
					<th class="py-1 pr-3 text-right">{t('tagessalden.col.balance')}</th>
					<th class="py-1 pr-3 text-right">{t('tagessalden.col.change')}</th>
					<th class="py-1 pr-3 text-right">{t('tagessalden.col.bookings')}</th>
					<th class="py-1 pr-3 text-right">{t('tagessalden.col.value')}</th>
					<th class="py-1 text-right">{t('tagessalden.col.check')}</th>
				</tr>
			</thead>
			<tbody>
				{#each detail.days as d (d.date)}
					<tr class="border-b border-border align-top" data-testid="daily-account-day">
						<td class="py-1 pr-3 text-heading">{dayText(d.date)}</td>
						{#if d.units === null}
							<td class="py-1 pr-3 text-right text-faint" colspan="4"
								>{t('tagessalden.account.before')}</td
							>
						{:else}
							<td class="py-1 pr-3 text-right tabular-nums" data-testid="daily-account-balance"
								>{qty(d.units, detail.decimals, detail.asset)}</td
							>
							<td class="py-1 pr-3 text-right text-faint tabular-nums"
								>{BigInt(d.change) === 0n ? '—' : qty(d.change, detail.decimals, detail.asset)}</td
							>
							<td class="py-1 pr-3 text-right text-faint tabular-nums">{d.count || '—'}</td>
							<td class="py-1 pr-3 text-right tabular-nums">{money(d.cents)}</td>
						{/if}
						<td class="py-1 text-right text-xs">
							{#each d.checks as c (c.source + c.at)}
								<span
									class="block {c.ok ? 'text-success' : 'text-danger'}"
									data-testid="daily-account-check"
									>{checkText(c, detail.decimals, detail.asset)}</span
								>
							{/each}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>

		<div class="mt-4 border-t border-border pt-3" data-testid="daily-manual">
			<h3 class="text-sm font-semibold text-heading">{t('tagessalden.manual.title')}</h3>
			<p class="mt-1 text-xs text-faint">{t('tagessalden.manual.intro')}</p>
			{#if manualHere.length}
				<ul class="mt-2 space-y-1 text-sm">
					{#each manualHere as [d, m] (d)}
						<li class="flex flex-wrap items-center gap-2" data-testid="daily-manual-item">
							<span class="text-heading"
								>{dayText(d)}: {qty(m.units, detail.accountDecimals, detail.asset)}</span
							>
							<span class="text-faint">{m.reason}</span>
							<button
								type="button"
								class="text-xs text-text underline"
								onclick={() => removeManual(d)}>{t('tagessalden.manual.remove')}</button
							>
						</li>
					{/each}
				</ul>
			{/if}
			<div class="mt-3 flex flex-wrap items-end gap-2">
				<label class="text-sm text-faint">
					{t('tagessalden.manual.date')}
					<input
						type="date"
						class="mt-1 block {input}"
						max={today}
						bind:value={manualDate}
						data-testid="daily-manual-date"
					/>
				</label>
				<label class="text-sm text-faint">
					{t('tagessalden.manual.balance', { asset: detail.asset })}
					<input
						type="text"
						inputmode="decimal"
						class="mt-1 block w-40 {input}"
						bind:value={manualBalance}
						data-testid="daily-manual-balance"
					/>
				</label>
				<label class="min-w-48 flex-1 text-sm text-faint">
					{t('tagessalden.manual.reason')}
					<input
						type="text"
						maxlength="500"
						class="mt-1 block w-full {input}"
						bind:value={manualReason}
						data-testid="daily-manual-reason"
					/>
				</label>
				<button
					type="button"
					class={button}
					disabled={!manualValid}
					onclick={setManual}
					data-testid="daily-manual-save">{t('tagessalden.manual.save')}</button
				>
			</div>
			{#if manualBalance.trim() && manualUnits === null}
				<p class="mt-1 text-xs text-danger">
					{t('tagessalden.manual.invalid', { decimals: detail.accountDecimals })}
				</p>
			{/if}
		</div>
	</section>
{/if}
