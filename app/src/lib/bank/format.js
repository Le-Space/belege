// Formatting in the app's language (i18n/, German unless switched), grouping
// and search for the Zahlungen view. Pure but for the language, so it is
// tested without a database or a browser.

import { intlLocale, t } from '../i18n/index.js';

/** @type {Map<string, Intl.DateTimeFormat | Intl.NumberFormat>} */
const formats = new Map();
/**
 * A formatter, made once per locale and options.
 *
 * @template {'date' | 'number'} K
 * @param {K} kind
 * @param {string} locale
 * @param {Intl.DateTimeFormatOptions & Intl.NumberFormatOptions} options
 * @returns {K extends 'date' ? Intl.DateTimeFormat : Intl.NumberFormat}
 */
export function formatter(kind, locale, options) {
	const id = `${kind}|${locale}|${JSON.stringify(options)}`;
	let f = formats.get(id);
	if (!f) {
		f =
			kind === 'date'
				? new Intl.DateTimeFormat(locale, options)
				: new Intl.NumberFormat(locale, options);
		formats.set(id, f);
	}
	return /** @type {any} */ (f);
}

/**
 * `-22,42 EUR`, `1.439,76 EUR` (the space is a no-break space); in English
 * `-EUR 22.42`. Documents pass DOCUMENT_LOCALE.
 *
 * @param {number} cents
 * @param {string} [currency]
 * @param {string} [locale]
 */
export function formatMoney(cents, currency = 'EUR', locale = intlLocale()) {
	const code = /^[A-Z]{3}$/.test(currency) ? currency : 'EUR';
	return formatter('number', locale, {
		style: 'currency',
		currency: code,
		currencyDisplay: 'code'
	}).format(cents / 100);
}

/**
 * A booking's euro amount; a crypto quantity worth less than a cent is
 * `< 0,01 EUR` (in) or `> -0,01 EUR` (out), not `0,00 EUR`, which reads
 * as if the value were missing. A booking kept without a rate says so
 * ("Kurs fehlt"): its 0 cents are no amount, not one below a cent. A fake
 * token's (`token-spam`) needs none: it has no value.
 *
 * @param {Record<string, any>} tx
 * @param {{ kind?: string } | null} [classification]
 */
export function formatTxAmount(tx, classification = null) {
	if (tx.rateMissing) {
		return t(
			classification?.kind === 'token-spam'
				? 'zahlungen.detail.rate.noValue'
				: 'zahlungen.detail.rate.amount'
		);
	}
	const cents = Number(tx.amountCents ?? 0);
	const q = typeof tx.quantity === 'string' ? tx.quantity : '';
	if (cents === 0 && /^-?\d+$/.test(q) && BigInt(q) !== 0n) {
		return BigInt(q) > 0n
			? `< ${formatMoney(1, tx.currency)}`
			: `> ${formatMoney(-1, tx.currency)}`;
	}
	return formatMoney(cents, tx.currency);
}

/**
 * Which way a booking goes: -1, 0 or 1. A crypto amount below a cent is 0
 * euro cents, so its quantity says it (a network fee is out, not in).
 *
 * @param {Record<string, any>} tx
 */
export function txDirection(tx) {
	const cents = Number(tx.amountCents ?? 0);
	if (cents) return Math.sign(cents);
	const q =
		typeof tx.quantity === 'string' && /^-?\d+$/.test(tx.quantity) ? BigInt(tx.quantity) : 0n;
	return q > 0n ? 1 : q < 0n ? -1 : 0;
}

const BERLIN_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' });

/**
 * A booking's day and time in German time with its time zone –
 * `24.11.2026, 14:32 MEZ` – for a block's time (#1037); '' without a time.
 *
 * @param {Record<string, any>} tx
 */
export function formatBookingDateTime(tx) {
	const ms = typeof tx?.bookedAt === 'string' ? Date.parse(tx.bookedAt) : NaN;
	if (!Number.isFinite(ms)) return '';
	return formatter('date', intlLocale(), {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'Europe/Berlin',
		timeZoneName: 'short'
	}).format(ms);
}

/**
 * A booking's time in German time: `14:32`, or `31.08. 01:15` when that is
 * another day than the booking day (a wallet or an exchange books by the UTC
 * day). '' when the source gave no time.
 *
 * @param {Record<string, any>} tx
 */
