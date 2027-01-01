<script>
	import { loanAccounts } from '#lib/loans/accounts.js';
	import { lacksRateOrigin } from '#lib/assets/rate-origin.js';
	import { quantityText } from '#lib/assets/valuation.js';
	import { onMount } from 'svelte';
	import FirstSyncHint from '#lib/sync/FirstSyncHint.svelte';
	import { addressBook, payeeName, walletParties } from '#lib/bank/payee.js';
	import { booksByYear, shownYear } from '#lib/year/year.svelte.js';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import TransactionDetail from '#lib/TransactionDetail.svelte';
	import ReceiptPeek from '#lib/ReceiptPeek.svelte';
	import { canPeek, createPeek, peekHandlers } from '#lib/receipts/peek.js';
	import { receiptLine, receiptVendor } from '#lib/receipts/view.js';
	import {
		app,
		currentStore,
		refreshNow,
		runMatchingNow,
		writePending
	} from '#lib/session.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import {
		accountLabel,
		sortedAccounts,
		displayPurpose,
		formatBookingTime,
		formatTxAmount,
		txDirection,
		groupByDay,
		matchesSearch,
		monthSummaries
	} from '#lib/bank/format.js';
	import { coverageBadge, isTxCovered, matchesOfTx } from '#lib/matching/view.js';
	import { cleanMatchingSettings } from '#lib/matching/classify.js';
	import { graceWait, localDay } from '#lib/matching/grace.js';
	import { isBookingConfirmed } from '#lib/booking/suggest.js';
	import { isWalletSource } from '#lib/wallets/chains.js';
	import { FLOW_KEYS, flowKey } from '#lib/dashboard/totals.js';
	import { relatedIndex } from '#lib/matching/related.js';
	import { tradeArrow, tradeSides, tradeSideWhat } from '#lib/exchanges/trades.js';
	import {
		removeTestBookings,
		TEST_ACCOUNT,
		TEST_COUNTERPARTY,
		TEST_PURPOSE,
		testBookings
	} from '#lib/sample/test-bookings.js';
	import { upsertAccount } from '#lib/bank/import.js';
	import AiMark from '#lib/AiMark.svelte';
	import ExportMenu from '#lib/zahlungen/ExportMenu.svelte';
	import AiCostHint from '#lib/AiCostHint.svelte';
	import AccountSuggestRow from '#lib/booking/AccountSuggestRow.svelte';
	import FeeGroupRow from '#lib/booking/FeeGroupRow.svelte';
	import {
		isFeeGroup,
		itemConfirmed,
		itemCovered,
		itemMatches,
		withFeeGroups
	} from '#lib/booking/fee-groups.js';
	import {
		MAX_LIST_ASSIST,
		askForList,
		listAssist,
		stopListAssist,
		toAsk
	} from '#lib/booking/list-assist.svelte.js';
	import { searchAccounts } from '#lib/booking/skr03.js';
	import { createBridgeClient, pairedWith } from '#lib/bridge/client.js';
	import { readBridgeRecord } from '#lib/bridge-connection/record.js';
	import { keepView, startView } from '#lib/zahlungen/view.js';
	import { incomingToCheck } from '#lib/receipts/invoice-afterwards.js';
	import { booksZone } from '#lib/holdings/books-day.js';
	import { transitAccounts } from '#lib/booking/chart.js';

	/** @typedef {{ id: string, bookedOn: string, counterparty?: string, purpose?: string, amountCents?: number, currency?: string, accountId?: string, source?: string, receiptId?: string | null, noReceipt?: any, booking?: any, importChange?: any }} Tx */

	// What the last visit showed, while these books are open (zahlungen/view.js);
	// a link that says what to show starts from the default.
	const start = startView(currentStore(), new URLSearchParams(page.url.search));
	// An account removed since is no choice any more.
	let accountId = $state(app.accounts.some((a) => a.id === start.accountId) ? start.accountId : '');
	/** The account's statement of the open month is being drawn. */
	let statementBusy = $state(false);
	/** @type {string | null} why there is no statement to hand out */
	let statementNote = $state(null);

	/**
	 * The chosen account's statement of the open month as a PDF: the same file, with the
	 * same number, as in the month's export (export/account-statement.js). Loaded on the
	 * click, so the PDF code is not part of this page.
	 */
	async function downloadStatement() {
		if (!accountId || !month || statementBusy) return;
		statementBusy = true;
		statementNote = null;
		try {
			const { accountStatement, accountStatementFile } = await import(
				'#lib/export/account-statement.js'
			);
			const [{ transferCosts }, { costMethodOf, holdingsSettings }] = await Promise.all([
				import('#lib/holdings/transfers.js'),
				import('#lib/holdings/settings.js')
			]);
			const statement = accountStatement({
				month,
				accountId,
				transactions: app.transactions,
				accounts: app.accounts,
				receipts: app.receipts,
				matches: app.matches,
				classifications: app.classifications,
				timeZone: booksZone(app.holdingsSettings),
				// Geldtransit as the chart names it (SKR 04: 1460), as on the export page (#1256).
				transitAccounts: transitAccounts(app.chart),
				// The interest part of a split loan payment, as the export books it (#1258).
				loanInterestAccount: loanAccounts(app.datevSettings, app.chart).saved?.accrued ?? '',
				// An own crypto transfer stands at cost, as the export books it (#1234).
				transfers: transferCosts(
					{
						transactions: app.transactions,
						accounts: app.accounts,
						classifications: app.classifications
					},
					{
						method: costMethodOf(app.datevSettings, app.holdingsSettings),
						scope: holdingsSettings(app.holdingsSettings).scope
					}
				)
			});
			if (!statement) {
				statementNote = t('zahlungen.statement.none');
				return;
			}
			const { bytes, fileName } = await accountStatementFile(statement);
			const { saveFile } = await import('#lib/ui/save-file.js');
			saveFile(new Blob([/** @type {BlobPart} */ (bytes)], { type: 'application/pdf' }), fileName);
		} catch (e) {
			statementNote = e instanceof Error ? e.message : String(e);
		} finally {
			statementBusy = false;
		}
	}
	$effect(() => {
		// Another account or month: what was said about the last one no longer holds.
		void accountId;
		void month;
		statementNote = null;
	});
	let query = $state(start.query);
	/** @type {import('#lib/zahlungen/view.js').ReceiptFilter} */
	let receiptFilter = $state(start.receiptFilter);
	/** @type {string | null} a sum of Home's income and expenses card, from `?fluss=` */
	let flow = $state(null);
	/** @type {string | null} */
	let chosenMonth = $state(start.chosenMonth);
	// Kept as it changes, also when nothing matches: the buttons show the count.
	$effect(() => {
		keepView(currentStore(), { receiptFilter, accountId, chosenMonth, query });
	});

	let transactions = $derived(/** @type {Tx[]} */ (/** @type {unknown} */ (app.transactions)));
	let accountsById = $derived(new Map(app.accounts.map((a) => [a.id, a])));
	// Names for payments and the two sides of crypto bookings (bank/payee.js).
	let book = $derived(addressBook(app));
	// Each exchange trade leg's other leg: "Tausch → 128 USDC".
	let sides = $derived(tradeSides(transactions));
	// Bookings that belong together (matching/related.js): a mark on the row.
	let relatedById = $derived(relatedIndex(transactions, app.classifications));

	/**
	 * The year shown (year/year.js), account and search, but not the receipt
	 * filter: its buttons count both ways. Relations and trade sides look at
	 * every year: the other side of a transfer may lie in the one before.
	 */
	/** @param {Tx} tx */
	const coveredTx = (tx) => isTxCovered(tx, app.classifications);
	/**
	 * A wallet's network fees of a month are one row (booking/fee-groups.js, #1043):
	 * grouped before the search and the filters, so each counts a group once.
	 */
	let found = $derived.by(() => {
		const index = booksByYear();
		const year = shownYear();
		const scoped = transactions.filter(
			(tx) =>
				index.txYear(tx) === year &&
				(!accountId || tx.accountId === accountId) &&
				(!flow || flowKey(tx, app.classifications[String(tx.id)]) === flow)
		);
		return /** @type {Tx[]} */ (
			withFeeGroups(scoped, { covered: coveredTx }).filter((item) =>
				itemMatches(item, query, matchesSearch, feeGroupWords(item))
			)
		);
	});
	// Fake tokens stay out of the list and its counts, under a filter of their own
	// that says how many there are: nothing is gone.
	const isFake = (/** @type {Tx} */ tx) => app.classifications[tx.id]?.kind === 'token-spam';
	let fakeTokens = $derived(found.filter(isFake));
	let searched = $derived(fakeTokens.length ? found.filter((tx) => !isFake(tx)) : found);
	/** What a group is called, for the search: the network fees, its wallet. @param {any} item */
	function feeGroupWords(item) {
		if (!isFeeGroup(item)) return [];
		return [t('zahlungen.feeGroup.search'), feeGroupWallet(item)];
	}
	/** @param {any} group */
	function feeGroupWallet(group) {
		const account = accountsById.get(group.accountId);
		return account ? accountLabel(account) : `${group.source} ${group.asset}`;
	}
	/** @param {Tx} tx */
	const covered = (tx) => itemCovered(tx, coveredTx);
	// What a group's "Übernehmen" wrote, for its "Rückgängig" until the page is left.
	/** @type {Record<string, import('#lib/booking/actions.js').FeeGroupUndo>} */
	let feeGroupUndos = $state({});
	/** @param {string} id @param {import('#lib/booking/actions.js').FeeGroupUndo | null} undo */
	function setFeeGroupUndo(id, undo) {
		const rest = { ...feeGroupUndos };
		delete rest[id];
		feeGroupUndos = undo ? { ...rest, [id]: undo } : rest;
	}
	let withoutReceipt = $derived(searched.filter((tx) => !covered(tx)));
	// Bookings without a confirmed account ("Konto"): the export waits for them.
	// What moved before its account was taken over, and a fake token, is not in the books: it needs none.
	const outside = (/** @type {Tx} */ tx) =>
		app.classifications[tx.id]?.kind === 'before-takeover' || isFake(tx);
	let withoutAccount = $derived(
		searched.filter((tx) => !outside(tx) && !itemConfirmed(tx, isBookingConfirmed))
	);
	// Listed under "Ohne Konto": those, and a group just confirmed – with its
	// "Rückgängig" – that the count no longer holds.
	let listedWithoutAccount = $derived(
		searched.filter((tx) => !itemConfirmed(tx, isBookingConfirmed) || feeGroupUndos[tx.id])
	);
	// Incoming payments that may still lack our invoice (#1179): without a
	// receipt, or with an Eigenbeleg standing in for one.
	let receiptsById = $derived(new Map(app.receipts.map((r) => [String(r.id), r])));
	let incomingOpen = $derived(
		searched.filter(
			(tx) =>
				!isFeeGroup(tx) &&
				incomingToCheck(tx, {
					covered: (/** @type {any} */ t) => covered(t),
					receiptOf: (id) => receiptsById.get(id)
				}) !== null
		)
	);
	// Changed in what they are on a re-import, not yet looked at (bank/import.js).
	let changed = $derived(searched.filter((tx) => tx.importChange));
	// At a rate by hand that does not say where it is from (assets/rate-origin.js).
	// Each fee of a group on its own: the origin is entered on the booking.
	let withoutRateOrigin = $derived(
		searched
			.flatMap((tx) => (isFeeGroup(tx) ? /** @type {any} */ (tx).fees : [tx]))
			.filter((/** @type {Tx} */ tx) => lacksRateOrigin(tx))
	);
	let filtered = $derived(
		receiptFilter === 'ohne'
			? withoutReceipt
			: receiptFilter === 'konto'
				? listedWithoutAccount
				: receiptFilter === 'geaendert'
					? changed
					: receiptFilter === 'eingaenge'
						? incomingOpen
						: receiptFilter === 'kursherkunft'
							? withoutRateOrigin
							: receiptFilter === 'fake'
								? fakeTokens
								: searched
	);
	// Coverage per month counts all bookings of the search, not only the filtered ones.
	let coverageByMonth = $derived(
		new Map(monthSummaries(searched, covered).map((m) => [m.month, m.coverage]))
	);
	let months = $derived(
		monthSummaries(filtered, covered).map((m) => ({
			...m,
			coverage: coverageByMonth.get(m.month) ?? m.coverage
		}))
	);
	let month = $derived(
		chosenMonth && months.some((m) => m.month === chosenMonth)
			? chosenMonth
			: (months[0]?.month ?? null)
	);
	let days = $derived(
		groupByDay(filtered.filter((tx) => String(tx.bookedOn ?? '').slice(0, 7) === month))
	);

	// "Ohne Konto": each payment's account in its row, and "✦ Konten vorschlagen"
	// for the ones the books have no suggestion for (booking/list-assist.svelte.js).
	// The model is asked through the paired bridge only; without one, no button.
	/** @type {ReturnType<typeof createBridgeClient> | null} */
	let bridgeClient = $state(null);
	let listed = $derived(
		days.flatMap((d) => /** @type {Tx[]} */ (d.items)).filter((tx) => !isFeeGroup(tx))
	);
	let byAccount = $derived(/** @type {string} */ (receiptFilter) === 'konto');
	let askable = $derived(byAccount ? toAsk(listed, app, listAssist.picks) : []);
	let accountsOut = $derived(searchAccounts('', { income: false, chart: app.chart }));
	let accountsIn = $derived(searchAccounts('', { income: true, chart: app.chart }));

	function suggestAccounts() {
		if (!bridgeClient) return;
		void askForList({
			txs: listed,
			app,
			client: bridgeClient,
			store: currentStore(),
			learnedName: (vendors) => t('booking.aiLearnedAccount', { vendors })
		});
	}

	let graceDays = $derived(cleanMatchingSettings(app.matchingSettings).graceDays);
	const today = localDay();
	/** A booking without a receipt that the matching does not ask about yet. @param {Tx} tx */
	const waitingDays = (tx) => (covered(tx) ? null : graceWait(tx, graceDays, today));

	/** @type {string | null} */
	let openId = $state(null);
	onMount(() => {
		const id = page.url.searchParams.get('tx');
		if (id) openId = id;
		const store = currentStore();
		if (store) {
			readBridgeRecord(store.settings).then((saved) => {
				if (pairedWith(saved)) {
					bridgeClient = createBridgeClient({ url: saved.url, token: saved.token ?? null });
				}
			});
		}
		// From a sum on Home (dashboard/totals.js): only the bookings it counts, all of them.
		const wanted = page.url.searchParams.get('fluss');
		if (wanted && /** @type {readonly string[]} */ (FLOW_KEYS).includes(wanted)) {
			flow = wanted;
			receiptFilter = 'alle';
		}
	});

	/** @type {Record<string, string>} */
	const coverageClass = {
		receipt: 'border-success/30 bg-success/10 text-success',
		'no-receipt': 'border-border bg-surface-2 text-text',
		'own-transfer': 'border-infra/30 bg-infra/10 text-infra-800 dark:text-infra',
		'bank-fee': 'border-border bg-surface-2 text-text',
		loan: 'border-border bg-surface-2 text-text',
		'crypto-reward': 'border-border bg-surface-2 text-text',
		'crypto-stake': 'border-border bg-surface-2 text-text',
		refund: 'border-border bg-surface-2 text-text',
		'prepaid-topup': 'border-border bg-surface-2 text-text',
		'crypto-swap': 'border-border bg-surface-2 text-text',
		'token-burn': 'border-border bg-surface-2 text-text',
		'token-migration': 'border-border bg-surface-2 text-text',
		'crypto-dust': 'border-border bg-surface-2 text-faint',
		'before-takeover': 'border-border bg-surface-2 text-faint',
		takeover: 'border-border bg-surface-2 text-text',
		'rule-ignore': 'border-border bg-surface-2 text-faint',
		'rule-private': 'border-border bg-surface-2 text-faint',
		'private-mistake': 'border-warning/40 bg-surface-2 text-warning',
		'private-repayment': 'border-border bg-surface-2 text-text',
		'outlay-repayment': 'border-border bg-surface-2 text-text'
	};

	/** @param {Tx} tx */
	function badge(tx) {
		const account = tx.accountId ? accountsById.get(tx.accountId) : null;
		if (!account) return tx.source === 'camt' ? 'CAMT' : '';
		if (account.source === 'kraken' || isWalletSource(account.source)) return account.name;
		// By the booking's own source: a statement file's account continued through Enable Banking has both.
		const via =
			account.source === 'test'
				? 'Test'
				: tx.source === 'enablebanking'
					? 'Enable Banking'
					: account.source === 'camt'
						? 'CAMT'
						: 'Hibiscus';
		return `${via} ···${account.ibanLast4}`;
	}

	// Only in development and in the E2E build.
	const showTestButton = import.meta.env.DEV || import.meta.env.VITE_E2E === 'true';

	async function addTestTransaction() {
		const store = currentStore();
		if (!store) return;
		// On the Testkonto, so it can be exported on request (sample/test-bookings.js).
		const account = await upsertAccount(store.accounts, { ...TEST_ACCOUNT });
		if (!account.testAccount) await store.accounts.put({ ...account, testAccount: true });
		await store.transactions.put({
			accountId: account.id,
			source: TEST_ACCOUNT.source,
			bookedOn: new Date().toISOString().slice(0, 10),
			counterparty: TEST_COUNTERPARTY,
			purpose: TEST_PURPOSE,
			amountCents: -1999,
			// Marked, so "Testbuchungen entfernen" finds it (sample/test-bookings.js).
			testBooking: true
		});
	}

	// Test bookings in the books – shown in every build, so real books get rid of them.
	let tests = $derived(testBookings(app.transactions));
	let removingTests = $state(false);
	async function removeTests() {
		const store = currentStore();
		if (!store) return;
		removingTests = true;
		try {
			await removeTestBookings(/** @type {any} */ (store));
			await refreshNow();
			await runMatchingNow();
		} finally {
			removingTests = false;
		}
	}

	// Hovering a payment shows the receipt linked to it, with its lens (#273):
	// the first one that can be shown, and how many more there are.
	let linkedByTx = $derived.by(() => {
		const receipts = new Map(app.receipts.map((r) => [r.id, r]));
		return new Map(
			app.transactions.flatMap((tx) => {
				const shown = matchesOfTx(tx.id, app.matches)
					.map((m) => receipts.get(m.receiptId))
					.filter((r) => r && canPeek(r));
				return shown.length
					? [
							[
								tx.id,
								{ receipt: /** @type {Record<string, any>} */ (shown[0]), more: shown.length - 1 }
							]
						]
					: [];
			})
		);
	});
	/** @type {{ receipt: Record<string, any>, anchor: HTMLElement } | null} */
	let peeked = $state(null);
	const peek = createPeek({
		onchange: (v) =>
			(peeked = /** @type {{ receipt: Record<string, any>, anchor: HTMLElement } | null} */ (v))
	});
