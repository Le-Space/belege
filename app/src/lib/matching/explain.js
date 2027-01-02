// "Warum diese Zuordnung?": the stored reasons and score of a match, the rule
// behind a booking that needs no receipt, and the candidates of a question,
// in plain German. The matching itself is deterministic (score.js); these
// lines only say what it counted. Pure, so the sentences are tested.

import { accountLabel, formatDate, formatMoney } from '../bank/format.js';
import { intlLocale, t } from '../i18n/index.js';
import { namedPayment } from './chain-payments.js';
import { POINTS, SURE, LEAD } from './score.js';
import { namedInvoices } from './invoice-refs.js';

/** @typedef {Record<string, any>} Rec */

/** Reason code → the key in POINTS (score.js). */
const POINT_KEY = /** @type {Record<string, keyof typeof POINTS>} */ ({
	amount: 'amount',
	'amount-original': 'amount',
	'amount-converted': 'amountConverted',
	'amount-value': 'amountConverted',
	'crypto-payment': 'namedPayment',
	'invoice-number': 'invoiceNumber',
	'customer-number': 'customerNumber',
	iban: 'iban',
	vendor: 'vendor',
	'vendor-in-purpose': 'vendorInPurpose',
	'vendor-learned': 'vendorLearned',
	date: 'date',
	'far-date': 'farDate',
	'wrong-direction': 'wrongDirection',
	'other-invoice': 'otherInvoice'
});

/**
 * One reason as a phrase, with the value that matched where there is one.
 *
 * @param {string} code a reason from scorePair (`amount`, `invoice-number`, …)
 * @param {{ tx?: Rec | null, receipt?: Rec | null }} [facts]
 * @returns {string | null} null for `manual` (the state says it)
 */
