// The invoice's own currency, from the lines that label its total. Pure.
//
// The model reads a receipt's currency, and mostly gets it right. An invoice
// in one currency that notes a conversion into another below its total
// ("Total USD …", then in small print "Total EUR …") can lead it astray: it
// takes the dollar figure with the euro's code, and the invoice is reckoned
// in euros it never named (instalments.js). This holds the model's answer
// against the text: a total labelled with a currency ("Total USD", "Gesamt
// USD", "Amount due (USD)", "$ 1,234.56") sets that currency, and a second
// total in another currency further down is a conversion, kept apart as
// `converted` – it never overrides the invoice's currency.
//
// Only where the model's amount is one of the labelled totals: an amount the
// text does not show as a total is left as the model read it.

/** Currency codes a total is labelled with. */
const CODES = new Set(
	'USD EUR GBP CHF CAD AUD NZD JPY CNY HKD SGD SEK NOK DKK ISK PLN CZK HUF RON BGN TRY RUB UAH KZT GEL AMD AED SAR ILS INR ZAR BRL MXN'.split(
		' '
	)
);

/** Symbols, longest first: `US$` before `$`. */
const SYMBOLS = /** @type {[RegExp, string][]} */ ([
	[/US\$/, 'USD'],
	[/C(?:A)?\$/, 'CAD'],
	[/A(?:U)?\$/, 'AUD'],
	[/€/, 'EUR'],
	[/£/, 'GBP'],
	[/\$/, 'USD']
]);

/** Words a total's label uses; "Subtotal", "Zwischensumme" do not match. */
const LABEL =
	/(?:^|[^\p{L}])(grand\s+total|total(?:\s+amount)?|amount\s+due|balance\s+due|invoice\s+total|gesamt(?:betrag|summe)?|rechnungs(?:betrag|summe)|endbetrag|zu\s+zahlen|summe|bruttobetrag|итого|всего)(?![\p{L}])/iu;

/** A line that totals a part, not the whole: net, VAT alone. */
const PART =
	/(?:^|[^\p{L}])(net|netto|excl\.?|exkl\.?|zzgl\.?|vat|mwst|ust|tax|steuer)(?![\p{L}])/iu;
/** …unless it says the VAT is in it. */
const WHOLE = /(?:^|[^\p{L}])(incl\.?|inkl\.?|including|brutto|gross)(?![\p{L}])/iu;

