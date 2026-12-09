// A swap service's mail checked against the two legs of a swap (issue #1115). Made-up mails and amounts.
import { describe, expect, it } from 'vitest';

import { amountsFor, readings, sameAmount, swapReceiptCheck } from './swap-receipt.js';

const out = { asset: 'XMR', quantity: '-500000000000', decimals: 12 };
const got = { asset: 'BTC', quantity: '120000', decimals: 8 };

describe('readings', () => {
	it('reads either decimal mark, and both ways only where it cannot tell', () => {
		expect(readings('0.5')).toEqual(['0.5']);
		expect(readings('0,5')).toEqual(['0.5']);
		expect(readings('1,234.50')).toEqual(['1234.50']);
		expect(readings('1.234,50')).toEqual(['1234.50']);
		expect(readings('1,234')).toEqual(['1.234', '1234']);
		expect(readings('1,234,567')).toEqual(['1234567']);
		expect(readings('0,00120000')).toEqual(['0.00120000']);
		expect(readings('1 234,5')).toEqual(['1234.5']);
	});
});

describe('amountsFor', () => {
	it('finds an amount before or after the symbol, not inside another word', () => {
		const text = 'You send 0.5 XMR · You get BTC 0.0012 · Fee 0.00001 BTC · XMRX 9';
		expect(amountsFor(text, 'XMR').map((a) => a.raw)).toEqual(['0.5']);
		expect(amountsFor(text, 'BTC').map((a) => a.raw)).toEqual(['0.0012', '0.00001']);
		expect(amountsFor('Betrag: 0,5xmr', 'XMR').map((a) => a.raw)).toEqual(['0,5']);
		expect(amountsFor('no amounts here', 'BTC')).toEqual([]);
	});
});

describe('sameAmount', () => {
	it('the same to the digits the mail gives, rounded or cut', () => {
		expect(sameAmount('0.0012', got)).toBe(true);
		expect(sameAmount('0.00120000', got)).toBe(true);
		expect(sameAmount('0.0011', got)).toBe(false);
		const odd = { asset: 'BTC', quantity: '123456', decimals: 8 };
		expect(sameAmount('0.00123', odd)).toBe(true); // cut
		expect(sameAmount('0.00124', odd)).toBe(false);
		expect(sameAmount('0.0012346', odd)).toBe(true); // rounded
		expect(sameAmount('0.0012347', odd)).toBe(false);
		const up = { asset: 'BTC', quantity: '123456', decimals: 8 };
		expect(sameAmount('0.0012346', { ...up, quantity: '123460' })).toBe(true);
		expect(sameAmount('0.001235', up)).toBe(true); // rounded
	});
});

describe('swapReceiptCheck', () => {
	const mail = (/** @type {string} */ excerpt) => ({
		subject: 'Tauschdienst Beispiel: Ihr Tausch ist abgeschlossen',
		excerpt
	});

	it('both sides as booked', () => {
		const r = swapReceiptCheck(
			mail('Sie haben 0,5 XMR gesendet und 0,0012 BTC erhalten.'),
			out,
			got
		);
		expect(r).toEqual({
			state: 'match',
			out: { asset: 'XMR', state: 'match', mail: '0,5' },
			got: { asset: 'BTC', state: 'match', mail: '0,0012' }
		});
	});

	it('a side that differs is a mismatch, with what the mail says', () => {
		const r = swapReceiptCheck(mail('You sent 0.5 XMR, you receive 0.0015 BTC.'), out, got);
		expect(r.state).toBe('mismatch');
		expect(r.got).toEqual({ asset: 'BTC', state: 'mismatch', mail: '0.0015' });
	});

	it('one side named: partial; none: unknown', () => {
		expect(swapReceiptCheck(mail('Received: 0.0012 BTC'), out, got).state).toBe('partial');
		expect(swapReceiptCheck(mail('Thank you for your order.'), out, got).state).toBe('unknown');
		expect(swapReceiptCheck({}, out, got).state).toBe('unknown');
	});
});
