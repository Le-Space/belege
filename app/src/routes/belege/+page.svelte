<script>
	import { aiText } from '#lib/ai-text.js';
	// Belege: sources on the left, receipts by month in the middle, the chosen
	// one on the right with a preview and what was read from it. Receipts come
	// from the accounting mailbox (through the bridge), from uploads, from a
	// shared folder and from customer portals (Integrationen → Kundenportale);
	// every file is sealed before it is stored.
	import { onMount, tick } from 'svelte';
	import WayOut from '#lib/help/WayOut.svelte';
	import FirstSyncHint from '#lib/sync/FirstSyncHint.svelte';
	import MailText from '#lib/receipts/MailText.svelte';
	import EInvoiceView from '#lib/receipts/EInvoiceView.svelte';
	import TotalCorrection from '#lib/receipts/TotalCorrection.svelte';
	import CurrencyRecheck from '#lib/receipts/CurrencyRecheck.svelte';
	import { cleanMatchingSettings } from '#lib/matching/classify.js';
	import { cleanDatevSettings } from '#lib/booking/settings.js';
	import { ownInvoiceTest } from '#lib/vat/own-invoice.js';
	import { isVendorReceipt } from '#lib/matching/vendor-account.js';
	import { addressBook, payeeName } from '#lib/bank/payee.js';
	import { booksByYear, chooseYear, shownYear, startMonth } from '#lib/year/year.svelte.js';
	import { newElsewhere } from '#lib/year/new-elsewhere.js';
	import { fiscalYearOf, receiptDay, yearLabel } from '#lib/year/year.js';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import TechnicalNote from '#lib/TechnicalNote.svelte';
	import ConflictNotice from '#lib/conflicts/ConflictNotice.svelte';
	import { scamContext, scamSigns } from '#lib/receipts/scam.js';
	import MonthPicker from '#lib/MonthPicker.svelte';
	import AiMark from '#lib/AiMark.svelte';
	import AiCostHint from '#lib/AiCostHint.svelte';
	import PaperlessCard from '#lib/paperless/PaperlessCard.svelte';
	import { cleanPaperlessSettings, loadPaperlessSettings } from '#lib/paperless/import.js';
	import ReceiptPeek from '#lib/ReceiptPeek.svelte';
	import OutlayCard from '#lib/outlays/OutlayCard.svelte';
	import PayrollDocCard from '#lib/matching/PayrollDocCard.svelte';
	import TravelCard from '#lib/travel/TravelCard.svelte';
	import { createPeek, peekHandlers } from '#lib/receipts/peek.js';
	import {
		app,
		currentBlobs,
		currentStore,
		refreshNow,
		runMatchingNow,
		writePending
	} from '#lib/session.svelte.js';
	import { activeMatchesByReceipt, matchOfReceipt } from '#lib/matching/view.js';
	import { belegeChoice } from '#lib/receipts/month-choice.svelte.js';
	import { basisSummary, settlement } from '#lib/matching/instalments.js';
	import { SOURCE_NAMES } from '#lib/assets/valuation.js';
	import { matchLine } from '#lib/matching/explain.js';
	import { adviceInvoice, advicesOf, isAdvice } from '#lib/matching/invoice-refs.js';
	import {
		ORIGIN_FILTERS,
		foundByAi,
		inOrigin,
		matchOrigin,
		originCounts
	} from '#lib/receipts/origin.js';
	import { createBridgeClient, pairedWith } from '#lib/bridge/client.js';
	import { getSetting, setSetting } from '#lib/store/settings.js';
	import { readBridgeRecord } from '#lib/bridge-connection/record.js';
	import { formatDate, formatMoney } from '#lib/bank/format.js';
	import { fetchAccountingMail, needsConfirmation } from '#lib/receipts/import.js';
	import { extractable, ocrText } from '#lib/receipts/extract.js';
	import { loadUpload, upload, uploadFiles } from '#lib/receipts/upload.svelte.js';
	import { isUndated } from '#lib/year/year.js';
	import {
		cancelExtractAll,
		extractAll,
		extractOne,
		extractRun,
		reading
	} from '#lib/receipts/extract-queue.svelte.js';
	import { extractionHow } from '#lib/receipts/how.js';
	import {
		confirmSender as confirmSenderAction,
		clearScam as clearScamAction,
		markMailTrashed as markMailTrashedAction,
		restoreReceipt,
		setAsideReceipt
	} from '#lib/matching/actions.js';
	import { cancellationOf } from '#lib/receipts/cancelled.js';
	import { findDuplicates } from '#lib/receipts/duplicates.js';
	import {
		defaultMailMonths,
		groupReceiptsByMonth,
		mailWindow,
		matchesReceiptSearch,
		receiptDate,
		receiptLine,
		receiptVendor,
		sourceCounts,
		statusKey
	} from '#lib/receipts/view.js';
	import {
		ensurePermission,
		folderSupported,
		forgetFolder,
		listFolderFiles,
		pickFolder,
		savedFolder
	} from '#lib/receipts/folder.js';
	import { list, t } from '#lib/i18n/index.js';
	import { portalSources, receiptSourceKey } from '#lib/portals/sources.js';
	import { PORTAL_NAMES } from '#lib/portals/import.js';
	import NewPortal from '#lib/portals/NewPortal.svelte';
	import { createPortalClient } from '#lib/portals/client.js';
	import { mailVendorOrigin } from '#lib/portals/actions.js';

	/** @typedef {import('#lib/store/repository.js').StoredRecord} Receipt */

	/** @type {ReturnType<typeof createBridgeClient> | null} */
	let client = $state(null);
	/** @type {{ mail: boolean, llm: boolean, paperless: boolean, address: string } | null} */
	let bridgeInfo = $state(null);
	/** Paperless-ngx (#318): the last fetch, the tags left out, mail fetched here too. */
	let paperless = $state(cleanPaperlessSettings(null));
	/** Belege reads the mailbox itself: no Paperless, or the person wants both. */
	let paperlessOn = $derived(
		Boolean(/** @type {{ paperless?: boolean } | null} */ (bridgeInfo)?.paperless)
	);
	let ownMail = $derived(!paperlessOn || paperless.mailToo);

	/** @type {string} 'all', 'mail', 'upload', 'folder' or `portal:<id>` */
	let source = $state('all');
	let query = $state('');
	/** @type {'all' | import('#lib/receipts/origin.js').OriginFilter} */
	let origin = $state('all');
	/** @type {string | null} */
	let selectedId = $state(null);

	const months = defaultMailMonths();
	let monthFrom = $state(months.from);
	let monthTo = $state(months.to);
	let fetching = $state(false);
	/** Read new mail receipts right after a fetch (settings key `mailFetch`); on by default. */
	let readAfterFetch = $state(true);
	/** @type {string | null} */
	let fetchResult = $state(null);
	/** @type {string | null} */
	let fetchError = $state(null);

	// Uploads come from the panel in the app frame (receipts/upload.svelte.js, #308);
	// the shared folder here goes through the same import.
	let importing = $derived(upload.busy);
	/** @type {string | null} */
	let importError = $state(null);

	const canFolder = folderSupported();
	/** @type {any} */
	let folderHandle = $state(null);

	// Reading with the model runs app-wide (receipts/extract-queue.svelte.js):
	// it goes on, and shows where it is, when this page is left and opened again.
	/** @returns {import('#lib/receipts/extract-queue.svelte.js').Context | null} */
	const queueContext = () =>
		client
			? {
					client,
					store: currentStore,
					blobs: currentBlobs,
					refresh: refreshNow
				}
			: null;

	// The year shown (year/year.js): a receipt paid in it, or of it and unpaid.
	let yearIndex = $derived(booksByYear());
	let year = $derived(shownYear());
	let receipts = $derived(
		/** @type {Receipt[]} */ (
			// Not yet read and without a date: in every year (year.js isUndated).
			app.receipts.filter((r) => yearIndex.receiptYears(r).has(year) || isUndated(r))
		)
	);
	let counts = $derived(sourceCounts(receipts));
	// Added since the app was opened and of another year, e.g. December's mails fetched in January.
	const openedAt = new Date(performance.timeOrigin).toISOString();
	let elsewhere = $derived(
		newElsewhere(app.receipts, { year, since: openedAt, yearsOf: yearIndex.receiptYears })
	);
	/** Their year, with nothing left that could hide them. @param {number} y */
	function showYear(y) {
		chooseYear(y);
		belegeChoice.month = null;
		source = 'all';
		origin = 'all';
		query = '';
	}
	// Looked up for every row: built once per change of the books, not per row
	// – with hundreds of receipts, matches and payments a scan per row made the
	// list take seconds (#313).
	let activeByReceipt = $derived(activeMatchesByReceipt(app.matches));
	let txById = $derived(new Map(app.transactions.map((tx) => [tx.id, tx])));
	/** The receipt's first active match, as matchOfReceipt finds it. @param {string} id */
	const matchOf = (id) => activeByReceipt.get(id)?.[0] ?? null;
	/** An invoice paid in instalments (#258): its state, when more than one payment or something open. @param {Record<string, any>} r */
	const paidState = (r) => {
		const s = settlement(r, activeByReceipt.get(r.id) ?? [], txById);
		return s.state === 'partial' || s.state === 'overpaid' || s.payments.length > 1 ? s : null;
	};
	// A cancelled invoice of ours and its Storno (#1319). Over all the books: the two may lie in different years.
	let cancellationContext = $derived({
		byId: new Map(app.receipts.map((r) => [r.id, /** @type {Record<string, any>} */ (r)])),
		isLinked: (/** @type {string} */ id) => activeByReceipt.has(id)
	});
	/** @param {string} id */
	const isSettled = (id) =>
		cancellationOf(cancellationContext.byId.get(id), cancellationContext)?.state === 'settled';
	let bySource = $derived(
		receipts.filter(
			(r) => (source === 'all' || receiptSourceKey(r) === source) && matchesReceiptSearch(r, query)
		)
	);
	let originTotals = $derived(originCounts(bySource, matchOf, isSettled));
	let duplicates = $derived(findDuplicates(receipts, matchOf));

	/** @param {string} id @param {string | null} [of] */
	async function setAside(id, of = null) {
		const store = currentStore();
		if (!store) return;
		await setAsideReceipt(store, id, { duplicateOf: of });
		await refreshNow();
		await runMatchingNow();
	}

	// "Privat, nicht geschäftlich": the receipt whose reason is being asked for.
	let privateFor = $state(/** @type {string | null} */ (null));
	let privateNote = $state('');

	/** @param {string} id */
	async function setAsidePrivate(id) {
		const store = currentStore();
		if (!store) return;
		await setAsideReceipt(store, id, { private: true, note: privateNote });
		privateFor = null;
		privateNote = '';
		await refreshNow();
		await runMatchingNow();
	}

	/** @param {string} id */
	async function restore(id) {
		const store = currentStore();
		if (!store) return;
		await restoreReceipt(store, id);
		await refreshNow();
		await runMatchingNow();
	}
	let filtered = $derived(
		origin === 'all'
			? bySource
			: bySource.filter((r) =>
					inOrigin(
						r,
						matchOf(r.id),
						/** @type {import('#lib/receipts/origin.js').OriginFilter} */ (origin),
						isSettled
					)
				)
	);

	/** The line under a linked receipt's badge: how it was linked, with the reasons. */
	/** @param {Receipt} r */
	function originTitle(r) {
		const m = matchOf(r.id);
		if (!m) return '';
		const tx = txById.get(m.transactionId) ?? null;
		return matchLine(m, { tx, receipt: r });
	}
	let groups = $derived(groupReceiptsByMonth(filtered));

	// One month at a time, as on Zahlungen (#313); a search shows the hits of
	// every month. The month: the one chosen, else the one of the receipt
	// opened by link (?receipt=), else the newest.
	let chosenMonth = $derived(belegeChoice.month);
	let searching = $derived(query.trim().length > 0);
	let month = $derived.by(() => {
		if (chosenMonth === 'all') return 'all';
		if (chosenMonth && groups.some((g) => g.month === chosenMonth)) return chosenMonth;
		const ofSelected = selectedId
			? groups.find((g) => g.items.some((r) => r.id === selectedId))?.month
			: null;
		return ofSelected ?? groups[0]?.month ?? null;
	});
	let monthList = $derived(
		groups.map((g) => ({
			month: g.month,
			label: g.label,
			count: g.items.length,
			open: originCounts(g.items, matchOf, isSettled).open
		}))
	);
	let shownGroups = $derived(
		searching || month === 'all' ? groups : groups.filter((g) => g.month === month)
	);
	/** A month with hundreds of mails: the first rows, the rest on request. */
	const PAGE = 100;
	let limit = $state(PAGE);
	$effect(() => {
		void month;
		void searching;
		limit = PAGE;
	});
	/** @param {string} m */
	function chooseMonth(m) {
		belegeChoice.month = m;
	}
	let selected = $derived(receipts.find((r) => r.id === selectedId) ?? null);
	let selectedDuplicate = $derived(selected ? (duplicates.get(selected.id) ?? null) : null);
	let duplicateKeeper = $derived(
		selectedDuplicate ? (receipts.find((r) => r.id === selectedDuplicate.of) ?? null) : null
	);
	let todo = $derived(extractable(receipts));
	let selectedMatch = $derived(selected ? matchOfReceipt(selected.id, app.matches) : null);
	/** How the selected receipt's instalments were counted in its currency, where a rate or the bank's word was needed. */
	let selectedBasis = $derived.by(() => {
		const s = selected ? paidState(selected) : null;
		const bases = s ? basisSummary(s) : [];
		if (!s || !bases.length) return '';
		return t('belege.instalments.basis', {
			currency: s.currency,
			list: bases
				.map((b) =>
					t(`belege.instalments.bases.${b.basis}`, {
						count: b.count,
						currency: s.currency,
						source: Object.hasOwn(SOURCE_NAMES, b.source)
							? t(`assets.sources.${b.source}`)
							: b.source
					})
				)
				.join(', ')
		});
	});
	// Signs of a scam (receipts/scam.js), from what the books know of each vendor.
	let scamCtx = $derived(
		scamContext({ partners: app.partners, transactions: app.transactions, accounts: app.accounts })
	);
	/** @param {Receipt} r */
	const scamOf = (r) => scamSigns(r, scamCtx);
	let selectedScam = $derived(selected ? scamOf(selected) : null);
	// An advice hangs on the invoice it names; an invoice lists its advices (#934).
	let selectedCancellation = $derived(cancellationOf(selected, cancellationContext));
	let selectedAdvice = $derived(selected ? isAdvice(selected) : false);
	let adviceOfInvoice = $derived(
		selected && selectedAdvice ? adviceInvoice(selected, app.receipts) : null
	);
	let invoiceAdvices = $derived(
		selected && !selectedAdvice ? advicesOf(selected, app.receipts) : []
	);
	let selectedTx = $derived(
		selectedMatch
			? (app.transactions.find((x) => x.id === selectedMatch.transactionId) ?? null)
			: null
	);

	let how = $derived(selected ? extractionHow(selected) : null);

	// A mail that links to a vendor site: "Portal für <host> aufzeichnen", with
	// the link's origin only as the start page (the link itself may carry a
	// token); not offered when a portal on that host exists already.
	/** @type {{ url: string, token: string } | null} */
	let bridgeAt = $state(null);
	/** @type {string[]} */
	let portalHosts = $state([]);
	/** @type {string | null} the receipt whose "Portal aufzeichnen" is open */
	let recordingFor = $state(null);
	let vendorSite = $derived.by(() => {
		const site = mailVendorOrigin(selected);
		if (!site) return null;
		const bare = (/** @type {string} */ h) => h.replace(/^www\./, '');
		return portalHosts.some((h) => bare(h) === bare(site.host)) ? null : site;
	});

	onMount(async () => {
		const store = currentStore();
		if (!store) return;
		// From the Verlauf: open this receipt.
		const wanted = page.url.searchParams.get('receipt');
		if (wanted) {
			selectedId = wanted;
			// Its own month, not the one chosen before (#313) – and its own year.
			belegeChoice.month = null;
			const r = app.receipts.find((x) => x.id === wanted);
			const day = r ? receiptDay(r) : null;
			if (day) {
				const y = fiscalYearOf(day, startMonth());
				if (y !== null && y !== shownYear()) chooseYear(y);
			}
		}
		// The bridge's client first: what loads below may wait for the bridge (#580),
		// and a receipt opened meanwhile already asks through it.
		const saved = await readBridgeRecord(store.settings);
		const c = pairedWith(saved)
			? createBridgeClient({ url: saved.url, token: saved.token ?? null })
			: null;
		client = c;
		folderHandle = await savedFolder();
		readAfterFetch = (await getSetting(store.settings, 'mailFetch'))?.readAfterFetch !== false;
		paperless = await loadPaperlessSettings(store.settings);
		await loadUpload();
		if (!c) return;
		// Customer portals are HTTP's only (bridge/src/stream.js): with the token alone.
		// A token is written with its url (bridge-state.svelte.js `pairBridge`).
		bridgeAt = saved?.token ? { url: /** @type {string} */ (saved.url), token: saved.token } : null;
		if (bridgeAt) {
			createPortalClient(bridgeAt)
				.list()
				.then((list) => (portalHosts = list.map((p) => p.host ?? '').filter(Boolean)))
				.catch(() => {});
		}
		try {
			const health = await c.health();
			bridgeInfo = {
				mail: health.mail?.configured ?? false,
				llm: health.llm?.configured ?? false,
				paperless: health.paperless?.configured ?? false,
				address: health.mail?.accountingAddress ?? ''
			};
		} catch {
			bridgeInfo = null;
		}
	});

	/** @type {HTMLElement | undefined} */
	let detailPanel = $state();

	/** On a phone the detail sits under the list: bring it into view. */
	async function select(/** @type {string} */ id) {
		selectedId = id;
		// Picked from a search's hits: its month is the one to come back to.
		if (searching)
			belegeChoice.month = groups.find((g) => g.items.some((r) => r.id === id))?.month ?? null;
		if (!window.matchMedia('(min-width: 1024px)').matches) {
			await tick();
			detailPanel?.scrollIntoView({ block: 'start', behavior: 'smooth' });
		}
	}

	/** @param {unknown} error */
	const message = (error) => (error instanceof Error ? error.message : String(error));

	/** @param {boolean} on */
	async function setReadAfterFetch(on) {
		readAfterFetch = on;
		const store = currentStore();
		if (store) await setSetting(store.settings, 'mailFetch', { readAfterFetch: on });
	}

	async function fetchMail() {
		const store = currentStore();
		const blobs = currentBlobs();
		if (!store || !blobs || !client) return;
		/** @type {string[]} */
		let toRead = [];
		fetching = true;
		fetchError = null;
		fetchResult = null;
		try {
			const { since, until } = mailWindow(monthFrom, monthTo);
			const {
				mails,
				counts: c,
				createdIds,
				appointments
			} = await fetchAccountingMail({
				store,
				blobs,
				client,
				since,
				until
			});
			fetchResult =
				t('belege.mailResult', {
					mails,
					new: c.new,
					known: c.skipped,
					duplicate: c.duplicate
				}) +
				(c.verdicts ? t('belege.mailVerdicts', { count: c.verdicts }) : '') +
				(appointments ? t('belege.mailAppointments', { count: appointments }) : '');
			await refreshNow();
			toRead = createdIds;
		} catch (error) {
			fetchError = message(error);
		} finally {
			fetching = false;
		}
		if (!fetchResult) return;
		// Read the new receipts right away (switchable): through the app-wide
		// queue, so it shows on the Belege tab and can be cancelled; the
		// matching run comes after, with their amounts and vendors.
		const ctx = queueContext();
		if (readAfterFetch && ctx && toRead.length) await extractAll(ctx, toRead);
		await runMatchingNow();
	}

	/** New receipts from Paperless: read them (switchable, as after a mail fetch), then match. */
	async function paperlessNew(/** @type {string[]} */ ids) {
		const ctx = queueContext();
		if (readAfterFetch && ctx && ids.length) await extractAll(ctx, ids);
		await runMatchingNow();
	}

	async function chooseFolder() {
		importError = null;
		try {
			folderHandle = await pickFolder();
			await readFolder();
		} catch (error) {
			if (/** @type {any} */ (error)?.name !== 'AbortError') importError = message(error);
		}
	}

	async function readFolder() {
		if (!folderHandle) return;
		importError = null;
		try {
			if (!(await ensurePermission(folderHandle))) {
				importError = t('belege.folderDenied');
				return;
			}
			await uploadFiles(await listFolderFiles(folderHandle), 'folder');
		} catch (error) {
			importError = message(error);
		}
	}

	async function dropFolder() {
		await forgetFolder();
		folderHandle = null;
	}

	/** @param {Receipt} record */
	async function extract(record) {
		const ctx = queueContext();
		if (ctx && (await extractOne(ctx, record))) await runMatchingNow();
	}

	async function startExtractAll() {
		const ctx = queueContext();
		if (!ctx) return;
		if (
			await extractAll(
				ctx,
				todo.map((r) => r.id)
			)
		)
			await runMatchingNow();
	}

	/** @type {string | null} the receipt whose mail is asked to go to the Trash */
	let trashAsk = $state(null);
	let trashing = $state(false);
	/** @type {string | null} */
	let trashError = $state(null);

	/** "Mail in den Papierkorb verschieben", after the person confirmed. @param {Receipt} record */
	async function trashMail(record) {
		const store = currentStore();
		if (!store || !client || !record.mailId) return;
		trashing = true;
		trashError = null;
		try {
			await client.mailTrash(record.mailId);
			await markMailTrashedAction(store, record.mailId);
			trashAsk = null;
			await refreshNow();
		} catch (error) {
			trashError = message(error);
		} finally {
			trashing = false;
		}
	}

	/** @param {Receipt} record */
	async function clearScam(record) {
		const store = currentStore();
		if (!store) return;
		await clearScamAction(store, record.id);
		await refreshNow();
		await runMatchingNow();
	}

	/** Our own invoices among the receipts (#354), by name, VAT ID or the person's word. */
	let isOwn = $derived(
		ownInvoiceTest({
			companyNames: cleanMatchingSettings(app.matchingSettings).companyNames,
			ownVatId: cleanDatevSettings(app.datevSettings).ownVatId
		})
	);

	/**
	 * "Als eigene Rechnung führen" / "Doch kein eigener Beleg": the person's word
	 * decides over the name and the VAT ID.
	 *
	 * @param {Receipt} record
	 * @param {boolean} ours
	 */
	async function setOwn(record, ours) {
		const store = currentStore();
		if (!store) return;
		const latest = await store.receipts.get(record.id);
		if (!latest) return;
		await store.receipts.put({ ...latest, ownInvoice: ours });
		await refreshNow();
		await runMatchingNow();
	}

	/** @param {Receipt} record */
	async function confirmSender(record) {
		const store = currentStore();
		if (!store) return;
		await confirmSenderAction(store, record.id);
		await refreshNow();
		await runMatchingNow();
	}

	// The preview: page 1 of a PDF on a canvas, an image as it is, a mail's text.
	// It depends on which file is shown and whether it may be opened, not on
	// every refresh of the list; renders run one after another (pdf.js refuses
	// two renders into one canvas at once).
	/** @type {HTMLCanvasElement | undefined} */
	let canvas = $state();
	/** @type {string | null} */
	let imageUrl = $state(null);
	let previewError = $state(false);
	/** @type {'' | 'coming' | 'missing'} the file is not on this device (yet) */
	let fileNotHere = $state('');
	/** @type {string | null} which receipt's page 1 is on the canvas */
	let renderedFor = $state(null);
	let previewKey = $derived(
		selected?.fileCid && !needsConfirmation(selected)
			? `${selected.id}|${selected.fileCid}|${selected.mime}`
			: null
	);
	/** @type {Promise<unknown>} */
	let renderQueue = Promise.resolve();

	$effect(() => {
		const key = previewKey;
		const target = canvas;
		previewError = false;
		fileNotHere = '';
		if (!key) return;
		const [id, fileCid, mime] = key.split('|');
		const blobs = currentBlobs();
		if (!blobs) return;
		let cancelled = false;
		/** @type {string | null} */
		let url = null;
		renderQueue = renderQueue.then(async () => {
			if (cancelled) return;
			let here = true;
			try {
				// Not here yet: said so while it is asked of the own devices (receipts/prefetch.js).
				here = await blobs.has(fileCid);
				if (!here && !cancelled) fileNotHere = blobs.canAsk() ? 'coming' : 'missing';
				const bytes = await blobs.get(fileCid);
				if (cancelled) return;
				fileNotHere = '';
				if (mime === 'application/pdf') {
					if (!target) return;
					const { renderFirstPage } = await import('#lib/receipts/pdf.js');
					if (cancelled) return;
					await renderFirstPage(bytes, target, 320);
					if (!cancelled) renderedFor = id;
				} else if (mime.startsWith('image/')) {
					url = URL.createObjectURL(new Blob([/** @type {BlobPart} */ (bytes)], { type: mime }));
					imageUrl = url;
				}
			} catch (error) {
				if (cancelled) return;
				if (here) {
					console.error('preview failed:', error);
					previewError = true;
				} else fileNotHere = 'missing';
			}
		});
		return () => {
			cancelled = true;
			renderedFor = null;
			if (url) URL.revokeObjectURL(url);
			imageUrl = null;
		};
	});

	/** @param {Receipt} r */
	const amount = (r) =>
		typeof r.amountCents === 'number' ? formatMoney(r.amountCents, r.currency ?? 'EUR') : '';

	/** @param {Receipt} r */
	function dateText(r) {
		const d = receiptDate(r);
		return d ? formatDate(d) : '';
	}

	/** @type {Record<string, string>} */
	const badgeClass = {
		new: 'border-border bg-surface-2 text-text',
		unassigned:
			'border-data-400 bg-data-100 text-data-800 dark:border-data/40 dark:bg-data/10 dark:text-data',
		question: 'border-danger/40 bg-danger/10 text-danger',
		assigned: 'border-success/30 bg-success/10 text-success',
		ignored: 'border-border bg-surface-2 text-faint',
		private: 'border-border bg-surface-2 text-faint',
		cancelled: 'border-border bg-surface-2 text-faint',
		prepaid: 'border-success/30 bg-success/10 text-success'
	};
	// A confirmed prepaid vendor's statements are covered by its account
	// (matching/vendor-account.js): "Guthabenkonto", not "Nicht zugeordnet".
	let prepaidNames = $derived(
		cleanMatchingSettings(app.matchingSettings).prepaidVendors.map((v) => v.name)
	);
	/** @param {Receipt} r */
	const shownStatus = (r) =>
		statusKey(r) === 'unassigned' && prepaidNames.some((n) => isVendorReceipt(n, r))
			? 'prepaid'
			: statusKey(r) === 'unassigned' && isSettled(r.id)
				? 'cancelled'
				: statusKey(r);

	const originClass = {
		auto: 'border-success/30 bg-success/10 text-success',
		'auto-learned': 'border-success/30 bg-success/10 text-success',
		confirmed: 'border-border bg-surface-2 text-text',
		manual: 'border-border bg-surface-2 text-text'
	};

	/** @param {Receipt} r */
	function extractionNote(r) {
		if (extractRun.errors[r.id]) return extractRun.errors[r.id];
		if (
			r.extractionError === 'image' ||
			(String(r.mime).startsWith('image/') && !r.extraction && !ocrText(r))
		) {
			return t('belege.imageGap');
		}
		if (r.extractionError === 'no-text') return t('belege.noText');
		return r.extractionError ?? null;
	}

	/** @param {Receipt} r */
	const verdictText = (r) =>
		r.outgoing ? t('belege.verdict.outgoing') : t(`belege.verdict.${r.authVerdict ?? 'none'}`);

	// Paperless takes the mail entry's place while it is on (#318); either stays
	// listed while it has receipts. A portal is listed once it has receipts.
	let sourceButtons = $derived(
		/** @type {('all' | 'mail' | 'paperless' | 'upload' | 'folder')[]} */ ([
			'all',
			...(ownMail || counts.mail ? /** @type {const} */ (['mail']) : []),
			...(paperlessOn || counts.paperless ? /** @type {const} */ (['paperless']) : []),
			'upload',
			'folder'
		])
	);
	let sourceList = $derived([
		...sourceButtons.map((s) => ({ key: s, label: sourceLabel(s), count: counts[s] })),
		...portalSources(receipts)
	]);
	/** @param {'all' | 'mail' | 'paperless' | 'upload' | 'folder'} s */
	function sourceLabel(s) {
		if (s === 'all') return t('belege.sourceAll');
		if (s === 'mail') {
			return t('belege.sourceMail', { address: bridgeInfo?.address || 'buchhaltung@' });
		}
		if (s === 'paperless') return t('belege.sourcePaperless');
		if (s === 'upload') return t('belege.sourceUpload');
		return t('belege.sourceFolder');
	}

	const button =
		'rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-2 hover:text-heading disabled:cursor-not-allowed disabled:opacity-50';
	const primary =
		'rounded-md bg-coral-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-coral-800 disabled:cursor-not-allowed disabled:opacity-50';
	const card = 'rounded-lg border border-border bg-surface shadow-sm';

	// The hover preview of a receipt in the list, with its lens (#273).
	/** @type {{ receipt: Record<string, any>, anchor: HTMLElement } | null} */
	let peeked = $state(null);
	const peek = createPeek({
		onchange: (v) =>
			(peeked = /** @type {{ receipt: Record<string, any>, anchor: HTMLElement } | null} */ (v))
	});