export function reasonPhrase(code, { tx = null, receipt = null } = {}) {
	const vendor = String(receipt?.vendor ?? receipt?.extraction?.vendor ?? '').trim();
	const invoice = String(
		receipt?.invoiceNumber ?? receipt?.extraction?.invoice_number ?? ''
	).trim();
	const customer = String(receipt?.extraction?.customer_number ?? '').trim();
	switch (code) {
		case 'manual':
			return null;
		case 'amount':
			return tx && typeof tx.amountCents === 'number'
				? t('explain.reason.amountValue', {
						amount: formatMoney(tx.amountCents, tx.currency ?? 'EUR')
					})
				: t('explain.reason.amount');
		case 'amount-original': {
			const o = tx?.original;
			const cents = /^-?\d+(?:\.\d{1,2})?$/.test(String(o?.amount ?? '').trim())
				? Math.round(Math.abs(Number(o.amount)) * 100)
				: null;
			return cents !== null
				? t('explain.reason.amountOriginalValue', {
						amount: formatMoney(cents, String(o.currency).toUpperCase())
					})
				: t('explain.reason.amountOriginal');
		}
		case 'amount-converted': {
			// The rate of the booking day it was counted at (fx.js), and how far off.
			const currency = String(
				receipt?.currency ?? receipt?.extraction?.currency ?? ''
			).toUpperCase();
			const kept = tx?.fx?.[currency];
			const rate = Number(kept?.rate);
			const gross = receipt?.extraction?.gross;
			const open =
				typeof receipt?.amountCents === 'number'
					? Math.abs(receipt.amountCents)
					: typeof gross === 'number'
						? Math.round(Math.abs(gross) * 100)
						: null;
			if (!(rate > 0) || typeof tx?.amountCents !== 'number' || !open) {
				return t('explain.reason.amountConverted');
			}
			const converted = Math.round(Math.abs(tx.amountCents) / rate);
			return t('explain.reason.amountConvertedValue', {
				eur: formatMoney(Math.abs(tx.amountCents), 'EUR'),
				amount: formatMoney(converted, currency),
				invoice: formatMoney(open, currency),
				currency,
				rate: rate.toLocaleString(intlLocale(), { maximumFractionDigits: 6 }),
				day: formatDate(String(tx.bookedOn ?? String(kept.at ?? '').slice(0, 10))),
				source:
					String(kept.source ?? 'ecb').toLowerCase() === 'ecb'
						? t('explain.reason.ecb')
						: String(kept.source).toUpperCase(),
				diff: ((Math.abs(converted - open) / open) * 100).toLocaleString(intlLocale(), {
					maximumFractionDigits: 1
				})
			});
		}
		case 'amount-value': {
			// Our invoice paid on a chain: what came in was worth about what the page asked for.
			const named = receipt && tx ? namedPayment(receipt, tx) : null;
			return named && tx && typeof tx.amountCents === 'number'
				? t('explain.reason.amountValueNear', {
						worth: formatMoney(Math.abs(tx.amountCents), tx.currency ?? 'EUR'),
						invoice: formatMoney(named.cents, receipt?.currency ?? 'EUR')
					})
				: t('explain.reason.amount-value');
		}
		case 'invoice-number':
			return invoice
				? t('explain.reason.invoiceValue', { number: invoice })
				: t('explain.reason.invoice');
		case 'customer-number':
			return customer
				? t('explain.reason.customerValue', { number: customer })
				: t('explain.reason.customer');
		case 'vendor':
			return vendor ? t('explain.reason.vendorValue', { vendor }) : t('explain.reason.vendor');
		case 'vendor-learned':
			return vendor
				? t('explain.reason.vendorLearnedValue', {
						vendor,
						counterparty: String(tx?.counterparty ?? '').trim()
					})
				: t('explain.reason.vendorLearned');
		case 'vendor-in-purpose':
			return vendor
				? t('explain.reason.vendorInPurposeValue', { vendor })
				: t('explain.reason.vendorInPurpose');
		case 'other-invoice': {
			const named = namedInvoices(tx?.purpose).map((n) => n.text);
			return named.length && invoice
				? t('explain.reason.otherInvoiceValue', { named: named.join(', '), number: invoice })
				: t('explain.reason.other-invoice');
		}
		case 'amount-differs': {
			const gross = receipt?.extraction?.gross;
			const cents =
				typeof receipt?.amountCents === 'number'
					? receipt.amountCents
					: typeof gross === 'number'
						? Math.round(gross * 100)
						: null;
			return cents !== null && typeof tx?.amountCents === 'number'
				? t('explain.reason.amountDiffersValue', {
						paid: formatMoney(Math.abs(tx.amountCents), tx.currency ?? 'EUR'),
						invoice: formatMoney(Math.abs(cents), receipt?.currency ?? tx.currency ?? 'EUR')
					})
				: t('explain.reason.amount-differs');
		}
		case 'iban':
		case 'instalment':
		case 'remaining-amount':
		case 'date':
		case 'far-date':
		case 'wrong-direction':
		case 'crypto-payment':
		case 'crypto-hash':
		case 'crypto-address':
		case 'crypto-amount':
		case 'swap-receipt':
			return t(`explain.reason.${code}`);
		default:
			return code;
	}
}

/**
 * The reasons joined, the way the app says them.
 *
 * @param {string[] | null | undefined} reasons
 * @param {{ tx?: Rec | null, receipt?: Rec | null }} [facts]
 */
export function reasonsText(reasons, facts = {}) {
	return (reasons ?? [])
		.map((code) => reasonPhrase(code, facts))
		.filter(Boolean)
		.join(' · ');
}

/**
 * "Betrag gleich (-15,46 EUR) · Rechnungsnummer 082001098720 im
 * Verwendungszweck · Anbieter Hetzner · Datum passt – 140 Punkte,
 * automatisch zugeordnet".
 *
 * @param {Rec} match a matches record: score, reasons, state
 * @param {{ tx?: Rec | null, receipt?: Rec | null }} [facts]
 */
export function matchLine(match, facts = {}) {
	const reasons = Array.isArray(match.reasons) ? match.reasons : [];
	const byHand = reasons.includes('manual');
	const how =
		match.state === 'auto'
			? t('explain.how.auto')
			: byHand
				? t('explain.how.manual')
				: t('explain.how.confirmed');
	const what = reasonsText(reasons, facts);
	const points =
		typeof match.score === 'number' ? t('explain.points', { score: match.score }) : null;
	const tail = [points, how].filter(Boolean).join(', ');
	return what ? `${what} – ${tail}` : tail;
}