export function formatBookingTime(tx) {
	const ms = typeof tx?.bookedAt === 'string' ? Date.parse(tx.bookedAt) : NaN;
	if (!Number.isFinite(ms)) return '';
	const locale = intlLocale();
	const time = formatter('date', locale, {
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'Europe/Berlin'
	}).format(ms);
	if (BERLIN_DAY.format(ms) === tx.bookedOn) return time;
	const day = formatter('date', locale, {
		day: '2-digit',
		month: '2-digit',
		timeZone: 'Europe/Berlin'
	}).format(ms);
	return `${day} ${time}`;
}

/**
 * `Geschäftskonto ···1234`, or just `Kraken BTC` for an account without an IBAN.
 *
 * @param {Record<string, any>} account a stored account record
 */
export function accountLabel(account) {
	const last4 = String(account?.ibanLast4 ?? '');
	return `${account?.name ?? ''}${last4 ? ` ···${last4}` : ''}`;
}

/**
 * Accounts in the order a person looks for them: by their label, in the app's
 * language, case and accents aside and numbers as numbers – so the assets of
 * one wallet ("Le Space Ethereum · ALEPH", "· ETH", …) stand together.
 *
 * @template A
 * @param {readonly A[]} accounts
 * @returns {A[]}
 */
export function sortedAccounts(accounts) {
	const collator = new Intl.Collator(intlLocale(), { sensitivity: 'base', numeric: true });
	return [...accounts].sort((x, y) =>
		collator.compare(accountLabel(/** @type {any} */ (x)), accountLabel(/** @type {any} */ (y)))
	);
}

/** `2026-09-22` → `Dienstag, 22.9.2026` */
export function formatDayHeading(/** @type {string} */ isoDate) {
	return formatter('date', intlLocale(), {
		weekday: 'long',
		day: 'numeric',
		month: 'numeric',
		year: 'numeric',
		timeZone: 'UTC'
	}).format(new Date(`${isoDate}T00:00:00Z`));
}

/** `2026-09` → `September 2026` */
export function formatMonth(/** @type {string} */ month) {
	return /^\d{4}-\d{2}$/.test(month)
		? formatter('date', intlLocale(), {
				month: 'long',
				year: 'numeric',
				timeZone: 'UTC'
			}).format(new Date(`${month}-01T00:00:00Z`))
		: 'Ohne Datum';
}

/**
 * `31.08.2026`; in English `31/08/2026`. Documents pass DOCUMENT_LOCALE.
 * No date (a receipt whose date was not read, `''`) is '' – never a thrown
 * RangeError that stops the page from updating.
 *
 * @param {string} isoDate
 * @param {string} [locale]
 */
