// SPDX-License-Identifier: AGPL-3.0-or-later
// An invoice as UN/CEFACT CII (D16B): the XML of an XRechnung 3.0 and of a
// ZUGFeRD / Factur-X in the EN 16931 profile. One XML, two guidelines (BT-24):
// an XRechnung is EN 16931 with more rules, so what passes it passes both.
//
// Its figures come from `computeTotals`, which a printed page of the same
// invoice uses too: the XML and the page cannot add up differently. What it
// needs beyond the page is checked by `einvoiceProblems` (rules.js), and
// `ciiXml` refuses an invoice that would still fail it. KoSIT's validator
// checks the result in CI (`scripts/kosit.sh`, the samples from
// `scripts/samples.js`).
//
// A credit note (type code 381) names the invoice it cancels (BT-25); its
// lines come with the quantities of the invoice it reverses, positive. It
// pays nothing in, so its payment means is "not defined" rather than the
// seller's account.
//
// A link the invoice can also be paid at goes into the payment means' text
// (BT-82), beside the account. EN 16931 has no field of its own for one, and a
// second payment means with the code for an online payment (68) is refused:
// all of them must have one code (CII-SR-467).
//
// Element order follows the CII schema, which is a sequence: an element out
// of order is a schema error, not a style question.
//
// From Le-Space/invoice src/core/xrechnung.js at 8d4d6ab; the invoice is now
// handed in as an e-invoice (EInvoice below) rather than read from the app's
// record.

import { exemptionFor } from './tax-modes.js';
import { einvoiceProblems, postalFromAddress } from './rules.js';
import { computeTotals } from './totals.js';

/** BT-24: the specification an XRechnung 3.0 declares. */
export const XRECHNUNG_GUIDELINE =
	'urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0';
/** BT-24 of the EN 16931 profile. */
export const EN16931_GUIDELINE = 'urn:cen.eu:en16931:2017';
/** BT-23: the business process, which PEPPOL-EN16931-R001 requires. */
export const BUSINESS_PROCESS = 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0';

/** The currency German VAT is owed in, whatever the invoice is written in. */
export const VAT_CURRENCY = 'EUR';

/**
 * @typedef {object} Party
 * @property {string} name
 * @property {string} [address] the free-text block a printed invoice shows
 * @property {string} [postcode]
 * @property {string} [city]
 * @property {string} [country] ISO 3166-1 alpha-2
 * @property {string} [vatId]
 * @property {string} [email]
 *
 * @typedef {Party & {
 *   contactName?: string,
 *   phone?: string,
 *   taxNumber?: string,
 *   register?: { number?: string },
 *   bank?: { iban?: string, bic?: string }
 * }} Seller
 *
 * @typedef {Party & {
 *   number?: string,
 *   buyerReference?: string
 * }} Buyer the buyer; `number` is the seller's id for it (BT-46), `buyerReference` BT-10 (a Leitweg-ID for a public body)
 *
 * @typedef {object} Line
 * @property {string} description BT-153
 * @property {string} [subtitle] first line of BT-154
 * @property {string[]} [details] further lines of BT-154
 * @property {number} quantity up to four decimals
 * @property {string} [unit] as typed; `unitCode` turns it into UN/ECE Rec 20
 * @property {string | number | bigint} unitPrice net, in the smallest unit of the currency
 * @property {number} [vatRate] percent, for the `standard` tax mode
 *
 * @typedef {object} EInvoice
 * @property {string} number BT-1
 * @property {string} issueDate BT-2, YYYY-MM-DD
 * @property {string} deliveryDate BT-72, YYYY-MM-DD
 * @property {string} [currency] ISO 4217, EUR when not given
 * @property {number} [decimals] of the amounts, 2 when not given
 * @property {import('./tax-modes.js').TaxMode} [taxMode] `standard` when not given
 * @property {string} [taxExemption] the paragraph, for `exempt`
 * @property {string} [note] BT-22, one note at most
 * @property {string} [creditNoteFor] the number of the invoice a credit note cancels (BT-25)
 * @property {{ on: string, via?: string, reference?: string } | null} [paid] paid in full before the invoice was written
 * @property {string} [paymentLink] where it can also be paid online, an https URL (`isPaymentLink`): in BT-82, beside
 *   the account; left out of a credit note and of an invoice already paid
 * @property {string} [dueDate] BT-9, YYYY-MM-DD; from `paymentTermsDays` when not given
 * @property {number} [paymentTermsDays] 0 for "payable at once"
 * @property {string | null} [vatInEuroCents] BT-111, for an invoice in another currency that shows VAT
 * @property {Seller} seller
 * @property {Buyer | null} buyer
 * @property {Line[]} lines
 */

