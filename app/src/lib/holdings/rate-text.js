// How the documents for the annual accounts name a closing rate (#1193,
// #1220): its basis, its source, the moment it is for, the way through the
// US dollar for a stablecoin, the reason for one set by hand. One wording for
// the Bestandsliste PDF and the year's statements, so the two read alike.

/* eslint-disable belege/no-german -- documents for German annual accounts stay German (#192) */

import { formatRate } from '../assets/valuation.js';
import { DOCUMENT_LOCALE } from '../i18n/index.js';

export const BASIS = /** @type {Record<string, string>} */ ({
	market: 'Marktkurs',
	peg: '1 USD (EZB)',
	manual: 'von Hand'
});

export const SOURCE = /** @type {Record<string, string>} */ ({
	kraken: 'Kraken',
	coingecko: 'CoinGecko',
	ecb: 'EZB',
	manual: 'von Hand',
	explorer: 'Explorer',
	history: 'Wallet-Historie',
	sync: 'letzter Abruf',
	chain: 'Chain'
});

/** Why a closing rate is missing, where the reason is one of ours. */
export const MISSING = /** @type {Record<string, string>} */ ({
	paused: 'Netzwerk pausiert',
	'no-bridge': 'keine Bridge verbunden',
	'not-asked': 'kein Schlusskurs abgefragt',
	negative: 'Bestand negativ'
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
 * Everything said about one closing rate, in parts to be joined with ` · `.
 *
 * @param {import('@le-space/rates/closing-rate').ClosingRate} r
 * @param {(iso: string) => string} local the instant in the books' time zone
 * @param {{ rate?: boolean }} [o] `rate: false` leaves the figure itself out
 * @returns {string[]}
 */
export function rateDetail(r, local, { rate = true } = {}) {
	return [
		rate ? `${r.asset}: ${formatRate(r.rate, DOCUMENT_LOCALE)} EUR` : '',
		BASIS[r.basis] ?? r.basis,
		r.source === r.basis ? '' : `Quelle ${SOURCE[r.source] ?? r.source}`,
		`Kurs für ${local(r.at)} (${r.at})`,
		r.ref ? `Ref. ${r.ref}` : '',
		r.pair ? `Paar ${r.pair}` : '',
		r.via
			? `${r.via.price} ${r.via.quote} je Einheit, EZB-Referenzkurs ${r.via.fxDay}: ${r.via.perEur.replace('.', ',')} ${r.via.quote} je EUR`
			: '',
		r.precision === 'day' ? 'Tageskurs, kein Kurs zur Uhrzeit gefunden' : '',
		r.reason ? `Begründung: ${r.reason}` : ''
	].filter(Boolean);
}
