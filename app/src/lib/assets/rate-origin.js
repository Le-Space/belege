// Where a rate entered by hand comes from: kept beside the rate, as
// `valuation.origin`, so an audit can trace it.
//
//   from   what kind of source: an exchange's price, a rate service, a
//          contract or earlier bookkeeping, a trade, other
//   note   which one, in the person's words; required
//   kind   the price's kind, where the person says it: at the time of the
//          payment, first of the day, daily average, close
//   link   an https page that shows it, optional
//
// Inside the valuation on purpose: an app version that does not know the
// field keeps the valuation as a whole (a sync) or replaces it as a whole (a
// new rate), so an origin never ends up beside a rate it does not belong to.
//
// The text is a person's and comes from other devices too: it is read through
// `rateOriginOf` everywhere, which limits it and drops what is no https link,
// and it is only ever rendered as text.

import { t as say } from '../i18n/index.js';

export const RATE_ORIGINS = /** @type {const} */ ([
	'exchange',
	'service',
	'contract',
	'trade',
	'other'
]);
export const RATE_KINDS = /** @type {const} */ (['moment', 'open', 'average', 'close']);
export const NOTE_MAX = 200;
export const LINK_MAX = 500;

/**
 * @typedef {object} RateOrigin
 * @property {typeof RATE_ORIGINS[number]} from
 * @property {string} note
 * @property {typeof RATE_KINDS[number]} [kind]
 * @property {string} [link]
 */

/** One line, without control and invisible formatting characters. @param {unknown} v */
const line = (v) =>
	typeof v === 'string'
		? v
				.replace(/\p{Cc}+/gu, ' ')
				.replace(/\p{Cf}+/gu, '')
				.replace(/\s+/g, ' ')
				.trim()
		: '';

/** A stored text, no longer than `max`, no half character at its end. @param {unknown} v @param {number} max */
const cut = (v, max) =>
	line(v)
		.slice(0, max)
		.replace(/\p{Cs}/gu, '')
		.trim();

/**
 * An https address without a user name or password in it, or null.
 *
 * @param {unknown} v
 */
function httpsLink(v) {
	const s = line(v);
	if (!s || s.length > LINK_MAX) return null;
	try {
		const url = new URL(s);
		if (url.protocol !== 'https:' || url.username || url.password) return null;
		return url.href.length <= LINK_MAX ? url.href : null;
	} catch {
		return null;
	}
}

/** @param {RateOrigin['from']} from @param {string} note @param {unknown} kind @param {string | null} link */
const origin = (from, note, kind, link) =>
	/** @type {RateOrigin} */ ({
		from,
		note,
		...(RATE_KINDS.includes(/** @type {any} */ (kind)) ? { kind } : {}),
		...(link ? { link } : {})
	});

/**
 * What a person typed, checked; says what is missing or wrong.
 *
 * @param {unknown} input `{ from, note, kind?, link? }`
 * @returns {RateOrigin}
 */
export function parseRateOrigin(input) {
	const v = /** @type {Record<string, unknown>} */ (input ?? {});
	const from = /** @type {RateOrigin['from']} */ (v.from);
	if (!RATE_ORIGINS.includes(from)) throw new Error(say('messages.booking.originFrom'));
	const note = line(v.note);
	if (!note) throw new Error(say('messages.booking.originNote'));
	if (note.length > NOTE_MAX)
		throw new Error(say('messages.booking.originNoteLong', { max: NOTE_MAX }));
	const link = httpsLink(v.link);
	if (line(v.link) && !link) throw new Error(say('messages.booking.originLink'));
	return origin(from, note, v.kind, link);
}

/**
 * The origin a stored valuation names, or null: only a rate by hand has one.
 * A take-over's value by hand keeps its reason (takeover/takeover.js), which
 * says the same.
 *
 * @param {Record<string, any> | null | undefined} valuation
 * @returns {RateOrigin | null}
 */
export function rateOriginOf(valuation) {
	if (valuation?.source !== 'manual') return null;
	const v = valuation.origin;
	const note = cut(v?.note, NOTE_MAX);
	if (note)
		return origin(
			RATE_ORIGINS.includes(v.from) ? v.from : 'other',
			note,
			v.kind,
			httpsLink(v.link)
		);
	const reason = cut(valuation.reason, 400);
	return reason ? origin('other', reason, null, null) : null;
}

/**
 * Whether a booking stands at a rate by hand that does not say where it is from.
 *
 * @param {Record<string, any> | null | undefined} tx
 */
export const lacksRateOrigin = (tx) =>
	Boolean(
		tx &&
			!tx.deleted &&
			!tx.rateMissing &&
			tx.valuation?.source === 'manual' &&
			!rateOriginOf(tx.valuation)
	);

/**
 * `Börse: Musterbörse · Tagesschluss`; `other` is its note alone.
 *
 * @param {RateOrigin} o
 * @param {(key: string) => string} [t] `tDocument` for a German document
 */
export const rateOriginText = (o, t = say) =>
	[
		o.from === 'other' ? o.note : `${t(`assets.origin.from.${o.from}`)}: ${o.note}`,
		o.kind ? t(`assets.origin.kind.${o.kind}`) : ''
	]
		.filter(Boolean)
		.join(' · ');
