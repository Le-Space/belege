<script>
	// The shell, after Le-Space/simple-todo apps/escrow01 (src/routes/+page.svelte)
	// at f0d3df4: a header with the mark, the app's name and the switches, the
	// tabs under it (at the foot on a phone), the page, the footer. The consent
	// screen comes first on a first visit; the passkey after it.
	import '../app.css';
	import AppFooter from '#lib/AppFooter.svelte';
	import ConsentModal from '#lib/ConsentModal.svelte';
	import BelegeMark from '#lib/BelegeMark.svelte';
	import LocalOnlyBadge from '#lib/LocalOnlyBadge.svelte';
	import BackupBadge from '#lib/backup/BackupBadge.svelte';
	import KeepScreenToggle from '#lib/KeepScreenToggle.svelte';
	import PageQr from '#lib/PageQr.svelte';
	import LanguageSwitch from '#lib/LanguageSwitch.svelte';
	import SampleBanner from '#lib/sample/SampleBanner.svelte';
	import HostedAutoStopWarning from '#lib/integrations/HostedAutoStopWarning.svelte';
	import WriteAccessHint from '#lib/members/WriteAccessHint.svelte';
	import WordsOffer from '#lib/keys/WordsOffer.svelte';
	import OtherBooksOffer from '#lib/keys/OtherBooksOffer.svelte';
	import VaultHandoverDialog from '#lib/sync/VaultHandoverDialog.svelte';
	import SettingsLink from '#lib/SettingsLink.svelte';
	import HistoryLink from '#lib/HistoryLink.svelte';
	import UploadPanel from '#lib/receipts/UploadPanel.svelte';
	import { page } from '$app/state';
	import PasskeyOnboarding from '#lib/PasskeyOnboarding.svelte';
	import PwaBar from '#lib/pwa/PwaBar.svelte';
	import SectionTabs from '#lib/SectionTabs.svelte';
	import YearSwitch from '#lib/year/YearSwitch.svelte';
	import TechnicalToggle from '#lib/TechnicalToggle.svelte';
	import ThemeToggle from '#lib/ThemeToggle.svelte';
	import { startLocale, t } from '#lib/i18n/index.js';
	import { app } from '#lib/session.svelte.js';
	import { WARN_BELOW_DAYS } from '#lib/backup/credits-watch.js';
	import { onMount } from 'svelte';
	import { answerOtherWindows } from '#lib/other-windows.js';
	import { reloadOnReplacedChunks } from '#lib/import-retry.js';
	import { resolve } from '$app/paths';
	import { afterNavigate, replaceState } from '$app/navigation';
	import { captureReturn } from '#lib/enablebanking/return.js';
	import { pendingInvite, takeLinkedInvite } from '#lib/sync/qr-link-url.js';
	import { resetPending, wipeBrowser } from '#lib/storage/reset.js';
	import { consent } from '#lib/consent.js';
	import DemoBanner from '#lib/demo/DemoBanner.svelte';
	import DemoShut from '#lib/demo/DemoShut.svelte';
	import DemoStart from '#lib/demo/DemoStart.svelte';
	import { shutInDemo } from '#lib/demo/pages.js';
	import { recordConsent } from '#lib/acknowledgments.svelte.js';

	// The language before the first word is drawn (i18n/, #192).
	startLocale();

	let { children } = $props();

	/** @param {string} did */
	const shortDid = (did) => (did.length > 24 ? `${did.slice(0, 14)}…${did.slice(-6)}` : did);

	let ready = $derived(app.status === 'ready');
	const consentAccepted = consent.accepted;
	// The consent screen comes before the books exist: once they are open, its
	// acceptance goes into their sealed settings too (#1053), once per version.
	$effect(() => {
		if (ready && $consentAccepted && app.did) recordConsent().catch(() => {});
	});

	// The books start at the top: on a phone the passkey's button lies below the
	// introduction, and the page would stay scrolled to where it was.
	$effect(() => {
		if (ready && !location.hash) scrollTo(0, 0);
	});

	// A factory reset asked for before the reload (storage/reset.js): nothing of
	// the app is drawn or opened until this page has wiped the browser.
	const resetting = resetPending();
	let resetBlocked = $state(false);
	// A bank's answer to an Enable Banking link leaves the address before the
	// passkey is asked for (enablebanking/return.js, #224). After the first
	// navigation, not in onMount: SvelteKit's replaceState needs the mounted root.
	afterNavigate(() => {
		captureReturn({
			location,
			replace: (path) => replaceState(path, page.state),
			storage: sessionStorage
		});
		takeInvite();
	});
	// A QR invite opened by a phone's camera (sync/qr-link-url.js): out of the
	// address, kept for this tab, answered in the network menu once unlocked.
	// Also when the link is put into a tab that is open already: then only the
	// fragment changes, and no navigation runs.
	function takeInvite() {
		app.network.qrInvite =
			takeLinkedInvite({
				location,
				storage: sessionStorage,
				replace: (path) => replaceState(path, page.state)
			}) ?? pendingInvite(sessionStorage);
	}
	// Another window of Belege can ask whether this one is open (other-windows.js).
	onMount(answerOtherWindows);
	// A chunk a new version replaced: reload once.
	onMount(reloadOnReplacedChunks);
	onMount(async () => {
		if (!resetting) return;
		const report = await wipeBrowser();
		if (report.done) location.replace(resolve('/'));
		else resetBlocked = true;
	});
</script>

<svelte:window onhashchange={takeInvite} />