/**
 * UN/ECE Recommendation 20 codes (BT-130) for the units an invoice is counted
 * in. Units typed by hand that are not here go out as C62, "one"; the unit
 * name stays readable on the page.
 */
const UNIT_CODES = /** @type {Record<string, string>} */ ({
	stück: 'H87',
	stk: 'H87',
	'stk.': 'H87',
	piece: 'H87',
	stunde: 'HUR',
	stunden: 'HUR',
	std: 'HUR',
	'std.': 'HUR',
	h: 'HUR',
	hour: 'HUR',
	minute: 'MIN',
	min: 'MIN',
	tag: 'DAY',
	tage: 'DAY',
	day: 'DAY',
	woche: 'WEE',
	week: 'WEE',
	monat: 'MON',
	monate: 'MON',
	month: 'MON',
	jahr: 'ANN',
	year: 'ANN',
	pauschale: 'LS',
	pauschal: 'LS',
	'lump sum': 'LS',
	km: 'KMT',
	kg: 'KGM'
});

/** @param {unknown} unit */
export function unitCode(unit) {
	return (
		UNIT_CODES[
			String(unit ?? '')
				.trim()
				.toLowerCase()
		] ?? 'C62'
	);
}

/** @param {unknown} value */
function escape(value) {
	return String(value ?? '')
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}

/**
 * An element with text, or nothing at all when there is no text:
 * PEPPOL-EN16931-R008 rejects empty elements.
 *
 * @param {string} name
 * @param {unknown} value
 * @param {string} [attributes]
 */
function el(name, value, attributes = '') {
	const text = String(value ?? '').trim();
	return text === '' ? '' : `<${name}${attributes}>${escape(text)}</${name}>`;
}

/**
 * An element around children, or nothing when none of them produced anything.
 *
 * @param {string} name
 * @param {string[]} children
 */
function group(name, children) {
	const inner = children.join('');
	return inner === '' ? '' : `<${name}>${inner}</${name}>`;
}

/** @param {string} isoDay */
function date(isoDay) {
	return `<udt:DateTimeString format="102">${String(isoDay).replaceAll('-', '')}</udt:DateTimeString>`;
}

/**
 * An amount in the smallest unit as CII writes it: a dot, every decimal.
 *
 * @param {string | bigint | number} units
 * @param {number} decimals
 */
function amount(units, decimals) {
	const value = BigInt(units);
	const negative = value < 0n;
	const digits = (negative ? -value : value).toString().padStart(decimals + 1, '0');
	const whole = decimals === 0 ? digits : digits.slice(0, -decimals);
	const fraction = decimals === 0 ? '' : `.${digits.slice(-decimals)}`;
	return `${negative ? '-' : ''}${whole}${fraction}`;
}

/** A quantity with up to four decimals, never in exponent notation. @param {number} quantity */
function quantity(quantity) {
	return quantity.toFixed(4).replace(/\.?0+$/, '');
}

/** @param {number} rate */
function percent(rate) {
	return Number.isInteger(rate) ? String(rate) : rate.toFixed(2);
}

/**
 * The day a payment is due: the issue date plus the agreed days.
 *
 * @param {string} isoDay
 * @param {number} days
 */
export function dueDay(isoDay, days) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(String(isoDay ?? ''))) return '';
	const date = new Date(`${isoDay}T12:00:00Z`);
	date.setUTCDate(date.getUTCDate() + (Number.isFinite(days) ? days : 0));
	return date.toISOString().slice(0, 10);
}

