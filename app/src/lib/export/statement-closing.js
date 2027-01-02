// The closing part of a statement: what stands below the bookings, as small
// sums that can be followed line by line. Data only; statement-pdf.js draws it.
//
// - Quantity (a euro account: its balance): opening + in − out = closing,
//   compared with what the source reports.
// - Book value in euros, a year of a crypto account: opening + additions
//   ± own transfers − disposals, at cost, ± the shift between the accounts of
//   a shared pool ± write-down = closing (year-carrying.js). A bank account in
//   another currency: opening + in − out at the days' rates.
// - Realised result: value of the disposals − what they had cost.
// - Value at the balance-sheet date: quantity × closing rate, and where the
//   value to recognise stands.
// - Notes, numbered, only those that apply.
//
// Every line of a sum carries its exact figure (`value`) beside the text, and
// a block's lines add up to its result to the cent and the smallest unit
// (statement-closing.spec.js checks it on every kind of statement). What is
// not known is said in words: no guessed figure, and no 0 for a holding.
//
// The document says what is, not how the app is used: why a rate is missing
// is told to the person before the file is made (year-valuation.js
// `unvaluedStatements`).

/* eslint-disable belege/no-german -- a PDF for German bookkeeping stays German (#192) */

import { formatDate } from '../bank/format.js';
import { DOCUMENT_LOCALE } from '../i18n/index.js';
import { formatQuantity } from '../assets/quantity.js';
import { formatRate } from '../assets/valuation.js';
import { marketCents } from '@le-space/holdings/value';
import { localTime, poolDetail, SOURCE } from '../holdings/rate-text.js';
import { amount } from './datev.js';

/** @typedef {import('./statement.js').Statement} Statement */

/**
 * @typedef {object} Line one line of a block
 * @property {'' | '+' | '−' | '×' | '='} sign how the line enters the sum
 * @property {string} label
 * @property {string} figure '' for a line of words only
 * @property {bigint} [value] the exact figure, signed as it enters the sum: cents or smallest units
 * @property {string} [aside] a few words beside the figure
 * @property {number[]} [notes] the notes that explain it
 * @property {boolean} [result] the result: bold, under a rule
 * @property {boolean} [after] stands after the result and is no part of the sum
 */

/**
 * @typedef {object} Block
 * @property {'quantity' | 'book' | 'amounts' | 'realised' | 'value'} kind
 * @property {string} title
 * @property {string} unit '' where each figure names its own
 * @property {Line[]} lines
 */

/**
 * @typedef {object} Closing
 * @property {Block[]} blocks
 * @property {string[]} notes in the order of their numbers
 */

/** `16.428,57`, with its sign. @param {number | bigint} cents */
export const euroText = (cents) => {
	const n = Number(cents);
	const [int, dec] = amount(Math.abs(n)).split(',');
	return `${n < 0 ? '-' : ''}${int.replace(/\B(?=(\d{3})+$)/g, '.')},${dec}`;
};

/** Where a balance comes from (#287): the source's own, or worked back from the bookings. */
export const BALANCE_SOURCE = /** @type {Record<string, string>} */ ({
	kraken: 'laut Kraken',
	explorer: 'laut Explorer',
	history: 'laut Wallet',
	derived: 'errechnet'
});

const METHOD = { fifo: 'FIFO', average: 'gleitender Durchschnitt' };

/** @param {string} iso */
const day = (iso) => formatDate(iso, DOCUMENT_LOCALE);

/**
 * @param {Statement} statement
 * @param {{ legend?: string[] }} [o] notes on the table, after the others
 * @returns {Closing}
 */
