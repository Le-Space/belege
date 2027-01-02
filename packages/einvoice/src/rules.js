// SPDX-License-Identifier: AGPL-3.0-or-later
// What an e-invoice needs before it can be written, checked where it is made.
//
// The reference is the KoSIT validator (EN 16931 and XRechnung), which runs in
// CI (`scripts/kosit.sh`): it needs Java, so it cannot run in a browser. What
// it would reject for missing data is cheap to see here, though: the EN 16931
// core a seller and a buyer need, the German mandatory set (BR-DE-*), the two
// electronic addresses XRechnung 3.0 takes over from Peppol
// (PEPPOL-EN16931-R010/R020), and what EN 16931 cannot express at all (a
// crypto currency, a negative price). The rule id is named with each
// problem, so a rejection by KoSIT can be traced back to the field.
//
// The address stays the free text a printed invoice shows. XRechnung wants the
// post code, the city and the country on their own (BR-DE-3/4/8/9, BR-9/11),
// so those are kept beside it, and the check makes sure the two agree.
//
// From Le-Space/invoice src/core/xrechnung-rules.js at 8d4d6ab; the problems
// name the seller and the buyer (EN 16931's words) instead of the app's issuer
// and customer, and say their rule. Which format a customer wants stays there.

import { COUNTRY_CODES, CURRENCY_CODES } from './code-lists.js';
import { inEu } from './tax-modes.js';
import { computeTotals, toUnits } from './totals.js';

/** @param {unknown} code ISO 3166-1 alpha-2 as the EN 16931 code list has it (BR-CL-14). */
export function isCountryCode(code) {
	return COUNTRY_CODES.has(String(code ?? '').trim());
}

/** @param {unknown} code ISO 4217 as the EN 16931 code list has it (BR-CL-04). */
export function isCurrencyCode(code) {
	return CURRENCY_CODES.has(String(code ?? '').trim());
}

/** The e-mail pattern of the XRechnung Schematron (`XR-EMAIL-REGEX`). */
const EMAIL = /^[^@\s]+@([^@.\s]+\.)+[^@.\s]+$/;

/** @param {unknown} value */
export function isEmail(value) {
	return EMAIL.test(String(value ?? '').trim());
}

/**
 * Whether a payment link (`EInvoice.paymentLink`) is one a reader can follow:
 * an https URL without spaces and without a name or password in it. http only
 * for this computer itself, as in a test.
 *
 * @param {unknown} value
 */
export function isPaymentLink(value) {
	const text = typeof value === 'string' ? value.trim() : '';
	if (!text || /\s/.test(text)) return false;
	let url;
	try {
		url = new URL(text);
	} catch {
		return false;
	}
	const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
	if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return false;
	return !url.username && !url.password;
}

/**
 * Country names an address block commonly ends on, so that a block written
 * the way a letter is addressed still yields its post code line.
 */
const COUNTRY_NAMES = /** @type {Record<string, string>} */ ({
	deutschland: 'DE',
	germany: 'DE',
	österreich: 'AT',
	austria: 'AT',
	schweiz: 'CH',
	switzerland: 'CH',
	niederlande: 'NL',
	netherlands: 'NL',
	frankreich: 'FR',
	france: 'FR',
	belgien: 'BE',
	belgium: 'BE',
	luxemburg: 'LU',
	luxembourg: 'LU'
});

/**
 * The post code, the city and the remaining lines of an address block, as far
 * as they can be read from it: the last line of the form "12345 Musterstadt"
 * (four or five digits, as in Germany, Austria and Switzerland), optionally
 * followed by a country name. Empty strings where nothing fits; nothing is
 * guessed beyond this.
 *
 * @param {unknown} text
 * @returns {{ postcode: string, city: string, country: string, lines: string[] }}
 */
export function postalFromAddress(text) {
	const lines = String(text ?? '')
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean);
	let country = '';
	let end = lines.length;
	const named = COUNTRY_NAMES[String(lines[end - 1] ?? '').toLowerCase()];
	if (named) {
		country = named;
		end -= 1;
	}
	const match = /^(?:[A-Z]{1,2}-)?(\d{4,5})\s+(.+)$/.exec(lines[end - 1] ?? '');
	if (!match) return { postcode: '', city: '', country, lines: lines.slice(0, end) };
	return { postcode: match[1], city: match[2].trim(), country, lines: lines.slice(0, end - 1) };
}

/**
 * Whether the free-text address names this post code and city, so the page
 * and the XML of one invoice cannot say two different places.
 *
 * @param {unknown} address
 * @param {unknown} postcode
 * @param {unknown} city
 */
