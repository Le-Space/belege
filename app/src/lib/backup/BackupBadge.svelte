<script>
	// The backup in the header, on every page. Under way (run.svelte.js): what
	// it is at and a bar. Waiting for "Hochladen" says so, since nothing moves
	// until it is answered. Otherwise, when the last backup lacks something
	// (auto.svelte.js): "Nicht gesichert", with what changed, and when the
	// automatic increment comes – or why it does not. One click to the card.
	// When the newest backup of any kind is older than the books' reminder
	// days (local/reminder.js): "Letztes Backup vor 9 Tagen". It also keeps
	// the folder backup going while the books are open (local/run.svelte.js).
	import { onDestroy, onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.js';
	import BackupProgress from './BackupProgress.svelte';
	import { backupRun, uploadPercent } from './run.svelte.js';
	import { afterRun, backupDue, watchBackupDue } from './auto.svelte.js';
	import { currentStore } from '#lib/session.svelte.js';
	import { loadBackups } from './history.js';
	import { allLocalRecords } from './local/chain.js';
	import { lastBackupAt, overdueDays } from './local/reminder.js';
	import { loadLocalBackup, localBackup, watchFolderBackup } from './local/run.svelte.js';

	/** @type {() => void} */
	let stop = () => {};
	/** @type {() => void} */
	let stopFolder = () => {};
	onMount(() => {
		stop = watchBackupDue();
		stopFolder = watchFolderBackup();
	});
	onDestroy(() => {
		stop();
		stopFolder();
	});
	$effect(() => {
		if (backupRun.finished) afterRun();
	});

	/** @type {number | null} days since the last backup, when that is too long */
	let overdue = $state(null);
	async function remind() {
		const store = currentStore();
		if (!store) return;
		await loadLocalBackup();
		overdue = overdueDays(
			lastBackupAt({
				aleph: await loadBackups(store.settings),
				local: await allLocalRecords(store.settings)
			}),
			localBackup.options.remindDays
		);
	}
	$effect(() => {
		// Again after every backup, of any kind.
		void backupRun.finished;
		void localBackup.made;
		void localBackup.revision;
		remind().catch((e) => console.warn('backup reminder:', e));
	});

	let now = $state(Date.now());
	const tick = setInterval(() => (now = Date.now()), 15_000);
	onDestroy(() => clearInterval(tick));

	const label = $derived(
		backupRun.step === 'asking'
			? t('backup.badge.asking')
			: backupRun.step === 'uploading' && backupRun.measured
				? t('backup.badge.uploading', { percent: uploadPercent() })
				: backupRun.step === 'uploading'
					? // The host does not let it be counted (upload.js): no number to show.
						t('backup.badge.uploadingUnmeasured')
					: backupRun.step
						? t(`backup.badge.${backupRun.step}`)
						: t('backup.badge.unsaved', { count: backupDue.collections.length })
	);
	const unsaved = $derived(!backupRun.step && backupDue.known && backupDue.collections.length > 0);
	const minutes = $derived(Math.max(1, Math.ceil((backupDue.at - now) / 60_000)));
	const title = $derived(
		unsaved
			? [
					t('backup.badge.unsavedTitle', {
						list: backupDue.collections.map((c) => t(`storage.databases.${c}`)).join(', ')
					}),
					backupDue.blocked
						? t(`backup.badge.blocked.${backupDue.blocked}`)
						: backupDue.at
							? t('backup.badge.autoIn', { minutes })
							: t('backup.badge.byHand')
				].join('\n')
			: t('backup.badge.title')
	);
</script>

{#if backupRun.step || unsaved}
	<a
		href={resolve('/integrationen/[id]', { id: 'backup' })}
		class="inline-flex max-w-full items-center gap-2 rounded-full border px-2.5 py-1 text-xs {backupRun.step ===
			'asking' ||
		(unsaved && backupDue.blocked)
			? 'border-warning text-heading'
			: 'border-border text-text'} bg-surface hover:text-heading"
		{title}
		data-testid="backup-badge"
		data-step={backupRun.step || 'unsaved'}
		data-blocked={unsaved ? backupDue.blocked : ''}
	>
		<span class="truncate">{label}</span>
		{#if backupRun.step && backupRun.step !== 'asking'}<BackupProgress compact />{/if}
		{#if unsaved && backupDue.at && !backupDue.blocked}
			<span class="text-faint" data-testid="backup-badge-auto"
				>{t('backup.badge.autoShort', { minutes })}</span
			>
		{/if}
	</a>
{/if}
{#if !backupRun.step && !unsaved && overdue !== null}
	<a
		href={resolve('/integrationen/[id]', { id: 'backup' })}
		class="inline-flex max-w-full items-center gap-2 rounded-full border border-warning bg-surface px-2.5 py-1 text-xs text-heading hover:text-heading"
		title={t('localBackup.reminder.title', { days: localBackup.options.remindDays })}
		data-testid="backup-reminder"
	>
		<span class="truncate">{t('localBackup.reminder.badge', { days: overdue })}</span>
	</a>
{/if}