export function closingPart(statement, { legend = [] } = {}) {
	const year = statement.period?.kind === 'year';
	const { account, balances, carrying, realised, totals } = statement;
	const valuation = statement.closingValuation;
	const fx = valuation?.fx;
	const inUnits = totals.quantity !== null || Boolean(balances?.closing.units);
	const first = statement.lines.find((l) => l.asset);
	const asset = String(account.asset ?? first?.asset ?? '');
	const decimals = Number(account.decimals ?? first?.decimals ?? 0);

	/** @type {Block[]} */
	const blocks = [];
	/** @type {string[]} */
	const notes = [];
	/** The number of a note, the same for the same words. @param {string} text */
	const note = (text) => {
		if (!notes.includes(text)) notes.push(text);
		return notes.indexOf(text) + 1;
	};
	/** @param {bigint | string} units @param {number} [places] the decimals `units` counts in */
	const quantity = (units, places = decimals) =>
		formatQuantity(String(units), places, '', { locale: DOCUMENT_LOCALE });
	/** @param {bigint} n */
	const abs = (n) => (n < 0n ? -n : n);

	/**
	 * A line that adds to a sum or takes from it: the sign in front, the figure without one.
	 *
	 * @param {string} label @param {bigint | number} value signed @param {(n: bigint) => string} text
	 * @param {'+' | '−'} [ifZero] the sign of a line that is 0
	 * @returns {Line}
	 */
	const step = (label, value, text, ifZero = '+') => {
		const v = BigInt(value);
		return {
			sign: v > 0n ? '+' : v < 0n ? '−' : ifZero,
			label,
			figure: text(abs(v)),
			value: v
		};
	};

	// ── Quantity, or a euro account's balance ────────────────────────────────
	{
		const text = inUnits ? quantity : euroText;
		const word = inUnits ? 'bestand' : 'saldo';
		const flows = inUnits
			? statement.lines.map((l) => BigInt(l.quantity ?? '0'))
			: statement.lines.map((l) => BigInt(l.amountCents));
		const sumOf = (/** @type {bigint[]} */ n) => n.reduce((s, x) => s + x, 0n);
		const into = sumOf(flows.filter((n) => n > 0n));
		const out = sumOf(flows.filter((n) => n < 0n));
		const moved = statement.lines.some((l) => l.atCost || l.costUnknown);
		const steps = [
			step(moved ? 'Zugänge, auch Umbuchungen' : inUnits ? 'Zugänge' : 'Eingänge', into, text),
			step(moved ? 'Abgänge, auch Umbuchungen' : inUnits ? 'Abgänge' : 'Ausgänge', out, text, '−')
		];
		/** @type {Block} */
		const block = {
			kind: 'quantity',
			title: inUnits ? 'Menge' : 'Saldo',
			unit: inUnits ? asset : 'EUR',
			lines: []
		};
		if (!balances) {
			block.title = inUnits ? 'Veränderung der Menge' : 'Veränderung des Saldos';
			block.lines = [
				...steps,
				{
					sign: '=',
					label: `Veränderung im ${year ? 'Jahr' : 'Monat'}`,
					figure: text(into + out),
					value: into + out,
					result: true
				}
			];
		} else {
			const of = (/** @type {{ cents: number, units: string | null }} */ b) =>
				inUnits ? BigInt(b.units ?? '0') : BigInt(b.cents);
			const start = of(balances.opening);
			const end = of(balances.closing);
			const booked = start + into + out;
			const { check } = balances;
			const from = (/** @type {import('./statement.js').Balance} */ b) =>
				BALANCE_SOURCE[b.source] ?? '';
			// A euro account of a source with more decimals than the cent: each booking is
			// rounded on its own, the balance once (statement.js `reconcile`).
			const rounding = check?.status !== 'open' && !inUnits ? end - booked : 0n;
			const reached = booked + rounding === end;
			block.lines = [
				{
					sign: '',
					label: `Anfangs${word}`,
					figure: text(start),
					value: start,
					aside: from(balances.opening)
				},
				...steps,
				...(rounding
					? [
							{
								...step('Rundung auf Cent', rounding, text),
								notes: [
									note(
										'Rundung auf Cent: Die Quelle führt den Saldo mit mehr Nachkommastellen; jede Buchung ist einzeln auf Cent gerundet.'
									)
								]
							}
						]
					: []),
				{
					sign: '=',
					label: reached ? `End${word}` : `${inUnits ? 'Bestand' : 'Saldo'} laut Buchungen`,
					figure: text(reached ? end : booked),
					value: reached ? end : booked,
					result: true,
					...(reached
						? {
								aside: [from(balances.closing), check?.status === 'ok' ? 'abgestimmt' : '']
									.filter(Boolean)
									.join(', ')
							}
						: {})
				}
			];
			if (check?.status === 'open') {
				const span = year ? 'im Jahr' : 'im Monat';
				const n = note(
					check.by === 'month'
						? `Nicht abgestimmt: ${reached ? '' : `Der End${word} der Quelle ist ein anderer, als die Buchungen ergeben. `}Es fehlt eine Bewegung ${span}, oder eine Buchung wurde gelöscht.`
						: `Nicht abgestimmt: Der End${word} ist aus dem zuletzt gemeldeten Bestand zurückgerechnet; alle Buchungen seit Beginn ergeben einen anderen. Es fehlt eine Bewegung, oder eine Buchung wurde gelöscht.`
				);
				const gap = inUnits
					? BigInt(check.difference.units ?? '0')
					: BigInt(check.difference.cents);
				block.lines.push(
					reached
						? {
								sign: '',
								label: 'Buchungen seit Beginn ergeben',
								figure: text(of(check.booked)),
								after: true
							}
						: {
								sign: '',
								label: `End${word}`,
								figure: text(end),
								aside: from(balances.closing),
								after: true
							},
					{
						sign: '',
						label: 'Differenz – nicht abgestimmt',
						figure: text(gap),
						notes: [n],
						after: true
					}
				);
			}
		}
		if (inUnits) alignDecimals(block.lines);
		blocks.push(block);
	}

	const list = valuation
		? `Bestandsliste ${valuation.list}${valuation.row === null ? '' : `, Zeile ${valuation.row}`}`
		: '';
	const noRate = valuation
		? `Zum ${day(valuation.cutoff.date)} liegt kein ${fx ? 'Referenzkurs' : 'Schlusskurs'} vor.`
		: 'Zum Bilanzstichtag liegt kein Schlusskurs vor.';

	// ── Book value ───────────────────────────────────────────────────────────
	if (carrying) {
		const c = carrying;
		const p = c.parts;
		/** @type {Block} */
		const block = {
			kind: 'book',
			title: `Buchwert (${METHOD[c.method]})`,
			unit: 'EUR',
			lines: []
		};
		if (c.sum) {
			const atCost = c.sum.to === 'cost';
			const opening = c.opening.cents ?? 0;
			const shift = atCost ? p.shiftCost : p.shift;
			const held = BigInt(c.opening.booked) !== 0n;
			/** @type {Line} */
			const start = {
				sign: '',
				label: 'Anfangsbestand zum Buchwert',
				figure: euroText(opening),
				value: BigInt(opening)
			};
			if (held && c.opening.unvalued)
				start.notes = [
					note(
						`Anfangsbestand: Zum ${day(c.previousDate)} liegt kein Schlusskurs vor; er steht zu Anschaffungskosten.`
					)
				];
			else if (held && c.opening.writeDown && !atCost)
				start.notes = [
					note(
						`Anfangsbestand: Anschaffungskosten ${euroText(c.opening.cost)} EUR abzüglich ${euroText(c.opening.writeDown)} EUR Abschreibung früherer Jahre (Bestandsliste ${c.previousList}).`
					)
				];
			block.lines.push(start);
			if (atCost && c.opening.writeDown)
				block.lines.push(step('Abschreibung früherer Jahre', c.opening.writeDown, euroText));
			block.lines.push(step('Zugänge zu Anschaffungskosten', p.additions, euroText));
			if (p.transfersIn)
				block.lines.push(step('Eigene Umbuchungen, Eingang', p.transfersIn, euroText));
			if (p.transfersOut)
				block.lines.push(step('Eigene Umbuchungen, Ausgang', -p.transfersOut, euroText));
			block.lines.push(step('Abgänge zu Anschaffungskosten', -p.disposals, euroText, '−'));
			if (shift)
				block.lines.push({
					...step('Verschiebung zwischen den Konten', shift, euroText),
					notes: [
						note(
							`Verschiebung: Die Anschaffungskosten werden je Asset über alle Konten geführt und nach Menge auf die Konten verteilt. Abgänge auf einem Konto ändern deshalb den Anteil der anderen. Über alle Konten mit ${asset} ist die Summe 0,00 EUR.`
						)
					]
				});
			if (!atCost && p.released)
				block.lines.push(
					step(
						p.released > 0
							? 'Abschreibung, mit Abgängen aufgelöst'
							: 'Abschreibung, mit übernommen',
						p.released,
						euroText
					)
				);
			if (!atCost && p.change)
				block.lines.push(
					step(
						p.change < 0 ? 'Abschreibung zum Stichtag' : 'Zuschreibung zum Stichtag',
						p.change,
						euroText
					)
				);
			block.lines.push({
				sign: '=',
				label: c.sum.booked
					? atCost
						? 'Anschaffungskosten laut Buchungen'
						: 'Buchwert laut Buchungen'
					: atCost
						? 'Endbestand zu Anschaffungskosten'
						: 'Endbestand zum Buchwert',
				figure: euroText(c.sum.cents),
				value: BigInt(c.sum.cents),
				result: true,
				...(c.sum.booked
					? {
							notes: [
								note(
									`Laut Buchungen: Der Betrag gilt für ${quantity(c.closing.booked, c.closing.decimals)} ${asset}, die Menge der Buchungen, nicht für den Endbestand der Quelle.`
								)
							]
						}
					: {})
			});
			if (atCost)
				block.lines.push({
					sign: '',
					label: 'Ab- oder Zuschreibung zum Stichtag: nicht ermittelt',
					figure: '',
					notes: [note(noRate)],
					after: true
				});
		} else {
			/** @type {Record<string, string>} */
			const why = {
				'opening-units': `Buchwert nicht bekannt: Am ${day(c.previousDate)} waren es ${quantity(balances?.opening.units ?? '0')} ${asset}, die Buchungen ergeben ${quantity(c.opening.booked, c.opening.decimals)} ${asset}. Die Anschaffungskosten der übrigen Einheiten sind nicht belegt.`,
				negative:
					'Buchwert nicht bekannt: Laut Buchungen ging mehr ab, als zuging. Eine Buchung fehlt oder ist falsch.',
				'left-out':
					'Buchwert nicht hergeleitet: Mindestens eine Buchung ist in den Beständen nicht mitgezählt (siehe Hinweise der Bestandsliste). Anschaffungskosten und Ergebnisse sind ohne sie gerechnet.',
				'cost-missing': `Buchwert nicht bekannt: Ein Zugang an ${asset} hat keinen Euro-Wert, seine Anschaffungskosten fehlen.`,
				'shared-pool':
					'Buchwert nicht hergeleitet: Die Anschaffungskosten werden je Asset über alle Konten geführt, und die Anteile der Konten lassen sich aus den Buchungen nicht genau herleiten.',
				difference:
					'Buchwert nicht hergeleitet: Die Bewegungen des Jahres ergeben den Buchwert der Bestandsliste nicht.'
			};
			block.lines.push({
				sign: '',
				label: 'Überleitung in Euro: nicht möglich',
				figure: '',
				notes: [note(why[c.reason ?? 'difference'] ?? why.difference)]
			});
		}
		blocks.push(block);
	} else if (fx && balances) {
		const known =
			!fx.incomplete &&
			!fx.opening.incomplete &&
			fx.opening.units === balances.opening.units &&
			valuation.units === balances.closing.units &&
			fx.opening.bookCents + totals.netCents === fx.bookCents;
		blocks.push({
			kind: 'book',
			title: 'Buchwert zu Tageskursen',
			unit: 'EUR',
			lines: known
				? [
						{
							sign: '',
							label: 'Anfangsbestand zum Buchwert',
							figure: euroText(fx.opening.bookCents),
							value: BigInt(fx.opening.bookCents)
						},
						step('Eingänge zum Tageskurs', totals.inCents, euroText),
						step('Ausgänge zum Tageskurs', totals.outCents, euroText, '−'),
						{
							sign: '=',
							label: 'Endbestand zum Buchwert',
							figure: euroText(fx.bookCents),
							value: BigInt(fx.bookCents),
							result: true
						}
					]
				: [
						{
							sign: '',
							label: 'Überleitung in Euro: nicht möglich',
							figure: '',
							notes: [
								note(
									fx.incomplete || fx.opening.incomplete
										? 'Buchwert nicht bekannt: Eine Buchung hat keinen Euro-Wert oder keinen Betrag in der Währung.'
										: `Buchwert nicht bekannt: Die Buchungen ergeben andere Bestände (Anfang ${quantity(fx.opening.units)} ${asset}, Ende ${quantity(valuation.units)} ${asset}). Der Euro-Betrag des übrigen Bestands ist nicht belegt.`
								)
							]
						}
					]
		});
	}

	// ── The bookings' euro amounts, where no book value leads through the period ──
	// Transfers stand at cost, everything else at its day's rate. Their total mixes the two and
	// reads like a balance or a gain – most of all at quantity 0 –, so there is none.
	if (inUnits && statement.lines.length && !(carrying?.sum || (fx && balances))) {
		const cents = (/** @type {(l: import('./statement.js').StatementLine) => boolean} */ f) =>
			statement.lines.filter(f).reduce((n, l) => n + l.amountCents, 0);
		/** @type {[string, (l: import('./statement.js').StatementLine) => boolean][]} */
		const kinds = [
			['Zugänge zum Tageskurs', (l) => !l.atCost && l.amountCents > 0],
			['Abgänge zum Tageskurs', (l) => !l.atCost && l.amountCents < 0],
			['Eigene Umbuchungen, Eingang (AK)', (l) => Boolean(l.atCost) && l.amountCents > 0],
			['Eigene Umbuchungen, Ausgang (AK)', (l) => Boolean(l.atCost) && l.amountCents < 0]
		];
		const lines = kinds
			.filter(([, is]) => statement.lines.some(is))
			.map(([label, is]) => ({
				sign: /** @type {const} */ (''),
				label,
				figure: euroText(Math.abs(cents(is)))
			}));
		if (lines.length)
			blocks.push({ kind: 'amounts', title: 'Euro-Beträge der Buchungen', unit: 'EUR', lines });
	}

	// ── Realised result ──────────────────────────────────────────────────────
	const tradeOpen = statement.lines.filter((l) => l.why?.includes('trade-open')).length;
	if (realised && (realised.count || tradeOpen)) {
		const known = realised.count - realised.unknown;
		/** @type {number[]} */
		const about = [];
		if (known)
			about.push(
				note(
					'Realisiertes Ergebnis: Im DATEV-Export eine eigene Buchung je Abgang (Verkauf, Tausch, Zahlung, Gebühr).'
				)
			);
		if (realised.unknown)
			about.push(
				note(
					`Nicht enthalten: ${realised.unknown} ${realised.unknown === 1 ? 'Abgang, dessen' : 'Abgänge, deren'} Ergebnis nicht bekannt ist, weil Anschaffungskosten oder Wert fehlen.`
				)
			);
		if (tradeOpen)
			about.push(
				note(
					`Ohne Ergebnis: ${tradeOpen} ${tradeOpen === 1 ? 'Abgang aus einem Handel, dessen' : 'Abgänge aus Handeln, deren'} Gegenseite nicht in den Büchern ist; zu Anschaffungskosten ausgebucht.`
				)
			);
		blocks.push({
			kind: 'realised',
			title: `Realisiertes Ergebnis (${METHOD[realised.method]})`,
			unit: 'EUR',
			lines: known
				? [
						{
							sign: '',
							label: 'Wert der Abgänge',
							figure: euroText(realised.proceeds),
							value: BigInt(realised.proceeds),
							aside: `${known} ${known === 1 ? 'Abgang' : 'Abgänge'}, zum Tageskurs`
						},
						step('Anschaffungskosten der Abgänge', -realised.cost, euroText, '−'),
						{
							sign: '=',
							label: realised.sum > 0 ? 'Gewinn' : realised.sum < 0 ? 'Verlust' : 'Ergebnis',
							figure: euroText(realised.sum),
							value: BigInt(realised.sum),
							result: true,
							notes: about
						}
					]
				: [{ sign: '', label: 'Ergebnis: nicht ermittelt', figure: '', notes: about }]
		});
	}

	// ── Value at the balance-sheet date ──────────────────────────────────────
	if (valuation) {
		const v = valuation;
		// The statement's own closing balance; a source without one leaves the bookings'.
		const units = BigInt(balances?.closing.units ?? v.units);
		const cents =
			units === 0n ? 0 : v.rate && units > 0n ? marketCents(units, decimals, v.rate.rate) : null;
		/** @type {Line[]} */
		const lines = [
			{
				sign: '',
				label: balances ? 'Endbestand' : 'Bestand laut Buchungen',
				figure: `${quantity(units)} ${asset}`,
				value: units
			}
		];
		if (cents !== null) {
			if (units !== 0n && v.rate) {
				const r = v.rate;
				const source = SOURCE[r.source] ?? r.source;
				lines.push({
					sign: '×',
					label: fx ? 'Referenzkurs' : 'Schlusskurs',
					figure: `${formatRate(r.rate, DOCUMENT_LOCALE)} EUR`,
					aside: r.basis === 'manual' ? 'von Hand gesetzt' : source,
					notes: [note(rateNote(v, r, source))]
				});
			}
			lines.push({
				sign: '=',
				label: fx ? 'Wert in Euro' : 'Marktwert',
				figure: `${euroText(cents)} EUR`,
				value: BigInt(cents),
				result: true
			});
			const book = blocks.find((b) => b.kind === 'book')?.lines.find((l) => l.result);
			if (fx && book) {
				const difference = cents - fx.bookCents;
				lines.push(
					{
						sign: '−',
						label: 'Endbestand zum Buchwert',
						figure: `${book.figure} EUR`,
						after: true
					},
					{
						sign: '=',
						label:
							difference > 0
								? 'Kursgewinn, nicht realisiert'
								: difference < 0
									? 'Kursverlust, nicht realisiert'
									: 'Keine Kursdifferenz',
						figure: `${euroText(difference)} EUR`,
						value: BigInt(difference),
						result: true,
						after: true
					}
				);
			}
		} else
			lines.push({
				sign: '',
				label: `${fx ? 'Wert in Euro' : 'Marktwert'}: nicht ermittelt`,
				figure: '',
				notes: [note(units < 0n ? 'Der Bestand ist negativ und wird nicht bewertet.' : noRate)]
			});
		lines.push({
			sign: '',
			label: `${fx ? 'Ansatz in der Bilanz' : 'Anzusetzender Wert'}: ${list}`,
			figure: '',
			after: true
		});
		blocks.push({
			kind: 'value',
			title: `Wert am ${day(v.cutoff.date)}`,
			unit: '',
			lines
		});
	}

	for (const text of legend) note(text);
	if (carrying || valuation)
		note('Aus den Buchungen vorbereitet. Verfahren und Ansatz bestätigt die Steuerberatung.');
	return { blocks, notes };
}