export function formatDate(isoDate, locale = intlLocale()) {
	if (typeof isoDate !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return '';
	const day = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
	if (Number.isNaN(day.getTime())) return '';
	return formatter('date', locale, {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		timeZone: 'UTC'
	}).format(day);
}

/** @param {{ receiptId?: string | null }} tx */
export function hasReceipt(tx) {
	return Boolean(tx.receiptId);
}

/**
 * @typedef {{ id: string, bookedOn: string, amountCents?: number, counterparty?: string, purpose?: string, receiptId?: string | null }} TxLike
 */

/**
 * Months, newest first, with how many transactions and how many of them have
 * a receipt.
 *
 * @template {TxLike} T
 * @param {T[]} transactions
 * @param {(tx: T) => boolean} [covered] has a receipt or needs none; by default a linked receipt
 * @returns {{ month: string, label: string, count: number, withReceipt: number, coverage: number }[]}
 */
export function monthSummaries(transactions, covered = hasReceipt) {
	/** @type {Map<string, { count: number, withReceipt: number }>} */
	const months = new Map();
	for (const tx of transactions) {
		const month = String(tx.bookedOn ?? '').slice(0, 7) || 'unbekannt';
		const m = months.get(month) ?? { count: 0, withReceipt: 0 };
		m.count++;
		if (covered(tx)) m.withReceipt++;
		months.set(month, m);
	}
	return [...months.entries()]
		.sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
		.map(([month, m]) => ({
			month,
			label: formatMonth(month),
			count: m.count,
			withReceipt: m.withReceipt,
			coverage: m.count ? Math.round((m.withReceipt / m.count) * 100) : 0
		}));
}

/**
 * Transactions grouped by booking day, newest day first; inside a day, the
 * order they came in (newest id first).
 *
 * @template {TxLike} T
 * @param {T[]} transactions
 * @returns {{ day: string, label: string, items: T[] }[]}
 */
export function groupByDay(transactions) {
	/** @type {Map<string, T[]>} */
	const days = new Map();
	for (const tx of transactions) {
		const day = String(tx.bookedOn ?? '');
		const items = days.get(day) ?? [];
		items.push(tx);
		days.set(day, items);
	}
	return [...days.entries()]
		.sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
		.map(([day, items]) => ({
			day,
			label: /^\d{4}-\d{2}-\d{2}$/.test(day) ? formatDayHeading(day) : 'Ohne Datum',
			items: items.sort((x, y) => (x.id < y.id ? 1 : x.id > y.id ? -1 : 0))
		}));
}

/** The ways a person types an amount: `22,42`, `22.42`, `1.439,76`, `1439,76`, `-22,42`. */
function amountSpellings(/** @type {number} */ cents) {
	const abs = Math.abs(cents);
	const euros = Math.floor(abs / 100);
	const rest = String(abs % 100).padStart(2, '0');
	const grouped = euros.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
	const plain = [`${euros},${rest}`, `${euros}.${rest}`, `${grouped},${rest}`];
	return [...plain, ...plain.map((s) => (cents < 0 ? `-${s}` : `+${s}`))];
}

/** The ways a person types a date: `22.9.2026`, `22.09.2026`, `22.09.`, `2026-09-22`. */
function dateSpellings(/** @type {string} */ iso) {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
	if (!m) return [];
	const [, y, mo, d] = m;
	const dn = String(Number(d));
	const mn = String(Number(mo));
	return [iso, `${d}.${mo}.${y}`, `${dn}.${mn}.${y}`, `${d}.${mo}.`, `${dn}.${mn}.`];
}

/**
 * Does a transaction match what was typed into the search box? Name and
 * purpose by substring (case-insensitive); an amount or a date by any of the
 * usual spellings, also as a prefix (`22,4` finds `22,42`).
 *
 * @param {TxLike} tx
 * @param {string} query
 */
export function matchesSearch(tx, query) {
	const q = query.trim().toLowerCase();
	if (!q) return true;
	const texts = [tx.counterparty, tx.purpose].map((s) => String(s ?? '').toLowerCase());
	if (texts.some((t) => t.includes(q))) return true;
	const compact = q.replace(/\s|€|eur/g, '');
	if (/^[+-]?[\d.,]+$/.test(compact)) {
		if (amountSpellings(tx.amountCents ?? 0).some((s) => s.startsWith(compact))) return true;
	}
	return dateSpellings(tx.bookedOn).some((s) => s.startsWith(q));
}

// SEPA tags a bank puts into the raw purpose (DFÜ-Abkommen): `EREF+…` or `EREF: …`.
const SEPA_TAG =
	/(?:^|\s)(EREF|KREF|MREF|CRED|DEBT|COAM|OAMT|SVWZ|ABWA|ABWE|IBAN|BIC|PURP)\s*[:+]\s*/g;

// What GLS appends to an order made in its app: the TAN method, not the purpose.
const TAN_NOISE =
	/(?:^|[\s,;/|-]+)(?:TAN[- ]?(?:Verfahren)?:?\s*)?(?:SecureGo(?:\s*plus)?|pushTAN|chipTAN(?:\s*(?:QR|optisch|manuell|USB|comfort))?|smsTAN|mobileTAN|photoTAN|appTAN)(?=$|[\s,;/|-])/gi;

/** @param {string} text */
function withoutTanNoise(text) {
	return text.replace(TAN_NOISE, '').replace(/\s+/g, ' ').trim();
}

/**
 * The part of a raw purpose a person wants to read: the `SVWZ` value when the
 * bank tags it, otherwise the text in front of the first tag (GLS puts
 * "Kundennummer … Rechnungsnummer …" there and tags only EREF, MREF, CRED,
 * IBAN, BIC). The TAN method GLS appends ("SecureGo plus", "pushTAN",
 * "chipTAN") is dropped. The raw text stays stored: matching needs the
 * references.
 *
 * @param {string | null | undefined} raw
 */
export function displayPurpose(raw) {
	const text = withoutTanNoise(String(raw ?? ''));
	/** @type {{ tag: string, start: number, end: number }[]} */
	const tags = [];
	for (const m of text.matchAll(SEPA_TAG)) {
		tags.push({ tag: m[1], start: m.index, end: m.index + m[0].length });
	}
	if (!tags.length) return text;
	const svwz = tags.findIndex((t) => t.tag === 'SVWZ');
	if (svwz > -1) {
		const value = text.slice(tags[svwz].end, tags[svwz + 1]?.start ?? text.length).trim();
		if (value) return value;
	}
	return text.slice(0, tags[0].start).trim() || text;
}