export function addressAgrees(address, postcode, city) {
	const squash = (/** @type {unknown} */ value) =>
		String(value ?? '')
			.replace(/\s+/g, ' ')
			.trim()
			.toLowerCase();
	const block = squash(address);
	return block.includes(squash(postcode)) && block.includes(squash(city));
}

/**
 * @typedef {object} Problem
 * @property {string} code what is missing or wrong, e.g. `sellerPhone`
 * @property {string} rule the EN 16931, XRechnung or Peppol rule it breaks, the
 *   paragraph of the UStG where the tax mode itself asks for it, or the field
 *   (BT-82) where no rule looks at what this package writes into it
 * @property {string} field where in the e-invoice, e.g. `seller.phone`
 * @property {number} [line] the line's index, for a line's problem
 */

/**
 * What an e-invoice would be rejected for, empty when nothing.
 *
 * `profile` is the rule set: `xrechnung` (the default) adds the German
 * mandatory set and the Peppol addresses to EN 16931. A Factur-X in the
 * EN 16931 profile needs only `en16931`; one XML that is offered as both
 * needs `xrechnung`.
 *
 * @param {import('./cii.js').EInvoice | null | undefined} invoice a finished one, or one still being filled in
 * @param {{ profile?: 'en16931' | 'xrechnung' }} [options]
 * @returns {Problem[]}
 */
export function einvoiceProblems(invoice, { profile = 'xrechnung' } = {}) {
	/** @type {Problem[]} */
	const problems = [];
	const text = (/** @type {unknown} */ value) => (typeof value === 'string' ? value.trim() : '');
	const add = (
		/** @type {string} */ code,
		/** @type {string} */ rule,
		/** @type {string} */ field
	) => problems.push({ code, rule, field });
	const xr = profile === 'xrechnung';
	const seller = invoice?.seller ?? {};
	const buyer = invoice?.buyer ?? null;
	const mode = invoice?.taxMode ?? 'standard';

	// The invoice currency is an ISO 4217 code. BTC, ETH, USDC and the other
	// assets have none, so an invoice in them has no e-invoice.
	if (!isCurrencyCode(invoice?.currency ?? 'EUR')) add('currency', 'BR-CL-04', 'currency');

	// The seller (BG-4), its contact (BG-6) and its address (BG-5).
	if (!text(seller.name)) add('sellerName', 'BR-6', 'seller.name');
	if (xr && !text(seller.contactName)) add('sellerContact', 'BR-DE-5', 'seller.contactName');
	// BR-DE-27 wants at least three digits in the phone number.
	if (xr && (text(seller.phone).match(/\d/g) ?? []).length < 3) {
		add('sellerPhone', 'BR-DE-6', 'seller.phone');
	}
	// BT-43 and BT-34: the same address serves both.
	if (xr && !isEmail(seller.email)) add('sellerEmail', 'BR-DE-7', 'seller.email');
	if (xr && !text(seller.postcode)) add('sellerPostcode', 'BR-DE-4', 'seller.postcode');
	if (xr && !text(seller.city)) add('sellerCity', 'BR-DE-3', 'seller.city');
	if (!isCountryCode(seller.country)) add('sellerCountry', 'BR-9', 'seller.country');
	if (
		text(seller.postcode) &&
		text(seller.city) &&
		!addressAgrees(seller.address, seller.postcode, seller.city)
	) {
		add('sellerAddressMismatch', 'BR-DE-4', 'seller.address');
	}
	// A VAT id or a tax number, whatever the tax mode.
	if (!text(seller.vatId) && !text(seller.taxNumber))
		add('sellerTaxId', 'BR-DE-16', 'seller.vatId');
	// Reverse charge, an intra-Community supply and an export name the
	// seller's VAT id; a tax number is not enough.
	const sellerVatRule = {
		'reverse-charge': 'BR-AE-02',
		'intra-eu-supply': 'BR-IC-02',
		export: 'BR-G-02'
	}[/** @type {string} */ (mode)];
	if (sellerVatRule && !text(seller.vatId)) add('sellerVatId', sellerVatRule, 'seller.vatId');
	// BR-O-02 keeps every VAT id out of an invoice not subject to VAT, and
	// BR-CO-26 still wants the seller identified: by its register number.
	if (mode === 'not-taxable' && !text(seller.register?.number)) {
		add('sellerRegister', 'BR-CO-26', 'seller.register.number');
	}
	// The payment instructions carry the IBAN (BR-DE-1 with BR-DE-23). A
	// credit note pays nothing in, and an invoice already paid asks for no
	// transfer either.
	if (xr && !invoice?.creditNoteFor && !invoice?.paid && !text(seller.bank?.iban)) {
		add('iban', 'BR-DE-23', 'seller.bank.iban');
	}
	// KoSIT takes any text there; a link nobody can follow helps nobody.
	if (
		!invoice?.creditNoteFor &&
		!invoice?.paid &&
		String(invoice?.paymentLink ?? '').trim() &&
		!isPaymentLink(invoice?.paymentLink)
	) {
		add('paymentLink', 'BT-82', 'paymentLink');
	}

	// The buyer (BG-7) and its address (BG-8). Without a buyer there is no
	// e-invoice: a small-amount invoice (§ 33 UStDV) needs none and may name
	// none, but EN 16931 needs the buyer's name.
	if (!buyer || !text(buyer.name)) add('buyerName', 'BR-7', 'buyer.name');
	if (buyer) {
		if (xr && !text(buyer.buyerReference))
			add('buyerReference', 'BR-DE-15', 'buyer.buyerReference');
		if (xr && !isEmail(buyer.email)) add('buyerEmail', 'PEPPOL-EN16931-R010', 'buyer.email');
		if (xr && !text(buyer.postcode)) add('buyerPostcode', 'BR-DE-9', 'buyer.postcode');
		if (xr && !text(buyer.city)) add('buyerCity', 'BR-DE-8', 'buyer.city');
		if (!isCountryCode(buyer.country)) add('buyerCountry', 'BR-11', 'buyer.country');
		if (
			text(buyer.postcode) &&
			text(buyer.city) &&
			!addressAgrees(buyer.address, buyer.postcode, buyer.city)
		) {
			add('buyerAddressMismatch', 'BR-DE-9', 'buyer.address');
		}
		// Reverse charge and an intra-Community supply name the buyer's VAT id
		// (§ 14a Abs. 1 and 3 UStG).
		const buyerVatRule = { 'reverse-charge': 'BR-AE-02', 'intra-eu-supply': 'BR-IC-02' }[
			/** @type {string} */ (mode)
		];
		if (buyerVatRule && !text(buyer.vatId)) add('buyerVatId', buyerVatRule, 'buyer.vatId');
		// An intra-Community supply goes to another member state.
		const country = text(buyer.country).toUpperCase();
		if (
			mode === 'intra-eu-supply' &&
			(!inEu(country, 'goods') || country === text(seller.country).toUpperCase())
		) {
			add('buyerCountryEu', '§ 6a UStG', 'buyer.country');
		}
		// Not taxable here, an export: a buyer outside the EU.
		if (
			(mode === 'not-taxable' || mode === 'export') &&
			isCountryCode(country) &&
			inEu(country, mode === 'export' ? 'goods' : 'services')
		) {
			add(
				'buyerCountryOutsideEu',
				mode === 'export' ? '§ 6 UStG' : '§ 3a Abs. 2 UStG',
				'buyer.country'
			);
		}
	}
	if (mode === 'exempt' && !text(invoice?.taxExemption)) {
		add('taxExemption', 'BR-E-10', 'taxExemption');
	}

	// An item's net price is never negative; a discount is a line with a
	// negative quantity instead.
	(Array.isArray(invoice?.lines) ? invoice.lines : []).forEach((line, index) => {
		const price = toUnits(line?.unitPrice);
		if (price !== null && price < 0n) {
			problems.push({ code: 'negativePrice', rule: 'BR-27', field: 'unitPrice', line: index });
		}
	});

	return problems;
}

