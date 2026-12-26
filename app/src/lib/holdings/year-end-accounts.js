// The accounts of the lines Belege writes for the annual accounts (#1230), in
// one place – Einstellungen → Buchhaltung (DATEV), stored under the DATEV
// settings' `yearEndAccounts` – and under one rule: a kind of line is written
// only once its two accounts have been saved there. Three kinds:
//
//   realised   the realised gain or loss of a crypto disposal (#1224)
//   valuation  the write-down and write-up of crypto at the balance-sheet date (#1221)
//   fx         the exchange difference of a bank account in another currency (#1222)
//
// Each field is prefilled with a proposal – the account of that name in the
// person's imported chart, else SKR 03 or SKR 04, whichever the chart is –
// and shown as a proposal until saved. An account that was never saved is
// never booked to: the export and the Bestände page say which lines are held
// back and link to the settings.
//
// What the books set before moves unchanged and counts as saved: the realised
// accounts of the DATEV settings (`cryptoGainAccount`, `cryptoLossAccount`),
// the write-down accounts of the holdings settings (`datevAccounts`), their
// exchange-difference accounts (`fx.gainAccount`, `fx.lossAccount`) – each
// kind whose two accounts were both set. Once `yearEndAccounts` is stored it
// alone counts; the old values are left where they were and no longer read.
//
// None of the proposals is "the right one": the tax adviser decides. Pure.

/** @typedef {'realised' | 'valuation' | 'fx'} YearEndKind */
/** @typedef {{ gain: string, loss: string }} GainLoss */
/** @typedef {{ writeDown: string, writeUp: string }} DownUp */

/**
 * @typedef {object} YearEndAccounts what is stored: a kind saved once, or null
 * @property {GainLoss | null} realised
 * @property {DownUp | null} valuation
 * @property {GainLoss | null} fx
 */

/**
 * @typedef {object} YearEndDraft the six fields as the settings page shows them
 * @property {GainLoss} realised
 * @property {DownUp} valuation
 * @property {GainLoss} fx
 */

/** @type {readonly YearEndKind[]} */
export const YEAR_END_KINDS = Object.freeze(['realised', 'valuation', 'fx']);

/** The two fields of each kind. */
export const YEAR_END_FIELDS = Object.freeze({
	realised: Object.freeze(['gain', 'loss']),
	valuation: Object.freeze(['writeDown', 'writeUp']),
	fx: Object.freeze(['gain', 'loss'])
});

/**
 * The proposals by chart, to be confirmed with the tax adviser. Names as in
 * DATEV's Kontenrahmen for 2026 (SKR 03 Art.-Nr. 11174, SKR 04 Art.-Nr. 11175):
 *   realised: a crypto asset is no currency, its disposal the realisation of an asset
 *     (#1237) – SKR 03 2725 "Erträge aus dem Abgang von Gegenständen des Umlaufvermögens
 *     (außer Vorräte)", 2325 "Verluste aus dem Abgang von Gegenständen des
 *     Umlaufvermögens (außer Vorräte)"; SKR 04 4905 and 6905 of the same names
 *   valuation: SKR 03 4880 "Abschreibungen auf sonstige Vermögensgegenstände des
 *     Umlaufvermögens (soweit unüblich hoch)", 2715 "Erträge aus Zuschreibungen des
 *     Umlaufvermögens (außer Vorräte)"; SKR 04 6270 and 4915 of the same names.
 *     Whether a write-down is "unüblich hoch" (4880 / 6270) or of "übliche Höhe"
 *     (4886 / 6910) is the tax adviser's call
 *   fx: SKR 03 2660 "Erträge aus der Währungsumrechnung", 2150 "Aufwendungen aus der
 *     Währungsumrechnung"; SKR 04 4840 and 6880 of the same names – the accounts of
 *     § 256a HGB, shown apart (§ 277 Abs. 5 Satz 2 HGB)
 */
