<script>
	// The tab bar, after Le-Space/simple-todo apps/escrow01 (src/lib/SectionTabs.svelte)
	// at f0d3df4. At the foot of the screen on a phone, where a thumb reaches
	// it, and under the header on anything wider. One element for both places,
	// so a screen reader and a test find one set of tabs, not two.
	//
	// Changed: real routes rather than fragments — belege's pages are routes,
	// and the session lives in a module, so a navigation keeps it — and five
	// tabs; a sixth, Reisen, once there is anything of travel (#693).
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { t } from './i18n/index.js';
	import SectionIcon from './SectionIcon.svelte';
	import { extractRun } from './receipts/extract-queue.svelte.js';
	import { aiRun } from './matching/ai-suggest.svelte.js';
	import { walletRun } from './wallets/sync-run.svelte.js';
	import { percentOf } from './wallets/sync-turn.js';
	import { app } from './session.svelte.js';
	import { shutInDemo } from './demo/pages.js';
	import { travelNav } from './travel/proposals.js';

	const ALL = /** @type {const} */ ([
		{ href: '/', icon: 'home', label: 'nav.home' },
		{ href: '/zahlungen', icon: 'zahlungen', label: 'nav.zahlungen' },
		{ href: '/belege', icon: 'belege', label: 'nav.belege' },
		{ href: '/reisen', icon: 'reisen', label: 'nav.reisen' },
		{ href: '/export', icon: 'export', label: 'nav.export' },
		{ href: '/integrationen', icon: 'integrationen', label: 'nav.integrationen' }
	]);
	// Reisen only for who travels: a trip, a traveller or a proposal (travelNav).
	let travel = $derived(travelNav(app));
	let TABS = $derived(
		ALL.filter(
			(tab) => (tab.icon !== 'reisen' || travel.show) && !(app.demo && shutInDemo(tab.href))
		)
	);
	const COLUMNS = /** @type {Record<number, string>} */ ({
		4: 'grid-cols-4',
		5: 'grid-cols-5',
		6: 'grid-cols-6'
	});
</script>

<nav
	aria-label={t('nav.label')}
	data-testid="section-tabs"
	class="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] sm:static sm:z-auto sm:mb-6 sm:border-t-0 sm:border-b sm:bg-transparent sm:pb-0"
>
	<ul class="mx-auto grid max-w-5xl {COLUMNS[TABS.length]} sm:flex sm:gap-1">
		{#each TABS as tab (tab.href)}
			{@const active =
				tab.href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(tab.href)}
			<li class="min-w-0">
				<a
					href={resolve(tab.href)}
					aria-current={active ? 'page' : undefined}
					data-testid={`tab-${tab.icon}`}
					data-active={active}
					class="flex flex-col items-center gap-0.5 rounded-md px-0.5 py-2 text-[11px] font-medium tracking-tight no-underline outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 max-[359px]:text-[10px] max-[359px]:tracking-tighter sm:-mb-px sm:flex-row sm:gap-2 sm:rounded-none sm:border-b-2 sm:px-3 sm:py-2.5 sm:text-sm sm:tracking-normal {active
						? 'text-cyan-800 sm:border-cyan-800 dark:text-cyan dark:sm:border-cyan'
						: 'text-text hover:text-heading sm:border-transparent'}"
				>
					<SectionIcon name={tab.icon} />
					<span class="max-w-full truncate">{t(tab.label)}</span>
					{#if tab.icon === 'belege' && extractRun.progress}
						<span
							class="rounded bg-surface-2 px-1 font-mono text-[10px] text-text tabular-nums sm:text-xs"
							title={t('belege.extracting', {
								done: extractRun.progress.done,
								count: extractRun.progress.count
							})}
							data-testid="tab-extract-progress"
							>{extractRun.progress.done}/{extractRun.progress.count}</span
						>
					{/if}
					{#if tab.icon === 'reisen' && travel.open > 0}
						<span
							class="rounded bg-surface-2 px-1 font-mono text-[10px] text-text tabular-nums sm:text-xs"
							title={t('nav.reisenOpen', { count: travel.open })}
							data-testid="tab-reisen-open">{travel.open}</span
						>
					{/if}
					{#if tab.icon === 'integrationen' && walletRun.progress}
						<span
							class="rounded bg-surface-2 px-1 font-mono text-[10px] text-text tabular-nums sm:text-xs"
							title={t('integrationen.wallets.all.tab', { percent: percentOf(walletRun.progress) })}
							data-testid="tab-wallets-progress">{percentOf(walletRun.progress)}%</span
						>
					{/if}
					{#if tab.icon === 'home' && aiRun.progress}
						<span
							class="rounded bg-surface-2 px-1 font-mono text-[10px] text-text tabular-nums sm:text-xs"
							title={t('rueckfragen.ai.progress', {
								done: aiRun.progress.done,
								count: aiRun.progress.count
							})}
							data-testid="tab-suggest-progress">{aiRun.progress.done}/{aiRun.progress.count}</span
						>
					{/if}
				</a>
			</li>
		{/each}
	</ul>
</nav>
