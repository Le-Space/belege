// SPDX-License-Identifier: AGPL-3.0-or-later
// The CII writer, its checks and the VAT cases of an invoice for a paid
// request (Le-Space/eigenbeleg-agent#124), on made-up invoices. KoSIT checks
// the same samples in CI (scripts/kosit.sh).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
	ciiXml,
	computeTotals,
	dueDay,
	EN16931_GUIDELINE,
	einvoiceProblems,
	isCurrencyCode,
	isPaymentLink,
	isSmallAmount,
	postalFromAddress,
	unitCode,
	vatCategoryFor
} from '../src/index.js';
import { SELLER, SMALL_AMOUNT_WITHOUT_BUYER, samples } from './support/samples.js';

const sample = (/** @type {string} */ name) => {
	const found = samples().find((s) => s.name === name);
	assert.ok(found, name);
	return found.invoice;
};
const codes = (/** @type {{ code: string }[]} */ problems) => problems.map((p) => p.code);
/** The text of every element of that name. @param {string} xml @param {string} name */
const all = (xml, name) =>
	[...xml.matchAll(new RegExp(`<${name}(?: [^>]*)?>([^<]*)</${name}>`, 'g'))].map((m) => m[1]);
const one = (/** @type {string} */ xml, /** @type {string} */ name) => all(xml, name)[0];

test('every sample is a valid XRechnung by the checks here', () => {
	for (const { name, invoice } of samples()) {
		assert.deepEqual(einvoiceProblems(invoice), [], name);
		assert.match(ciiXml(invoice), /<rsm:CrossIndustryInvoice/, name);
	}
});

test('domestic 19 %: VAT on the net, paid in full before the invoice', () => {
	const xml = ciiXml(sample('01-domestic-19'));
	assert.equal(one(xml, 'ram:CategoryCode'), 'S');
	assert.deepEqual(all(xml, 'ram:RateApplicablePercent'), ['19', '19']);
	assert.equal(one(xml, 'ram:BasisAmount'), '8.82');
	assert.equal(one(xml, 'ram:CalculatedAmount'), '1.68');
	assert.equal(one(xml, 'ram:GrandTotalAmount'), '10.50');
	assert.equal(one(xml, 'ram:TotalPrepaidAmount'), '10.50');
	assert.equal(one(xml, 'ram:DuePayableAmount'), '0.00');
	// Paid: nothing to transfer, so no IBAN, and how it was paid.
	assert.equal(one(xml, 'ram:IBANID'), undefined);
	assert.match(
		one(xml, 'ram:Information'),
		/^Bereits bezahlt am 20\.10\.2026 per USDC \(Base\), Referenz 0x0+aa\.$/
	);
	assert.equal(one(xml, 'ram:ExemptionReason'), undefined);
});

test('EU reverse charge: AE, no VAT, both VAT ids, and the note', () => {
	const invoice = sample('02-reverse-charge-eu');
	const xml = ciiXml(invoice);
	assert.deepEqual(all(xml, 'ram:CategoryCode'), ['AE', 'AE']);
	assert.equal(one(xml, 'ram:CalculatedAmount'), '0.00');
	assert.equal(one(xml, 'ram:GrandTotalAmount'), '7.41');
	assert.deepEqual(
		all(xml, 'ram:ID').filter((id) => /^(DE|AT)U?\d/.test(id)),
		['DE123456789', 'ATU12345678']
	);
	assert.equal(
		one(xml, 'ram:ExemptionReason'),
		'Steuerschuldnerschaft des Leistungsempfängers (Reverse Charge, § 13b UStG).'
	);
	assert.equal(one(xml, 'ram:ExemptionReasonCode'), 'VATEX-EU-AE');

	// Without the buyer's VAT id there is no reverse charge to write.
	const noVatId = { ...invoice, buyer: { ...invoice.buyer, vatId: '' } };
	assert.deepEqual(codes(einvoiceProblems(noVatId)), ['buyerVatId']);
	assert.throws(() => ciiXml(noVatId), /buyerVatId \(BR-AE-02\)/);
});

test('not taxable outside the EU: O, no VAT id on either side, the seller by its register', () => {
	const invoice = sample('03-not-taxable-outside-eu');
	const xml = ciiXml(invoice);
	assert.deepEqual(all(xml, 'ram:CategoryCode'), ['O', 'O']);
	assert.equal(xml.includes('schemeID="VA"'), false);
	// The line names no rate; the breakdown keeps 0 (BR-O-05, BR-DE-14).
	assert.deepEqual(all(xml, 'ram:RateApplicablePercent'), ['0']);
	assert.equal(one(xml, 'ram:ExemptionReasonCode'), 'VATEX-EU-O');
	assert.match(one(xml, 'ram:ExemptionReason'), /§ 3a Abs\. 2 UStG/);
	assert.match(xml, /<ram:SpecifiedLegalOrganization><ram:ID>HRB 12345<\/ram:ID>/);

	// A buyer inside the EU is not one this mode is for.
	const inEu = {
		...invoice,
		buyer: {
			...invoice.buyer,
			country: 'FR',
			postcode: '75001',
			city: 'Paris',
			address: '1 Rue Exemple\n75001 Paris'
		}
	};
	assert.deepEqual(codes(einvoiceProblems(inEu)), ['buyerCountryOutsideEu']);
	// Without a register number the seller is not identified at all.
	const noRegister = { ...invoice, seller: { ...invoice.seller, register: {} } };
	assert.deepEqual(codes(einvoiceProblems(noRegister)), ['sellerRegister']);
});