/**
 * A postal address (BG-5, BG-8): the lines of the free-text block that are not
 * the post code line, and the post code, city and country kept beside it.
 *
 * @param {Party} party
 */
function postalAddress(party) {
	// The street lines: the block without its post code line, however that line
	// is written (the check made sure the post code is in the block).
	const postcode = String(party.postcode ?? '').trim();
	const [one, two, three] = postalFromAddress(party.address).lines.filter(
		(line) => !(postcode && line.includes(postcode))
	);
	return group('ram:PostalTradeAddress', [
		el('ram:PostcodeCode', party.postcode),
		el('ram:LineOne', one),
		el('ram:LineTwo', two),
		el('ram:LineThree', three),
		el('ram:CityName', party.city),
		el('ram:CountryID', String(party.country ?? '').toUpperCase())
	]);
}

/**
 * The CII XML of an e-invoice, as a UTF-8 string.
 *
 * `guideline` is BT-24: XRechnung (the default) or EN 16931. `profile` is the
 * rule set it is checked against first (rules.js); it follows the guideline
 * unless given.
 *
 * @param {EInvoice} invoice
 * @param {{ guideline?: string, profile?: 'en16931' | 'xrechnung' }} [options]
 * @returns {string}
 */
export function ciiXml(invoice, { guideline = XRECHNUNG_GUIDELINE, profile } = {}) {
	if (!invoice || !String(invoice.number ?? '').trim()) {
		throw new Error('An e-invoice needs its number.');
	}
	const rules = profile ?? (guideline === XRECHNUNG_GUIDELINE ? 'xrechnung' : 'en16931');
	const problems = einvoiceProblems(invoice, { profile: rules });
	if (problems.length > 0) {
		throw new Error(
			`This invoice cannot be an e-invoice: ${problems[0].code} (${problems[0].rule})`
		);
	}
	const buyer = /** @type {Buyer} */ (invoice.buyer);
	const seller = invoice.seller;

	const credit = Boolean(invoice.creditNoteFor);
	const currency = invoice.currency ?? VAT_CURRENCY;
	const decimals = invoice.decimals ?? 2;
	const money = (/** @type {string | bigint} */ units) => amount(units, decimals);
	const taxMode = invoice.taxMode ?? 'standard';
	const totals = computeTotals(invoice.lines, taxMode);
	const taxInEuroCents = currency === VAT_CURRENCY ? null : (invoice.vatInEuroCents ?? null);
	// Paid before it was written: all of the gross is prepaid (BT-113), nothing
	// is due (BT-115), and the payment terms say when and how it was paid.
	const paid = credit ? null : (invoice.paid ?? null);
	const prepaid = paid ? totals.gross : '0';
	const duePayable = (BigInt(totals.due) - BigInt(prepaid)).toString();
	const paidText = paid
		? [
				`Bereits bezahlt am ${paid.on.split('-').reverse().join('.')}`,
				paid.via ? ` per ${paid.via}` : '',
				paid.reference ? `, Referenz ${paid.reference}` : '',
				'.'
			].join('')
		: '';
	const termsDays = invoice.paymentTermsDays ?? 0;
	const paymentLink = String(invoice.paymentLink ?? '').trim();
	const due = paid ? '' : (invoice.dueDate ?? dueDay(invoice.issueDate, termsDays));
	const exemption = exemptionFor({ taxMode, taxExemption: invoice.taxExemption });
	// BR-O-02, BR-O-05: an invoice not subject to VAT names no VAT id on
	// either side, and its lines no rate, not even 0. The breakdown keeps its
	// rate of 0, which XRechnung wants (BR-DE-14).
	const notSubject = taxMode === 'not-taxable';

	const lineItems = totals.lines.map((line, index) => {
		const description = [line.subtitle, ...(line.details ?? [])]
			.map((part) => String(part ?? '').trim())
			.filter(Boolean)
			.join('\n');
		return group('ram:IncludedSupplyChainTradeLineItem', [
			group('ram:AssociatedDocumentLineDocument', [el('ram:LineID', index + 1)]),
			group('ram:SpecifiedTradeProduct', [
				el('ram:Name', line.description),
				el('ram:Description', description)
			]),
			group('ram:SpecifiedLineTradeAgreement', [
				group('ram:NetPriceProductTradePrice', [
					el('ram:ChargeAmount', money(BigInt(line.unitPrice)))
				])
			]),
			group('ram:SpecifiedLineTradeDelivery', [
				el('ram:BilledQuantity', quantity(line.quantity), ` unitCode="${unitCode(line.unit)}"`)
			]),
			group('ram:SpecifiedLineTradeSettlement', [
				group('ram:ApplicableTradeTax', [
					el('ram:TypeCode', 'VAT'),
					el('ram:CategoryCode', line.vatCategory),
					el('ram:RateApplicablePercent', notSubject ? '' : percent(line.vatRate))
				]),
				group('ram:SpecifiedTradeSettlementLineMonetarySummation', [
					el('ram:LineTotalAmount', money(line.net))
				])
			])
		]);
	});

	const sellerParty = group('ram:SellerTradeParty', [
		el('ram:Name', seller.name),
		group('ram:SpecifiedLegalOrganization', [el('ram:ID', seller.register?.number)]),
		group('ram:DefinedTradeContact', [
			el('ram:PersonName', seller.contactName),
			group('ram:TelephoneUniversalCommunication', [el('ram:CompleteNumber', seller.phone)]),
			group('ram:EmailURIUniversalCommunication', [el('ram:URIID', seller.email)])
		]),
		postalAddress(seller),
		group('ram:URIUniversalCommunication', [el('ram:URIID', seller.email, ' schemeID="EM"')]),
		group('ram:SpecifiedTaxRegistration', [el('ram:ID', seller.taxNumber, ' schemeID="FC"')]),
		group('ram:SpecifiedTaxRegistration', [
			el('ram:ID', notSubject ? '' : seller.vatId, ' schemeID="VA"')
		])
	]);

	const buyerParty = group('ram:BuyerTradeParty', [
		el('ram:ID', buyer.number),
		el('ram:Name', buyer.name),
		postalAddress(buyer),
		group('ram:URIUniversalCommunication', [el('ram:URIID', buyer.email, ' schemeID="EM"')]),
		group('ram:SpecifiedTaxRegistration', [
			el('ram:ID', notSubject ? '' : buyer.vatId, ' schemeID="VA"')
		])
	]);

	const paymentMeans = credit
		? group('ram:SpecifiedTradeSettlementPaymentMeans', [
				el('ram:TypeCode', '1'),
				el('ram:Information', `Erstattung zu Rechnung ${invoice.creditNoteFor}`)
			])
		: paid
			? // Nothing left to pay, so no account to pay into: "not defined", and how it was paid.
				group('ram:SpecifiedTradeSettlementPaymentMeans', [
					el('ram:TypeCode', '1'),
					el('ram:Information', paidText)
				])
			: group('ram:SpecifiedTradeSettlementPaymentMeans', [
					// 58 is a SEPA credit transfer, which carries euros only; 30 any other.
					el('ram:TypeCode', currency === VAT_CURRENCY ? '58' : '30'),
					// The link comes last, so nothing after it can be taken for a part of it.
					el('ram:Information', paymentLink && `Online bezahlen: ${paymentLink}`),
					group('ram:PayeePartyCreditorFinancialAccount', [
						el(
							'ram:IBANID',
							String(seller.bank?.iban ?? '')
								.replace(/\s+/g, '')
								.toUpperCase()
						),
						el('ram:AccountName', seller.name)
					]),
					group('ram:PayeeSpecifiedCreditorFinancialInstitution', [
						el(
							'ram:BICID',
							String(seller.bank?.bic ?? '')
								.replace(/\s+/g, '')
								.toUpperCase()
						)
					])
				]);

	const taxes = totals.vatBreakdown.map((breakdown) =>
		group('ram:ApplicableTradeTax', [
			el('ram:CalculatedAmount', money(breakdown.tax)),
			el('ram:TypeCode', 'VAT'),
			el('ram:ExemptionReason', exemption?.reason),
			el('ram:BasisAmount', money(breakdown.taxable)),
			el('ram:CategoryCode', breakdown.category),
			el('ram:ExemptionReasonCode', exemption?.code),
			el('ram:RateApplicablePercent', percent(breakdown.rate))
		])
	);

	const paymentTerms = group('ram:SpecifiedTradePaymentTerms', [
		el(
			'ram:Description',
			credit
				? `Storno der Rechnung ${invoice.creditNoteFor}.`
				: paid
					? paidText
					: termsDays > 0
						? `Zahlbar innerhalb von ${termsDays} Tagen ohne Abzug.`
						: 'Zahlbar sofort ohne Abzug.'
		),
		due ? `<ram:DueDateDateTime>${date(due)}</ram:DueDateDateTime>` : ''
	]);

	const summation = group('ram:SpecifiedTradeSettlementHeaderMonetarySummation', [
		el('ram:LineTotalAmount', money(totals.net)),
		el('ram:TaxBasisTotalAmount', money(totals.net)),
		el('ram:TaxTotalAmount', money(totals.tax), ` currencyID="${currency}"`),
		// BT-111 (BR-53): the VAT in the accounting currency, which German VAT is owed in.
		taxInEuroCents === null
			? ''
			: el('ram:TaxTotalAmount', amount(taxInEuroCents, 2), ` currencyID="${VAT_CURRENCY}"`),
		el('ram:GrandTotalAmount', money(totals.gross)),
		paid ? el('ram:TotalPrepaidAmount', money(prepaid)) : '',
		el('ram:DuePayableAmount', money(duePayable))
	]);

	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<rsm:CrossIndustryInvoice',
		' xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"',
		' xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100"',
		' xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100"',
		' xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">',
		group('rsm:ExchangedDocumentContext', [
			group('ram:BusinessProcessSpecifiedDocumentContextParameter', [
				el('ram:ID', BUSINESS_PROCESS)
			]),
			group('ram:GuidelineSpecifiedDocumentContextParameter', [el('ram:ID', guideline)])
		]),
		group('rsm:ExchangedDocument', [
			el('ram:ID', invoice.number),
			el('ram:TypeCode', credit ? '381' : '380'),
			`<ram:IssueDateTime>${date(invoice.issueDate)}</ram:IssueDateTime>`,
			// One note at most (PEPPOL-EN16931-R002, unless both sides are German).
			group('ram:IncludedNote', [el('ram:Content', invoice.note)])
		]),
		group('rsm:SupplyChainTradeTransaction', [
			...lineItems,
			group('ram:ApplicableHeaderTradeAgreement', [
				el('ram:BuyerReference', buyer.buyerReference),
				sellerParty,
				buyerParty
			]),
			group('ram:ApplicableHeaderTradeDelivery', [
				// BR-IC-12: an intra-Community supply says which country the goods
				// went to; with BR-DE-10/11 the whole address: the buyer's.
				taxMode === 'intra-eu-supply'
					? group('ram:ShipToTradeParty', [el('ram:Name', buyer.name), postalAddress(buyer)])
					: '',
				group('ram:ActualDeliverySupplyChainEvent', [
					`<ram:OccurrenceDateTime>${date(invoice.deliveryDate)}</ram:OccurrenceDateTime>`
				])
			]),
			group('ram:ApplicableHeaderTradeSettlement', [
				taxInEuroCents === null ? '' : el('ram:TaxCurrencyCode', VAT_CURRENCY),
				el('ram:InvoiceCurrencyCode', currency),
				paymentMeans,
				...taxes,
				paymentTerms,
				summation,
				credit
					? group('ram:InvoiceReferencedDocument', [
							el('ram:IssuerAssignedID', invoice.creditNoteFor)
						])
					: ''
			])
		]),
		'</rsm:CrossIndustryInvoice>',
		''
	].join('\n');
}
