<script>
	// How many records were changed on two devices at the same time, on Home:
	// each leads to its payment or receipt. A deleted payment has no page, so
	// its versions are shown here.
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.js';
	import { app } from '#lib/session.svelte.js';
	import ConflictNotice from './ConflictNotice.svelte';
	import { subjectText, transactionOf } from './view.js';

	const SHOWN = 5;
	/** @param {import('./detect.js').Conflict} c */
	const hasPage = (c) =>
		c.collection === 'receipts' || app.transactions.some((tx) => tx.id === transactionOf(c));
</script>

{#if app.conflicts.length}
	<section
		class="mt-4 rounded-lg border border-border bg-surface px-5 py-4 shadow-sm"
		aria-labelledby="conflicts-h"
		data-testid="home-conflicts"
	>
		<h2 id="conflicts-h" class="text-sm font-semibold text-heading">
			{t('conflict.home', { count: app.conflicts.length })}
		</h2>
		<p class="mt-1 text-sm text-text">{t('conflict.intro')}</p>
		<ul class="mt-2 divide-y divide-border text-sm">
			{#each app.conflicts.slice(0, SHOWN) as c (`${c.collection}/${c.id}`)}
				<li>
					{#if !hasPage(c)}
						<p class="pt-2 text-heading">{subjectText(c, app)}</p>
						<div class="pb-2"><ConflictNotice conflict={c} /></div>
					{:else}
						<a
							class="flex min-h-11 items-center gap-2 py-1 text-heading hover:underline"
							href={c.collection === 'receipts'
								? `${resolve('/belege')}?receipt=${encodeURIComponent(c.id)}`
								: `${resolve('/zahlungen')}?tx=${encodeURIComponent(transactionOf(c) ?? '')}`}
							data-testid="home-conflict"
							><span class="min-w-0 truncate">{subjectText(c, app)}</span></a
						>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}