{#if resetting}
	<main class="mx-auto max-w-xl px-4 py-16 text-center" data-testid="reset-running">
		<p class="text-lg font-semibold text-heading" role="status">{t('storage.reset.running')}</p>
		{#if resetBlocked}
			<p class="mt-3 text-sm text-danger" role="alert" data-testid="reset-blocked">
				{t('storage.reset.blocked')}
			</p>
			<button
				type="button"
				class="mt-4 min-h-11 rounded-md border border-border px-4 text-sm hover:bg-surface-2"
				onclick={() => location.reload()}>{t('storage.reset.retry')}</button
			>
		{/if}
	</main>
{:else}
	<ConsentModal />

	<div
		class="mx-auto max-w-5xl px-4 pt-4 sm:px-6 sm:pt-6 sm:pb-6"
		class:pb-28={ready}
		class:pb-6={!ready}
	>
		<!--
		A grid, as in escrow01: on a phone the name and the switches share the
		first row and the state takes the second, at every width. One row squeezed
		the name into a column of single words: on a folding phone opened (~700 px),
		and on a desktop once a few more badges showed (the page is at most 1024 px).
	-->
		<header
			class="mb-4 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 sm:mb-6 sm:grid-cols-[minmax(0,1fr)_auto]"
		>
			<div class="col-start-1 row-start-1 flex min-w-0 items-center gap-3">
				<a
					href="https://le-space.de/belege/"
					target="_blank"
					rel="noopener noreferrer"
					class="shrink-0 rounded-md focus-visible:ring-2 focus-visible:ring-cyan focus-visible:outline-none"
					aria-label={t('header.localFirst')}
					title={t('header.localFirst')}
					data-testid="product-page-link"
				>
					<BelegeMark size={44} />
				</a>
				<div class="min-w-0">
					<p class="font-bold text-heading sm:text-2xl lg:text-3xl" data-testid="app-name">
						<span
							class="block text-xs font-semibold tracking-wide text-faint sm:inline sm:text-2xl sm:font-bold sm:tracking-normal sm:text-heading lg:text-3xl"
							>{t('app.maker')}</span
						>
						<span class="block text-xl leading-tight sm:inline sm:text-2xl lg:text-3xl"
							>{t('app.product')}</span
						>
					</p>
					{#if app.member}
						<!-- A member's session (#612): whose books these are. -->
						<p
							class="mt-0.5 text-sm font-medium text-cyan-800 dark:text-cyan"
							data-testid="member-books"
							data-write-access={app.member.role === 'reader' ? 'none' : app.writeAccess}
						>
							{t(app.member.role === 'reader' ? 'header.readerBooks' : 'header.memberBooks', {
								books: app.member.books
							})}
						</p>
					{:else if app.rekey === 'left'}
						<!-- The books got new keys this passkey has no slot for (#627). -->
						<p class="mt-0.5 text-sm font-medium text-danger" data-testid="rekey-left">
							{t('settings.keys.rekey.left')}
						</p>
					{:else}
						<p class="mt-0.5 hidden text-sm text-faint sm:block">{t('app.tagline')}</p>
					{/if}
				</div>
			</div>
			<div class="col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-2">
				{#if !app.demo}<LocalOnlyBadge />{/if}
				{#if ready && !app.demo}<BackupBadge />{/if}
				{#if ready}<KeepScreenToggle />{/if}
				{#if ready && app.did && !app.demo}
					<span
						class="max-w-full truncate rounded-full border border-border bg-surface px-2.5 py-1 font-mono text-xs text-text"
						title={`${t('header.did')}: ${app.did}`}
						data-testid="own-did"
						data-did={app.did}>{shortDid(app.did)}</span
					>
				{/if}
			</div>
			<div
				class="col-start-2 row-start-1 flex flex-wrap items-center justify-end gap-1 sm:flex-nowrap sm:gap-2"
			>
				{#if ready}<HistoryLink />{/if}
				{#if ready && !app.demo}<SettingsLink />{/if}
				<PageQr />
				<LanguageSwitch />
				<ThemeToggle />
				<TechnicalToggle />
			</div>
		</header>
		{#if ready && app.backupCredits && app.backupCredits.days < WARN_BELOW_DAYS}
			<!-- Everyone who opens the books sees it, members too: the backups go when the credits do. -->
			<p
				class="mx-auto mt-2 max-w-6xl rounded-md border border-danger/40 bg-danger/10 px-4 py-2 text-sm text-heading"
				role="alert"
				data-testid="backup-credits-low"
			>
				{t('backup.creditsLow', { days: Math.max(0, Math.floor(app.backupCredits.days)) })}
				<a class="underline" href={resolve('/integrationen/[id]', { id: 'backup' })}
					>{t('backup.creditsLowLink')}</a
				>
			</p>
		{/if}

		<PwaBar />

		{#if !ready}
			<main>
				{#if app.demo}<DemoStart />{:else}<PasskeyOnboarding />{/if}
			</main>
		{:else}
			{#if app.demo}
				<DemoBanner />
			{:else}
				<WriteAccessHint />
				<SampleBanner />
				<HostedAutoStopWarning />
				<WordsOffer />
				<OtherBooksOffer banner />
				<VaultHandoverDialog />
			{/if}
			<!-- Uploading from every page (#308): right in the tab row; on a phone a "+" above the tab bar. -->
			<div class="relative">
				<SectionTabs />
				{#if !app.demo}
					<div class="absolute top-0 right-0 sm:top-1.5">
						<UploadPanel />
					</div>
				{/if}
			</div>
			<main>
				{#if !['/integrationen', '/einstellungen', '/reisen'].some( (p) => page.url.pathname.startsWith(p) )}
					<YearSwitch />
				{/if}
				{#if app.demo && shutInDemo(page.url.pathname)}
					<DemoShut />
				{:else}
					{@render children()}
				{/if}
			</main>
		{/if}

		<AppFooter />
	</div>
{/if}
