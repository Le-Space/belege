<script>
	// "Export": one month as a DATEV Buchungsstapel plus the receipts, in a
	// ZIP made here in the browser (export/build.js, loaded on the click with
	// fflate) and downloaded. Before that, the check list (export/plan.js):
	// without a confirmed account for every booking and a ledger account for
	// every bank account there is no export. And for every export the person
	// confirms that they check it themselves (#1053): kept with the text's
	// version in the sealed settings, and as HINWEIS.txt in the ZIP.
	import { saveFile } from '#lib/ui/save-file.js';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import { onMount } from 'svelte';
	import { exportChoice, monthParam } from '#lib/export/month-choice.svelte.js';
	import TechnicalNote from '#lib/TechnicalNote.svelte';
	import ReceiptPeek from '#lib/ReceiptPeek.svelte';
	import PeekLink from '#lib/receipts/PeekLink.svelte';
	import { createPeek } from '#lib/receipts/peek.js';
	import { receiptDate } from '#lib/receipts/view.js';
	import {
		app,
		currentBlobs,
		currentStore,
		pairedClient,
		refreshNow,
		runMatchingNow
	} from '#lib/session.svelte.js';
	import { yearEndDateOf } from '#lib/holdings/datev-lines.js';
	import { EXPORT_SCOPES, planMonth } from '#lib/export/plan.js';
	import { monthsOf, subjectText, transactionOf } from '#lib/conflicts/view.js';
	import { compareWithRecord, exportHistory, lastExport, recordLines } from '#lib/export/record.js';
	import { cleanDatevSettings } from '#lib/booking/settings.js';
	import { transitAccounts } from '#lib/booking/chart.js';
	import { confirmBookings } from '#lib/booking/actions.js';
	import { suggestBooking } from '#lib/booking/suggest.js';
	import { clearingAccountOf } from '#lib/travel/accounts.js';
	import { accountLabel, formatDate, formatMoney } from '#lib/bank/format.js';
	import { receiptVendor } from '#lib/receipts/view.js';
	import { intlLocale, list, t } from '#lib/i18n/index.js';
	import { releaseName } from '#lib/build-info.js';
	import ConsumptionEigenbelege from '#lib/export/ConsumptionEigenbelege.svelte';
	import OpenItems from '#lib/export/OpenItems.svelte';
	import { ownInvoiceTest } from '#lib/vat/own-invoice.js';
	import { cleanMatchingSettings } from '#lib/matching/classify.js';
	import { invoiceBookingsOf } from '#lib/export/invoice-bookings.js';
	import { costMethodOf, holdingsSettings } from '#lib/holdings/settings.js';
	import { realisedResults } from '#lib/holdings/realised.js';
	import { booksZone, inBooksDays } from '#lib/holdings/books-day.js';
	import { transferCosts } from '#lib/holdings/transfers.js';
	import { leftOutOfHoldings } from '#lib/holdings/books.js';
	import { yearEndAccounts } from '#lib/holdings/year-end-accounts.js';
	import { loanAccounts } from '#lib/loans/accounts.js';
	import { loanOpeningsShape } from '#lib/loans/lenders.js';
	import { loanYearEndLines, loanDocumentPath } from '#lib/loans/datev.js';
	import { fiscalYearOf } from '#lib/year/year.js';
	import { yearPeriod } from '#lib/export/statement.js';
	import { acknowledge } from '#lib/acknowledgments.svelte.js';
	import { ACK_TEXTS } from '#lib/acknowledgments.js';
	import { REPORT_ADDRESS, reportMailto } from '#lib/export/report.js';

	const monthFormat = $derived(
		new Intl.DateTimeFormat(intlLocale(), {
			month: 'long',
			year: 'numeric',
			timeZone: 'UTC'
		})
	);
	const monthName = $derived(
		new Intl.DateTimeFormat(intlLocale(), { month: 'long', timeZone: 'UTC' })
	);

	let months = $derived(
		[
			...new Set(
				// By the day in the books' time zone, as the plan takes it (#1236).
				inBooksDays(app.transactions, app.accounts, booksZone(app.holdingsSettings))
					.filter((tx) => !tx.deleted)
					.map((tx) => String(tx.bookedOn ?? '').slice(0, 7))
					.filter((m) => /^\d{4}-\d{2}$/.test(m))
			)
		].sort((a, b) => (a < b ? 1 : -1))
	);
	/** @type {string | null} */
	let chosen = $state(null);
	let month = $derived(chosen && months.includes(chosen) ? chosen : (months[0] ?? null));

	// The month kept (#314): from the address first, else the one chosen last
	// in this session; written back to both on every choice.
	onMount(() => {
		const wanted = monthParam(page.url.searchParams.get('month')) ?? exportChoice.month;
		if (wanted) choose(wanted);
	});

	/** @param {string} m */
	function choose(m) {
		chosen = m;
		exportChoice.month = m;
		const url = new URL(page.url.href);
		if (url.searchParams.get('month') === m) return;
		url.searchParams.set('month', m);
		replaceState(url, page.state);
	}

	let settings = $derived(cleanDatevSettings(app.datevSettings));
	/** Our own invoices (#354): receivables among the open items. */
	let isOwn = $derived(
		ownInvoiceTest({
			companyNames: cleanMatchingSettings(app.matchingSettings).companyNames,
			ownVatId: settings.ownVatId
		})
	);
	/** Two bookings for an invoice paid after its date (#934): null while the books are not set to it. */
	let invoiceBookings = $derived(invoiceBookingsOf(settings, isOwn));
	/**
	 * The realised gain or loss of each crypto disposal (#1224), by the books'
	 * cost method, in the pool the Bestandsliste values in: a line of its own.
	 */
	/**
	 * The accounts of the lines for the annual accounts (#1230): a kind whose
	 * accounts were never saved in Einstellungen → Buchhaltung is held back.
	 */
	let yearEndSaved = $derived(
		yearEndAccounts(app.datevSettings, app.holdingsSettings, app.chart).saved
	);
	let realised = $derived({
		results: realisedResults(
			{
				transactions: app.transactions,
				accounts: app.accounts,
				classifications: app.classifications
			},
			{
				method: costMethodOf(app.datevSettings, app.holdingsSettings),
				scope: holdingsSettings(app.holdingsSettings).scope,
				timeZone: booksZone(app.holdingsSettings)
			}
		),
		gain: yearEndSaved.realised?.gain ?? '',
		loss: yearEndSaved.realised?.loss ?? '',
		held: !yearEndSaved.realised
	});
	/** What every own crypto transfer is booked at: the cost of the units it moves (#1234). */
	let transfers = $derived(
		transferCosts(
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
	);
	/** Crypto bookings the holdings cannot count: costs and results are computed without them. */
	let leftOut = $derived(
		leftOutOfHoldings({
			transactions: app.transactions,
			accounts: app.accounts,
			classifications: app.classifications
		})
	);
	/** Test bookings into the package too (sample/test-bookings.js) – off unless asked for. */
	let includeTests = $state(false);
	/**
	 * The accounts' monthly statements into the package – on unless switched
	 * off; this browser remembers the choice.
	 */
	const STATEMENTS_KEY = 'belege.export.statements';
	const SUSPENSE_KEY = 'belege.export.suspense';
	/**
	 * Network fees an Akash usage statement covers as one booking (#305) – on
	 * unless switched off; this browser remembers the choice.
	 */
	const COLLECT_KEY = 'belege.export.collectFees';
	let collectFees = $state(
		(() => {
			try {
				return localStorage.getItem(COLLECT_KEY) !== 'off';
			} catch {
				return true;
			}
		})()
	);
	$effect(() => {
		try {
			localStorage.setItem(COLLECT_KEY, collectFees ? 'on' : 'off');
		} catch {
			// Not remembered: on again next time.
		}
	});
	// Only a month with an Akash usage statement has fees to collect.
	let hasFeeStatement = $derived(
		Boolean(month) &&
			app.receipts.some(
				(r) =>
					!r.deleted &&
					r.selfReceipt?.kind === 'akash-statement' &&
					String(r.documentDate ?? '').startsWith(String(month))
			)
	);
	let withStatements = $state(
		(() => {
			try {
				return localStorage.getItem(STATEMENTS_KEY) !== 'off';
			} catch {
				return true;
			}
		})()
	);
	$effect(() => {
		try {
			localStorage.setItem(STATEMENTS_KEY, withStatements ? 'on' : 'off');
		} catch {
			// Not remembered: on again next time.
		}
	});
	// Bookings without an account onto the suspense account (#323): only with one set, off by default.
	let withSuspense = $state(
		(() => {
			try {
				return localStorage.getItem(SUSPENSE_KEY) === 'on';
			} catch {
				return false;
			}
		})()
	);
	$effect(() => {
		try {
			localStorage.setItem(SUSPENSE_KEY, withSuspense ? 'on' : 'off');
		} catch {
			// Not remembered: off again next time.
		}
	});
	let suspenseAccount = $derived(withSuspense ? settings.suspenseAccount : '');
	/**
	 * Which bookings go into the package (#294): all (the default), only the
	 * crypto accounts', or only the others; this browser remembers the choice.
	 */
	const SCOPE_KEY = 'belege.export.scope';
	let scope = $state(
		/** @type {import('#lib/export/plan.js').ExportScope} */ (
			(() => {
				try {
					const kept = localStorage.getItem(SCOPE_KEY);
					return EXPORT_SCOPES.find((s) => s === kept) ?? 'all';
				} catch {
					return 'all';
				}
			})()
		)
	);
	$effect(() => {
		try {
			localStorage.setItem(SCOPE_KEY, scope);
		} catch {
			// Not remembered: all bookings again next time.
		}
	});
	/** The saved accounts of loans to the company (#1258). */
	let loanSaved = $derived(loanAccounts(app.datevSettings, app.chart).saved);
	let plan = $derived(
		month
			? planMonth({
					month,
					transactions: app.transactions,
					accounts: app.accounts,
					receipts: app.receipts,
					matches: app.matches,
					classifications: app.classifications,
					includeTests,
					withStatements,
					collectFees,
					suspenseAccount,
					// Geldtransit: 1360, or what the person's chart calls so (SKR 04 1460, #29).
					transitAccounts: transitAccounts(app.chart),
					invoiceBookings,
					scope,
					realised,
					// The day of a chain or exchange movement, where the Bestandsliste cuts (#1236).
					timeZone: booksZone(app.holdingsSettings),
					transfers,
					leftOut,
					loanInterestAccount: loanSaved?.accrued ?? ''
				})
			: null
	);
	/**
	 * The year's interest on loans to the company (#1258), for the fiscal
	 * year's last month: a line per lender, held back with the reason while a
	 * rate or the interest accounts are missing. Bank and wallet loans alike,
	 * so – as the exchange difference – not in the crypto-only package.
	 */
	let loanYearEnd = $derived.by(() => {
		const none = { lines: [], held: [], documents: [], period: null };
		if (!month || scope === 'crypto' || !app.loanSettings.lenders.length) return none;
		const date = yearEndDateOf(month, settings.fiscalYearStartMonth);
		if (!date) return none;
		const period = yearPeriod(
			Number(fiscalYearOf(date, settings.fiscalYearStartMonth)),
			settings.fiscalYearStartMonth
		);
		return {
			...loanYearEndLines({
				settings: $state.snapshot(app.loanSettings),
				transactions: inBooksDays(app.transactions, app.accounts, booksZone(app.holdingsSettings)),
				classifications: app.classifications,
				accounts: loanSaved,
				period
			}),
			period
		};
	});
	let loanShape = $derived(
		app.loanSettings.lenders.length
			? `${loanSaved?.interest ?? ''}/${loanSaved?.accrued ?? ''}/${app.loanSettings.defaultPercent ?? ''}${loanOpeningsShape(app.loanSettings.lenders)}`
			: ''
	);

	/** The loan accounts behind the interest lines, drawn as PDF/A for the ZIP. @param {Date} created */
	async function loanDocuments(created) {
		const { documents, period } = loanYearEnd;
		if (!documents.length || !period) return [];
		const { loanAccountPdf } = await import('#lib/loans/account-pdf.js');
		const company = cleanMatchingSettings(app.matchingSettings).companyNames[0] ?? '';
		/** @param {string} id */
		const accountName = (id) => {
			const a = app.accounts.find((x) => x.id === id);
			return a ? accountLabel(/** @type {any} */ (a)) : '';
		};
		const out = [];
		for (const d of documents) {
			const { bytes } = await loanAccountPdf(
				{
					lender: d.lender,
					period,
					timeline: d.timeline,
					interest: d.interest,
					defaultPercent: app.loanSettings.defaultPercent,
					accountName
				},
				{ created, company }
			);
			out.push({ path: loanDocumentPath(d.number), bytes });
		}
		return out;
	}

	/**
	 * The settings that shape the lines (#1238): kept with every export, and
	 * compared with the last one's.
	 * @type {import('#lib/export/record.js').ExportShape}
	 */
	let shape = $derived({
		scope,
		tests: plan?.testsIncluded ? 'on' : '',
		method: costMethodOf(app.datevSettings, app.holdingsSettings),
		holdingsScope: holdingsSettings(app.holdingsSettings).scope,
		realised: yearEndSaved.realised
			? `${yearEndSaved.realised.gain}/${yearEndSaved.realised.loss}`
			: '',
		valuation: yearEndSaved.valuation
			? `${yearEndSaved.valuation.writeDown}/${yearEndSaved.valuation.writeUp}`
			: '',
		fx: yearEndSaved.fx ? `${yearEndSaved.fx.gain}/${yearEndSaved.fx.loss}` : '',
		loans: loanShape,
		transit: transitAccounts(app.chart).join(','),
		suspense: suspenseAccount,
		invoiceBookings: invoiceBookings ? `${invoiceBookings.creditor}/${invoiceBookings.debtor}` : '',
		statements: withStatements ? 'on' : '',
		collectFees: collectFees ? 'on' : '',
		accountLength: String(settings.accountLength),
		fiscalYearStart: String(settings.fiscalYearStartMonth)
	});
	/** Changed on two devices at the same time and not settled: shown before the export, no lock. */
	let conflicts = $derived(app.conflicts.filter((c) => month && monthsOf(c, app).includes(month)));
	/** The month's exports so far, newest first (#1238). */
	let history = $derived(month ? exportHistory(app.events, month) : []);
	/** The last export of the same package: what the plan is compared with. */
	let last = $derived(
		month ? lastExport(app.events, month, { scope, tests: Boolean(plan?.testsIncluded) }) : null
	);
	let comparison = $derived(
		last?.record && plan
			? compareWithRecord({
					record: last.record,
					at: last.at,
					lines: recordLines(plan.lines),
					shape,
					transactions: app.transactions,
					accounts: app.accounts,
					classifications: app.classifications
				})
			: null
	);
	/**
	 * The differences in the lines of the balance-sheet date, found at the
	 * download (they need the closing rates): shown once before they go out.
	 * @type {import('#lib/export/record.js').Difference[]}
	 */
	let yearEndDifferences = $state([]);
	/** The year-end differences the person has seen: a second click exports. */
	let yearEndSeen = '';
	let differences = $derived([...(comparison?.differences ?? []), ...yearEndDifferences]);
	/** @param {'added' | 'changed' | 'removed'} what */
	const countOf = (what) => differences.filter((d) => d.what === what).length;
	const exportedAt = $derived(
		new Intl.DateTimeFormat(intlLocale(), { dateStyle: 'medium', timeStyle: 'short' })
	);
	/** @param {string} iso */
	const when = (iso) => {
		const d = new Date(iso);
		return Number.isNaN(d.getTime()) ? iso : exportedAt.format(d);
	};
	/**
	 * The line a difference is about: as planned, or as exported when it is gone.
	 * @param {import('#lib/export/record.js').Difference} d
	 */
	const lineOf = (d) =>
		/** @type {import('#lib/export/record.js').RecordedLine} */ (d.now ?? d.old);
	/** `15,00 EUR S` – the amount as the line carries it. @param {number} cents */
	const sideMoney = (cents) => `${formatMoney(Math.abs(cents))} ${cents >= 0 ? 'S' : 'H'}`;
	/**
	 * A recorded value as text.
	 * @param {import('#lib/export/record.js').RecordedLine} l
	 * @param {string} field
	 */
	const valueOf = (l, field) =>
		field === 'amountCents'
			? sideMoney(l.amountCents)
			: field === 'date'
				? formatDate(l.date)
				: String(/** @type {any} */ (l)[field] || t('export.record.empty'));
	/** Whose booking a line is, from today's books. @param {import('#lib/export/record.js').RecordedLine} l */
	const partyOf = (l) =>
		l.tx ? String(app.transactions.find((x) => x.id === l.tx)?.counterparty ?? '') : '';

	// Statements whose bookings do not lead to their closing balance (#287).
	let unreconciled = $derived(
		(plan?.statements ?? []).filter((s) => s.balances?.check?.status === 'open').map((s) => s.label)
	);
	// Unconfirmed bookings whose suggestion is automatic (transfer, fee).
	let automatic = $derived(
		(plan?.checks.unassigned ?? []).flatMap((tx) => {
			const s = suggestBooking(tx, {
				classification: app.classifications[tx.id] ?? null,
				// An advance to a traveller (#381) goes against their clearing account.
				travelClearing: clearingAccountOf(cleanDatevSettings(app.datevSettings), app.travel)
			});
			// A travel statement's lines carry their account (#213): taken over as these.
			return s.account &&
				(s.source === 'transfer' ||
					s.source === 'swap' ||
					s.source === 'fee' ||
					s.source === 'travel')
				? [{ transactionId: tx.id, account: s.account, taxKey: s.taxKey }]
				: [];
		})
	);

	/**
	 * The balance-sheet date when this month ends the fiscal year (#1221): the
	 * write-down and write-up of the crypto holdings go into its export.
	 */
	let yearEndDate = $derived(
		month ? yearEndDateOf(month, settings.fiscalYearStartMonth, scope) : null
	);

	/**
	 * The balance-sheet date's lines (#1221), computed as the holdings page
	 * computes the Bestandsliste, and a note on what went in or why not.
	 *
	 * @param {string} m
	 */
	async function yearEndFor(m) {
		const [{ yearEndLines }, { fetchClosingRates }, settingsMod, { getSetting }] =
			await Promise.all([
				import('#lib/holdings/datev-lines.js'),
				import('#lib/holdings/closing-rates.js'),
				import('#lib/holdings/settings.js'),
				import('#lib/store/settings.js')
			]);
		const store = currentStore();
		const hs = settingsMod.holdingsSettings(
			store ? await getSetting(store.settings, settingsMod.SETTINGS_KEY) : null,
			// The cost method is the books' (Einstellungen → Buchhaltung, #1224), as on the Bestände page.
			app.datevSettings
		);
		const paused = Boolean(app.network.paused);
		const books = {
			transactions: $state.snapshot(app.transactions),
			accounts: $state.snapshot(app.accounts),
			classifications: $state.snapshot(app.classifications)
		};
		try {
			const out = await yearEndLines({
				month: m,
				startMonth: settings.fiscalYearStartMonth,
				scope,
				books,
				settings: hs,
				accounts: yearEndSaved.valuation,
				realised: yearEndSaved.realised,
				fetchRates: async (assets, cutoff, manual) =>
					fetchClosingRates({
						client: paused ? null : await pairedClient(),
						paused,
						assets,
						cutoff,
						manual,
						pegged: hs.pegged,
						books
					})
			});
			if (!out) return { lines: [], note: '' };
			if (out.blocked.length) {
				const why = out.blocked
					.map((b) => t(`bestaende.datev.blocked.${b}`, { accounts: out.noLedger.join(', ') }))
					.join(' ');
				return { lines: [], note: ` ${t('export.yearEnd.left', { number: out.list, why })}` };
			}
			return {
				lines: out.lines.map((l) => ({ key: l.key, line: l.line })),
				note: out.lines.length
					? ` ${t('export.yearEnd.added', { count: out.lines.length, number: out.list })}`
					: ''
			};
		} catch (e) {
			const why = e instanceof Error ? e.message : String(e);
			return { lines: [], note: ` ${t('export.yearEnd.failed', { error: why })}` };
		}
	}

	/** Consumption Eigenbelege of the month not made yet (#1034): a warning, no blocker. */
	let consumptionPending = $state(0);

	let busy = $state(false);
	/** @type {string | null} */
	let done = $state(null);
	/** @type {string | null} */
	let error = $state(null);

	/** The notice confirmed for this export; asked again for every one. */
	let checked = $state(false);

	$effect(() => {
		void month;
		done = null;
		error = null;
		checked = false;
		yearEndDifferences = [];
		yearEndSeen = '';
	});

	// "Fehler melden": the month, the app and the counts of the checks – never an
	// amount, a name or a purpose (export/report.js).
	let reportHref = $derived(
		plan
			? reportMailto({ month: plan.month, app: releaseName(), plan })
			: `mailto:${REPORT_ADDRESS}`
	);

	/** @param {unknown} e */
	const failed = (e) => t('export.failed', { error: e instanceof Error ? e.message : String(e) });

	async function confirmAutomatic() {
		const store = currentStore();
		if (!store || !automatic.length) return;
		busy = true;
		error = null;
		try {
			await confirmBookings(/** @type {any} */ (store), $state.snapshot(automatic));
			await refreshNow();
		} catch (e) {
			error = failed(e);
		} finally {
			busy = false;
		}
	}

	/**
	 * The lines dated at the balance-sheet date, in the fiscal year's last
	 * month: the exchange difference of bank accounts in another currency
	 * (#1222), when the holdings settings want DATEV lines for it.
	 *
	 * @param {any} store
	 * @param {import('#lib/export/plan.js').MonthPlan} p
	 */
	async function fxYearEnd(store, p) {
		const none = { lines: [], skipped: [], held: false };
		if (p.scope === 'crypto') return none;
		// Bank accounts count in the scope "bank" too, unlike the crypto lines.
		const date = yearEndDateOf(p.month, settings.fiscalYearStartMonth);
		if (!date) return none;
		const [settingsMod, { getSetting }, { fxLinesAt }, { fetchClosingRates }] = await Promise.all([
			import('#lib/holdings/settings.js'),
			import('#lib/store/settings.js'),
			import('#lib/holdings/foreign-datev.js'),
			import('#lib/holdings/closing-rates.js')
		]);
		const holdings = settingsMod.holdingsSettings(
			await getSetting(store.settings, settingsMod.SETTINGS_KEY),
			// The books' cost method, as yearEndFor and the Bestände page: the rows number alike.
			app.datevSettings
		);
		if (holdings.fx.difference !== 'datev') return none;
		const paused = Boolean(app.network.paused);
		const books = {
			transactions: $state.snapshot(app.transactions),
			accounts: $state.snapshot(app.accounts),
			classifications: $state.snapshot(app.classifications)
		};
		return fxLinesAt({
			books,
			settings: holdings,
			accounts: yearEndSaved.fx,
			date,
			fetchRates: async (assets, cutoff, manual) =>
				fetchClosingRates({
					client: paused ? null : await pairedClient(),
					paused,
					assets,
					cutoff,
					manual,
					pegged: holdings.pegged,
					books
				})
		});
	}

	async function download() {
		const store = currentStore();
		const blobs = currentBlobs();
		if (!store || !blobs || !plan || plan.blocked || !checked) return;
		busy = true;
		done = null;
		error = null;
		try {
			const release = releaseName();
			const yearEnd = yearEndDate ? await yearEndFor(plan.month) : { lines: [], note: '' };
			const fx = await fxYearEnd(store, plan);
			const loans = $state.snapshot(loanYearEnd);
			// The lines of the balance-sheet date against the last export's (#1238): they are
			// known only now. A difference is shown once; the next click exports all the same.
			if (last?.record) {
				const found = compareWithRecord({
					record: last.record,
					at: last.at,
					lines: recordLines(plan.lines, [...yearEnd.lines, ...fx.lines, ...loans.lines]),
					shape,
					transactions: $state.snapshot(app.transactions),
					accounts: $state.snapshot(app.accounts),
					yearEnd: true
				}).differences.filter((d) => (d.now ?? d.old)?.kind === 'yearEnd');
				const signature = JSON.stringify(found);
				if (found.length && signature !== yearEndSeen) {
					yearEndSeen = signature;
					yearEndDifferences = found;
					error = t('export.record.yearEndStop');
					return;
				}
				yearEndDifferences = found;
			}
			const confirmed = await acknowledge('export', { month: plan.month, app: release });
			const { runMonthExport } = await import('#lib/export/build.js');
			const created = new Date();
			const counts = {
				bookings: plan.lines.length,
				receipts: plan.receipts.length,
				statements: plan.statements.length
			};
			const { zip, fileName } = await runMonthExport({
				store,
				blobs,
				plan,
				settings,
				accounts: app.accounts,
				classifications: app.classifications,
				notice: { acknowledgedAt: confirmed.at, version: ACK_TEXTS.export, app: release },
				yearEndLines: [...yearEnd.lines, ...fx.lines, ...loans.lines],
				documents: await loanDocuments(created),
				now: () => created,
				shape: $state.snapshot(shape)
			});
			// Asked again for the next one.
			checked = false;
			yearEndDifferences = [];
			yearEndSeen = '';
			saveFile(new Blob([/** @type {BlobPart} */ (zip)], { type: 'application/zip' }), fileName);
			done =
				t('export.done', { file: fileName, ...counts }) +
				yearEnd.note +
				(loans.lines.length ? ` ${t('export.loanLines', { count: loans.lines.length })}` : '') +
				(fx.lines.length ? ` ${t('export.fxLines', { count: fx.lines.length })}` : '') +
				(fx.held ? ` ${t('export.fxHeld')}` : '') +
				(fx.skipped.length ? ` ${t('export.fxSkipped', { count: fx.skipped.length })}` : '');
			await refreshNow();
		} catch (e) {
			error = failed(e);
		} finally {
			busy = false;
		}
	}

	const loanSettingsLink = `${resolve('/einstellungen/[id]', { id: 'buchhaltung' })}#darlehen`;
	/** Where the accounts of the annual accounts' lines are saved (#1230). */
	const yearEndSettings = `${resolve('/einstellungen/[id]', { id: 'buchhaltung' })}#jahresabschluss`;
	/**
	 * The balance-sheet date's kinds this month would write but holds back
	 * (#1230): the write-down/write-up with crypto accounts in the books, the
	 * exchange difference when the Bestände settings want DATEV lines for it.
	 * @type {('valuation' | 'fx')[]}
	 */
	let yearEndHeld = $derived.by(() => {
		if (!month) return [];
		/** @type {('valuation' | 'fx')[]} */
		const out = [];
		if (yearEndDate && cryptoAccountIds.size && !yearEndSaved.valuation) out.push('valuation');
		const fxDate = scope === 'crypto' ? null : yearEndDateOf(month, settings.fiscalYearStartMonth);
		if (
			fxDate &&
			!yearEndSaved.fx &&
			holdingsSettings(app.holdingsSettings).fx.difference === 'datev'
		)
			out.push('fx');
		return out;
	});

	let cryptoAccountIds = $derived(
		new Set(
			app.accounts.filter((a) => a.kind === 'wallet' || a.kind === 'exchange').map((a) => a.id)
		)
	);
	let cryptoYears = $derived(
		[
			...new Set(
				app.transactions
					.filter((tx) => !tx.deleted && cryptoAccountIds.has(tx.accountId))
					.map((tx) => String(tx.bookedOn ?? '').slice(0, 4))
					.filter((y) => /^\d{4}$/.test(y))
			)
		].sort((a, b) => (a < b ? 1 : -1))
	);
	/** '' for all years. */
	let cryptoYear = $state('');
	/** @type {string | null} */
	let cryptoDone = $state(null);
	/** @type {string | null} */
	let cryptoError = $state(null);

	/** @param {'json' | 'csv'} kind */
	async function downloadCrypto(kind) {
		const store = currentStore();
		if (!store) return;
		cryptoDone = null;
		cryptoError = null;
		try {
			const [{ cryptoLedger, cryptoLedgerCsv }, { loadWallets }] = await Promise.all([
				import('#lib/export/crypto-ledger.js'),
				import('#lib/wallets/wallet-sync.js')
			]);
			const release = releaseName();
			const ledger = cryptoLedger({
				accounts: $state.snapshot(app.accounts),
				transactions: $state.snapshot(app.transactions),
				wallets: await loadWallets(store.settings),
				year: cryptoYear || null,
				...(release ? { generator: `Belege ${release}` } : {})
			});
			const fileName = `crypto-ledger-${cryptoYear || 'all'}-${ledger.createdAt.slice(0, 10)}.${kind}`;
			saveFile(
				kind === 'json'
					? new Blob([`${JSON.stringify(ledger, null, '\t')}\n`], { type: 'application/json' })
					: new Blob([cryptoLedgerCsv(ledger)], { type: 'text/csv;charset=utf-8' }),
				fileName
			);
			cryptoDone = t('export.crypto.done', {
				file: fileName,
				movements: ledger.movements.length,
				accounts: ledger.accounts.length
			});
		} catch (e) {
			cryptoError = failed(e);
		}
	}

	let importing = $state(false);
	/** @type {string[]} */
	let imported = $state([]);

	/** A crypto-ledger file into the books. @param {File | undefined} file */
	async function importCrypto(file) {
		const store = currentStore();
		if (!store || !file) return;
		importing = true;
		imported = [];
		cryptoDone = null;
		cryptoError = null;
		try {
			const { importCryptoLedger } = await import('#lib/export/crypto-ledger-import.js');
			const r = await importCryptoLedger({ store, text: await file.text() });
			imported = [
				t('export.crypto.imported', {
					new: r.new,
					updated: r.updated,
					skipped: r.skipped,
					accounts: r.accounts.length
				}),
				...(r.unpriced ? [t('export.crypto.unpriced', { count: r.unpriced })] : []),
				...(r.left.length
					? [
							t('export.crypto.left', {
								list: r.left
									.map((l) =>
										t('export.crypto.leftItem', { account: l.account, count: l.movements })
									)
									.join(', ')
							})
						]
					: [])
			];
			await refreshNow();
			if (r.new || r.updated) await runMatchingNow();
		} catch (e) {
			cryptoError = failed(e);
		} finally {
			importing = false;
		}
	}

	/** @param {string} id */
	const txLink = (id) => `${resolve('/zahlungen')}?tx=${encodeURIComponent(id)}`;
	/** @param {string} id */
	const receiptLink = (id) => `${resolve('/belege')}?receipt=${encodeURIComponent(id)}`;

	// The hover preview of a receipt in the check list (#273, receipts/peek.js).
	/** @type {{ receipt: Record<string, any>, anchor: HTMLElement } | null} */
	let peeked = $state(null);
	const peek = createPeek({
		onchange: (v) =>
			(peeked = /** @type {{ receipt: Record<string, any>, anchor: HTMLElement } | null} */ (v))
	});
	/** @param {Record<string, any>} tx */
	const txText = (tx) =>
		`${formatDate(tx.bookedOn)} · ${tx.counterparty || '—'} · ${formatMoney(tx.amountCents ?? 0, tx.currency)}`;
	/** @param {Record<string, any>} r */
	const receiptText = (r) =>
		[
			receiptVendor(/** @type {any} */ (r)),
			typeof r.amountCents === 'number' ? formatMoney(r.amountCents, r.currency) : ''
		]
			.filter(Boolean)
			.join(' · ');

	/** A cancelled invoice or a Storno, by its number. @param {Record<string, any>} r */
	const cancelledText = (r) => [r.invoiceNumber, receiptText(r)].filter(Boolean).join(' · ');

	const SHOWN = 5;
	const button =
		'rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-2 hover:text-heading disabled:cursor-not-allowed disabled:opacity-50';
</script>

{#snippet item(
	/** @type {string} */ kind,
	/** @type {'ok' | 'blocker' | 'warning'} */ state,
	/** @type {string} */ text,
	/** @type {{ id: string, text: string, href: string | null, receipt?: Record<string, any> }[]} */ entries
)}
	<li data-testid="export-check" data-check={kind} data-state={state}>
		<p
			class={state === 'ok'
				? 'text-success'
				: state === 'blocker'
					? 'font-medium text-danger'
					: 'text-heading'}
			data-testid="export-check-text"
		>
			{state === 'ok' ? '✓' : state === 'blocker' ? '✗' : '⚠'}
			{text}
		</p>
		{#if entries.length}
			<ul class="mt-1 ml-5 flex flex-col gap-0.5 text-xs text-text">
				{#each entries.slice(0, SHOWN) as e (e.id)}
					<li>
						{#if e.receipt && e.href}
							<PeekLink
								receipt={e.receipt}
								href={e.href}
								{peek}
								open={peeked?.receipt.id === e.id}
								class="underline"
								testid="export-check-open"
							>
								{#snippet before()}<span data-testid="export-check-receipt">{e.text} ·</span
									>{/snippet}
								{t('export.open')}
							</PeekLink>
						{:else}
							{e.text}
							{#if e.href}
								· <a class="underline" href={e.href} data-testid="export-check-open"
									>{t('export.open')}</a
								>
							{/if}
						{/if}
					</li>
				{/each}
				{#if entries.length > SHOWN}
					<li class="text-faint">{t('export.check.more', { count: entries.length - SHOWN })}</li>
				{/if}
			</ul>
		{/if}
	</li>
{/snippet}

{#if peeked}
	<ReceiptPeek
		receipt={peeked.receipt}
		anchor={peeked.anchor}
		title={receiptVendor(/** @type {any} */ (peeked.receipt))}
		detail={[
			peeked.receipt.amountCents != null
				? formatMoney(Math.abs(peeked.receipt.amountCents), peeked.receipt.currency ?? 'EUR')
				: '',
			((d) => (d ? formatDate(d) : ''))(receiptDate(/** @type {any} */ (peeked.receipt)))
		]
			.filter(Boolean)
			.join(' · ')}
		onenter={() => peek.stay()}
		onleave={() => peek.leave()}
		onscrolled={() => peek.scrolled()}
		onclose={() => peek.close()}
	/>
{/if}

<h1 class="text-2xl font-bold text-heading">{t('export.title')}</h1>
<p class="mt-2 text-text">{t('export.intro')}</p>

{#if !month || !plan}
	<p
		class="mt-6 rounded-lg border border-border bg-surface px-5 py-4 text-text shadow-sm"
		data-testid="export-empty"
	>
		{t('export.empty')}
		<a
			class="underline"
			href={resolve('/integrationen/[id]', { id: 'bank' })}
			data-testid="export-empty-link">{t('export.emptyLink')}</a
		>
	</p>
{:else}
	<section
		class="mt-4 rounded-lg border border-border bg-surface px-5 py-4 shadow-sm"
		data-testid="export-month"
	>
		<label class="flex flex-wrap items-center gap-2 text-sm">
			<span class="font-medium text-heading">{t('export.month')}</span>
			<select
				class="rounded-md border px-2 py-1.5 text-sm"
				value={month}
				onchange={(e) => choose(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}
				data-testid="export-month-select"
			>
				{#each months as m (m)}
					<option value={m}>{monthFormat.format(new Date(`${m}-01T00:00:00Z`))}</option>
				{/each}
			</select>
		</label>
		<p class="mt-2 text-sm text-text" data-testid="export-summary">
			{t('export.summary', {
				bookings: plan.bookings.length,
				lines: plan.lines.length,
				receipts: plan.receipts.length,
				statements: plan.statements.length
			})}
		</p>
		<label class="mt-2 flex flex-wrap items-center gap-2 text-sm">
			<span class="font-medium text-heading">{t('export.scope.label')}</span>
			<select
				class="rounded-md border px-2 py-1.5 text-sm"
				bind:value={scope}
				data-testid="export-scope"
			>
				{#each EXPORT_SCOPES as s (s)}
					<option value={s}>{t(`export.scope.${s}`)}</option>
				{/each}
			</select>
		</label>
		{#if scope !== 'all'}
			<p class="mt-1 text-xs text-faint" data-testid="export-scope-hint">
				{t(`export.scope.${scope}Hint`)}
			</p>
		{/if}
		<label class="mt-2 flex items-start gap-2 text-sm text-text">
			<input
				type="checkbox"
				class="mt-0.5"
				bind:checked={withStatements}
				data-testid="export-with-statements"
			/>
			<span>
				{t('export.withStatements')}
				{#if !withStatements}
					<span class="block text-xs text-faint" data-testid="export-without-statements-hint"
						>{t('export.withoutStatementsHint')}</span
					>
				{/if}
			</span>
		</label>
		{#if settings.suspenseAccount}
			<label class="mt-2 flex items-start gap-2 text-sm text-text">
				<input
					type="checkbox"
					class="mt-0.5"
					bind:checked={withSuspense}
					data-testid="export-with-suspense"
				/>
				<span>
					{t('export.withSuspense', { account: settings.suspenseAccount })}
					{#if withSuspense}
						<span class="block text-xs text-faint" data-testid="export-suspense-hint"
							>{t('export.withSuspenseHint')}</span
						>
					{/if}
				</span>
			</label>
		{/if}
		{#if invoiceBookings}
			<p class="mt-2 text-sm text-text" data-testid="export-invoice-bookings">
				{t('export.invoiceBookings', {
					creditor: invoiceBookings.creditor,
					debtor: invoiceBookings.debtor
				})}
			</p>
		{/if}
		{#if withStatements && unreconciled.length}
			<p class="mt-2 text-sm text-warning" role="status" data-testid="export-unreconciled">
				{t('export.unreconciled', { accounts: unreconciled.join(', ') })}
			</p>
		{/if}
		{#if hasFeeStatement}
			<label class="mt-2 flex items-start gap-2 text-sm text-text">
				<input
					type="checkbox"
					class="mt-0.5"
					bind:checked={collectFees}
					data-testid="export-collect-fees"
				/>
				<span>{t('export.collectFees')}</span>
			</label>
		{/if}
		<p class="mt-1 text-xs text-faint" data-testid="export-settings">
			{t('export.settings', {
				consultant: settings.consultantNumber,
				client: settings.clientNumber,
				fiscal: monthName.format(new Date(Date.UTC(2026, settings.fiscalYearStartMonth - 1, 1))),
				length: settings.accountLength
			})} ·
			<a class="underline" href={resolve('/einstellungen')}>{t('export.settingsLink')}</a>
		</p>
	</section>

	{#key month}
		<ConsumptionEigenbelege {month} onpending={(n) => (consumptionPending = n)} />
	{/key}

	<section
		class="mt-4 rounded-lg border border-border bg-surface px-5 py-4 shadow-sm"
		data-testid="export-checks"
	>
		<h2 class="text-lg font-semibold text-heading">{t('export.checks')}</h2>
		<ul class="mt-2 flex flex-col gap-3 text-sm">
			{#if plan.tests}
				<li data-testid="export-tests">
					<label class="flex items-center gap-2">
						<input type="checkbox" bind:checked={includeTests} data-testid="export-include-tests" />
						{t('export.check.tests', { count: plan.tests })}
					</label>
				</li>
			{/if}
			{#if plan.fakeTokens}
				<li class="text-faint" data-testid="export-fake-tokens">
					{t('export.check.fakeTokens', { count: plan.fakeTokens })}
				</li>
			{/if}
			{#if plan.beforeTakeovers}
				<li class="text-faint" data-testid="export-before-takeover">
					{t('export.check.beforeTakeovers', { count: plan.beforeTakeovers })}
				</li>
			{/if}
			{#if plan.sample !== 'none'}
				{@render item(
					'sample',
					plan.sample === 'mixed' ? 'blocker' : 'warning',
					plan.sample === 'mixed' ? t('export.check.sampleMixed') : t('export.check.sampleAll'),
					[]
				)}
			{/if}
			{#if plan.checks.unpriced.length}
				{@render item(
					'unpriced',
					'blocker',
					t('export.check.unpriced', { count: plan.checks.unpriced.length }),
					plan.checks.unpriced.map((tx) => ({ id: tx.id, text: txText(tx), href: txLink(tx.id) }))
				)}
			{/if}
			{#if plan.checks.rateOrigin.length}
				<!-- A rate by hand without its origin: named, never in the way of the export. -->
				{@render item(
					'rate-origin',
					'warning',
					t('export.check.rateOrigin', { count: plan.checks.rateOrigin.length }),
					plan.checks.rateOrigin.map((tx) => ({ id: tx.id, text: txText(tx), href: txLink(tx.id) }))
				)}
			{/if}
			{#if plan.checks.notInEuros.length}
				{@render item(
					'not-in-euros',
					'blocker',
					t('export.check.notInEuros', { count: plan.checks.notInEuros.length }),
					plan.checks.notInEuros.map((tx) => ({ id: tx.id, text: txText(tx), href: txLink(tx.id) }))
				)}
			{/if}
			{#if suspenseAccount && plan.checks.unassigned.length}
				<!-- On the suspense account (#323): no blocker, but to be re-booked. -->
				{@render item(
					'unassigned',
					plan.checks.suspense.length ? 'warning' : 'ok',
					plan.checks.suspense.length
						? t('export.check.suspense', {
								count: plan.checks.suspense.length,
								account: suspenseAccount
							})
						: t('export.check.unassignedOk'),
					plan.checks.suspense.map((tx) => ({ id: tx.id, text: txText(tx), href: txLink(tx.id) }))
				)}
			{:else}
				{@render item(
					'unassigned',
					plan.checks.unassigned.length ? 'blocker' : 'ok',
					plan.checks.unassigned.length
						? t('export.check.unassigned', { count: plan.checks.unassigned.length })
						: t('export.check.unassignedOk'),
					plan.checks.unassigned.map((tx) => ({ id: tx.id, text: txText(tx), href: txLink(tx.id) }))
				)}
			{/if}
			{#if automatic.length}
				<li class="ml-5">
					<button
						type="button"
						class={button}
						onclick={confirmAutomatic}
						disabled={busy}
						data-testid="export-auto-confirm"
						>{t('export.check.autoConfirm', { count: automatic.length })}</button
					>
					<p class="mt-1 text-xs text-faint">{t('export.check.autoConfirmHint')}</p>
				</li>
			{/if}
			{@render item(
				'ledger',
				plan.checks.noLedger.length || plan.checks.noBankAccount.length ? 'blocker' : 'ok',
				plan.checks.noLedger.length
					? t('export.check.noLedger', {
							list: plan.checks.noLedger.map((a) => `${accountLabel(a)}`).join(', ')
						})
					: plan.checks.noBankAccount.length
						? t('export.check.noBankAccount', { count: plan.checks.noBankAccount.length })
						: t('export.check.ledgerOk'),
				plan.checks.noBankAccount.map((tx) => ({
					id: tx.id,
					text: txText(tx),
					href: txLink(tx.id)
				}))
			)}
			{@render item(
				'missing-receipt',
				plan.checks.missingReceipt.length ? 'warning' : 'ok',
				plan.checks.missingReceipt.length
					? t('export.check.missingReceipt', { count: plan.checks.missingReceipt.length })
					: t('export.check.missingReceiptOk'),
				plan.checks.missingReceipt.map((tx) => ({
					id: tx.id,
					text: txText(tx),
					href: txLink(tx.id)
				}))
			)}
			{#if plan.invoiceChecks.invoiceEarlier.length}
				<!-- Two bookings per invoice (#934): the invoice line of these is in an earlier month's stack. -->
				{@render item(
					'invoice-earlier',
					'warning',
					t('export.check.invoiceEarlier', { count: plan.invoiceChecks.invoiceEarlier.length }),
					plan.invoiceChecks.invoiceEarlier.map((tx) => ({
						id: tx.id,
						text: txText(tx),
						href: txLink(tx.id)
					}))
				)}
			{/if}
			{#if plan.invoiceChecks.invoicePending.length}
				{@render item(
					'invoice-pending',
					'warning',
					t('export.check.invoicePending', { count: plan.invoiceChecks.invoicePending.length }),
					plan.invoiceChecks.invoicePending.map((tx) => ({
						id: tx.id,
						text: txText(tx),
						href: txLink(tx.id)
					}))
				)}
			{/if}
			{#if plan.checks.leftOut.length}
				<!-- Crypto bookings the holdings leave out: every cost of their asset lacks them. -->
				{@render item(
					'holdings-left-out',
					'warning',
					t('export.check.leftOut', { count: plan.checks.leftOut.length }),
					plan.checks.leftOut.map((tx) => ({
						id: tx.id,
						text: txText(tx),
						href: txLink(tx.id)
					}))
				)}
			{/if}
			{#if plan.checks.realisedUnknown.length}
				<!-- A crypto disposal whose acquisition cost is not known (#1224): no result line, never a guess. -->
				{@render item(
					'realised-unknown',
					'warning',
					t('export.check.realisedUnknown', { count: plan.checks.realisedUnknown.length }),
					plan.checks.realisedUnknown.map((tx) => ({
						id: tx.id,
						text: txText(tx),
						href: txLink(tx.id)
					}))
				)}
			{/if}
			{#if plan.checks.realisedHeld.length}
				<!-- The realised accounts were never saved (#1230): no result line until they are. -->
				{@render item(
					'realised-held',
					'warning',
					t('export.check.realisedHeld', { count: plan.checks.realisedHeld.length }),
					plan.checks.realisedHeld.map((tx) => ({
						id: tx.id,
						text: txText(tx),
						href: txLink(tx.id)
					}))
				)}
				<li class="-mt-1 ml-5 text-xs">
					<a class="underline" href={yearEndSettings} data-testid="export-realised-held-link"
						>{t('export.yearEndAccounts.link')}</a
					>
				</li>
			{/if}
			{#if plan.checks.transferUnknown.length}
				<!-- An own crypto transfer whose acquisition cost is not known (#1234): held back, never a guess. -->
				{@render item(
					'transfer-unknown',
					'warning',
					t('export.check.transferUnknown', { count: plan.checks.transferUnknown.length }),
					plan.checks.transferUnknown.map((tx) => ({
						id: tx.id,
						text: txText(tx),
						href: txLink(tx.id)
					}))
				)}
			{/if}
			{#if plan.checks.transferElsewhere.length}
				<!-- An own transfer with a side confirmed on another account than Geldtransit (#1256). -->
				{@render item(
					'transfer-elsewhere',
					'warning',
					t('export.check.transferElsewhere', {
						count: plan.checks.transferElsewhere.length,
						account: transitAccounts(app.chart)[0]
					}),
					plan.checks.transferElsewhere.map((tx) => ({
						id: tx.id,
						text: txText(tx),
						href: txLink(tx.id)
					}))
				)}
			{/if}
			{#if plan.checks.tradeOpen.length}
				<!-- A trade's outgoing leg whose other side is not in the books (#1256): no result. -->
				{@render item(
					'trade-open',
					'warning',
					t('export.check.tradeOpen', { count: plan.checks.tradeOpen.length }),
					plan.checks.tradeOpen.map((tx) => ({
						id: tx.id,
						text: txText(tx),
						href: txLink(tx.id)
					}))
				)}
			{/if}
			{#if plan.checks.transitAtValue.length}
				<!-- On Geldtransit, but not recognised as an own transfer (#1256): at the day's value. -->
				{@render item(
					'transit-at-value',
					'warning',
					t('export.check.transitAtValue', {
						count: plan.checks.transitAtValue.length,
						account: transitAccounts(app.chart)[0]
					}),
					plan.checks.transitAtValue.map((tx) => ({
						id: tx.id,
						text: txText(tx),
						href: txLink(tx.id)
					}))
				)}
			{/if}
			{#if plan.checks.loanSplitHeld.length}
				<!-- A loan payment with an interest part, no account of accrued interest (#1258). -->
				{@render item(
					'loan-split-held',
					'warning',
					t('export.check.loanSplitHeld', { count: plan.checks.loanSplitHeld.length }),
					plan.checks.loanSplitHeld.map((tx) => ({
						id: tx.id,
						text: txText(tx),
						href: txLink(tx.id)
					}))
				)}
			{/if}
			{#if plan.checks.openTransit.length}
				<!-- An own transfer whose other side is not in the books (#29): Geldtransit stays open. -->
				{@render item(
					'open-transit',
					'warning',
					t('export.check.openTransit', {
						count: plan.checks.openTransit.length,
						account: transitAccounts(app.chart)[0]
					}),
					plan.checks.openTransit.map((tx) => ({
						id: tx.id,
						text: txText(tx),
						href: txLink(tx.id)
					}))
				)}
			{/if}
			{@render item(
				'unlinked',
				plan.checks.unlinkedReceipts.length ? 'warning' : 'ok',
				plan.checks.unlinkedReceipts.length
					? t('export.check.unlinked', { count: plan.checks.unlinkedReceipts.length })
					: t('export.check.unlinkedOk'),
				plan.checks.unlinkedReceipts.map((r) => ({
					id: r.id,
					text: receiptText(r),
					href: receiptLink(r.id),
					receipt: r
				}))
			)}
			{#if plan.cancelled.length}
				<!-- Cancelled unpaid (#1319): both documents go in, nothing is left to do. -->
				{@render item(
					'cancelled',
					'ok',
					t('export.check.cancelled', { count: plan.cancelled.length }),
					plan.cancelled.map(({ receipt }) => ({
						id: receipt.id,
						text: cancelledText(receipt),
						href: receiptLink(receipt.id),
						receipt
					}))
				)}
			{/if}
			{#if plan.checks.cancelledPaid.length}
				{@render item(
					'cancelled-paid',
					'warning',
					t('export.check.cancelledPaid', { count: plan.checks.cancelledPaid.length }),
					plan.checks.cancelledPaid.map((r) => ({
						id: r.id,
						text: cancelledText(r),
						href: receiptLink(r.id),
						receipt: r
					}))
				)}
			{/if}
			{#if consumptionPending}
				{@render item(
					'consumption',
					'warning',
					t('export.consumption.check', { count: consumptionPending }),
					[]
				)}
			{/if}
			{#if conflicts.length}
				{@render item(
					'conflicts',
					'warning',
					t('export.check.conflicts', { count: conflicts.length }),
					conflicts.map((c) => ({
						id: `${c.collection}/${c.id}`,
						text: subjectText(c, app),
						href: c.collection === 'receipts' ? receiptLink(c.id) : txLink(transactionOf(c) ?? '')
					}))
				)}
			{/if}
			{#if plan.checks.copies.length}
				{@render item(
					'copies',
					'warning',
					t('export.check.copies', { count: plan.checks.copies.length }),
					plan.checks.copies.map((r) => ({
						id: r.id,
						text: receiptText(r),
						href: receiptLink(r.id),
						receipt: r
					}))
				)}
			{/if}
			{@render item(
				'unverified',
				plan.checks.unverified.length ? 'warning' : 'ok',
				plan.checks.unverified.length
					? t('export.check.unverified', { count: plan.checks.unverified.length })
					: t('export.check.unverifiedOk'),
				plan.checks.unverified.map((r) => ({
					id: r.id,
					text: receiptText(r),
					href: receiptLink(r.id),
					receipt: r
				}))
			)}
		</ul>

		{#if history.length}
			<div
				class="mt-4 rounded-md border border-border p-3 text-sm {differences.length
					? 'border-l-4 border-l-warning'
					: ''}"
				data-testid="export-record"
				data-state={!last ? 'unknown' : differences.length ? 'changed' : 'same'}
			>
				{#if !last}
					<p class="text-text" data-testid="export-record-unknown">
						{history.some((h) => h.record)
							? t('export.record.otherPackage')
							: t('export.record.noRecord', { date: when(history[0].at) })}
					</p>
				{:else if !differences.length}
					<p class="text-heading" data-testid="export-record-same">
						{t('export.record.same', { date: when(last.at), lines: last.lines })}
					</p>
				{:else}
					<p class="font-medium text-heading">
						{t('export.record.changedTitle', { date: when(last.at) })}
					</p>
					<p class="mt-1 text-text">
						{t('export.record.changedIntro', {
							date: when(last.at),
							added: countOf('added'),
							changed: countOf('changed'),
							removed: countOf('removed')
						})}
					</p>
					{#if comparison?.settings.length}
						<p class="mt-1 text-text" data-testid="export-record-settings">
							{t('export.record.settings', {
								list: comparison.settings.map((f) => t(`export.record.setting.${f}`)).join(', ')
							})}
						</p>
					{/if}
					<ul
						class="mt-2 max-h-80 space-y-1 overflow-y-auto"
						data-testid="export-record-differences"
					>
						{#each differences as d, i (i)}
							{@const l = lineOf(d)}
							<li data-testid="export-record-difference" data-what={d.what} data-kind={l.kind}>
								<span class="font-medium text-heading">{t(`export.record.what.${d.what}`)}:</span>
								{formatDate(l.date)} · {t(`export.record.kind.${l.kind}`)}
								{#if partyOf(l)}· {partyOf(l)}{/if}
								· {l.account} / {l.contra}
								{#if d.what === 'changed' && d.old && d.now}
									{#each d.fields as f (f)}
										<span class="block pl-4 text-text" data-field={f}>
											{t(`export.record.field.${f}`)}{#if f !== 'rest'}: {valueOf(d.old, f)} → {valueOf(
													d.now,
													f
												)}{/if}
										</span>
									{/each}
								{:else}
									· {sideMoney(l.amountCents)}
								{/if}
								{#if d.reason}
									<span class="block pl-4 text-faint" data-testid="export-record-reason"
										>{t(`export.record.reason.${d.reason}`)}</span
									>
								{/if}
							</li>
						{/each}
					</ul>
					<p class="mt-2 text-text" data-testid="export-record-again">
						{t('export.record.again')}
					</p>
				{/if}
				{#if last && yearEndDate}
					<p class="mt-1 text-xs text-faint">{t('export.record.yearEndLater')}</p>
				{/if}
				<details class="mt-2 text-xs text-text" data-testid="export-record-history">
					<summary class="cursor-pointer">
						{t('export.record.history', { count: history.length })}
					</summary>
					<ul class="mt-1 space-y-0.5">
						{#each history as h (h.id)}
							<li>
								{#if h.record}
									{t('export.record.historyLine', {
										date: when(h.at),
										scope: t(`export.scope.${h.scope}`),
										lines: h.lines,
										digest: h.record.file
									})}{#if h.tests}
										· {t('export.record.historyTests')}{/if}
								{:else}
									{t('export.record.historyOld', { date: when(h.at), lines: h.lines })}
								{/if}
							</li>
						{/each}
					</ul>
					<p class="mt-1 text-faint">{t('export.record.historyHint')}</p>
				</details>
			</div>
		{/if}

		<div
			class="mt-4 rounded-md border border-l-4 border-border border-l-warning p-3 text-sm"
			data-testid="export-notice"
		>
			<p class="font-medium text-heading">{t('export.notice.title')}</p>
			<p class="mt-1 text-text">
				{t('export.notice.text', { mail: REPORT_ADDRESS })}
			</p>
			<label class="mt-2 flex items-start gap-2 text-heading">
				<input type="checkbox" class="mt-1" bind:checked disabled={busy} data-testid="export-ack" />
				<span>{t('export.notice.ack')}</span>
			</label>
		</div>

		<div class="mt-4 flex flex-wrap items-center gap-3">
			<button
				type="button"
				class="rounded-md bg-coral-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-coral-800 disabled:cursor-not-allowed disabled:opacity-50"
				onclick={download}
				disabled={busy || plan.blocked || !checked}
				data-testid="export-download"
				>{busy
					? t('export.building')
					: history.length
						? t('export.record.exportAgain')
						: t('export.download')}</button
			>
			<a
				class="text-sm text-link underline"
				href={reportHref}
				title={t('export.report.hint')}
				data-testid="export-report">{t('export.report.button')}</a
			>
			{#if plan.blocked}
				<p class="text-sm text-faint" data-testid="export-blocked">{t('export.blocked')}</p>
			{:else if !checked && !busy}
				<p class="text-sm text-faint" data-testid="export-ack-needed">
					{t('export.notice.needed')}
				</p>
			{/if}
		</div>
		{#if yearEndDate && !done}
			<p class="mt-2 text-xs text-faint" data-testid="export-year-end">
				{t('export.yearEnd.hint', { date: formatDate(yearEndDate) })}
			</p>
		{/if}
		{#if yearEndHeld.length && !done}
			<!-- Lines of the annual accounts held back until their accounts are saved (#1230). -->
			<p class="mt-2 text-xs text-warning" data-testid="export-year-end-held">
				{t('export.yearEndAccounts.held', {
					kinds: yearEndHeld.map((k) => t(`yearEndAccounts.kind.${k}`)).join(', ')
				})}
				<a class="underline" href={yearEndSettings} data-testid="export-year-end-held-link"
					>{t('export.yearEndAccounts.link')}</a
				>
			</p>
		{/if}
		{#if loanYearEnd.lines.length && !done}
			<!-- The fiscal year's interest on loans to the company (#1258). -->
			<p class="mt-2 text-xs text-faint" data-testid="export-loan-interest">
				{t('export.loanHint', {
					count: loanYearEnd.lines.length,
					amount: formatMoney(loanYearEnd.lines.reduce((n, l) => n + l.line.amountCents, 0))
				})}
			</p>
		{/if}
		{#if loanYearEnd.held.length && !done}
			<p class="mt-2 text-xs text-warning" data-testid="export-loan-held">
				{t('export.loanHeld.intro')}
				{loanYearEnd.held
					.map((h) => t(`export.loanHeld.${h.reason}`, { name: h.lender.name }))
					.join('; ')}.
				{#if loanYearEnd.held.some((h) => h.reason === 'accounts')}
					<a class="underline" href={loanSettingsLink} data-testid="export-loan-held-accounts"
						>{t('export.loanHeld.toAccounts')}</a
					>
				{/if}
				{#if loanYearEnd.held.some((h) => h.reason !== 'accounts')}
					<a class="underline" href={resolve('/darlehen')} data-testid="export-loan-held-loans"
						>{t('export.loanHeld.toLoans')}</a
					>
				{/if}
			</p>
		{/if}
		{#if done}
			<p class="mt-2 text-sm text-heading" role="status" data-testid="export-done">{done}</p>
		{/if}
		{#if error}
			<p class="mt-2 text-sm text-danger" role="alert" data-testid="export-error">{error}</p>
		{/if}
		<TechnicalNote class="mt-3" testid="export-technical" lines={list('export.technical')} />
	</section>
{/if}

{#if month}
	<OpenItems
		{month}
		receipts={app.receipts}
		transactions={app.transactions}
		matches={app.matches}
		classifications={app.classifications}
		{isOwn}
	/>
{/if}

{#if currentStore()}
	<section
		class="mt-4 rounded-lg border border-border bg-surface px-5 py-4 shadow-sm"
		data-testid="export-crypto"
	>
		<h2 class="text-lg font-semibold text-heading">{t('export.crypto.title')}</h2>
		<p class="mt-1 text-sm text-text">{t('export.crypto.intro')}</p>
		{#if cryptoYears.length}
			<div class="mt-3 flex flex-wrap items-center gap-3">
				<label class="flex items-center gap-2 text-sm">
					<span class="font-medium text-heading">{t('export.crypto.year')}</span>
					<select
						class="rounded-md border px-2 py-1.5 text-sm"
						bind:value={cryptoYear}
						data-testid="export-crypto-year"
					>
						<option value="">{t('export.crypto.allYears')}</option>
						{#each cryptoYears as y (y)}
							<option value={y}>{y}</option>
						{/each}
					</select>
				</label>
				<button
					type="button"
					class={button}
					onclick={() => downloadCrypto('json')}
					data-testid="export-crypto-json">{t('export.crypto.json')}</button
				>
				<button
					type="button"
					class={button}
					onclick={() => downloadCrypto('csv')}
					data-testid="export-crypto-csv">{t('export.crypto.csv')}</button
				>
			</div>
		{/if}
		<div class="mt-3">
			<label
				class="inline-block cursor-pointer {button} {importing
					? 'pointer-events-none opacity-50'
					: ''}"
				data-testid="export-crypto-import"
				>{importing ? t('export.crypto.importing') : t('export.crypto.import')}<input
					type="file"
					accept=".json,application/json"
					class="sr-only"
					disabled={importing}
					onchange={(e) => {
						const input = /** @type {HTMLInputElement} */ (e.currentTarget);
						void importCrypto(input.files?.[0]);
						input.value = '';
					}}
					data-testid="export-crypto-import-file"
				/></label
			>
		</div>
		{#each imported as line, i (i)}
			<p class="mt-2 text-sm text-heading" role="status" data-testid="export-crypto-imported">
				{line}
			</p>
		{/each}
		{#if cryptoDone}
			<p class="mt-2 text-sm text-heading" role="status" data-testid="export-crypto-done">
				{cryptoDone}
			</p>
		{/if}
		{#if cryptoError}
			<p class="mt-2 text-sm text-danger" role="alert" data-testid="export-crypto-error">
				{cryptoError}
			</p>
		{/if}
		<TechnicalNote
			class="mt-3"
			testid="export-crypto-technical"
			lines={list('export.crypto.technical')}
		/>
	</section>
{/if}
