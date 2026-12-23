<script>
	// The free backups (#1198), beside the one on Aleph: "Backup herunterladen",
	// "Automatisch in einen Ordner sichern" (Chromium on a computer) and "Aus
	// Datei wiederherstellen". What runs lives in local/run.svelte.js; the card
	// shows it and takes the clicks the browser wants for its dialogs.
	import { onMount } from 'svelte';
	import { intlLocale, t } from '#lib/i18n/index.js';
	import { btn, card } from '#lib/ui/styles.js';
	import { app, currentStore, readOnly } from '#lib/session.svelte.js';
	import { sizeText } from './run.svelte.js';
	import { loadBackups } from './history.js';
	import { allLocalRecords } from './local/chain.js';
	import { lastBackupAt } from './local/reminder.js';
	import {
		CHAIN_MAX_DAYS,
		FOLDER_EVERY_MS,
		allowFolder,
		chooseFolder,
		downloadBackup,
		dropReady,
		fileRestore,
		folderBackupNow,
		loadLocalBackup,
		localBackup,
		restoreFromFiles,
		saveReady,
		setLocalOptions,
		stopFolder
	} from './local/run.svelte.js';
	import { restoreRun } from './restore-flow.svelte.js';

	/** No backup of any kind yet: the card says so. */
	let never = $state(false);

	async function refresh() {
		await loadLocalBackup();
		const store = currentStore();
		if (!store) return;
		never =
			lastBackupAt({
				aleph: await loadBackups(store.settings),
				local: await allLocalRecords(store.settings)
			}) === null;
	}
	onMount(() => {
		refresh().catch((e) => console.warn('local backup:', e));
	});
	$effect(() => {
		if (localBackup.made) never = false;
	});

	const reader = $derived(app.status === 'ready' && readOnly());
	const busy = $derived(Boolean(localBackup.busy) || Boolean(fileRestore.phase));
	const minutes = Math.round(FOLDER_EVERY_MS / 60_000);

	let now = $state(Date.now());
	$effect(() => {
		const tick = setInterval(() => (now = Date.now()), 15_000);
		return () => clearInterval(tick);
	});
	const nextIn = $derived(
		localBackup.folder.at ? Math.max(1, Math.ceil((localBackup.folder.at - now) / 60_000)) : 0
	);

	/** @param {string} iso */
	const when = (iso) =>
		new Intl.DateTimeFormat(intlLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(
			new Date(iso)
		);
	const megabytes = (/** @type {number} */ n) => String(Math.round(n / 1e6));

	/** @type {HTMLInputElement | undefined} */
	let picker = $state();
	/** @param {Event} e */
	function picked(e) {
		const input = /** @type {HTMLInputElement} */ (e.currentTarget);
		const files = [...(input.files ?? [])];
		input.value = '';
		if (files.length) restoreFromFiles(files);
	}

	/** @param {Event} e @param {'keep' | 'remindDays'} field @param {number} min */
	function option(e, field, min) {
		const n = Math.floor(Number(/** @type {HTMLInputElement} */ (e.currentTarget).value));
		if (Number.isFinite(n) && n >= min) setLocalOptions({ [field]: n });
	}
</script>

<section class={card} aria-labelledby="local-backup-h" data-testid="local-backup-card">
	<h2 id="local-backup-h" class="text-lg font-semibold text-heading">{t('localBackup.title')}</h2>
	<p class="mt-2 text-sm text-text">{t('localBackup.intro')}</p>
	<p class="mt-1 text-sm text-text" data-testid="local-backup-passkey">
		{t('localBackup.passkey')}
	</p>
	{#if never}
		<p class="text-warn mt-2 text-sm" role="status" data-testid="local-backup-never">
			{t('localBackup.never')}
		</p>
	{/if}

	{#if reader}
		<p class="mt-3 text-sm text-faint" data-testid="local-backup-reader">
			{t('localBackup.reader')}
		</p>
	{:else}
		<!-- Download -->
		<div class="mt-4 flex flex-wrap items-center gap-3">
			<button
				type="button"
				class={btn.primary}
				onclick={() => downloadBackup()}
				disabled={busy || Boolean(localBackup.ready)}
				data-testid="local-backup-download">{t('localBackup.download')}</button
			>
			{#if localBackup.lastDownload}
				<button
					type="button"
					class={btn.link}
					onclick={() => downloadBackup({ full: true })}
					disabled={busy || Boolean(localBackup.ready)}
					data-testid="local-backup-download-full">{t('localBackup.downloadFull')}</button
				>
			{/if}
		</div>
		<p class="mt-1 text-xs text-faint">{t('localBackup.downloadHint')}</p>
		{#if localBackup.busy}
			<p class="mt-2 text-sm text-text" role="status" data-testid="local-backup-busy">
				{localBackup.busy === 'folder'
					? t('localBackup.folder.writing')
					: t('localBackup.building')}
			</p>
		{/if}
		{#if localBackup.ready}
			<div class="mt-2 flex flex-wrap items-center gap-3 text-sm" data-testid="local-backup-ready">
				<span class="text-text"
					>{t('localBackup.saveHint', {
						name: localBackup.ready.name,
						size: sizeText(localBackup.ready.size)
					})}</span
				>
				<button
					type="button"
					class={btn.primary}
					onclick={() => saveReady()}
					data-testid="local-backup-save">{t('localBackup.save')}</button
				>
				<button type="button" class={btn.link} onclick={() => dropReady()}
					>{t('localBackup.discard')}</button
				>
			</div>
		{/if}
		{#if localBackup.nothingNew}
			<p class="mt-2 text-sm text-text" role="status" data-testid="local-backup-nothing-new">
				{t('localBackup.nothingNew')}
			</p>
		{/if}
		{#if localBackup.made}
			<p class="mt-2 text-sm text-text" role="status" data-testid="local-backup-made">
				{t('localBackup.made', {
					name: localBackup.made.name,
					size: sizeText(localBackup.made.size)
				})}
			</p>
		{/if}
		{#if localBackup.lastDownload}
			<p class="mt-1 text-xs text-faint" data-testid="local-backup-last-download">
				{t('localBackup.lastDownload', {
					when: when(localBackup.lastDownload.at),
					name: localBackup.lastDownload.name
				})}
			</p>
		{/if}

		<!-- Folder -->
		<h3 class="mt-5 text-sm font-semibold text-heading">{t('localBackup.folder.title')}</h3>
		{#if !localBackup.folder.supported}
			<p class="mt-1 text-sm text-faint" data-testid="local-backup-folder-unsupported">
				{t('localBackup.folder.unsupported')}
			</p>
		{:else}
			<p class="mt-1 text-xs text-faint">{t('localBackup.folder.hint', { minutes })}</p>
			<div
				class="mt-2 text-sm"
				data-testid="local-backup-folder"
				data-permission={localBackup.folder.permission}
			>
				{#if !localBackup.folder.name}
					<button
						type="button"
						class={btn.secondary}
						onclick={() => chooseFolder()}
						disabled={busy}
						data-testid="local-backup-folder-choose">{t('localBackup.folder.choose')}</button
					>
				{:else}
					<p class="text-heading" data-testid="local-backup-folder-name">
						{t('localBackup.folder.name', { name: localBackup.folder.name })}
					</p>
					{#if localBackup.folder.permission === 'prompt'}
						<!-- One clear button: the browser asks only from a click. -->
						<button
							type="button"
							class="{btn.primary} mt-2"
							onclick={() => allowFolder()}
							disabled={busy}
							data-testid="local-backup-folder-allow">{t('localBackup.folder.allow')}</button
						>
						<p class="mt-1 text-xs text-faint">{t('localBackup.folder.allowHint')}</p>
					{:else if localBackup.folder.permission === 'denied'}
						<p class="text-warn mt-1" data-testid="local-backup-folder-denied">
							{t('localBackup.folder.denied')}
						</p>
					{/if}
					<p class="mt-1 text-text" data-testid="local-backup-folder-last">
						{localBackup.folder.last
							? t('localBackup.folder.last', {
									when: when(localBackup.folder.last.at),
									name: localBackup.folder.last.name
								})
							: t('localBackup.folder.none')}
					</p>
					{#if nextIn}
						<p class="mt-1 text-xs text-faint" data-testid="local-backup-folder-next">
							{t('localBackup.folder.next', { minutes: nextIn })}
						</p>
					{/if}
					<div class="mt-2 flex flex-wrap items-center gap-3">
						{#if localBackup.folder.permission === 'granted'}
							<button
								type="button"
								class={btn.secondary}
								onclick={() => folderBackupNow()}
								disabled={busy}
								data-testid="local-backup-folder-now">{t('localBackup.folder.now')}</button
							>
						{/if}
						<button
							type="button"
							class={btn.link}
							onclick={() => chooseFolder()}
							disabled={busy}
							data-testid="local-backup-folder-change">{t('localBackup.folder.change')}</button
						>
						<button
							type="button"
							class={btn.link}
							onclick={() => stopFolder()}
							disabled={busy}
							title={t('localBackup.folder.stopHint')}
							data-testid="local-backup-folder-stop">{t('localBackup.folder.stop')}</button
						>
					</div>
					<label class="mt-3 flex flex-wrap items-center gap-2 text-text">
						{t('localBackup.folder.keep')}
						<input
							type="number"
							min="1"
							max="50"
							class="w-20 rounded-md border border-border bg-surface px-2 py-1 text-heading"
							value={localBackup.options.keep}
							onchange={(e) => option(e, 'keep', 1)}
							data-testid="local-backup-keep"
						/>
					</label>
					<p class="mt-1 text-xs text-faint">
						{t('localBackup.folder.keepHint', { days: CHAIN_MAX_DAYS })}
					</p>
				{/if}
			</div>
		{/if}
	{/if}

	<label class="mt-4 flex flex-wrap items-center gap-2 text-sm text-text">
		{t('localBackup.reminder.label')}
		<input
			type="number"
			min="0"
			max="365"
			class="w-20 rounded-md border border-border bg-surface px-2 py-1 text-heading"
			value={localBackup.options.remindDays}
			onchange={(e) => option(e, 'remindDays', 0)}
			disabled={reader}
			data-testid="local-backup-remind-days"
		/>
	</label>

	{#if localBackup.error}
		<p class="mt-2 text-sm text-danger" role="alert" data-testid="local-backup-error">
			{localBackup.error}
		</p>
	{/if}

	<!-- Restore from a file -->
	<h3 class="mt-5 text-sm font-semibold text-heading">{t('localBackup.restore.title')}</h3>
	<p class="mt-1 text-xs text-faint">{t('localBackup.restore.hint')}</p>
	<input
		bind:this={picker}
		type="file"
		multiple
		accept=".belege,application/octet-stream"
		class="hidden"
		onchange={picked}
		data-testid="local-restore-input"
	/>
	<button
		type="button"
		class="{btn.secondary} mt-2"
		onclick={() => picker?.click()}
		disabled={busy || Boolean(restoreRun.phase) || app.status !== 'ready'}
		data-testid="local-restore-pick">{t('localBackup.restore.pick')}</button
	>
	{#if fileRestore.phase === 'reading' && fileRestore.bytes}
		<p class="mt-2 text-sm text-text" role="status" data-testid="local-restore-progress">
			{t('localBackup.restore.reading', {
				file: fileRestore.bytes.file,
				files: fileRestore.bytes.files,
				read: megabytes(fileRestore.bytes.read),
				total: megabytes(fileRestore.bytes.total)
			})}
		</p>
	{:else if fileRestore.phase === 'restoring'}
		<p class="mt-2 text-sm text-text" role="status" data-testid="local-restore-progress">
			{t('localBackup.restore.restoring')}
		</p>
	{:else if fileRestore.phase === 'done'}
		<div class="mt-2 text-sm text-text" role="status" data-testid="local-restore-done">
			<p>{t('localBackup.restore.done')}</p>
			{#if fileRestore.increments}
				<p>{t('localBackup.restore.doneIncrements', { count: fileRestore.increments })}</p>
			{/if}
		</div>
	{/if}
	{#if fileRestore.error}
		<div class="mt-2 text-sm text-danger" role="alert" data-testid="local-restore-error">
			<p>{fileRestore.error}</p>
			{#if fileRestore.detail}
				<p class="mt-1 font-mono text-xs break-all text-faint">{fileRestore.detail}</p>
			{/if}
		</div>
	{/if}
</section>