export const YEAR_END_PROPOSALS = Object.freeze({
	skr03: Object.freeze({
		realised: Object.freeze({ gain: '2725', loss: '2325' }),
		valuation: Object.freeze({ writeDown: '4880', writeUp: '2715' }),
		fx: Object.freeze({ gain: '2660', loss: '2150' })
	}),
	skr04: Object.freeze({
		realised: Object.freeze({ gain: '4905', loss: '6905' }),
		valuation: Object.freeze({ writeDown: '6270', writeUp: '4915' }),
		fx: Object.freeze({ gain: '4840', loss: '6880' })
	})
});

/**
 * What was proposed before #1237 and is no longer: the realised result on the
 * currency-translation accounts, and SKR 04 6280 – "Forderungsverluste (soweit
 * unüblich hoch)" – for the write-down. Books that saved one of these keep it;
 * the settings page says the proposal changed (`changedProposals`).
 */
export const FORMER_PROPOSALS = Object.freeze({
	skr03: Object.freeze({
		realised: Object.freeze({ gain: '2660', loss: '2150' })
	}),
	skr04: Object.freeze({
		realised: Object.freeze({ gain: '4840', loss: '6880' }),
		valuation: Object.freeze({ writeDown: '6280' })
	})
});

/** @typedef {{ accounts?: { number: string, name: string }[] } | null | undefined} Chart */

/** An account number, or '' for none or a bad one. @param {unknown} v */
export function accountOrEmpty(v) {
	const s = String(v ?? '').trim();
	return /^\d{4,8}$/.test(s) ? s : '';
}

/**
 * Which standard chart the books' imported chart is: SKR 04 when its
 * Geldtransit account is 1460 or its bank account 1800, else SKR 03 (also
 * for books without an imported chart).
 *
 * @param {Chart} chart
 * @returns {'skr03' | 'skr04'}
 */
export function chartSystem(chart) {
	const accounts = chart?.accounts ?? [];
	const transit = accounts.find((a) => /geldtransit/i.test(a.name));
	if (transit) return transit.number === '1460' ? 'skr04' : 'skr03';
	const bank = accounts.find((a) => /^bank$/i.test(a.name.trim()));
	return bank?.number === '1800' ? 'skr04' : 'skr03';
}

/**
 * The accounts the imported chart names for each field, '' where it names none.
 *
 * @param {Chart} chart
 * @returns {YearEndDraft}
 */
export function chartNamedAccounts(chart) {
	const accounts = chart?.accounts ?? [];
	const find = (/** @type {(name: string) => boolean} */ test) =>
		accounts.find((a) => test(a.name))?.number ?? '';
	const fx = (/** @type {string} */ n) => /kursdifferenz|w.hrungsumrechnung/i.test(n);
	// "außer Vorräte und Wertpapiere" is the general one; one *on* receivables, stock or securities is not.
	const other = (/** @type {string} */ n) =>
		/forderung|vorr.te|wertpapier/i.test(n) && !/au(\u00df|ss)er/i.test(n);
	// The general account, not its variants for § 3 Nr. 40 EStG / § 8b KStG or a tax-only value.
	const special = (/** @type {string} */ n) => /§|steuerrechtlich/i.test(n);
	// The disposal of current assets other than stock: where a crypto disposal's result goes (#1237).
	const disposal = (/** @type {string} */ n) =>
		/abgang/i.test(n) && /umlaufverm/i.test(n) && !special(n);
	const gain = find((n) => fx(n) && /ertr.g/i.test(n) && !special(n));
	const loss = find((n) => fx(n) && /aufwend/i.test(n) && !special(n));
	return {
		realised: {
			gain: find((n) => disposal(n) && /ertr.g/i.test(n)),
			loss: find((n) => disposal(n) && /verlust/i.test(n))
		},
		valuation: {
			writeDown: find(
				(n) => /abschreibung/i.test(n) && /umlaufverm/i.test(n) && !other(n) && !special(n)
			),
			writeUp: find((n) => /zuschreibung/i.test(n) && /umlaufverm/i.test(n) && !special(n))
		},
		fx: { gain, loss }
	};
}

