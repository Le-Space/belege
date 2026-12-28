// The people who lend the company money (#1258): a shareholder, mostly. One
// sealed setting, `loans`: the lenders a person set up – a name, and where
// their money comes from and goes back to (their own IBANs, their own wallet
// addresses) – and, on a booking, the person's word that it belongs to a
// lender's loan (`tx.loan`, mark.js).
//
// A lender's accounts recognise nothing by themselves: the same person is
// paid a wage and gets outlays back. A booking with a known lender is a loan
// movement only when its purpose says so (classify.js), or when a person
// marks it.
//
// A loan that began before the books did has an opening balance: the
// principal owed at the end of a day, with where the figure comes from. It
// replaces every loan booking up to that day (timeline.js) and is no booking
// of any year: the ledger's own opening balance carries it. Principal only –
// interest of earlier years that is still owed is not part of it. Pure.

import { compactIban } from '../matching/normalize.js';
import { cleanDay, cleanDayCount, cleanPercent, cleanRates } from './rates.js';

/**
 * @typedef {object} LoanOpening the principal carried over from before the books
 * @property {number} cents what was owed at the end of `date`, above zero
 * @property {string} date YYYY-MM-DD: the balance stands for the end of this day
 * @property {string} source where the figure comes from, e.g. the annual accounts of the year before
 */

/**
 * @typedef {object} Lender
 * @property {string} id
 * @property {number} number counted from 1, never reused: part of the loan account's document number
 * @property {string} name
 * @property {string[]} ibans the lender's own accounts, compact
 * @property {string[]} addresses the lender's own wallet addresses, as written
 * @property {import('./rates.js').LoanRate[]} rates the lender's own rates, each valid from a day (rates.js)
 * @property {import('./rates.js').DayCount} dayCount how the interest days are counted
 * @property {LoanOpening | null} [opening] the balance carried over from before the books; without: none
 */

/**
 * @typedef {object} LoanSettings
 * @property {Lender[]} lenders
 * @property {string | null} defaultPercent the default rate per year (`'2.5'`, `'0'` interest-free); null: none
 */

/** @param {unknown} v */
const text = (v) => String(v ?? '').trim();

/** @param {unknown} v @param {(s: string) => string} each */
function list(v, each) {
	/** @type {string[]} */
	const out = [];
	for (const item of Array.isArray(v) ? v : []) {
		const s = each(text(item));
		if (s && !out.includes(s)) out.push(s);
	}
	return out;
}

/**
 * An opening balance as stored or typed: whole cents above zero and a day.
 * Null for anything else – no opening balance.
 *
 * @param {unknown} value
 * @returns {LoanOpening | null}
 */
export function cleanOpening(value) {
	const v = /** @type {any} */ (value);
	const cents = Number(v?.cents);
	const date = cleanDay(v?.date);
	if (!Number.isSafeInteger(cents) || cents <= 0 || !date) return null;
	return { cents, date, source: text(v?.source).replace(/\s+/g, ' ').slice(0, 200) };
}

/**
 * What is written for cleaned settings: the fields this version knows, laid
 * over what is stored – a field another version of the app wrote, on the
 * record or on a lender, stays.
 *
 * @param {unknown} stored the stored `loans` value
 * @param {LoanSettings} next
 * @returns {Record<string, any>}
 */
export function keepUnknown(stored, next) {
	const raw =
		stored && typeof stored === 'object' ? /** @type {Record<string, any>} */ (stored) : {};
	/** @type {Map<string, any>} */
	const byId = new Map();
	for (const l of Array.isArray(raw.lenders) ? raw.lenders : []) {
		const id = text(l?.id);
		if (id && !byId.has(id)) byId.set(id, l);
	}
	return {
		...raw,
		...next,
		// A lender without an opening balance has no such field: said, so one taken away is gone.
		lenders: next.lenders.map((l) => ({
			...(byId.get(l.id) ?? {}),
			...l,
			opening: l.opening ?? null
		}))
	};
}

/**
 * The lenders' opening balances as a part of an export's shape (export/
 * record.js): '' while no lender has one, so an export from before them
 * compares as unchanged; else one entry per lender with one.
 *
 * @param {Lender[]} lenders
 */
export function loanOpeningsShape(lenders) {
	const parts = lenders
		.filter((l) => l.opening)
		.map((l) => `${l.number}:${l.opening?.date}:${l.opening?.cents}`);
	return parts.length ? `/${parts.join(',')}` : '';
}

/**
 * The stored `loans` value, cleaned: lenders without a name or an id are
 * dropped, numbers are unique.
 *
 * @param {unknown} value
 * @returns {LoanSettings}
 */