/**
 * Quantities under one another with the same decimals: `0,5` over `0,35` reads `0,50`.
 *
 * @param {Line[]} lines
 */
function alignDecimals(lines) {
	const places = (/** @type {string} */ f) => (f.includes(',') ? f.length - f.indexOf(',') - 1 : 0);
	const most = Math.max(...lines.map((l) => places(l.figure)));
	for (const l of lines)
		if (l.figure && most)
			l.figure = `${l.figure}${l.figure.includes(',') ? '' : ','}${'0'.repeat(most - places(l.figure))}`;
}

/**
 * The closing rate in one note: what it is, for which moment, how it came about.
 *
 * @param {import('./year-valuation.js').ClosingValuation} v
 * @param {import('@le-space/rates/closing-rate').ClosingRate} r
 * @param {string} source
 */
function rateNote(v, r, source) {
	const zone = v.cutoff.timeZone;
	if (r.basis === 'reference') {
		const of = String(r.fxDay ?? r.at).slice(0, 10);
		return `Referenzkurs: ${source}, ${day(of)}${of < v.cutoff.date ? ', der letzte vor dem Stichtag' : ''}; Umrechnung zum Devisenkassamittelkurs nach § 256a HGB.`;
	}
	const at = `${localTime(r.at, zone)} (${zone})`;
	if (r.basis === 'manual')
		return `Schlusskurs: von Hand gesetzt für ${at}. Begründung: ${String(r.reason ?? '').replace(/\.+$/, '')}.`;
	if (r.basis === 'peg')
		return `Schlusskurs: 1 USD je Einheit, umgerechnet zum EZB-Referenzkurs vom ${day(String(r.via?.fxDay ?? r.at).slice(0, 10))}.`;
	if (r.pool)
		return `Schlusskurs: ${source}, letzter Block bis zum Stichtag, für ${at}. ${poolDetail(r, (iso) => localTime(iso, zone)).join('. ')}.`;
	const how = [
		r.pair ? `Paar ${r.pair}` : '',
		r.via ? `über ${r.via.quote} zum EZB-Referenzkurs vom ${day(r.via.fxDay)}` : '',
		r.precision === 'day' ? 'Kurs des Tages' : ''
	].filter(Boolean);
	return `Schlusskurs: ${source}${how.length ? `, ${how.join(', ')}` : ''}, für ${at}.`;
}