/**
 * The proposal for every field: the chart's account of that name, else the
 * standard chart's (chartSystem).
 *
 * @param {Chart} chart
 * @returns {YearEndDraft}
 */
export function proposedYearEndAccounts(chart) {
	const named = chartNamedAccounts(chart);
	const standard = YEAR_END_PROPOSALS[chartSystem(chart)];
	/** @type {any} */
	const out = {};
	for (const kind of YEAR_END_KINDS) {
		out[kind] = {};
		for (const f of YEAR_END_FIELDS[kind])
			out[kind][f] = /** @type {any} */ (named)[kind][f] || /** @type {any} */ (standard)[kind][f];
	}
	return out;
}

/**
 * One kind, both accounts valid, or null.
 *
 * @param {unknown} v
 * @param {readonly string[]} fields
 */
function kindOf(v, fields) {
	if (!v || typeof v !== 'object') return null;
	/** @type {Record<string, string>} */
	const out = {};
	for (const f of fields) {
		out[f] = accountOrEmpty(/** @type {any} */ (v)[f]);
		if (!out[f]) return null;
	}
	return out;
}

/**
 * The stored value, cleaned: null when nothing was ever saved here.
 *
 * @param {unknown} value
 * @returns {YearEndAccounts | null}
 */
export function cleanYearEndAccounts(value) {
	if (!value || typeof value !== 'object') return null;
	const v = /** @type {any} */ (value);
	return {
		realised: /** @type {GainLoss | null} */ (kindOf(v.realised, YEAR_END_FIELDS.realised)),
		valuation: /** @type {DownUp | null} */ (kindOf(v.valuation, YEAR_END_FIELDS.valuation)),
		fx: /** @type {GainLoss | null} */ (kindOf(v.fx, YEAR_END_FIELDS.fx))
	};
}

/**
 * The accounts the books set before #1230, where they were set: each kind
 * whose two accounts were both set (a single one, from #1224's silent
 * fallback, is not a kind saved), and every single account, for the fields.
 *
 * @param {unknown} datev the stored DATEV settings, raw
 * @param {unknown} holdings the stored holdings settings, raw
 */
export function legacyYearEndAccounts(datev, holdings) {
	const d = /** @type {any} */ (datev) ?? {};
	const h = /** @type {any} */ (holdings) ?? {};
	/** @type {YearEndDraft} */
	const fields = {
		realised: {
			gain: accountOrEmpty(d.cryptoGainAccount),
			loss: accountOrEmpty(d.cryptoLossAccount)
		},
		valuation: {
			writeDown: accountOrEmpty(h.datevAccounts?.writeDown),
			writeUp: accountOrEmpty(h.datevAccounts?.writeUp)
		},
		fx: { gain: accountOrEmpty(h.fx?.gainAccount), loss: accountOrEmpty(h.fx?.lossAccount) }
	};
	/** @type {YearEndAccounts} */
	const saved = {
		realised: /** @type {GainLoss | null} */ (kindOf(fields.realised, YEAR_END_FIELDS.realised)),
		valuation: /** @type {DownUp | null} */ (kindOf(fields.valuation, YEAR_END_FIELDS.valuation)),
		fx: /** @type {GainLoss | null} */ (kindOf(fields.fx, YEAR_END_FIELDS.fx))
	};
	return { saved, fields };
}

/**
 * @typedef {object} YearEndState
 * @property {YearEndAccounts} saved the kinds that may be booked, with their accounts
 * @property {YearEndDraft} draft the six fields: saved or set before, else the proposal
 * @property {YearEndDraft} proposal
 * @property {Record<YearEndKind, Record<string, boolean>>} proposed which fields show a
 *   proposal, not an account saved or set before
 * @property {'saved' | 'migrated' | 'none'} source where `saved` comes from
 */