export function cleanLoanSettings(value) {
	const raw = /** @type {any} */ (value)?.lenders;
	/** @type {Lender[]} */
	const lenders = [];
	const ids = new Set();
	const numbers = new Set();
	for (const l of Array.isArray(raw) ? raw : []) {
		const id = text(l?.id);
		const name = text(l?.name).slice(0, 120);
		const number = Number(l?.number);
		if (!id || !name || ids.has(id)) continue;
		if (!Number.isInteger(number) || number < 1 || numbers.has(number)) continue;
		ids.add(id);
		numbers.add(number);
		const opening = cleanOpening(l?.opening);
		lenders.push({
			id,
			number,
			name,
			ibans: list(l?.ibans, (s) => compactIban(s)),
			addresses: list(l?.addresses, (s) => s.slice(0, 200)),
			rates: cleanRates(l?.rates),
			dayCount: cleanDayCount(l?.dayCount),
			...(opening ? { opening } : {})
		});
	}
	return { lenders, defaultPercent: cleanPercent(/** @type {any} */ (value)?.defaultPercent) };
}

/**
 * The settings with one more lender; the same settings when the name is
 * empty. A lender of that name (case and spaces aside) is not added twice.
 *
 * @param {unknown} value the stored `loans` value
 * @param {string} name
 * @param {() => string} [newId]
 * @returns {{ settings: LoanSettings, lender: Lender | null }}
 */
export function addLender(value, name, newId = () => crypto.randomUUID()) {
	const settings = cleanLoanSettings(value);
	const clean = text(name).replace(/\s+/g, ' ').slice(0, 120);
	if (!clean) return { settings, lender: null };
	const same = settings.lenders.find((l) => words(l.name).join(' ') === words(clean).join(' '));
	if (same) return { settings, lender: same };
	const lender = {
		id: newId(),
		number: settings.lenders.reduce((n, l) => Math.max(n, l.number), 0) + 1,
		name: clean,
		ibans: [],
		addresses: [],
		rates: [],
		dayCount: cleanDayCount(null)
	};
	return { settings: { ...settings, lenders: [...settings.lenders, lender] }, lender };
}

/**
 * @typedef {object} LenderFields what a form may change of a lender; a field left out stays as stored
 * @property {string} [name]
 * @property {string[]} [ibans]
 * @property {string[]} [addresses]
 * @property {unknown} [rates]
 * @property {unknown} [dayCount]
 * @property {unknown} [opening] null takes the opening balance away
 */

/**
 * The settings with one lender changed: of the name, the own IBANs and
 * wallet addresses, the own rates, the day count and the opening balance
 * those handed in. The id and the number stay. Null when there is no such
 * lender, the name is empty, or another lender has that name.
 *
 * @param {unknown} value the stored `loans` value
 * @param {string} id
 * @param {LenderFields} fields
 * @returns {LoanSettings | null}
 */
export function updateLender(value, id, fields) {
	const settings = cleanLoanSettings(value);
	const lender = settings.lenders.find((l) => l.id === id);
	if (!lender) return null;
	const name = fields.name === undefined ? lender.name : text(fields.name).replace(/\s+/g, ' ');
	if (!name) return null;
	const key = words(name).join(' ');
	if (settings.lenders.some((l) => l.id !== id && words(l.name).join(' ') === key)) return null;
	return cleanLoanSettings({
		...settings,
		lenders: settings.lenders.map((l) =>
			l.id === id
				? {
						...l,
						name,
						ibans: fields.ibans ?? l.ibans,
						addresses: fields.addresses ?? l.addresses,
						rates: fields.rates ?? l.rates,
						dayCount: fields.dayCount ?? l.dayCount,
						opening: fields.opening === undefined ? l.opening : fields.opening
					}
				: l
		)
	});
}

/**
 * What a form changed of a lender: the fields of `fields` that differ from
 * `before`, the lender as the form read them. Saved alone (mark.js
 * saveLender), a field another device changed meanwhile stays. All of
 * `fields` when they cannot be compared (no name).
 *
 * @param {Lender} before
 * @param {LenderFields} fields as typed
 * @returns {LenderFields}
 */
export function lenderChanges(before, fields) {
	/** @param {Record<string, any>} l */
	const clean = (l) =>
		/** @type {Record<string, any> | undefined} */ (cleanLoanSettings({ lenders: [l] }).lenders[0]);
	const was = clean(before);
	const now = clean({
		...before,
		...fields,
		...(fields.name === undefined ? {} : { name: text(fields.name).replace(/\s+/g, ' ') })
	});
	if (!was || !now) return fields;
	/** @type {Record<string, any>} */
	const out = {};
	for (const [k, v] of Object.entries(fields))
		if (JSON.stringify(now[k]) !== JSON.stringify(was[k])) out[k] = v;
	return out;
}

