<script>
	// Krypto-Bestände zum Stichtag (#1193): every wallet and exchange account
	// with its quantity at the balance-sheet date, the closing rate with its
	// source and moment, the acquisition cost (FIFO and average side by side,
	// the setting picks), the value to recognise and the write-down or
	// write-up, checked against the balances the sources reported. Prepared
	// from the books; the tax adviser decides. Bank accounts in another
	// currency follow in a section of their own (#1222): balance, the ECB
	// reference rate of the date, euro value, book value and the exchange
	// difference (§ 256a HGB).
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { app, currentStore, pairedClient, refreshNow } from '#lib/session.svelte.js';
	import { getSetting, setSetting } from '#lib/store/settings.js';
	import { intlLocale, t } from '#lib/i18n/index.js';
	import { formatMoney } from '#lib/bank/format.js';
	import { formatQuantity } from '#lib/assets/quantity.js';
	import { formatRate } from '#lib/assets/valuation.js';
	import {
		SETTINGS_KEY,
		balanceSheetDate,
		holdingsSettings,
		holdingsToStore,
		withManualRate
	} from '#lib/holdings/settings.js';
	import { valuationLines, valuationStapel } from '#lib/holdings/datev-lines.js';
	import { encodeWindows1252 } from '#lib/export/cp1252.js';
	import { cleanDatevSettings } from '#lib/booking/settings.js';
	import { coinsOf, movementsOf } from '#lib/holdings/books.js';
	import { coinNames } from '#lib/holdings/coins.js';
	import { joinCoins, joinedByHand, separateCoins } from '#lib/holdings/coin-actions.js';
	import { fiscalYears, holdingsReport } from '#lib/holdings/report.js';
	import { holdingsList } from '#lib/holdings/list.js';
	import { DAILY_KEY } from '#lib/holdings/daily.js';
	import { foreignCurrencies, foreignList, isForeignBankAccount } from '#lib/holdings/foreign.js';
	import { fxYearEndLines } from '#lib/holdings/foreign-datev.js';
	import { yearEndAccounts } from '#lib/holdings/year-end-accounts.js';
	import { fetchClosingRates } from '#lib/holdings/closing-rates.js';
	import { holdingsCsv } from '#lib/holdings/list-csv.js';
	import { cleanMatchingSettings } from '#lib/matching/classify.js';
	import { saveFile } from '#lib/ui/save-file.js';
	import { startMonth } from '#lib/year/year.svelte.js';
	import { yearLabel } from '#lib/year/year.js';
	import { walletChain } from '#lib/wallets/chains.js';

	/** @type {import('#lib/holdings/settings.js').HoldingsSettings} */
	let settings = $state(holdingsSettings(null));
	/** @type {import('#lib/holdings/settings.js').HoldingsSettings} */
	let draft = $state(holdingsSettings(null));
	let settingsOpen = $state(false);
	/** The stored settings are read: before, the form would show – and save – the defaults. */
	let ready = $state(false);
	/** @type {unknown} the holdings settings as stored, for a method chosen here before (#1224) */
	let stored = null;
	let year = $state(0);
	let date = $state('');
	/** @type {import('#lib/holdings/list.js').HoldingsList | null} */
	let list = $state(null);
	/** @type {'paused' | 'no-bridge' | null} */
	let blocked = $state(null);
	let busy = $state(false);
	/** @type {string | null} */
	let failed = $state(null);
	let run = 0;
	let downloading = $state(false);
	let manualAsset = $state('');
	let manualRate = $state('');
	let manualReason = $state('');

	const books = () => ({
		transactions: $state.snapshot(app.transactions),
		accounts: $state.snapshot(app.accounts),
		classifications: $state.snapshot(app.classifications)
	});

	let foreignIds = $derived(new Set(app.accounts.filter(isForeignBankAccount).map((a) => a.id)));
	let years = $derived(
		fiscalYears(
			[
				...movementsOf({
					transactions: app.transactions,
					accounts: app.accounts,
					classifications: app.classifications
				}),
				// The bank accounts in another currency count as well (#1222).
				...app.transactions
					.filter((tx) => !tx.deleted && foreignIds.has(tx.accountId))
					.map((tx) => ({ day: String(tx.bookedOn ?? '') }))
					.filter((m) => /^\d{4}-\d{2}-\d{2}$/.test(m.day))
			],
			startMonth()
		)
	);
	let timeZones = $derived.by(() => {
		try {
			return /** @type {any} */ (Intl).supportedValuesOf('timeZone');
		} catch {
			return [settings.timeZone];
		}
	});

	/** The latest fiscal year whose balance-sheet date has passed, else the current one. */
	function defaultYear() {
		const today = new Date().toISOString().slice(0, 10);
		return years.find((y) => balanceSheetDate(y, startMonth()) <= today) ?? years[0];
	}

	onMount(async () => {
		// Before anything is waited for: a year or day chosen meanwhile stays.
		year = defaultYear();
		date = balanceSheetDate(year, startMonth());
		const store = currentStore();
		if (store) {
			stored = await getSetting(store.settings, SETTINGS_KEY);
			// The method is the books' (Einstellungen → Buchhaltung, #1224).
			settings = holdingsSettings(stored, app.datevSettings);
		}
		ready = true;
		await compute();
	});

	async function compute() {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
		const mine = ++run;
		busy = true;
		failed = null;
		try {
			const paused = Boolean(app.network.paused);
			const client = paused ? null : await pairedClient();
			const s = $state.snapshot(settings);
			const b = books();
			/** @type {import('#lib/holdings/report.js').FetchRates} */
			const fetchRates = (assets, cutoff, manual) =>
				fetchClosingRates({
					client,
					paused,
					assets,
					cutoff,
					manual,
					pegged: s.pegged,
					books: b
				});
			// Since when accounts exist, as stated by hand on the daily balances.
			const store = currentStore();
			const daily = store ? await getSetting(store.settings, DAILY_KEY) : null;
			const report = await holdingsReport({
				books: b,
				settings: s,
				date,
				fetchRates,
				starts: /** @type {any} */ (daily)?.starts
			});
			const crypto = holdingsList(report);
			const foreign = await foreignList({
				books: b,
				settings: s,
				date,
				fetchRates,
				offset: crypto.lines.length
			});
			if (mine !== run) return;
			list = { ...crypto, foreign };
			blocked = paused ? 'paused' : client ? null : 'no-bridge';
		} catch (error) {
			if (mine === run) failed = error instanceof Error ? error.message : String(error);
		} finally {
			if (mine === run) busy = false;
		}
	}

	async function chooseYear() {
		date = balanceSheetDate(year, startMonth());
		await compute();
	}

	/**
	 * The writes of the settings, one after the other: the last one written is the last one made.
	 * @type {Promise<unknown>}
	 */
	let writing = Promise.resolve();

	/** @param {import('#lib/holdings/settings.js').HoldingsSettings} next */
	async function save(next) {
		const store = currentStore();
		settings = holdingsSettings(next, app.datevSettings ?? { cryptoCostMethod: next.method });
		const value = holdingsToStore($state.snapshot(settings), stored);
		stored = value;
		if (store) {
			writing = writing.catch(() => {}).then(() => setSetting(store.settings, SETTINGS_KEY, value));
			await writing;
		}
		await compute();
	}

	function openSettings() {
		draft = holdingsSettings($state.snapshot(settings), { cryptoCostMethod: settings.method });
		settingsOpen = true;
	}

	async function saveSettings() {
		settingsOpen = false;
		await save($state.snapshot(draft));
	}

	let manualValid = $derived(
		manualAsset !== '' &&
			/^\d+([.,]\d+)?$/.test(manualRate.trim()) &&
			manualReason.trim().length > 0
	);

	/**
	 * The rate as typed, taken at the click: the form is empty again at once, so
	 * what is typed while the books are written and the list computed again is
	 * the next rate, not wiped when this one is done.
	 */
	async function setManual() {
		if (!manualValid) return;
		const manual = { rate: manualRate.trim().replace(',', '.'), reason: manualReason };
		const asset = manualAsset;
		manualRate = '';
		manualReason = '';
		await save(withManualRate($state.snapshot(settings), date, asset, manual));
	}

	/** @param {string} asset */
	async function removeManual(asset) {
		await save(withManualRate($state.snapshot(settings), date, asset, null));
	}

	async function downloadPdf() {
		if (!list) return;
		downloading = true;
		try {
			const { holdingsPdf } = await import('#lib/holdings/list-pdf.js');
			const company = cleanMatchingSettings(app.matchingSettings).companyNames[0] ?? '';
			const { bytes, fileName } = await holdingsPdf($state.snapshot(list), { company });
			saveFile(new Blob([/** @type {BlobPart} */ (bytes)], { type: 'application/pdf' }), fileName);
		} finally {
			downloading = false;
		}
	}

	function downloadCsv() {
		if (!list) return;
		saveFile(
			new Blob([holdingsCsv($state.snapshot(list))], { type: 'text/csv;charset=utf-8' }),
			`Bestandsliste_${list.cutoff.date}.csv`
		);
	}

	/**
	 * The accounts of the lines for the annual accounts, as saved in
	 * Einstellungen → Buchhaltung (#1230): a kind never saved is held back.
	 */
	let yearEndSaved = $derived(
		yearEndAccounts(app.datevSettings, app.holdingsSettings, app.chart).saved
	);
	/** Where they are saved. */
	const yearEndSettings = `${resolve('/einstellungen/[id]', { id: 'buchhaltung' })}#jahresabschluss`;
	/** The DATEV lines of the write-down and write-up (#1221), from the list as shown. */
	let datev = $derived(
		list
			? valuationLines({ list, accounts: yearEndSaved.valuation, realised: yearEndSaved.realised })
			: null
	);

	function downloadDatev() {
		if (!list || !datev?.lines.length) return;
		const { csv, fileName } = valuationStapel({
			number: list.number,
			date: list.cutoff.date,
			lines: $state.snapshot(datev.lines),
			settings: cleanDatevSettings(app.datevSettings),
			created: new Date()
		});
		saveFile(
			new Blob([/** @type {BlobPart} */ (encodeWindows1252(csv))], { type: 'text/csv' }),
			fileName
		);
	}

	/** The list as computed last (typed: TypeScript narrows the `null` it starts with). */
	const current = () => /** @type {import('#lib/holdings/list.js').HoldingsList | null} */ (list);
	let fxLines = $derived(current()?.foreign?.lines ?? []);
	let hasRows = $derived(Boolean((current()?.lines.length ?? 0) || fxLines.length));
	/** The assets a rate can be set by hand for: the crypto assets and the currencies. */
	let manualAssets = $derived([
		...new Set([...(current()?.assets ?? []).map((a) => a.coin), ...fxLines.map((l) => l.currency)])
	]);
	let coins = $derived(
		coinsOf({
			transactions: app.transactions,
			accounts: app.accounts,
			classifications: app.classifications
		})
	);
	/** A coin as the list names it; a rate set for one that is not in it by its contract. @param {string} key */
	const coinName = (key) =>
		current()?.assets.find((a) => a.coin === coins.coin(key).key)?.name ??
		coinNames(coins, [key]).get(coins.coin(key).key) ??
		key;
	let manualHere = $derived(Object.entries(settings.manualRates[date] ?? {}));

	/** Coins a person joined, to be taken apart again. */
	let joined = $derived(
		// Once per coin: until the list is computed again it may still have two that are one by now.
		[...new Set((current()?.assets ?? []).map((a) => coins.coin(a.coin).key))]
			.map((key) => coins.coin(key))
			.filter((c) => joinedByHand(c, app.accounts))
	);
	/** What is asked before the books' figures change: two coins to join, or one to take apart. @type {{ one: string, other: string | null } | null} */
	let asking = $state(null);
	let changing = $state(false);

	async function changeCoins() {
		const store = currentStore();
		const what = asking;
		if (!store || !what || changing) return;
		changing = true;
		try {
			const one = coins.coin(what.one);
			if (what.other === null) await separateCoins(store, one);
			else await joinCoins(store, one, coins.coin(what.other));
			asking = null;
			await refreshNow();
			await compute();
		} catch (error) {
			failed = error instanceof Error ? error.message : String(error);
		} finally {
			changing = false;
		}
	}

	/** The pairs of a symbol's coins that can be joined: an unlisted one with any after it or the listed one. @param {import('#lib/holdings/list.js').SameSymbol} s */
	const pairsOf = (s) =>
		s.coins.flatMap((a, i) =>
			s.coins.slice(i + 1).map((b) => (a.listed ? { one: b, other: a } : { one: a, other: b }))
		);
	let fxDatev = $derived.by(() => {
		const foreign = current()?.foreign;
		const fx = yearEndSaved.fx;
		if (!foreign || !fx) return { lines: [], skipped: [] };
		return fxYearEndLines(foreign, { ...settings.fx, gainAccount: fx.gain, lossAccount: fx.loss });
	});
	let fxCurrencies = $derived(foreignCurrencies(app.accounts));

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
	/** An instant in the books' time zone. @param {string} iso */
	const when = (iso) => {
		const ms = Date.parse(iso);
		if (!Number.isFinite(ms)) return iso;
		return new Intl.DateTimeFormat(intlLocale(), {
			day: '2-digit',
			month: '2-digit',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			timeZone: settings.timeZone
		}).format(ms);
	};
	/** @param {string} source */
	const sourceName = (source) => {
		const key = `bestaende.sources.${source}`;
		const name = t(key);
		return name === key ? source : name;
	};
	/**
	 * How a pool's closing rate came about, a line each.
	 *
	 * @param {NonNullable<import('@le-space/rates/closing-rate').ClosingRate['pool']>} p
	 * @param {string} asset
	 */
	const poolLines = (p, asset) => [
		t('bestaende.pool.where', {
			version: p.version,
			chain: walletChain(p.chain)?.shortName ?? p.chain,
			id: p.id,
			block: p.block
		}),
		t('bestaende.pool.token', { contract: p.contract }),
		t('bestaende.pool.price', {
			price: formatRate(p.price),
			quote: p.quote,
			asset,
			rate: formatRate(p.quoteRate.rate),
			source: [
				sourceName(p.quoteRate.source),
				p.quoteRate.pair,
				when(p.quoteRate.at),
				p.quoteRate.precision === 'day' ? t('bestaende.pool.day') : ''
			]
				.filter(Boolean)
				.join(', ')
		}),
		t('bestaende.pool.held', { blocks: p.compared.join(', '), percent: p.deviation }),
		t('bestaende.pool.depth', { depth: formatRate(p.depth), quote: p.quote })
	];
	/** @param {import('@le-space/rates/closing-rate').ClosingRate} r */
	const rateLabel = (r) =>
		r.basis === 'manual'
			? t('bestaende.basis.manual')
			: `${t(`bestaende.basis.${r.basis}`)} · ${sourceName(r.source)}`;
	/** @param {Record<string, any>} w */
	const warningText = (w) => {
		const key = `bestaende.warning.${w.code}`;
		const text = t(key, {
			asset: w.name ?? w.asset ?? '',
			account: w.label,
			quantity:
				w.units !== undefined && Number.isInteger(w.decimals)
					? qty(String(w.units).replace('-', ''), w.decimals, w.asset)
					: (w.name ?? w.asset ?? '')
		});
		return text === key ? w.code : text;
	};

	const card = 'rounded-lg border border-border bg-surface px-5 py-4 shadow-sm';
	const button =
		'rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-2 hover:text-heading disabled:opacity-50';
	const input = 'rounded-md border border-border bg-surface px-2 py-1 text-sm text-heading';