/**
 * The accounts of the three kinds: what was saved (or moved from before), and
 * what the settings page shows.
 *
 * @param {unknown} datev the stored DATEV settings, raw or cleaned
 * @param {unknown} [holdings] the stored holdings settings, raw
 * @param {Chart} [chart]
 * @returns {YearEndState}
 */
export function yearEndAccounts(datev, holdings = null, chart = null) {
	const proposal = proposedYearEndAccounts(chart);
	const stored = cleanYearEndAccounts(/** @type {any} */ (datev)?.yearEndAccounts);
	const legacy = legacyYearEndAccounts(datev, holdings);
	const saved = stored ?? legacy.saved;
	const source = stored
		? 'saved'
		: YEAR_END_KINDS.some((k) => legacy.saved[k])
			? 'migrated'
			: 'none';
	/** @type {any} */
	const draft = {};
	/** @type {any} */
	const proposed = {};
	for (const kind of YEAR_END_KINDS) {
		draft[kind] = {};
		proposed[kind] = {};
		for (const f of YEAR_END_FIELDS[kind]) {
			// Before anything is stored here, a single account set before still shows.
			const own =
				/** @type {any} */ (saved[kind])?.[f] ||
				(stored ? '' : /** @type {any} */ (legacy.fields)[kind][f]);
			draft[kind][f] = own || /** @type {any} */ (proposal)[kind][f];
			proposed[kind][f] = !own;
		}
	}
	return { saved, draft, proposal, proposed, source };
}

/**
 * What the settings page stores: each kind from the fields when `confirm`
 * names it or it was saved before, and both its fields are accounts; else
 * what was saved before stays (null for a kind never saved). A kind saved
 * before whose field was emptied is held back again.
 *
 * @param {YearEndDraft} draft
 * @param {YearEndAccounts} saved
 * @param {readonly YearEndKind[]} confirm the kinds the person confirms now
 * @returns {YearEndAccounts}
 */
export function yearEndToStore(draft, saved, confirm) {
	/** @type {any} */
	const out = {};
	for (const kind of YEAR_END_KINDS) {
		const take = confirm.includes(kind) || saved[kind] !== null;
		out[kind] = take ? kindOf(draft[kind], YEAR_END_FIELDS[kind]) : null;
	}
	return out;
}

/** The kinds not yet saved. @param {YearEndAccounts} saved @returns {YearEndKind[]} */
export function heldBackKinds(saved) {
	return YEAR_END_KINDS.filter((k) => !saved[k]);
}

/**
 * @typedef {object} ChangedProposal
 * @property {YearEndKind} kind
 * @property {string} field
 * @property {string} account what is saved: once the proposal
 * @property {string} proposal what is proposed now
 */

/**
 * The saved accounts that were once Belege's proposal and no longer are
 * (#1237): the books keep them – nothing saved is changed silently – and the
 * settings page says what is proposed now, for the person and the tax adviser
 * to decide. Empty once the account is changed, or where it never was the
 * proposal.
 *
 * @param {YearEndAccounts} saved
 * @param {Chart} [chart]
 * @returns {ChangedProposal[]}
 */
export function changedProposals(saved, chart = null) {
	const former = /** @type {any} */ (FORMER_PROPOSALS)[chartSystem(chart)];
	const proposal = /** @type {any} */ (proposedYearEndAccounts(chart));
	/** @type {ChangedProposal[]} */
	const out = [];
	for (const kind of YEAR_END_KINDS) {
		for (const field of YEAR_END_FIELDS[kind]) {
			const account = /** @type {any} */ (saved[kind])?.[field];
			if (!account || account !== former[kind]?.[field]) continue;
			if (proposal[kind][field] === account) continue;
			out.push({ kind, field, account, proposal: proposal[kind][field] });
		}
	}
	return out;
}
