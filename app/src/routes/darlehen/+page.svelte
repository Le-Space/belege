<script>
	// Darlehen (#1258): per lender the loan account – every payout and repayment
	// in date order with the running balance, across bank, exchange and wallet
	// accounts – for the fiscal year chosen at the top of the app, and the
	// year's interest line by line (loans/interest.js): from, to, days,
	// balance, rate, interest, and their sum; the lender's name, own IBANs,
	// wallet addresses, own rates ("valid from"), day count and opening balance
	// (the principal carried over from books kept elsewhere) to change; loan
	// bookings nobody's account has yet. Reached from the payments page.
	import { resolve } from '$app/paths';
	import { app, currentStore, readOnly, refreshNow, runMatchingNow } from '#lib/session.svelte.js';
	import { intlLocale, t } from '#lib/i18n/index.js';
	import { accountLabel, formatDate, formatMoney } from '#lib/bank/format.js';
	import { formatQuantity } from '#lib/assets/quantity.js';
	import { booksZone, inBooksDays } from '#lib/holdings/books-day.js';
	import { yearPeriod } from '#lib/export/statement.js';
	import { shownYear, startMonth } from '#lib/year/year.svelte.js';
	import { loanTimeline, loansWithoutLender } from '#lib/loans/timeline.js';
	import { createLender, saveLender } from '#lib/loans/mark.js';
	import { loanInterest } from '#lib/loans/interest.js';
	import { LOAN_DAY_COUNTS, cleanPercent, rateOn } from '#lib/loans/rates.js';
	import { formatPercent } from '#lib/loans/format.js';
	import { loanAccountNumber } from '#lib/loans/document.js';
	import { cleanMatchingSettings } from '#lib/matching/classify.js';
	import { parseAmount } from '#lib/receipts/correction.js';
	import { saveFile } from '#lib/ui/save-file.js';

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
				opening: lender.opening,
				from: period.from,
				to: period.to
			}),
			interest: loanInterest({
				transactions,
				classifications: app.classifications,
				lender,
				defaultPercent: app.loanSettings.defaultPercent,
				from: period.from,
				to: period.to
			}),
			rate: rateOn(lender, app.loanSettings.defaultPercent, period.to)
		}))
	);
	const rateSettings = `${resolve('/einstellungen/[id]', { id: 'buchhaltung' })}#darlehen`;
	let unassigned = $derived(
		loansWithoutLender(transactions, app.classifications, { from: period.from, to: period.to })
	);
	let mayWrite = $derived(!readOnly());

	/** @type {string | null} the lender being edited */
	let editing = $state(null);
	/** @type {import('#lib/loans/lenders.js').Lender | null} the lender as the form read them */
	let editingRead = null;
	let name = $state('');
	let ibans = $state('');
	let addresses = $state('');
	/** @type {{ from: string, percent: string }[]} the lender's own rates, as typed */
	let rates = $state([]);
	let dayCount = $state('act/act');
	/** The opening balance, as typed: all three empty for none. */
	let openingAmount = $state('');
	let openingDate = $state('');
	let openingSource = $state('');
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
		editingRead = $state.snapshot(lender);
		name = lender.name;
		ibans = lender.ibans.join('\n');
		addresses = lender.addresses.join('\n');
		rates = lender.rates.map((r) => ({ from: r.from, percent: formatPercent(r.percent, false) }));
		dayCount = lender.dayCount;
		openingAmount = lender.opening
			? new Intl.NumberFormat(intlLocale(), {
					minimumFractionDigits: 2,
					maximumFractionDigits: 2,
					useGrouping: false
				}).format(lender.opening.cents / 100)
			: '';
		openingDate = lender.opening?.date ?? '';
		openingSource = lender.opening?.source ?? '';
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
			const typed = $state.snapshot(rates).filter((r) => r.from || r.percent.trim());
			if (typed.some((r) => !r.from || cleanPercent(r.percent) === null))
				throw new Error(t('loans.rate.invalid'));
			// All three empty: no opening balance. Else an amount above zero, its day and its source.
			const cents = parseAmount(openingAmount);
			const none = !openingAmount.trim() && !openingDate && !openingSource.trim();
			if (!none && (!cents || cents <= 0 || !openingDate || !openingSource.trim()))
				throw new Error(t('loans.openingBalance.invalid'));
			const ok = await saveLender(
				currentStore(),
				String(editing),
				{
					name,
					ibans: lines(ibans),
					addresses: lines(addresses),
					rates: typed,
					dayCount,
					opening: none ? null : { cents, date: openingDate, source: openingSource }
				},
				// Only what was changed here is written (lenders.js lenderChanges).
				editingRead
			);
			if (!ok) throw new Error(t('loans.edit.invalid'));
			editing = null;
		});
	const add = () =>
		act(async () => {
			await createLender(currentStore(), newName);
			newName = '';
		});

	/** @type {string | null} the lender whose PDF is being drawn */
	let downloading = $state(null);

	/** The loan account as PDF/A: the receipt of the year's interest. @param {(typeof accounts)[number]} account */
	async function downloadPdf(account) {
		downloading = account.lender.id;
		error = null;
		try {
			const { loanAccountPdf } = await import('#lib/loans/account-pdf.js');
			const company = cleanMatchingSettings(app.matchingSettings).companyNames[0] ?? '';
			const { bytes, fileName } = await loanAccountPdf(
				{
					lender: $state.snapshot(account.lender),
					period,
					timeline: account.timeline,
					interest: account.interest,
					defaultPercent: app.loanSettings.defaultPercent,
					accountName
				},
				{ company }
			);
			saveFile(new Blob([/** @type {BlobPart} */ (bytes)], { type: 'application/pdf' }), fileName);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			downloading = null;
		}
	}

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

