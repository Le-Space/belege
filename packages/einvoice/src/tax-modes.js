// SPDX-License-Identifier: AGPL-3.0-or-later
// How VAT applies to a whole invoice, and what the XML says for each way of
// not charging it.
//
// - `standard`: each line carries its rate (19, 7 or 0).
// - `kleinunternehmer`: § 19 UStG, no VAT may be shown at all (category E).
// - `reverse-charge`: the recipient owes the VAT (§ 13b UStG, B2B services
//   into another EU country); the invoice shows none (AE).
// - `not-taxable`: the place of supply is not in Germany, a B2B service to a
//   customer outside the EU, § 3a Abs. 2 UStG (O, "not subject to VAT").
// - `intra-eu-supply`: goods delivered to a business in another EU country,
//   tax-exempt under § 4 Nr. 1 b, § 6a UStG (K).
// - `export`: goods delivered outside the EU, tax-exempt under § 4 Nr. 1 a,
//   § 6 UStG (G).
// - `exempt`: tax-exempt under another number of § 4 UStG, which the invoice
//   names in `taxExemption` (E with that reason).
//
// The exemption reasons are a first wording, not tax advice.
//
// From Le-Space/invoice src/core/tax-modes.js at 8d4d6ab; what the app's
// forms ask (the notes' catalogue keys, the problem codes) stays there.

/**
 * @typedef {'standard' | 'kleinunternehmer' | 'reverse-charge' | 'not-taxable' | 'intra-eu-supply' | 'export' | 'exempt'} TaxMode
 * @typedef {'S' | 'Z' | 'E' | 'AE' | 'O' | 'K' | 'G'} VatCategory
 */

/** Every tax mode, in the order a form offers them. */
export const TAX_MODES = /** @type {readonly TaxMode[]} */ (
	Object.freeze([
		'standard',
		'kleinunternehmer',
		'reverse-charge',
		'not-taxable',
		'intra-eu-supply',
		'export',
		'exempt'
	])
);

/** @param {unknown} mode */
export function isTaxMode(mode) {
	return TAX_MODES.includes(/** @type {TaxMode} */ (mode));
}

/**
 * The member states of the EU, as EN 16931 writes their country codes (`EL`
 * for Greece, with `GR` beside it because an address may say so).
 */
const EU = new Set(
	'AT BE BG CY CZ DE DK EE EL GR ES FI FR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'.split(' ')
);

/**
 * Whether a country is inside the EU for this kind of supply. Northern
 * Ireland (`XI`) belongs to the EU's rules for goods, not for services.
 *
 * @param {unknown} country ISO 3166-1 alpha-2
 * @param {'goods' | 'services'} kind
 */
export function inEu(country, kind) {
	const code = String(country ?? '')
		.trim()
		.toUpperCase();
	return EU.has(code) || (kind === 'goods' && code === 'XI');
}

/**
 * The VAT category code EN 16931 uses for a line (BT-151).
 *
 * @param {number} ratePercent
 * @param {TaxMode} taxMode
 * @returns {VatCategory}
 */
export function vatCategoryFor(ratePercent, taxMode) {
	switch (taxMode) {
		case 'kleinunternehmer':
		case 'exempt':
			return 'E';
		case 'reverse-charge':
			return 'AE';
		case 'not-taxable':
			return 'O';
		case 'intra-eu-supply':
			return 'K';
		case 'export':
			return 'G';
		default:
			return ratePercent > 0 ? 'S' : 'Z';
	}
}

/**
 * The exemption reason (BT-120) and its code (BT-121) the XML gives for a tax
 * mode that charges no VAT. German, as the XML of a German invoice is; the
 * printed page carries the note in the invoice's language.
 *
 * @param {{ taxMode?: TaxMode, taxExemption?: string }} invoice
 * @returns {{ reason: string, code?: string } | null}
 */
export function exemptionFor(invoice) {
	switch (invoice.taxMode) {
		case 'kleinunternehmer':
			return { reason: 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.' };
		case 'reverse-charge':
			return {
				reason: 'Steuerschuldnerschaft des Leistungsempfängers (Reverse Charge, § 13b UStG).',
				code: 'VATEX-EU-AE'
			};
		case 'not-taxable':
			return {
				reason: 'Nicht im Inland steuerbare Leistung (Leistungsort nach § 3a Abs. 2 UStG).',
				code: 'VATEX-EU-O'
			};
		case 'intra-eu-supply':
			return {
				reason: 'Steuerfreie innergemeinschaftliche Lieferung (§ 4 Nr. 1 Buchst. b, § 6a UStG).',
				code: 'VATEX-EU-IC'
			};
		case 'export':
			return {
				reason: 'Steuerfreie Ausfuhrlieferung (§ 4 Nr. 1 Buchst. a, § 6 UStG).',
				code: 'VATEX-EU-G'
			};
		case 'exempt':
			return { reason: `Steuerfrei nach ${String(invoice.taxExemption ?? '').trim()}.` };
		default:
			return null;
	}
}