</script>

<div class="flex flex-wrap items-center justify-between gap-3">
	<h1 class="text-2xl font-bold text-heading">{t('bestaende.title')}</h1>
	<a class="text-sm text-text underline" href={resolve('/zahlungen')}>{t('bestaende.back')}</a>
</div>
<p class="mt-1 text-sm text-faint">{t('bestaende.intro')}</p>

<section class="mt-4 {card}" data-testid="holdings-date">
	<div class="flex flex-wrap items-end gap-4">
		<label class="text-sm text-faint">
			{t('bestaende.year')}
			<select
				class="mt-1 block {input}"
				bind:value={year}
				onchange={chooseYear}
				data-testid="holdings-year"
			>
				{#each years as y (y)}<option value={y}>{yearLabel(y, startMonth())}</option>{/each}
			</select>
		</label>
		<label class="text-sm text-faint">
			{t('bestaende.date')}
			<input
				type="date"
				class="mt-1 block {input}"
				bind:value={date}
				onchange={compute}
				data-testid="holdings-date-input"
			/>
		</label>
		<button
			type="button"
			class={button}
			onclick={compute}
			disabled={busy}
			data-testid="holdings-compute"
			>{busy ? t('bestaende.computing') : t('bestaende.compute')}</button
		>
		<button
			type="button"
			class={button}
			onclick={openSettings}
			disabled={!ready}
			data-testid="holdings-settings-open">{t('bestaende.settings.open')}</button
		>
	</div>
	{#if list}
		<p class="mt-3 text-sm text-text" data-testid="holdings-cutoff">
			{t('bestaende.cutoff', {
				local: when(list.cutoff.instant),
				zone: list.cutoff.timeZone,
				utc: list.cutoff.instant
			})}
		</p>
		<div class="mt-3 flex flex-wrap gap-2">
			<button
				type="button"
				class={button}
				onclick={downloadPdf}
				disabled={downloading || busy || !hasRows}
				data-testid="holdings-pdf">{t('bestaende.download.pdf')}</button
			>
			<button
				type="button"
				class={button}
				onclick={downloadCsv}
				disabled={busy || !hasRows}
				data-testid="holdings-csv">{t('bestaende.download.csv')}</button
			>
			<button
				type="button"
				class={button}
				onclick={downloadDatev}
				disabled={busy || !datev?.lines.length}
				data-testid="holdings-datev">{t('bestaende.download.datev')}</button
			>
		</div>
		{#if datev && !busy}
			<p class="mt-1 text-xs text-faint" data-testid="holdings-datev-state">
				{#if datev.blocked.length}
					{t('bestaende.datev.blockedIntro')}
					{datev.blocked
						.map((b) =>
							t(`bestaende.datev.blocked.${b}`, { accounts: datev?.noLedger.join(', ') ?? '' })
						)
						.join(' ')}
					{#if datev.blocked.includes('no-accounts')}
						<a class="underline" href={yearEndSettings} data-testid="holdings-accounts-link"
							>{t('yearEndAccounts.link')}</a
						>
					{/if}
				{:else if datev.lines.length}
					{t('bestaende.datev.ready', {
						count: datev.lines.length,
						number: list.number,
						writeDown: yearEndSaved.valuation?.writeDown ?? '',
						writeUp: yearEndSaved.valuation?.writeUp ?? ''
					})}
				{:else}
					{t('bestaende.datev.nothing')}
				{/if}
			</p>
		{/if}
		<p class="mt-1 text-sm text-text" data-testid="holdings-method">
			{t('bestaende.methodLine', {
				method: t(`bestaende.method.${list.method}`),
				number: list.number
			})}
		</p>
	{/if}
</section>

{#if settingsOpen}
	<section class="mt-4 {card}" data-testid="holdings-settings">
		<h2 class="text-sm font-semibold text-heading">{t('bestaende.settings.title')}</h2>
		<p class="mt-1 text-xs text-faint">{t('bestaende.settings.intro')}</p>
		<div class="mt-3 grid gap-3 sm:grid-cols-2">
			<p class="text-sm text-faint" data-testid="holdings-method-setting">
				{t('bestaende.settings.method')}
				<span class="mt-1 block text-text">{t(`bestaende.method.${draft.method}`)}</span>
				<!-- The method is a setting of the books since #1224: one place for the
				     Bestandsliste, the yearly statement and the export. -->
				<a class="text-xs underline" href={resolve('/einstellungen/[id]', { id: 'buchhaltung' })}
					>{t('bestaende.settings.methodWhere')}</a
				>
			</p>
			<label class="text-sm text-faint">
				{t('bestaende.settings.scope')}
				<select
					class="mt-1 block {input}"
					bind:value={draft.scope}
					data-testid="holdings-scope-select"
				>
					<option value="asset">{t('bestaende.scope.asset')}</option>
					<option value="wallet">{t('bestaende.scope.wallet')}</option>
				</select>
			</label>
			<label class="text-sm text-faint">
				{t('bestaende.settings.timeZone')}
				<select
					class="mt-1 block {input}"
					bind:value={draft.timeZone}
					data-testid="holdings-zone-select"
				>
					{#each timeZones as z (z)}<option value={z}>{z}</option>{/each}
				</select>
			</label>
			<label class="text-sm text-faint">
				{t('bestaende.settings.cutoffTime')}
				<input
					type="time"
					step="1"
					class="mt-1 block {input}"
					bind:value={draft.cutoffTime}
					data-testid="holdings-time-input"
				/>
			</label>
			<label class="text-sm text-faint">
				{t('bestaende.settings.pegged')}
				<input
					type="text"
					class="mt-1 block {input}"
					value={draft.pegged.join(', ')}
					oninput={(e) =>
						(draft.pegged = e.currentTarget.value
							.split(',')
							.map((s) => s.trim().toUpperCase())
							.filter(Boolean))}
					data-testid="holdings-pegged-input"
				/>
			</label>
		</div>
		<p class="mt-2 text-xs text-faint">{t('bestaende.settings.zoneNote')}</p>
		<!-- The accounts of the DATEV lines are saved in Einstellungen → Buchhaltung (#1230). -->
		<p class="mt-3 text-xs text-faint" data-testid="holdings-accounts-where">
			{t('bestaende.settings.accountsWhere')}
			<a class="underline" href={yearEndSettings} data-testid="holdings-accounts-settings-link"
				>{t('yearEndAccounts.link')}</a
			>
		</p>
		{#if fxCurrencies.length}
			<h3 class="mt-4 text-sm font-semibold text-heading">{t('bestaende.settings.fx.title')}</h3>
			<div class="mt-2 grid gap-3 sm:grid-cols-3">
				<label class="text-sm text-faint">
					{t('bestaende.settings.fx.difference')}
					<select
						class="mt-1 block {input}"
						bind:value={draft.fx.difference}
						data-testid="holdings-fx-difference-select"
					>
						<option value="show">{t('bestaende.settings.fx.show')}</option>
						<option value="datev">{t('bestaende.settings.fx.datev')}</option>
					</select>
				</label>
			</div>
		{/if}
		<div class="mt-3 flex gap-2">
			<button
				type="button"
				class={button}
				onclick={saveSettings}
				data-testid="holdings-settings-save">{t('bestaende.settings.save')}</button
			>
			<button type="button" class={button} onclick={() => (settingsOpen = false)}
				>{t('bestaende.settings.cancel')}</button
			>
		</div>
	</section>
{/if}

{#if blocked}
	<p
		class="mt-4 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-heading"
		data-testid="holdings-blocked"
	>
		{t(`bestaende.blocked.${blocked}`)}
	</p>
{/if}
{#if failed}
	<p class="mt-4 text-sm text-danger" data-testid="holdings-failed">
		{t('bestaende.failed', { error: failed })}
	</p>
{/if}

{#if list}
	{#if list.differences.length || list.missingRates.length || list.warnings.length || list.absent.length || Object.keys(list.rateErrors).length}
		<section class="mt-4 {card}" data-testid="holdings-warnings">
			<h2 class="text-sm font-semibold text-heading">{t('bestaende.warnings')}</h2>
			<ul class="mt-2 list-disc space-y-1 pl-5 text-sm text-text">
				{#each list.differences as d (d.account + d.asset + d.at)}
					{@const line = list.lines.find((l) => l.accountId === d.account && l.asset === d.asset)}
					<li data-testid="holdings-difference">
						{t('bestaende.difference', {
							account: line?.account ?? d.account,
							difference: qty(d.difference, d.decimals ?? line?.decimals ?? 0, d.asset),
							source: sourceName(d.source),
							at: when(d.at)
						})}
					</li>
				{/each}
				{#each list.missingRates as m (m.asset)}
					<li data-testid="holdings-missing-rate">
						{t('bestaende.missingRate', { asset: m.name, error: m.error })}
					</li>
				{/each}
				{#each Object.entries(list.rateErrors) as [key, error] (key)}
					<li>{t('bestaende.missingEarlierRate', { what: key, error })}</li>
				{/each}
				{#each list.warnings as w, i (i)}
					<li data-testid="holdings-warning" data-code={w.code}>
						{warningText(w)}
						{#if w.code === 'invalid' && w.id}
							<a class="underline" href={`${resolve('/zahlungen')}?tx=${encodeURIComponent(w.id)}`}
								>{t('bestaende.warning.open')}</a
							>
						{/if}
					</li>
				{/each}
				{#each list.absent as a (a.account + a.asset)}
					<li data-testid="holdings-absent" data-reason={a.reason}>
						{t(`bestaende.absent.${a.reason}`, {
							account: a.label,
							first: a.first ? dayText(a.first) : '',
							start: a.start ? dayText(a.start) : '',
							source: a.startSource ? t(`tagessalden.startSources.${a.startSource}`) : ''
						})}
						<a class="underline" href={resolve('/tagessalden')}>{t('bestaende.absent.where')}</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if list.sameSymbol.length || joined.length}
		<section class="mt-4 {card} text-sm text-text" data-testid="holdings-same-symbol">
			{#each list.sameSymbol as s (s.symbol)}
				<h2 class="text-sm font-semibold text-heading">
					{t('bestaende.sameSymbol.title', { symbol: s.symbol })}
				</h2>
				<p class="mt-1 text-xs text-faint">{t('bestaende.sameSymbol.intro')}</p>
				<ul class="mt-2 list-disc space-y-1 pl-5">
					{#each s.coins as c (c.coin)}
						<li class="wrap-anywhere">{c.name}: {c.accounts.join(', ')}</li>
					{/each}
				</ul>
				<div class="mt-2 mb-3 flex flex-wrap gap-2">
					{#each pairsOf(s) as p (p.one.coin + p.other.coin)}
						<button
							type="button"
							class="{button} wrap-anywhere"
							disabled={changing}
							onclick={() => (asking = { one: p.one.coin, other: p.other.coin })}
							data-testid="holdings-join"
							>{t('bestaende.sameSymbol.join', { one: p.one.name, other: p.other.name })}</button
						>
					{/each}
				</div>
			{/each}
			{#each joined as c (c.key)}
				<p class="mt-1 flex flex-wrap items-center gap-2" data-testid="holdings-joined">
					<span class="wrap-anywhere"
						>{t('bestaende.sameSymbol.joined', {
							symbol: c.symbol,
							tokens: [...(c.listed ? [c.symbol] : []), ...c.tokens.map((x) => x.label)].join(', ')
						})}</span
					>
					<button
						type="button"
						class="text-xs underline"
						disabled={changing}
						onclick={() => (asking = { one: c.key, other: null })}
						data-testid="holdings-separate">{t('bestaende.sameSymbol.separate')}</button
					>
				</p>
			{/each}
			{#if asking}
				<div
					class="mt-3 rounded-md border border-warning/40 bg-warning/10 px-3 py-2"
					data-testid="holdings-coins-confirm"
				>
					<p class="wrap-anywhere">
						{asking.other === null
							? t('bestaende.sameSymbol.separateConfirm')
							: t('bestaende.sameSymbol.confirm', {
									one: coinName(asking.one),
									other: coinName(asking.other)
								})}
					</p>
					<div class="mt-2 flex gap-2">
						<button
							type="button"
							class={button}
							disabled={changing}
							onclick={changeCoins}
							data-testid="holdings-coins-yes"
							>{asking.other === null
								? t('bestaende.sameSymbol.separate')
								: t('bestaende.sameSymbol.yes')}</button
						>
						<button type="button" class={button} disabled={changing} onclick={() => (asking = null)}
							>{t('bestaende.sameSymbol.cancel')}</button
						>
					</div>
				</div>
			{/if}
		</section>
	{/if}

	<section class="mt-4 {card} overflow-x-auto" data-testid="holdings-table">
		{#if !list.lines.length}
			<p class="text-sm text-faint" data-testid="holdings-empty">{t('bestaende.empty')}</p>
		{:else}
			<table class="w-full text-sm">
				<thead>
					<tr class="border-b border-border text-left text-xs text-faint">
						<th class="py-1 pr-3">{t('bestaende.col.account')}</th>
						<th class="py-1 pr-3 text-right">{t('bestaende.col.quantity')}</th>
						<th class="py-1 pr-3 text-right">{t('bestaende.col.rate')}</th>
						<th class="py-1 pr-3 text-right">{t('bestaende.col.market')}</th>
						<th class="py-1 pr-3 text-right">{t('bestaende.col.cost')}</th>
						<th class="py-1 pr-3 text-right">{t('bestaende.col.value')}</th>
						<th class="py-1 pr-3 text-right">{t('bestaende.col.change')}</th>
						<th class="py-1 text-right">{t('bestaende.col.check')}</th>
					</tr>
				</thead>
				<tbody>
					{#each list.lines as l (l.accountId + l.asset)}
						<tr class="border-b border-border align-top" data-testid="holdings-row">
							<td class="py-1.5 pr-3 text-heading">
								{l.account}
								{#if l.ledger}<span class="block text-xs text-faint">{l.ledger}</span>{/if}
								{#if l.name !== l.asset}<span
										class="block text-xs wrap-anywhere text-faint"
										data-testid="holdings-token">{l.name}</span
									>{/if}
							</td>
							<td class="py-1.5 pr-3 text-right tabular-nums" data-testid="holdings-quantity"
								>{qty(l.units, l.decimals, l.asset)}</td
							>
							<td class="py-1.5 pr-3 text-right tabular-nums">
								{#if l.rate}
									<span data-testid="holdings-rate">{formatRate(l.rate.rate)}</span>
									<span class="block text-xs text-faint" data-testid="holdings-rate-source">
										{rateLabel(l.rate)} · {when(l.rate.at)}
									</span>
									{#if l.rate.reason}<span class="block text-xs text-faint">{l.rate.reason}</span
										>{/if}
									{#if l.rate.pool}
										<!-- A pool's price: all it takes to compute it again. -->
										<details class="text-xs text-faint" data-testid="holdings-rate-pool">
											<summary class="cursor-pointer">{t('bestaende.pool.title')}</summary>
											{#each poolLines(l.rate.pool, l.asset) as text (text)}
												<span class="block max-w-64 wrap-anywhere">{text}</span>
											{/each}
										</details>
									{/if}
								{:else}—{/if}
							</td>
							<td class="py-1.5 pr-3 text-right tabular-nums">{money(l.market)}</td>
							<td class="py-1.5 pr-3 text-right tabular-nums">
								<span data-testid="holdings-cost">{money(l.cost)}</span>
								<span class="block text-xs text-faint">
									{t(`bestaende.methodShort.${list.method === 'fifo' ? 'average' : 'fifo'}`)}
									{money(list.method === 'fifo' ? l.costAverage : l.costFifo)}
								</span>
							</td>
							<td
								class="py-1.5 pr-3 text-right font-semibold text-heading tabular-nums"
								data-testid="holdings-value">{money(l.value)}</td
							>
							<td class="py-1.5 pr-3 text-right tabular-nums" data-testid="holdings-change">
								{#if l.change === null}—{:else if l.change < 0}
									{t('bestaende.writeDown', { amount: money(-l.change) })}
								{:else if l.change > 0}
									{t('bestaende.writeUp', { amount: money(l.change) })}
								{:else}{money(0)}{/if}
							</td>
							<td class="py-1.5 text-right text-xs" data-testid="holdings-check">
								{#if !l.check}<span class="text-faint">{t('bestaende.check.none')}</span>
								{:else if l.check.ok}<span class="text-success">{t('bestaende.check.ok')}</span>
								{:else}<span class="text-danger">{t('bestaende.check.off')}</span>{/if}
							</td>
						</tr>
					{/each}
				</tbody>
				<tfoot>
					{#each list.assets as a (a.coin)}
						<tr class="text-xs text-text" data-testid="holdings-asset-total">
							<td class="py-1 pr-3">{t('bestaende.assetTotal', { asset: a.name })}</td>
							<td class="py-1 pr-3 text-right tabular-nums">{qty(a.units, a.decimals, a.asset)}</td>
							<td></td>
							<td class="py-1 pr-3 text-right tabular-nums"
								>{money(a.complete ? a.market : null)}</td
							>
							<td class="py-1 pr-3 text-right tabular-nums">{money(a.cost)}</td>
							<td class="py-1 pr-3 text-right tabular-nums">{money(a.complete ? a.value : null)}</td
							>
							<td class="py-1 pr-3 text-right tabular-nums">
								{#if a.writeDownNow}{t('bestaende.writeDown', {
										amount: money(a.writeDownNow)
									})}{/if}
								{#if a.writeUp}{t('bestaende.writeUp', { amount: money(a.writeUp) })}{/if}
							</td>
							<td></td>
						</tr>
					{/each}
					<tr
						class="border-t border-border font-semibold text-heading"
						data-testid="holdings-total"
					>
						<td class="py-1.5 pr-3">{t('bestaende.total')}</td>
						<td></td>
						<td></td>
						<td class="py-1.5 pr-3 text-right tabular-nums"
							>{money(list.total.complete ? list.total.market : null)}</td
						>
						<td class="py-1.5 pr-3 text-right tabular-nums">{money(list.total.cost)}</td>
						<td class="py-1.5 pr-3 text-right tabular-nums" data-testid="holdings-total-value"
							>{money(list.total.complete ? list.total.value : null)}</td
						>
						<td class="py-1.5 pr-3 text-right tabular-nums">
							{#if list.total.writeDownNow}<span
									class="block"
									data-testid="holdings-total-write-down"
									>{t('bestaende.writeDown', { amount: money(list.total.writeDownNow) })}</span
								>{/if}
							{#if list.total.writeUp}<span class="block" data-testid="holdings-total-write-up"
									>{t('bestaende.writeUp', { amount: money(list.total.writeUp) })}</span
								>{/if}
						</td>
						<td></td>
					</tr>
				</tfoot>
			</table>
			<p class="mt-3 text-xs text-faint" data-testid="holdings-both-methods">
				{t('bestaende.bothMethods', {
					average: money(list.byMethod.average.complete ? list.byMethod.average.value : null),
					fifo: money(list.byMethod.fifo.complete ? list.byMethod.fifo.value : null)
				})}
			</p>
			{#if list.realised.count}
				<!-- The realised results of the year's disposals (#1224), as the export books them. -->
				<p class="mt-1 text-xs text-faint" data-testid="holdings-realised">
					{t('bestaende.realised', {
						count: list.realised.count,
						sum: money(list.realised.sum),
						method: t(`bestaende.method.${list.method}`)
					})}
					{#if list.realised.unknown}
						{t('bestaende.realisedUnknown', { count: list.realised.unknown })}
					{/if}
				</p>
			{/if}
			{#if list.released}
				<!-- Write-downs of the date before on what went out since (#1232). -->
				<p class="mt-1 text-xs text-faint" data-testid="holdings-released">
					{t('bestaende.released', { sum: money(list.released) })}
				</p>
			{/if}
			{#if list.moves.length}
				<!-- Write-downs of the date before that went with transferred units to another ledger account (#1234). -->
				<p class="mt-1 text-xs text-faint" data-testid="holdings-moved">
					{t('bestaende.moved', { sum: money(list.moves.reduce((s, x) => s + x.cents, 0)) })}
				</p>
			{/if}
			{#if list.earlier.length}
				<p class="mt-1 text-xs text-faint">
					{t('bestaende.earlier', { dates: list.earlier.join(', ') })}
				</p>
			{/if}
		{/if}
	</section>

	{#if fxLines.length && list.foreign}
		{@const fx = list.foreign}
		<section class="mt-4 {card} overflow-x-auto" data-testid="holdings-fx">
			<h2 class="text-sm font-semibold text-heading">{t('bestaende.fx.title')}</h2>
			<p class="mt-1 text-xs text-faint">{t('bestaende.fx.intro')}</p>
			<table class="mt-3 w-full text-sm">
				<thead>
					<tr class="border-b border-border text-left text-xs text-faint">
						<th class="py-1 pr-3">{t('bestaende.col.account')}</th>
						<th class="py-1 pr-3 text-right">{t('bestaende.fx.col.balance')}</th>
						<th class="py-1 pr-3 text-right">{t('bestaende.col.rate')}</th>
						<th class="py-1 pr-3 text-right">{t('bestaende.fx.col.value')}</th>
						<th class="py-1 pr-3 text-right">{t('bestaende.fx.col.book')}</th>
						<th class="py-1 pr-3 text-right">{t('bestaende.fx.col.difference')}</th>
						<th class="py-1 pr-3 text-right">{t('bestaende.fx.col.change')}</th>
						<th class="py-1 text-right">{t('bestaende.col.check')}</th>
					</tr>
				</thead>
				<tbody>
					{#each fxLines as l (l.accountId)}
						<tr class="border-b border-border align-top" data-testid="holdings-fx-row">
							<td class="py-1.5 pr-3 text-heading">
								<span class="text-xs text-faint">{l.position}.</span>
								{l.account}
								{#if l.ledger}<span class="block text-xs text-faint">{l.ledger}</span>{/if}
							</td>
							<td class="py-1.5 pr-3 text-right tabular-nums" data-testid="holdings-fx-balance"
								>{l.decimals === 2
									? formatMoney(Number(l.units), l.currency)
									: qty(l.units, l.decimals, l.currency)}</td
							>
							<td class="py-1.5 pr-3 text-right tabular-nums">
								{#if l.rate}
									<span data-testid="holdings-fx-rate">{formatRate(l.rate.rate)}</span>
									<span class="block text-xs text-faint" data-testid="holdings-fx-rate-source">
										{l.rate.basis === 'reference'
											? t('bestaende.fx.reference', {
													source: sourceName(l.rate.source),
													day: l.rate.fxDay ?? l.rate.at
												})
											: rateLabel(l.rate)}
										{#if l.rate.fxDay && l.rate.fxDay < fx.cutoff.date}
											· {t('bestaende.fx.earlierDay')}{/if}
									</span>
									{#if l.rate.reason}<span class="block text-xs text-faint">{l.rate.reason}</span
										>{/if}
								{:else}
									<span class="text-xs text-faint">{l.missing ?? '—'}</span>
								{/if}
							</td>
							<td
								class="py-1.5 pr-3 text-right font-semibold text-heading tabular-nums"
								data-testid="holdings-fx-value">{money(l.value)}</td
							>
							<td class="py-1.5 pr-3 text-right tabular-nums" data-testid="holdings-fx-book">
								{money(l.bookCents)}
								{#if l.incomplete}<span class="block text-xs text-warning"
										>{t('bestaende.fx.incomplete')}</span
									>{/if}
							</td>
							<td class="py-1.5 pr-3 text-right tabular-nums" data-testid="holdings-fx-difference">
								{#if l.difference === null}—{:else if l.difference > 0}
									{t('bestaende.fx.gain', { amount: money(l.difference) })}
								{:else if l.difference < 0}
									{t('bestaende.fx.loss', { amount: money(-l.difference) })}
								{:else}{money(0)}{/if}
							</td>
							<td class="py-1.5 pr-3 text-right tabular-nums" data-testid="holdings-fx-change"
								>{money(l.change)}</td
							>
							<td class="py-1.5 text-right text-xs" data-testid="holdings-fx-check">
								{#if !l.check}<span class="text-faint">{t('bestaende.check.none')}</span>
								{:else if l.check.ok}<span class="text-success">{t('bestaende.check.ok')}</span>
								{:else}<span
										class="text-danger"
										title={t('bestaende.fx.checkOff', {
											reported: qty(l.check.reported, l.decimals, l.currency),
											booked: qty(l.check.booked, l.decimals, l.currency)
										})}>{t('bestaende.check.off')}</span
									>{/if}
							</td>
						</tr>
					{/each}
				</tbody>
				<tfoot>
					<tr class="font-semibold text-heading" data-testid="holdings-fx-total">
						<td class="py-1.5 pr-3">{t('bestaende.total')}</td>
						<td></td>
						<td></td>
						<td class="py-1.5 pr-3 text-right tabular-nums">{money(fx.total.value)}</td>
						<td class="py-1.5 pr-3 text-right tabular-nums">{money(fx.total.bookCents)}</td>
						<td class="py-1.5 pr-3 text-right tabular-nums">{money(fx.total.difference)}</td>
						<td class="py-1.5 pr-3 text-right tabular-nums"
							>{money(fx.total.complete ? fx.total.change : null)}</td
						>
						<td></td>
					</tr>
				</tfoot>
			</table>
			<p class="mt-3 text-xs text-faint">
				{t('bestaende.fx.changeNote', { date: fx.previousDate })}
			</p>
			<p class="mt-1 text-xs text-text" data-testid="holdings-fx-mode">
				{settings.fx.difference !== 'datev'
					? t('bestaende.fx.mode.show')
					: yearEndSaved.fx
						? t('bestaende.fx.mode.datev', { count: fxDatev.lines.length })
						: t('bestaende.fx.mode.held')}
				{#if settings.fx.difference === 'datev' && !yearEndSaved.fx}
					<a class="underline" href={yearEndSettings} data-testid="holdings-fx-accounts-link"
						>{t('yearEndAccounts.link')}</a
					>
				{/if}
			</p>
			{#if fxDatev.skipped.length}
				<ul class="mt-1 list-disc pl-5 text-xs text-warning" data-testid="holdings-fx-skipped">
					{#each fxDatev.skipped as k (k.position)}
						<li>{t(`bestaende.fx.skipped.${k.reason}`, { position: k.position })}</li>
					{/each}
				</ul>
			{/if}
			<p class="mt-1 text-xs text-faint">{t('bestaende.fx.adviser')}</p>
		</section>
	{/if}

	{#if hasRows}
		<section class="mt-4 {card}" data-testid="holdings-manual">
			<h2 class="text-sm font-semibold text-heading">{t('bestaende.manual.title')}</h2>
			<p class="mt-1 text-xs text-faint">{t('bestaende.manual.intro')}</p>
			{#if manualHere.length}
				<ul class="mt-2 space-y-1 text-sm">
					{#each manualHere as [asset, m] (asset)}
						<li class="flex flex-wrap items-center gap-2" data-testid="holdings-manual-rate">
							<span class="text-heading">{coinName(asset)}: {formatRate(m.rate)}</span>
							<span class="text-faint">{m.reason}</span>
							<button
								type="button"
								class="text-xs text-text underline"
								onclick={() => removeManual(asset)}>{t('bestaende.manual.remove')}</button
							>
						</li>
					{/each}
				</ul>
			{/if}
			<div class="mt-3 flex flex-wrap items-end gap-2">
				<label class="text-sm text-faint">
					{t('bestaende.manual.asset')}
					<select
						class="mt-1 block {input}"
						bind:value={manualAsset}
						data-testid="holdings-manual-asset"
					>
						<option value=""></option>
						{#each manualAssets as a (a)}<option value={a}>{coinName(a)}</option>{/each}
					</select>
				</label>
				<label class="text-sm text-faint">
					{t('bestaende.manual.rate')}
					<input
						type="text"
						inputmode="decimal"
						class="mt-1 block w-28 {input}"
						bind:value={manualRate}
						data-testid="holdings-manual-rate-input"
					/>
				</label>
				<label class="min-w-48 flex-1 text-sm text-faint">
					{t('bestaende.manual.reason')}
					<input
						type="text"
						maxlength="500"
						class="mt-1 block w-full {input}"
						bind:value={manualReason}
						data-testid="holdings-manual-reason"
					/>
				</label>
				<button
					type="button"
					class={button}
					disabled={!manualValid}
					onclick={setManual}
					data-testid="holdings-manual-save">{t('bestaende.manual.save')}</button
				>
			</div>
		</section>
	{/if}

	<p class="mt-4 text-xs text-faint" data-testid="holdings-adviser">{t('bestaende.adviser')}</p>
{/if}
