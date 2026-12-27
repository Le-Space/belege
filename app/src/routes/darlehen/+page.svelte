<script>
	// Darlehen (#1258): per lender the loan account – every payout and repayment
	// in date order with the running balance, across bank, exchange and wallet
	// accounts – for the fiscal year chosen at the top of the app; the lender's name, own IBANs and wallet
	// addresses to change; loan bookings nobody's account has yet. Reached from
	// the payments page.
	import { resolve } from '$app/paths';
	import { app, currentStore, readOnly, refreshNow, runMatchingNow } from '#lib/session.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { accountLabel, formatDate, formatMoney } from '#lib/bank/format.js';
	import { formatQuantity } from '#lib/assets/quantity.js';
	import { booksZone, inBooksDays } from '#lib/holdings/books-day.js';
	import { yearPeriod } from '#lib/export/statement.js';
	import { shownYear, startMonth } from '#lib/year/year.svelte.js';
	import { loanTimeline, loansWithoutLender } from '#lib/loans/timeline.js';
	import { createLender, saveLender } from '#lib/loans/mark.js';

	let year = $derived(shownYear());
	let period = $derived(yearPeriod(year, startMonth()));
	let transactions = $derived(
		inBooksDays(
			/** @type {any[]} */ (app.transactions),
			/** @type {any[]} */ (app.accounts),
			booksZone(app.holdingsSettings)
		)
	);
	let lenders = $derived(app.loanSettings.lenders);
	let accounts = $derived(
		lenders.map((lender) => ({
			lender,
			timeline: loanTimeline({
				transactions,
				classifications: app.classifications,
				lenderId: lender.id,
				from: period.from,
				to: period.to
			})
		}))
	);
	let unassigned = $derived(
		loansWithoutLender(transactions, app.classifications, { from: period.from, to: period.to })
	);
	let mayWrite = $derived(!readOnly());

	/** @type {string | null} the lender being edited */
	let editing = $state(null);
	let name = $state('');
	let ibans = $state('');
	let addresses = $state('');
	let newName = $state('');
	let busy = $state(false);
	/** @type {string | null} */
	let error = $state(null);

	/** @param {number} cents */
	const money = (cents) => formatMoney(cents, 'EUR');
	/** @param {string} id */
	const accountName = (id) => {
		const a = app.accounts.find((x) => x.id === id);
		return a ? accountLabel(/** @type {any} */ (a)) : '';
	};
	/** A crypto booking's units, e.g. "2 XMR"; '' for euros. @param {Record<string, any>} tx */
	const units = (tx) =>
		tx.asset && tx.quantity
			? formatQuantity(
					String(tx.quantity).replace(/^-/, ''),
					Number(tx.decimals ?? 0),
					String(tx.asset)
				)
			: '';
	/** @param {string} value */
	const lines = (value) =>
		value
			.split(/[\n,;]+/)
			.map((s) => s.trim())
			.filter(Boolean);

	/** @param {import('#lib/loans/lenders.js').Lender} lender */
	function edit(lender) {
		editing = lender.id;
		name = lender.name;
		ibans = lender.ibans.join('\n');
		addresses = lender.addresses.join('\n');
		error = null;
	}

	/** @param {() => Promise<unknown>} fn */
	async function act(fn) {
		busy = true;
		error = null;
		try {
			await fn();
			await refreshNow();
			// A lender's IBAN or address changes which bookings are recognised.
			await runMatchingNow();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			busy = false;
		}
	}

	const save = () =>
		act(async () => {
			const ok = await saveLender(currentStore(), String(editing), {
				name,
				ibans: lines(ibans),
				addresses: lines(addresses)
			});
			if (!ok) throw new Error(t('loans.edit.invalid'));
			editing = null;
		});
	const add = () =>
		act(async () => {
			await createLender(currentStore(), newName);
			newName = '';
		});

	const card = 'rounded-lg border border-border bg-surface px-5 py-4 shadow-sm';
	const button =
		'rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-2 hover:text-heading disabled:opacity-50';
	const field = 'mt-1 w-full rounded-md border border-border bg-bg px-2 py-1.5 text-sm';