/** A small-amount invoice is one of at most 250 euros gross (§ 33 UStDV). */
export const SMALL_AMOUNT_LIMIT_EURO_CENTS = 25_000n;

/**
 * Whether an invoice is a small-amount invoice (Kleinbetragsrechnung,
 * § 33 UStDV): at most 250 euros gross. It may leave the buyer out, and it is
 * exempt from the e-invoice obligation (§ 27 Abs. 38 UStG); whether the tax
 * treatment around it holds is for a tax adviser, not for this function.
 *
 * An invoice in euros is added up here; one in another currency needs its
 * gross in euro cents handed in.
 *
 * @param {Pick<import('./cii.js').EInvoice, 'lines' | 'taxMode' | 'currency' | 'decimals'>} invoice
 * @param {{ grossInEuroCents?: string | bigint }} [options]
 */
export function isSmallAmount(invoice, { grossInEuroCents } = {}) {
	let cents = grossInEuroCents === undefined ? null : toUnits(grossInEuroCents);
	if (cents === null) {
		if ((invoice.currency ?? 'EUR') !== 'EUR' || (invoice.decimals ?? 2) !== 2) {
			throw new Error('The gross in euro cents is needed for an invoice in another currency.');
		}
		cents = BigInt(computeTotals(invoice.lines ?? [], invoice.taxMode ?? 'standard').gross);
	}
	return cents >= 0n && cents <= SMALL_AMOUNT_LIMIT_EURO_CENTS;
}