/** An amount, not a piece of a longer number (a rate's `1.1111`). */
const AMOUNT = /(?<![\d.,])-?(?:\d{1,3}(?:[.,\s\u00a0'’]\d{3})+|\d+)(?:[.,]\d{1,2})?(?!\d|[.,]\d)/g;

/**
 * `1,234.56`, `1.234,56`, `1 234,56`, `1234` → cents; null when it is none.
 * A separator before the last one or two digits is the decimal one.
 *
 * @param {string} s
 */
export function amountCents(s) {
	const raw = s.trim();
	const negative = raw.startsWith('-');
	const digits = raw.replace(/^-/, '');
	const dec = /[.,](\d{1,2})$/.exec(digits);
	const whole = (dec ? digits.slice(0, dec.index) : digits).replace(/[.,\s\u00a0'’]/g, '');
	if (!/^\d+$/.test(whole)) return null;
	const cents = Number(whole) * 100 + (dec ? Number(dec[1].padEnd(2, '0')) : 0);
	return Number.isSafeInteger(cents) ? (negative ? -cents : cents) : null;
}

/** The currency a line names: an ISO code, else a symbol; null for none or two. @param {string} line */
function currencyOfLine(line) {
	const codes = new Set(
		[...line.matchAll(/(?:^|[^A-Za-z])([A-Z]{3})(?![A-Za-z])/g)]
			.map((m) => m[1])
			.filter((c) => CODES.has(c))
	);
	if (codes.size === 1) return [...codes][0];
	if (codes.size > 1) return null;
	for (const [re, code] of SYMBOLS) if (re.test(line)) return code;
	return null;
}

/**
 * The totals the text labels with a currency, in reading order:
 * `{ currency, cents }`, cents without sign. A label and a currency whose
 * amount stands alone on the next line count too.
 *
 * @param {string} text
 * @returns {{ currency: string, cents: number }[]}
 */
export function labelledTotals(text) {
	const lines = String(text ?? '')
		.split(/\r?\n/)
		.map((l) => l.trim());
	/** @type {{ currency: string, cents: number }[]} */
	const out = [];
	lines.forEach((line, i) => {
		if (!LABEL.test(line) || (PART.test(line) && !WHOLE.test(line))) return;
		const currency = currencyOfLine(line);
		if (!currency) return;
		// A percentage, and what stands in brackets (a rate, "(2 items)"), is no total.
		const plain = line.replace(/\([^)]*\)/g, ' ').replace(/\d+(?:[.,]\d+)?\s*%/g, ' ');
		let amounts = [...plain.matchAll(AMOUNT)].map((m) => m[0]);
		if (!amounts.length) {
			const next = lines.slice(i + 1).find(Boolean) ?? '';
			const only = /^[^\d-]{0,4}(-?[\d.,\s\u00a0'’]+?)[^\d]{0,4}$/.exec(next);
			if (only) amounts = [only[1]];
		}
		const last = amounts.at(-1);
		const cents = last === undefined ? null : amountCents(last);
		if (cents !== null && cents !== 0) out.push({ currency, cents: Math.abs(cents) });
	});
	return out;
}

/** @param {unknown} v */
const isCode = (v) => typeof v === 'string' && /^[A-Z]{3}$/.test(v);
const toCents = (/** @type {number} */ n) => Math.round(n * 100);

/**
 * The model's `converted` (`{ currency, gross }`) as kept: `{ currency, amountCents }`,
 * or null.
 *
 * @param {any} c
 */
function convertedOf(c) {
	if (!c || typeof c !== 'object' || !isCode(c.currency)) return null;
	if (typeof c.amountCents === 'number' && Number.isSafeInteger(c.amountCents)) {
		return { currency: c.currency, amountCents: c.amountCents };
	}
	if (typeof c.gross === 'number' && Number.isFinite(c.gross)) {
		return { currency: c.currency, amountCents: toCents(c.gross) };
	}
	return null;
}

/** The currency check a receipt had (`currencyChecked`, currency-recheck.js); raised when it learns more. */
export const CURRENCY_CHECK = 1;

/**
 * The model's extraction held against the receipt's text: the currency its
 * total is labelled with, and a conversion into another currency kept as
 * `converted`. Returns a new object; `currencyFixed: { from }` when the
 * currency was changed, so the receipt can say so.
 *
 * @param {Record<string, any> | null | undefined} x the model's extraction
 * @param {string} text the text it was read from
 * @returns {Record<string, any> | null | undefined}
 */
export function checkCurrency(x, text) {
	if (!x || typeof x !== 'object') return x;
	const out = { ...x };
	const fromModel = convertedOf(x.converted);
	if (fromModel) out.converted = fromModel;
	else delete out.converted;
	if (typeof x.gross !== 'number' || !Number.isFinite(x.gross) || x.gross === 0) return out;
	const totals = labelledTotals(text);
	if (!totals.length) return out;
	const sign = x.gross < 0 ? -1 : 1;
	const gross = Math.abs(toCents(x.gross));
	// The invoice's currency: its first labelled total's; a conversion is noted below it.
	const primary = totals[0].currency;
	const ofPrimary = totals.filter((t) => t.currency === primary);
	const largest = (/** @type {{ currency: string, cents: number }[]} */ list) =>
		list.reduce((a, b) => (b.cents > a.cents ? b : a));
	const others = totals.filter((t) => t.currency !== primary);
	const conversion = others.length ? largest(others) : null;

	if (ofPrimary.some((t) => t.cents === gross)) {
		// The model's amount is the invoice's total: its currency is the label's.
		if (x.currency !== primary)
			out.currencyFixed = { from: isCode(x.currency) ? x.currency : null };
		out.currency = primary;
		if (!out.converted && conversion) {
			out.converted = { currency: conversion.currency, amountCents: sign * conversion.cents };
		}
		return out;
	}
	const took = others.find((t) => t.cents === gross);
	if (took) {
		// The model read the conversion below as the total: the invoice's own goes first.
		const total = largest(ofPrimary);
		const ratio = total.cents / gross;
		const scale = (/** @type {unknown} */ n) =>
			typeof n === 'number' && Number.isFinite(n) ? Math.round(n * ratio * 100) / 100 : n;
		out.currencyFixed = { from: isCode(x.currency) ? x.currency : null };
		out.converted = { currency: took.currency, amountCents: sign * gross };
		out.currency = primary;
		out.gross = (sign * total.cents) / 100;
		if (typeof x.net === 'number') out.net = scale(x.net);
		if (Array.isArray(x.vat)) {
			out.vat = x.vat.map((/** @type {any} */ v) => ({ ...v, amount: scale(v?.amount) }));
		}
		if (Array.isArray(x.line_items)) {
			out.line_items = x.line_items.map((/** @type {any} */ i) => ({
				...i,
				amount: scale(i?.amount)
			}));
		}
		return out;
	}
	// Not a labelled total: as the model read it; a conversion in another currency kept.
	if (!out.converted && conversion && x.currency === primary) {
		out.converted = { currency: conversion.currency, amountCents: sign * conversion.cents };
	}
	return out;
}