test('a small-amount invoice without a buyer has no e-invoice', () => {
	assert.equal(isSmallAmount(SMALL_AMOUNT_WITHOUT_BUYER), true);
	const problems = einvoiceProblems(SMALL_AMOUNT_WITHOUT_BUYER, { profile: 'en16931' });
	assert.deepEqual(problems, [{ code: 'buyerName', rule: 'BR-7', field: 'buyer.name' }]);
	assert.throws(() => ciiXml(SMALL_AMOUNT_WITHOUT_BUYER), /buyerName \(BR-7\)/);
	assert.throws(
		() => ciiXml(SMALL_AMOUNT_WITHOUT_BUYER, { guideline: EN16931_GUIDELINE }),
		/buyerName/
	);
});

test('the small-amount limit is 250 euros gross', () => {
	const line = (/** @type {string} */ unitPrice) => ({
		description: 'x',
		quantity: 1,
		unitPrice,
		vatRate: 19
	});
	// 210,08 € net + 19 % = 249,99 €; 210,09 € net = 250,01 €.
	assert.equal(isSmallAmount({ lines: [line('21008')] }), true);
	assert.equal(isSmallAmount({ lines: [line('21009')] }), false);
	assert.equal(isSmallAmount({ lines: [], currency: 'USD' }, { grossInEuroCents: '25000' }), true);
	assert.throws(() => isSmallAmount({ lines: [], currency: 'USD' }), /euro cents/);
});