</script>

<div class="flex flex-wrap items-center justify-between gap-4">
	<h1 class="text-2xl font-bold text-heading">{t('zahlungen.title')}</h1>
	<div class="flex flex-wrap items-center gap-3">
		{#if showTestButton}
			<button
				type="button"
				class="rounded-md border border-dashed border-faint px-3 py-1.5 text-sm text-text hover:bg-surface-2 hover:text-heading"
				disabled={writePending()}
				onclick={addTestTransaction}
				data-testid="add-test-transaction">{t('zahlungen.addTest')}</button
			>
		{/if}
		{#if app.transactions.length || app.loanSettings.lenders.length}
			<!-- The loan accounts (#1258): per lender, with the running balance. -->
			<a
				class="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-heading hover:bg-surface"
				href={resolve('/darlehen')}
				data-testid="payments-loans">{t('zahlungen.export.loans')}</a
			>
		{/if}
		{#if app.accounts.some((a) => !a.deleted)}
			<ExportMenu {accountId} />
		{/if}
	</div>
</div>

{#if tests.length}
	<div
		class="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
		role="status"
		data-testid="test-bookings-banner"
	>
		<span
			><span class="font-semibold">{t('zahlungen.tests.title', { count: tests.length })}</span>
			{t('zahlungen.tests.what')}</span
		>
		<button
			type="button"
			class="min-h-11 rounded-md border border-amber-400 px-3 font-medium hover:bg-amber-100 disabled:opacity-50 dark:border-amber-600 dark:hover:bg-amber-900"
			disabled={removingTests}
			onclick={removeTests}
			data-testid="test-bookings-remove"
			>{removingTests ? t('zahlungen.tests.removing') : t('zahlungen.tests.remove')}</button
		>
	</div>
{/if}

{#if transactions.length === 0}
	<FirstSyncHint />
	<p
		class="mt-6 rounded-lg border border-border bg-surface px-5 py-4 text-text shadow-sm"
		data-testid="transactions-empty"
	>
		{t('zahlungen.emptyBefore')}<a
			class="underline"
			href={resolve('/integrationen/[id]', { id: 'bank' })}>{t('zahlungen.emptyLink')}</a
		>{t('zahlungen.emptyAfter')}
	</p>
{:else}
	<div class="mt-4 flex flex-wrap items-center gap-3">
		<label class="sr-only" for="account-filter">{t('zahlungen.account')}</label>
		<select
			id="account-filter"
			bind:value={accountId}
			class="rounded-md border px-2 py-1.5 text-sm"
			data-testid="account-filter"
		>
			<option value="">{t('zahlungen.allAccounts')}</option>
			{#each sortedAccounts(app.accounts) as account (account.id)}
				<option value={account.id}>{accountLabel(account)}</option>
			{/each}
		</select>
		{#if accountId && month}
			<button
				type="button"
				class="rounded-md border border-border px-3 py-1.5 text-sm text-heading hover:bg-surface disabled:opacity-60"
				disabled={statementBusy}
				title={t('zahlungen.statement.title')}
				onclick={downloadStatement}
				data-testid="account-statement"
				>{statementBusy ? t('zahlungen.statement.busy') : t('zahlungen.statement.button')}</button
			>
			{#if statementNote}
				<span class="text-sm text-faint" role="status" data-testid="account-statement-note"
					>{statementNote}</span
				>
			{/if}
		{/if}
		{#if flow}
			<span
				class="inline-flex items-center gap-1 rounded-full border border-cyan-800/40 bg-surface px-3 py-1 text-sm text-heading dark:border-cyan/40"
				data-testid="flow-filter"
				data-flow={flow}
			>
				<span class="text-faint">{t('zahlungen.flow.label')}</span>
				{t(`zahlungen.flow.${flow}`)}
				<button
					type="button"
					class="ml-1 rounded-full px-1.5 text-faint hover:bg-surface-2 hover:text-heading"
					aria-label={t('zahlungen.flow.clear')}
					title={t('zahlungen.flow.clear')}
					onclick={() => (flow = null)}
					data-testid="flow-filter-clear">×</button
				>
			</span>
		{/if}
		<label class="sr-only" for="transaction-search">{t('zahlungen.search')}</label>
		<input
			id="transaction-search"
			type="search"
			bind:value={query}
			placeholder={t('zahlungen.searchPlaceholder')}
			class="min-w-48 flex-1 rounded-md border px-3 py-1.5 text-sm"
			data-testid="transaction-search"
		/>
		<div
			class="flex rounded-md border border-border bg-surface p-0.5 text-sm"
			role="group"
			aria-label={t('zahlungen.receiptFilter')}
		>
			<button
				type="button"
				class="rounded px-3 py-1 {receiptFilter === 'ohne'
					? 'bg-cyan-800 text-white dark:bg-cyan dark:text-bg'
					: 'text-text hover:text-heading'}"
				aria-pressed={receiptFilter === 'ohne'}
				onclick={() => (receiptFilter = 'ohne')}
				data-testid="filter-without-receipt"
				>{t('zahlungen.withoutReceipt', { count: withoutReceipt.length })}</button
			>
			<button
				type="button"
				class="rounded px-3 py-1 {receiptFilter === 'alle'
					? 'bg-cyan-800 text-white dark:bg-cyan dark:text-bg'
					: 'text-text hover:text-heading'}"
				aria-pressed={receiptFilter === 'alle'}
				onclick={() => (receiptFilter = 'alle')}
				data-testid="filter-all">{t('zahlungen.all', { count: searched.length })}</button
			>
			<button
				type="button"
				class="rounded px-3 py-1 {receiptFilter === 'konto'
					? 'bg-cyan-800 text-white dark:bg-cyan dark:text-bg'
					: 'text-text hover:text-heading'}"
				aria-pressed={receiptFilter === 'konto'}
				onclick={() => (receiptFilter = 'konto')}
				data-testid="filter-without-account"
				>{t('zahlungen.withoutAccount', { count: withoutAccount.length })}</button
			>
			<button
				type="button"
				class="rounded px-3 py-1 {receiptFilter === 'eingaenge'
					? 'bg-cyan-800 text-white dark:bg-cyan dark:text-bg'
					: 'text-text hover:text-heading'}"
				aria-pressed={receiptFilter === 'eingaenge'}
				onclick={() => (receiptFilter = 'eingaenge')}
				data-testid="filter-incoming-to-check"
				>{t('zahlungen.incomingToCheck', { count: incomingOpen.length })}</button
			>
			{#if changed.length || receiptFilter === 'geaendert'}
				<button
					type="button"
					class="rounded px-3 py-1 {receiptFilter === 'geaendert'
						? 'bg-cyan-800 text-white dark:bg-cyan dark:text-bg'
						: 'text-danger hover:text-heading'}"
					aria-pressed={receiptFilter === 'geaendert'}
					onclick={() => (receiptFilter = 'geaendert')}
					data-testid="filter-changed"
					>{t('zahlungen.changedFilter', { count: changed.length })}</button
				>
			{/if}
			{#if withoutRateOrigin.length || receiptFilter === 'kursherkunft'}
				<button
					type="button"
					class="rounded px-3 py-1 {receiptFilter === 'kursherkunft'
						? 'bg-cyan-800 text-white dark:bg-cyan dark:text-bg'
						: 'text-text hover:text-heading'}"
					aria-pressed={receiptFilter === 'kursherkunft'}
					onclick={() => (receiptFilter = 'kursherkunft')}
					data-testid="filter-rate-origin"
					>{t('zahlungen.rateOriginFilter', { count: withoutRateOrigin.length })}</button
				>
			{/if}
			{#if fakeTokens.length || receiptFilter === 'fake'}
				<button
					type="button"
					class="rounded px-3 py-1 {receiptFilter === 'fake'
						? 'bg-cyan-800 text-white dark:bg-cyan dark:text-bg'
						: 'text-text hover:text-heading'}"
					aria-pressed={receiptFilter === 'fake'}
					onclick={() => (receiptFilter = 'fake')}
					title={t('zahlungen.fakeTokensHint')}
					data-testid="filter-fake-tokens"
					>{t('zahlungen.fakeTokens', { count: fakeTokens.length })}</button
				>
			{/if}
		</div>
	</div>

	<div class="mt-4 grid grid-cols-1 gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
		<nav aria-label={t('zahlungen.months')}>
			<ul class="flex gap-2 overflow-x-auto pb-1 md:flex-col md:gap-1 md:overflow-visible md:pb-0">
				{#each months as m (m.month)}
					<li class="min-w-44 md:min-w-0">
						<button
							type="button"
							class="w-full rounded-md border px-3 py-2 text-left {m.month === month
								? 'border-cyan-800 bg-surface shadow-sm dark:border-cyan'
								: 'border-transparent hover:bg-surface/60'}"
							aria-current={m.month === month ? 'true' : undefined}
							onclick={() => (chosenMonth = m.month)}
							data-testid="transaction-month"
							data-month={m.month}
						>
							<span class="flex items-baseline justify-between gap-2">
								<span class="font-medium text-heading">{m.label}</span>
								<span class="text-sm text-faint tabular-nums" data-testid="month-count"
									>{m.count}</span
								>
							</span>
							<span
								class="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-border"
								role="progressbar"
								aria-label={t('zahlungen.coverage', { month: m.label })}
								aria-valuemin="0"
								aria-valuemax="100"
								aria-valuenow={m.coverage}
							>
								<span class="block h-full bg-identity" style="width: {m.coverage}%"></span>
							</span>
							<span class="mt-0.5 block text-xs text-faint"
								>{t('zahlungen.coverageText', { percent: m.coverage })}</span
							>
						</button>
					</li>
				{:else}
					<li class="px-3 py-2 text-sm text-faint">{t('zahlungen.noMatches')}</li>
				{/each}
			</ul>
		</nav>

		<section aria-label={t('zahlungen.bookings')} class="min-w-0">
			{#if byAccount && listed.length}
				<datalist id="suggest-accounts-out">
					{#each accountsOut as a (a.number)}
						<option value={a.number}>{a.number} {a.name}</option>
					{/each}
				</datalist>
				<datalist id="suggest-accounts-in">
					{#each accountsIn as a (a.number)}
						<option value={a.number}>{a.number} {a.name}</option>
					{/each}
				</datalist>
				{#if bridgeClient}
					<div
						class="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
						data-testid="suggest-accounts"
					>
						{#if listAssist.busy}
							<span class="inline-flex items-center gap-1 text-text" role="status"
								><AiMark />{t('zahlungen.suggest.asking', {
									done: listAssist.done,
									total: listAssist.total
								})}</span
							>
							<button
								type="button"
								class="rounded-md border border-border px-2 py-1 text-text hover:bg-surface-2 disabled:opacity-50"
								disabled={listAssist.stopping}
								onclick={stopListAssist}
								data-testid="suggest-accounts-stop">{t('zahlungen.suggest.stop')}</button
							>
						{:else}
							<button
								type="button"
								class="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-text hover:bg-surface-2 disabled:opacity-50"
								disabled={!askable.length || !accountsOut.length || writePending()}
								title={t('zahlungen.suggest.intro')}
								onclick={suggestAccounts}
								data-testid="suggest-accounts-ask"
								><AiMark />{t('zahlungen.suggest.ask', { count: askable.length })}</button
							>
							<AiCostHint kind="booking-assist" testid="suggest-accounts-cost" />
							{#if !askable.length}
								<span class="text-xs text-faint" data-testid="suggest-accounts-nothing"
									>{t('zahlungen.suggest.nothingToAsk')}</span
								>
							{:else if askable.length >= MAX_LIST_ASSIST}
								<span class="text-xs text-faint"
									>{t('zahlungen.suggest.capped', { max: MAX_LIST_ASSIST })}</span
								>
							{/if}
						{/if}
						{#if listAssist.error && !listAssist.busy}
							<span
								class="basis-full text-xs text-danger"
								role="alert"
								data-testid="suggest-accounts-error"
								>{t('zahlungen.suggest.failed', {
									done: listAssist.done,
									total: listAssist.total,
									error: listAssist.error
								})}</span
							>
						{/if}
					</div>
				{/if}
			{/if}
			{#each days as day (day.day)}
				<div class="mb-4" data-testid="transaction-day" data-day={day.day}>
					<h2 class="text-xs font-semibold tracking-wide text-faint uppercase">{day.label}</h2>
					<ul
						class="mt-1.5 divide-y divide-border rounded-lg border border-border bg-surface shadow-sm"
					>
						{#each day.items as tx (tx.id)}
							{#if isFeeGroup(tx)}
								<li>
									<FeeGroupRow
										group={tx}
										wallet={feeGroupWallet(tx)}
										{byAccount}
										undo={feeGroupUndos[tx.id] ?? null}
										onundo={(undo) => setFeeGroupUndo(tx.id, undo)}
										onopen={(id) => (openId = id)}
									/>
								</li>
							{:else}
								{@const cover = coverageBadge(tx, app.classifications)}
								{@const payee = payeeName(tx, book)}
								{@const parties = walletParties(tx, accountsById.get(tx.accountId ?? ''), book)}
								<li>
									<button
										type="button"
										class="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-surface-2/60 sm:flex-nowrap"
										onclick={() => (openId = tx.id)}
										{...linkedByTx.has(tx.id)
											? peekHandlers(peek, /** @type {any} */ (linkedByTx.get(tx.id)).receipt)
											: {}}
										data-tx={tx.id}
										aria-label={`${t('zahlungen.open')}: ${payee.name}`}
										data-testid="transaction"
										data-covered={cover ? 'true' : 'false'}
									>
										<span class="min-w-0 basis-full sm:flex-1 sm:basis-0">
											<span
												class="block truncate font-medium {payee.from === 'unknown'
													? 'text-faint italic'
													: 'text-heading'}"
												data-testid="payee">{payee.name}</span
											>
											{#if parties && !parties.fee}
												<span class="block truncate text-sm text-text" data-testid="parties"
													>{t('zahlungen.parties', {
														from: parties.from.label,
														to: parties.to.label
													})}</span
												>
											{/if}
											{#if tx.purpose || formatBookingTime(tx)}<span
													class="block truncate text-sm text-faint"
													title={tx.purpose}
													data-testid="purpose"
													>{#if formatBookingTime(tx)}<span
															class="tabular-nums"
															data-testid="booking-time">{formatBookingTime(tx)}</span
														>{#if tx.purpose}&nbsp;·&#32;{/if}{/if}{displayPurpose(
														tx.purpose ?? ''
													)}</span
												>{/if}
											{#if sides.get(tx.id)}
												<span class="block truncate text-sm text-text" data-testid="trade-side"
													>{t('zahlungen.trade', {
														arrow: tradeArrow(tx),
														what: tradeSideWhat(sides.get(tx.id) ?? {})
													})}</span
												>
											{/if}
											{#if tx.importChange}
												<span
													class="mt-1 mr-1 inline-block rounded border border-red-300 bg-red-50 px-1.5 py-0.5 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
													data-testid="changed-badge">{t('zahlungen.changedBadge')}</span
												>
											{/if}
											{#if !isBookingConfirmed(tx) && !outside(tx)}
												<span
													class="mt-1 mr-1 inline-block rounded border border-coral-700/40 px-1.5 py-0.5 text-xs text-coral-800 dark:border-coral/40 dark:text-coral"
													data-testid="no-account-badge">{t('zahlungen.noAccountBadge')}</span
												>
											{/if}
											{#if cover}
												<span
													class="mt-1 inline-block rounded border px-1.5 py-0.5 text-xs font-medium {coverageClass[
														cover
													]}"
													data-testid="coverage-badge"
													data-kind={cover}>{t(`matching.badge.${cover}`)}</span
												>
											{:else if waitingDays(tx) !== null}
												{@const days = waitingDays(tx)}
												<span
													class="mt-1 inline-block rounded border border-border bg-surface-2 px-1.5 py-0.5 text-xs text-faint"
													data-testid="waiting-badge"
													>{days === 1
														? t('matching.waitingOne')
														: t('matching.waiting', { days: days ?? 0 })}</span
												>
											{:else}
												<!-- The one state that asks for action gets a sign of its own, in every filter (#117). -->
												<span
													class="mt-1 inline-block rounded border border-coral-700/40 px-1.5 py-0.5 text-xs text-coral-800 dark:border-coral/40 dark:text-coral"
													data-testid="no-receipt-badge">{t('zahlungen.noReceiptBadge')}</span
												>
											{/if}
										</span>
										{#if relatedById.get(tx.id)?.length}
											{@const n = relatedById.get(tx.id)?.length ?? 0}
											<span
												class="shrink-0 text-cyan-800 dark:text-cyan"
												title={t('zahlungen.relatedMark', { count: n })}
												data-testid="related-mark"
												><svg
													width="16"
													height="16"
													viewBox="0 0 24 24"
													fill="none"
													stroke="currentColor"
													stroke-width="2"
													stroke-linecap="round"
													stroke-linejoin="round"
													role="img"
													aria-label={t('zahlungen.relatedMark', { count: n })}
													><path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1 1"
													></path><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1-1"
													></path></svg
												></span
											>
										{/if}
										{#if badge(tx)}
											<span
												class="min-w-0 truncate rounded border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-text sm:shrink-0"
												data-testid="account-badge">{badge(tx)}</span
											>
										{/if}
										<!-- The euro value, and under it what moved in the asset's own unit: 0,015 NEAR, 1,04 USDC. -->
										<span class="ml-auto flex shrink-0 flex-col items-end">
											<span
												class="font-mono whitespace-nowrap tabular-nums {txDirection(tx) < 0
													? 'text-red-700 dark:text-red-400'
													: txDirection(tx) > 0
														? 'text-emerald-700 dark:text-emerald-400'
														: 'text-heading'}"
												data-testid="amount"
											>
												{formatTxAmount(tx, app.classifications[tx.id])}
											</span>
											{#if quantityText(tx)}
												<span
													class="font-mono text-xs whitespace-nowrap text-faint tabular-nums"
													data-testid="amount-quantity">{quantityText(tx)}</span
												>
											{/if}
										</span>
									</button>
									{#if byAccount && !isBookingConfirmed(tx)}
										<AccountSuggestRow
											{tx}
											listId={(tx.amountCents ?? 0) > 0
												? 'suggest-accounts-in'
												: 'suggest-accounts-out'}
										/>
									{/if}
								</li>
							{/if}
						{/each}
					</ul>
				</div>
			{:else}
				<p class="rounded-lg border border-border bg-surface px-5 py-4 text-text shadow-sm">
					{t('zahlungen.noneForSelection')}
				</p>
			{/each}
		</section>
	</div>
{/if}

{#if openId}
	<TransactionDetail txId={openId} onclose={() => (openId = null)} onopen={(id) => (openId = id)} />
{/if}

{#if peeked}
	{@const more = linkedByTx.get(peeked.anchor.dataset.tx ?? '')?.more ?? 0}
	<ReceiptPeek
		receipt={peeked.receipt}
		anchor={peeked.anchor}
		title={receiptVendor(/** @type {any} */ (peeked.receipt))}
		detail={[
			receiptLine(/** @type {any} */ (peeked.receipt)),
			more ? t('zahlungen.detail.peek.more', { count: more }) : ''
		]
			.filter(Boolean)
			.join(' · ')}
		onenter={() => peek.stay()}
		onleave={() => peek.leave()}
		onscrolled={() => peek.scrolled()}
		onclose={() => peek.close()}
	/>
{/if}