/**
 * The settings with another default rate; `''` takes it away. Null when what
 * was typed is no rate.
 *
 * @param {unknown} value the stored `loans` value
 * @param {unknown} percent
 * @returns {LoanSettings | null}
 */
export function withDefaultRate(value, percent) {
	const settings = cleanLoanSettings(value);
	if (String(percent ?? '').trim() === '') return { ...settings, defaultPercent: null };
	const clean = cleanPercent(percent);
	return clean === null ? null : { ...settings, defaultPercent: clean };
}

/** @param {unknown} s */
function words(s) {
	return String(s ?? '')
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.split(/[^a-z0-9]+/)
		.filter(Boolean);
}

/**
 * The lender on a booking's other side: by their IBAN, by their wallet
 * address, else by their name – every word of it in the counterparty, so
 * "Mustermann, Erika" is "Erika Mustermann". Null when none or several fit.
 *
 * @param {Record<string, any>} tx
 * @param {Lender[]} lenders
 * @returns {Lender | null}
 */
export function lenderOf(tx, lenders) {
	if (!lenders.length) return null;
	const iban = compactIban(tx.counterpartyIban);
	const address = text(tx.counterpartyAddress).toLowerCase();
	const exact = lenders.filter(
		(l) =>
			(iban && l.ibans.includes(iban)) ||
			(address && l.addresses.some((a) => a.toLowerCase() === address))
	);
	if (exact.length) return exact.length === 1 ? exact[0] : null;
	const hay = new Set(words(tx.counterparty));
	if (!hay.size) return null;
	const named = lenders.filter((l) => {
		const w = words(l.name);
		return w.length > 0 && w.every((x) => hay.has(x));
	});
	return named.length === 1 ? named[0] : null;
}

/**
 * The person's word on a booking: it belongs to this lender's loan. Money in
 * is a payout of the loan to the company, money out a repayment – or, where
 * the person said so, a payment of interest, which pays off no loan; or both
 * in one transfer, with the part that is interest in cents.
 *
 * @param {Record<string, any> | null | undefined} tx
 * @returns {{ lenderId: string, interest: boolean, interestCents: number } | null}
 *   `interest`: the whole payment is interest; `interestCents`: the part of a payment that
 *   is interest while the rest pays the loan back – 0 for none
 */
export function loanMark(tx) {
	const id = text(tx?.loan?.lenderId);
	if (!id) return null;
	const out = loanDirection(/** @type {Record<string, any>} */ (tx)) === 'repayment';
	const interest = out && tx?.loan?.part === 'interest';
	return {
		lenderId: id,
		interest,
		interestCents:
			interest || !out ? 0 : splitInterestCents(tx?.amountCents, tx?.loan?.interestCents)
	};
}

/**
 * The interest part of a payment that pays both, as it may stand: whole
 * cents, more than nothing and less than the payment. 0 for anything else.
 *
 * @param {unknown} amountCents the payment, signed: money out
 * @param {unknown} interestCents without sign
 */
export function splitInterestCents(amountCents, interestCents) {
	const amount = Number(amountCents);
	const part = Number(interestCents);
	if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(part)) return 0;
	return amount < 0 && part > 0 && part < -amount ? part : 0;
}

/**
 * Whether a loan booking pays interest rather than the loan back: the
 * classifier's word (`part: 'interest'`, matching/classify.js).
 *
 * @param {{ kind?: string, part?: string } | null | undefined} classification
 */
export const isInterestPayment = (classification) =>
	classification?.kind === 'loan' && classification.part === 'interest';

/**
 * A loan booking's two parts in signed cents: what changes the loan's
 * balance, and what pays interest (0 or negative). A whole payment of
 * interest has no principal; a payment marked with its interest part has
 * both, and they add up to it.
 *
 * @param {Record<string, any>} tx
 * @param {{ kind?: string, part?: string, interestCents?: number } | null | undefined} classification
 * @returns {{ principal: number, interest: number }}
 */
export function loanParts(tx, classification) {
	const amount = Number(tx.amountCents ?? 0);
	if (isInterestPayment(classification)) return { principal: 0, interest: amount };
	const part =
		classification?.kind === 'loan' ? splitInterestCents(amount, classification.interestCents) : 0;
	return { principal: amount + part, interest: -part };
}

/**
 * Which way a loan movement goes, from the company's side.
 *
 * @param {Record<string, any>} tx
 * @returns {'payout' | 'repayment'}
 */
export function loanDirection(tx) {
	const amount = Number(tx.amountCents ?? 0);
	if (amount !== 0) return amount > 0 ? 'payout' : 'repayment';
	// Not valued yet (no rate): the units say which way.
	return String(tx.quantity ?? '').startsWith('-') ? 'repayment' : 'payout';
}