test('EN 16931 alone does not ask for what only XRechnung wants', () => {
	const invoice = {
		...sample('01-domestic-19'),
		seller: { ...SELLER, contactName: '', phone: '', email: '' },
		buyer: { ...sample('01-domestic-19').buyer, email: '', buyerReference: '' }
	};
	assert.deepEqual(codes(einvoiceProblems(invoice, { profile: 'en16931' })), []);
	assert.deepEqual(codes(einvoiceProblems(invoice)), [
		'sellerContact',
		'sellerPhone',
		'sellerEmail',
		'buyerReference',
		'buyerEmail'
	]);
	const xml = ciiXml(invoice, { guideline: EN16931_GUIDELINE });
	assert.equal(one(xml, 'ram:ID'), 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0');
	assert.match(
		xml,
		/<ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017<\/ram:ID>/
	);
});

test('a crypto currency and a negative price are refused, with their rules', () => {
	const invoice = sample('04-standard-19-with-terms');
	const problems = einvoiceProblems({
		...invoice,
		currency: 'USDC',
		lines: [{ ...invoice.lines[0], unitPrice: '-1' }]
	});
	assert.deepEqual(
		problems.map((p) => [p.code, p.rule]),
		[
			['currency', 'BR-CL-04'],
			['negativePrice', 'BR-27']
		]
	);
	assert.equal(isCurrencyCode('EUR'), true);
	assert.equal(isCurrencyCode('BTC'), false);
});

test('a credit note names the invoice it cancels and asks for nothing', () => {
	const xml = ciiXml(sample('08-credit-note'));
	assert.equal(one(xml, 'ram:TypeCode'), '381');
	assert.match(xml, /<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>2026-00000-004</);
	assert.equal(one(xml, 'ram:IBANID'), undefined);
	assert.equal(one(xml, 'ram:Description'), 'Storno der Rechnung 2026-00000-004.');
});

test('payment terms give a due date; XML special characters are escaped', () => {
	const xml = ciiXml(sample('04-standard-19-with-terms'));
	assert.match(xml, /<ram:DueDateDateTime><udt:DateTimeString format="102">20261103</);
	assert.equal(one(xml, 'ram:IBANID'), 'DE79000000001234567890');
	assert.equal(
		one(xml, 'ram:Content'),
		'Leistungszeitraum Oktober &amp; November &lt;Projekt Wolke&gt;'
	);
	assert.equal(dueDay('2026-12-20', 14), '2027-01-03');
	assert.equal(dueDay('2026-03-28', 2), '2026-03-30');
});

test('a payment link stands beside the account, and is the last of its text', () => {
	const invoice = sample('14-payment-link');
	const xml = ciiXml(invoice);
	assert.match(
		xml,
		/<ram:TypeCode>58<\/ram:TypeCode><ram:Information>[^<]*<\/ram:Information><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>/
	);
	const text = one(xml, 'ram:Information').replaceAll('&amp;', '&');
	assert.equal(text, `Online bezahlen: ${invoice.paymentLink}`);
	assert.equal(/https:\/\/\S+/.exec(text)?.[0], invoice.paymentLink);
	// The same in a Factur-X, and with another currency's transfer.
	assert.equal(
		one(ciiXml(invoice, { guideline: EN16931_GUIDELINE }), 'ram:Information'),
		one(xml, 'ram:Information')
	);
	const dollars = { ...sample('10-usd-vat-in-euro'), paymentLink: invoice.paymentLink };
	assert.match(ciiXml(dollars), /<ram:TypeCode>30<\/ram:TypeCode><ram:Information>Online bezahlen/);
});

test('without a payment link, and where nothing is to be paid, the XML is as it was', () => {
	const { paymentLink, ...without } = sample('14-payment-link');
	assert.equal(one(ciiXml(without), 'ram:Information'), undefined);
	assert.equal(ciiXml({ ...without, paymentLink: ' ' }), ciiXml(without));
	for (const name of ['01-domestic-19', '08-credit-note']) {
		const invoice = sample(name);
		assert.equal(ciiXml({ ...invoice, paymentLink }), ciiXml(invoice), name);
		// Not written, so not checked either.
		assert.deepEqual(einvoiceProblems({ ...invoice, paymentLink: 'nothing' }), [], name);
	}
});

test('a payment link nobody can follow is refused', () => {
	const invoice = sample('14-payment-link');
	for (const link of [
		'pay.example.com/i/1',
		'http://pay.example.com/i/1',
		'javascript:alert(1)',
		'https://',
		'https://pay.example.com/i/1 2',
		'https://name:word@pay.example.com/i/1',
		'https://pay.example.com/\nhttps://other.example.com/',
		/** @type {any} */ (42)
	]) {
		assert.equal(isPaymentLink(link), false, String(link));
		const bad = { ...invoice, paymentLink: link };
		assert.deepEqual(
			einvoiceProblems(bad, { profile: 'en16931' }),
			[{ code: 'paymentLink', rule: 'BT-82', field: 'paymentLink' }],
			String(link)
		);
		assert.throws(() => ciiXml(bad), /paymentLink \(BT-82\)/);
	}
	for (const link of [
		'https://pay.example.com/i/1#x',
		' https://pay.example.com ',
		'http://localhost:3001/i/1'
	]) {
		assert.equal(isPaymentLink(link), true, link);
	}
});

test('an invoice in dollars states its VAT in euros beside it', () => {
	const xml = ciiXml(sample('10-usd-vat-in-euro'));
	assert.equal(one(xml, 'ram:TaxCurrencyCode'), 'EUR');
	assert.match(
		xml,
		/<ram:TaxTotalAmount currencyID="USD">189.05<\/ram:TaxTotalAmount><ram:TaxTotalAmount currencyID="EUR">172.64</
	);
	assert.equal(one(xml, 'ram:TypeCode'), '380');
});

test('totals: VAT per rate, rounded once, half away from zero', () => {
	const totals = computeTotals([
		{ quantity: 1, unitPrice: '5', vatRate: 19 },
		{ quantity: 1, unitPrice: '5', vatRate: 19 },
		{ quantity: 1.5, unitPrice: '333', vatRate: 7 }
	]);
	assert.deepEqual(
		totals.vatBreakdown.map((b) => [b.category, b.rate, b.taxable, b.tax]),
		[
			['S', 19, '10', '2'],
			['S', 7, '500', '35']
		]
	);
	assert.equal(totals.gross, '547');
	assert.equal(
		computeTotals([{ quantity: 1, unitPrice: '1000', vatRate: 19 }], 'reverse-charge').tax,
		'0'
	);
	assert.equal(vatCategoryFor(0, 'standard'), 'Z');
});

test('units and addresses', () => {
	assert.equal(unitCode(' Stunde '), 'HUR');
	assert.equal(unitCode('Lizenzen'), 'C62');
	assert.deepEqual(postalFromAddress('Probegasse 3\n1010 Wien\nÖsterreich'), {
		postcode: '1010',
		city: 'Wien',
		country: 'AT',
		lines: ['Probegasse 3']
	});
	const invoice = sample('01-domestic-19');
	const moved = { ...invoice, buyer: { ...invoice.buyer, city: 'Anderswo' } };
	assert.deepEqual(codes(einvoiceProblems(moved)), ['buyerAddressMismatch']);
});

test('an invoice without a number is refused', () => {
	assert.throws(() => ciiXml({ ...sample('01-domestic-19'), number: ' ' }), /number/);
});

test('country codes are those KoSIT checks: GR for Greece, not the VAT prefix EL', async () => {
	const { isCountryCode } = await import('../src/index.js');
	assert.deepEqual(
		['DE', 'AT', 'GR', 'XI', '1A'].map((code) => isCountryCode(code)),
		[true, true, true, true, true]
	);
	assert.deepEqual(
		['EL', 'de', 'D', 'XX', ''].map((code) => isCountryCode(code)),
		[false, false, false, false, false]
	);
});