{#each accounts as account (account.lender.id)}
	{@const { lender, timeline, interest, rate } = account}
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
				<fieldset class="sm:col-span-3" data-testid="loan-lender-rates">
					<legend class="text-xs text-text">{t('loans.rate.own')}</legend>
					{#each rates as r, i (i)}
						<div class="mt-1 flex flex-wrap items-end gap-3" data-testid="loan-lender-rate">
							<label class="text-xs text-faint">
								{t('loans.rate.from')}
								<input
									type="date"
									class="{field} w-40"
									bind:value={r.from}
									data-testid="loan-lender-rate-from"
								/>
							</label>
							<label class="text-xs text-faint">
								{t('loans.rate.percent')}
								<input
									class="{field} w-28 font-mono"
									inputmode="decimal"
									bind:value={r.percent}
									data-testid="loan-lender-rate-percent"
								/>
							</label>
							<button
								type="button"
								class="pb-1.5 text-sm text-faint underline"
								onclick={() => (rates = rates.filter((_, j) => j !== i))}
								data-testid="loan-lender-rate-remove">{t('loans.rate.remove')}</button
							>
						</div>
					{/each}
					<button
						type="button"
						class="mt-2 text-sm text-text underline"
						onclick={() => (rates = [...rates, { from: '', percent: '' }])}
						data-testid="loan-lender-rate-add">{t('loans.rate.add')}</button
					>
					<p class="mt-1 text-xs text-faint">{t('loans.rate.hint')}</p>
				</fieldset>
				<label class="text-xs text-text">
					{t('loans.rate.dayCount')}
					<select class={field} bind:value={dayCount} data-testid="loan-lender-day-count">
						{#each LOAN_DAY_COUNTS as d (d)}
							<option value={d}>{t(`loans.rate.dayCounts.${d}`)}</option>
						{/each}
					</select>
				</label>
				<fieldset class="sm:col-span-3" data-testid="loan-lender-opening">
					<legend class="text-xs text-text">{t('loans.openingBalance.legend')}</legend>
					<div class="mt-1 flex flex-wrap items-end gap-3">
						<label class="text-xs text-faint">
							{t('loans.openingBalance.amount')}
							<input
								class="{field} w-36 font-mono"
								inputmode="decimal"
								bind:value={openingAmount}
								data-testid="loan-lender-opening-amount"
							/>
						</label>
						<label class="text-xs text-faint">
							{t('loans.openingBalance.date')}
							<input
								type="date"
								class="{field} w-40"
								bind:value={openingDate}
								data-testid="loan-lender-opening-date"
							/>
						</label>
						<label class="min-w-64 flex-1 text-xs text-faint">
							{t('loans.openingBalance.source')}
							<input
								class={field}
								maxlength="200"
								placeholder={t('loans.openingBalance.sourceExample')}
								bind:value={openingSource}
								data-testid="loan-lender-opening-source"
							/>
						</label>
					</div>
					<p class="mt-1 text-xs text-faint">{t('loans.openingBalance.hint')}</p>
				</fieldset>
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
		{#if timeline.carried}
			<p class="mt-2 text-xs text-faint" data-testid="loan-carried">
				{t('loans.openingBalance.note', {
					amount: money(timeline.carried.cents),
					date: formatDate(timeline.carried.date),
					source: timeline.carried.source
				})}
				{#if timeline.replaced}
					{t('loans.openingBalance.replaced', { count: timeline.replaced })}
				{/if}
			</p>
		{/if}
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

		{#if timeline.rows.length || timeline.carriedCents}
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
						{#if timeline.carried && timeline.carriedCents}
							<tr data-testid="loan-row-opening">
								<td class="py-1.5 pr-3 whitespace-nowrap text-text"
									>{formatDate(timeline.carried.date)}</td
								>
								<td class="py-1.5 pr-3 text-text"></td>
								<td class="py-1.5 pr-3 break-words text-text"
									>{t('loans.openingBalance.row')}
									<span class="ml-1 text-xs text-faint">{timeline.carried.source}</span></td
								>
								<td class="py-1.5 pr-3"></td>
								<td class="py-1.5 pr-3"></td>
								<td class="py-1.5 text-right font-mono text-heading tabular-nums"
									>{money(timeline.carriedCents)}</td
								>
							</tr>
						{/if}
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
									{#if row.interestCents}
										<span class="ml-1 text-xs text-faint"
											>{t('loans.withInterest', { amount: money(row.interestCents) })}</span
										>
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

		<div class="mt-4 border-t border-border pt-3" data-testid="loan-interest">
			<div class="flex flex-wrap items-baseline justify-between gap-3">
				<h3 class="text-sm font-semibold text-heading">{t('loans.interest.title')}</h3>
				<p class="text-xs text-faint" data-testid="loan-rate">
					{#if rate}
						{rate.own && rate.from
							? t('loans.rate.isOwn', {
									rate: formatPercent(rate.percent),
									date: formatDate(rate.from)
								})
							: t('loans.rate.isDefault', { rate: formatPercent(rate.percent) })}
						· {t(`loans.rate.dayCounts.${interest.dayCount}`)}
					{:else}
						{t('loans.rate.none')}
					{/if}
				</p>
			</div>
			{#if interest.held === 'no-rate'}
				<p class="mt-2 text-sm text-warning" role="note" data-testid="loan-interest-held">
					{t('loans.interest.noRate')}
					<a class="underline" href={rateSettings}>{t('loans.interest.toSettings')}</a>
				</p>
			{:else if interest.held === 'unpriced'}
				<p class="mt-2 text-sm text-warning" role="note" data-testid="loan-interest-held">
					{t('loans.interest.unpriced')}
				</p>
			{:else if !interest.lines.length}
				<p class="mt-2 text-sm text-faint" data-testid="loan-interest-none">
					{t('loans.interest.none')}
				</p>
			{:else}
				<div class="mt-2 overflow-x-auto">
					<table class="w-full text-sm" data-testid="loan-interest-lines">
						<thead>
							<tr class="text-left text-xs text-faint">
								<th class="py-1 pr-3 font-medium">{t('loans.interest.col.from')}</th>
								<th class="py-1 pr-3 font-medium">{t('loans.interest.col.to')}</th>
								<th class="py-1 pr-3 text-right font-medium">{t('loans.interest.col.days')}</th>
								<th class="py-1 pr-3 text-right font-medium">{t('loans.interest.col.balance')}</th>
								<th class="py-1 pr-3 text-right font-medium">{t('loans.interest.col.rate')}</th>
								<th class="py-1 text-right font-medium">{t('loans.interest.col.interest')}</th>
							</tr>
						</thead>
						<tbody class="divide-y divide-border">
							{#each interest.lines as line (line.from)}
								<tr data-testid="loan-interest-line">
									<td class="py-1.5 pr-3 whitespace-nowrap text-text">{formatDate(line.from)}</td>
									<td class="py-1.5 pr-3 whitespace-nowrap text-text">{formatDate(line.to)}</td>
									<td class="py-1.5 pr-3 text-right font-mono tabular-nums"
										>{line.days}<span class="text-faint">/{line.basis}</span></td
									>
									<td class="py-1.5 pr-3 text-right font-mono tabular-nums"
										>{money(line.balanceCents)}</td
									>
									<td class="py-1.5 pr-3 text-right font-mono tabular-nums"
										>{formatPercent(line.percent ?? '0')}</td
									>
									<td
										class="py-1.5 text-right font-mono text-heading tabular-nums"
										data-testid="loan-interest-line-amount">{money(line.interestCents ?? 0)}</td
									>
								</tr>
							{/each}
						</tbody>
						<tfoot>
							<tr class="border-t border-border font-medium">
								<td class="py-1.5 pr-3 text-heading" colspan="5"
									>{t('loans.interest.sum', {
										from: formatDate(period.from),
										to: formatDate(period.to)
									})}</td
								>
								<td
									class="py-1.5 text-right font-mono text-heading tabular-nums"
									data-testid="loan-interest-sum">{money(interest.interestCents)}</td
								>
							</tr>
						</tfoot>
					</table>
				</div>
				<p class="mt-1 text-xs text-faint">
					{interest.interestFree ? t('loans.interest.free') : t('loans.interest.how')}
				</p>
			{/if}
		</div>

		{#if timeline.interestPayments.length}
			<div class="mt-4 border-t border-border pt-3" data-testid="loan-interest-paid">
				<h3 class="text-sm font-semibold text-heading">{t('loans.paid.title')}</h3>
				<ul class="mt-2 divide-y divide-border text-sm">
					{#each timeline.interestPayments as p (p.id)}
						<li class="flex flex-wrap items-baseline justify-between gap-3 py-1.5">
							<span class="text-text">
								{formatDate(p.date)} ·
								<a class="underline" href={resolve(`/zahlungen?tx=${encodeURIComponent(p.id)}`)}
									>{p.text || t('loans.direction.interest')}</a
								>
								{#if p.part}
									<span class="ml-1 text-xs text-faint">{t('loans.paid.part')}</span>
								{/if}
								{#if p.unpriced}
									<span class="ml-1 text-xs text-warning">{t('loans.noRate')}</span>
								{/if}
							</span>
							<span class="font-mono tabular-nums" data-testid="loan-interest-paid-amount"
								>{money(p.cents)}</span
							>
						</li>
					{/each}
					<li class="flex items-baseline justify-between gap-3 py-1.5 font-medium text-heading">
						<span>{t('loans.paid.sum')}</span>
						<span class="font-mono tabular-nums" data-testid="loan-interest-paid-sum"
							>{money(timeline.interestPaidCents)}</span
						>
					</li>
				</ul>
				<p class="mt-1 text-xs text-faint">{t('loans.paid.how')}</p>
			</div>
		{/if}

		<div class="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-3">
			<button
				type="button"
				class={button}
				disabled={downloading !== null}
				onclick={() => downloadPdf(account)}
				data-testid="loan-pdf">{t('loans.pdf.button')}</button
			>
			<span class="text-xs text-faint" data-testid="loan-pdf-number"
				>{t('loans.pdf.number', { number: loanAccountNumber(period, lender) })}</span
			>
		</div>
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