/**
 * The points behind a score, for the technical view:
 * "Betrag +40 · Rechnungsnummer +50 · … = 140 Punkte".
 *
 * @param {string[] | null | undefined} reasons
 * @param {number | null | undefined} score
 */
export function pointsBreakdown(reasons, score) {
	const parts = (reasons ?? [])
		.filter((code) => code in POINT_KEY)
		.map((code) => {
			const p = POINTS[POINT_KEY[code]];
			return `${t(`matching.reason.${code}`)} ${p > 0 ? '+' : '−'}${Math.abs(p)}`;
		});
	if (!parts.length) return '';
	return `${parts.join(' · ')} = ${t('explain.points', {
		score: typeof score === 'number' ? score : parts.length
	})}`;
}

/** The thresholds, for the technical view. */
export function thresholdsText() {
	return t('explain.thresholds', { sure: SURE, lead: LEAD });
}

/** `n1u6tl…w6d0y`: an address short enough for a sentence. @param {string} address */
const shortAddress = (address) =>
	address.length > 16 ? `${address.slice(0, 8)}…${address.slice(-6)}` : address;

const FIELD_KEY = /** @type {Record<string, string>} */ ({
	counterparty: 'explain.field.counterparty',
	purpose: 'explain.field.purpose',
	any: 'explain.field.any'
});

/** `2025-12` → ` für 12/2025`, `2025-Q4` → ` für Q4/2025`, `2024` → ` für 2024`; none → ''. @param {unknown} p */
function periodText(p) {
	const s = String(p ?? '');
	if (!s) return '';
	const month = /^(\d{4})-(\d{2})$/.exec(s);
	const quarter = /^(\d{4})-Q([1-4])$/.exec(s);
	const shown = month ? `${month[2]}/${month[1]}` : quarter ? `Q${quarter[2]}/${quarter[1]}` : s;
	return t('explain.rule.period', { period: shown });
}

/**
 * Why a booking needs no receipt: the rule that applied, in words.
 *
 * @param {import('./classify.js').Classification | null | undefined} c
 * @param {{ accounts?: Rec[], noReceipt?: { reason?: string } | null }} [context]
 * @returns {string | null}
 */
