// A swap service's confirmation mail as the receipt of both legs of a swap
// (issue #1115), and what it says checked against them.
//
// A swap over a non-custodial service is two bookings a person linked as one
// swap: asset A out of one own wallet, asset B into another. The service's
// confirmation mail, imported as a receipt, stands for both. Where it states
// the amounts – "0.5 XMR" sent, "0.0012 BTC" received – they are read here,
// in the browser, from the mail's own text, and compared with the two legs'
// quantities. Nothing is sent anywhere for this: no language model, no
// bridge. Pure.

import { fromUnits } from '../assets/quantity.js';

/** A number next to the asset's symbol, either way round: `0,5 XMR`, `XMR 0.5`, `1,234.50 USDT`. */
const NUMBER = String.raw`\d{1,3}(?:[.,\u00a0\u202f' ]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?`;

/** @param {string} s */
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * What a number in a mail can mean, as plain decimals (`.` as the mark): one
 * reading, or two where `1,234` could be either way.
 *
 * @param {string} raw
 * @returns {string[]}
 */
export function readings(raw) {
	const s = raw.replace(/[\u00a0\u202f' ]/g, '');
	const dot = s.lastIndexOf('.');
	const comma = s.lastIndexOf(',');
	/** @param {string} mark @param {string} group */
	const as = (mark, group) => {
		const plain = s.split(group).join('').replace(mark, '.');
		return /^\d+(\.\d+)?$/.test(plain) ? plain.replace(/^0+(?=\d)/, '') : null;
	};
	/** @type {(string | null)[]} */
	let out;
	if (dot >= 0 && comma >= 0) out = [dot > comma ? as('.', ',') : as(',', '.')];
	else if (comma >= 0) {
		// `1,234` (one group of three) reads either way; `0,5` and `1,2345` only as a decimal.
		const groups = /^\d{1,3}(,\d{3})+$/.test(s);
		out =
			groups && s.split(',').length > 2
				? [as('.', ',')]
				: groups
					? [as(',', '.'), as('.', ',')]
					: [as(',', '.')];
	} else if (dot >= 0) {
		const groups = /^\d{1,3}(\.\d{3})+$/.test(s);
		out =
			groups && s.split('.').length > 2
				? [as(',', '.')]
				: groups
					? [as('.', ','), as(',', '.')]
					: [as('.', ',')];
	} else out = [s.replace(/^0+(?=\d)/, '')];
	return [...new Set(out.filter((x) => typeof x === 'string'))];
}

/**
 * Every amount a text names for an asset, each as its readings.
 *
 * @param {string} text
 * @param {string} asset its symbol
 * @returns {{ raw: string, values: string[] }[]}
 */
export function amountsFor(text, asset) {
	const sym = escape(String(asset).toUpperCase());
	const re = new RegExp(
		String.raw`(?<![\w.,])(${NUMBER})\s?${sym}(?![A-Za-z0-9])|(?<![A-Za-z0-9])${sym}\s?(${NUMBER})(?![\d])`,
		'gi'
	);
	const found = [];
	for (const m of String(text ?? '')
		.slice(0, 20_000)
		.matchAll(re)) {
		const raw = m[1] ?? m[2];
		if (raw) found.push({ raw, values: readings(raw) });
	}
	return found;
}

/**
 * Whether a mail's amount (as it wrote it, `0.0012`) is a leg's quantity: the
 * same to the digits the mail gives, rounded or cut.
 *
 * @param {string} value a plain decimal
 * @param {Record<string, any>} leg `quantity` and `decimals`
 */
export function sameAmount(value, leg) {
	const plain = fromUnits(String(leg.quantity), leg.decimals).replace(/^-/, '');
	const [int, frac = ''] = plain.split('.');
	const [vInt, vFrac = ''] = value.split('.');
	if (vFrac.length >= frac.length) {
		return BigInt(vInt) === BigInt(int) && vFrac.replace(/0+$/, '') === frac.replace(/0+$/, '');
	}
	const k = vFrac.length;
	const scaled = BigInt(int + frac);
	const unit = 10n ** BigInt(frac.length - k);
	const cut = scaled / unit;
	const rounded = (scaled + unit / 2n) / unit;
	const mail = BigInt(vInt + vFrac);
	return mail === cut || mail === rounded;
}

/**
 * @typedef {object} LegCheck
 * @property {string} asset
 * @property {'match' | 'mismatch' | 'absent'} state
 * @property {string} mail what the mail says, as it says it ('' when absent)
 */

/**
 * What a swap service's mail says of the two legs.
 *
 * @param {{ subject?: string, excerpt?: string, text?: string }} receipt
 * @param {Record<string, any>} out the leg that went out
 * @param {Record<string, any>} got the leg that came in
 * @returns {{ state: 'match' | 'mismatch' | 'partial' | 'unknown', out: LegCheck, got: LegCheck }}
 */
export function swapReceiptCheck(receipt, out, got) {
	const text = [receipt?.subject, receipt?.excerpt, receipt?.text].filter(Boolean).join('\n');
	/** @param {Record<string, any>} leg @returns {LegCheck} */
	const check = (leg) => {
		const asset = String(leg.asset ?? '').toUpperCase();
		if (!/^[A-Z0-9]{2,10}$/.test(asset) || !/^-?\d+$/.test(String(leg.quantity ?? ''))) {
			return { asset, state: 'absent', mail: '' };
		}
		const found = amountsFor(text, asset);
		if (!found.length) return { asset, state: 'absent', mail: '' };
		const hit = found.find((f) => f.values.some((v) => sameAmount(v, leg)));
		return hit
			? { asset, state: 'match', mail: hit.raw }
			: { asset, state: 'mismatch', mail: found[0].raw };
	};
	const a = check(out);
	const b = check(got);
	const state =
		a.state === 'mismatch' || b.state === 'mismatch'
			? 'mismatch'
			: a.state === 'match' && b.state === 'match'
				? 'match'
				: a.state === 'match' || b.state === 'match'
					? 'partial'
					: 'unknown';
	return { state, out: a, got: b };
}
