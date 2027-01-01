// Which source answered a rate, in the bridge's log – quiet enough for a
// statement of a hundred bookings: the answers of a burst come out as one
// line once no more come for a few seconds, by asset with its days and
// sources. A rate not found is not here: its error is logged where the call
// fails (server.js, stream.js), with every source asked and what it said
// (@le-space/rates, `tried`) – but for a token no source knows, which is one
// line with a count (createMissLog). Only assets, days and sources: no key, no URL –
// and, where a booking's moment was asked, whether the price is of that
// moment (`at time`) or the day's rate stood in (`day rate`); never the moment.

/** @typedef {{ asset: string, date: string, source: string, from?: string, precision?: 'time' | 'day' }} Answer */

/** ` at time`, ` day rate` or '' for a rate asked without a moment. @param {Answer} a */
const precisionText = (a) =>
	a.precision === 'time' ? ' at time' : a.precision === 'day' ? ' day rate' : '';

/**
 * One asset's answers: `XMR 12 (2025-09-01 … 2025-09-30; kraken 11, cache 1)`,
 * a single one `XMR 2025-09-12 kraken`; with moments asked
 * `XMR 12 (…; kraken 11, cache 1; at time 10, day rate 2)`, `XMR 2025-09-12 kraken at time`.
 *
 * @param {string} asset
 * @param {Answer[]} answers
 */
function assetLine(asset, answers) {
	if (answers.length === 1) {
		const [a] = answers;
		return `${asset} ${a.date} ${a.source === 'cache' ? `cache (${a.from ?? '?'})` : a.source}${precisionText(a)}`;
	}
	const days = answers.map((a) => a.date).sort();
	/** @type {Map<string, number>} */
	const by = new Map();
	for (const a of answers) by.set(a.source, (by.get(a.source) ?? 0) + 1);
	const sources = [...by]
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.map(([source, n]) => `${source} ${n}`)
		.join(', ');
	const span = days[0] === days.at(-1) ? days[0] : `${days[0]} … ${days.at(-1)}`;
	const atTime = answers.filter((a) => a.precision === 'time').length;
	const dayRate = answers.filter((a) => a.precision === 'day').length;
	const precision =
		atTime || dayRate
			? `; ${[atTime ? `at time ${atTime}` : '', dayRate ? `day rate ${dayRate}` : ''].filter(Boolean).join(', ')}`
			: '';
	return `${asset} ${answers.length} (${span}; ${sources}${precision})`;
}

/**
 * The rate service's `report`: the answers of a burst as one line.
 *
 * @param {(line: string) => void} log
 * @param {object} [options]
 * @param {number} [options.quietMs] a burst is over when no answer came for this long
 * @param {number} [options.most] a line at the latest after this many answers
 * @param {(run: () => void, ms: number) => unknown} [options.setTimer]
 * @param {(timer: unknown) => void} [options.clearTimer]
 */
export function createRateLog(
	log,
	{
		quietMs = 3000,
		most = 200,
		setTimer = (run, ms) => {
			const timer = setTimeout(run, ms);
			timer.unref?.();
			return timer;
		},
		clearTimer = (timer) => clearTimeout(/** @type {any} */ (timer))
	} = {}
) {
	/** @type {Answer[]} */
	let pending = [];
	/** @type {unknown} */
	let timer = null;

	function flush() {
		if (timer !== null) clearTimer(timer);
		timer = null;
		if (!pending.length) return;
		/** @type {Map<string, Answer[]>} */
		const byAsset = new Map();
		for (const a of pending) byAsset.set(a.asset, [...(byAsset.get(a.asset) ?? []), a]);
		const parts = [...byAsset].map(([asset, answers]) => assetLine(asset, answers));
		const n = pending.length;
		pending = [];
		log(`rates: ${n} ${n === 1 ? 'rate' : 'rates'} answered – ${parts.join('; ')}`);
	}

	return {
		/** @param {Answer} answer */
		report(answer) {
			pending.push({
				asset: String(answer.asset),
				date: String(answer.date),
				source: String(answer.source),
				...(answer.from ? { from: String(answer.from) } : {}),
				...(answer.precision === 'time' || answer.precision === 'day'
					? { precision: answer.precision }
					: {})
			});
			if (pending.length >= most) return flush();
			if (timer !== null) clearTimer(timer);
			timer = setTimer(flush, quietMs);
		},
		flush
	};
}

/** `0x1234…abcd`: a contract short enough for a log line. @param {string} c */
const shortContract = (c) => (c.length > 14 ? `${c.slice(0, 6)}…${c.slice(-4)}` : c);

/**
 * The questions for a token no source knows, as one line per token once no
 * more come for a while: a wallet sent a hundred transfers of it asks a
 * hundred times. Only for that answer (@le-space/rates NO_RATE); every other
 * error is logged where the call fails, one by one.
 *
 * @param {(line: string) => void} log
 * @param {object} [options]
 * @param {number} [options.quietMs] a burst is over when none came for this long
 * @param {(run: () => void, ms: number) => unknown} [options.setTimer]
 * @param {(timer: unknown) => void} [options.clearTimer]
 */
export function createMissLog(
	log,
	{
		quietMs = 10_000,
		setTimer = (run, ms) => {
			const timer = setTimeout(run, ms);
			timer.unref?.();
			return timer;
		},
		clearTimer = (timer) => clearTimeout(/** @type {any} */ (timer))
	} = {}
) {
	/** @type {Map<string, number>} what the line calls the token → how often it was asked */
	const asked = new Map();
	/** @type {unknown} */
	let timer = null;

	function flush() {
		if (timer !== null) clearTimer(timer);
		timer = null;
		const lines = [...asked].map(
			([token, n]) => `rates: no rate source for ${token}, asked ${n === 1 ? 'once' : `${n} times`}`
		);
		asked.clear();
		for (const line of lines) log(line);
	}

	return {
		/** @param {{ asset: string, chain?: string | null, contract?: string | null }} token */
		miss({ asset, chain, contract }) {
			const name = contract ? `${asset} (${chain ?? '?'} ${shortContract(contract)})` : asset;
			asked.set(name, (asked.get(name) ?? 0) + 1);
			if (timer !== null) clearTimer(timer);
			timer = setTimer(flush, quietMs);
		},
		flush
	};
}

/**
 * A period of days (`rates.range`): how many had a rate, and from where –
 * `rates: FIL 2025-06-01 … 2025-08-31: 80 of 92 days (coingecko 80)`.
 *
 * @param {string} asset
 * @param {string} from
 * @param {string} to
 * @param {{ source: string }[]} rates
 */
export function rangeLine(asset, from, to, rates) {
	const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400_000 + 1;
	/** @type {Map<string, number>} */
	const by = new Map();
	for (const r of rates) by.set(String(r.source), (by.get(String(r.source)) ?? 0) + 1);
	const sources = [...by].map(([s, n]) => `${s} ${n}`).join(', ');
	return `rates: ${asset} ${from} … ${to}: ${rates.length} of ${days} days${sources ? ` (${sources})` : ''}`;
}