export function classificationLine(c, { accounts = [], noReceipt = null } = {}) {
	if (noReceipt) {
		return t('explain.rule.noReceipt', { reason: noReceipt.reason || t('explain.rule.noReason') });
	}
	if (!c) return null;
	switch (c.kind) {
		case 'own-transfer': {
			if (c.via === 'counter-booking' || c.via === 'reference') {
				const other = accounts.find((a) => a.id === c.counterAccountId);
				return t('explain.rule.ownCounter', {
					account: other ? `${accountLabel(other)}` : t('explain.rule.otherAccount'),
					date: c.counterDay ? formatDate(c.counterDay) : '?',
					sign: c.sign ?? ''
				});
			}
			if (c.via === 'manual') {
				const other = accounts.find((a) => a.id === c.counterAccountId);
				return t('explain.rule.ownManual', {
					account: other ? accountLabel(other) : t('explain.rule.otherAccount'),
					date: c.counterDay ? formatDate(c.counterDay) : '?'
				});
			}
			if (c.via === 'bridge') {
				const other = accounts.find((a) => a.id === c.counterAccountId);
				return t('explain.rule.ownBridge', {
					account: other ? accountLabel(other) : t('explain.rule.otherAccount'),
					date: c.counterDay ? formatDate(c.counterDay) : '?'
				});
			}
			if (c.via === 'own-address' && c.chain) {
				const other = accounts.find((a) => a.id === c.counterAccountId);
				return t('explain.rule.ownIbc', {
					address: shortAddress(c.address ?? ''),
					account: other ? accountLabel(other) : t('explain.rule.otherAccount')
				});
			}
			if (c.via === 'own-address') {
				const other = accounts.find((a) => a.id === c.counterAccountId);
				return t('explain.rule.ownAddress', {
					address: shortAddress(c.address ?? ''),
					account: other ? accountLabel(other) : t('explain.rule.otherAccount')
				});
			}
			if (c.via === 'company') {
				return t('explain.rule.ownCompany', { company: c.company ?? '' });
			}
			// Confirmed by a person, the other account not in the books (#29).
			if (c.via === 'one-sided') {
				return c.company
					? t('explain.rule.ownOneSidedCompany', { company: c.company })
					: t('explain.rule.ownOneSided', { sign: c.sign ?? '' });
			}
			if (c.via === 'payment-contract') {
				return t('explain.rule.ownPaymentContract', {
					account: c.account ?? '1360',
					name: c.company ?? '',
					address: shortAddress(c.address ?? '')
				});
			}
			if (c.via === 'custodian') {
				return t('explain.rule.ownCustodian', {
					name: c.company ?? '',
					address: shortAddress(c.address ?? '')
				});
			}
			// A credit card settled from the bank (#382).
			if (c.via === 'card') {
				const card = accounts.find((a) => a.id === c.counterAccountId);
				const line = t('explain.rule.ownCard', {
					account: card ? accountLabel(card) : `···${c.ibanLast4 ?? ''}`
				});
				return c.counterBookingId
					? `${line} ${t('explain.rule.ownIbanFound', { date: c.counterDay ? formatDate(c.counterDay) : '?' })}`
					: line;
			}
			if (c.via === 'card-settlement') return t('explain.rule.ownCardSettlement');
			const own = accounts.find(
				(a) => String(a.ibanLast4 ?? '').toUpperCase() === String(c.ibanLast4 ?? '').toUpperCase()
			);
			const account = own ? `${accountLabel(own)}` : `···${c.ibanLast4 ?? ''}`;
			const other = c.counterBookingId ? accounts.find((a) => a.id === c.counterAccountId) : null;
			const line = t(c.via === 'mirrored' ? 'explain.rule.ownMirrored' : 'explain.rule.ownIban', {
				account: other ? accountLabel(other) : account
			});
			// Issue #176: where the other side is, or that it is missing on an account in the books.
			if (c.counterBookingId) {
				return `${line} ${t('explain.rule.ownIbanFound', { date: c.counterDay ? formatDate(c.counterDay) : '?' })}`;
			}
			return c.counterMissing ? `${line} ${t('explain.rule.ownIbanMissing')}` : line;
		}
		case 'bank-fee':
			if (c.via === 'exchange-fee') return t('explain.rule.exchangeFee');
			if (c.via === 'network-fee' && c.storage)
				return t(
					c.storage === 'swap'
						? 'explain.rule.storageSwap'
						: c.storage === 'transfer'
							? 'explain.rule.storageTransfer'
							: c.storage === 'receipt'
								? 'explain.rule.storageReceipt'
								: 'explain.rule.storageAlone'
				);
			if (c.via === 'network-fee') return t('explain.rule.networkFee');
			if (c.via === 'bank-code') return t('explain.rule.bankFeeCode', { code: c.bankCode ?? '' });
			if (c.via === 'fee-words') return t('explain.rule.bankFeeWords', { word: c.feeWord ?? '' });
			if (c.via === 'learned') return t('explain.rule.bankFeeLearned');
			return t('explain.rule.bankFee', { type: c.bookingType ?? '' });
		case 'loan':
			if (c.part === 'interest')
				return t(
					c.via === 'manual' ? 'explain.rule.loanInterestMarked' : 'explain.rule.loanInterest',
					{
						name: c.lender ?? ''
					}
				);
			if (c.via === 'manual') return t('explain.rule.loanMarked', { name: c.lender ?? '' });
			if (c.via === 'lender') return t('explain.rule.loanLender', { name: c.lender ?? '' });
			return t('explain.rule.loan');
		// Wages, payroll taxes, contributions, tax payments (#233, payroll.js).
		case 'wage':
			return t(c.via === 'employee' ? 'explain.rule.wageEmployee' : 'explain.rule.wageWords', {
				employee: c.employee ?? '',
				period: periodText(c.period)
			});
		case 'payroll-tax':
			return t('explain.rule.payrollTax', { period: periodText(c.period) });
		case 'social-security':
			return t('explain.rule.social', {
				counterparty: c.insurer ?? '',
				period: periodText(c.period)
			});
		case 'tax-payment':
			return t('explain.rule.tax', {
				tax: t(`explain.rule.taxName.${c.tax ?? 'other'}`),
				office: t(c.via === 'tax-number' ? 'explain.rule.taxNumber' : 'explain.rule.taxOffice'),
				period: periodText(c.period)
			});
		case 'refund': {
			const other = accounts.find((a) => a.id === c.counterAccountId);
			return t(c.role === 'charge' ? 'explain.rule.refunded' : 'explain.rule.refundOf', {
				date: c.counterDay ? formatDate(c.counterDay) : '?',
				account: other ? accountLabel(other) : t('explain.rule.otherAccount'),
				how: c.via === 'manual' ? t('explain.rule.refundManual') : t('explain.rule.refundAuto')
			});
		}
		case 'prepaid-topup':
			if (c.via === 'aleph-purchase') {
				return t('explain.rule.alephPurchase', {
					credits: new Intl.NumberFormat(intlLocale()).format(c.credits ?? 0),
					address: shortAddress(String(c.address ?? ''))
				});
			}
			return t('explain.rule.prepaidTopup', { vendor: c.vendor ?? '' });
		case 'crypto-stake':
			return t('explain.rule.staking');
		case 'crypto-swap': {
			const other = accounts.find((a) => a.id === c.counterAccountId);
			const account = other ? accountLabel(other) : t('explain.rule.otherAccount');
			const date = c.counterDay ? formatDate(c.counterDay) : '?';
			if (c.via === 'manual') return t('explain.rule.swapManual', { account, date });
			if (c.via !== 'cross-chain') return t('explain.rule.swap');
			if (c.targetMissing) {
				return t('explain.rule.swapCrossMissing', { address: shortAddress(c.receiver ?? '') });
			}
			if (c.counterBookingId) {
				return t(
					c.role === 'arrival' ? 'explain.rule.swapCrossArrival' : 'explain.rule.swapCross',
					{
						account,
						date
					}
				);
			}
			if (!c.candidates && c.searchedOn) {
				return t('explain.rule.swapCrossSearched', {
					address: shortAddress(c.receiver ?? ''),
					date: formatDate(c.searchedOn)
				});
			}
			return t(c.candidates ? 'explain.rule.swapCrossMany' : 'explain.rule.swapCrossNone', {
				address: shortAddress(c.receiver ?? ''),
				count: c.candidates ?? 0
			});
		}
		case 'token-burn':
			return t('explain.rule.tokenBurn');
		case 'token-migration': {
			const other = accounts.find((a) => a.id === c.counterAccountId);
			return t('explain.rule.tokenMigration', {
				account: other ? accountLabel(other) : t('explain.rule.otherAccount'),
				date: c.counterDay ? formatDate(c.counterDay) : '?'
			});
		}
		case 'token-spam':
			return t(c.via === 'manual' ? 'explain.rule.tokenSpamMarked' : 'explain.rule.tokenSpam');
		case 'before-takeover':
			return t('explain.rule.beforeTakeover');
		case 'takeover':
			return t('explain.rule.takeover');
		case 'crypto-dust':
			return c.lookalike
				? t('explain.rule.dustLookalike', { known: c.lookalike })
				: t('explain.rule.dust');
		case 'crypto-reward':
			return t('explain.rule.cryptoReward');
		case 'rule-ignore':
		case 'rule-private':
			if (c.via === 'address') {
				return t('explain.rule.addressPrivate', {
					name: c.reason ?? '',
					address: shortAddress(c.address ?? '')
				});
			}
			return t(c.kind === 'rule-private' ? 'explain.rule.private' : 'explain.rule.ignore', {
				field: t(FIELD_KEY[c.ruleField ?? 'counterparty'] ?? FIELD_KEY.counterparty),
				contains: c.ruleContains ?? c.reason ?? '',
				reason: c.reason ?? ''
			});
		default:
			return null;
	}
}

/**
 * A question's candidate: "70 Punkte: Betrag gleich (-52,59 EUR) · Anbieter
 * Stromwerk · Datum passt".
 *
 * @param {{ score: number, reasons: string[] }} candidate
 * @param {{ tx?: Rec | null, receipt?: Rec | null }} [facts]
 */
export function candidateLine(candidate, facts = {}) {
	const what = reasonsText(candidate.reasons, facts);
	const points = t('explain.points', { score: candidate.score });
	return what ? `${points}: ${what}` : points;
}
