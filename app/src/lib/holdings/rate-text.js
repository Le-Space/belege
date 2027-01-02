// How the documents for the annual accounts name a closing rate (#1193,
// #1220): its basis, its source, the moment it is for, the way through the
// US dollar for a stablecoin, the reason for one set by hand. One wording for
// the Bestandsliste PDF and the year's statements, so the two read alike.

/* eslint-disable belege/no-german -- documents for German annual accounts stay German (#192) */

import { formatRate } from '../assets/valuation.js';
import { DOCUMENT_LOCALE } from '../i18n/index.js';
import { walletChain } from '../wallets/chains.js';

export const BASIS = /** @type {Record<string, string>} */ ({
	market: 'Marktkurs',
	peg: '1 USD (EZB)',
	reference: 'Devisenkassamittelkurs',
	manual: 'von Hand'
});

export const SOURCE = /** @type {Record<string, string>} */ ({
	kraken: 'Kraken',
	coingecko: 'CoinGecko',
	ecb: 'EZB',
	dex: 'Uniswap-Pool',
	manual: 'von Hand',
	explorer: 'Explorer',
	history: 'Wallet-Historie',
	sync: 'letzter Abruf',
	chain: 'Chain'
});

/** Basis and source of a rate, once where they say the same ("von Hand"). @param {{ basis: string, source: string }} r */
export const rateBasis = (r) => {
	const basis = BASIS[r.basis] ?? r.basis;
	const source = SOURCE[r.source] ?? r.source;
	return basis === source ? basis : `${basis}, ${source}`;
};

/**
 * An instant in a time zone, with seconds: `31.12.2025, 23:59:59`.
 *
 * @param {string} iso
 * @param {string} timeZone
 */
export function localTime(iso, timeZone) {
	const ms = Date.parse(iso);
	if (!Number.isFinite(ms)) return iso;
	return new Intl.DateTimeFormat(DOCUMENT_LOCALE, {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		timeZone
	}).format(ms);
}

/**
 * How the closing rate of a token from its pool came about, a sentence each:
 * enough for anyone to compute it again. Nothing for any other rate.
 *
 * @param {import('@le-space/rates/closing-rate').ClosingRate} r
 * @param {(iso: string) => string} local the instant in the books' time zone
 * @returns {string[]}
 */
export function poolDetail(r, local) {
	const p = r.pool;
	if (!p) return [];
	const q = p.quoteRate;
	const number = (/** @type {string} */ n) => formatRate(n, DOCUMENT_LOCALE);
	const source = [
		SOURCE[q.source] ?? q.source,
		q.pair ? `Paar ${q.pair}` : '',
		q.via ? `über ${q.via.quote} zum EZB-Referenzkurs vom ${q.via.fxDay}` : '',
		local(q.at),
		q.precision === 'day' ? 'Kurs des Tages' : ''
	].filter(Boolean);
	return [
		`Uniswap V${p.version} auf ${walletChain(p.chain)?.shortName ?? p.chain}, Pool ${p.id}, Block ${p.block}`,
		`Token-Vertrag ${p.contract}`,
		`${number(p.price)} ${p.quote} je ${r.asset} × ${number(q.rate)} EUR je ${p.quote} (${source.join(', ')})`,
		`Derselbe Pool in den Blöcken ${p.compared.join(', ')}: höchstens ${p.deviation.replace('.', ',')} % Abweichung`,
		`Tiefe des Pools ${number(p.depth)} ${p.quote}`
	];
}

/**
 * Everything said about one closing rate, in parts to be joined with ` · `.
 *
 * @param {import('@le-space/rates/closing-rate').ClosingRate} r
 * @param {(iso: string) => string} local the instant in the books' time zone
 * @param {{ rate?: boolean }} [o] `rate: false` leaves the figure itself out
 * @returns {string[]}
 */
export function rateDetail(r, local, { rate = true } = {}) {
	if (r.basis === 'reference') {
		const day = String(r.fxDay ?? r.at).slice(0, 10);
		// The balance-sheet date as the books' time zone has it: `31.12.2026, 23:59:59` → 2026-12-31.
		const [dd, mm, yyyy] = local(r.askedAt).slice(0, 10).split('.');
		const earlier = day < `${yyyy}-${mm}-${dd}` ? ' (letzter vor dem Stichtag)' : '';
		return [
			rate ? `${r.asset}: ${formatRate(r.rate, DOCUMENT_LOCALE)} EUR` : '',
			BASIS.reference,
			`Quelle ${SOURCE[r.source] ?? r.source}`,
			`Referenzkurs vom ${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}${earlier}`,
			r.perEur ? `1 EUR = ${r.perEur.replace('.', ',')} ${r.asset}` : ''
		].filter(Boolean);
	}
	return [
		rate ? `${r.asset}: ${formatRate(r.rate, DOCUMENT_LOCALE)} EUR` : '',
		BASIS[r.basis] ?? r.basis,
		r.source === r.basis ? '' : `Quelle ${SOURCE[r.source] ?? r.source}`,
		`Kurs für ${local(r.at)} (${r.at})`,
		r.ref && !r.pool ? `Ref. ${r.ref}` : '',
		r.pair ? `Paar ${r.pair}` : '',
		r.via
			? `${r.via.price} ${r.via.quote} je Einheit, EZB-Referenzkurs ${r.via.fxDay}: ${r.via.perEur.replace('.', ',')} ${r.via.quote} je EUR`
			: '',
		r.precision === 'day' ? 'Tageskurs, kein Kurs zur Uhrzeit gefunden' : '',
		r.reason ? `Begründung: ${r.reason}` : ''
	].filter(Boolean);
}