</script>

<div class="flex flex-wrap items-center justify-between gap-3">
	<h1 class="text-2xl font-bold text-heading">{t('loans.title')}</h1>
	<div class="flex flex-wrap items-center gap-3">
		<a class="text-sm text-text underline" href={resolve('/zahlungen')}>{t('loans.back')}</a>
	</div>
</div>
<p class="mt-1 text-sm text-faint">{t('loans.intro')}</p>

{#if !lenders.length}
	<section class="mt-4 {card}" data-testid="loans-empty">
		<p class="text-sm text-heading">{t('loans.empty.title')}</p>
		<p class="mt-1 text-sm text-text">{t('loans.empty.how')}</p>
	</section>
{/if}

{#each accounts as { lender, timeline } (lender.id)}
	<section class="mt-4 {card}" data-testid="loan-account" data-lender={lender.number}>
		<div class="flex flex-wrap items-baseline justify-between gap-3">
			<h2 class="text-lg font-semibold break-words text-heading" data-testid="loan-account-name">
				{lender.name}
			</h2>
			{#if mayWrite && editing !== lender.id}
				<button
					type="button"
					class="text-sm text-text underline"
					onclick={() => edit(lender)}
					data-testid="loan-lender-edit">{t('loans.edit.open')}</button
				>
			{/if}
		</div>

		{#if editing === lender.id}
			<form
				class="mt-3 grid gap-3 sm:grid-cols-3"
				onsubmit={(e) => {
					e.preventDefault();
					save();
				}}
				data-testid="loan-lender-form"
			>
				<label class="text-xs text-text">
					{t('loans.edit.name')}
					<input class={field} maxlength="120" bind:value={name} data-testid="loan-lender-name" />
				</label>
				<label class="text-xs text-text">
					{t('loans.edit.ibans')}
					<textarea
						class="{field} font-mono"
						rows="2"
						bind:value={ibans}
						data-testid="loan-lender-ibans"
					></textarea>
				</label>
				<label class="text-xs text-text">
					{t('loans.edit.addresses')}
					<textarea
						class="{field} font-mono"
						rows="2"
						bind:value={addresses}
						data-testid="loan-lender-addresses"
					></textarea>
				</label>
				<p class="text-xs text-faint sm:col-span-3">{t('loans.edit.hint')}</p>
				<div class="flex flex-wrap items-center gap-3 sm:col-span-3">
					<button type="submit" class={button} disabled={busy} data-testid="loan-lender-save"
						>{t('loans.edit.save')}</button
					>
					<button
						type="button"
						class="text-sm text-faint underline"
						onclick={() => (editing = null)}>{t('loans.edit.cancel')}</button
					>
				</div>
			</form>
		{/if}

		<dl class="mt-3 grid gap-3 text-sm sm:grid-cols-4">
			<div>
				<dt class="text-faint">{t('loans.opening', { date: formatDate(period.from) })}</dt>
				<dd class="font-mono text-heading tabular-nums" data-testid="loan-opening">
					{money(timeline.openingCents)}
				</dd>
			</div>
			<div>
				<dt class="text-faint">{t('loans.paidOut')}</dt>
				<dd class="font-mono text-heading tabular-nums" data-testid="loan-paid-out">
					{money(timeline.paidOutCents)}
				</dd>
			</div>
			<div>
				<dt class="text-faint">{t('loans.repaid')}</dt>
				<dd class="font-mono text-heading tabular-nums" data-testid="loan-repaid">
					{money(timeline.repaidCents)}
				</dd>
			</div>
			<div>
				<dt class="text-faint">{t('loans.closing', { date: formatDate(period.to) })}</dt>
				<dd class="font-mono text-heading tabular-nums" data-testid="loan-closing">
					{money(timeline.closingCents)}
				</dd>
			</div>
		</dl>
		{#if timeline.unpriced}
			<p class="mt-2 text-sm text-warning" role="note" data-testid="loan-unpriced">
				{t('loans.unpriced', { count: timeline.unpriced })}
			</p>
		{/if}
		{#if timeline.closingCents < 0}
			<p class="mt-2 text-sm text-warning" role="note" data-testid="loan-overpaid">
				{t('loans.overpaid', { amount: money(-timeline.closingCents) })}
			</p>
		{/if}

		{#if timeline.rows.length}
			<div class="mt-3 overflow-x-auto">
				<table class="w-full text-sm" data-testid="loan-rows">
					<thead>
						<tr class="text-left text-xs text-faint">
							<th class="py-1 pr-3 font-medium">{t('loans.col.date')}</th>
							<th class="py-1 pr-3 font-medium">{t('loans.col.account')}</th>
							<th class="py-1 pr-3 font-medium">{t('loans.col.text')}</th>
							<th class="py-1 pr-3 text-right font-medium">{t('loans.col.payout')}</th>
							<th class="py-1 pr-3 text-right font-medium">{t('loans.col.repayment')}</th>
							<th class="py-1 text-right font-medium">{t('loans.col.balance')}</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-border">
						{#each timeline.rows as row (row.id)}
							<tr data-testid="loan-row" data-direction={row.direction}>
								<td class="py-1.5 pr-3 whitespace-nowrap text-text">{formatDate(row.date)}</td>
								<td class="py-1.5 pr-3 text-text">{accountName(row.accountId)}</td>
								<td class="py-1.5 pr-3 break-words text-text">
									<a class="underline" href={resolve(`/zahlungen?tx=${encodeURIComponent(row.id)}`)}
										>{row.text || t(`loans.direction.${row.direction}`)}</a
									>
									{#if units(row.tx)}
										<span class="ml-1 text-xs text-faint">{units(row.tx)}</span>
									{/if}
									{#if row.unpriced}
										<span class="ml-1 text-xs text-warning">{t('loans.noRate')}</span>
									{/if}
								</td>
								<td class="py-1.5 pr-3 text-right font-mono tabular-nums"
									>{row.direction === 'payout' && !row.unpriced ? money(row.cents) : ''}</td
								>
								<td class="py-1.5 pr-3 text-right font-mono tabular-nums"
									>{row.direction === 'repayment' && !row.unpriced ? money(-row.cents) : ''}</td
								>
								<td
									class="py-1.5 text-right font-mono text-heading tabular-nums"
									data-testid="loan-row-balance">{money(row.balanceCents)}</td
								>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<p class="mt-3 text-sm text-faint" data-testid="loan-no-rows">{t('loans.noRows')}</p>
		{/if}
	</section>
{/each}

{#if unassigned.length}
	<section class="mt-4 {card}" data-testid="loans-unassigned">
		<h2 class="text-sm font-semibold text-heading">{t('loans.unassigned.title')}</h2>
		<p class="mt-1 text-sm text-text">{t('loans.unassigned.how')}</p>
		<ul class="mt-2 divide-y divide-border text-sm">
			{#each unassigned as tx (tx.id)}
				<li class="flex flex-wrap items-baseline justify-between gap-3 py-1.5">
					<a class="underline" href={resolve(`/zahlungen?tx=${encodeURIComponent(tx.id)}`)}
						>{formatDate(String(tx.bookedOn))} · {String(tx.purpose || tx.counterparty || '')}</a
					>
					<span class="font-mono tabular-nums">{money(Number(tx.amountCents ?? 0))}</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if mayWrite}
	<section class="mt-4 {card}">
		<form
			class="flex flex-wrap items-end gap-3"
			onsubmit={(e) => {
				e.preventDefault();
				add();
			}}
		>
			<label class="text-xs text-text">
				{t('loans.add.label')}
				<input class={field} maxlength="120" bind:value={newName} data-testid="loan-lender-new" />
			</label>
			<button
				type="submit"
				class={button}
				disabled={busy || !newName.trim()}
				data-testid="loan-lender-add">{t('loans.add.button')}</button
			>
		</form>
	</section>
{/if}
{#if error}<p class="mt-2 text-sm text-danger" role="alert" data-testid="loans-error">
		{error}
	</p>{/if}
<p class="mt-4 text-xs text-faint">{t('loans.note')}</p>
