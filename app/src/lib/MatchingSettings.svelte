<script module>
	// The ledger accounts taken over from the chart since the app was opened:
	// kept beside the component, because the chart is read in on one page of
	// the settings and the accounts are looked at on another.
	/** @type {{ list: { id: string, number: string, name: string }[] }} */
	const takenFromChart = $state({ list: [] });
</script>

<script>
	import { taxKeyLabel } from './booking/tax-key-names.js';
	import { resolve } from '$app/paths';
	import { intlLocale } from '#lib/i18n/index.js';
	import { accountLabel } from './bank/format.js';
	// "Eigene Anweisungen": company names, own IBANs, rules. Stored sealed in
	// `settings` under `matching` (matching/classify.js), read by every
	// "Abgleich". And what the DATEV export needs: each bank account's ledger
	// account (on its `accounts` record) and the header values and BU keys
	// under `datev` (booking/settings.js).
	import { onMount } from 'svelte';
	import { app, currentStore, refreshNow, runMatchingNow } from './session.svelte.js';
	import { addCompanyName, forgetBankFee, rejectHolderName } from './matching/actions.js';
	import { holderNameOffers } from './matching/holder-names.js';
	import { cleanChart, decodeChartBytes, parseChart } from './booking/chart.js';
	import {
		chartCandidates,
		ledgerConflicts,
		suggestAssetLedger,
		takeLedgersFromChart
	} from './booking/ledger-match.js';
	import { loadWallets, noteAssetLedger } from './wallets/wallet-sync.js';
	import { walletChain } from './wallets/chains.js';
	import { recordEvent } from './activity/events.js';
	import { setSetting } from './store/settings.js';
	import { saveDatevChanges } from './booking/save-settings.js';
	import { costMethodOf } from './holdings/settings.js';
	import {
		YEAR_END_FIELDS,
		YEAR_END_KINDS,
		YEAR_END_PROPOSALS,
		changedProposals,
		chartNamedAccounts,
		chartSystem,
		yearEndAccounts,
		yearEndToStore
	} from './holdings/year-end-accounts.js';
	import {
		cleanMatchingSettings,
		DEFAULT_GRACE_DAYS,
		DEFAULT_PAYMENT_ACCOUNT,
		MAX_GRACE_DAYS
	} from './matching/classify.js';
	import { ulid } from './store/ids.js';
	import {
		accountsInOrder,
		cleanDatevSettings,
		LEGAL_FORMS,
		suggestedLedgerAccount
	} from './booking/settings.js';
	import {
		CLOUD_CREDITS_ACCOUNT,
		REWARD_ACCOUNT,
		catalogueAccount,
		isAccountNumber
	} from './booking/skr03.js';
	import { aliasLabel } from './matching/partners.js';
	import { list, t } from './i18n/index.js';
	import DataTable from './ui/DataTable.svelte';
	import InfoHint from './InfoHint.svelte';
	import LoanAccounts from './loans/LoanAccounts.svelte';
	import IssuerLogoSetting from './settings/IssuerLogoSetting.svelte';

	let companyText = $state('');
	let ownNamesText = $state('');
	let employeesText = $state('');
	let ibanText = $state('');
	/** @type {import('./matching/classify.js').Rule[]} */
	let rules = $state([]);

	/** @type {'counterparty' | 'purpose' | 'any'} */
	let field = $state('counterparty');
	let contains = $state('');
	/** @type {'ignore' | 'private'} */
	let action = $state('ignore');
	let reason = $state('');
	/** @type {number | string} */
	let graceDays = $state(DEFAULT_GRACE_DAYS);
	/** The account of a deposit into a payment contract (classify.js), as typed. */
	let paymentAccount = $state(DEFAULT_PAYMENT_ACCOUNT);

	/** @type {Record<string, string>} bank account id → its ledger account, as typed */
	let ledgers = $state({});
	/** When output VAT counts (#195), as cleanDatevSettings keeps it. */
	const VAT_BASES = /** @type {const} */ (['ist', 'soll']);
	let datev = $state(cleanDatevSettings(null));
	/**
	 * The DATEV settings as this page read them, or last wrote them: a save
	 * writes only what differs from these (booking/save-settings.js).
	 */
	let datevRead = cleanDatevSettings(null);
	/**
	 * The cost method of crypto disposals (#1224): the books' one setting, read
	 * by the Bestandsliste, the yearly statement and the export. FIFO unless
	 * chosen; a choice made in the Bestandsliste before is kept.
	 * @type {'fifo' | 'average'}
	 */
	let costMethod = $state('fifo');
	/** @type {'fifo' | 'average'} as last saved: a change is warned about */
	let costMethodSaved = $state('fifo');
	/** @type {string | null} */
	let invalid = $state(null);
	/**
	 * The accounts of the lines for the annual accounts (#1230): what is saved
	 * (a kind is booked only then), and the fields as shown – saved, or set
	 * before, else the proposal.
	 * @type {import('./holdings/year-end-accounts.js').YearEndAccounts}
	 */
	let yearEndSaved = $state({ realised: null, valuation: null, fx: null });
	/** @type {Record<string, Record<string, string>>} */
	let yearEndDraft = $state(/** @type {any} */ (yearEndAccounts(null, null, null).draft));
	/** @type {string | null} */
	let yearEndDone = $state(null);
	/** @type {string | null} */
	let yearEndInvalid = $state(null);
	let yearEndBusy = $state(false);
	const MONTHS = Array.from({ length: 12 }, (_, i) =>
		new Intl.DateTimeFormat(intlLocale(), { month: 'long', timeZone: 'UTC' }).format(
			new Date(Date.UTC(2026, i, 1))
		)
	);
	const TAX_KEYS = /** @type {const} */ ([
		'input19',
		'input7',
		'output19',
		'output7',
		'reverseCharge'
	]);

	let saving = $state(false);
	/** @type {string | null} */
	let saved = $state(null);

	// "Von deinen Banken gemeldet" (#29): the account holders the banks name,
	// not yet among the company names typed here, nor refused.
	let holderOffers = $derived(
		holderNameOffers({
			accounts: app.accounts,
			companyNames: lines(companyText),
			ownNames: lines(ownNamesText),
			notCompanyNames: cleanMatchingSettings(app.matchingSettings).notCompanyNames
		})
	);
	let holderBusy = $state(false);
	/** "Als Firmenname übernehmen": kept at once, and the matching runs again. @param {string} name */
	async function takeHolder(name) {
		const store = currentStore();
		if (!store) return;
		holderBusy = true;
		try {
			await addCompanyName(/** @type {any} */ (store), name);
			companyText = [...lines(companyText), name].join('\n');
			await refreshNow();
			await runMatchingNow();
		} finally {
			holderBusy = false;
		}
	}
	/** "Nicht meine Firma": not offered again. @param {string} name */
	async function refuseHolder(name) {
		const store = currentStore();
		if (!store) return;
		holderBusy = true;
		try {
			await rejectHolderName(/** @type {any} */ (store), name);
			await refreshNow();
		} finally {
			holderBusy = false;
		}
	}

	onMount(() => {
		const current = cleanMatchingSettings(app.matchingSettings);
		companyText = current.companyNames.join('\n');
		ownNamesText = current.ownNames.join('\n');
		employeesText = current.employees.join('\n');
		ibanText = current.ownIbans.join('\n');
		rules = current.rules;
		graceDays = current.graceDays;
		paymentAccount = current.paymentAccountLedger;
		datev = cleanDatevSettings(app.datevSettings);
		datevRead = cleanDatevSettings(app.datevSettings);
		costMethod = costMethodSaved = costMethodOf(app.datevSettings, app.holdingsSettings);
		const yearEnd = yearEndAccounts(app.datevSettings, app.holdingsSettings, app.chart);
		yearEndSaved = yearEnd.saved;
		yearEndDraft = /** @type {any} */ (yearEnd.draft);
		ledgers = Object.fromEntries(app.accounts.map((a) => [a.id, String(a.ledgerAccount ?? '')]));
		const store = currentStore();
		if (store)
			loadWallets(store.settings)
				.then((w) => (wallets = w))
				.catch(() => {});
		// Accounts added since the chart was read in get their ledger account too.
		takeFromChart().catch(() => {});
	});

	// The ledger accounts just taken over from the chart.
	let fromChart = $derived(takenFromChart.list);
	/** How many this page's reading of the chart gave their ledger account. */
	let tookNow = $state(0);

	/**
	 * Every account without a ledger account gets the one the chart names for
	 * it, when that is unambiguous (booking/ledger-match.js): written to the
	 * books at once, shown in the fields, and noted in the Verlauf.
	 */
	async function takeFromChart() {
		const store = currentStore();
		const current = cleanChart(app.chart);
		if (!store || !current) return;
		const taken = await takeLedgersFromChart(store, current);
		if (!taken.length) return;
		for (const x of taken) ledgers[x.id] = x.number;
		takenFromChart.list = [...takenFromChart.list, ...taken];
		tookNow += taken.length;
		await recordEvent(store.events, 'decision', {
			action: 'ledger-from-chart',
			accounts: taken.map((x) => ({ accountId: x.id, ledgerAccount: x.number }))
		});
		await refreshNow();
	}

	let bankAccounts = $derived(accountsInOrder(app.accounts));

	/** @type {import('./wallets/wallet-sync.js').Wallet[]} the own wallets, for their names in suggestions */
	let wallets = $state([]);

	// The accounts as the form has them now, so that a chart account picked for
	// one is no longer offered to another before it is saved.
	let accountsAsEdited = $derived(
		bankAccounts.map((a) => ({ ...a, ledgerAccount: (ledgers[a.id] ?? '').trim() }))
	);

	/** A wallet account's chain's own asset ('' for any other account). @param {Record<string, any>} a */
	const nativeOf = (a) => (a.kind === 'wallet' ? (walletChain(a.source)?.nativeSymbol ?? '') : '');
	/** The own wallet an asset account belongs to. @param {Record<string, any>} a */
	const walletOf = (a) =>
		a.kind === 'wallet'
			? (wallets.find((w) => w.chain === a.source && w.address === a.walletAddress) ?? null)
			: null;
	/**
	 * A number of its own for an asset account (booking/ledger-match.js), none
	 * of `reserved`.
	 *
	 * @param {Record<string, any>} a
	 * @param {string[]} [reserved]
	 */
	const suggestFor = (a, reserved = []) =>
		suggestAssetLedger({
			account: a,
			wallet: walletOf(a),
			chain: a.kind === 'wallet' ? walletChain(a.source) : null,
			wallets,
			accounts: accountsAsEdited.filter((x) => x.id !== a.id),
			chart,
			reserved
		});

	// Two assets on one ledger account (NEAR and USDC of one wallet, as an old
	// wallet's one number gave them): flagged with a number for the one that
	// moves. Nothing is changed until the person takes it and saves.
	let conflicts = $derived.by(() => {
		/** @type {string[]} */
		const reserved = [];
		return ledgerConflicts(accountsAsEdited, chart, nativeOf).map((c) => ({
			...c,
			moveAssets: [...new Set(c.move.map((a) => String(/** @type {any} */ (a).asset ?? 'EUR')))],
			move: c.move.map((a) => {
				const offer = suggestFor(a, reserved);
				if (offer) reserved.push(offer.number);
				return { account: a, offer };
			})
		}));
	});
	/** account id → the ledger account it shares with another asset, and which assets */
	let sharedBy = $derived(
		new Map(
			conflicts.flatMap((c) =>
				c.move.map((m) => [m.account.id, { number: c.number, assets: c.assets }])
			)
		)
	);
	/** What a row that shares its ledger account with another asset says. @param {Record<string, any>} a */
	const sharedText = (a) => {
		const shared = sharedBy.get(a.id);
		return shared
			? t('anweisungen.books.shared', {
					number: shared.number,
					assets: assetList(shared.assets.filter((x) => x !== (a.asset ?? 'EUR')))
				})
			: '';
	};
	/**
	 * Whether a row is offered a number of its own: an asset account without
	 * one, for which the chart offers nothing by its name.
	 *
	 * @param {Record<string, any>} a
	 */
	const wantsOffer = (a) =>
		(a.kind === 'wallet' || a.kind === 'exchange') &&
		!(ledgers[a.id] ?? '').trim() &&
		!(chart && chartCandidates(/** @type {any} */ (a), accountsAsEdited, chart).length);
	/** @param {string[]} assets */
	const assetList = (assets) =>
		assets.length > 1
			? `${assets.slice(0, -1).join(', ')} ${t('anweisungen.books.and')} ${assets.at(-1)}`
			: (assets[0] ?? '');

	// What people's links taught (matching/partners.js); wrong ones can go.
	let learned = $derived(
		(app.partners ?? []).filter((p) => !p.deleted && (p.aliases ?? []).length)
	);

	/** @param {string} id */
	async function forget(id) {
		const store = currentStore();
		if (!store) return;
		await store.partners.softDelete(id);
		await refreshNow();
	}

	// Bank fees a person taught (classify.js feeKey: account id | purpose words).
	let learnedFees = $derived(
		cleanMatchingSettings(app.matchingSettings).feeKeys.map((key) => {
			const [accountId, words] = key.split('|');
			const a = app.accounts.find((x) => x.id === accountId);
			return { key, words, account: a ? `${accountLabel(a)}` : '—' };
		})
	);

	/** @param {string} key */
	async function forgetFee(key) {
		const store = currentStore();
		if (!store) return;
		await forgetBankFee(/** @type {any} */ (store), key);
		await refreshNow();
		await runMatchingNow();
	}

	// "Kontenplan einlesen" (booking/chart.js): a preview first, stored on "Übernehmen".
	/** @type {{ parsed: import('./booking/chart.js').ParsedChart, fileName: string } | null} */
	let chartPreview = $state(null);
	/** @type {string | null} */
	let chartError = $state(null);
	let chart = $derived(cleanChart(app.chart));

	// The example from the hint as a file, made here: nothing is fetched.
	function downloadChartExample() {
		const blob = new Blob([`${t('anweisungen.chart.formats.example')}\n`], {
			type: 'text/csv;charset=utf-8'
		});
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = t('anweisungen.chart.formats.exampleFile');
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	/** @param {Event} event */
	async function readChart(event) {
		const input = /** @type {HTMLInputElement} */ (event.currentTarget);
		const file = input.files?.[0];
		input.value = '';
		chartError = null;
		chartPreview = null;
		if (!file) return;
		if (file.size > 5 * 1024 * 1024) {
			chartError = t('anweisungen.chart.tooLarge');
			return;
		}
		const parsed = parseChart(decodeChartBytes(new Uint8Array(await file.arrayBuffer())));
		if (!parsed.accounts.length) {
			chartError = t('anweisungen.chart.nothing');
			return;
		}
		chartPreview = { parsed, fileName: file.name };
	}

	async function takeChart() {
		const store = currentStore();
		if (!store || !chartPreview) return;
		await setSetting(store.settings, 'chart', {
			accounts: chartPreview.parsed.accounts,
			format: chartPreview.parsed.format,
			fileName: chartPreview.fileName,
			importedAt: new Date().toISOString()
		});
		chartPreview = null;
		await refreshNow();
		await takeFromChart();
	}

	async function dropChart() {
		const store = currentStore();
		if (!store) return;
		await setSetting(store.settings, 'chart', null);
		await refreshNow();
	}

	let bookAccounts = $derived(
		app.accounts.map((a) => `${accountLabel(a)}`).join(', ') || t('anweisungen.ownIbansNone')
	);

	/** @param {string} text */
	function lines(text) {
		return text
			.split('\n')
			.map((s) => s.trim())
			.filter(Boolean);
	}

	function addRule() {
		if (contains.trim().length < 2) return;
		rules = [
			...rules,
			{ id: ulid(), field, contains: contains.trim(), action, reason: reason.trim() }
		];
		contains = '';
		reason = '';
	}

	/** @param {string} id */
	function removeRule(id) {
		rules = rules.filter((r) => r.id !== id);
	}

	/** @param {SubmitEvent} event */
	async function save(event) {
		event.preventDefault();
		const store = currentStore();
		if (!store) return;
		invalid = null;
		const wrong = bankAccounts.find(
			(a) => (ledgers[a.id] ?? '').trim() && !isAccountNumber(ledgers[a.id])
		);
		if (wrong) {
			invalid = t('anweisungen.books.invalidLedger', {
				name: `${accountLabel(wrong)}`
			});
			return;
		}
		if (String(paymentAccount).trim() && !/^\d{4,8}$/.test(String(paymentAccount).trim())) {
			invalid = t('anweisungen.books.invalidPaymentAccount');
			return;
		}
		const ruleAccounts = [datev.rewardAccount, datev.cloudCreditsAccount].map((v) =>
			String(v ?? '').trim()
		);
		if (ruleAccounts.some((v) => v && !/^\d{4,8}$/.test(v))) {
			invalid = t('anweisungen.books.invalidRuleAccount');
			return;
		}
		saving = true;
		saved = null;
		try {
			for (const a of bankAccounts) {
				const next = (ledgers[a.id] ?? '').trim();
				if (next !== String(a.ledgerAccount ?? '')) {
					// The number only: a sync may have written the account since this page read it.
					const changed = { id: a.id, ledgerAccount: next || null };
					// A wallet keeps it for this asset only: the next sync leaves it be.
					if (a.kind === 'wallet')
						await noteAssetLedger(store, { ...$state.snapshot(a), ...changed });
					else await store.accounts.put(changed);
				}
			}
			if (bankAccounts.some((a) => a.kind === 'wallet'))
				wallets = await loadWallets(store.settings);
			if (!yearEndValid()) {
				invalid = t('anweisungen.books.yearEnd.invalid');
				return;
			}
			// The accounts of the annual accounts' lines (#1230): the kinds saved
			// before (or moved from before) keep what is typed; a kind never saved
			// stays held back – only "Konten übernehmen" saves it.
			const nextYearEnd = yearEndToStore(
				/** @type {any} */ ($state.snapshot(yearEndDraft)),
				$state.snapshot(yearEndSaved),
				[]
			);
			const keepNull =
				!cleanDatevSettings(app.datevSettings).yearEndAccounts &&
				YEAR_END_KINDS.every((k) => !nextYearEnd[k]);
			// Only what was changed on this page, over the record as stored now:
			// a field another device saved meanwhile stays. The loan accounts are
			// saved by their own group (loans/LoanAccounts.svelte).
			const written = await saveDatevChanges(
				store.settings,
				{ ...datevRead, cryptoCostMethod: costMethodSaved },
				cleanDatevSettings({
					...$state.snapshot(datev),
					cryptoCostMethod: costMethod,
					yearEndAccounts: keepNull ? null : nextYearEnd,
					loanAccounts: datevRead.loanAccounts
				})
			);
			datev = written;
			datevRead = written;
			if (!keepNull) yearEndSaved = nextYearEnd;
			costMethodSaved = costMethod;
			const value = cleanMatchingSettings({
				// Not edited here – links made by hand, learned fees, prepaid vendors,
				// "Beleg ist richtig" and whatever comes later – kept as they are.
				...cleanMatchingSettings(app.matchingSettings),
				companyNames: lines(companyText),
				ownNames: lines(ownNamesText),
				employees: lines(employeesText),
				ownIbans: lines(ibanText),
				rules: $state.snapshot(rules),
				graceDays: String(graceDays),
				paymentAccountLedger: String(paymentAccount).trim()
			});
			graceDays = value.graceDays;
			paymentAccount = value.paymentAccountLedger;
			await setSetting(store.settings, 'matching', value);
			saved = t('anweisungen.saved');
			await runMatchingNow();
		} finally {
			saving = false;
		}
	}

	/** Every account typed in the group is 4–8 digits or empty. */
	function yearEndValid() {
		return YEAR_END_KINDS.every((k) =>
			YEAR_END_FIELDS[k].every((f) => {
				const v = String(yearEndDraft[k][f] ?? '').trim();
				return !v || /^\d{4,8}$/.test(v);
			})
		);
	}

	/**
	 * "Konten übernehmen" (#1230): every kind whose two fields are filled is
	 * saved, and booked from now on; a kind with an empty field stays held back.
	 */
	async function confirmYearEnd() {
		const store = currentStore();
		if (!store) return;
		yearEndDone = null;
		yearEndInvalid = null;
		const draft = /** @type {any} */ ($state.snapshot(yearEndDraft));
		const incomplete = YEAR_END_KINDS.some((k) =>
			YEAR_END_FIELDS[k].some((f) => !String(draft[k][f] ?? '').trim())
		);
		if (!yearEndValid() || incomplete) {
			yearEndInvalid = t('anweisungen.books.yearEnd.invalid');
			if (!yearEndValid()) return;
		}
		yearEndBusy = true;
		try {
			const next = yearEndToStore(draft, $state.snapshot(yearEndSaved), YEAR_END_KINDS);
			// Only this group, and of it the kinds that changed: over the record as stored now.
			const written = await saveDatevChanges(store.settings, datevRead, {
				...datevRead,
				yearEndAccounts: next
			});
			datevRead = { ...datevRead, yearEndAccounts: written.yearEndAccounts };
			datev = cleanDatevSettings({
				...$state.snapshot(datev),
				yearEndAccounts: written.yearEndAccounts
			});
			yearEndSaved = next;
			yearEndDone = t('anweisungen.books.yearEnd.confirmed');
			await refreshNow();
		} finally {
			yearEndBusy = false;
		}
	}

	/**
	 * Where a field's value comes from while its kind is not saved: the
	 * imported chart, SKR 03 or SKR 04; '' for a number typed or set before.
	 * @param {string} kind
	 * @param {string} field
	 */
	function proposalLabel(kind, field) {
		const value = String(yearEndDraft[kind]?.[field] ?? '').trim();
		if (!value) return '';
		if (value === /** @type {any} */ (chartNamedAccounts(app.chart))[kind][field])
			return t('anweisungen.books.yearEnd.proposalChart');
		const system = chartSystem(app.chart);
		if (value === /** @type {any} */ (YEAR_END_PROPOSALS)[system][kind][field])
			return t(
				system === 'skr04'
					? 'anweisungen.books.yearEnd.proposalSkr04'
					: 'anweisungen.books.yearEnd.proposalSkr03'
			);
		return '';
	}

	/**
	 * Saved accounts that were once the proposal and no longer are (#1237):
	 * kept as saved, with a hint what is proposed now.
	 */
	let yearEndChanged = $derived(
		changedProposals(/** @type {any} */ ($state.snapshot(yearEndSaved)), app.chart)
	);

	/** @param {import('./matching/classify.js').Rule} r */
	const ruleText = (r) =>
		t('anweisungen.ruleText', {
			field: t(
				r.field === 'purpose'
					? 'anweisungen.fieldPurpose'
					: r.field === 'any'
						? 'anweisungen.fieldAny'
						: 'anweisungen.fieldCounterparty'
			),
			contains: r.contains,
			action: t(r.action === 'private' ? 'anweisungen.actionPrivate' : 'anweisungen.actionIgnore')
		}) + (r.reason ? ` (${r.reason})` : '');

	/**
	 * Which part to show: Einstellungen gives each its own page (#152 follow-up).
	 * All of them load and save together either way – a page shows a part of one
	 * form, so saving on one never drops what another holds.
	 *
	 * @type {{ section?: 'all' | 'firma' | 'abgleich' | 'gelerntes' | 'buchhaltung' | 'kontenplan' }}
	 */
	let { section = 'all' } = $props();
	/** @param {string} id */
	const show = (id) => section === 'all' || section === id;

	/** What kind of account one is, for the table of ledger accounts. @param {Record<string, any>} a */
	const accountKind = (a) =>
		t(
			`anweisungen.books.kind.${['exchange', 'wallet', 'card', 'outlay', 'travel'].includes(a.kind) ? a.kind : 'bank'}`
		);
	/** The SKR 03 placeholder counts the accounts in their own order, however the table is sorted. */
	let placeholderOf = $derived(
		new Map(bankAccounts.map((a, i) => [a.id, suggestedLedgerAccount(i)]))
	);
	let ledgerColumns = $derived([
		{
			key: 'account',
			label: t('anweisungen.books.col.account'),
			sort: (/** @type {any} */ a) => accountLabel(a)
		},
		{ key: 'kind', label: t('anweisungen.books.col.kind'), sort: accountKind },
		{
			key: 'ledger',
			label: t('anweisungen.books.ledger'),
			// By the number in the books, not the one being typed: rows stay put while typing.
			sort: (/** @type {any} */ a) => String(a.ledgerAccount ?? '')
		},
		// What the chart calls it: a column only when a chart was read in.
		...(chart
			? [
					{
						key: 'name',
						label: t('anweisungen.books.col.name'),
						sort: (/** @type {any} */ a) =>
							catalogueAccount(String(a.ledgerAccount ?? ''), chart)?.name ?? ''
					}
				]
			: [])
	]);
	let learnedColumns = $derived([
		{
			key: 'vendor',
			label: t('anweisungen.learnedCol.vendor'),
			sort: (/** @type {any} */ p) => String(p.name ?? '')
		},
		{ key: 'aliases', label: t('anweisungen.learnedCol.aliases') },
		{
			key: 'more',
			label: t('anweisungen.learnedCol.more'),
			sort: (/** @type {any} */ p) => String(p.account ?? '')
		},
		{ key: 'action', label: '', class: 'text-right' }
	]);
	/** @param {Record<string, any>} p */
	const aliasText = (p) =>
		(p.aliases ?? [])
			.map((/** @type {string} */ a) => t('language.quoted', { text: aliasLabel(a) }))
			.join(', ');

	const input = 'mt-1 rounded-md border px-2 py-1.5 text-sm';
</script>

<section
	class="mt-6 rounded-lg border border-border bg-surface px-5 py-4 shadow-sm"
	aria-labelledby="anw-h"
	data-testid="matching-settings"
>
	<h2 id="anw-h" class={section === 'all' ? 'text-lg font-semibold' : 'sr-only'}>
		{t('anweisungen.title')}
	</h2>
	{#if section === 'all'}
		<p class="mt-1 text-sm text-text">{t('anweisungen.intro')}</p>
	{/if}
	<form class="{section === 'all' ? 'mt-3' : ''} flex flex-col gap-4" onsubmit={save}>
		{#if show('firma')}
			<label class="flex scroll-mt-4 flex-col text-sm" id="firma">
				<span class="font-medium text-heading">{t('anweisungen.companyNames')}</span>
				<textarea
					class="{input} min-h-16 font-sans"
					bind:value={companyText}
					placeholder="le space UG"
					data-testid="company-names"
				></textarea>
				<span class="mt-1 text-xs text-faint">{t('anweisungen.companyHint')}</span>
			</label>
			{#each holderOffers as offer (offer.name)}
				<div
					class="-mt-2 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm"
					data-testid="holder-name-offer"
				>
					<p class="text-text">
						{t('anweisungen.holderOffer', {
							name: offer.name,
							accounts: offer.accounts.map((a) => accountLabel(a)).join(', ')
						})}
					</p>
					<div class="mt-1.5 flex flex-wrap gap-3">
						<button
							type="button"
							class="rounded-md bg-coral-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-coral-800 disabled:opacity-50"
							disabled={holderBusy}
							onclick={() => takeHolder(offer.name)}
							data-testid="holder-name-take">{t('anweisungen.holderTake')}</button
						>
						<button
							type="button"
							class="text-sm text-faint underline hover:text-heading"
							disabled={holderBusy}
							onclick={() => refuseHolder(offer.name)}
							data-testid="holder-name-refuse">{t('anweisungen.holderRefuse')}</button
						>
					</div>
				</div>
			{/each}
			<IssuerLogoSetting />
			<label class="flex flex-col text-sm">
				<span class="font-medium text-heading">{t('anweisungen.ownNames')}</span>
				<textarea
					class="{input} min-h-16 font-sans"
					bind:value={ownNamesText}
					placeholder="Erika Mustermann"
					data-testid="own-names"
				></textarea>
				<span class="mt-1 text-xs text-faint">{t('anweisungen.ownNamesHint')}</span>
			</label>
			<label class="flex flex-col text-sm">
				<span class="font-medium text-heading">{t('anweisungen.employees')}</span>
				<textarea
					class="{input} min-h-16 font-sans"
					bind:value={employeesText}
					placeholder="Max Beispiel"
					data-testid="employees"
				></textarea>
				<span class="mt-1 text-xs text-faint">{t('anweisungen.employeesHint')}</span>
			</label>
			<label class="flex flex-col text-sm">
				<span class="font-medium text-heading">{t('anweisungen.ownIbans')}</span>
				<textarea
					class="{input} min-h-16 font-mono"
					bind:value={ibanText}
					placeholder="DE00 0000 0000 0000 0000 00"
					data-testid="own-ibans"
				></textarea>
				<span class="mt-1 text-xs text-faint"
					>{t('anweisungen.ownIbansHint', { list: bookAccounts })}</span
				>
			</label>

			<label class="flex flex-col text-sm">
				<span class="font-medium text-heading">{t('anweisungen.grace')}</span>
				<span class="mt-1 flex items-center gap-2">
					<input
						type="number"
						min="0"
						max={MAX_GRACE_DAYS}
						step="1"
						class="{input} mt-0 w-20 tabular-nums"
						bind:value={graceDays}
						data-testid="grace-days"
					/>
					<span class="text-text">{t('anweisungen.graceUnit')}</span>
				</span>
				<span class="mt-1 text-xs text-faint">{t('anweisungen.graceHint')}</span>
			</label>
		{/if}

		{#if show('abgleich')}
			<fieldset class="scroll-mt-4 text-sm" id="abgleich">
				<legend class="font-medium text-heading">{t('anweisungen.rules')}</legend>
				<ul class="mt-1 divide-y divide-border" data-testid="rules">
					{#each rules as r (r.id)}
						<li class="flex items-center gap-3 py-1.5" data-testid="rule">
							<span class="flex-1 text-text">{ruleText(r)}</span>
							<button
								type="button"
								class="text-sm text-faint underline hover:text-heading"
								onclick={() => removeRule(r.id)}
								data-testid="rule-remove">{t('anweisungen.remove')}</button
							>
						</li>
					{:else}
						<li class="py-1.5 text-faint">{t('anweisungen.noRules')}</li>
					{/each}
				</ul>
				<div class="mt-2 flex flex-wrap items-end gap-2">
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.field')}</span>
						<select class={input} bind:value={field} data-testid="rule-field">
							<option value="counterparty">{t('anweisungen.fieldCounterparty')}</option>
							<option value="purpose">{t('anweisungen.fieldPurpose')}</option>
							<option value="any">{t('anweisungen.fieldAny')}</option>
						</select>
					</label>
					<label class="flex min-w-32 flex-1 flex-col">
						<span class="text-faint">{t('anweisungen.contains')}</span>
						<input class={input} bind:value={contains} data-testid="rule-contains" />
					</label>
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.action')}</span>
						<select class={input} bind:value={action} data-testid="rule-action">
							<option value="ignore">{t('anweisungen.actionIgnore')}</option>
							<option value="private">{t('anweisungen.actionPrivate')}</option>
						</select>
					</label>
					<label class="flex min-w-32 flex-1 flex-col">
						<span class="text-faint">{t('anweisungen.reason')}</span>
						<input
							class={input}
							bind:value={reason}
							placeholder={t('anweisungen.reasonPlaceholder')}
							data-testid="rule-reason"
						/>
					</label>
					<button
						type="button"
						class="rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-2 hover:text-heading disabled:opacity-50"
						onclick={addRule}
						disabled={contains.trim().length < 2}
						data-testid="rule-add">{t('anweisungen.add')}</button
					>
				</div>
			</fieldset>
		{/if}

		{#if show('gelerntes')}
			<fieldset class="scroll-mt-4 text-sm" id="gelerntes">
				<legend class="font-medium text-heading">{t('anweisungen.learnedFees')}</legend>
				<p class="mt-1 text-xs text-faint">{t('anweisungen.learnedFeesHint')}</p>
				<ul class="mt-1 divide-y divide-border" data-testid="learned-fees">
					{#each learnedFees as f (f.key)}
						<li class="flex items-center gap-3 py-1.5" data-testid="learned-fee">
							<span class="flex-1 text-text"
								><span class="font-medium text-heading">{f.account}</span> · {t('language.quoted', {
									text: f.words
								})}</span
							>
							<button
								type="button"
								class="text-sm text-faint underline hover:text-heading"
								onclick={() => forgetFee(f.key)}
								data-testid="learned-fee-forget">{t('anweisungen.forget')}</button
							>
						</li>
					{:else}
						<li class="py-1.5 text-faint">{t('anweisungen.noLearnedFees')}</li>
					{/each}
				</ul>
			</fieldset>

			<fieldset class="text-sm">
				<legend class="font-medium text-heading">{t('anweisungen.learned')}</legend>
				<p class="mt-1 text-xs text-faint">{t('anweisungen.learnedHint')}</p>
				{#snippet learnedCell(/** @type {any} */ p, /** @type {{ key: string }} */ column)}
					{#if column.key === 'vendor'}
						<span class="font-medium text-heading">{p.name}</span>
					{:else if column.key === 'aliases'}
						<span class="text-text">{aliasText(p)}</span>
					{:else if column.key === 'more'}
						{#if p.account}
							<span class="text-faint" data-testid="learned-account"
								>{t('anweisungen.books.learnedAccount', {
									account: p.taxKey
										? `${p.account} / BU ${taxKeyLabel(p.taxKey, datev.taxKeys)}`
										: p.account
								})}</span
							>
						{/if}
						{#if (p.senderDomains ?? []).length}
							<span class="block text-faint"
								>{t('anweisungen.learnedMail', { domains: p.senderDomains.join(', ') })}</span
							>
						{/if}
					{:else}
						<button
							type="button"
							class="text-sm text-faint underline hover:text-heading"
							onclick={() => forget(p.id)}
							data-testid="learned-forget">{t('anweisungen.forget')}</button
						>
					{/if}
				{/snippet}
				<DataTable
					rows={learned}
					columns={learnedColumns}
					rowKey={(p) => p.id}
					cell={learnedCell}
					search={(p) =>
						`${p.name} ${aliasText(p)} ${p.account ?? ''} ${(p.senderDomains ?? []).join(' ')}`}
					sortBy="vendor"
					empty={t('anweisungen.noLearned')}
					label={t('anweisungen.learned')}
					testid="learned-partners"
					rowTestid="learned-partner"
				/>
			</fieldset>
		{/if}

		{#if show('buchhaltung')}
			<fieldset class="scroll-mt-4 text-sm" id="buchhaltung" data-testid="books-settings">
				<legend class="font-medium text-heading">{t('anweisungen.books.title')}</legend>
				<p class="mt-1 text-xs text-faint">{t('anweisungen.books.hint')}</p>
				<p class="mt-1 text-xs text-faint">
					{chart
						? t('anweisungen.books.ledgerHintChart', { count: chart.accounts.length })
						: t('anweisungen.books.ledgerHintPlain')}
				</p>
				{#snippet ledgerCell(/** @type {any} */ a, /** @type {{ key: string }} */ column)}
					{#if column.key === 'account'}
						<span class="font-medium text-heading">{accountLabel(a)}</span>
					{:else if column.key === 'kind'}
						<span class="text-text">{accountKind(a)}</span>
					{:else if column.key === 'ledger'}
						<!-- With a chart read in, the person's own accounts are offered and
					     the SKR 03 placeholder is left out: it named other accounts. -->
						<input
							class="{input} mt-0 w-28 font-mono"
							inputmode="numeric"
							autocomplete="off"
							aria-label="{t('anweisungen.books.ledger')}: {accountLabel(a)}"
							list={chart ? 'ledger-chart' : undefined}
							bind:value={ledgers[a.id]}
							placeholder={chart ? '' : (placeholderOf.get(a.id) ?? '')}
							data-testid="ledger-account"
							data-account={a.ibanLast4}
							data-asset={a.asset ?? ''}
						/>
						{#if sharedBy.has(a.id)}
							<span class="block text-xs text-danger" data-testid="ledger-shared"
								>{sharedText(a)}</span
							>
						{:else if wantsOffer(a)}
							{@const offer = suggestFor(a)}
							{#if offer}
								<button
									type="button"
									class="mt-1 block rounded-md border border-border px-2 py-0.5 text-left text-xs text-text hover:bg-surface-2 hover:text-heading"
									onclick={() => (ledgers[a.id] = offer.number)}
									data-testid="ledger-suggestion"
									data-number={offer.number}
									>{offer.source === 'chart'
										? t('anweisungen.books.suggestion', { number: offer.number, name: offer.name })
										: t('anweisungen.books.suggestionNext', { number: offer.number })}</button
								>
							{/if}
						{/if}
					{:else}
						{#if chart && isAccountNumber(ledgers[a.id] ?? '')}
							{@const own = catalogueAccount(ledgers[a.id], chart)}
							<span
								class="block {own ? 'text-text' : 'text-danger'}"
								data-testid="ledger-account-name">{own ? own.name : t('booking.notInChart')}</span
							>
						{/if}
						{#if fromChart.some((x) => x.id === a.id && x.number === ledgers[a.id])}
							<span class="block text-xs text-heading" data-testid="ledger-from-chart"
								>{t('anweisungen.books.fromChart')}</span
							>
						{/if}
						{#if chart && !(ledgers[a.id] ?? '').trim()}
							{@const offered = chartCandidates(a, accountsAsEdited, chart)}
							{#if offered.length}
								<span class="flex flex-wrap items-center gap-1.5 text-xs text-text">
									{t('anweisungen.books.candidates')}
									{#each offered as c (c.number)}
										<button
											type="button"
											class="rounded-md border border-border px-2 py-0.5 hover:bg-surface-2 hover:text-heading"
											onclick={() => (ledgers[a.id] = c.number)}
											data-testid="ledger-candidate"
											data-number={c.number}>{c.number} {c.name}</button
										>
									{/each}
								</span>
							{/if}
						{/if}
					{/if}
				{/snippet}
				<DataTable
					rows={bankAccounts}
					columns={ledgerColumns}
					rowKey={(a) => a.id}
					cell={ledgerCell}
					search={(a) => `${accountLabel(a)} ${accountKind(a)} ${ledgers[a.id] ?? ''}`}
					filters={[
						{
							id: 'missing',
							label: t('anweisungen.books.filterMissing'),
							test: (a) => !(ledgers[a.id] ?? '').trim()
						}
					]}
					empty={t('anweisungen.books.noAccounts')}
					label={t('anweisungen.books.ledger')}
					testid="ledger-accounts"
					rowTestid="ledger-row"
				/>
				{#if conflicts.length}
					<div
						class="mt-3 rounded-md border border-danger px-3 py-2 text-xs text-text"
						role="alert"
						data-testid="ledger-conflicts"
					>
						<p class="font-medium text-danger">{t('anweisungen.books.conflicts.title')}</p>
						<ul class="mt-1 flex flex-col gap-2">
							{#each conflicts as c (c.number)}
								<li data-testid="ledger-conflict" data-number={c.number}>
									<span class="block text-heading"
										>{t('anweisungen.books.conflicts.shared', {
											assets: assetList(c.assets),
											number: c.number,
											move: assetList(c.moveAssets)
										})}</span
									>
									<span class="mt-1 flex flex-wrap gap-1.5">
										{#each c.move as m (m.account.id)}
											{#if m.offer}
												{@const offer = m.offer}
												<button
													type="button"
													class="rounded-md border border-border px-2 py-0.5 hover:bg-surface-2 hover:text-heading"
													onclick={() => (ledgers[m.account.id] = offer.number)}
													data-testid="ledger-conflict-fix"
													data-number={offer.number}
													>{t(
														offer.source === 'chart'
															? 'anweisungen.books.conflicts.fix'
															: 'anweisungen.books.conflicts.fixNext',
														{ asset: accountLabel(m.account), number: offer.number }
													)}</button
												>
											{:else}
												<span class="text-faint"
													>{t('anweisungen.books.conflicts.none', {
														asset: accountLabel(m.account)
													})}</span
												>
											{/if}
										{/each}
									</span>
								</li>
							{/each}
						</ul>
						<p class="mt-2">{t('anweisungen.books.conflicts.why')}</p>
						<p class="mt-1">{t('anweisungen.books.conflicts.months')}</p>
					</div>
				{/if}
				{#if chart}
					<datalist id="ledger-chart">
						{#each chart.accounts as c (c.number)}
							<option value={c.number}>{c.number} {c.name}</option>
						{/each}
					</datalist>
				{/if}
				<div class="mt-3 flex flex-wrap items-end gap-3">
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.books.consultant')}</span>
						<input
							class="{input} w-28 font-mono"
							inputmode="numeric"
							bind:value={datev.consultantNumber}
							data-testid="datev-consultant"
						/>
					</label>
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.books.client')}</span>
						<input
							class="{input} w-24 font-mono"
							inputmode="numeric"
							bind:value={datev.clientNumber}
							data-testid="datev-client"
						/>
					</label>
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.books.fiscalStart')}</span>
						<select
							class={input}
							bind:value={datev.fiscalYearStartMonth}
							data-testid="datev-fiscal-start"
						>
							{#each MONTHS as name, i (i)}
								<option value={i + 1}>{name}</option>
							{/each}
						</select>
					</label>
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.books.accountLength')}</span>
						<select
							class={input}
							bind:value={datev.accountLength}
							data-testid="datev-account-length"
						>
							{#each [4, 5, 6, 7, 8] as n (n)}
								<option value={n}>{n}</option>
							{/each}
						</select>
					</label>
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.books.accountChart')}</span>
						<select class={input} bind:value={datev.accountChart} data-testid="datev-account-chart">
							<option value="">{t('anweisungen.books.accountChartNone')}</option>
							<option value="03">SKR 03</option>
							<option value="04">SKR 04</option>
						</select>
					</label>
				</div>
				<div class="mt-3 flex flex-wrap items-end gap-3">
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.books.legalForm')}</span>
						<select class={input} bind:value={datev.legalForm} data-testid="datev-legal-form">
							<option value="">{t('anweisungen.books.legalFormUnset')}</option>
							{#each LEGAL_FORMS as f (f)}
								<option value={f}>{t(`anweisungen.books.legalForms.${f}`)}</option>
							{/each}
						</select>
					</label>
					{#if datev.legalForm === 'corporation'}
						<label class="flex flex-col">
							<span class="text-faint">{t('anweisungen.books.shareholderAccount')}</span>
							<input
								class="{input} w-28 font-mono"
								inputmode="numeric"
								bind:value={datev.shareholderAccount}
								data-testid="datev-shareholder-account"
							/>
						</label>
					{/if}
				</div>
				<p class="mt-1 text-xs text-faint">{t('anweisungen.books.legalFormHint')}</p>
				<!-- The private share of telephone and internet bills (booking/private-share.js). -->
				<p class="mt-3 text-text">{t('anweisungen.books.privateShare')}</p>
				<div class="mt-1 flex flex-wrap items-end gap-3">
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.books.privateShareLandline')}</span>
						<input
							class="{input} w-20 font-mono"
							inputmode="numeric"
							bind:value={datev.privateShare.landline}
							data-testid="datev-share-landline"
						/>
					</label>
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.books.privateShareMobile')}</span>
						<input
							class="{input} w-20 font-mono"
							inputmode="numeric"
							bind:value={datev.privateShare.mobile}
							data-testid="datev-share-mobile"
						/>
					</label>
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.books.privateShareAccount')}</span>
						<input
							class="{input} w-28 font-mono"
							inputmode="numeric"
							bind:value={datev.privateShare.account}
							data-testid="datev-share-account"
						/>
					</label>
				</div>
				<p class="mt-1 text-xs text-faint">{t('anweisungen.books.privateShareHint')}</p>
				<label class="mt-3 flex flex-col">
					<span class="text-faint">{t('anweisungen.books.suspenseAccount')}</span>
					<input
						class="{input} w-28 font-mono"
						inputmode="numeric"
						bind:value={datev.suspenseAccount}
						data-testid="datev-suspense-account"
					/>
				</label>
				<p class="mt-1 text-xs text-faint">{t('anweisungen.books.suspenseHint')}</p>
				<!-- Crypto disposals (#1224): the cost method and where the realised result goes. -->
				<p class="mt-3 text-text">{t('anweisungen.books.crypto.title')}</p>
				<div class="mt-1 flex flex-wrap items-end gap-3">
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.books.crypto.method')}</span>
						<select class={input} bind:value={costMethod} data-testid="datev-cost-method">
							<option value="fifo">{t('bestaende.method.fifo')}</option>
							<option value="average">{t('bestaende.method.average')}</option>
						</select>
					</label>
				</div>
				{#if costMethod !== costMethodSaved}
					<p class="mt-1 text-xs text-warning" data-testid="datev-cost-method-warning">
						{t('anweisungen.books.crypto.methodChanged')}
					</p>
				{/if}
				<p class="mt-1 text-xs text-faint">{t('anweisungen.books.crypto.hint')}</p>
				<!-- The accounts of the lines for the annual accounts (#1230): one place, one rule –
				     prefilled with a proposal, booked only once saved. -->
				<div
					class="mt-3 scroll-mt-4 rounded-md border border-border p-3"
					id="jahresabschluss"
					data-testid="year-end-accounts"
				>
					<p class="font-medium text-heading">{t('anweisungen.books.yearEnd.title')}</p>
					<p class="mt-1 text-xs text-faint">{t('anweisungen.books.yearEnd.intro')}</p>
					{#each YEAR_END_KINDS as kind (kind)}
						<div
							class="mt-3"
							data-testid="year-end-kind"
							data-kind={kind}
							data-saved={yearEndSaved[kind] ? 'yes' : 'no'}
						>
							<p class="text-text">
								{t(`anweisungen.books.yearEnd.${kind}`)}
								<span
									class="ml-1 text-xs {yearEndSaved[kind] ? 'text-success' : 'text-warning'}"
									data-testid="year-end-state"
									>{yearEndSaved[kind]
										? t('anweisungen.books.yearEnd.saved')
										: t('anweisungen.books.yearEnd.held')}</span
								>
							</p>
							<div class="mt-1 flex flex-wrap items-start gap-3">
								{#each YEAR_END_FIELDS[kind] as field (field)}
									<label class="flex flex-col">
										<span class="text-faint">{t(`anweisungen.books.yearEnd.${field}`)}</span>
										<input
											class="{input} w-28 font-mono"
											inputmode="numeric"
											list={chart ? 'ledger-chart' : undefined}
											bind:value={yearEndDraft[kind][field]}
											data-testid="year-end-{kind}-{field}"
										/>
										{#if !yearEndSaved[kind] && proposalLabel(kind, field)}
											<span class="mt-0.5 text-xs text-faint" data-testid="year-end-proposal"
												>{proposalLabel(kind, field)}</span
											>
										{/if}
									</label>
								{/each}
							</div>
							{#each yearEndChanged.filter((c) => c.kind === kind) as c (c.field)}
								<p
									class="mt-1 text-xs text-warning"
									role="note"
									data-testid="year-end-changed"
									data-field={c.field}
								>
									{t(`anweisungen.books.yearEnd.changed.${kind}`, {
										account: c.account,
										proposal: c.proposal
									})}
									{t('anweisungen.books.yearEnd.changed.keep')}
								</p>
							{/each}
							{#if kind !== 'fx'}
								<p class="mt-1 text-xs text-faint">
									{t(`anweisungen.books.yearEnd.${kind}Note`)}
								</p>
							{/if}
						</div>
					{/each}
					<p class="mt-2 text-xs text-faint">{t('anweisungen.books.yearEnd.exported')}</p>
					<div class="mt-2 flex flex-wrap items-center gap-3">
						<button
							type="button"
							class="rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-2 hover:text-heading disabled:opacity-50"
							onclick={confirmYearEnd}
							disabled={yearEndBusy}
							data-testid="year-end-confirm">{t('anweisungen.books.yearEnd.confirm')}</button
						>
						{#if yearEndDone}
							<span class="text-xs text-success" role="status" data-testid="year-end-done"
								>{yearEndDone}</span
							>
						{/if}
					</div>
					{#if yearEndInvalid}
						<p class="mt-1 text-xs text-warning" data-testid="year-end-invalid">
							{yearEndInvalid}
						</p>
					{/if}
				</div>
				<LoanAccounts chartList={chart ? 'ledger-chart' : undefined} />
				<label class="mt-3 flex min-h-11 items-center gap-2">
					<input
						type="checkbox"
						bind:checked={datev.invoiceBookings}
						data-testid="datev-invoice-bookings"
					/>
					<span>{t('anweisungen.books.invoiceBookings')}</span>
				</label>
				{#if datev.invoiceBookings}
					<div class="mt-1 flex flex-wrap items-end gap-3">
						<label class="flex flex-col">
							<span class="text-faint">{t('anweisungen.books.creditorAccount')}</span>
							<input
								class="{input} w-28 font-mono"
								inputmode="numeric"
								bind:value={datev.creditorAccount}
								data-testid="datev-creditor-account"
							/>
						</label>
						<label class="flex flex-col">
							<span class="text-faint">{t('anweisungen.books.debtorAccount')}</span>
							<input
								class="{input} w-28 font-mono"
								inputmode="numeric"
								bind:value={datev.debtorAccount}
								data-testid="datev-debtor-account"
							/>
						</label>
					</div>
					<p class="mt-1 text-xs text-faint" data-testid="datev-personal-hint">
						{t('anweisungen.books.personalAccountHint', {
							length: datev.accountLength,
							digits: Number(datev.accountLength) + 1,
							debtor: '1'.padEnd(Number(datev.accountLength) + 1, '0'),
							creditor: '7'.padEnd(Number(datev.accountLength) + 1, '0')
						})}
					</p>
				{/if}
				<p class="mt-1 text-xs text-faint">{t('anweisungen.books.invoiceBookingsHint')}</p>
				<label class="mt-3 flex flex-col">
					<span class="text-faint">{t('anweisungen.books.paymentAccount')}</span>
					<input
						class="{input} w-28 font-mono"
						inputmode="numeric"
						bind:value={paymentAccount}
						placeholder={DEFAULT_PAYMENT_ACCOUNT}
						data-testid="payment-contract-account"
					/>
				</label>
				<p class="mt-1 text-xs text-faint">{t('anweisungen.books.paymentAccountHint')}</p>
				<div class="mt-3 flex flex-wrap items-end gap-3">
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.books.rewardAccount')}</span>
						<input
							class="{input} w-28 font-mono"
							inputmode="numeric"
							bind:value={datev.rewardAccount}
							placeholder={REWARD_ACCOUNT}
							data-testid="datev-reward-account"
						/>
					</label>
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.books.cloudCreditsAccount')}</span>
						<input
							class="{input} w-28 font-mono"
							inputmode="numeric"
							bind:value={datev.cloudCreditsAccount}
							placeholder={CLOUD_CREDITS_ACCOUNT}
							data-testid="datev-cloud-credits-account"
						/>
					</label>
				</div>
				<p class="mt-1 text-xs text-faint">{t('anweisungen.books.ruleAccountsHint')}</p>
				<div class="mt-3 flex flex-wrap items-end gap-3">
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.books.vatPeriod')}</span>
						<select class={input} bind:value={datev.vatPeriod} data-testid="datev-vat-period">
							<option value="quarter">{t('anweisungen.books.vatPeriods.quarter')}</option>
							<option value="month">{t('anweisungen.books.vatPeriods.month')}</option>
						</select>
					</label>
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.books.ownVatId')}</span>
						<input
							class="{input} w-40 font-mono"
							autocomplete="off"
							bind:value={datev.ownVatId}
							placeholder="DE…"
							data-testid="datev-own-vat-id"
						/>
					</label>
					<label class="flex flex-col">
						<span class="text-faint">{t('anweisungen.books.vatBasis')}</span>
						<select class={input} bind:value={datev.vatBasis} data-testid="datev-vat-basis">
							{#each VAT_BASES as basis (basis)}
								<option value={basis}>{t(`anweisungen.books.vatBases.${basis}`)}</option>
							{/each}
						</select>
					</label>
					<label class="flex min-h-11 items-center gap-2">
						<input
							type="checkbox"
							bind:checked={datev.smallBusiness}
							data-testid="datev-small-business"
						/>
						<span>{t('anweisungen.books.smallBusiness')}</span>
					</label>
				</div>
				<p class="mt-1 text-xs text-faint">{t('anweisungen.books.vatHint')}</p>
				<p class="mt-1 text-xs text-faint">{t('anweisungen.books.numbersHint')}</p>
				<p class="mt-1 text-xs text-faint">{t('anweisungen.books.accountLengthHint')}</p>
				<p class="mt-1 text-xs text-faint">{t('anweisungen.books.accountChartHint')}</p>
				<p class="mt-3 text-text">{t('anweisungen.books.taxKeys')}</p>
				<div class="mt-1 flex flex-wrap items-end gap-3">
					{#each TAX_KEYS as k (k)}
						<label class="flex flex-col">
							<span class="text-faint"
								>{t(`anweisungen.books.${k}`)}{k === 'reverseCharge'
									? ` (${t('anweisungen.books.reverseChargeHint')})`
									: ''}</span
							>
							<input
								class="{input} w-20 font-mono"
								inputmode="numeric"
								bind:value={datev.taxKeys[k]}
								data-testid="datev-key-{k}"
							/>
						</label>
					{/each}
				</div>
				<p class="mt-1 text-xs text-faint">{t('anweisungen.books.taxKeysHint')}</p>
			</fieldset>
		{/if}

		{#if show('kontenplan')}
			<fieldset class="scroll-mt-4 text-sm" id="kontenplan" data-testid="chart">
				<legend class="flex items-center gap-1.5 font-medium text-heading">
					{t('anweisungen.chart.title')}
					<InfoHint
						label={t('anweisungen.chart.formats.label')}
						testid="chart-formats"
						idPrefix="chart-formats"
						interactive
						width="w-80"
					>
						<span class="block font-semibold text-heading"
							>{t('anweisungen.chart.formats.title')}</span
						>
						<ul class="mt-1 flex list-disc flex-col gap-1 pl-4">
							{#each list('anweisungen.chart.formats.items') as line (line)}
								<li>{line}</li>
							{/each}
						</ul>
						<span class="mt-2 block text-faint">{t('anweisungen.chart.formats.exampleTitle')}</span>
						<pre
							class="mt-0.5 overflow-x-auto rounded bg-surface-2 px-2 py-1 font-mono text-[11px] leading-snug"
							data-testid="chart-formats-example">{t('anweisungen.chart.formats.example')}</pre>
						<button
							type="button"
							class="mt-1.5 text-faint underline hover:text-heading"
							onclick={downloadChartExample}
							data-testid="chart-formats-download">{t('anweisungen.chart.formats.download')}</button
						>
						<span class="mt-1.5 block text-faint">{t('anweisungen.chart.formats.check')}</span>
						<span class="mt-1.5 block text-faint">{t('anweisungen.chart.infoTitle')}</span>
					</InfoHint>
				</legend>
				<p class="mt-1 text-xs text-faint">{t('anweisungen.chart.hint')}</p>
				<details class="mt-1 text-xs text-text" data-testid="chart-how">
					<summary class="cursor-pointer text-faint underline"
						>{t('anweisungen.chart.howTitle')}</summary
					>
					<ul class="mt-1 flex list-disc flex-col gap-1 pl-5">
						{#each list('anweisungen.chart.how') as line (line)}
							<li>{line}</li>
						{/each}
					</ul>
				</details>
				{#if chart}
					<p class="mt-2 text-text" data-testid="chart-current">
						{t('anweisungen.chart.current', {
							count: chart.accounts.length,
							file: chart.fileName || '—',
							date: chart.importedAt
								? chart.importedAt.slice(0, 10).split('-').reverse().join('.')
								: '?'
						})}
						<button
							type="button"
							class="ml-2 text-sm text-faint underline hover:text-heading"
							onclick={dropChart}
							data-testid="chart-drop">{t('anweisungen.chart.drop')}</button
						>
					</p>
				{/if}
				<label
					class="mt-2 inline-block cursor-pointer rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-2 hover:text-heading"
				>
					{chart ? t('anweisungen.chart.replace') : t('anweisungen.chart.read')}
					<input
						type="file"
						accept=".csv,.txt,text/csv,text/plain"
						class="sr-only"
						onchange={readChart}
						data-testid="chart-file"
					/>
				</label>
				{#if chartError}
					<p class="mt-1 text-sm text-danger" role="alert" data-testid="chart-error">
						{chartError}
					</p>
				{/if}
				{#if chartPreview}
					<div
						class="mt-2 rounded-md border border-border bg-surface-2 px-3 py-2"
						data-testid="chart-preview"
					>
						<p class="text-text">
							{t('anweisungen.chart.found', {
								count: chartPreview.parsed.accounts.length,
								format: t(`anweisungen.chart.format.${chartPreview.parsed.format}`),
								skipped: chartPreview.parsed.skipped
							})}
						</p>
						<ul class="mt-1 font-mono text-xs text-faint">
							{#each chartPreview.parsed.accounts.slice(0, 5) as a (a.number)}
								<li>{a.number} {a.name}</li>
							{/each}
						</ul>
						<div class="mt-2 flex gap-3">
							<button
								type="button"
								class="rounded-md bg-coral-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-coral-800"
								onclick={takeChart}
								data-testid="chart-take">{t('anweisungen.chart.take')}</button
							>
							<button
								type="button"
								class="text-sm text-faint underline hover:text-heading"
								onclick={() => (chartPreview = null)}
								data-testid="chart-cancel">{t('anweisungen.chart.cancel')}</button
							>
						</div>
					</div>
				{/if}
				{#if tookNow && section === 'kontenplan'}
					<p class="mt-2 text-text" role="status" data-testid="chart-took-ledgers">
						{t('anweisungen.chart.tookLedgers', { count: tookNow })}
						<a
							class="underline hover:text-heading"
							href={resolve('/einstellungen/[id]', { id: 'buchhaltung' })}
							data-testid="chart-to-ledgers">{t('anweisungen.chart.toLedgers')}</a
						>
					</p>
				{/if}
			</fieldset>
		{/if}

		{#if section === 'all' || section === 'firma' || section === 'abgleich' || section === 'buchhaltung'}
			<div class="flex flex-wrap items-center gap-3">
				<button
					type="submit"
					class="rounded-md bg-coral-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-coral-800 disabled:cursor-not-allowed disabled:opacity-50"
					disabled={saving}
					data-testid="matching-save">{t('anweisungen.save')}</button
				>
				{#if invalid}
					<p class="text-sm text-danger" role="alert" data-testid="matching-invalid">{invalid}</p>
				{/if}
				{#if saved}
					<p class="text-sm text-heading" role="status" data-testid="matching-saved">{saved}</p>
				{/if}
			</div>
		{/if}
	</form>
</section>