</script>

<div class="relative" role="region" aria-label={t('belege.title')} data-testid="belege-page">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="text-2xl font-bold text-heading">{t('belege.title')}</h1>
		<div class="flex flex-wrap items-center gap-2">
			<a
				href={resolve('/reisen')}
				class="text-sm text-text underline hover:text-heading"
				data-testid="belege-reisen">{t('reisen.title')}</a
			>
			{#if canFolder}
				{#if folderHandle}
					<button
						type="button"
						class={button}
						onclick={readFolder}
						disabled={importing || writePending()}
						>{t('belege.folderAgain', { name: folderHandle.name })}</button
					>
					<button type="button" class="text-sm text-faint underline" onclick={dropFolder}
						>{t('belege.folderForget')}</button
					>
				{:else}
					<button
						type="button"
						class={button}
						onclick={chooseFolder}
						disabled={importing || writePending()}
						title={t('belege.folderHint')}
						data-testid="folder-share">{t('belege.folder')}</button
					>
				{/if}
			{/if}
		</div>
	</div>
	<!-- Uploads: the button in the header, or files dropped on any page (#308). -->
	{#if upload.kind === 'folder' && upload.result}
		<p class="mt-2 text-sm text-heading" role="status" data-testid="folder-result">
			{upload.result}
		</p>
	{/if}
	{#if importError || (upload.kind === 'folder' && upload.error)}
		<p class="mt-2 text-sm text-danger" role="alert" data-testid="folder-error">
			{importError ?? upload.error}
		</p>
	{/if}

	{#if client && paperlessOn}
		<PaperlessCard {client} bind:settings={paperless} onNew={paperlessNew} />
	{/if}

	{#if !ownMail}
		<p class="mt-2 text-sm text-faint" data-testid="mail-by-paperless">
			{t('belege.paperless.mailOff')}
		</p>
	{:else}
		<section class="mt-4 {card} px-5 py-4" aria-labelledby="mail-h">
			<h2 id="mail-h" class="text-lg font-semibold">{t('belege.mailTitle')}</h2>
			{#if !client}
				<p class="mt-1 text-sm text-text" data-testid="mail-no-bridge">
					{t('belege.mailNoBridge')}<a class="underline" href={resolve('/integrationen')}
						>{t('belege.mailNoBridgeLink')}</a
					>{t('belege.mailNoBridgeAfter')}
				</p>
			{:else}
				<p class="mt-1 text-sm text-text">
					{t('belege.mailIntro', { address: bridgeInfo?.address || 'buchhaltung@' })}
				</p>
				{#if bridgeInfo && !bridgeInfo.mail}
					<p class="mt-2 text-sm text-danger">{t('belege.mailNotSetUp')}</p>
				{/if}
				<div class="mt-3 flex flex-wrap items-end gap-3">
					<MonthPicker bind:value={monthFrom} label={t('belege.mailFrom')} testid="mail-from" />
					<MonthPicker bind:value={monthTo} label={t('belege.mailTo')} testid="mail-to" />
					<button
						type="button"
						class="text-sm text-text underline hover:text-heading"
						onclick={() => {
							const last = new Date().getFullYear() - 1;
							monthFrom = `${last}-01`;
							monthTo = `${last}-12`;
						}}
						data-testid="mail-last-year">{t('belege.mailLastYear')}</button
					>
					<button
						type="button"
						class={primary}
						onclick={fetchMail}
						disabled={fetching || !monthFrom || !monthTo || writePending()}
						data-testid="mail-fetch"
						>{fetching ? t('belege.mailFetching') : t('belege.mailFetch')}</button
					>
				</div>
				<div class="mt-2 flex items-center gap-1">
					<label class="flex items-center gap-2 text-sm text-text">
						<input
							type="checkbox"
							checked={readAfterFetch}
							onchange={(e) => setReadAfterFetch(e.currentTarget.checked)}
							data-testid="mail-read-after"
						/>
						<span class="inline-flex items-center gap-1"><AiMark />{t('belege.mailReadAfter')}</span
						>
					</label>
					<AiCostHint kind="extract" per="receipt" testid="mail-read-after-cost" />
				</div>
				{#if fetchResult}
					<p class="mt-2 text-sm text-heading" role="status" data-testid="mail-result">
						{fetchResult}
					</p>
				{/if}
				{#if fetchError}
					<p class="mt-2 text-sm text-danger" role="alert" data-testid="mail-error">{fetchError}</p>
					<WayOut message={fetchError} />
				{/if}
			{/if}
		</section>
	{/if}

	<!-- Over every year: an older reading of any year may be misread. -->
	<CurrencyRecheck />

	{#each elsewhere as e (e.year)}
		{@const label = yearLabel(e.year, startMonth())}
		<p
			class="mt-4 flex flex-wrap items-center gap-3 {card} px-5 py-3 text-sm text-text"
			role="status"
			data-testid="receipts-elsewhere"
			data-year={e.year}
		>
			{t('year.newElsewhere', { year: label, count: e.count })}
			<button
				type="button"
				class={button}
				onclick={() => showYear(e.year)}
				data-testid="receipts-elsewhere-show">{t('year.show', { year: label })}</button
			>
		</p>
	{/each}

	{#if receipts.length === 0}
		<FirstSyncHint />
		<p class="mt-6 {card} px-5 py-4 text-text" data-testid="receipts-empty">
			{t('belege.empty')}
			<a
				class="underline"
				href={resolve('/integrationen/[id]', { id: 'bridge' })}
				data-testid="receipts-empty-link">{t('belege.emptyLink')}</a
			>
		</p>
	{:else}
		<!-- Over the whole width and folded: in the column of sources it wrapped word by word. -->
		<TechnicalNote class="mt-4" testid="belege-technical" folded lines={list('belege.technical')} />
		<div
			class="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[11rem_minmax(0,1fr)_minmax(0,20rem)]"
		>
			<nav aria-label={t('belege.sources')}>
				<ul
					class="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0"
				>
					{#each sourceList as s (s.key)}
						<li class="shrink-0">
							<button
								type="button"
								class="flex w-full items-baseline justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm {source ===
								s.key
									? 'border-cyan-800 bg-surface shadow-sm dark:border-cyan'
									: 'border-transparent hover:bg-surface/60'}"
								aria-pressed={source === s.key}
								onclick={() => (source = s.key)}
								data-testid="receipt-source"
								data-source={s.key}
							>
								<span class="min-w-0 truncate font-medium text-heading">{s.label}</span>
								<span class="text-faint tabular-nums" data-testid="source-count">{s.count}</span>
							</button>
						</li>
					{/each}
				</ul>
				{#if monthList.length && !searching}
					<!-- One month at a time (#313): a list on wide screens, a select on narrow ones. -->
					<h2
						class="mt-4 hidden px-3 text-xs font-semibold tracking-wide text-faint uppercase lg:block"
					>
						{t('belege.months')}
					</h2>
					<ul class="mt-1 hidden flex-col gap-1 lg:flex">
						{#each [{ month: 'all', label: t('belege.allMonths'), count: filtered.length, open: 0 }, ...monthList] as m (m.month)}
							<li>
								<button
									type="button"
									class="w-full rounded-md border px-3 py-1.5 text-left text-sm {m.month === month
										? 'border-cyan-800 bg-surface shadow-sm dark:border-cyan'
										: 'border-transparent hover:bg-surface/60'}"
									aria-current={m.month === month ? 'true' : undefined}
									onclick={() => chooseMonth(m.month)}
									data-testid="receipt-month-pick"
									data-month={m.month}
								>
									<span class="flex items-baseline justify-between gap-2">
										<span class="min-w-0 truncate font-medium text-heading">{m.label}</span>
										<span class="text-faint tabular-nums">{m.count}</span>
									</span>
									{#if m.open}
										<span class="block text-xs text-faint"
											>{t('belege.monthOpen', { count: m.open })}</span
										>
									{/if}
								</button>
							</li>
						{/each}
					</ul>
					<label class="mt-2 flex items-center gap-2 text-sm lg:hidden">
						<span class="text-faint">{t('belege.months')}</span>
						<select
							class="rounded-md border px-2 py-1 text-sm"
							value={month}
							onchange={(e) => chooseMonth(e.currentTarget.value)}
							data-testid="receipt-month-select"
						>
							<option value="all">{t('belege.allMonths')} ({filtered.length})</option>
							{#each monthList as m (m.month)}
								<option value={m.month}>{m.label} ({m.count})</option>
							{/each}
						</select>
					</label>
				{/if}
			</nav>

			<section aria-label={t('belege.list')} class="min-w-0" data-testid="receipt-list">
				<div class="flex flex-wrap items-center gap-2">
					<label class="sr-only" for="receipt-search">{t('belege.search')}</label>
					<input
						id="receipt-search"
						type="search"
						bind:value={query}
						placeholder={t('belege.searchPlaceholder')}
						class="min-w-40 flex-1 rounded-md border px-3 py-1.5 text-sm"
						data-testid="receipt-search"
					/>
					{#if client && (todo.length > 0 || extractRun.progress)}
						<button
							type="button"
							class="inline-flex items-center gap-1.5 {button}"
							onclick={startExtractAll}
							disabled={extractRun.progress !== null || writePending()}
							title={aiText('ai.extract')}
							data-testid="extract-all"
							><AiMark />{extractRun.progress
								? t('belege.extracting', {
										done: extractRun.progress.done,
										count: extractRun.progress.count
									})
								: t('belege.extractAll', { count: todo.length })}</button
						>
						<AiCostHint kind="extract" per="receipt" testid="extract-all-cost" />
						{#if extractRun.progress}
							<button
								type="button"
								class="text-sm text-faint underline hover:text-heading"
								onclick={cancelExtractAll}
								disabled={extractRun.cancelling}
								data-testid="extract-all-cancel"
								>{extractRun.cancelling
									? t('belege.extractCancelling')
									: t('belege.extractCancel')}</button
							>
						{/if}
					{/if}
				</div>
				{#if extractRun.stopped && !extractRun.progress}
					<p class="mt-2 text-sm text-danger" role="alert" data-testid="extract-stopped">
						{extractRun.stopped}
					</p>
				{/if}

				<div
					class="mt-3 flex flex-wrap gap-1.5 text-xs"
					role="group"
					aria-label={t('belege.origin.label')}
					data-testid="origin-filters"
				>
					{#each ['all', ...ORIGIN_FILTERS] as f (f)}
						<button
							type="button"
							class="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 {origin === f
								? 'border-heading bg-surface-2 font-medium text-heading'
								: 'border-border text-text hover:bg-surface-2'}"
							aria-pressed={origin === f}
							onclick={() => (origin = /** @type {any} */ (f))}
							data-testid="origin-filter"
							data-origin={f}
						>
							{#if f === 'ai'}<AiMark />{/if}{t(`belege.origin.filter.${f}`)}
							<span class="text-faint tabular-nums"
								>{f === 'all'
									? bySource.length
									: originTotals[
											/** @type {import('#lib/receipts/origin.js').OriginFilter} */ (f)
										]}</span
							>
						</button>
					{/each}
				</div>

				{#if searching}
					<p class="mt-3 text-xs text-faint" data-testid="receipt-search-all">
						{t('belege.searchAll', { count: filtered.length })}
					</p>
				{/if}
				{#each shownGroups as group (group.month)}
					{@const monthCounts = originCounts(group.items, matchOf, isSettled)}
					<div class="mt-4" data-testid="receipt-month" data-month={group.month}>
						<h2 class="text-xs font-semibold tracking-wide text-faint uppercase">{group.label}</h2>
						<p class="text-xs text-faint" data-testid="receipt-month-origins">
							{t('belege.origin.month', monthCounts)}{monthCounts.cancelled
								? t('belege.origin.monthCancelled', { count: monthCounts.cancelled })
								: ''}
						</p>
						<ul class="mt-1.5 divide-y divide-border {card}">
							{#each searching ? group.items : group.items.slice(0, limit) as r (r.id)}
								{@const match = matchOf(r.id)}
								{@const paid = paidState(r)}
								<li>
									<button
										type="button"
										class="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2/60 {selectedId ===
										r.id
											? 'bg-surface-2'
											: ''}"
										aria-current={selectedId === r.id ? 'true' : undefined}
										onclick={() => select(r.id)}
										{...peekHandlers(peek, r)}
										data-testid="receipt"
										data-source={r.source}
										data-status={r.status}
									>
										<span class="min-w-0 flex-1">
											<span
												class="block truncate font-medium text-heading"
												data-testid="receipt-vendor">{receiptVendor(r)}</span
											>
											<span class="block truncate text-xs text-faint"
												>{r.fileName ?? t('belege.textMail')}</span
											>
											<span class="mt-1 flex flex-wrap gap-1">
												<span
													class="rounded border px-1.5 py-0.5 text-xs font-medium {badgeClass[
														/** @type {keyof typeof badgeClass} */ (shownStatus(r))
													]}"
													data-testid="receipt-status">{t(`belege.status.${shownStatus(r)}`)}</span
												>
												{#if scamOf(r).suspicious}
													<span
														class="rounded border border-red-300 bg-red-50 px-1.5 py-0.5 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
														data-testid="receipt-scam">{t('belege.scam.badge')}</span
													>
												{/if}
												{#if paid}
													{@const p = paid}
													<span
														class="rounded border px-1.5 py-0.5 text-xs font-medium {p?.state ===
														'paid'
															? 'border-success/30 bg-success/10 text-success'
															: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'}"
														data-testid="receipt-instalments"
														data-state={p?.state}
														>{t(`belege.instalments.${p?.state}`, {
															count: p?.payments.length ?? 0,
															paid: formatMoney(p?.paidCents ?? 0, r.currency ?? 'EUR'),
															total: formatMoney(p?.totalCents ?? 0, r.currency ?? 'EUR'),
															over: formatMoney(p?.overCents ?? 0, r.currency ?? 'EUR')
														})}</span
													>
												{/if}
												{#if matchOrigin(match)}
													{@const o = matchOrigin(match)}
													<span
														class="rounded border px-1.5 py-0.5 text-xs font-medium {originClass[
															o?.kind ?? 'auto'
														]}"
														title={originTitle(r)}
														data-testid="receipt-origin"
														data-origin={o?.kind}
														>{t(`belege.origin.badge.${o?.kind}`, { score: o?.score ?? '?' })}</span
													>
												{/if}
												{#if foundByAi(r)}
													{@const ai = foundByAi(r)}
													<span
														class="inline-flex items-center gap-1 rounded border border-cyan-500 px-1.5 py-0.5 text-xs font-medium text-cyan-800 dark:text-cyan-200"
														title={ai?.reason
															? t('belege.origin.aiTitle', {
																	reason: ai.reason,
																	confidence: ai.confidence
																		? t(`zahlungen.detail.aiConfidence.${ai.confidence}`)
																		: '?'
																})
															: t('belege.origin.aiTitleNone')}
														data-testid="receipt-ai-found"><AiMark />{t('belege.origin.ai')}</span
													>
												{/if}
												{#if duplicates.has(r.id)}
													<span
														class="rounded border border-danger/40 bg-danger/10 px-1.5 py-0.5 text-xs font-medium text-danger"
														data-testid="receipt-duplicate">{t('belege.duplicate.badge')}</span
													>
												{/if}
												{#if needsConfirmation(r)}
													<span
														class="rounded border border-danger/40 bg-danger/10 px-1.5 py-0.5 text-xs font-medium text-danger"
														data-testid="receipt-unverified">⚠ {t('belege.unverified')}</span
													>
												{/if}
											</span>
										</span>
										<span class="shrink-0 text-right">
											<span
												class="block font-mono text-sm whitespace-nowrap text-heading tabular-nums"
												data-testid="receipt-amount">{amount(r)}</span
											>
											<span class="block text-xs text-faint tabular-nums" data-testid="receipt-date"
												>{dateText(r)}</span
											>
											{#if yearIndex.otherYear(r, year) !== null}
												<span
													class="block text-xs text-faint"
													title={t('year.fromYearTitle', {
														year: yearIndex.otherYear(r, year) ?? ''
													})}
													data-testid="receipt-from-year"
													>{t('year.fromYear', { year: yearIndex.otherYear(r, year) ?? '' })}</span
												>
											{/if}
										</span>
									</button>
								</li>
							{/each}
						</ul>
						{#if !searching && group.items.length > limit}
							<button
								type="button"
								class="mt-2 text-sm text-text underline hover:text-heading"
								onclick={() => (limit += PAGE)}
								data-testid="receipt-more"
								>{t('belege.more', { count: Math.min(PAGE, group.items.length - limit) })}</button
							>
						{/if}
					</div>
				{:else}
					<p class="mt-4 {card} px-5 py-4 text-text">{t('belege.noMatches')}</p>
				{/each}
			</section>

			<aside
				aria-label={t('belege.detail')}
				class="min-w-0 scroll-mt-4"
				bind:this={detailPanel}
				data-testid="receipt-detail"
			>
				{#if !selected}
					<p class="{card} px-5 py-4 text-sm text-faint">{t('belege.chooseOne')}</p>
				{:else}
					<div class="{card} px-4 py-4">
						<h2 class="text-lg font-semibold break-words text-heading" data-testid="detail-vendor">
							{receiptVendor(selected)}
						</h2>
						<p class="mt-0.5 text-xs break-all text-faint">
							{selected.fileName ?? t('belege.textMail')}
						</p>
						{#if receiptVendor(selected) !== '—'}
							<a
								class="mt-1 inline-block text-sm underline"
								href={`${resolve('/lieferantenkonto')}?name=${encodeURIComponent(receiptVendor(selected))}${receiptDate(selected) ? `&until=${receiptDate(selected)}` : ''}`}
								data-testid="vendor-account-link">{t('vendorAccount.open')}</a
							>
						{/if}

						{#each app.conflicts.filter((c) => c.collection === 'receipts' && c.id === selected.id) as c (c.id)}
							<ConflictNotice conflict={c} />
						{/each}
						{#if selectedScam?.suspicious}
							<div
								class="mt-3 rounded-md border border-l-4 border-red-300 border-l-red-700 bg-red-50 px-3 py-2 text-sm dark:border-red-900 dark:border-l-red-400 dark:bg-red-950/40"
								role="alert"
								data-testid="scam-warning"
							>
								<p class="font-semibold text-red-800 dark:text-red-300">
									{t('belege.scam.title')}
								</p>
								<p class="mt-1 text-text">{t('belege.scam.intro')}</p>
								<ul class="mt-1 list-disc pl-5 text-text" data-testid="scam-signs">
									{#each selectedScam.signs as sign (sign.code)}
										<li data-code={sign.code}>
											{t(`belege.scam.sign.${sign.code}`, { detail: sign.detail })}
										</li>
									{/each}
								</ul>
								<button
									type="button"
									class="mt-2 {button}"
									onclick={() => selected && clearScam(selected)}
									data-testid="scam-ok">{t('belege.scam.ok')}</button
								>
								<p class="mt-1 text-xs text-faint">{t('belege.scam.okHint')}</p>
							</div>
						{/if}
						{#if needsConfirmation(selected)}
							<div
								class="mt-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-heading"
								role="alert"
								data-testid="sender-warning"
							>
								<p class="font-semibold text-danger">⚠ {t('belege.warningTitle')}</p>
								<p class="mt-1">
									{selected.authVerdict === 'fail'
										? t('belege.warningFail')
										: t('belege.warningNone')}
								</p>
								<p class="mt-1 text-xs">{t('belege.warningAfter')}</p>
								<button
									type="button"
									class="mt-2 {button}"
									onclick={() => selected && confirmSender(selected)}
									data-testid="confirm-sender">{t('belege.confirm')}</button
								>
							</div>
						{:else if selected.fileCid && selected.mime === 'application/pdf'}
							<div class="mt-3 overflow-hidden rounded border border-border bg-white">
								{#key selected.id}
									<canvas
										bind:this={canvas}
										class="block max-w-full"
										aria-label={t('belege.preview')}
										data-testid="preview-pdf"
										data-rendered={renderedFor === selected.id ? 'true' : 'false'}
									></canvas>
								{/key}
							</div>
						{:else if selected.fileCid && selected.mime === 'application/xml'}
							<div class="mt-3"><EInvoiceView receipt={selected} class="max-h-96" /></div>
						{:else if selected.fileCid && imageUrl}
							<img
								src={imageUrl}
								alt={t('belege.preview')}
								class="mt-3 max-h-96 max-w-full rounded border border-border"
								data-testid="preview-image"
							/>
						{:else if !selected.fileCid && selected.excerpt}
							<div class="mt-3">
								<MailText receipt={selected} {client} class="max-h-64" />
							</div>
						{/if}
						{#if fileNotHere}
							<p
								class="mt-2 text-sm text-warning"
								data-testid="file-not-here"
								data-state={fileNotHere}
							>
								{t(fileNotHere === 'coming' ? 'belege.fileComing' : 'belege.fileNotHere')}
							</p>
						{:else if previewError}
							<p class="mt-2 text-sm text-danger">{t('belege.previewFailed')}</p>
						{/if}
						{#if selected.xmlCid && selected.source === 'invoice-app'}
							<!-- An invoice the invoicing app issued as XRechnung: the XML beside the PDF is the original (#515). -->
							<p class="mt-2 text-sm text-text" data-testid="einvoice-original">
								{t('belege.einvoice.fromInvoiceApp')}
							</p>
						{/if}
						{#if selected.xmlCid && selected.eInvoice}
							<!-- A ZUGFeRD / Factur-X PDF: its fields come from the embedded XML (#160). -->
							<details class="mt-2 text-sm" data-testid="einvoice-embedded">
								<summary class="cursor-pointer text-text">{t('belege.einvoice.embedded')}</summary>
								<EInvoiceView receipt={selected} class="mt-2" />
							</details>
						{/if}

						<dl class="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
							{#if selected.extraction}
								<dt class="text-faint">{t('belege.fields.vendor')}</dt>
								<dd class="text-heading" data-testid="field-vendor">{selected.vendor ?? '—'}</dd>
								<dt class="text-faint">{t('belege.fields.amount')}</dt>
								<dd class="text-heading">
									<span class="font-mono tabular-nums" data-testid="field-amount"
										>{amount(selected) || '—'}</span
									>
									<TotalCorrection receipt={selected} />
									{#if selectedBasis}
										<span class="block text-xs text-faint" data-testid="field-instalment-basis"
											>{selectedBasis}</span
										>
									{/if}
									{#if selected.extraction.currencyFixed && !selected.correctedByHand}
										<span class="block text-xs text-faint" data-testid="field-currency-fixed"
											>{t('belege.correct.currencyFixed', {
												currency: selected.currency ?? '',
												from: selected.extraction.currencyFixed.from ?? '—'
											})}</span
										>
									{/if}
									{#if selected.extraction.converted && typeof selected.extraction.converted.amountCents === 'number'}
										<span class="block text-xs text-faint" data-testid="field-converted"
											>{t('belege.correct.converted', {
												amount: formatMoney(
													selected.extraction.converted.amountCents,
													selected.extraction.converted.currency
												)
											})}</span
										>
									{/if}
								</dd>
								<dt class="text-faint">{t('belege.fields.date')}</dt>
								<dd class="text-heading" data-testid="field-date">
									{selected.documentDate ? formatDate(selected.documentDate) : '—'}
								</dd>
								<dt class="text-faint">{t('belege.fields.invoiceNumber')}</dt>
								<dd class="break-all text-heading" data-testid="field-invoice">
									{selected.invoiceNumber ?? '—'}
								</dd>
								{#if selected.extraction.summary}
									<dt class="text-faint">{t('belege.fields.summary')}</dt>
									<dd class="text-heading">{selected.extraction.summary}</dd>
								{/if}
								<dt class="text-faint">{t('belege.fields.model')}</dt>
								<dd class="font-mono text-xs text-text" data-testid="field-model">
									{selected.extractionModel}
								</dd>
								<!-- Ours or received (#354): an own invoice's VAT is output VAT, never input VAT. -->
								<dt class="text-faint">{t('belege.own.label')}</dt>
								<dd
									class="text-text"
									data-testid="field-own"
									data-own={isOwn(selected) ? 'true' : 'false'}
								>
									{isOwn(selected) ? t('belege.own.yes') : t('belege.own.no')}
									{#if selected.source !== 'invoice-app'}
										<button
											type="button"
											class="ml-1 text-xs underline"
											onclick={() => selected && setOwn(selected, !isOwn(selected))}
											data-testid="own-invoice-toggle"
											>{isOwn(selected) ? t('belege.own.notOurs') : t('belege.own.ours')}</button
										>
									{/if}
								</dd>
							{/if}
							<dt class="text-faint">{t('belege.fields.source')}</dt>
							<dd class="text-text" data-testid="field-source">
								{selected.source === 'portal'
									? (PORTAL_NAMES[selected.portal] ??
										selected.portalName ??
										t('belege.sourceName.portal'))
									: t(`belege.sourceName.${selected.source}`)}
							</dd>
							{#if selected.source === 'mail'}
								<dt class="text-faint">{t('belege.fields.from')}</dt>
								<dd class="break-all text-text" data-testid="field-from">{selected.from}</dd>
								<dt class="text-faint">{t('belege.fields.subject')}</dt>
								<dd class="break-words text-text">{selected.subject}</dd>
								{#if selected.receivedAt}
									<dt class="text-faint">{t('belege.fields.received')}</dt>
									<dd class="text-text">
										{formatDate(String(selected.receivedAt).slice(0, 10))}
									</dd>
								{/if}
								<dt class="text-faint">{t('belege.fields.sender')}</dt>
								<dd class="text-text" data-testid="field-verdict">{verdictText(selected)}</dd>
							{/if}
						</dl>

						<OutlayCard receipt={selected} {client} />
						<TravelCard receipt={selected} {client} />
						<PayrollDocCard receipt={selected} />

						{#if selected.source === 'mail' && selected.mailId && client}
							<div class="mt-3 border-t border-border pt-3 text-sm" data-testid="mail-trash">
								{#if selected.mailTrashedAt}
									<p class="text-faint" data-testid="mail-trash-done">
										{t('belege.trash.done', {
											date: formatDate(String(selected.mailTrashedAt).slice(0, 10))
										})}
									</p>
								{:else if trashAsk === selected.id}
									<p class="text-text">{t('belege.trash.confirm')}</p>
									<div class="mt-2 flex gap-3">
										<button
											type="button"
											class={button}
											disabled={trashing}
											onclick={() => selected && trashMail(selected)}
											data-testid="mail-trash-yes"
											>{trashing ? t('belege.trash.busy') : t('belege.trash.yes')}</button
										>
										<button
											type="button"
											class="text-faint underline hover:text-heading"
											onclick={() => (trashAsk = null)}>{t('belege.trash.cancel')}</button
										>
									</div>
								{:else}
									<button
										type="button"
										class="text-faint underline hover:text-heading"
										onclick={() => selected && (trashAsk = selected.id)}
										data-testid="mail-trash-button">{t('belege.trash.button')}</button
									>
								{/if}
								{#if trashError}
									<p class="mt-1 text-danger" role="alert">{trashError}</p>
								{/if}
							</div>
						{/if}

						{#if vendorSite && bridgeAt}
							{@const site = vendorSite}
							<div class="mt-3 border-t border-border pt-3" data-testid="receipt-vendor-portal">
								{#if recordingFor === selected.id}
									<NewPortal
										url={bridgeAt.url}
										token={bridgeAt.token}
										name={selected.vendor ?? receiptVendor(selected)}
										startUrl={site.origin}
										testid="receipt-new-portal"
										onimported={() => {
											portalHosts = [...portalHosts, site.host];
										}}
									/>
								{:else}
									<button
										type="button"
										class={button}
										onclick={() => (recordingFor = selected?.id ?? null)}
										data-testid="receipt-record-portal"
										>{t('belege.recordPortal', { host: site.host })}</button
									>
									<p class="mt-1 text-xs text-faint">{t('belege.recordPortalHint')}</p>
								{/if}
							</div>
						{/if}

						{#if how}
							<div
								class="mt-3 border-l-2 border-infra pl-3 text-xs text-text"
								data-testid="extract-how"
							>
								<p class="font-medium text-heading" data-testid="extract-how-line">{how.line}</p>
								{#if how.fallback}
									<p data-testid="extract-how-fallback">{how.fallback}</p>
								{/if}
								{#if how.shortened}
									<p data-testid="extract-how-shortened">{how.shortened}</p>
								{/if}
								<p class="mt-1 text-faint">{t('belege.how.notAi')}</p>
								{#if selected.extractionSent}
									<details class="mt-2" data-testid="extract-sent">
										<summary class="cursor-pointer text-sm text-text underline"
											>{t('belege.how.sent')}</summary
										>
										<p class="mt-1 text-faint">{t('belege.how.sentHint')}</p>
										<pre
											class="mt-1 max-h-72 overflow-auto rounded border border-border bg-surface-2 p-2 font-mono text-[11px] break-words whitespace-pre-wrap text-text"
											data-testid="extract-sent-text">{selected.extractionSent}</pre>
									</details>
								{:else}
									<p class="mt-1 text-faint" data-testid="extract-sent-missing">
										{t('belege.how.sentMissing')}
									</p>
								{/if}
								<TechnicalNote
									class="mt-2"
									testid="extract-how-technical"
									lines={[how.redactions, how.tokens, how.attempts].filter((x) => x !== null)}
								/>
							</div>
						{/if}

						{#if selectedTx}
							<div
								class="mt-3 rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm"
								data-testid="receipt-linked"
							>
								<p class="text-xs font-semibold text-success">{t('belege.linkedTo')}</p>
								<p class="text-heading" data-testid="receipt-linked-tx">
									{payeeName(selectedTx, addressBook(app)).name} · {formatDate(selectedTx.bookedOn)}
									· {formatMoney(selectedTx.amountCents ?? 0, selectedTx.currency)}
								</p>
								<a
									class="text-sm text-text underline"
									href={`${resolve('/zahlungen')}?tx=${encodeURIComponent(selectedTx.id)}`}
									data-testid="receipt-open-tx">{t('belege.openTx')}</a
								>
							</div>
						{/if}
						{#if selectedCancellation}
							{@const c = selectedCancellation}
							<div
								class="mt-3 rounded-md border px-3 py-2 text-sm {c.state === 'paid'
									? 'border-warning/40 bg-warning/10'
									: 'border-border bg-surface-2'}"
								data-testid="receipt-cancellation"
								data-state={c.state}
							>
								<p class="text-heading">
									{c.number
										? t(`belege.cancelled.${c.role}`, { number: c.number })
										: t(`belege.cancelled.${c.role}Unknown`)}
								</p>
								<p class="mt-1 text-text" data-testid="receipt-cancellation-note">
									{c.state === 'open'
										? c.why
											? t(`belege.cancelled.why.${c.why}`)
											: t('belege.cancelled.state.open')
										: t(`belege.cancelled.state.${c.state}`)}
								</p>
								{#if selected.setAside && c.partner}
									<p class="mt-1 text-text" data-testid="receipt-cancellation-set-aside">
										{t('belege.cancelled.setAside')}
									</p>
								{/if}
								{#if c.partner && receipts.some((r) => r.id === c.partner?.id)}
									<button
										type="button"
										class="text-sm text-text underline"
										onclick={() => c.partner && select(c.partner.id)}
										data-testid="receipt-cancellation-open"
										>{t(
											c.role === 'invoice'
												? 'belege.cancelled.openStorno'
												: 'belege.cancelled.openInvoice'
										)}</button
									>
								{/if}
							</div>
						{/if}
						{#if selectedAdvice}
							<div
								class="mt-3 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm"
								data-testid="receipt-advice"
							>
								<p class="text-xs text-faint">{t('belege.advice.note')}</p>
								{#if adviceOfInvoice}
									<p class="mt-1 text-heading" data-testid="receipt-advice-of">
										{t('belege.advice.of', {
											number: adviceOfInvoice.invoiceNumber ?? '',
											date: formatDate(receiptDate(adviceOfInvoice) ?? '') || '?'
										})}
									</p>
									{#if receipts.some((r) => r.id === adviceOfInvoice?.id)}
										<button
											type="button"
											class="text-sm text-text underline"
											onclick={() => adviceOfInvoice && select(adviceOfInvoice.id)}
											data-testid="receipt-advice-open">{t('belege.advice.open')}</button
										>
									{/if}
								{:else if selected.invoiceNumber}
									<p class="mt-1 text-heading" data-testid="receipt-advice-missing">
										{t('belege.advice.missing', { number: selected.invoiceNumber })}
									</p>
								{/if}
								{#if selectedTx}
									<p class="mt-1 text-heading" data-testid="receipt-advice-linked">
										{t('belege.advice.linked')}
									</p>
								{/if}
							</div>
						{:else if invoiceAdvices.length}
							<div class="mt-3 text-sm" data-testid="receipt-advices">
								<p class="text-xs font-semibold text-faint">{t('belege.advice.list')}</p>
								<ul class="mt-1">
									{#each invoiceAdvices as a (a.id)}
										<li>
											<button
												type="button"
												class="text-left text-text underline"
												onclick={() => select(a.id)}
												data-testid="receipt-advice-item"
												>{formatDate(receiptDate(a) ?? '') || '?'} · {formatMoney(
													a.amountCents ?? 0,
													a.currency ?? 'EUR'
												)}</button
											>
										</li>
									{/each}
								</ul>
							</div>
						{/if}
						{#if selectedDuplicate && duplicateKeeper}
							<div
								class="mt-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm"
								data-testid="receipt-duplicate-note"
							>
								<p class="text-heading">
									{t('belege.duplicate.note', {
										number: duplicateKeeper.invoiceNumber ?? '',
										date: formatDate(receiptDate(duplicateKeeper) ?? '') || '?',
										file: duplicateKeeper.fileName ?? t('belege.textMail'),
										linked: matchOf(duplicateKeeper.id)
											? t('belege.duplicate.linked')
											: t('belege.duplicate.unlinked')
									})}
								</p>
								<button
									type="button"
									class="mt-1.5 {primary}"
									onclick={() => selected && setAside(selected.id, duplicateKeeper?.id ?? null)}
									data-testid="receipt-set-aside-duplicate">{t('belege.duplicate.setAside')}</button
								>
							</div>
						{/if}
						{#if selected.selfReceipt?.replaces?.number}
							<p class="mt-3 text-sm text-faint" data-testid="receipt-replaces-note">
								{t('belege.setAside.replaces', { number: selected.selfReceipt.replaces.number })}
							</p>
						{/if}
						{#if selected.status === 'ignoriert' && selected.replacedBy}
							<!-- Replaced after a re-valuation: kept, not taken back (the new one stands). -->
							<p class="mt-3 text-sm text-faint" data-testid="receipt-replaced-note">
								{t('belege.setAside.replaced', {
									number: selected.replacedBy.number,
									date: formatDate(String(selected.replacedBy.at).slice(0, 10))
								})}
							</p>
						{:else if selected.status === 'ignoriert' && selected.setAside}
							<p class="mt-3 text-sm text-faint" data-testid="receipt-set-aside-note">
								{selected.setAside.reason === 'private'
									? selected.setAside.note
										? t('belege.setAside.private.doneWith', { note: selected.setAside.note })
										: t('belege.setAside.private.done')
									: t(
											selected.setAside.reason === 'duplicate'
												? 'belege.setAside.duplicate'
												: 'belege.setAside.notNeeded'
										)}
								<button
									type="button"
									class="ml-1 underline"
									onclick={() => selected && restore(selected.id)}
									data-testid="receipt-restore">{t('belege.setAside.restore')}</button
								>
							</p>
						{:else if selected.status !== 'ignoriert' && privateFor === selected.id}
							<form
								class="mt-3 flex flex-wrap items-end gap-2 text-sm"
								onsubmit={(e) => {
									e.preventDefault();
									if (selected) setAsidePrivate(selected.id);
								}}
								data-testid="receipt-private-form"
							>
								<label class="flex min-w-48 flex-1 flex-col gap-1">
									<span class="text-faint">{t('belege.setAside.private.note')}</span>
									<input
										class="rounded-md border border-border bg-surface px-2 py-1 text-heading"
										bind:value={privateNote}
										placeholder={t('belege.setAside.private.placeholder')}
										data-testid="receipt-private-note"
									/>
								</label>
								<button type="submit" class={primary} data-testid="receipt-private-confirm"
									>{t('belege.setAside.private.confirm')}</button
								>
								<button
									type="button"
									class="text-faint underline hover:text-heading"
									onclick={() => (privateFor = null)}>{t('belege.setAside.private.cancel')}</button
								>
							</form>
						{:else if selected.status !== 'ignoriert' && !selectedDuplicate}
							<div class="mt-3 flex flex-wrap gap-x-4 gap-y-1">
								<button
									type="button"
									class="text-sm text-faint underline hover:text-heading"
									onclick={() => selected && setAside(selected.id)}
									title={t('belege.setAside.title')}
									data-testid="receipt-set-aside">{t('belege.setAside.action')}</button
								>
								<button
									type="button"
									class="text-sm text-faint underline hover:text-heading"
									onclick={() => {
										privateNote = '';
										privateFor = selected?.id ?? null;
									}}
									title={t('belege.setAside.private.title')}
									data-testid="receipt-set-aside-private"
									>{t('belege.setAside.private.action')}</button
								>
							</div>
						{/if}
						{#if extractionNote(selected)}
							<p class="mt-3 text-sm text-danger" role="status" data-testid="extract-note">
								{extractionNote(selected)}
							</p>
						{/if}
						{#if client && !needsConfirmation(selected) && (!String(selected.mime).startsWith('image/') || ocrText(selected))}
							<button
								type="button"
								class="mt-3 inline-flex items-center gap-1.5 {primary}"
								onclick={() => selected && extract(selected)}
								disabled={reading.has(selected.id)}
								title={aiText('ai.extract')}
								data-testid="extract"
								><AiMark />{reading.has(selected.id)
									? t('belege.extractBusy')
									: selected.extraction
										? t('belege.extractAgain')
										: t('belege.extract')}</button
							>
							<AiCostHint kind="extract" per="receipt" testid="extract-cost" />
							{#if bridgeInfo && !bridgeInfo.llm}
								<p class="mt-2 text-xs text-danger">{t('belege.llmNotSetUp')}</p>
							{/if}
						{/if}
					</div>
				{/if}
			</aside>
		</div>
	{/if}
</div>

{#if peeked}
	<ReceiptPeek
		receipt={peeked.receipt}
		anchor={peeked.anchor}
		title={receiptVendor(/** @type {any} */ (peeked.receipt))}
		detail={receiptLine(/** @type {any} */ (peeked.receipt))}
		onenter={() => peek.stay()}
		onleave={() => peek.leave()}
		onscrolled={() => peek.scrolled()}
		onclose={() => peek.close()}
	/>
{/if}
