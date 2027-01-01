// What Zahlungen shows – the receipt filter, the account, the month and the
// search – kept while the app is open, so a visit to another tab does not
// start over. In memory only, never in browser storage: it belongs to the open
// books, and the next unlock or other books start again from the default
// ("Nur ohne Beleg"). The year has its own choice (year/year.svelte.js).
//
// A link that says what to show (`?tx=` from Home and the other pages,
// `?fluss=` from Home's sums) wins: it starts from the default as before.

/** @typedef {'ohne' | 'alle' | 'konto' | 'geaendert' | 'eingaenge' | 'kursherkunft' | 'fake'} ReceiptFilter */
/** @typedef {{ receiptFilter: ReceiptFilter, accountId: string, chosenMonth: string | null, query: string }} PaymentsView */

const FILTERS = /** @type {const} */ ([
	'ohne',
	'alle',
	'konto',
	'geaendert',
	'eingaenge',
	'kursherkunft',
	'fake'
]);
/** URL parameters that set what Zahlungen shows. */
export const VIEW_PARAMS = /** @type {const} */ (['tx', 'fluss']);

/** @returns {PaymentsView} */
export const defaultView = () => ({
	receiptFilter: 'ohne',
	accountId: '',
	chosenMonth: null,
	query: ''
});

/**
 * The books the view was kept for, held weakly: a locked session is not kept
 * alive by it, and every unlock opens a new store.
 *
 * @type {{ owner: WeakRef<object>, view: PaymentsView } | null}
 */
let kept = null;

/** @param {unknown} v @returns {PaymentsView} */
function clean(v) {
	const r = /** @type {Record<string, unknown>} */ (v ?? {});
	const d = defaultView();
	return {
		receiptFilter: FILTERS.includes(/** @type {any} */ (r.receiptFilter))
			? /** @type {ReceiptFilter} */ (r.receiptFilter)
			: d.receiptFilter,
		accountId: typeof r.accountId === 'string' ? r.accountId : d.accountId,
		chosenMonth:
			typeof r.chosenMonth === 'string' && /^\d{4}-\d{2}$/.test(r.chosenMonth)
				? r.chosenMonth
				: d.chosenMonth,
		query: typeof r.query === 'string' ? r.query : d.query
	};
}

/**
 * What the page starts with: the kept view of these books, else the default.
 * A link that sets what to show starts from the default.
 *
 * @param {object | null} owner the open books (session store), null when locked
 * @param {URLSearchParams} [params] the page's URL parameters
 * @returns {PaymentsView}
 */
export function startView(owner, params) {
	if (params && VIEW_PARAMS.some((p) => params.has(p))) return defaultView();
	if (!owner || !kept || kept.owner.deref() !== owner) return defaultView();
	return { ...kept.view };
}

/**
 * Keep the view for these books; without books, forget it.
 *
 * @param {object | null} owner
 * @param {Partial<PaymentsView>} view
 */
export function keepView(owner, view) {
	if (!owner) {
		kept = null;
		return;
	}
	kept = { owner: new WeakRef(owner), view: clean(view) };
}

/** Forget what was kept (tests). */
export function forgetView() {
	kept = null;
}
