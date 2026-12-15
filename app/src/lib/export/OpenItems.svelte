<script>
	// "Offene Posten" (#934, step 4): invoices without a payment and payments
	// without their invoice as of a day, by month (export/open-items.js). It
	// shows; it books nothing and changes no export.
	import { resolve } from '$app/paths';
	import { formatDate, formatMoney, formatMonth } from '../bank/format.js';
	import { receiptDate, receiptVendor } from '../receipts/view.js';
	import { t } from '../i18n/index.js';
	import { monthEnd, openItems, openSums } from './open-items.js';

	/**
	 * @type {{
	 *   month: string,
	 *   receipts: Record<string, any>[],
	 *   transactions: Record<string, any>[],
	 *   matches: Record<string, any>[],
	 *   classifications: Record<string, any>,
	 *   isOwn: (r: Record<string, any>) => boolean
	 * }}
	 */
	let { month, receipts, transactions, matches, classifications, isOwn } = $props();

	/** The day chosen; the end of the export's month until one is. */
	let chosen = $state('');
	let asOf = $derived(/^\d{4}-\d{2}-\d{2}$/.test(chosen) ? chosen : monthEnd(month));
	$effect(() => {
		void month;
		chosen = '';
	});

	let items = $derived(
		openItems({ asOf, receipts, transactions, matches, classifications, isOwn })
	);
	let sums = $derived(openSums(items));

	/** @param {string} id */
	const txLink = (id) => `${resolve('/zahlungen')}?tx=${encodeURIComponent(id)}`;
	/** @param {string} id */
	const receiptLink = (id) => `${resolve('/belege')}?receipt=${encodeURIComponent(id)}`;
</script>

<section
	class="mt-4 rounded-lg border border-border bg-surface px-5 py-4 shadow-sm"
	data-testid="export-open-items"
>
	<h2 class="text-lg font-semibold text-heading">{t('export.openItems.title')}</h2>
	<p class="mt-1 text-sm text-text">{t('export.openItems.intro')}</p>
	<label class="mt-3 flex flex-wrap items-center gap-2 text-sm">
		<span class="font-medium text-heading">{t('export.openItems.asOf')}</span>
		<input
			type="date"
			class="rounded-md border px-2 py-1.5 text-sm"
			value={asOf}
			onchange={(e) => (chosen = /** @type {HTMLInputElement} */ (e.currentTarget).value)}
			data-testid="export-open-as-of"
		/>
	</label>
	{#if items.months.length === 0}
		<p class="mt-2 text-sm text-success" data-testid="export-open-none">
			{t('export.openItems.none', { day: formatDate(asOf) })}
		</p>
	{:else}
		<p class="mt-2 text-sm text-heading" data-testid="export-open-summary">
			{t('export.openItems.summary', {
				invoices: items.invoices.length,
				payable: formatMoney(sums.payable, 'EUR'),
				receivable: formatMoney(sums.receivable, 'EUR'),
				payments: items.payments.length
			})}
		</p>
		<ul class="mt-2 flex flex-col gap-2 text-sm">
			{#each items.months as m (m.month)}
				<li data-testid="export-open-month" data-month={m.month}>
					<details>
						<summary class="cursor-pointer text-heading">
							{formatMonth(m.month)}:
							{t('export.openItems.monthLine', {
								invoices: m.invoices.length,
								payments: m.payments.length
							})}
						</summary>
						<ul class="mt-1 ml-5 flex flex-col gap-0.5 text-xs text-text">
							{#each m.invoices as i (i.receipt.id)}
								<li data-testid="export-open-invoice">
									{formatDate(i.date)} · {receiptVendor(/** @type {any} */ (i.receipt))}
									{#if i.receipt.invoiceNumber}· {i.receipt.invoiceNumber}{/if}
									· {formatMoney(i.cents, i.currency)} ·
									{i.own ? t('export.openItems.receivable') : t('export.openItems.payable')}
									· <a class="underline" href={receiptLink(i.receipt.id)}>{t('export.open')}</a>
								</li>
							{/each}
							{#each m.payments as p (p.tx.id)}
								<li data-testid="export-open-payment">
									{formatDate(p.date)} · {p.tx.counterparty || '—'} ·
									{formatMoney(p.cents, p.currency)} ·
									{p.later
										? t('export.openItems.invoiceLater', {
												day: formatDate(receiptDate(/** @type {any} */ (p.later)) ?? '')
											})
										: p.advice
											? t('export.openItems.adviceOnly')
											: t('export.openItems.noInvoice')}
									· <a class="underline" href={txLink(p.tx.id)}>{t('export.open')}</a>
								</li>
							{/each}
						</ul>
					</details>
				</li>
			{/each}
		</ul>
	{/if}
</section>
