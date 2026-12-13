// The invoice's own currency from its labelled total; a conversion below kept
// apart. Made-up invoices, vendors and amounts.
import { describe, expect, it } from 'vitest';
import { amountCents, checkCurrency, labelledTotals } from './currency.js';

/** A USD invoice that notes its EUR conversion in small print below the total. */
const USD_WITH_EUR = [
	'Wolkenfabrik Hosting GmbH',
	'Invoice 2099-001',
	'Consulting, 10 h          USD 1,000.00',
	'Hosting                   USD   234.56',
	'Subtotal                  USD 1,234.56',
	'VAT 0 % (reverse charge)  USD     0.00',
	'Total USD 1,234.56',
	'',
	'For information: subtotal EUR 1,111.11, VAT EUR 0.00',
	'Total EUR 1,111.11 (rate 1.1111)'
].join('\n');

const answer = (/** @type {Record<string, any>} */ over = {}) => ({
	vendor: 'Wolkenfabrik Hosting GmbH',
	invoice_number: '2099-001',
	net: 1234.56,
	vat: [{ rate: 0, amount: 0, category: 'reverse_charge' }],
	gross: 1234.56,
	currency: 'EUR',
	line_items: [
		{ description: 'Consulting', amount: 1000 },
		{ description: 'Hosting', amount: 234.56 }
	],
	...over
});

describe('amountCents', () => {
	it('reads either decimal separator and thousands groups', () => {
		expect(amountCents('1,234.56')).toBe(123456);
		expect(amountCents('1.234,56')).toBe(123456);
		expect(amountCents('1 234,5')).toBe(123450);
		expect(amountCents('1234')).toBe(123400);
		expect(amountCents('-12,34')).toBe(-1234);
		expect(amountCents('abc')).toBeNull();
	});
});

describe('labelledTotals', () => {
	it('finds each total with its currency, in reading order; subtotal and VAT lines are no totals', () => {
		expect(labelledTotals(USD_WITH_EUR)).toEqual([
			{ currency: 'USD', cents: 123456 },
			{ currency: 'EUR', cents: 111111 }
		]);
	});

	it('reads "Gesamt USD", "Amount due (USD)", "$", "US$", a symbol after the amount and an amount on the next line', () => {
		expect(labelledTotals('Gesamt USD 1.234,56')).toEqual([{ currency: 'USD', cents: 123456 }]);
		expect(labelledTotals('Amount due (USD): 99.00')).toEqual([{ currency: 'USD', cents: 9900 }]);
		expect(labelledTotals('Total $ 12.34')).toEqual([{ currency: 'USD', cents: 1234 }]);
		expect(labelledTotals('Grand total: US$1,000')).toEqual([{ currency: 'USD', cents: 100000 }]);
		expect(labelledTotals('Gesamtbetrag 1.234,56 €')).toEqual([{ currency: 'EUR', cents: 123456 }]);
		expect(labelledTotals('Total (GBP)\n£ 45.00')).toEqual([{ currency: 'GBP', cents: 4500 }]);
	});

	it('a percentage and a net or VAT total are not the total; "incl. VAT" is', () => {
		expect(labelledTotals('Total net USD 100.00\nTotal VAT 19 % USD 19.00')).toEqual([]);
		expect(labelledTotals('Total incl. VAT 19 % USD 119.00')).toEqual([
			{ currency: 'USD', cents: 11900 }
		]);
	});

	it('a line without a currency, or with two, says nothing', () => {
		expect(labelledTotals('Total 1,234.56')).toEqual([]);
		expect(labelledTotals('Total USD 1,234.56 / EUR 1,111.11')).toEqual([]);
	});
});

describe('checkCurrency', () => {
	it('the dollar total read with the euro code: the currency is the label’s, the EUR conversion kept apart', () => {
		const x = checkCurrency(answer(), USD_WITH_EUR);
		expect(x).toMatchObject({
			gross: 1234.56,
			currency: 'USD',
			converted: { currency: 'EUR', amountCents: 111111 },
			currencyFixed: { from: 'EUR' }
		});
	});

	it('read right: nothing fixed, the conversion still kept', () => {
		const x = checkCurrency(answer({ currency: 'USD' }), USD_WITH_EUR);
		expect(x?.currency).toBe('USD');
		expect(x?.currencyFixed).toBeUndefined();
		expect(x?.converted).toEqual({ currency: 'EUR', amountCents: 111111 });
	});

	it('the conversion read as the total: the invoice’s own total and currency go first', () => {
		const x = checkCurrency(
			answer({
				gross: 1111.11,
				net: 1111.11,
				currency: 'EUR',
				line_items: [{ description: 'Consulting', amount: 900 }]
			}),
			USD_WITH_EUR
		);
		expect(x).toMatchObject({
			gross: 1234.56,
			net: 1234.56,
			currency: 'USD',
			converted: { currency: 'EUR', amountCents: 111111 },
			currencyFixed: { from: 'EUR' }
		});
		// The positions scaled by the same ratio, to the cent.
		expect(x?.line_items[0].amount).toBeCloseTo(1000, 1);
	});

	it('a model’s own conversion is kept in cents', () => {
		const x = checkCurrency(
			answer({ currency: 'USD', converted: { currency: 'EUR', gross: 1111.11 } }),
			'Total 1,234.56'
		);
		expect(x?.converted).toEqual({ currency: 'EUR', amountCents: 111111 });
	});

	it('an amount the text does not label as a total stays as the model read it', () => {
		const x = checkCurrency(answer({ gross: 50 }), USD_WITH_EUR);
		expect(x?.currency).toBe('EUR');
		expect(x?.gross).toBe(50);
		expect(x?.currencyFixed).toBeUndefined();
	});

	it('a plain euro invoice is left alone', () => {
		const text = 'Stromwerk Test AG\nNetto 100,00 €\nUSt 19 % 19,00 €\nGesamtbetrag 119,00 €';
		const x = checkCurrency(answer({ gross: 119, net: 100, currency: 'EUR' }), text);
		expect(x).toMatchObject({ gross: 119, currency: 'EUR' });
		expect(x?.converted).toBeUndefined();
		expect(x?.currencyFixed).toBeUndefined();
	});

	it('a credit note keeps its sign', () => {
		const x = checkCurrency(answer({ gross: -1234.56 }), USD_WITH_EUR);
		expect(x).toMatchObject({
			currency: 'USD',
			converted: { currency: 'EUR', amountCents: -111111 }
		});
	});
});
