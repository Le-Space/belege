<script>
	import { aiText } from '#lib/ai-text.js';
	// One booking in full: counterparty, date, the whole purpose, the amount;
	// its receipt(s) with a preview; the other payments to the same
	// counterparty; and what a person can do: link a receipt, undo a link,
	// "Kein Beleg nötig", confirm its account ("Konto", BookingBlock.svelte),
	// and – only on a click – search the private mailbox for the missing
	// receipt (only the hits are read), or fetch it from the vendor's customer
	// portal ("Beim Anbieter holen": a portal whose name fits
	// the counterparty, else "Neues Portal aufzeichnen" for it). A fetched
	// invoice that fits this booking is offered for it, as the person's decision.
	import { resolve } from '$app/paths';
	import { onMount, untrack } from 'svelte';
	import ReceiptPreview from './ReceiptPreview.svelte';
	import ReceiptPeek from './ReceiptPeek.svelte';
	import { canPeek, createPeek, peekHandlers } from './receipts/peek.js';
	import ConflictNotice from './conflicts/ConflictNotice.svelte';
	import { transactionOf } from './conflicts/view.js';
	import BookingBlock from './BookingBlock.svelte';
	import VatPairBlock from './booking/VatPairBlock.svelte';
	import TechnicalNote from './TechnicalNote.svelte';
	import CopyButton from './CopyButton.svelte';
	import { transferFields } from './matching/transfer-fields.js';
	import AiMark from './AiMark.svelte';
	import AiCostHint from './AiCostHint.svelte';
	import { recordEvent } from './activity/events.js';
	import NewPortal from './portals/NewPortal.svelte';
	import OutlayRepayment from './outlays/OutlayRepayment.svelte';
	import TravelPayout from './travel/TravelPayout.svelte';
	import TravelAdvance from './travel/TravelAdvance.svelte';
	import LoanMark from './loans/LoanMark.svelte';
	import { createPortalClient } from './portals/client.js';
	import {
		fetchPortal,
		fittingReceipt,
		portalForCounterparty,
		sinceFor
	} from './portals/actions.js';
	import {
		app,
		checkFolderNow,
		currentBlobs,
		currentStore,
		refreshNow,
		fillExchangeRates,
		runMatchingNow,
		writePending
	} from './session.svelte.js';
	import { portalLink } from './matching/portal.js';
	import {
		addressKindOf,
		forgetAddress,
		isAddressAlias,
		learnedVendors,
		nameAddress,
		txAlias
	} from './matching/partners.js';
	import AddressKind from './matching/AddressKind.svelte';
	import UtxoFlow from './wallets/UtxoFlow.svelte';
	import { formatQuantity, quantitiesOf } from './assets/quantity.js';
	import NextAction from './NextAction.svelte';
	import { confirmationsOf, payoutSignals, utxoFlow } from './wallets/payout-wallet.js';
	import { groupIban, ownIbanSuggestionFor, ownIbanSuggestions } from './matching/own-iban.js';
	import { instalmentOf, settlement as invoiceSettlement } from './matching/instalments.js';
	import { attachUpload, moveReceipt } from './receipts/attach.js';
	import EigenbelegForm from './receipts/EigenbelegForm.svelte';
	import { eigenbelegOutdated } from './receipts/self-receipt.js';
	import ConsumptionHint from './export/ConsumptionHint.svelte';
	import { folderSupported, savedFolder } from './receipts/folder.js';
	import { createBridgeClient, pairedWith } from './bridge/client.js';
	import { readBridgeRecord } from './bridge-connection/record.js';
	import {
		accountLabel,
		displayPurpose,
		formatBookingTime,
		formatDate,
		formatMoney,
		formatMonth,
		formatTxAmount,
		formatBookingDateTime,
		txDirection
	} from './bank/format.js';
	import { tradeArrow, tradeSides, tradeSideWhat } from './exchanges/trades.js';
	import {
		acknowledgeImportChange,
		confirmBooking,
		setManualRate,
		setRateOrigin
	} from './booking/actions.js';
	import RateOriginFields from './assets/RateOriginFields.svelte';
	import { lacksRateOrigin, rateOriginOf, rateOriginText } from './assets/rate-origin.js';
	import { looksUnasked, markEffect, markableToken } from './wallets/fake-tokens.js';
	import { canRetryRate, retryMissingRates } from './wallets/rate-retry.js';
	import { isBookingConfirmed } from './booking/suggest.js';
	import { costMethodOf, holdingsSettings } from './holdings/settings.js';
	import { realisedResults } from './holdings/realised.js';
	import { booksZone } from './holdings/books-day.js';
	import {
		SOURCE_NAMES,
		quantityText,
		rateInputPlaceholder,
		valuationText
	} from './assets/valuation.js';
	import {
		addressExplorerUrl,
		cosmosChainOf,
		safeExplorerUrl,
		walletChain
	} from './wallets/chains.js';
	import { chainOfHash, hashUrl } from './assets/hash-chain.js';
	import { walletSuggestion } from './wallets/suggest.js';
	import { proposeWallet } from './wallets/proposal.svelte.js';
	import { loadWallets } from './wallets/wallet-sync.js';
	import { goto } from '$app/navigation';
	import { normalizeTxRef } from './matching/context.js';
	import Qr from './Qr.svelte';
	import {
		addressBook,
		payeeName,
		shortAddress,
		walletParties,
		walletPurposeExtra
	} from './bank/payee.js';
	import { eventCalls } from './stats/usage.js';
	import { relatedIndex } from './matching/related.js';
	import { marketOf } from './wallets/swap-value.js';
	import { swapReceiptCheck } from './wallets/swap-receipt.js';
	import { swapSuggestions, takenIds } from './wallets/swap-suggest.js';
	import { scamContext, scamSigns } from './receipts/scam.js';
	import { receiptDate, receiptVendor } from './receipts/view.js';
	import { purposeFindings } from './matching/invoice-refs.js';
	import { importMailMessages, needsConfirmation } from './receipts/import.js';
	import { extractReceipt } from './receipts/extract.js';
	import {
		addCompanyName,
		addOwnIban,
		answerQuestion,
		rejectOwnIban,
		confirmMatch,
		markBankFee,
		markFakeToken,
		unmarkFakeToken,
		linkRefund,
		linkTransfer,
		sayForBooking,
		linkSwap,
		unlinkSwap,
		setSwapValueFrom,
		linkSwapReceipt,
		rejectSwapSuggestion,
		linkMigration,
		unlinkMigration,
		rejectRefund,
		rejectTransfer,
		setNoReceipt,
		unlinkMatch,
		forgetBankFee
	} from './matching/actions.js';
	import {
		coverageBadge,
		hitCriteria,
		isTxCovered,
		matchesOfTx,
		otherPayments,
		memoOf,
		privateSearchQuery,
		searchAmount,
		rankHits,
		likelyHit,
		assistCandidates,
		assistEmptyReason,
		matchOfReceipt,
		ownNameCandidate,
		receiptChoices,
		receiptDay as receiptPlacedOn,
		transferCandidates,
		migrationCandidates
	} from './matching/view.js';
	import {
		assignedElsewhere,
		findPeriod,
		findsAll,
		inFindPeriod,
		receiptSearchText,
		searchWords
	} from './matching/finder.js';
	import {
		candidateLine,
		classificationLine,
		matchLine,
		pointsBreakdown,
		thresholdsText
	} from './matching/explain.js';
	import { cleanMatchingSettings, feeKey } from './matching/classify.js';
	import {
		linkRepayment,
		markPrivate,
		privateKind,
		privateNote,
		privateSettlement,
		unlinkRepayment,
		unmarkPrivate
	} from './matching/private.js';
	import { cleanDatevSettings, privateAccounts } from './booking/settings.js';
	import { graceWait, localDay } from './matching/grace.js';
	import { intlLocale, list, t } from './i18n/index.js';
	import { copyText } from './copy.js';
	import { paperlessSourceRef } from './paperless/import.js';

	/** @type {{ txId: string, onclose: () => void, onopen: (id: string) => void }} */
	let { txId, onclose, onopen } = $props();

	let tx = $derived(app.transactions.find((x) => x.id === txId) ?? null);
	/**
	 * A crypto disposal's acquisition cost by the books' method and its
	 * realised result (#1224), as the export books it; null for anything else.
	 */
	let disposal = $derived.by(() => {
		if (!tx || !/^-\d+$/.test(String(tx.quantity ?? ''))) return null;
		return (
			realisedResults(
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
			).get(String(tx.id)) ?? null
		);
	});
	/** @param {string} id */
	const receiptById = (id) => app.receipts.find((r) => r.id === id) ?? null;
	let account = $derived(tx ? (app.accounts.find((a) => a.id === tx.accountId) ?? null) : null);
	let classification = $derived(tx ? (app.classifications[tx.id] ?? null) : null);
	// The payment's two tasks, as chips in the header: a receipt (or none needed), an account.
	let receiptState = $derived(
		!tx
			? 'missing'
			: matchesOfTx(tx.id, app.matches).length
				? 'done'
				: classification || tx.noReceipt || privateKind(tx)
					? 'none-needed'
					: 'missing'
	);
	let showDetails = $state(false);
	/** "Kein fremder Beleg …": no receipt needed, bank fee, Eigenbeleg. */
	let altOpen = $state(false);

	// "Privat (Irrläufer)" (issue #172): one private payment from the business account.
	let privateAsking = $state(false);
	let privateText = $state('');
	let repayOpen = $state(false);
	let privateRules = $derived(privateAccounts(cleanDatevSettings(app.datevSettings)));
	let legalForm = $derived(cleanDatevSettings(app.datevSettings).legalForm);
	let settlement = $derived(tx && privateKind(tx) ? privateSettlement(tx, app.transactions) : null);
	// The other way round: private money that came in on the business account by
	// mistake and is passed on to the private account. The same mechanics, its
	// own words: `…In` for the incoming payment, `…Out` for its pass-on.
	let privateIn = $derived(Boolean(tx?.privateMistake) && (tx?.amountCents ?? 0) > 0);
	let passOn = $derived(Boolean(tx?.privateRepaymentOf?.length) && (tx?.amountCents ?? 0) < 0);
	/** @param {string} key */
	const pk = (key) => `zahlungen.detail.private.${key}${privateIn ? 'In' : ''}`;
	let repayChoices = $derived(
		repayOpen && tx?.privateMistake
			? transferCandidates(tx, app.transactions, { days: 180, anyAccount: true }).filter(
					(o) => !privateKind(o) || o.privateRepaymentOf
				)
			: []
	);
	const startPrivate = () => {
		privateAsking = !privateAsking;
		if (privateAsking && tx) privateText = privateNote(tx);
	};
	const savePrivate = () =>
		act(async () => {
			await markPrivate(/** @type {any} */ (currentStore()), txId, privateText);
			privateAsking = false;
			altOpen = false;
			matchSoon();
		});
	const notPrivate = () =>
		act(async () => {
			await unmarkPrivate(/** @type {any} */ (currentStore()), txId);
			matchSoon();
		});
	/** @param {string} otherId */
	const repayWith = (otherId) =>
		act(async () => {
			await linkRepayment(/** @type {any} */ (currentStore()), txId, otherId);
			repayOpen = false;
		});
	/** @param {string} paymentId @param {string} repaymentId */
	const repayUndo = (paymentId, repaymentId) =>
		act(async () => {
			await unlinkRepayment(/** @type {any} */ (currentStore()), paymentId, repaymentId);
		});
	// The transaction in the block explorer as a QR code, to open it on a phone.
	let explorerQrOpen = $state(false);
	// The ⋯ menu of a Bitcoin booking's head (#1037).
	let headMenu = $state(false);
	// The payment's name and, for a crypto booking, who sent and who received (bank/payee.js).
	let book = $derived(addressBook(app));
	let payee = $derived(tx ? payeeName(tx, book) : null);
	let parties = $derived(
		tx
			? walletParties(
					tx,
					app.accounts.find((a) => a.id === tx?.accountId),
					book
				)
			: null
	);
	// An own transfer names the account it went to, not an address (issue #254).
	let counterAccount = $derived.by(() => {
		const otherId =
			classification?.kind === 'own-transfer' ? classification.counterBookingId : null;
		const other = otherId ? app.transactions.find((o) => o.id === otherId) : null;
		return other ? (app.accounts.find((a) => a.id === other.accountId) ?? null) : null;
	});
	let heading = $derived.by(() => {
		if (parties && counterAccount) return accountLabel(counterAccount);
		// A bare address is no name: say which way it went.
		const other = parties && tx ? (txDirection(tx) < 0 ? parties.to : parties.from) : null;
		if (tx && other && !other.own && other.address && other.label === shortAddress(other.address)) {
			return t(
				txDirection(tx) < 0 ? 'zahlungen.detail.toAddress' : 'zahlungen.detail.fromAddress',
				{
					address: other.label
				}
			);
		}
		return payee?.name;
	});
	// "Wohin ging das Geld?" (issue #254): for a wallet transfer nothing explains yet.
	let whereOpen = $derived(
		Boolean(
			tx &&
				parties &&
				!parties.fee &&
				!classification &&
				!tx.receiptId &&
				!tx.noReceipt &&
				tx.counterpartyAddress
		)
	);
	// An own account that got (or sent) about the same quantity of the same asset that day.
	let whereCandidate = $derived.by(() => {
		if (!whereOpen || !tx || !/^-?\d+$/.test(String(tx.quantity ?? ''))) return null;
		return (
			transferCandidates(tx, app.transactions, { days: 1, limit: 5 }).find((o) => {
				if (o.asset !== tx?.asset || !/^-?\d+$/.test(String(o.quantity ?? ''))) return false;
				const [mine, theirs] = quantitiesOf(/** @type {Record<string, any>} */ (tx), o);
				const gap = mine > theirs ? mine - theirs : theirs - mine;
				// Within 3 %: an exchange may keep a fee of its own.
				return mine > 0n && gap * 100n <= mine * 3n;
			}) ?? null
		);
	});
	// The other bookings with the same address, newest first.
	let sameAddress = $derived(
		whereOpen && tx
			? app.transactions
					.filter(
						(o) =>
							!o.deleted && o.id !== tx?.id && o.counterpartyAddress === tx?.counterpartyAddress
					)
					.sort((a, b) => String(b.bookedOn).localeCompare(String(a.bookedOn)))
			: []
	);
	// "Was war diese Zahlung?" (matching/AddressKind.svelte): a crypto transfer
	// to or from an address – a wallet's booking, or an exchange's withdrawal –
	// that nothing else explains. What the person says is kept for the address.
	let addressKind = $derived(tx ? addressKindOf(app.partners ?? [], tx) : null);
	let addressKindOpen = $derived(
		Boolean(
			tx &&
				tx.movement === 'transfer' &&
				!tx.receiptId &&
				!tx.noReceipt &&
				!privateKind(tx) &&
				isAddressAlias(txAlias(tx)) &&
				(!classification || classification.via === 'address' || classification.via === 'custodian')
		)
	);
	// A Bitcoin booking's transaction (issue #1037): its inputs → outputs, ours
	// marked – and, for a receipt, whether the sender looks like an exchange's
	// or a payment service's payout wallet. Then the answer is this booking's
	// alone: one for the address would label every later payout from it.
	let flow = $derived(tx ? utxoFlow(tx) : null);
	let senderOthers = $derived(
		tx && flow && tx.counterpartyAddress
			? app.transactions.filter(
					(o) => !o.deleted && o.id !== tx?.id && o.counterpartyAddress === tx?.counterpartyAddress
				).length
			: 0
	);
	let payout = $derived(tx ? payoutSignals(tx, { others: senderOthers }) : null);
	/** @type {'in' | 'out' | 'own'} */
	let headDirection = $derived(
		classification?.kind === 'own-transfer' && classification.via !== 'custodian' && counterAccount
			? 'own'
			: tx && txDirection(tx) < 0
				? 'out'
				: 'in'
	);
	let perBooking = $derived(Boolean(payout?.payout));
	// A name remembered for such an address before: for review.
	let payoutReview = $derived(
		perBooking && addressKind && !addressKind.booking ? addressKind : null
	);
	// Own money at an exchange: one of the exchange accounts in the books.
	let exchanges = $derived(
		app.accounts
			.filter((a) => a.source === 'kraken' && !a.deleted && (!a.asset || a.asset === tx?.asset))
			.map((a) => ({ id: String(a.id), label: accountLabel(a) }))
	);
	/**
	 * @param {'vendor' | 'private' | 'custodian'} kind
	 * @param {string} name
	 * @param {string} [accountId]
	 */
	const saveAddressKind = (kind, name, accountId) =>
		act(async () => {
			const store = currentStore();
			if (!store || !tx) return;
			if (perBooking) await sayForBooking(store, String(tx.id), kind, name, { accountId });
			else await nameAddress(store.partners, tx, name, kind);
			await refreshNow();
			matchSoon();
		});
	const forgetAddressKind = () =>
		act(async () => {
			const store = currentStore();
			if (!store || !tx) return;
			if (addressKind?.booking) await sayForBooking(store, String(tx.id), null);
			else await forgetAddress(store.partners, tx);
			await refreshNow();
			matchSoon();
		});
	/** A payout wallet's remembered name: kept for this booking only, or dropped for the address. @param {boolean} keep */
	const reviewPayoutName = (keep) =>
		act(async () => {
			const store = currentStore();
			if (!store || !tx || !payoutReview) return;
			if (keep) {
				await sayForBooking(store, String(tx.id), payoutReview.kind, payoutReview.name);
			}
			await forgetAddress(store.partners, tx);
			await refreshNow();
			matchSoon();
		});
	/** @param {string} otherId */
	const linkCandidate = (otherId) =>
		act(async () => {
			await linkTransfer(/** @type {any} */ (currentStore()), txId, otherId);
			matchSoon();
		});

	// "Als Gegenbuchung verknüpfen …" (issue #98): the other side of an own transfer, by hand.
	let linkOpen = $state(false);
	// What the other side is: an own transfer, or a charge's refund (issue #119).
	let linkMode = $state(/** @type {'transfer' | 'refund' | 'swap'} */ ('transfer'));
	let linkQuery = $state('');
	/** @type {{ pick: { id: string, confidence: string, reason: string } | null } | null} */
	let linkAi = $state(null);
	let linkAsking = $state(false);
	let othersOpen = $state(false);
	/** @param {string} id */
	const scrollToPart = (id) =>
		document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	// A wallet's incoming transfer with a memo, not yet explained: usually one's own
	// withdrawal from an exchange, with the memo typed there.
	let memoIn = $derived(
		tx &&
			!classification &&
			!tx.receiptId &&
			walletChain(tx.source) &&
			tx.movement === 'transfer' &&
			Number(tx.amountCents ?? 0) > 0
			? memoOf(tx)
			: null
	);
	// An exchange trade's other leg, when this booking is one.
	// Bookings that belong with this one (matching/related.js), and its receipts: one click away.
	let related = $derived(
		tx ? (relatedIndex(app.transactions, app.classifications).get(tx.id) ?? []) : []
	);
	/** @param {string} id */
	const receiptHref = (id) => `${resolve('/belege')}?receipt=${encodeURIComponent(id)}`;
	/** @param {Record<string, any>} other */
	const relatedAccount = (other) => {
		const a = app.accounts.find((x) => x.id === other.accountId);
		return a ? accountLabel(a) : payeeName(other, book).name;
	};
	let tradeOther = $derived(
		tx && tx.movement === 'trade' ? (tradeSides(app.transactions).get(tx.id) ?? null) : null
	);
	let links = $derived(tx ? matchesOfTx(tx.id, app.matches) : []);
	let linked = $derived(
		links.flatMap((m) => {
			const receipt = app.receipts.find((r) => r.id === m.receiptId);
			return receipt ? [{ match: m, receipt }] : [];
		})
	);
	// What the purpose says about invoices, against the books (#934).
	let invoiceFindings = $derived(
		tx && !parties ? purposeFindings(tx, app.receipts, linked[0]?.receipt ?? null) : null
	);
	// A swap's receipt (#1115): the service's mail for both legs, and what it says of them.
	let swapReceipt = $derived.by(() => {
		if (!tx || classification?.kind !== 'crypto-swap' || !classification.counterBookingId) {
			return null;
		}
		const other = app.transactions.find((o) => o.id === classification?.counterBookingId);
		const first = linked[0];
		if (!other || !first) return null;
		const out = String(tx.quantity ?? '').startsWith('-') ? tx : other;
		const got = out === tx ? other : tx;
		const check = swapReceiptCheck(
			/** @type {{ subject?: string, excerpt?: string, text?: string }} */ (first.receipt),
			out,
			got
		);
		return {
			receiptId: String(first.receipt.id),
			ids: [String(tx.id), String(other.id)],
			shared: matchesOfTx(String(other.id), app.matches).some(
				(m) => m.receiptId === first.receipt.id
			),
			check,
			// What the mail says against what is booked, for each side that differs.
			mismatches: /** @type {const} */ ([
				[check.out, out],
				[check.got, got]
			])
				.filter(([c]) => c.state === 'mismatch')
				.map(([c, leg]) =>
					t('zahlungen.detail.swapReceipt.leg', {
						mail: `${c.mail} ${c.asset}`,
						booked: quantityText(leg).replace(/^[-−]/, '')
					})
				)
		};
	});
	const swapReceiptBoth = () =>
		act(async () => {
			if (!swapReceipt || swapReceipt.shared) return;
			await linkSwapReceipt(
				/** @type {any} */ (currentStore()),
				swapReceipt.receiptId,
				swapReceipt.ids
			);
		});

	let choices = $derived(
		tx
			? receiptChoices(tx, app.receipts, app.matches, {
					companyNames: app.matchingSettings?.companyNames ?? [],
					learnedVendors: learnedVendors(app.partners ?? []),
					// An invoice paid in part elsewhere is offered as one more instalment (#258).
					transactions: app.transactions
				})
			: []
	);
	let suggestions = $derived(choices.filter((c) => c.suggested));
	let others = $derived(tx ? otherPayments(tx, app.transactions) : []);
	let othersWithout = $derived(others.filter((o) => !isTxCovered(o, app.classifications)).length);
	// "Ist das ein eigenes Konto?" (#256): this booking came from, or went to, an
	// IBAN that sends under the company's name.
	// Two own wallets, two assets, minutes apart: maybe one swap over a service (#1115).
	let swapOffer = $derived.by(() => {
		if (!tx || classification?.counterBookingId || tx.movement === 'fee') return null;
		const settings = cleanMatchingSettings(app.matchingSettings);
		const other = swapSuggestions(app.transactions, {
			accounts: app.accounts,
			taken: takenIds(settings, app.classifications),
			notSwaps: settings.notSwaps,
			ownSwaps: settings.ownSwaps
		}).get(String(tx.id));
		if (!other) return null;
		const out = String(tx.quantity ?? '').startsWith('-') ? tx : other;
		const got = out === tx ? other : tx;
		const minutes = Math.round(
			(Date.parse(String(got.bookedAt)) - Date.parse(String(out.bookedAt))) / 60_000
		);
		return {
			other,
			out: quantityText(out).replace(/^[-−]/, ''),
			got: quantityText(got).replace(/^[-−]/, ''),
			minutes: Math.max(0, minutes),
			account: relatedAccount(other)
		};
	});
	const answerSwapOffer = (/** @type {boolean} */ yes) =>
		act(async () => {
			if (!swapOffer) return;
			const store = /** @type {any} */ (currentStore());
			if (yes) await linkSwap(store, txId, String(swapOffer.other.id));
			else await rejectSwapSuggestion(store, txId, String(swapOffer.other.id));
			matchSoon();
		});

	let ownIbanOffer = $derived.by(() => {
		if (!tx?.counterpartyIban) return null;
		const settings = cleanMatchingSettings(app.matchingSettings);
		return ownIbanSuggestionFor(
			ownIbanSuggestions({
				transactions: app.transactions,
				classifications: app.classifications,
				ownIbans: settings.ownIbans,
				notOwnIbans: settings.notOwnIbans,
				companyNames: settings.companyNames,
				notOneSided: settings.notOneSided
			}),
			tx
		);
	});
	const answerOwnIban = (/** @type {boolean} */ yes) =>
		act(async () => {
			if (!ownIbanOffer) return;
			await (yes ? addOwnIban : rejectOwnIban)(
				/** @type {any} */ (currentStore()),
				ownIbanOffer.iban
			);
			matchSoon();
		});
	// "Diese Regel vergessen" (#320): the learned bank fee that covers this booking.
	const forgetFeeRule = () =>
		act(async () => {
			const key = feeKey(/** @type {any} */ (tx));
			if (key) await forgetBankFee(/** @type {any} */ (currentStore()), key);
			matchSoon();
		});
	let ruleLine = $derived(
		tx
			? classificationLine(classification, { accounts: app.accounts, noReceipt: tx.noReceipt })
			: null
	);
	// The open questions about this booking: its missing receipt (with the
	// receipts that come close), or a receipt that might be this booking's.
	let openQuestions = $derived(
		tx
			? app.questions
					// Which counter-booking it is (#29): the twins hint below says it, with "Link by hand".
					.filter((q) => q.state === 'open' && !q.deleted && q.kind !== 'transfer-candidates')
					.map((q) => {
						const candidates = Array.isArray(q.candidates) ? q.candidates : [];
						const items =
							q.transactionId === tx.id
								? candidates.map((/** @type {any} */ c) => ({
										receipt: receiptById(c.receiptId),
										candidate: c
									}))
								: candidates
										.filter((/** @type {any} */ c) => c.transactionId === tx.id)
										.map((/** @type {any} */ c) => ({
											receipt: receiptById(q.receiptId),
											candidate: c
										}));
						return { q, items, mine: q.transactionId === tx.id };
					})
					.filter((x) => x.mine || x.items.length > 0)
			: []
	);
	let waitDays = $derived(
		tx && !isTxCovered(tx, app.classifications)
			? graceWait(tx, cleanMatchingSettings(app.matchingSettings).graceDays, localDay())
			: null
	);

	let assigning = $state(false);
	/** Whether a receipt is being looked for here: the search, the tabs and the choices show. */
	let finding = $derived(
		Boolean(tx) && ((!linked.length && !classification && !tx?.noReceipt) || assigning)
	);
	let askingReason = $state(false);
	let reason = $state('');
	/** @type {string | null} */
	let error = $state(null);
	let busy = $state(false);

	/** @type {ReturnType<typeof createBridgeClient> | null} */
	let client = $state(null);
	/** @type {any[] | null} */
	let hits = $state(null);
	/** @type {any | null} the hit that is clearly the receipt (likelyHit) */
	let likely = $state(null);
	/** Without a clear hit every hit shows; with one, the rest on request. */
	let allHits = $state(true);
	let searching = $state(false);
	// "✦ KI-Vorschlag" under "Beleg zuordnen" (bridge POST /match/assist).
	let aiPicking = $state(false);
	/**
	 * What the model answered, and what it was given (issue #167).
	 * @type {{ pick: { id: string, confidence: string, reason: string } | null, reason: string, model: string, seconds: number, sent: string[], checked: { id: string, vendor?: string, amount?: string, currency?: string, date?: string, number?: string }[] } | null}
	 */
	let aiChoice = $state(null);
	let aiCandidates = $derived(tx ? assistCandidates(tx, choices) : []);
	let aiEmpty = $derived(tx ? assistEmptyReason(tx, choices) : null);
	let aiChoiceRow = $derived.by(() => {
		const id = /** @type {string | undefined} */ (
			aiChoice ? /** @type {any} */ (aiChoice).pick?.id : undefined
		);
		return id ? (choices.find((c) => c.receipt.id === id) ?? null) : null;
	});
	let assisting = $state(false);
	/** @type {Awaited<ReturnType<ReturnType<typeof createBridgeClient>['mailAssist']>> | null} */
	let assist = $state(null);
	/** @type {string | null} */
	let importingId = $state(null);
	/** @type {string | null} */
	let importNote = $state(null);
	/** @type {string | null} the mail last taken over: its receipts are offered for this booking */
	let hitMailId = $state(null);
	let hitReceipts = $derived(
		hitMailId
			? app.receipts
					.filter((r) => !r.deleted && r.mailId === hitMailId)
					.map((r) => ({ receipt: r, match: matchOfReceipt(r.id, app.matches) }))
			: []
	);

	/** @type {HTMLElement | undefined} */
	let panel = $state();

	let portal = $derived(tx ? portalLink(tx, app.partners) : null);
	let uploading = $state(false);
	/** @type {{ text: string, warnings: string[], move?: { receiptId: string, fromId: string } } | null} */
	let uploadResult = $state(null);
	/** "Hierher umhängen": the receipt was another booking's; moved on the person's word. */
	const moveHere = () =>
		act(async () => {
			const move = uploadResult?.move;
			if (!move || !tx) return;
			await moveReceipt({
				store: /** @type {any} */ (currentStore()),
				receiptId: move.receiptId,
				tx,
				fromTransactionId: move.fromId,
				ctx: { companyNames: app.matchingSettings?.companyNames ?? [] }
			});
			uploadResult = { text: t('zahlungen.detail.uploadMoved'), warnings: [] };
		});
	let dropping = $state(false);
	let hasFolder = $state(false);
	let folderChecking = $state(false);
	/** @type {string | null} */
	let folderNote = $state(null);

	// "Beim Anbieter holen"
	/** @type {{ url: string, token: string } | null} */
	let bridgeAt = $state(null);
	/** @type {import('./portals/client.js').PortalInfo[]} */
	let vendorPortals = $state([]);
	let vendorBusy = $state(false);
	/** @type {string | null} */
	let vendorNote = $state(null);
	/** @type {{ receipt: import('#lib/store/repository.js').StoredRecord, score: number, reasons: string[] } | null} */
	let vendorFit = $state(null);
	let recordingVendor = $state(false);
	let portalClient = $derived(bridgeAt ? createPortalClient(bridgeAt) : null);
	let vendorPortal = $derived(tx ? portalForCounterparty(vendorPortals, tx.counterparty) : null);

	onMount(() => {
		panel?.focus();
		const store = currentStore();
		if (!store) return;
		if (folderSupported()) savedFolder().then((h) => (hasFolder = Boolean(h)));
		readBridgeRecord(store.settings).then((saved) => {
			if (!pairedWith(saved)) return;
			client = createBridgeClient({ url: saved.url, token: saved.token ?? null });
			// Customer portals are HTTP's only (bridge/src/stream.js): with the token alone.
			// A token is written with its url (bridge-state.svelte.js `pairBridge`).
			bridgeAt = saved.token
				? { url: /** @type {string} */ (saved.url), token: saved.token }
				: null;
			// "Paperless" among the sources only where the bridge has it set up.
			client
				.health()
				.then((h) => (paperlessOn = /** @type {any} */ (h)?.paperless?.configured === true))
				.catch(() => {});
			void loadPortals();
		});
	});

	// Another booking opened in the same panel starts afresh.
	$effect(() => {
		void txId;
		assigning = false;
		showDetails = false;
		altOpen = false;
		othersOpen = false;
		findQuery = '';
		findText = '';
		findTab = null;
		askingReason = false;
		reason = '';
		error = null;
		hits = null;
		paperlessHits = null;
		importNote = null;
		uploadResult = null;
		folderNote = null;
		vendorNote = null;
		vendorFit = null;
		recordingVendor = false;
	});

	async function loadPortals() {
		if (!portalClient) return;
		vendorPortals = await portalClient.list().catch(() => []);
	}

	/**
	 * After new receipts came from a portal: linked to this booking already by
	 * the matching, or the one that fits offered for it.
	 *
	 * @param {string[]} ids the new receipts
	 * @param {string} [counts] what the fetch said
	 */
	function offerFrom(ids, counts = '') {
		vendorFit = null;
		if (!tx) return;
		const linkedHere = new Set(matchesOfTx(tx.id, app.matches).map((m) => m.receiptId));
		if (ids.some((id) => linkedHere.has(id))) {
			vendorNote = counts + t('zahlungen.detail.vendor.linked');
			return;
		}
		const fresh = app.receipts.filter((r) => ids.includes(r.id));
		vendorFit = fittingReceipt(tx, fresh, app.matches, {
			companyNames: app.matchingSettings?.companyNames ?? []
		});
		vendorNote =
			counts + (ids.length && !vendorFit ? t('zahlungen.detail.vendor.nothingFits') : '');
	}

	async function vendorLogin() {
		if (!portalClient || !vendorPortal) return;
		vendorBusy = true;
		error = null;
		try {
			await portalClient.login(vendorPortal.id);
			await loadPortals();
		} catch (e) {
			error = message(e);
		} finally {
			vendorBusy = false;
		}
	}

	async function vendorFetch() {
		const store = currentStore();
		const blobs = currentBlobs();
		if (!portalClient || !bridgeAt || !vendorPortal || !store || !blobs || !tx) return;
		vendorBusy = true;
		error = null;
		vendorNote = null;
		vendorFit = null;
		try {
			const r = await fetchPortal({
				...bridgeAt,
				client: portalClient,
				portal: vendorPortal.id,
				name: vendorPortal.name,
				since: sinceFor(tx.bookedOn),
				store,
				blobs
			});
			await refreshNow();
			if (r.created.length) await runMatchingNow();
			offerFrom(
				r.created.map((x) => x.id),
				t('zahlungen.detail.vendor.result', {
					listed: r.answer.listed,
					new: r.counts.new,
					known: r.counts.known + r.answer.skipped
				})
			);
		} catch (e) {
			error = message(e);
		} finally {
			vendorBusy = false;
			void loadPortals();
		}
	}

	let paperlessOn = $state(false);
	/** @type {Omit<import('#lib/paperless/import.js').PaperlessDocument, 'content'>[] | null} */
	let paperlessHits = $state(null);
	let paperlessSearching = $state(false);
	/** @type {number | null} */
	let paperlessTaking = $state(null);

	/** Paperless' full-text search, for the search text – or the counterparty when there is none. */
	async function searchPaperless() {
		if (!client || !tx) return;
		const query = findQuery.trim() || String(tx.counterparty ?? '').trim();
		if (!query) return;
		paperlessSearching = true;
		error = null;
		try {
			paperlessHits = await client.paperlessSearch(query);
		} catch (e) {
			error = message(e);
		} finally {
			paperlessSearching = false;
		}
	}

	/**
	 * A Paperless document into the books and onto this booking: as an upload
	 * would be, read and linked as the person's decision, kept as from Paperless
	 * (a later Paperless fetch knows it).
	 *
	 * @param {Omit<import('#lib/paperless/import.js').PaperlessDocument, 'content'>} doc
	 */
	async function takePaperless(doc) {
		if (!client) return;
		paperlessTaking = doc.id;
		error = null;
		try {
			const bytes = await client.paperlessDocument(doc.id);
			await attachHere(
				{ name: doc.originalFileName || `paperless-${doc.id}.pdf`, bytes },
				{
					source: 'paperless',
					sourceRef: paperlessSourceRef(doc.id),
					fields: {
						from: doc.correspondent ?? null,
						subject: doc.title || null,
						receivedAt: doc.created ?? (doc.added ? doc.added.slice(0, 10) : null),
						paperless: {
							id: doc.id,
							title: doc.title,
							created: doc.created,
							added: doc.added,
							correspondent: doc.correspondent,
							documentType: doc.documentType,
							tags: doc.tags ?? []
						}
					}
				}
			);
		} catch (e) {
			error = message(e);
		} finally {
			paperlessTaking = null;
		}
	}

	/** @param {File | undefined} file */
	async function uploadHere(file) {
		if (!file) return;
		await attachHere({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
	}

	/**
	 * A file into the books and onto this booking, as the person's decision: an
	 * upload, or a document picked from Paperless (`origin`).
	 *
	 * @param {{ name: string, bytes: Uint8Array }} file
	 * @param {{ source: import('./receipts/import.js').ReceiptSource, sourceRef: string, fields?: Record<string, any> }} [origin]
	 */
	async function attachHere(file, origin) {
		const store = currentStore();
		const blobs = currentBlobs();
		if (!store || !blobs || !tx) return;
		uploading = true;
		error = null;
		uploadResult = null;
		const booking = tx;
		try {
			const r = await attachUpload({
				store,
				blobs,
				client,
				tx: booking,
				file,
				ctx: { companyNames: app.matchingSettings?.companyNames ?? [] },
				...(origin ? { origin } : {})
			});
			if (r.outcome === 'linked-elsewhere' && r.receipt) {
				const other = r.elsewhere;
				uploadResult = {
					text: t('zahlungen.detail.uploadElsewhere', {
						vendor: receiptVendor(r.receipt),
						booking: other
							? `${other.counterparty || '—'}, ${formatDate(String(other.bookedOn))}, ${formatMoney(other.amountCents ?? 0, other.currency ?? 'EUR')}`
							: t('zahlungen.detail.uploadElsewhereUnknown')
					}),
					warnings: [],
					...(other ? { move: { receiptId: String(r.receipt.id), fromId: String(other.id) } } : {})
				};
				return;
			}
			if (r.outcome !== 'linked' || !r.receipt) {
				uploadResult = {
					text: t(
						r.outcome === 'too-large'
							? 'zahlungen.detail.uploadTooLarge'
							: 'zahlungen.detail.uploadUnsupported'
					),
					warnings: []
				};
				return;
			}
			const receipt = r.receipt;
			const line = matchLine(
				{ state: 'confirmed', score: r.score, reasons: [...r.reasons, 'manual'] },
				{ tx: booking, receipt }
			);
			uploadResult = {
				text:
					t('zahlungen.detail.uploaded', { vendor: receiptVendor(receipt) }) +
					(r.duplicate ? t('zahlungen.detail.uploadedDuplicate') : '') +
					t('zahlungen.detail.uploadedPoints', { line }),
				warnings: [
					...r.warnings.map((w) =>
						t(`zahlungen.detail.warn.${w}`, {
							receipt: receiptAmount(receipt),
							tx: formatMoney(booking.amountCents ?? 0, booking.currency),
							number: receipt.invoiceNumber ?? ''
						})
					),
					...(r.extractError
						? [t('zahlungen.detail.uploadReadFailed', { error: r.extractError })]
						: [])
				]
			};
			await refreshNow();
			await runMatchingNow();
		} catch (e) {
			error = message(e);
		} finally {
			uploading = false;
		}
	}

	/** @param {Event} event */
	async function onUploadHere(event) {
		const input = /** @type {HTMLInputElement} */ (event.currentTarget);
		await uploadHere(input.files?.[0]);
		input.value = '';
	}

	/** @param {DragEvent} event */
	async function onDropHere(event) {
		event.preventDefault();
		dropping = false;
		await uploadHere(event.dataTransfer?.files?.[0]);
	}

	async function checkFolder() {
		folderChecking = true;
		folderNote = null;
		error = null;
		try {
			const r = await checkFolderNow({ prompt: true });
			folderNote = !r?.permitted
				? t('zahlungen.detail.folderDenied')
				: r.created
					? [
							t('zahlungen.detail.folderResult', { count: r.created }),
							r.waiting ? t('zahlungen.detail.folderWaiting', { count: r.waiting }) : '',
							r.images ? t('zahlungen.detail.folderImages', { count: r.images }) : ''
						]
							.filter(Boolean)
							.join(' ')
					: t('zahlungen.detail.folderNothing');
		} catch (e) {
			error = message(e);
		} finally {
			folderChecking = false;
		}
	}

	/** @param {unknown} e */
	const message = (e) => (e instanceof Error ? e.message : String(e));

	const acknowledgeChange = () =>
		act(async () => {
			await acknowledgeImportChange(/** @type {any} */ (currentStore()), txId);
		});

	/**
	 * What a click here does: the buttons are off while it is written and the
	 * lists are read again, and no longer. The status line at the panel's foot
	 * says so when that takes time, and shows what went wrong.
	 *
	 * @param {() => Promise<unknown>} fn
	 */
	async function act(fn) {
		const store = currentStore();
		if (!store) return;
		busy = true;
		error = null;
		try {
			await fn();
			await refreshNow();
		} catch (e) {
			error = message(e);
		} finally {
			busy = false;
		}
	}
	/**
	 * The matching run a decision asks for: started, not waited for. It takes a
	 * minute and more in large books, longer behind a run under way, and reads
	 * the lists again itself when it ends – the buttons do not stay off for it.
	 */
	const matchSoon = () => void runMatchingNow();
	/** Busy for longer than a blink: then the status line says so. */
	let busyLong = $state(false);
	$effect(() => {
		if (!busy) {
			busyLong = false;
			return;
		}
		const timer = setTimeout(() => (busyLong = true), 300);
		return () => clearTimeout(timer);
	});

	/**
	 * @param {string} receiptId @param {number} score @param {string[]} reasons
	 * @param {boolean} [alongside] one more instalment: the receipt's other links stay (#258)
	 */
	const assign = (receiptId, score, reasons, alongside = false) =>
		act(async () => {
			const store = /** @type {any} */ (currentStore());
			await confirmMatch(store, {
				receiptId,
				transactionId: txId,
				score,
				reasons: [...reasons, 'manual'],
				alongside
			});
			// An invoice in another currency: the day's rate, so what is open shows at once.
			await refreshNow();
			await fillExchangeRates();
			assigning = false;
			if (vendorFit?.receipt.id === receiptId) {
				vendorFit = null;
				vendorNote = t('zahlungen.detail.vendor.assigned');
			}
		});

	async function suggestByAi() {
		if (!client || !tx) return;
		aiPicking = true;
		error = null;
		aiChoice = null;
		try {
			const candidates = aiCandidates;
			// Nothing to send: the page already says why; the model is not asked (#167).
			if (!candidates.length) return;
			const r = await client.matchAssist({
				booking: {
					counterparty: String(tx.counterparty ?? '').slice(0, 200),
					purpose: String(tx.purpose ?? '').slice(0, 1000),
					amount: formatMoney(tx.amountCents ?? 0, tx.currency).replace(/\s*EUR$/, ''),
					day: String(tx.bookedOn ?? '')
				},
				candidates
			});
			const calls = r.llm.calls ?? [];
			aiChoice = {
				pick: r.pick,
				reason: r.reason ?? r.pick?.reason ?? '',
				model: calls.at(-1)?.model ?? '',
				seconds: Math.max(1, Math.round(calls.reduce((n, c) => n + (c.ms ?? 0), 0) / 1000)),
				sent: r.llm.sent ?? [],
				checked: candidates
			};
			await recordEvent(currentStore()?.events, 'match-assist', {
				transactionId: tx.id,
				candidates: candidates.length,
				pick: r.pick?.confidence ?? null,
				model: r.llm.calls.at(-1)?.model ?? null,
				calls: eventCalls(r.llm.calls),
				ms: r.llm.calls.reduce((n, c) => n + (c.ms ?? 0), 0),
				tokensTotal: r.llm.calls.reduce(
					(n, c) => n + (c.usage?.prompt ?? 0) + (c.usage?.completion ?? 0),
					0
				)
			});
		} catch (e) {
			error = message(e);
		} finally {
			aiPicking = false;
		}
	}

	/** @param {string} matchId */
	const unlink = (matchId) =>
		act(async () => unlinkMatch(/** @type {any} */ (currentStore()), matchId));

	const saveNoReceipt = () =>
		act(async () => {
			await setNoReceipt(/** @type {any} */ (currentStore()), txId, reason);
			askingReason = false;
			reason = '';
		});

	let ownName = $derived(
		tx &&
			!tx.noReceipt &&
			// Also for an own transfer found another way, while no company name is set (#176).
			(!classification ||
				(classification.kind === 'own-transfer' &&
					!(app.matchingSettings?.companyNames ?? []).length))
			? ownNameCandidate(tx, app.transactions, app.matchingSettings?.companyNames ?? [])
			: null
	);
	// Twins (#176): several bookings of exactly this amount the other way on own
	// accounts within days, and no rule could tell which is the other side.
	let twins = $derived.by(() => {
		if (!tx || classification || tx.noReceipt || privateKind(tx) || !tx.amountCents) return [];
		const day = Date.parse(`${tx.bookedOn}T00:00:00Z`);
		return app.transactions.filter(
			(o) =>
				!o.deleted &&
				o.accountId !== tx.accountId &&
				o.amountCents === -tx.amountCents &&
				(o.currency ?? 'EUR') === (tx.currency ?? 'EUR') &&
				Math.abs(Date.parse(`${o.bookedOn}T00:00:00Z`) - day) <= 4 * 86_400_000
		);
	});
	let ownNameDismissed = $state(false);
	/** "Ja, Umbuchung" / "Keine Umbuchung" (#29), then the matching runs again. @param {string} questionId @param {'own-transfer' | 'not-transfer'} choice */
	const answerTransfer = (questionId, choice) =>
		act(async () => {
			await answerQuestion(/** @type {any} */ (currentStore()), questionId, { choice });
			matchSoon();
		});
	const acceptOwnName = () =>
		act(async () => {
			if (!ownName) return;
			await addCompanyName(/** @type {any} */ (currentStore()), ownName.name);
			matchSoon();
		});

	// Token migration (#162): the replacement a burned token may have, and a rate by hand.
	let migrationChoices = $derived(
		tx && classification?.kind === 'token-burn'
			? migrationCandidates(tx, app.transactions, app.accounts)
			: []
	);
	/** @param {string} otherId */
	const migrateWith = (otherId) =>
		act(async () => {
			await linkMigration(/** @type {any} */ (currentStore()), txId, otherId);
			matchSoon();
		});
	let rateOpen = $state(false);
	let rateText = $state('');
	// Where a rate by hand comes from (assets/rate-origin.js): typed with the
	// rate, or – `originOpen` – on its own for a rate that stands already.
	const noOrigin = () => ({ from: '', note: '', kind: '', link: '' });
	let originDraft = $state(noOrigin());
	let originOpen = $state(false);
	let rateOrigin = $derived(rateOriginOf(tx?.valuation));
	let originReady = $derived(Boolean(originDraft.from && originDraft.note.trim()));
	/** What the books name already as the same kind of source, newest first. */
	let knownOrigins = $derived.by(() => {
		if (!originDraft.from) return [];
		const notes = app.transactions
			.map((x) => rateOriginOf(x.valuation))
			.filter((o) => o?.from === originDraft.from)
			.map((o) => /** @type {import('./assets/rate-origin.js').RateOrigin} */ (o).note);
		return [...new Set(notes)].slice(0, 10);
	});
	function closeRate() {
		rateOpen = false;
		originOpen = false;
		rateText = '';
		originDraft = noOrigin();
	}
	// Another payment in the same panel: nothing typed for the last one stays.
	$effect(() => {
		void txId;
		untrack(closeRate);
	});
	function openRate() {
		closeRate();
		rateOpen = true;
	}
	function openOrigin() {
		closeRate();
		originDraft = { ...noOrigin(), ...(rateOrigin ?? {}) };
		originOpen = true;
	}
	const saveRate = () =>
		act(async () => {
			const store = /** @type {any} */ (currentStore());
			await setManualRate(
				store,
				txId,
				rateText,
				$state.snapshot(originDraft),
				undefined,
				intlLocale()
			);
			closeRate();
		});
	const saveOrigin = () =>
		act(async () => {
			await setRateOrigin(/** @type {any} */ (currentStore()), txId, $state.snapshot(originDraft));
			closeRate();
		});
	/**
	 * What "Kurs abrufen" found: null before (and while it asks), 'fetched', or
	 * why there is still none – said even when it is the reason already stored,
	 * so a click never looks as if nothing happened. @type {string | null}
	 */
	let rateFetch = $state(null);
	let rateFetching = $state(false);
	/** The day's rate asked again, for this booking alone (wallets/rate-retry.js). */
	const fetchRate = () =>
		act(async () => {
			if (!client) throw new Error(t('zahlungen.detail.rate.noBridge'));
			rateFetching = true;
			rateFetch = null;
			try {
				const store = /** @type {any} */ (currentStore());
				const { priced, missing } = await retryMissingRates({ client, store, ids: [txId] });
				rateFetch = priced ? 'fetched' : (missing[0]?.reason ?? '');
			} finally {
				rateFetching = false;
			}
		});

	// A token marked as fake, by its contract (wallets/fake-tokens.js): never by itself,
	// suggested at most, and undone here.
	let fakeKey = $derived(tx ? markableToken(tx, account) : null);
	let markedFake = $derived(
		classification?.kind === 'token-spam' && classification.via === 'manual'
	);
	let fakeOffered = $derived(
		tx && fakeKey && !markedFake && tx.rateMissing && classification?.kind !== 'token-spam'
	);
	let fakeSuggested = $derived(
		Boolean(tx && fakeOffered && looksUnasked(tx, { account, classified: Boolean(classification) }))
	);
	/** The booking whose token the person is asked about. @type {string | null} */
	let fakeAsked = $state(null);
	let fakeEffect = $derived(
		fakeKey && (markedFake || fakeAsked === txId)
			? markEffect(fakeKey, app)
			: { bookings: 0, exportedMonths: [] }
	);
	const markFake = () =>
		act(async () => {
			if (!fakeKey) return;
			await markFakeToken(/** @type {any} */ (currentStore()), fakeKey, txId);
			fakeAsked = null;
			matchSoon();
		});
	const unmarkFake = () =>
		act(async () => {
			if (!fakeKey || !tx) return;
			await unmarkFakeToken(/** @type {any} */ (currentStore()), fakeKey, {
				id: txId,
				asset: tx.asset
			});
			matchSoon();
		});

	const notTransfer = () =>
		act(async () => {
			if (!classification?.counterBookingId) return;
			await (
				classification.kind === 'refund'
					? rejectRefund
					: classification.kind === 'crypto-swap'
						? unlinkSwap
						: classification.kind === 'token-migration'
							? unlinkMigration
							: rejectTransfer
			)(/** @type {any} */ (currentStore()), txId, classification.counterBookingId);
			matchSoon();
		});

	// A swap linked by hand is valued from one side (#1115): which, and whether this one could.
	let swapValue = $derived.by(() => {
		if (classification?.kind !== 'crypto-swap' || classification.via !== 'manual') return null;
		const other = app.transactions.find((o) => o.id === classification?.counterBookingId);
		if (!tx || !other) return null;
		const from =
			tx.valuation?.source === 'swap' ? other : other.valuation?.source === 'swap' ? tx : null;
		if (!from) return null;
		return {
			asset: String(from.asset ?? ''),
			derived: from !== tx,
			canSwitch: from !== tx && Boolean(marketOf(tx)),
			otherId: String(other.id)
		};
	});
	const valueFromHere = () =>
		act(async () => {
			if (!swapValue?.canSwitch) return;
			await setSwapValueFrom(/** @type {any} */ (currentStore()), txId, swapValue.otherId);
			matchSoon();
		});

	let linkChoices = $derived(
		linkOpen && tx
			? transferCandidates(tx, app.transactions, {
					query: linkQuery,
					...(linkMode === 'refund' ? { days: 120, anyAccount: true } : {})
				})
			: []
	);

	async function suggestTransferByAi() {
		if (!client || !tx || !linkChoices.length) return;
		linkAsking = true;
		error = null;
		linkAi = null;
		try {
			const candidates = linkChoices.map((o) => ({ id: String(o.id), ...transferFields(o) }));
			const r = await client.transferAssist({ booking: transferFields(tx), candidates });
			linkAi = { pick: r.pick };
			await recordEvent(currentStore()?.events, 'transfer-assist', {
				transactionId: tx.id,
				candidates: candidates.length,
				pick: r.pick?.confidence ?? null,
				model: r.llm.calls.at(-1)?.model ?? null,
				calls: eventCalls(r.llm.calls),
				ms: r.llm.calls.reduce((n, c) => n + (c.ms ?? 0), 0),
				tokensTotal: r.llm.calls.reduce(
					(n, c) => n + (c.usage?.prompt ?? 0) + (c.usage?.completion ?? 0),
					0
				)
			});
		} catch (e) {
			error = message(e);
		} finally {
			linkAsking = false;
		}
	}
	let linkAiRow = $derived.by(() => {
		const id = /** @type {any} */ (linkAi)?.pick?.id;
		return id ? (linkChoices.find((o) => String(o.id) === id) ?? null) : null;
	});

	/** @param {string} otherId */
	const linkOther = (otherId) =>
		act(async () => {
			await (linkMode === 'refund' ? linkRefund : linkMode === 'swap' ? linkSwap : linkTransfer)(
				/** @type {any} */ (currentStore()),
				txId,
				otherId
			);
			linkOpen = false;
			linkQuery = '';
			linkAi = null;
			altOpen = false;
			matchSoon();
		});

	const bankFee = () =>
		act(async () => {
			await markBankFee(/** @type {any} */ (currentStore()), txId);
			matchSoon();
		});

	const needsReceipt = () =>
		act(async () => setNoReceipt(/** @type {any} */ (currentStore()), txId, null));

	// "Beleg finden": one search text for the lists and the private mailbox.
	let findQuery = $state('');
	/** @type {'passend' | 'zeitraum' | 'alle' | 'postfach' | 'paperless' | 'portal' | null} null: the default for this booking */
	let findTab = $state(null);
	// The search text the receipt lists filter by: a moment after the last key,
	// so ~2000 receipts are not filtered on every key.
	let findText = $state('');
	$effect(() => {
		const q = findQuery;
		const timer = setTimeout(() => (findText = q), 150);
		return () => clearTimeout(timer);
	});
	/** Typing leaves the period for every receipt; a source picked by hand stays. */
	const onFindInput = () => {
		if (findTab === 'passend' || findTab === 'zeitraum') findTab = null;
	};
	/** The search text, when the bridge takes it as its text (3–100 plain characters). */
	let freeText = $derived.by(() => {
		const q = findQuery.replace(/\s+/g, ' ').trim();
		return q.length >= 3 && q.length <= 100 && !/["\\\r\n]/.test(q) ? q : null;
	});
	let baseQuery = $derived.by(() => {
		if (!tx) return null;
		// Never search for ourselves: company names and own names (#231).
		const s = cleanMatchingSettings(app.matchingSettings);
		return privateSearchQuery(tx, app.partners ?? [], {
			ownNames: [...s.companyNames, ...s.ownNames]
		});
	});
	// What the private mailbox is asked: the search text, when given, instead of the telling word.
	let query = $derived(baseQuery && freeText ? { ...baseQuery, text: freeText } : baseQuery);
	/** @param {string} iso @param {number} days */
	const shift = (iso, days) =>
		formatDate(new Date(Date.parse(`${iso}T00:00:00Z`) + days * 864e5).toISOString().slice(0, 10));
	// An exchange's deposit or withdrawal: which chain its hash is on, and the
	// explorer link (#215). An own wallet's booking of the same hash settles it.
	let hashChain = $derived.by(() => {
		if (!tx?.chainTxRef) return null;
		const ref = normalizeTxRef(tx.chainTxRef);
		const mirror = app.transactions.find(
			(o) => !o.deleted && walletChain(o.source) && normalizeTxRef(o.txRef) === ref
		);
		return chainOfHash({
			hash: tx.chainTxRef,
			asset: tx.asset ?? '',
			method: tx.chainMethod ?? '',
			walletChain: mirror ? String(mirror.source) : null
		});
	});
	// An exchange's withdrawal to an address that is no own wallet yet: offered
	// as one (wallets/suggest.js). The own wallets are read when such a payment opens.
	/** @type {import('./wallets/wallet-sync.js').Wallet[] | null} */
	let ownWallets = $state(null);
	$effect(() => {
		if (!tx?.chainAddress && !(tx?.counterpartyAddress && walletChain(tx.source))) return;
		const store = currentStore();
		if (!store) return;
		let stale = false;
		loadWallets(store.settings)
			.then((w) => !stale && (ownWallets = w))
			.catch(() => {});
		return () => {
			stale = true;
		};
	});
	// Confirmations at the chain's height of the last sync (#1037).
	let confirmations = $derived.by(() => {
		if (!tx || !flow) return null;
		const w = (ownWallets ?? []).find(
			(x) => x.chain === tx?.source && x.address === account?.walletAddress
		);
		return confirmationsOf(tx, w?.tipHeight);
	});
	// The one next step of a Bitcoin booking (#1037), in place of the two chips.
	let nextStep = $derived.by(() => {
		if (!tx || !flow) return null;
		const said = addressKind;
		const incoming = txDirection(tx) > 0;
		if (receiptState === 'missing') {
			if ((whereOpen || addressKindOpen) && !said) {
				return {
					done: false,
					label: t(
						incoming ? 'zahlungen.detail.nextStep.askIn' : 'zahlungen.detail.nextStep.askOut'
					),
					hint: t('zahlungen.detail.nextStep.askHint'),
					action: null,
					state: t('zahlungen.detail.nextStep.open')
				};
			}
			return {
				done: false,
				label:
					said?.kind === 'vendor'
						? t(
								incoming
									? 'zahlungen.detail.nextStep.invoiceOf'
									: 'zahlungen.detail.nextStep.receiptOf',
								{ name: said.name }
							)
						: t(
								incoming ? 'zahlungen.detail.nextStep.invoice' : 'zahlungen.detail.nextStep.receipt'
							),
				hint: t('zahlungen.detail.status.receipt.missing'),
				action: {
					label: t(
						incoming
							? 'zahlungen.detail.nextStep.invoiceButton'
							: 'zahlungen.detail.nextStep.receiptButton'
					),
					run: () => scrollToPart('tx-receipt-part')
				},
				state: ''
			};
		}
		if (!isBookingConfirmed(tx)) {
			const own = classification?.kind === 'own-transfer' ? classification : null;
			const from = own
				? String(own.company ?? '') || (counterAccount ? accountLabel(counterAccount) : '')
				: '';
			if (own && own.account && /^\d+$/.test(String(own.account))) {
				return {
					done: false,
					label: from
						? t(
								incoming
									? 'zahlungen.detail.nextStep.transferFrom'
									: 'zahlungen.detail.nextStep.transferTo',
								{ name: from }
							)
						: t('zahlungen.detail.nextStep.transfer'),
					hint: t('zahlungen.detail.nextStep.transferHint', { account: own.account }),
					action: {
						label: t('zahlungen.detail.nextStep.transferButton'),
						run: () => bookAs(String(own.account)),
						testid: 'tx-next-step-book'
					},
					state: ''
				};
			}
			return {
				done: false,
				label: t('zahlungen.detail.nextStep.konto'),
				hint: t('zahlungen.detail.status.konto.missingHint'),
				action: {
					label: t('zahlungen.detail.nextKonto'),
					run: () => scrollToPart('tx-konto-part')
				},
				state: ''
			};
		}
		return {
			done: true,
			label: t('zahlungen.detail.nextStep.done'),
			hint: t(`zahlungen.detail.status.receipt.${receiptState}`),
			action: null,
			state: t('zahlungen.detail.nextStep.doneState')
		};
	});
	/** Book on the account the classification names: an own transfer (1360). @param {string} number */
	const bookAs = (number) =>
		act(async () => {
			const store = currentStore();
			if (!store || !tx) return;
			await confirmBooking(/** @type {any} */ (store), String(tx.id), { account: number });
			await refreshNow();
		});
	let walletOffer = $derived.by(() => {
		if (!tx || !ownWallets) return null;
		if (tx.chainAddress) {
			return walletSuggestion({
				address: tx.chainAddress,
				chains: hashChain?.chains ?? [],
				method: tx.chainMethod ?? '',
				asset: tx.asset ?? '',
				wallets: ownWallets
			});
		}
		// A wallet's own booking: the other address on its chain – or, for an IBC
		// transfer, on the Cosmos chain its prefix names.
		const chain = walletChain(tx.source);
		if (!chain || !tx.counterpartyAddress) return null;
		const there =
			chain.kind === 'cosmos' ? (cosmosChainOf(String(tx.counterpartyAddress)) ?? chain) : chain;
		return walletSuggestion({
			address: tx.counterpartyAddress,
			chains: [there],
			wallets: ownWallets
		});
	});
	/** @param {string} chain */
	async function offerWallet(chain) {
		if (!walletOffer) return;
		proposeWallet({ chain, address: walletOffer.address });
		await goto(resolve('/integrationen/[id]', { id: 'wallets' }));
	}
	let searchHint = $derived(
		query && query.terms.length
			? t('zahlungen.detail.privateHintCrypto', {
					from: shift(query.around, -query.days),
					to: shift(query.around, query.days),
					text: query.text ? t('zahlungen.detail.privateHintCryptoText', { text: query.text }) : ''
				})
			: query
				? t(
						!query.text
							? 'zahlungen.detail.privateHintAmount'
							: !freeText && query.textFrom === 'purpose'
								? 'zahlungen.detail.privateHintPurpose'
								: 'zahlungen.detail.privateHint',
						{
							text: query.text ?? '',
							amount: `${query.amount} €`,
							from: shift(query.around, -query.days),
							to: shift(query.around, query.days)
						}
					)
				: ''
	);

	async function search() {
		if (!client || !query) return;
		searching = true;
		error = null;
		importNote = null;
		try {
			const { messages } = await client.mailSearch(query);
			const context = { word: query.text, around: query.around };
			hits = rankHits(messages, context);
			likely = likelyHit(hits, context);
			allHits = !likely;
			assist = null;
		} catch (e) {
			error = message(e);
		} finally {
			searching = false;
		}
	}

	/**
	 * "Mit KI weitersuchen" (bridge POST /mail/assist): new hits join the old
	 * ones; the model's pick, when there is one, goes first and is marked.
	 */
	async function assistSearch() {
		if (!client || !tx || !query) return;
		assisting = true;
		error = null;
		importNote = null;
		try {
			const r = await client.mailAssist({
				counterparty: String(tx.counterparty ?? '').trim() || query.text || '—',
				purpose: String(tx.purpose ?? ''),
				amount: query.amount ?? searchAmount(Number(tx.amountCents ?? 0)),
				around: query.around,
				days: query.days,
				knownDomains: query.from
			});
			// Old and new hits by id, their matched criteria joined.
			/** @type {any[]} */
			const joined = [...(hits ?? [])];
			for (const m of r.messages) {
				const k = joined.findIndex((h) => h.id === m.id);
				if (k === -1) joined.push(m);
				else
					joined[k] = {
						...joined[k],
						matched: [...new Set([...(joined[k].matched ?? []), ...(m.matched ?? [])])]
					};
			}
			const context = { word: query.text, around: query.around };
			const ranked = rankHits(joined, context);
			const picked = r.pick ? (ranked.find((h) => h.id === r.pick?.id) ?? null) : null;
			hits = picked ? [picked, ...ranked.filter((h) => h !== picked)] : ranked;
			likely = picked ?? likelyHit(ranked, context);
			allHits = !likely;
			assist = r;
			await recordEvent(currentStore()?.events, 'mail-assist', {
				transactionId: tx.id,
				terms: r.terms.length,
				domains: r.domains.length,
				mails: r.messages.length,
				pick: r.pick?.confidence ?? null,
				model: r.llm.calls.at(-1)?.model ?? null,
				calls: eventCalls(r.llm.calls),
				ms: r.llm.calls.reduce((n, c) => n + (c.ms ?? 0), 0),
				tokensTotal: r.llm.calls.reduce(
					(n, c) => n + (c.usage?.prompt ?? 0) + (c.usage?.completion ?? 0),
					0
				)
			});
		} catch (e) {
			error = message(e);
		} finally {
			assisting = false;
		}
	}

	/**
	 * After a mail was taken over from this booking's search: when the matching
	 * did not link one of its receipts here, the best one that is free is linked
	 * here as the person's decision (they searched for this booking), like an
	 * upload to it. Returns what happened, for the note.
	 *
	 * @param {any} store
	 * @param {string} mailId
	 * @returns {Promise<{ outcome: 'here' | 'linked' | 'elsewhere' | 'unverified' | 'none', score?: number }>}
	 */
	async function linkHitHere(store, mailId) {
		const mine = app.receipts.filter((r) => !r.deleted && r.mailId === mailId);
		const linked = mine.map((r) => ({ r, m: matchOfReceipt(r.id, app.matches) }));
		if (linked.some((x) => x.m?.transactionId === txId)) return { outcome: 'here' };
		const free = linked.filter(
			(x) => !x.m && !needsConfirmation(x.r) && x.r.status !== 'ignoriert'
		);
		const best = choices
			.filter((c) => free.some((x) => x.r.id === c.receipt.id))
			.sort((a, b) => b.score - a.score)[0];
		if (best) {
			await confirmMatch(store, {
				receiptId: best.receipt.id,
				transactionId: txId,
				score: best.score,
				reasons: [...best.reasons, 'manual']
			});
			await refreshNow();
			return { outcome: 'linked', score: best.score };
		}
		if (linked.some((x) => x.m)) return { outcome: 'elsewhere' };
		if (mine.some((r) => needsConfirmation(r))) return { outcome: 'unverified' };
		return { outcome: 'none' };
	}

	/** @param {any} hit */
	async function importHit(hit) {
		const store = currentStore();
		const blobs = currentBlobs();
		if (!store || !blobs || !client) return;
		importingId = hit.id;
		error = null;
		importNote = null;
		// Taken from the search: "Beleg finden" stays open, so its result and the hits stay in view.
		assigning = true;
		hitMailId = null;
		try {
			/** @type {any[]} */
			const created = [];
			// How it was found (receipts/origin.js): by the KI search, or the plain one.
			const found = assist;
			const byAi = found?.messages.some((m) => m.id === hit.id) ?? false;
			const pick = found?.pick && found.pick.id === hit.id ? found.pick : null;
			const model = found?.llm.calls.at(-1)?.model ?? null;
			await importMailMessages({
				receipts: store.receipts,
				blobs,
				client,
				messages: [hit],
				created,
				events: store.events,
				foundBy: byAi
					? {
							kind: 'mail-assist',
							...(pick ? { confidence: pick.confidence, reason: pick.reason } : {}),
							...(model ? { model: String(model) } : {})
						}
					: { kind: 'mail-search' }
			});
			if (created.length === 0) {
				// Already in the books (the accounting fetch, an earlier click): read what
				// is not read yet, match, and offer it for this booking below.
				for (const record of app.receipts.filter((r) => !r.deleted && r.mailId === hit.id)) {
					if (record.extraction || needsConfirmation(record)) continue;
					if (String(record.mime).startsWith('image/')) continue;
					await extractReceipt({
						client,
						receipts: store.receipts,
						blobs,
						record,
						events: store.events
					});
				}
				await runMatchingNow();
				hitMailId = hit.id;
				const r = await linkHitHere(store, hit.id);
				importNote =
					t('zahlungen.detail.privateDuplicate') +
					' ' +
					t(`zahlungen.detail.hitOutcome.${r.outcome}`, { score: r.score ?? 0 });
				return;
			}
			let unverified = false;
			for (const record of created) {
				if (needsConfirmation(record)) {
					unverified = true;
					continue;
				}
				if (String(record.mime).startsWith('image/')) continue;
				await extractReceipt({
					client,
					receipts: store.receipts,
					blobs,
					record,
					events: store.events
				});
			}
			await runMatchingNow();
			hitMailId = hit.id;
			const r = await linkHitHere(store, hit.id);
			importNote =
				unverified && r.outcome !== 'here' && r.outcome !== 'linked'
					? t('zahlungen.detail.privateImportedUnverified')
					: t('zahlungen.detail.privateImported') +
						' ' +
						t(`zahlungen.detail.hitOutcome.${r.outcome}`, { score: r.score ?? 0 });
		} catch (e) {
			error = message(e);
			await refreshNow();
		} finally {
			importingId = null;
		}
	}

	/** @param {any} hit @returns {{ name: string, kind: string }[]} */
	const hitFiles = (hit) =>
		(hit.attachments ?? []).filter(
			(/** @type {any} */ a) => a.kind === 'pdf' || a.kind === 'image'
		);

	/** @param {KeyboardEvent} e */
	function onKey(e) {
		if (e.key !== 'Escape') return;
		// Esc closes the receipt preview first, the detail after.
		if (peeked) {
			peek.close();
			return;
		}
		onclose();
	}

	// The hover preview of a receipt among the choices (#273, receipts/peek.js).
	/** @typedef {import('#lib/store/repository.js').StoredRecord} Receipt */
	/** @type {{ receipt: Receipt, anchor: HTMLElement } | null} */
	let peeked = $state(null);
	const peek = createPeek({
		onchange: (v) => (peeked = /** @type {{ receipt: Receipt, anchor: HTMLElement } | null} */ (v))
	});
	/** The row a choice's event came from. @param {Event} e */
	const rowOf = (e) =>
		/** @type {HTMLElement} */ (
			/** @type {HTMLElement} */ (e.currentTarget).closest('[data-testid="tx-choice"]')
		);
	// A preview belongs to the payment it was opened on.
	$effect(() => {
		void txId;
		peek.close();
	});

	/** @param {import('#lib/store/repository.js').StoredRecord} r */
	const receiptAmount = (r) =>
		typeof r.amountCents === 'number' ? formatMoney(r.amountCents, r.currency ?? 'EUR') : '—';
	/** @param {import('#lib/store/repository.js').StoredRecord} r */
	const receiptDay = (r) => {
		const d = receiptDate(r);
		return d ? formatDate(d) : '';
	};
	/**
	 * Not read yet: no amount and no date of its own – shown by when it came in, not as "—".
	 * @param {import('#lib/store/repository.js').StoredRecord} r
	 */
	const unread = (r) =>
		typeof r.amountCents !== 'number' && !receiptDate(r) && Boolean(receiptPlacedOn(r));
	/** @param {string[]} reasons */
	const reasonText = (reasons) => (reasons ?? []).map((x) => t(`matching.reason.${x}`)).join(' · ');

	// "Beleg finden": the search text filters the lists (every word somewhere in
	// vendor, amount, date, number, sender, subject or file name).
	let searchTexts = $derived(
		new Map(
			app.receipts.map((r) => [r.id, receiptSearchText(r, [receiptAmount(r), receiptDay(r)])])
		)
	);
	let findWords = $derived(searchWords(findText));
	/** @param {import('#lib/store/repository.js').StoredRecord} r */
	const findsReceipt = (r) =>
		!findWords.length || findsAll(searchTexts.get(r.id) ?? receiptSearchText(r), findWords);
	/** How far a receipt is from this booking: `Betrag gleich · 0 Tage`, `+1,86 € · +37 Tage`. @param {import('#lib/store/repository.js').StoredRecord} r */
	function receiptDiff(r) {
		if (!tx) return '';
		const parts = [];
		const want = Math.abs(Number(tx.amountCents ?? 0));
		if (typeof r.amountCents === 'number' && (r.currency ?? 'EUR') === (tx.currency ?? 'EUR')) {
			const d = r.amountCents - want;
			parts.push(
				d === 0
					? t('zahlungen.detail.find.sameAmount')
					: `${d > 0 ? '+' : '−'}${formatMoney(Math.abs(d), tx.currency ?? 'EUR')}`
			);
		} else if (r.currency && r.currency !== (tx.currency ?? 'EUR')) {
			parts.push(t('zahlungen.detail.find.otherCurrency'));
		}
		const day = receiptDate(r);
		if (day && tx.bookedOn) {
			const days = Math.round(
				(Date.parse(`${day}T00:00:00Z`) - Date.parse(`${tx.bookedOn}T00:00:00Z`)) / 864e5
			);
			parts.push(t('zahlungen.detail.find.days', { days: days > 0 ? `+${days}` : String(days) }));
		}
		return parts.join(' · ');
	}
	let scamCtx = $derived(
		scamContext({ partners: app.partners, transactions: app.transactions, accounts: app.accounts })
	);
	let foundSuggestions = $derived(suggestions.filter((c) => findsReceipt(c.receipt)));
	// A search text looks through every receipt of the books, all years, and also
	// through those assigned to another payment; with none, "Alle Belege" lists
	// the open ones only.
	let assignedOthers = $derived(
		tx && findWords.length
			? assignedElsewhere(tx, app.receipts, app.matches, app.transactions, choices)
			: []
	);
	/** @typedef {{ receipt: Receipt, score: number, reasons: string[], suggested?: boolean, cancelled?: boolean, alongside?: any, assignedTo?: Record<string, any>[] }} FindRow */
	/** @type {FindRow[]} */
	let foundAll = $derived([
		// A cancelled invoice and its Storno (#1319) await no payment: only a search finds them.
		...choices.filter((c) => findsReceipt(c.receipt) && (!c.cancelled || findWords.length > 0)),
		...assignedOthers.filter((c) => findsReceipt(c.receipt))
	]);
	// The payment's period: open receipts within FIND_PERIOD of its day.
	let period = $derived(findPeriod(tx?.bookedOn));
	let foundPeriod = $derived(
		choices.filter(
			(c) => !c.cancelled && findsReceipt(c.receipt) && inFindPeriod(c.receipt, tx?.bookedOn)
		)
	);
	// No suggestion: the receipts from around the payment, not every receipt ever
	// kept – one from half a year away is no answer for a direct debit. A search
	// text goes to every receipt.
	let tab = $derived(
		findTab ?? (findQuery.trim() ? 'alle' : suggestions.length ? 'passend' : 'zeitraum')
	);
	/** @param {string | number | null} id */
	const pickTab = (id) => {
		if (
			id === 'passend' ||
			id === 'zeitraum' ||
			id === 'alle' ||
			id === 'postfach' ||
			id === 'paperless' ||
			id === 'portal'
		)
			findTab = id;
	};
	/** @type {FindRow[]} */
	let rows = $derived(
		tab === 'passend' ? foundSuggestions : tab === 'zeitraum' ? foundPeriod : foundAll
	);
	// An empty list says why, and where to look on.
	let emptyText = $derived(
		tab === 'zeitraum' && findWords.length && foundAll.length
			? t('zahlungen.detail.find.noneInPeriodSearch', { count: foundAll.length })
			: tab === 'zeitraum' && !findWords.length
				? t('zahlungen.detail.find.noneInPeriod', {
						from: period ? formatDate(period.from) : '',
						to: period ? formatDate(period.to) : ''
					})
				: findWords.length
					? t('zahlungen.detail.find.noMatch')
					: tab === 'passend'
						? t('zahlungen.detail.find.noSuggestion')
						: t('zahlungen.detail.noChoices')
	);
	/** "zugeordnet zu 01.02.2025 · −12,34 € · Wolkenfabrik": where an assigned receipt is. @param {Record<string, any>[]} txs */
	const assignedText = (txs) =>
		txs
			.map((o) =>
				[
					o.bookedOn ? formatDate(o.bookedOn) : '',
					formatMoney(Number(o.amountCents ?? 0), o.currency ?? 'EUR'),
					String(o.counterparty ?? '').trim()
				]
					.filter(Boolean)
					.join(' · ')
			)
			.join('; ');
	/** "Hierher umhängen" from the list: the other payment needs a receipt again. @param {Receipt} receipt @param {Record<string, any>[]} from */
	const moveChoice = (receipt, from) =>
		act(async () => {
			if (!tx) return;
			await moveReceipt({
				store: /** @type {any} */ (currentStore()),
				receiptId: receipt.id,
				tx,
				fromTransactionId: from[0]?.id ?? '',
				ctx: { companyNames: app.matchingSettings?.companyNames ?? [] }
			});
			assigning = false;
		});

	/** @param {Record<string, any>} c */
	function coverageText(c) {
		if (!c) return '';
		if (c.kind === 'token-spam' && c.via === 'manual') return t('matching.kind.token-spam-marked');
		return t(`matching.kind.${c.kind}`, { reason: c.reason ?? '' });
	}

	const button =
		'rounded-md border border-border px-3 py-1.5 text-sm text-text hover:bg-surface-2 hover:text-heading disabled:cursor-not-allowed disabled:opacity-50';
	const primary =
		'rounded-md bg-coral-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-coral-800 disabled:cursor-not-allowed disabled:opacity-50';
</script>

{#snippet fakeScope()}
	{t('zahlungen.detail.fakeToken.scope', {
		count: fakeEffect.bookings,
		contract: (fakeKey ?? '').slice((fakeKey ?? '').indexOf(':') + 1)
	})}
	{#if fakeEffect.exportedMonths.length}
		<span class="text-warning" data-testid="tx-fake-exported"
			>{t('zahlungen.detail.fakeToken.exported', {
				months: fakeEffect.exportedMonths.map(formatMonth).join(', ')
			})}</span
		>
	{/if}
{/snippet}

{#snippet addressKindForm()}
	<AddressKind
		incoming={tx ? txDirection(tx) > 0 : false}
		ownChains={walletOffer?.state === 'add' ? walletOffer.chains : []}
		current={addressKind}
		{busy}
		{perBooking}
		exchanges={perBooking ? exchanges : []}
		onown={offerWallet}
		onsave={saveAddressKind}
		onforget={forgetAddressKind}
	/>
{/snippet}

{#snippet payoutNote()}
	<!-- Why the sender looks like a payout wallet (#1037): one line, the signals below. -->
	{#if payout?.payout}
		<div
			class="mt-1 rounded-r-md border-l-4 border-amber-400 bg-amber-50 px-3 py-1.5 text-sm text-heading dark:border-amber-500 dark:bg-amber-950/30"
			data-testid="tx-payout"
		>
			<p>
				{payout.busy ? t('zahlungen.detail.payout.text') : t('zahlungen.detail.payout.textShape')}
			</p>
			<ul class="mt-1 list-disc pl-5 text-xs text-text" data-testid="tx-payout-signals">
				{#if payout.busy}<li data-signal="busy">
						{t('zahlungen.detail.payout.busy', {
							count: payout.senderTxs.toLocaleString(intlLocale())
						})}
					</li>{/if}
				{#if payout.reused}<li data-signal="reused">{t('zahlungen.detail.payout.reused')}</li>{/if}
				{#if payout.batch}<li data-signal="batch">
						{t('zahlungen.detail.payout.batch', { count: payout.outputs })}
					</li>{/if}
				{#if payout.changeBack}<li data-signal="changeBack">
						{t('zahlungen.detail.payout.changeBack')}
					</li>{/if}
			</ul>
		</div>
		{#if payoutReview}
			<div
				class="mt-2 rounded-r-md border-l-4 border-amber-600 bg-amber-50 px-3 py-1.5 text-sm text-heading dark:border-amber-400 dark:bg-amber-950/30"
				data-testid="tx-payout-review"
			>
				<p>
					{t('zahlungen.detail.payout.review', {
						name: payoutReview.name,
						kind:
							payoutReview.kind === 'vendor'
								? t(
										`zahlungen.detail.addressKind.${tx && txDirection(tx) > 0 ? 'vendorIn' : 'vendorOut'}`
									)
								: t(`zahlungen.detail.addressKind.${payoutReview.kind}`)
					})}
				</p>
				<div class="mt-1.5 flex flex-wrap gap-2">
					<button
						type="button"
						class={button}
						disabled={busy}
						onclick={() => reviewPayoutName(true)}
						data-testid="tx-payout-review-keep">{t('zahlungen.detail.payout.reviewKeep')}</button
					>
					<button
						type="button"
						class={button}
						disabled={busy}
						onclick={() => reviewPayoutName(false)}
						data-testid="tx-payout-review-drop">{t('zahlungen.detail.payout.reviewDrop')}</button
					>
				</div>
			</div>
		{/if}
	{/if}
{/snippet}

{#snippet uploadControls()}
	<!-- Upload a receipt and link it here: above the list of receipts while one is being
	     chosen (#274) – below a long list it is not found –, else at the end of the part. -->
	<label
		class="{button} inline-flex cursor-pointer items-center gap-1.5"
		title={aiText('ai.upload')}
		data-testid="tx-upload-label"
	>
		<AiMark />
		{uploading ? t('zahlungen.detail.uploading') : t('zahlungen.detail.upload')}
		<input
			type="file"
			class="sr-only"
			accept=".pdf,application/pdf,image/png,image/jpeg,image/gif,image/webp"
			disabled={uploading || busy || writePending()}
			onchange={onUploadHere}
			data-testid="tx-upload-input"
		/>
	</label>
	<AiCostHint kind="extract" per="receipt" testid="tx-upload-label-cost" />
	{#if hasFolder}
		<button
			type="button"
			class="ml-2 {button}"
			onclick={checkFolder}
			disabled={folderChecking || writePending()}
			title={t('zahlungen.detail.folderHint')}
			data-testid="tx-folder-check"
			>{folderChecking
				? t('zahlungen.detail.folderChecking')
				: t('zahlungen.detail.folderCheck')}</button
		>
	{/if}
	<p class="mt-1 text-xs text-faint">{t('zahlungen.detail.uploadHint')}</p>
	{#if uploadResult}
		<p class="mt-2 text-sm text-heading" role="status" data-testid="tx-upload-result">
			{uploadResult.text}
		</p>
		{#each uploadResult.warnings as w (w)}
			<p class="mt-1 text-sm text-danger" data-testid="tx-upload-warning">⚠ {w}</p>
		{/each}
		{#if uploadResult.move}
			{@const move = uploadResult.move}
			<div class="mt-2 flex flex-wrap gap-2">
				<button
					type="button"
					class={button}
					onclick={() => onopen(move.fromId)}
					data-testid="tx-upload-elsewhere-open">{t('zahlungen.detail.uploadElsewhereOpen')}</button
				>
				<button
					type="button"
					class={button}
					onclick={moveHere}
					disabled={busy}
					data-testid="tx-upload-move">{t('zahlungen.detail.uploadMove')}</button
				>
			</div>
		{/if}
	{/if}
	{#if folderNote}
		<p class="mt-2 text-sm text-heading" role="status" data-testid="tx-folder-result">
			{folderNote}
		</p>
	{/if}
{/snippet}

<!-- The backdrop closes on a click on itself only. The panel does not stop
     clicks from bubbling: SvelteKit's router hears link clicks on the document,
     and a stopped click made an internal link reload the page – and lock the books. -->
<div
	class="fixed inset-0 z-50 flex justify-end bg-black/40"
	role="presentation"
	onclick={(e) => e.target === e.currentTarget && onclose()}
>
	<div
		bind:this={panel}
		class="h-full w-full max-w-xl overflow-y-auto bg-bg px-4 py-4 shadow-xl sm:px-6"
		role="dialog"
		aria-modal="true"
		aria-labelledby="tx-detail-title"
		tabindex="-1"
		onkeydown={onKey}
		ondragover={(e) => {
			if (e.dataTransfer?.types?.includes('Files')) {
				e.preventDefault();
				dropping = true;
			}
		}}
		ondragleave={(e) => {
			if (e.currentTarget === e.target) dropping = false;
		}}
		ondrop={onDropHere}
		data-testid="tx-detail"
	>
		{#if dropping}
			<div
				class="pointer-events-none fixed inset-y-0 right-0 z-10 flex w-full max-w-xl items-center justify-center border-2 border-dashed border-cyan-800 bg-surface/90 text-lg font-semibold text-heading dark:border-cyan"
			>
				{t('zahlungen.detail.drop')}
			</div>
		{/if}
		{#if peeked}
			<ReceiptPeek
				receipt={peeked.receipt}
				anchor={peeked.anchor}
				title={receiptVendor(peeked.receipt)}
				detail={[
					receiptAmount(peeked.receipt),
					receiptDay(peeked.receipt),
					peeked.receipt.invoiceNumber
				]
					.filter(Boolean)
					.join(' · ')}
				avoid={panel}
				onenter={() => peek.stay()}
				onleave={() => peek.leave()}
				onscrolled={() => peek.scrolled()}
			/>
		{/if}
		{#if !tx}
			<p class="text-sm text-faint">{t('zahlungen.noneForSelection')}</p>
		{:else}
			<!-- Side by side where the panel is wide enough for both. On a phone – and
			     more so on a folded one's outer screen – the amount and "Schließen"
			     took the width and left the name a column one letter wide: there the
			     amount and the button come first, on a row of their own, and the name
			     and the two sides get the whole width below. By the panel's own width
			     (a container query), since it is a narrow panel on a wide screen too. -->
			{#if flow}
				<!-- A Bitcoin booking (issue #1037): the movement large, its euro value
				     and rate below, one explorer link; the QR code in the ⋯ menu. -->
				<div class="flex items-start justify-between gap-3" data-testid="tx-head">
					<div class="min-w-0">
						<p class="text-xs font-semibold tracking-wide text-faint uppercase">
							{t('zahlungen.detail.title')}{#if account}&nbsp;· {accountLabel(account)}{/if}
						</p>
						<h2
							id="tx-detail-title"
							class="text-lg font-bold break-words text-heading"
							data-testid="tx-detail-counterparty"
						>
							{heading}
						</h2>
						<p
							class="mt-1 font-mono text-2xl font-semibold break-words tabular-nums {headDirection ===
							'own'
								? 'text-cyan-800 dark:text-cyan'
								: headDirection === 'out'
									? 'text-red-700 dark:text-red-400'
									: 'text-emerald-700 dark:text-emerald-400'}"
						>
							<span
								class="block font-sans text-sm font-semibold text-faint"
								data-testid="tx-head-direction"
								data-direction={headDirection}>{t(`zahlungen.detail.head.${headDirection}`)}</span
							><span data-testid="tx-detail-quantity"
								>{headDirection === 'in' ? '+' : ''}{quantityText(tx)}</span
							>
						</p>
						<p class="mt-0.5 text-sm text-text">
							<span data-testid="tx-detail-amount"
								>{tx.rateMissing
									? formatTxAmount(tx, classification)
									: t('zahlungen.detail.head.eur', {
											amount: formatTxAmount(tx, classification)
										})}</span
							>{#if valuationText(tx)}<span class="text-xs text-faint" title={valuationText(tx)}
									>&nbsp;· {valuationText(tx, { short: true })}</span
								>{/if}
						</p>
					</div>
					<div class="relative flex shrink-0 items-start gap-2">
						<button
							type="button"
							class={button}
							aria-haspopup="menu"
							aria-expanded={headMenu}
							aria-label={t('zahlungen.detail.head.more')}
							title={t('zahlungen.detail.head.more')}
							onclick={() => (headMenu = !headMenu)}
							data-testid="tx-head-menu">⋯</button
						>
						<button type="button" class={button} onclick={onclose} data-testid="tx-detail-close"
							>{t('zahlungen.detail.close')}</button
						>
						{#if headMenu}
							<div
								class="absolute top-11 right-0 z-10 grid min-w-56 gap-0.5 rounded-md border border-border bg-surface-2 p-1 shadow-lg"
								role="menu"
								data-testid="tx-head-menu-list"
							>
								{#if safeExplorerUrl(tx.explorerUrl)}
									<button
										type="button"
										role="menuitem"
										class="rounded px-2.5 py-2 text-left text-sm text-heading hover:bg-border"
										onclick={() => {
											explorerQrOpen = !explorerQrOpen;
											headMenu = false;
										}}
										data-testid="tx-explorer-qr-toggle">{t('zahlungen.detail.head.qr')}</button
									>
								{/if}
								{#if tx.txRef}
									<button
										type="button"
										role="menuitem"
										class="rounded px-2.5 py-2 text-left text-sm text-heading hover:bg-border"
										onclick={() => {
											copyText(String(tx?.txRef ?? ''));
											headMenu = false;
										}}
										data-testid="tx-head-copy-tx">{t('zahlungen.detail.head.copyTx')}</button
									>
								{/if}
							</div>
						{/if}
					</div>
				</div>
				<p
					class="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-faint"
					data-testid="tx-detail-meta"
				>
					<span class="text-heading" data-testid="tx-detail-date"
						>{formatDate(tx.bookedOn)}{#if formatBookingTime(tx)}, {t('zahlungen.time', {
								time: formatBookingTime(tx)
							})}{/if}</span
					>
					{#if confirmations}
						<span data-testid="tx-head-confirmations"
							>{confirmations === 1
								? t('zahlungen.detail.head.confirmationsOne')
								: t('zahlungen.detail.head.confirmations', {
										count: confirmations.toLocaleString(intlLocale())
									})}</span
						>
					{/if}
					{#if safeExplorerUrl(tx.explorerUrl)}
						<a
							href={safeExplorerUrl(tx.explorerUrl)}
							target="_blank"
							rel="noopener noreferrer"
							class="whitespace-nowrap underline"
							data-testid="tx-explorer">{t('zahlungen.detail.explorer')}&nbsp;↗</a
						>
					{/if}
				</p>
				{#if explorerQrOpen && safeExplorerUrl(tx.explorerUrl)}
					<div
						class="mt-2 inline-block rounded-md bg-white p-2 [&_svg]:block [&_svg]:size-40"
						data-testid="tx-explorer-qr"
					>
						<Qr text={safeExplorerUrl(tx.explorerUrl) ?? ''} border={1} />
					</div>
				{/if}
				<UtxoFlow
					{flow}
					asset={String(tx.asset ?? '')}
					decimals={Number(tx.decimals ?? 8)}
					ownLabel={account ? accountLabel(account) : ''}
					fee={flow.utxo.fee}
				/>
			{:else}
				<div class="@container">
					<div
						class="flex flex-col-reverse gap-2 @md:flex-row @md:items-start @md:justify-between @md:gap-3"
					>
						<div class="min-w-0">
							<p class="text-xs font-semibold tracking-wide text-faint uppercase">
								{t('zahlungen.detail.title')}
							</p>
							<h2
								id="tx-detail-title"
								class="text-xl font-bold break-words text-heading"
								data-testid="tx-detail-counterparty"
							>
								{heading}
							</h2>
							{#if payee && payee.from !== 'unknown' && !parties}
								<a
									class="text-sm underline"
									href={`${resolve('/lieferantenkonto')}?name=${encodeURIComponent(payee.name)}&until=${tx.bookedOn}`}
									data-testid="vendor-account-link">{t('vendorAccount.open')}</a
								>
							{/if}
							{#if parties}
								<!-- The full address under each name (issue #114): the list keeps the short
							     form, here it is copied into an explorer or a wallet. -->
								<!-- Who sent and who received (issue #254): both sides the same way, ours
							     marked, each address once and short – the full one on hover and copy. -->
								<dl
									class="mt-2 grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5 text-sm"
									data-testid="tx-parties"
								>
									{#each [{ side: 'from', p: parties.from }, { side: 'to', p: parties.to }] as { side, p } (side)}
										{@const pageUrl = addressExplorerUrl(tx.explorerUrl, tx.txRef, p.address)}
										<dt class="text-faint">{t(`zahlungen.detail.party.${side}`)}</dt>
										<dd class="min-w-0" data-testid={`tx-party-${side}`} data-own={p.own}>
											{#if p.own}<span
													class="mr-1 rounded-full border border-success/30 bg-success/10 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-success"
													data-testid={`tx-party-${side}-own`}
													>{t('zahlungen.detail.party.ownChip')}</span
												>{/if}<span class="font-medium text-heading"
												>{p.address && p.label === shortAddress(p.address)
													? t('zahlungen.detail.party.unknownAddress')
													: p.label}</span
											>
											{#if p.address}
												<span class="mt-0.5 flex flex-wrap items-center gap-x-2">
													<span class="whitespace-nowrap" title={p.address}>
														<CopyButton
															text={p.address}
															label={t('copy.address')}
															testid={`tx-party-${side}-address`}
															valueClass="font-mono text-xs text-faint"
															>{shortAddress(p.address)}</CopyButton
														>
													</span>
													{#if pageUrl}<a
															href={pageUrl}
															target="_blank"
															rel="noopener noreferrer"
															class="text-xs underline"
															data-testid={`tx-party-${side}-explorer`}
															>{t('zahlungen.detail.party.explorer')}</a
														>{/if}
												</span>
											{/if}
										</dd>
									{/each}
								</dl>
							{/if}
						</div>
						<div class="flex items-start justify-between gap-3 @md:shrink-0 @md:justify-start">
							<p
								class="font-mono text-2xl font-semibold whitespace-nowrap tabular-nums {txDirection(
									tx
								) < 0
									? 'text-red-700 dark:text-red-400'
									: 'text-emerald-700 dark:text-emerald-400'}"
								data-testid="tx-detail-amount"
							>
								{formatTxAmount(tx, classification)}
							</p>
							<button type="button" class={button} onclick={onclose} data-testid="tx-detail-close"
								>{t('zahlungen.detail.close')}</button
							>
						</div>
					</div>
				</div>
				<p class="mt-1 text-sm text-faint" data-testid="tx-detail-meta">
					<span class="text-heading" data-testid="tx-detail-date"
						>{formatDate(tx.bookedOn)}{#if formatBookingTime(tx)}, {t('zahlungen.time', {
								time: formatBookingTime(tx)
							})}{/if}</span
					>{#if account}&nbsp;· {accountLabel(account)}{/if}{#if quantityText(tx)}&nbsp;·
						<span class="font-mono text-heading tabular-nums" data-testid="tx-detail-quantity"
							>{quantityText(tx)}</span
						>{/if}{#if tx.bookingType}&nbsp;· {tx.bookingType}{/if}{#if safeExplorerUrl(tx.explorerUrl)}&nbsp;·
						<a
							href={safeExplorerUrl(tx.explorerUrl)}
							target="_blank"
							rel="noopener noreferrer"
							class="underline"
							data-testid="tx-explorer">{t('zahlungen.detail.explorer')}</a
						>
						<button
							type="button"
							class="underline"
							aria-expanded={explorerQrOpen}
							onclick={() => (explorerQrOpen = !explorerQrOpen)}
							data-testid="tx-explorer-qr-toggle">{t('zahlungen.detail.explorerQr')}</button
						>{/if}
				</p>
				{#if explorerQrOpen && safeExplorerUrl(tx.explorerUrl)}
					<div
						class="mt-2 inline-block rounded-md bg-white p-2 [&_svg]:block [&_svg]:size-40"
						data-testid="tx-explorer-qr"
					>
						<Qr text={safeExplorerUrl(tx.explorerUrl) ?? ''} border={1} />
					</div>
				{/if}
			{/if}
			{#if walletPurposeExtra(tx)}
				<p
					class="mt-1 line-clamp-2 font-mono text-xs break-words text-text"
					title={tx.purpose}
					data-testid="tx-detail-purpose-line"
				>
					{displayPurpose(walletPurposeExtra(tx))}
				</p>
			{/if}
			{#if tradeOther}
				<p class="mt-1 text-sm text-heading" data-testid="tx-detail-trade">
					{t('zahlungen.trade', { arrow: tradeArrow(tx), what: tradeSideWhat(tradeOther) })}
					<button
						type="button"
						class="ml-2 text-sm underline"
						onclick={() => tradeOther && onopen(String(tradeOther.id))}
						data-testid="tx-trade-open">{t('zahlungen.tradeOpen')}</button
					>
				</p>
			{/if}
			{#if flow}
				<!-- The chips' place is taken by one next step, below the questions (#1037). -->
				<div class="mt-2 flex justify-end">
					<button
						type="button"
						class="text-sm text-cyan-800 underline dark:text-cyan"
						onclick={() => (showDetails = !showDetails)}
						aria-expanded={showDetails}
						aria-controls="tx-details"
						data-testid="tx-details-toggle"
						>{showDetails
							? t('zahlungen.detail.detailsHide')
							: t('zahlungen.detail.details')}</button
					>
				</div>
			{:else}
				<div class="mt-3 flex flex-wrap items-center gap-2" data-testid="tx-status">
					<button
						type="button"
						class="min-h-9 rounded-full border px-3 py-1 text-sm font-semibold {receiptState ===
						'missing'
							? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
							: 'border-success/30 bg-success/10 text-success'}"
						onclick={() => scrollToPart('tx-receipt-part')}
						data-testid="tx-status-receipt"
						data-state={receiptState}>{t(`zahlungen.detail.status.receipt.${receiptState}`)}</button
					>
					{#if classification?.kind !== 'token-spam' || isBookingConfirmed(tx)}
						<button
							type="button"
							class="min-h-9 rounded-full border px-3 py-1 text-sm font-semibold {isBookingConfirmed(
								tx
							)
								? 'border-success/30 bg-success/10 text-success'
								: 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'}"
							onclick={() => scrollToPart('tx-konto-part')}
							title={isBookingConfirmed(tx)
								? undefined
								: t('zahlungen.detail.status.konto.missingHint')}
							data-testid="tx-status-konto"
							data-state={isBookingConfirmed(tx) ? 'done' : 'missing'}
							>{isBookingConfirmed(tx)
								? t('zahlungen.detail.status.konto.done')
								: t('zahlungen.detail.status.konto.missing')}</button
						>
					{/if}
					<span class="flex-1"></span>
					<button
						type="button"
						class="text-sm text-cyan-800 underline dark:text-cyan"
						onclick={() => (showDetails = !showDetails)}
						aria-expanded={showDetails}
						aria-controls="tx-details"
						data-testid="tx-details-toggle"
						>{showDetails
							? t('zahlungen.detail.detailsHide')
							: t('zahlungen.detail.details')}</button
					>
				</div>
			{/if}
			{#if whereOpen}
				<section
					class="mt-3 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm"
					aria-labelledby="tx-where-h"
					data-testid="tx-where"
				>
					<h3 id="tx-where-h" class="text-xs font-semibold tracking-wide text-faint uppercase">
						{t(
							txDirection(tx) < 0
								? 'zahlungen.detail.where.titleOut'
								: 'zahlungen.detail.where.titleIn'
						)}
					</h3>
					{@render payoutNote()}
					{#if whereCandidate}
						{@const acc = app.accounts.find((a) => a.id === whereCandidate?.accountId)}
						<p class="mt-1 text-text" data-testid="tx-where-candidate">
							{t('zahlungen.detail.where.candidate', {
								account: acc ? accountLabel(acc) : '—',
								date: formatDate(String(whereCandidate.bookedOn)),
								quantity:
									quantityText(whereCandidate) ||
									formatMoney(whereCandidate.amountCents ?? 0, 'EUR')
							})}
						</p>
						<div class="mt-1 flex flex-wrap gap-3">
							<button
								type="button"
								class={button}
								disabled={busy}
								onclick={() => whereCandidate && linkCandidate(String(whereCandidate.id))}
								data-testid="tx-where-link">{t('zahlungen.detail.where.link')}</button
							>
							<button
								type="button"
								class="text-sm underline"
								onclick={() => whereCandidate && onopen(String(whereCandidate.id))}
								data-testid="tx-where-candidate-open">{t('zahlungen.detail.where.open')}</button
							>
						</div>
					{/if}
					{#if sameAddress.length}
						<p class="mt-2 text-text" data-testid="tx-where-same">
							{sameAddress.length === 1
								? t('zahlungen.detail.where.sameOne')
								: t('zahlungen.detail.where.same', { count: sameAddress.length })}
							<!-- They are listed below, under "Weitere Zahlungen an …": opened there. -->
							<button
								type="button"
								class="ml-1 underline"
								onclick={() => {
									othersOpen = true;
									scrollToPart('tx-others');
								}}
								data-testid="tx-where-same-show">{t('zahlungen.detail.where.show')}</button
							>
						</p>
					{:else}
						<p class="mt-2 text-faint" data-testid="tx-where-first">
							{t('zahlungen.detail.where.first')}
						</p>
					{/if}
					{#if addressKindOpen}
						{@render addressKindForm()}
					{/if}
				</section>
			{/if}
			{#if addressKindOpen && !whereOpen}
				<section
					class="mt-3 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm"
					data-testid="tx-address-kind-section"
				>
					{@render payoutNote()}
					{@render addressKindForm()}
				</section>
			{/if}
			{#if nextStep}
				<NextAction
					done={nextStep.done}
					label={nextStep.label}
					hint={nextStep.hint}
					action={nextStep.action}
					state={nextStep.state}
					{busy}
				/>
			{/if}
			{#each app.conflicts.filter((c) => transactionOf(c) === tx.id) as c (`${c.collection}/${c.id}`)}
				<ConflictNotice conflict={c} />
			{/each}
			{#if tx.importChange}
				<div
					class="mt-2 rounded-md border border-l-4 border-red-300 border-l-red-700 bg-red-50 px-3 py-2 text-sm dark:border-red-900 dark:border-l-red-400 dark:bg-red-950/40"
					role="alert"
					data-testid="tx-import-change"
				>
					<p class="font-semibold text-red-800 dark:text-red-300">
						{t('zahlungen.detail.changedTitle', {
							date: formatDate(String(tx.importChange.at).slice(0, 10))
						})}
					</p>
					<p class="mt-0.5 text-text">
						{t('zahlungen.detail.changedText', {
							from: formatMoney(Number(tx.importChange.fromCents), tx.currency),
							to: formatMoney(Number(tx.importChange.toCents), tx.currency)
						})}
						{#if tx.importChange.signFlipped}{t('zahlungen.detail.changedFlipped')}{/if}
						{#if !isBookingConfirmed(tx)}{t('zahlungen.detail.changedAccount')}{/if}
						{#if links.length}{t('zahlungen.detail.changedReceipt')}{/if}
					</p>
					<button
						type="button"
						class="mt-1.5 text-sm underline"
						onclick={acknowledgeChange}
						disabled={busy}
						data-testid="tx-import-change-ok">{t('zahlungen.detail.changedOk')}</button
					>
				</div>
			{/if}

			<div id="tx-details" hidden={!showDetails} data-testid="tx-details">
				<dl class="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
					{#if tx.valueDate && tx.valueDate !== tx.bookedOn}
						<dt class="text-faint">{t('zahlungen.detail.valueDate')}</dt>
						<dd class="text-heading">{formatDate(tx.valueDate)}</dd>
					{/if}
					{#if quantityText(tx)}
						{#if valuationText(tx)}
							<dt class="text-faint">{t('zahlungen.detail.valuation')}</dt>
							<dd class="text-heading" data-testid="tx-detail-valuation" title={valuationText(tx)}>
								{valuationText(tx, { short: true })}
							</dd>
						{/if}
					{/if}
					{#if flow}
						{#if formatBookingDateTime(tx)}
							<dt class="text-faint">{t('zahlungen.detail.chainDetails.blockTime')}</dt>
							<dd class="text-heading" data-testid="tx-detail-block-time">
								{formatBookingDateTime(tx)}
							</dd>
						{/if}
						{#if flow.utxo.height}
							<dt class="text-faint">{t('zahlungen.detail.chainDetails.block')}</dt>
							<dd class="font-mono text-heading tabular-nums" data-testid="tx-detail-block">
								{flow.utxo.height.toLocaleString(intlLocale())}
							</dd>
						{/if}
						{#if confirmations}
							<dt class="text-faint">{t('zahlungen.detail.chainDetails.confirmations')}</dt>
							<dd class="text-heading" data-testid="tx-detail-confirmations">
								{t('zahlungen.detail.chainDetails.confirmationsAt', {
									count: confirmations.toLocaleString(intlLocale())
								})}
							</dd>
						{/if}
						<dt class="text-faint">{t('zahlungen.detail.chainDetails.fee')}</dt>
						<dd class="text-heading" data-testid="tx-detail-fee">
							{t(
								flow.weSent
									? 'zahlungen.detail.chainDetails.feeOurs'
									: 'zahlungen.detail.chainDetails.feeSender',
								{
									fee: formatQuantity(
										flow.utxo.fee,
										Number(tx.decimals ?? 8),
										String(tx.asset ?? '')
									)
								}
							)}
						</dd>
					{/if}
					{#if tx.original?.currency}
						<dt class="text-faint">{t('zahlungen.detail.original')}</dt>
						<dd class="text-heading" data-testid="tx-detail-original">
							{tx.original.amount
								? t('zahlungen.detail.originalAmount', {
										amount: tx.original.amount,
										currency: tx.original.currency
									})
								: tx.original.currency}{tx.original.rate
								? t('zahlungen.detail.originalRate', { rate: tx.original.rate })
								: ''}
						</dd>
					{/if}
					{#if tx.exchangeType}
						<dt class="text-faint">{t('zahlungen.detail.exchangeType')}</dt>
						<dd class="font-mono text-xs text-heading">{tx.exchangeType}</dd>
					{/if}
					{#if tx.txRef}
						<dt class="text-faint">
							{t(parties ? 'zahlungen.detail.txHashLabel' : 'zahlungen.detail.txRef')}
						</dt>
						<dd class="font-mono text-xs break-all text-heading" data-testid="tx-detail-ref">
							<CopyButton
								text={tx.txRef}
								label={t(parties ? 'copy.hash' : 'copy.ref')}
								testid="tx-detail-ref-copy">{tx.txRef}</CopyButton
							>
						</dd>
					{/if}
					{#if tx.chainTxRef}
						<dt class="text-faint">{t('zahlungen.detail.chainTxRef')}</dt>
						<dd class="text-xs text-heading" data-testid="tx-detail-chain-ref">
							<span class="font-mono break-all">
								<CopyButton
									text={tx.chainTxRef}
									label={t('copy.hash')}
									testid="tx-detail-chain-ref-copy">{tx.chainTxRef}</CopyButton
								>
							</span>
							{#if hashChain?.chains.length === 1}
								<span class="mt-1 block" data-testid="tx-detail-chain">
									{hashChain.chains[0].name} ·
									<a
										href={hashUrl(hashChain.chains[0], tx.chainTxRef)}
										target="_blank"
										rel="noopener noreferrer"
										class="underline"
										data-testid="tx-detail-chain-explorer"
										>{t('zahlungen.detail.explorerAt', {
											explorer: hashChain.chains[0].explorer
										})}</a
									>{#if tx.chainMethod}&nbsp;· {t('zahlungen.detail.chainMethod', {
											method: tx.chainMethod
										})}{/if}
								</span>
							{:else if hashChain && hashChain.chains.length > 1}
								<span class="mt-1 block" data-testid="tx-detail-chain-unclear">
									{t('zahlungen.detail.chainUnclear')}
									{#each hashChain.chains as c, i (c.id)}{i ? ' · ' : ' '}<a
											href={hashUrl(c, tx.chainTxRef)}
											target="_blank"
											rel="noopener noreferrer"
											class="underline">{c.name}</a
										>{/each}
								</span>
							{/if}
						</dd>
					{/if}
					{#if tx.chainAddress}
						<dt class="text-faint">{t('zahlungen.detail.chainAddress')}</dt>
						<dd class="text-xs text-heading" data-testid="tx-detail-chain-address">
							<span class="font-mono break-all">
								<CopyButton
									text={tx.chainAddress}
									label={t('copy.address')}
									testid="tx-detail-chain-address-copy">{tx.chainAddress}</CopyButton
								>
							</span>
							{#if walletOffer?.state === 'unsupported'}
								<span class="mt-1 block text-text" data-testid="tx-detail-wallet-unsupported">
									{t('zahlungen.detail.walletUnsupported', { chain: walletOffer.chainName })}
								</span>
							{/if}
						</dd>
					{/if}
					{#if tx.counterpartyAddress && !parties}
						<dt class="text-faint">{t('zahlungen.detail.address')}</dt>
						<dd class="font-mono text-xs break-all text-heading" data-testid="tx-detail-address">
							<CopyButton
								text={tx.counterpartyAddress}
								label={t('copy.address')}
								testid="tx-detail-address-copy">{tx.counterpartyAddress}</CopyButton
							>
						</dd>
					{/if}
					{#if tx.counterpartyIban}
						<dt class="text-faint">{t('zahlungen.detail.iban')}</dt>
						<dd class="font-mono text-xs break-all text-heading" data-testid="tx-detail-iban">
							<CopyButton
								text={tx.counterpartyIban}
								label={t('copy.iban')}
								testid="tx-detail-iban-copy">{tx.counterpartyIban}</CopyButton
							>
						</dd>
					{/if}
				</dl>
				{#if parties ? walletPurposeExtra(tx) : tx.purpose}
					<h3 class="mt-3 text-xs font-semibold tracking-wide text-faint uppercase">
						{t('zahlungen.detail.purpose')}
					</h3>
					<p
						class="mt-1 rounded border border-border bg-surface-2 px-2 py-1.5 font-mono text-xs break-words whitespace-pre-wrap text-text"
						data-testid="tx-detail-purpose"
					>
						{tx.purpose}
					</p>
				{/if}
				{#if invoiceFindings && (invoiceFindings.missing.length || invoiceFindings.other || invoiceFindings.advice)}
					<ul
						class="mt-1 rounded-r-md border-l-4 border-amber-400 bg-amber-50 px-3 py-1.5 text-sm text-heading dark:border-amber-500 dark:bg-amber-950/30"
						data-testid="tx-invoice-findings"
					>
						{#each invoiceFindings.missing as number (number)}
							<li data-testid="tx-invoice-missing">
								{t('zahlungen.detail.invoice.missing', { number })}
							</li>
						{/each}
						{#if invoiceFindings.other}
							<li data-testid="tx-invoice-other">
								{t('zahlungen.detail.invoice.other', {
									named: invoiceFindings.named.join(', '),
									number: String(linked[0]?.receipt?.invoiceNumber ?? '')
								})}
							</li>
						{/if}
						{#if invoiceFindings.advice}
							<li data-testid="tx-invoice-advice">{t('zahlungen.detail.invoice.advice')}</li>
						{/if}
					</ul>
				{/if}
			</div>
			{#if related.length || linked.length}
				<div class="mt-3" data-testid="tx-related">
					<h3 class="text-xs font-semibold tracking-wide text-faint uppercase">
						{t('zahlungen.detail.related.title')}
					</h3>
					<div class="mt-1.5 flex flex-wrap gap-2">
						{#each related as rel (rel.other.id)}
							<button
								type="button"
								class="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-cyan-800/30 bg-cyan-50 px-3 py-1 text-left text-sm text-cyan-900 hover:border-cyan-800 dark:border-cyan/30 dark:bg-cyan-950/40 dark:text-cyan-100"
								onclick={() => onopen(String(rel.other.id))}
								data-testid="tx-related-chip"
								data-kind={rel.kind}
							>
								<svg
									width="14"
									height="14"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
									><path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1 1"></path><path
										d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1-1"
									></path></svg
								>
								<span
									><strong class="font-semibold"
										>{t(`zahlungen.detail.related.kind.${rel.kind}`)}</strong
									>
									· {relatedAccount(rel.other)} · {formatTxAmount(rel.other)} · {formatDate(
										String(rel.other.bookedOn)
									)} ·&#32;<span class="text-faint"
										>{t(`zahlungen.detail.related.via.${rel.via}`)}</span
									></span
								>
							</button>
						{/each}
						{#each linked as l (l.receipt.id)}
							<a
								href={receiptHref(String(l.receipt.id))}
								class="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-3 py-1 text-sm text-heading no-underline hover:border-success"
								data-testid="tx-related-receipt"
								><strong class="font-semibold">{t('zahlungen.detail.related.receipt')}</strong> · {receiptVendor(
									l.receipt
								)} · {receiptAmount(l.receipt)}</a
							>
						{/each}
					</div>
				</div>
			{/if}
			{#if portal}
				<p class="mt-2 flex flex-wrap items-center gap-2 text-sm" data-testid="tx-portal">
					<a
						href={portal.url}
						target="_blank"
						rel="noopener noreferrer"
						class={button}
						data-testid="tx-portal-link">{t('zahlungen.detail.portal')}</a
					>
					<span class="font-mono text-xs text-heading" data-testid="tx-portal-host"
						>{portal.host}</span
					>
					<span class="text-xs text-faint"
						>({portal.from === 'partner'
							? t('zahlungen.detail.portalFromPartner')
							: t('zahlungen.detail.portalFromPurpose')})</span
					>
				</p>
			{/if}

			<section
				id="tx-receipt-part"
				class="mt-4 scroll-mt-4 rounded-lg border border-border bg-surface px-4 py-3 shadow-sm"
			>
				<h3 class="text-sm font-semibold text-heading">{t('zahlungen.detail.receipts')}</h3>
				{#if memoIn}
					<p
						class="mt-2 rounded-md border border-l-4 border-border border-l-cyan-800 bg-surface-2 px-3 py-2 text-sm text-text dark:border-l-cyan"
						data-testid="tx-memo-in"
					>
						{t('zahlungen.detail.memoIn', { memo: memoIn })}
					</p>
				{/if}
				{#if classification?.kind === 'token-spam' && (!markedFake || classification.lookalike)}
					<div
						class="mt-2 rounded-md border border-l-4 border-red-300 border-l-red-700 bg-red-50 px-3 py-2 dark:border-red-900 dark:border-l-red-400 dark:bg-red-950/40"
						role="alert"
						data-testid="tx-spam-warning"
					>
						<p class="text-sm font-semibold text-red-800 dark:text-red-300">
							{t('zahlungen.detail.poisonTitle')}
						</p>
						<p class="mt-0.5 text-sm break-all text-text">
							{t('zahlungen.detail.spamText', {
								address: String(tx.counterpartyAddress ?? '')
							})}
							{#if classification.lookalike}
								{t('zahlungen.detail.spamLookalike', { known: classification.lookalike })}
							{/if}
						</p>
					</div>
				{:else if classification?.lookalike}
					<div
						class="mt-2 rounded-md border border-l-4 border-red-300 border-l-red-700 bg-red-50 px-3 py-2 dark:border-red-900 dark:border-l-red-400 dark:bg-red-950/40"
						role="alert"
						data-testid="tx-poison-warning"
					>
						<p class="text-sm font-semibold text-red-800 dark:text-red-300">
							{t('zahlungen.detail.poisonTitle')}
						</p>
						<p class="mt-0.5 text-sm break-all text-text">
							{t('zahlungen.detail.poisonText', {
								address: String(tx.counterpartyAddress ?? ''),
								known: classification.lookalike
							})}
						</p>
					</div>
				{/if}
				{#if classification && !tx.receiptId}
					<p class="mt-1 text-sm text-text" data-testid="tx-detail-classification">
						{coverageText(classification)}
					</p>
				{/if}
				{#if ruleLine && !tx.receiptId}
					<div
						class="mt-2 rounded-md border border-l-4 border-border border-l-cyan-800 bg-surface-2 px-3 py-2 dark:border-l-cyan"
						data-testid="tx-why-rule"
					>
						<p class="text-xs font-semibold text-heading">{t('explain.whyNone')}</p>
						<p class="mt-0.5 text-sm text-text" data-testid="tx-why-rule-line">{ruleLine}</p>
						{#if classification?.kind === 'bank-fee' && classification.via === 'learned'}
							<!-- A rule learned from another booking (#320): seen, and dropped, where it applies. -->
							<div class="mt-1.5 flex flex-wrap items-center gap-3 text-sm">
								<button
									type="button"
									class="underline"
									onclick={forgetFeeRule}
									disabled={busy}
									title={t('zahlungen.detail.feeRule.forgetTitle')}
									data-testid="tx-fee-rule-forget">{t('zahlungen.detail.feeRule.forget')}</button
								>
								<a class="text-faint underline" href={resolve('/einstellungen')}
									>{t('zahlungen.detail.feeRule.all')}</a
								>
							</div>
						{/if}
						{#if (classification?.kind === 'own-transfer' || classification?.kind === 'refund' || classification?.kind === 'crypto-swap' || classification?.kind === 'token-migration') && classification.counterBookingId && !tx.noReceipt}
							<div class="mt-1.5 flex flex-wrap gap-3 text-sm">
								<button
									type="button"
									class="underline"
									onclick={() =>
										classification?.counterBookingId && onopen(classification.counterBookingId)}
									data-testid="tx-counter-open">{t('zahlungen.detail.counterOpen')}</button
								>
								{#if classification.kind !== 'crypto-swap' || classification.via === 'manual'}<button
										type="button"
										class="text-faint underline hover:text-heading"
										onclick={notTransfer}
										disabled={busy}
										data-testid="tx-not-transfer"
										>{classification.via === 'manual'
											? t('zahlungen.detail.unlinkTransfer')
											: classification.kind === 'refund'
												? t('zahlungen.detail.notRefund')
												: t('zahlungen.detail.notTransfer')}</button
									>{/if}
							</div>
							{#if swapValue}
								<p class="text-muted mt-1.5 text-sm" data-testid="tx-swap-value">
									{swapValue.derived
										? t('zahlungen.detail.swapValue.derived', { asset: swapValue.asset })
										: t('zahlungen.detail.swapValue.values')}
									{#if swapValue.canSwitch}<button
											type="button"
											class="ml-1 underline"
											onclick={valueFromHere}
											disabled={busy}
											data-testid="tx-swap-value-here"
											>{t('zahlungen.detail.swapValue.fromHere')}</button
										>{/if}
								</p>
							{/if}
						{/if}
					</div>
				{/if}
				{#if swapOffer}
					<div
						class="mt-2 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm"
						data-testid="tx-swap-offer"
					>
						<p class="text-text">
							{t('zahlungen.detail.swapOffer.question', {
								out: swapOffer.out,
								got: swapOffer.got,
								minutes: swapOffer.minutes,
								account: swapOffer.account
							})}
						</p>
						<p class="mt-0.5 text-faint">{t('zahlungen.detail.swapOffer.explain')}</p>
						<div class="mt-1.5 flex flex-wrap gap-3">
							<button
								type="button"
								class={button}
								disabled={busy}
								onclick={() => answerSwapOffer(true)}
								data-testid="tx-swap-offer-yes">{t('zahlungen.detail.swapOffer.yes')}</button
							>
							<button
								type="button"
								class="text-sm text-faint underline hover:text-heading"
								disabled={busy}
								onclick={() => answerSwapOffer(false)}
								data-testid="tx-swap-offer-no">{t('zahlungen.detail.swapOffer.no')}</button
							>
						</div>
					</div>
				{/if}
				{#if ownIbanOffer}
					<div
						class="mt-2 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm"
						data-testid="tx-own-iban"
					>
						<p class="text-text">
							{t('zahlungen.detail.ownIban.question', {
								iban: groupIban(ownIbanOffer.iban),
								name: ownIbanOffer.sender
							})}
						</p>
						{#if ownIbanOffer.outgoing.length}
							<p class="mt-0.5 text-faint">
								{ownIbanOffer.outgoing.length === 1
									? t('home.ownIban.explainsOne')
									: t('home.ownIban.explains', { count: ownIbanOffer.outgoing.length })}
							</p>
						{/if}
						<div class="mt-1.5 flex flex-wrap gap-3">
							<button
								type="button"
								class={button}
								disabled={busy}
								onclick={() => answerOwnIban(true)}
								data-testid="tx-own-iban-yes">{t('home.ownIban.yes')}</button
							>
							<button
								type="button"
								class="text-sm text-faint underline hover:text-heading"
								disabled={busy}
								onclick={() => answerOwnIban(false)}
								data-testid="tx-own-iban-no">{t('home.ownIban.no')}</button
							>
						</div>
					</div>
				{/if}
				{#if ownName && !ownNameDismissed}
					{@const acc = app.accounts.find((a) => a.id === ownName.other.accountId)}
					<div
						class="mt-2 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm"
						data-testid="tx-own-name"
					>
						<p class="text-text">
							{t('zahlungen.detail.ownName', {
								name: ownName.name,
								date: formatDate(ownName.other.bookedOn),
								account: acc ? `${accountLabel(acc)}` : '—'
							})}
						</p>
						<div class="mt-1.5 flex flex-wrap gap-3">
							<button
								type="button"
								class={primary}
								onclick={acceptOwnName}
								disabled={busy}
								data-testid="tx-own-name-yes">{t('zahlungen.detail.ownNameYes')}</button
							>
							<button
								type="button"
								class="text-sm text-faint underline hover:text-heading"
								onclick={() => (ownNameDismissed = true)}
								data-testid="tx-own-name-no">{t('zahlungen.detail.ownNameNo')}</button
							>
						</div>
					</div>
				{/if}
				{#if twins.length > 1}
					<div
						class="mt-2 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm"
						data-testid="tx-twins"
					>
						<p class="text-text">{t('zahlungen.detail.twins', { count: twins.length })}</p>
						<button
							type="button"
							class="mt-1.5 {button}"
							onclick={() => {
								altOpen = true;
								linkOpen = true;
								linkMode = 'transfer';
								linkAi = null;
							}}
							data-testid="tx-twins-link">{t('zahlungen.detail.linkTransfer')}</button
						>
					</div>
				{/if}
				{#if waitDays !== null}
					<p class="mt-1 text-sm text-text" data-testid="tx-waiting">
						{waitDays === 1 ? t('explain.waitingOne') : t('explain.waiting', { days: waitDays })}
					</p>
				{/if}
				{#each openQuestions as { q, items } (q.id)}
					<div
						class="mt-2 rounded-md border border-l-4 border-border border-l-coral-700 bg-surface-2 px-3 py-2"
						data-testid="tx-why-question"
					>
						<p class="text-xs font-semibold text-heading">{t('explain.question')}</p>
						{#if q.kind === 'transfer-unpaired'}
							<!-- Our company or "Umbuchung", the other side not in the books (#29). -->
							<p class="mt-0.5 text-sm font-medium text-heading" data-testid="tx-transfer-unpaired">
								{t('rueckfragen.kind.transfer-unpaired')}
							</p>
							<p class="mt-0.5 text-sm text-text">
								{q.company
									? t('rueckfragen.transferUnpairedCompany', { company: q.company })
									: t('rueckfragen.transferUnpaired', { sign: q.sign ?? '' })}
							</p>
							<div class="mt-1.5 flex flex-wrap gap-3">
								<button
									type="button"
									class={primary}
									disabled={busy}
									onclick={() => answerTransfer(q.id, 'own-transfer')}
									data-testid="tx-transfer-yes">{t('rueckfragen.transferYes')}</button
								>
								<button
									type="button"
									class="text-sm text-faint underline hover:text-heading"
									disabled={busy}
									onclick={() => answerTransfer(q.id, 'not-transfer')}
									data-testid="tx-transfer-no">{t('rueckfragen.transferNo')}</button
								>
							</div>
						{/if}
						{#if items.length === 0}
							<p class="mt-0.5 text-sm text-text">{t('explain.noCandidates')}</p>
						{:else}
							<ul class="mt-0.5 text-sm text-text">
								{#each items as item, i (i)}
									<li data-testid="tx-why-candidate">
										<span class="font-medium text-heading"
											>{item.receipt ? receiptVendor(item.receipt) : '—'}</span
										>
										· {candidateLine(item.candidate, { tx, receipt: item.receipt })}
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				{/each}
				{#if disposal}
					<!-- A crypto disposal (#1224): what it cost by the books' method, and the result. -->
					<p class="mt-2 text-sm text-text" data-testid="tx-realised">
						{#if disposal.result === null}
							{t('zahlungen.detail.realised.unknown', {
								method: t(`bestaende.method.${disposal.method}`),
								reason: t(`zahlungen.detail.realised.why.${disposal.unknown}`)
							})}
						{:else}
							{t('zahlungen.detail.realised.line', {
								cost: formatMoney(disposal.cost),
								method: t(`bestaende.method.${disposal.method}`),
								result: `${disposal.result > 0 ? '+' : ''}${formatMoney(disposal.result)}`
							})}
						{/if}
					</p>
				{/if}
				<!-- A fake token has no rate to find, nor one to enter. A rate just found says so. -->
				{#if (tx.rateMissing && classification?.kind !== 'token-spam') || (showDetails && tx.quantity) || tx.valuation?.source === 'manual' || rateFetch === 'fetched'}
					<div class="mt-2 text-sm" data-testid="tx-rate">
						{#if tx.rateMissing && classification?.kind !== 'token-spam'}
							<p class="text-warning" data-testid="tx-rate-missing">
								{t('zahlungen.detail.rate.missing', { reason: tx.rateMissing.reason ?? '' })}
							</p>
						{/if}
						{#if rateOrigin && !originOpen && !tx.rateMissing}
							<p class="break-words text-text" data-testid="tx-rate-origin">
								{t('zahlungen.detail.rate.origin.manual', {
									origin: rateOriginText(rateOrigin)
								})}{#if rateOrigin.link}&nbsp;· <a
										href={rateOrigin.link}
										target="_blank"
										rel="noopener noreferrer"
										class="underline"
										title={rateOrigin.link}
										data-testid="tx-rate-origin-link"
										>{t('zahlungen.detail.rate.origin.open')}&nbsp;↗</a
									>{/if}
							</p>
						{:else if lacksRateOrigin(tx) && !originOpen}
							<p class="text-text" data-testid="tx-rate-origin-missing">
								{t('zahlungen.detail.rate.origin.missing')}
							</p>
						{/if}
						{#if originOpen}
							<!-- Only where it comes from: the rate and the amount stay. -->
							<form
								class="mt-1 flex flex-col gap-2"
								onsubmit={(e) => {
									e.preventDefault();
									saveOrigin();
								}}
								data-testid="tx-rate-origin-form"
							>
								<RateOriginFields bind:value={originDraft} known={knownOrigins} />
								<div class="flex flex-wrap gap-2">
									<button
										type="submit"
										class={button}
										disabled={busy || !originReady}
										data-testid="tx-rate-origin-save"
										>{t('zahlungen.detail.rate.origin.save')}</button
									>
									<button type="button" class={button} disabled={busy} onclick={closeRate}
										>{t('zahlungen.detail.rate.origin.cancel')}</button
									>
								</div>
							</form>
						{:else if rateOpen || (tx.rateMissing && classification?.kind !== 'token-spam')}
							<form
								class="mt-1 flex flex-col gap-2"
								onsubmit={(e) => {
									e.preventDefault();
									saveRate();
								}}
							>
								<label class="flex flex-col text-xs text-faint"
									>{t('zahlungen.detail.rate.label', { asset: tx.asset ?? '' })}
									<input
										class="mt-1 min-h-11 w-40 rounded-md border border-border bg-surface px-2 font-mono text-sm text-heading"
										inputmode="decimal"
										bind:value={rateText}
										placeholder={rateInputPlaceholder(tx.valuation?.rate)}
										data-testid="tx-rate-input"
									/></label
								>
								<RateOriginFields bind:value={originDraft} known={knownOrigins} />
								<div class="flex flex-wrap gap-2">
									<button
										type="submit"
										class={button}
										disabled={busy || !rateText.trim() || !originReady}
										data-testid="tx-rate-save">{t('zahlungen.detail.rate.save')}</button
									>
									{#if canRetryRate(tx) && classification?.kind !== 'token-spam'}
										<button
											type="button"
											class={button}
											disabled={busy || !client}
											title={client ? undefined : t('zahlungen.detail.rate.noBridge')}
											onclick={fetchRate}
											data-testid="tx-rate-fetch"
											>{rateFetching
												? t('zahlungen.detail.rate.fetching')
												: t('zahlungen.detail.rate.fetch')}</button
										>
									{/if}
								</div>
							</form>
							{#if !client && canRetryRate(tx) && classification?.kind !== 'token-spam'}
								<p class="mt-1 text-xs text-text" data-testid="tx-rate-no-bridge">
									{t('zahlungen.detail.rate.noBridge')}
								</p>
							{/if}
							<p class="mt-1 text-xs text-faint">{t('zahlungen.detail.rate.hint')}</p>
						{:else}
							<div class="flex flex-wrap gap-x-4 gap-y-1">
								{#if tx.valuation?.source === 'manual'}
									<button
										type="button"
										class="text-xs text-text underline"
										onclick={openOrigin}
										data-testid="tx-rate-origin-edit"
										>{rateOrigin
											? t('zahlungen.detail.rate.origin.edit')
											: t('zahlungen.detail.rate.origin.add')}</button
									>
								{/if}
								{#if showDetails && tx.quantity}
									<button
										type="button"
										class="text-xs text-text underline"
										onclick={openRate}
										data-testid="tx-rate-edit">{t('zahlungen.detail.rate.edit')}</button
									>
								{/if}
							</div>
						{/if}
						<!-- Outside the form: once a rate came the form goes, and "Kurs gefunden" stays. -->
						{#if rateFetch === 'fetched'}
							<p class="mt-1 text-xs text-success" role="status" data-testid="tx-rate-fetched">
								{t('zahlungen.detail.rate.fetched')}
							</p>
						{:else if rateFetch !== null}
							<p class="mt-1 text-xs text-warning" role="status" data-testid="tx-rate-not-fetched">
								{rateFetch
									? t('zahlungen.detail.rate.notFetched', { reason: rateFetch })
									: t('zahlungen.detail.rate.notFetchedNoReason')}
							</p>
						{/if}
					</div>
				{/if}
				{#if markedFake}
					<div class="mt-2 text-sm" data-testid="tx-fake-marked">
						<p class="text-text">{@render fakeScope()}</p>
						<button
							type="button"
							class="mt-2 {button}"
							onclick={unmarkFake}
							disabled={busy}
							data-testid="tx-fake-undo">{t('zahlungen.detail.fakeToken.undo')}</button
						>
					</div>
				{:else if fakeOffered}
					<div class="mt-2 text-sm" data-testid="tx-fake-offer">
						{#if fakeSuggested}
							<p class="text-text" data-testid="tx-fake-suggested">
								{t('zahlungen.detail.fakeToken.suggest', { asset: tx.asset ?? '' })}
							</p>
						{/if}
						{#if fakeAsked === txId}
							<p class="mt-1 text-text" data-testid="tx-fake-effect">
								{t('zahlungen.detail.fakeToken.effect')}
								{@render fakeScope()}
							</p>
							<div class="mt-2 flex flex-wrap gap-2">
								<button
									type="button"
									class={button}
									onclick={markFake}
									disabled={busy}
									data-testid="tx-fake-confirm">{t('zahlungen.detail.fakeToken.confirm')}</button
								>
								<button
									type="button"
									class={button}
									onclick={() => (fakeAsked = null)}
									disabled={busy}>{t('zahlungen.detail.fakeToken.cancel')}</button
								>
							</div>
						{:else}
							<button
								type="button"
								class="mt-1 {button}"
								onclick={() => (fakeAsked = txId)}
								disabled={busy}
								data-testid="tx-fake-mark">{t('zahlungen.detail.fakeToken.mark')}</button
							>
						{/if}
					</div>
				{/if}
				{#if classification?.kind === 'token-burn'}
					<div class="mt-2 text-sm" data-testid="tx-migration">
						{#if migrationChoices.length}
							<p class="text-text">
								{t('zahlungen.detail.migration.found', { count: migrationChoices.length })}
							</p>
							<ul class="mt-1 divide-y divide-border rounded-md border border-border">
								{#each migrationChoices as o (o.id)}
									<li class="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
										<span class="min-w-0 text-sm text-text"
											>{formatDate(String(o.bookedOn))} · {quantityText(o)}</span
										>
										<button
											type="button"
											class={button}
											onclick={() => migrateWith(String(o.id))}
											disabled={busy}
											data-testid="tx-migration-link">{t('zahlungen.detail.migration.link')}</button
										>
									</li>
								{/each}
							</ul>
						{:else}
							<p class="text-faint" data-testid="tx-migration-none">
								{t('zahlungen.detail.migration.none')}
							</p>
						{/if}
					</div>
				{/if}
				{#if tx.noReceipt}
					<p class="mt-1 text-sm text-text" data-testid="tx-detail-no-receipt">
						{t('matching.kind.no-receipt', { reason: tx.noReceipt.reason ?? '' })}
					</p>
					<button type="button" class="mt-2 {button}" onclick={needsReceipt} disabled={busy}
						>{t('zahlungen.detail.needsReceipt')}</button
					>
				{/if}
				{#if tx.privateMistake}
					<div class="mt-1 text-sm" data-testid="tx-private">
						<p class="font-medium text-warning">{t(pk('title'))}</p>
						<p class="mt-1 whitespace-pre-wrap text-text" data-testid="tx-private-note">
							{tx.privateMistake.note}
						</p>
						{#if !legalForm}
							<p class="mt-1 text-xs text-faint">{t('zahlungen.detail.private.noLegalForm')}</p>
						{:else if privateRules.settle && !privateRules.payment}
							<p class="mt-1 text-xs text-faint">{t('zahlungen.detail.private.noClearing')}</p>
						{/if}
						{#if privateRules.settle && settlement}
							<p
								class="mt-1 {settlement.openCents ? 'text-warning' : 'text-success'}"
								data-testid="tx-private-state"
							>
								{settlement.openCents
									? t(pk('open'), {
											amount: formatMoney(settlement.openCents, tx.currency ?? 'EUR')
										})
									: t('zahlungen.detail.private.settled')}
							</p>
						{/if}
						{#each settlement?.repayments ?? [] as r (r.id)}
							<p class="mt-1 flex flex-wrap items-center gap-2 text-xs text-text">
								<button type="button" class="underline" onclick={() => onopen(String(r.id))}
									>{t(pk('repaidBy'), {
										date: formatDate(String(r.bookedOn)),
										amount: formatMoney(r.amountCents ?? 0, r.currency ?? 'EUR')
									})}</button
								>
								<button
									type="button"
									class="text-faint underline"
									onclick={() => repayUndo(txId, String(r.id))}
									disabled={busy}>{t('zahlungen.detail.private.unlink')}</button
								>
							</p>
						{/each}
						<div class="mt-2 flex flex-wrap gap-2">
							<button
								type="button"
								class={button}
								onclick={() => (repayOpen = !repayOpen)}
								aria-expanded={repayOpen}
								disabled={busy}
								data-testid="tx-private-repay">{t(pk('repay'))}</button
							>
							<button
								type="button"
								class={button}
								onclick={notPrivate}
								disabled={busy}
								data-testid="tx-private-undo">{t('zahlungen.detail.private.undo')}</button
							>
						</div>
						{#if repayOpen}
							<ul class="mt-2 divide-y divide-border rounded-md border border-border">
								{#each repayChoices as o (o.id)}
									<li class="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
										<span class="min-w-0 text-sm text-text"
											>{formatDate(String(o.bookedOn))} · {o.counterparty || '—'} · {String(
												o.purpose ?? ''
											).slice(0, 80)}</span
										>
										<span class="font-mono text-sm text-heading tabular-nums"
											>{formatMoney(o.amountCents ?? 0, o.currency ?? 'EUR')}</span
										>
										<button
											type="button"
											class={button}
											onclick={() => repayWith(String(o.id))}
											disabled={busy}
											data-testid="tx-private-repay-pick"
											>{t('zahlungen.detail.private.repayPick')}</button
										>
									</li>
								{:else}
									<li class="px-3 py-2 text-sm text-faint" data-testid="tx-private-repay-none">
										{t(pk('repayNone'))}
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				{/if}
				<OutlayRepayment {tx} {onopen} />
				<TravelPayout {tx} />
				<TravelAdvance {tx} />
				<LoanMark {tx} />
				{#if tx.privateRepaymentOf?.length}
					<div class="mt-1 text-sm" data-testid="tx-private-repayment">
						<p class="font-medium text-heading">
							{t(`zahlungen.detail.private.repaymentTitle${passOn ? 'Out' : ''}`)}
						</p>
						{#each settlement?.payments ?? [] as p (p.id)}
							<p class="mt-1 flex flex-wrap items-center gap-2 text-xs text-text">
								<button type="button" class="underline" onclick={() => onopen(String(p.id))}
									>{t(`zahlungen.detail.private.repays${passOn ? 'Out' : ''}`, {
										date: formatDate(String(p.bookedOn)),
										amount: formatMoney(p.amountCents ?? 0, p.currency ?? 'EUR')
									})}</button
								>
								<button
									type="button"
									class="text-faint underline"
									onclick={() => repayUndo(String(p.id), txId)}
									disabled={busy}>{t('zahlungen.detail.private.unlink')}</button
								>
							</p>
						{/each}
					</div>
				{/if}
				{#if swapReceipt}
					<div class="mt-2 text-sm" data-testid="tx-swap-receipt">
						{#if swapReceipt.check.state === 'match'}
							<p class="text-muted" data-testid="tx-swap-receipt-match">
								{t('zahlungen.detail.swapReceipt.match', {
									out: `${swapReceipt.check.out.mail} ${swapReceipt.check.out.asset}`,
									got: `${swapReceipt.check.got.mail} ${swapReceipt.check.got.asset}`
								})}
							</p>
						{:else if swapReceipt.check.state === 'mismatch'}
							<p class="text-warning" data-testid="tx-swap-receipt-mismatch">
								{t('zahlungen.detail.swapReceipt.mismatch', {
									legs: swapReceipt.mismatches.join('; ')
								})}
							</p>
						{:else if swapReceipt.check.state === 'partial'}
							<p class="text-muted" data-testid="tx-swap-receipt-partial">
								{t('zahlungen.detail.swapReceipt.partial')}
							</p>
						{/if}
						{#if !swapReceipt.shared}<button
								type="button"
								class="underline"
								onclick={swapReceiptBoth}
								disabled={busy}
								data-testid="tx-swap-receipt-both">{t('zahlungen.detail.swapReceipt.both')}</button
							>{/if}
					</div>
				{/if}
				{#each linked as l (l.match.id)}
					{@const r = l.receipt}
					{@const paidOf = invoiceSettlement(r, app.matches, app.transactions)}
					<!-- A swap's receipt stands for both legs (#1115): no instalments. -->
					{@const part = l.match.reasons?.includes('swap-receipt')
						? null
						: instalmentOf(paidOf, txId)}
					<div class="mt-2 border-t border-border pt-2" data-testid="tx-linked-receipt">
						<div class="flex flex-wrap items-baseline justify-between gap-2">
							<span class="font-medium text-heading" data-testid="tx-linked-vendor"
								>{receiptVendor(r)}</span
							>
							<span class="font-mono text-sm text-heading tabular-nums">{receiptAmount(r)}</span>
						</div>
						<p class="text-xs text-faint">
							{[receiptDay(r), r.invoiceNumber, r.fileName].filter(Boolean).join(' · ')}
						</p>
						{#if part}
							<p class="mt-0.5 text-sm text-heading" data-testid="tx-instalment">
								{t('zahlungen.detail.instalment.line', {
									index: part.index,
									count: part.count,
									number: r.invoiceNumber || receiptVendor(r)
								})} ·
								{paidOf.state === 'partial'
									? t('zahlungen.detail.instalment.open', {
											open: formatMoney(paidOf.openCents, r.currency ?? 'EUR')
										})
									: paidOf.state === 'overpaid'
										? t('zahlungen.detail.instalment.over', {
												over: formatMoney(paidOf.overCents, r.currency ?? 'EUR')
											})
										: t('zahlungen.detail.instalment.paid')}
							</p>
							{@const basis = paidOf.bases?.[txId]}
							{#if basis && basis.basis !== 'same'}
								<p
									class="text-xs text-faint"
									data-testid="tx-instalment-basis"
									data-basis={basis.basis}
								>
									{t(`zahlungen.detail.instalment.basis.${basis.basis}`, {
										currency: paidOf.currency,
										source:
											basis.source && Object.hasOwn(SOURCE_NAMES, basis.source)
												? t(`assets.sources.${basis.source}`)
												: (basis.source ?? '')
									})}
								</p>
							{/if}
						{/if}
						<p class="mt-0.5 text-xs text-faint" data-testid="tx-linked-state">
							{t(`matching.state.${l.match.state}`)}{l.match.score !== null &&
							l.match.score !== undefined
								? ` · ${t('matching.score', { score: l.match.score })}`
								: ''}{l.match.reasons?.length ? ` · ${reasonText(l.match.reasons)}` : ''}
						</p>
						<div
							class="mt-2 rounded-md border border-l-4 border-border border-l-cyan-800 bg-surface-2 px-3 py-2 dark:border-l-cyan"
							data-testid="tx-why"
						>
							<p class="text-xs font-semibold text-heading">{t('explain.why')}</p>
							<p class="mt-0.5 text-sm text-text" data-testid="tx-why-line">
								{matchLine(l.match, { tx, receipt: r })}
							</p>
							<p class="mt-0.5 text-xs text-faint">{t('explain.notAi')}</p>
							<TechnicalNote
								class="mt-2"
								testid="tx-why-technical"
								lines={[
									pointsBreakdown(l.match.reasons, l.match.score),
									thresholdsText(),
									...list('explain.technical')
								].filter(Boolean)}
							/>
						</div>
						<div class="mt-2"><ReceiptPreview receipt={r} /></div>
						<button
							type="button"
							class="mt-2 {button}"
							onclick={() => unlink(l.match.id)}
							disabled={busy}
							data-testid="tx-unlink">{t('zahlungen.detail.unlink')}</button
						>
						{#if eigenbelegOutdated(r, tx)}
							<!-- The booking was valued again: its Eigenbeleg still says the old amount. -->
							<p
								class="mt-3 rounded-md border border-l-4 border-border border-l-coral-700 bg-surface-2 px-3 py-2 text-sm text-heading"
								role="status"
								data-testid="tx-eigenbeleg-outdated"
							>
								{t('zahlungen.detail.eigenbeleg.outdated', {
									number: r.selfNumber ?? '',
									receipt: formatMoney(Math.abs(Number(r.amountCents ?? 0)), 'EUR'),
									booking: formatMoney(Math.abs(Number(tx.amountCents ?? 0)), 'EUR')
								})}
							</p>
							<EigenbelegForm {tx} {account} replacing={r} />
						{/if}
					</div>
				{:else}
					{#if !classification && !tx.noReceipt}
						<p class="mt-1 text-sm text-text" data-testid="tx-detail-missing">
							{t('zahlungen.detail.noReceipt')}
						</p>
					{/if}
				{/each}
				{#if !linked.length}
					<ConsumptionHint {tx} />
				{/if}

				<div class="mt-3 flex flex-wrap gap-2">
					{#if linked.length || classification || tx.noReceipt}
						<button
							type="button"
							class={button}
							onclick={() => (assigning = !assigning)}
							disabled={busy}
							aria-expanded={assigning}
							data-testid="tx-assign"
							>{linked.length
								? t('zahlungen.detail.find.other')
								: t('zahlungen.detail.find.open')}</button
						>
					{/if}
					{#if !tx.noReceipt || !tx.receiptId}
						<button
							type="button"
							class={button}
							onclick={() => (altOpen = !altOpen)}
							aria-expanded={altOpen}
							aria-controls="tx-alt"
							data-testid="tx-alt-toggle">{t('zahlungen.detail.alt.toggle')}</button
						>
					{/if}
				</div>
				{#if altOpen}
					<div
						id="tx-alt"
						class="mt-2 rounded-md border border-border bg-surface-2 px-3 py-2"
						data-testid="tx-alt"
					>
						<div class="flex flex-wrap gap-2">
							{#if !tx.noReceipt}
								<button
									type="button"
									class={button}
									onclick={() => (askingReason = !askingReason)}
									disabled={busy}
									aria-expanded={askingReason}
									data-testid="tx-no-receipt">{t('zahlungen.detail.noReceiptNeeded')}</button
								>
							{/if}
							{#if !privateKind(tx) && (tx.amountCents ?? 0) !== 0}
								<button
									type="button"
									class={button}
									onclick={startPrivate}
									aria-expanded={privateAsking}
									disabled={busy}
									title={t('zahlungen.detail.private.markTitle')}
									data-testid="tx-private-mark">{t('zahlungen.detail.private.mark')}</button
								>
							{/if}
							{#if !tx.noReceipt && !classification && (tx.amountCents ?? 0) < 0}
								<button
									type="button"
									class={button}
									onclick={bankFee}
									disabled={busy}
									title={t('zahlungen.detail.bankFeeTitle')}
									data-testid="tx-bank-fee">{t('zahlungen.detail.bankFee')}</button
								>
							{/if}
						</div>
						{#if privateAsking}
							<form
								class="mt-2 flex flex-col gap-2"
								onsubmit={(e) => {
									e.preventDefault();
									savePrivate();
								}}
								data-testid="tx-private-form"
							>
								<label class="text-sm text-text" for="tx-private-text"
									>{t('zahlungen.detail.private.noteLabel')}</label
								>
								<textarea
									id="tx-private-text"
									class="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-heading"
									rows="3"
									bind:value={privateText}
									data-testid="tx-private-text"
								></textarea>
								<p class="text-xs text-faint">{t('zahlungen.detail.private.hint')}</p>
								<div>
									<button type="submit" class={button} disabled={busy} data-testid="tx-private-save"
										>{t('zahlungen.detail.private.save')}</button
									>
								</div>
							</form>
						{/if}
						{#if !tx.receiptId && classification?.via !== 'manual'}
							<div class="mt-2 flex flex-wrap gap-2">
								<button
									type="button"
									class={button}
									onclick={() => {
										linkOpen = !(linkOpen && linkMode === 'transfer');
										linkMode = 'transfer';
										linkAi = null;
									}}
									aria-expanded={linkOpen && linkMode === 'transfer'}
									disabled={busy}
									title={t('zahlungen.detail.linkTransferTitle')}
									data-testid="tx-link-transfer">{t('zahlungen.detail.linkTransfer')}</button
								>
								<button
									type="button"
									class={button}
									onclick={() => {
										linkOpen = !(linkOpen && linkMode === 'refund');
										linkMode = 'refund';
										linkAi = null;
									}}
									aria-expanded={linkOpen && linkMode === 'refund'}
									disabled={busy}
									title={t('zahlungen.detail.linkRefundTitle')}
									data-testid="tx-link-refund">{t('zahlungen.detail.linkRefund')}</button
								>
								{#if tx.quantity}
									<button
										type="button"
										class={button}
										onclick={() => {
											linkOpen = !(linkOpen && linkMode === 'swap');
											linkMode = 'swap';
											linkAi = null;
										}}
										aria-expanded={linkOpen && linkMode === 'swap'}
										disabled={busy}
										title={t('zahlungen.detail.linkSwapTitle')}
										data-testid="tx-link-swap">{t('zahlungen.detail.linkSwap')}</button
									>
								{/if}
							</div>
							{#if linkOpen}
								<div class="mt-2" data-testid="tx-link-transfer-panel">
									<label class="sr-only" for="tx-link-q"
										>{t('zahlungen.detail.linkTransferSearch')}</label
									>
									<input
										id="tx-link-q"
										type="search"
										class="w-full rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-heading"
										bind:value={linkQuery}
										placeholder={t('zahlungen.detail.linkTransferSearch')}
										autocomplete="off"
										data-testid="tx-link-transfer-query"
									/>
									{#if client && linkChoices.length && linkMode === 'transfer'}
										<button
											type="button"
											class="mt-2 {button}"
											onclick={suggestTransferByAi}
											disabled={busy || linkAsking}
											title={aiText('zahlungen.detail.linkTransferAiTitle')}
											data-testid="tx-link-transfer-ai"
											><AiMark />{t('zahlungen.detail.linkTransferAi')}</button
										>
										<AiCostHint kind="transfer-assist" testid="tx-link-transfer-ai-cost" />
									{/if}
									{#if linkAi}
										<div
											class="mt-2 rounded-md border border-cyan-800/40 bg-surface px-3 py-2 text-sm dark:border-cyan/40"
											role="status"
											data-testid="tx-link-transfer-ai-result"
										>
											{#if linkAi.pick && linkAiRow}
												<p class="text-heading">
													<AiMark />{t('zahlungen.detail.linkTransferAiPick', {
														confidence: t(
															`zahlungen.detail.aiConfidence.${linkAi.pick.confidence}`
														),
														reason: linkAi.pick.reason || '—'
													})}
												</p>
												<p class="mt-1 text-faint">
													{payeeName(linkAiRow, book).name} · {relatedAccount(linkAiRow)} · {formatTxAmount(
														linkAiRow
													)} · {formatDate(linkAiRow.bookedOn)}
												</p>
												<div class="mt-2 flex gap-2">
													<button
														type="button"
														class={primary}
														onclick={() => linkAiRow && linkOther(String(linkAiRow.id))}
														disabled={busy}
														data-testid="tx-link-transfer-ai-take"
														>{t('zahlungen.detail.linkTransferAiTake')}</button
													>
													<button
														type="button"
														class={button}
														onclick={() => (linkAi = null)}
														data-testid="tx-link-transfer-ai-dismiss"
														>{t('zahlungen.detail.linkTransferAiDismiss')}</button
													>
												</div>
											{:else}
												<p class="text-text">
													<AiMark />{t('zahlungen.detail.linkTransferAiNone')}
												</p>
											{/if}
										</div>
									{/if}
									{#if linkChoices.length}
										<ul class="mt-2 divide-y divide-border text-sm">
											{#each linkChoices as other (other.id)}
												<li
													class="flex flex-wrap items-center justify-between gap-2 py-1.5"
													data-testid="tx-link-transfer-choice"
												>
													<span class="min-w-0">
														<span class="text-heading">{payeeName(other, book).name}</span>
														<span class="text-faint">
															· {relatedAccount(other)} · {formatTxAmount(other)} · {formatDate(
																other.bookedOn
															)}</span
														>
													</span>
													<button
														type="button"
														class={button}
														onclick={() => linkOther(String(other.id))}
														disabled={busy}
														data-testid="tx-link-transfer-pick"
														>{t('zahlungen.detail.linkTransferPick')}</button
													>
												</li>
											{/each}
										</ul>
									{:else}
										<p class="mt-2 text-sm text-faint" data-testid="tx-link-transfer-none">
											{linkMode === 'refund'
												? t('zahlungen.detail.linkRefundNone')
												: linkMode === 'swap'
													? t('zahlungen.detail.linkSwapNone')
													: t('zahlungen.detail.linkTransferNone')}
										</p>
									{/if}
								</div>
							{/if}
							<EigenbelegForm {tx} {account} />
						{/if}
					</div>
				{/if}

				{#if askingReason}
					<form
						class="mt-2 flex flex-wrap items-end gap-2"
						onsubmit={(e) => {
							e.preventDefault();
							saveNoReceipt();
						}}
					>
						<label class="flex min-w-48 flex-1 flex-col text-sm">
							<span class="text-faint">{t('zahlungen.detail.reason')}</span>
							<input
								class="mt-1 rounded-md border px-2 py-1.5 text-sm"
								bind:value={reason}
								placeholder={t('zahlungen.detail.reasonPlaceholder')}
								data-testid="tx-no-receipt-reason"
							/>
						</label>
						<button type="submit" class={primary} disabled={busy} data-testid="tx-no-receipt-save"
							>{t('zahlungen.detail.save')}</button
						>
					</form>
				{/if}

				{#if importNote}
					<p class="mt-2 text-sm text-heading" role="status" data-testid="tx-private-result">
						{importNote}
					</p>
				{/if}
				{#if finding}
					<div class="mt-3 border-t border-border pt-3" data-testid="tx-find">
						<h4 class="text-sm font-semibold text-heading">{t('zahlungen.detail.find.title')}</h4>
						<label class="sr-only" for="tx-find-q">{t('zahlungen.detail.find.label')}</label>
						<input
							id="tx-find-q"
							type="search"
							class="mt-2 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-heading"
							bind:value={findQuery}
							oninput={onFindInput}
							placeholder={t('zahlungen.detail.find.placeholder')}
							autocomplete="off"
							data-testid="tx-find-query"
						/>
						<div
							class="mt-2 flex flex-wrap gap-1.5"
							role="group"
							aria-label={t('zahlungen.detail.find.sources')}
						>
							{#each [['passend', foundSuggestions.length], ['zeitraum', foundPeriod.length], ['alle', foundAll.length], ['postfach', hits ? hits.length : null], ...(paperlessOn ? [['paperless', paperlessHits ? paperlessHits.length : null]] : []), ['portal', null]] as [id, count] (id)}
								<button
									type="button"
									class="rounded-full border px-3 py-1 text-sm {tab === id
										? 'border-cyan-800 bg-cyan-800 text-white dark:border-cyan dark:bg-cyan dark:text-bg'
										: 'border-border text-text hover:text-heading'}"
									aria-pressed={tab === id}
									onclick={() => pickTab(id)}
									data-testid={`tx-find-tab-${id}`}
									title={id === 'zeitraum' && period
										? t('zahlungen.detail.find.periodTitle', {
												from: formatDate(period.from),
												to: formatDate(period.to)
											})
										: undefined}
									>{t(`zahlungen.detail.find.tab.${id}`, {
										date: tx?.bookedOn ? formatDate(tx.bookedOn) : ''
									})}{#if count !== null}
										<span class="ml-1 font-mono text-xs opacity-80">{count}</span>{/if}</button
								>
							{/each}
						</div>

						<div class="mt-3" data-testid="tx-upload">
							{@render uploadControls()}
						</div>

						{#if tab === 'passend' || tab === 'zeitraum' || tab === 'alle'}
							<div class="mt-3" data-testid="tx-choices">
								{#if client && choices.length}
									<div class="mb-2" data-testid="tx-ai-choice">
										<button
											type="button"
											class="inline-flex items-center gap-1.5 {button}"
											onclick={suggestByAi}
											disabled={aiPicking || busy || Boolean(aiEmpty)}
											title={aiText('zahlungen.detail.aiChoiceTitle')}
											data-testid="tx-ai-choice-ask"
											><AiMark />{aiPicking
												? t('zahlungen.detail.aiChoiceBusy')
												: t('zahlungen.detail.aiChoice')}</button
										>
										<AiCostHint kind="match-assist" testid="tx-ai-choice-ask-cost" />
										{#if aiEmpty}
											<p class="mt-1 text-sm text-faint" data-testid="tx-ai-choice-empty">
												{t(`zahlungen.detail.aiChoiceEmpty.${aiEmpty}`)}
											</p>
										{:else if aiChoice && !aiChoice.pick}
											<p class="mt-1 text-sm text-text" data-testid="tx-ai-choice-none">
												{t('zahlungen.detail.aiChoiceNone', {
													model: aiChoice.model || t('zahlungen.detail.aiChoiceModel'),
													count: aiChoice.checked.length,
													seconds: aiChoice.seconds
												})}{aiChoice.reason ? `: ${aiChoice.reason}` : '.'}
											</p>
										{/if}
										{#if aiChoice && !aiEmpty}
											<details class="mt-1 text-sm" data-testid="tx-ai-choice-checked">
												<summary class="cursor-pointer text-faint underline"
													>{t('zahlungen.detail.aiChoiceChecked', {
														count: aiChoice.checked.length
													})}</summary
												>
												<ul class="mt-1 space-y-0.5 text-xs text-text">
													{#each aiChoice.checked as c (c.id)}
														<li data-testid="tx-ai-choice-checked-item">
															{[
																c.vendor,
																c.amount ? `${c.amount} ${c.currency ?? ''}`.trim() : '',
																c.date,
																c.number
															]
																.filter(Boolean)
																.join(' · ')}
														</li>
													{/each}
												</ul>
											</details>
										{/if}
										{#if aiChoiceRow && aiChoice?.pick}
											<div
												class="mt-2 flex items-center gap-2 rounded-md border border-cyan-500 px-3 py-2"
												data-testid="tx-ai-choice-pick"
											>
												<span class="min-w-0 flex-1">
													<span
														class="flex items-center gap-1 text-xs font-medium text-cyan-800 dark:text-cyan-200"
														><AiMark />{t('zahlungen.detail.aiPick', {
															confidence: t(
																`zahlungen.detail.aiConfidence.${aiChoice.pick.confidence}`
															),
															reason: aiChoice.pick.reason
														})}</span
													>
													<span class="block truncate text-sm font-medium text-heading"
														>{receiptVendor(aiChoiceRow.receipt)}</span
													>
													<span class="block truncate text-xs text-faint"
														>{[
															receiptAmount(aiChoiceRow.receipt),
															receiptDay(aiChoiceRow.receipt),
															aiChoiceRow.receipt.invoiceNumber
														]
															.filter(Boolean)
															.join(' · ')}</span
													>
												</span>
												<button
													type="button"
													class={primary}
													onclick={() =>
														aiChoiceRow &&
														assign(aiChoiceRow.receipt.id, aiChoiceRow.score, aiChoiceRow.reasons)}
													disabled={busy}
													data-testid="tx-ai-choice-assign">{t('zahlungen.detail.choose')}</button
												>
											</div>
										{/if}
										{#if aiChoice?.sent.length}
											<details class="mt-1 text-xs text-faint">
												<summary class="cursor-pointer">{t('zahlungen.detail.aiSent')}</summary>
												{#each aiChoice.sent as sent, i (i)}
													<pre
														class="mt-1 max-h-40 overflow-auto rounded border border-border bg-surface-2 p-2 font-mono break-words whitespace-pre-wrap">{sent}</pre>
												{/each}
											</details>
										{/if}
									</div>
								{/if}
								{#each rows as c (c.receipt.id)}
									{@const scam = scamSigns(c.receipt, scamCtx).suspicious}
									<div
										class="mt-1 flex items-center gap-2 border-t border-border py-2"
										{...peekHandlers(peek, c.receipt, { focusAtOnce: true })}
										data-testid="tx-choice"
										data-suggested={c.suggested ? 'true' : 'false'}
										data-assigned={c.assignedTo ? 'true' : 'false'}
									>
										<span class="min-w-0 flex-1">
											<span class="block truncate text-sm font-medium text-heading"
												>{receiptVendor(c.receipt)}</span
											>
											<span class="block truncate text-xs text-faint" data-testid="tx-choice-facts"
												>{unread(c.receipt)
													? t('zahlungen.detail.find.unread', {
															date: formatDate(/** @type {string} */ (receiptPlacedOn(c.receipt)))
														})
													: [
															receiptAmount(c.receipt),
															receiptDay(c.receipt),
															c.receipt.invoiceNumber
														]
															.filter(Boolean)
															.join(' · ')}</span
											>
											{#if c.assignedTo}
												<span
													class="block truncate text-xs font-medium text-amber-800 dark:text-amber-200"
													data-testid="tx-choice-assigned"
													>{t('zahlungen.detail.find.assignedTo', {
														payment:
															assignedText(c.assignedTo) ||
															t('zahlungen.detail.uploadElsewhereUnknown')
													})}</span
												>
											{/if}
											{#if c.cancelled}
												<span
													class="block truncate text-xs font-medium text-amber-800 dark:text-amber-200"
													data-testid="tx-choice-cancelled"
													>{t('zahlungen.detail.find.cancelled')}</span
												>
											{/if}
											{#if c.alongside}
												<span
													class="block truncate text-xs text-heading"
													data-testid="tx-choice-instalment"
													>{t('zahlungen.detail.instalment.offer', {
														open: formatMoney(c.alongside.openCents, c.receipt.currency ?? 'EUR'),
														count: c.alongside.payments.length
													})}</span
												>
											{/if}
											<span class="block truncate text-xs text-text" data-testid="tx-choice-diff"
												>{[
													receiptDiff(c.receipt),
													c.score > 0
														? `${t('matching.score', { score: c.score })} (${reasonText(c.reasons)})`
														: ''
												]
													.filter(Boolean)
													.join(' · ')}</span
											>
										</span>
										{#if canPeek(c.receipt)}
											<!-- No hover on a touch screen: the preview on a tap. -->
											<button
												type="button"
												class="hidden text-xs text-text underline pointer-coarse:inline"
												aria-expanded={peeked?.receipt.id === c.receipt.id}
												onclick={(e) => peek.toggle(c.receipt, rowOf(e))}
												data-testid="tx-choice-peek">{t('zahlungen.detail.peek.open')}</button
											>
										{/if}
										{#if scam}
											<span
												class="rounded border border-red-300 bg-red-50 px-1.5 py-0.5 text-xs font-medium text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
												data-testid="tx-choice-scam">{t('belege.scam.badge')}</span
											>
										{/if}
										{#if c.assignedTo}
											{@const from = c.assignedTo}
											<span class="flex flex-col items-end gap-1">
												<button
													type="button"
													class={button}
													onclick={() => {
														peek.close();
														moveChoice(c.receipt, from);
													}}
													disabled={busy}
													data-testid="tx-choose-move">{t('zahlungen.detail.uploadMove')}</button
												>
												<button
													type="button"
													class={button}
													onclick={() => {
														peek.close();
														assign(c.receipt.id, c.score, c.reasons, true);
													}}
													disabled={busy}
													data-testid="tx-choose-alongside"
													>{t('zahlungen.detail.find.alsoHere')}</button
												>
											</span>
										{:else}
											<button
												type="button"
												class={c.score >= 90 && !scam ? primary : button}
												onclick={() => {
													peek.close();
													assign(c.receipt.id, c.score, c.reasons, Boolean(c.alongside));
												}}
												disabled={busy}
												data-testid="tx-choose"
												>{c.alongside
													? t('zahlungen.detail.instalment.choose')
													: t('zahlungen.detail.choose')}</button
											>
										{/if}
									</div>
								{:else}
									<p class="mt-2 text-sm text-faint" data-testid="tx-find-none">
										{emptyText}
									</p>
								{/each}
							</div>
						{:else if tab === 'postfach'}
							<div class="mt-3" data-testid="tx-find-mailbox">
								{#if !client}
									<p class="mt-1 text-sm text-faint">{t('zahlungen.detail.noBridge')}</p>
								{:else}
									<p class="mt-1 text-xs text-faint" data-testid="tx-private-hint">{searchHint}</p>
									<button
										type="button"
										class="mt-2 {button}"
										onclick={search}
										disabled={searching || busy}
										data-testid="tx-private-search"
										>{searching
											? t('zahlungen.detail.privateSearching')
											: t('zahlungen.detail.privateSearch')}</button
									>
									{#if hits}
										{#if hits.length === 0}
											<p class="mt-2 text-sm text-faint" data-testid="tx-private-none">
												{t('zahlungen.detail.privateNone')}
											</p>
										{:else}
											<p class="mt-2 text-xs text-faint">
												{t('zahlungen.detail.privateHits', { count: hits.length })}
											</p>
											<ul class="mt-1 divide-y divide-border">
												{#each allHits ? hits : hits.slice(0, 1) as hit (hit.id)}
													{@const files = hitFiles(hit)}
													<li class="py-2" data-testid="tx-private-hit">
														{#if assist?.pick && hit.id === assist.pick.id}
															<p
																class="mb-1 inline-flex items-center gap-1 rounded border border-cyan-500 px-2 py-0.5 text-xs text-cyan-800 dark:text-cyan-200"
																data-testid="tx-private-ai-pick"
															>
																<AiMark />
																{t('zahlungen.detail.aiPick', {
																	confidence: t(
																		`zahlungen.detail.aiConfidence.${assist.pick.confidence}`
																	),
																	reason: assist.pick.reason
																})}
															</p>
														{:else if likely && hit.id === likely.id}
															<p
																class="mb-1 inline-block rounded border border-success px-2 py-0.5 text-xs text-success"
																data-testid="tx-private-likely"
															>
																{t('zahlungen.detail.privateLikely')}
															</p>
														{/if}
														<p class="text-sm font-medium break-words text-heading">
															{hit.subject}
														</p>
														<p class="text-xs break-all text-faint">
															{hit.from?.name ?? ''} &lt;{hit.from?.address ?? ''}&gt; · {hit.receivedAt
																? formatDate(String(hit.receivedAt).slice(0, 10))
																: ''}
														</p>
														<p class="text-xs text-text" data-testid="tx-private-criteria">
															{t('zahlungen.detail.privateMatched', {
																criteria: hitCriteria(hit)
																	.map((c) => t(`zahlungen.detail.criteria.${c}`))
																	.join(' + ')
															})} · {files.length
																? t('zahlungen.detail.privateAttachments', {
																		names: files.map((a) => a.name).join(', ')
																	})
																: t('zahlungen.detail.privateNoAttachment')}
															{#if hit.auth?.verdict !== 'pass' && !hit.outgoing}
																· <span class="text-danger">⚠ {t('belege.unverified')}</span>
															{/if}
														</p>
														<button
															type="button"
															class="mt-1 inline-flex items-center gap-1.5 {button}"
															onclick={() => importHit(hit)}
															disabled={importingId !== null}
															title={aiText('ai.import')}
															data-testid="tx-private-import"
															><AiMark />{importingId === hit.id
																? t('zahlungen.detail.privateImporting')
																: t('zahlungen.detail.privateImport')}</button
														>
														<AiCostHint
															kind="extract"
															per="receipt"
															testid="tx-private-import-cost"
														/>
													</li>
												{/each}
											</ul>
											{#if !allHits && hits.length > 1}
												<button
													type="button"
													class="mt-1 text-sm underline"
													onclick={() => (allHits = true)}
													data-testid="tx-private-more"
													>{t('zahlungen.detail.privateMore', { count: hits.length - 1 })}</button
												>
											{/if}
										{/if}
										{#if assist}
											<p class="mt-2 text-xs text-faint" data-testid="tx-private-ai-summary">
												<AiMark />
												{t('zahlungen.detail.aiSummary', {
													terms:
														assist.terms.map((x) => t('language.quoted', { text: x })).join(', ') ||
														'—',
													domains: assist.domains.join(', ') || '—',
													count: assist.messages.length
												})}
											</p>
											<details class="mt-1 text-xs text-faint" data-testid="tx-private-ai-sent">
												<summary class="cursor-pointer">{t('zahlungen.detail.aiSent')}</summary>
												{#each assist.llm.sent as sent, i (i)}
													<pre
														class="mt-1 max-h-40 overflow-auto rounded border border-border bg-surface-2 p-2 font-mono break-words whitespace-pre-wrap">{sent}</pre>
												{/each}
											</details>
										{:else if !likely}
											<button
												type="button"
												class="mt-2 inline-flex items-center gap-1.5 {button}"
												onclick={assistSearch}
												disabled={assisting || busy}
												title={aiText('zahlungen.detail.aiSearchTitle')}
												data-testid="tx-private-ai"
											>
												<AiMark />
												{assisting
													? t('zahlungen.detail.aiSearching')
													: t('zahlungen.detail.aiSearch')}
											</button>
											<AiCostHint kind="mail-assist" testid="tx-private-ai-cost" />
											<p class="mt-1 text-xs text-faint">{t('zahlungen.detail.aiSearchHint')}</p>
										{/if}
									{/if}
									{#if hitReceipts.length}
										<ul
											class="mt-1 divide-y divide-border text-sm"
											data-testid="tx-private-receipts"
										>
											{#each hitReceipts as { receipt, match } (receipt.id)}
												{@const other = match
													? app.transactions.find((x) => x.id === match.transactionId)
													: null}
												<li
													class="flex flex-wrap items-center gap-2 py-1.5"
													data-testid="tx-private-receipt"
												>
													<span class="flex-1 text-text"
														>{receiptVendor(receipt)} · {receiptAmount(receipt)} · {receipt.fileName ??
															t('belege.textMail')}</span
													>
													{#if match?.transactionId === txId}
														<span class="text-success" data-testid="tx-private-receipt-here"
															>{t('zahlungen.detail.receiptHere')}</span
														>
													{:else if match}
														<button
															type="button"
															class="underline"
															onclick={() => onopen(match.transactionId)}
															data-testid="tx-private-receipt-elsewhere"
															>{t('zahlungen.detail.receiptElsewhere', {
																name: other?.counterparty || '—',
																date: other?.bookedOn ? formatDate(other.bookedOn) : '?'
															})}</button
														>
													{:else if needsConfirmation(receipt)}
														<span class="text-danger"
															>⚠ {t('zahlungen.detail.receiptConfirmFirst')}</span
														>
													{:else}
														{@const c = choices.find((x) => x.receipt.id === receipt.id)}
														<button
															type="button"
															class={primary}
															onclick={() => assign(receipt.id, c?.score ?? 0, c?.reasons ?? [])}
															disabled={busy}
															data-testid="tx-private-receipt-assign"
															>{t('zahlungen.detail.receiptAssign')}{c
																? t('zahlungen.detail.receiptPoints', { score: c.score })
																: ''}</button
														>
													{/if}
												</li>
											{/each}
										</ul>
									{/if}
								{/if}
							</div>
						{:else if tab === 'paperless'}
							<div class="mt-3" data-testid="tx-find-paperless">
								<p class="text-sm text-faint">{t('zahlungen.detail.paperless.hint')}</p>
								<button
									type="button"
									class="mt-2 {button}"
									onclick={searchPaperless}
									disabled={paperlessSearching || !client}
									data-testid="tx-paperless-search"
									>{paperlessSearching
										? t('zahlungen.detail.paperless.searching')
										: t('zahlungen.detail.paperless.search', {
												query: findQuery.trim() || tx.counterparty || ''
											})}</button
								>
								{#if !client}
									<p class="mt-1 text-sm text-text" data-testid="tx-paperless-no-bridge">
										{t('zahlungen.detail.noBridge')}
									</p>
								{/if}
								{#if paperlessHits}
									{#if paperlessHits.length === 0}
										<p class="mt-2 text-sm text-faint" data-testid="tx-paperless-none">
											{t('zahlungen.detail.paperless.none')}
										</p>
									{:else}
										<ul class="mt-2 divide-y divide-border text-sm">
											{#each paperlessHits as doc (doc.id)}
												{@const known = app.receipts.find(
													(r) => !r.deleted && r.sourceRef === paperlessSourceRef(doc.id)
												)}
												<li
													class="flex flex-wrap items-center gap-2 py-2"
													data-testid="tx-paperless-hit"
												>
													<span class="min-w-0 flex-1">
														<span class="block truncate font-medium text-heading"
															>{doc.title || doc.originalFileName || `#${doc.id}`}</span
														>
														<span class="block truncate text-xs text-faint"
															>{[
																doc.correspondent,
																doc.created ? formatDate(doc.created) : null,
																doc.documentType,
																known ? t('zahlungen.detail.paperless.known') : null
															]
																.filter(Boolean)
																.join(' · ')}</span
														>
													</span>
													<button
														type="button"
														class={button}
														onclick={() => takePaperless(doc)}
														disabled={paperlessTaking !== null || uploading}
														data-testid="tx-paperless-take"
														>{paperlessTaking === doc.id
															? t('zahlungen.detail.paperless.taking')
															: t('zahlungen.detail.paperless.take')}</button
													>
												</li>
											{/each}
										</ul>
									{/if}
								{/if}
							</div>
						{:else}
							<div class="mt-3" data-testid="tx-vendor">
								{#if (tx.amountCents ?? 0) > 0}
									<p class="mt-1 text-sm text-faint" data-testid="tx-vendor-income">
										{t('zahlungen.detail.vendor.income')}
									</p>
								{:else if !portalClient}
									<p class="mt-1 text-sm text-faint">{t('zahlungen.detail.vendor.noBridge')}</p>
								{:else if vendorPortal}
									<p class="mt-1 text-xs text-faint" data-testid="tx-vendor-portal">
										{t('zahlungen.detail.vendor.found', {
											name: vendorPortal.name,
											since: sinceFor(tx.bookedOn)
										})}
									</p>
									<div class="mt-2 flex flex-wrap gap-2">
										{#if vendorPortal.state !== 'logged-in'}
											<button
												type="button"
												class={button}
												onclick={vendorLogin}
												disabled={vendorBusy || busy}
												data-testid="tx-vendor-login"
												>{t('zahlungen.detail.vendor.login', { name: vendorPortal.name })}</button
											>
										{/if}
										{#if vendorPortal.state !== 'never'}
											<button
												type="button"
												class="inline-flex items-center gap-1.5 {button}"
												onclick={vendorFetch}
												disabled={vendorBusy || busy}
												title={aiText('ai.portal')}
												data-testid="tx-vendor-fetch"
												><AiMark />{vendorBusy
													? t('zahlungen.detail.vendor.fetching')
													: t('zahlungen.detail.vendor.fetch', { name: vendorPortal.name })}</button
											>
											<AiCostHint kind="extract" per="receipt" testid="tx-vendor-fetch-cost" />
										{/if}
									</div>
								{:else if recordingVendor && bridgeAt}
									<div class="mt-2">
										<NewPortal
											url={bridgeAt.url}
											token={bridgeAt.token}
											name={tx.counterparty ?? ''}
											startUrl={portal ? `https://${portal.host}` : ''}
											testid="tx-vendor-new"
											onimported={(ids) => {
												offerFrom(ids);
												void loadPortals();
											}}
										/>
									</div>
								{:else}
									<p class="mt-1 text-xs text-faint">
										{t('zahlungen.detail.vendor.none', { name: tx.counterparty || '—' })}
									</p>
									<button
										type="button"
										class="mt-2 {button}"
										onclick={() => (recordingVendor = true)}
										disabled={busy}
										data-testid="tx-vendor-record">{t('portals.new.button')}</button
									>
								{/if}
								{#if vendorNote}
									<p class="mt-2 text-sm text-heading" role="status" data-testid="tx-vendor-result">
										{vendorNote}
									</p>
								{/if}
								{#if vendorFit}
									{@const fit = vendorFit}
									<div
										class="mt-2 rounded-md border border-l-4 border-border border-l-cyan-800 bg-surface-2 px-3 py-2 dark:border-l-cyan"
										data-testid="tx-vendor-fit"
									>
										<p class="text-sm text-heading">
											{t('zahlungen.detail.vendor.fits', {
												vendor: receiptVendor(fit.receipt),
												amount: receiptAmount(fit.receipt),
												date: receiptDay(fit.receipt) || '—'
											})}
										</p>
										<p class="mt-0.5 text-xs text-faint">
											{t('matching.score', { score: fit.score })} · {reasonText(fit.reasons)}
										</p>
										<button
											type="button"
											class="mt-2 {primary}"
											onclick={() => assign(fit.receipt.id, fit.score, fit.reasons)}
											disabled={busy}
											data-testid="tx-vendor-assign">{t('zahlungen.detail.vendor.assign')}</button
										>
									</div>
								{/if}
								<TechnicalNote
									class="mt-2"
									testid="tx-vendor-technical"
									lines={list('zahlungen.detail.vendor.technical')}
								/>
							</div>
						{/if}
					</div>
				{/if}
				{#if !finding}
					<div class="mt-3 border-t border-border pt-3" data-testid="tx-upload">
						{@render uploadControls()}
					</div>
				{/if}
			</section>

			<VatPairBlock {tx} {onopen} />
			<div id="tx-konto-part" class="scroll-mt-4"><BookingBlock {tx} {client} /></div>

			<section class="mt-4" id="tx-others" data-testid="tx-others">
				<button
					type="button"
					class="flex w-full items-center justify-between gap-2 text-left"
					onclick={() => (othersOpen = !othersOpen)}
					aria-expanded={othersOpen}
					data-testid="tx-others-toggle"
				>
					<h3 class="text-sm font-semibold text-heading">
						{t(
							(tx.amountCents ?? 0) > 0
								? 'zahlungen.detail.othersIn'
								: 'zahlungen.detail.othersOut',
							{
								// A wallet's counterparty is an address: its name, or its short form.
								name: (parties ? payee?.name : tx.counterparty) || '—'
							}
						)} ({others.length})
					</h3>
					{#if othersWithout}
						<span class="text-sm text-amber-800 dark:text-amber-200"
							>{t('zahlungen.detail.othersMissing', { count: othersWithout })}</span
						>
					{/if}
				</button>
				{#if othersOpen}
					{#if others.length === 0}
						<p class="mt-1 text-sm text-faint">{t('zahlungen.detail.othersNone')}</p>
					{:else}
						<ul
							class="mt-1 divide-y divide-border rounded-lg border border-border bg-surface shadow-sm"
						>
							{#each others as o (o.id)}
								<li>
									<button
										type="button"
										class="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-surface-2"
										onclick={() => onopen(o.id)}
										data-testid="tx-other"
									>
										<span class="flex-1 text-text">{formatDate(o.bookedOn)}</span>
										<span
											class="rounded border px-1.5 py-0.5 text-xs {isTxCovered(
												o,
												app.classifications
											)
												? 'border-success/30 bg-success/10 text-success'
												: 'border-border bg-surface-2 text-faint'}"
											>{coverageBadge(o, app.classifications)
												? t(`matching.badge.${coverageBadge(o, app.classifications)}`)
												: t('zahlungen.detail.withoutReceipt')}</span
										>
										<span class="font-mono text-heading tabular-nums"
											>{formatMoney(o.amountCents ?? 0, o.currency)}</span
										>
									</button>
								</li>
							{/each}
						</ul>
					{/if}
				{/if}
			</section>
			{#if !flow && (receiptState === 'missing' || !isBookingConfirmed(tx))}
				<div
					class="sticky -bottom-4 -mx-4 mt-4 -mb-4 flex items-center gap-3 border-t border-border bg-surface px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:hidden"
					data-testid="tx-next"
				>
					<span class="flex-1 text-xs text-faint">{t('zahlungen.detail.next')}</span>
					<button
						type="button"
						class={primary}
						onclick={() =>
							scrollToPart(receiptState === 'missing' ? 'tx-receipt-part' : 'tx-konto-part')}
						data-testid="tx-next-button"
						>{receiptState === 'missing'
							? t('zahlungen.detail.find.title')
							: t('zahlungen.detail.nextKonto')}</button
					>
				</div>
			{/if}
			<!-- One place for what a click is doing and what went wrong: at the
			     panel's foot, in view wherever the person has scrolled to. -->
			{#if error || busyLong}
				<div
					class="sticky -bottom-4 z-10 -mx-4 mt-4 -mb-4 flex items-start gap-3 border-t border-border bg-surface px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:-mx-6 sm:px-6"
					data-testid="tx-detail-status"
				>
					{#if error}
						<p class="flex-1 text-sm text-danger" role="alert" data-testid="tx-detail-error">
							{error}
						</p>
						<button
							type="button"
							class="text-sm text-faint underline hover:text-heading"
							onclick={() => (error = null)}
							data-testid="tx-detail-error-close">{t('zahlungen.detail.working.dismiss')}</button
						>
					{:else}
						<p class="flex-1 text-sm text-text" role="status" data-testid="tx-detail-busy">
							{t(
								app.matching
									? 'zahlungen.detail.working.savingWhileMatching'
									: 'zahlungen.detail.working.saving'
							)}
						</p>
					{/if}
				</div>
			{/if}
		{/if}
	</div>
</div>
