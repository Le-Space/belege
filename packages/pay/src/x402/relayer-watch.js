// SPDX-License-Identifier: AGPL-3.0-or-later
// The EVM relayer pays the gas of every payment it settles (setup.js). Run dry, a settlement fails after
// the work is done: the payer pays nothing, but gets an error instead of what they ordered. So its balance
// on each EVM network is read when the server starts and then every few minutes:
//
//   below the warning line (RELAYER_WARN_<NETWORK>)  the caller hears of it (onChange), once
//   below the pause line   (RELAYER_PAUSE_<NETWORK>) the network leaves the 402 as well, and a
//                                                     payment on it is refused before it is verified
//   back above the warning line                       the caller hears of that too; offered again
//
// A balance that cannot be read changes nothing (the last verdict stands) and is logged. Only the
// relayer's public address and its balance are read and sent; never the key.

import { toUnits } from '../stablecoins.js';

/** Every EVM coin that pays gas here has 18 decimals. */
const DECIMALS = 18;

/** Warning and pause lines in the network's coin, unless RELAYER_WARN_* / RELAYER_PAUSE_* say otherwise. */
export const DEFAULT_LINES = Object.freeze({
	// Base: a settlement costs about 0.000001 ETH (December 2026); the lines hold for gas many times dearer.
	'eip155:8453': { warn: '0.001', pause: '0.00005' },
	// Ethereum: a settlement costs about 0.0005 to 0.005 ETH, depending on gas.
	'eip155:1': { warn: '0.02', pause: '0.002' },
	// Filecoin: a USDFC settlement costs about 0.0001 to 0.001 FIL.
	'eip155:314': { warn: '0.3', pause: '0.01' }
});

/**
 * @typedef {{ network: string, name: string, coin: string, address: string, balance: () => Promise<bigint> }} Relayer
 * @typedef {'unknown' | 'ok' | 'low' | 'paused'} Level
 *
 * @typedef {object} Change what a caller's notice needs: the public address and amounts, never a key
 * @property {string} network CAIP-2
 * @property {string} name what a person calls the network
 * @property {string} coin the coin gas is paid in
 * @property {string} address the relayer's
 * @property {string} balance in the coin, a decimal
 * @property {string} warn the warning line, a decimal of the coin
 * @property {string} pause the pause line
 * @property {Level} was the level before
 * @property {Level} level
 */

/**
 * @param {{
 *   relayers: Relayer[],
 *   lines?: Record<string, { warn?: string, pause?: string }>,
 *   onChange?: (change: Change) => unknown,
 *   now?: () => Date,
 *   log?: (line: string) => void
 * }} o onChange: called for each change of a level, awaited; the text of a notice is the caller's
 */
export function createRelayerWatch({
	relayers,
	lines = {},
	onChange = () => {},
	now = () => new Date(),
	log = console.log
}) {
	const watched = relayers.map((r) => {
		const given = {
			.../** @type {Record<string, { warn: string, pause: string }>} */ (DEFAULT_LINES)[r.network],
			...Object.fromEntries(Object.entries(lines[r.network] ?? {}).filter(([, v]) => v))
		};
		if (!given.warn || !given.pause)
			throw new Error(
				`relayer on ${r.network}: no warning and pause line (RELAYER_WARN_${key(r.network)}, RELAYER_PAUSE_${key(r.network)})`
			);
		const warn = parseLine(given.warn, `RELAYER_WARN_${key(r.network)}`);
		const pause = parseLine(given.pause, `RELAYER_PAUSE_${key(r.network)}`);
		if (pause > warn)
			throw new Error(
				`RELAYER_PAUSE_${key(r.network)} (${given.pause}) is above RELAYER_WARN_${key(r.network)} (${given.warn})`
			);
		return {
			...r,
			warn,
			pause,
			level: /** @type {Level} */ ('unknown'),
			last: /** @type {bigint | null} */ (null),
			checked: /** @type {string | null} */ (null)
		};
	});

	/** @param {(typeof watched)[number]} w @param {bigint} b @returns {Level} */
	const levelOf = (w, b) => (b < w.pause ? 'paused' : b < w.warn ? 'low' : 'ok');
	/** @param {(typeof watched)[number]} w @param {Level} was */
	const tell = (w, was) =>
		onChange({
			network: w.network,
			name: w.name,
			coin: w.coin,
			address: w.address,
			balance: coin(/** @type {bigint} */ (w.last)),
			warn: coin(w.warn),
			pause: coin(w.pause),
			was,
			level: w.level
		});

	/** Reads every relayer's balance once; tells the caller of each change. */
	const check = async () => {
		await Promise.all(
			watched.map(async (w) => {
				let b;
				try {
					b = await w.balance();
				} catch (e) {
					log(
						`relayer on ${w.network}: balance not read (${/** @type {Error} */ (e)?.name ?? 'error'}); the last verdict (${w.level}) stands`
					);
					return;
				}
				const was = w.level;
				w.last = b;
				w.checked = now().toISOString();
				w.level = levelOf(w, b);
				if (w.level !== was) {
					log(`relayer on ${w.network}: ${coin(b)} ${w.coin}, ${was} → ${w.level}`);
					await tell(w, was);
				}
			})
		);
	};

	/** @param {string} network */
	const paused = (network) => watched.some((w) => w.network === network && w.level === 'paused');

	return {
		check,
		paused,
		/** Checks now, then every `minutes`; returns a stop. @param {number} minutes */
		start(minutes) {
			void check();
			const t = setInterval(() => void check(), minutes * 60_000);
			t.unref?.();
			return () => clearInterval(t);
		},
		/** For a health check: per network the verdict, the balance and when it was read. */
		info: () =>
			Object.fromEntries(
				watched.map((w) => [
					w.network,
					{
						level: w.level,
						balance: w.last === null ? null : `${coin(w.last)} ${w.coin}`,
						checked: w.checked
					}
				])
			),
		/**
		 * An x402 middleware (Express), with a paused network out of the 402 and a payment on it refused
		 * (503) before it is verified, so a dry relayer is never asked to settle.
		 * @param {import('express').RequestHandler} pay
		 * @returns {import('express').RequestHandler}
		 */
		guard(pay) {
			return (req, res, next) => {
				if (!watched.some((w) => w.level === 'paused')) return pay(req, res, next);
				const network = paymentNetwork(req.get('payment-signature') ?? req.get('x-payment'));
				if (network && paused(network)) {
					res.setHeader('Retry-After', '3600');
					res.status(503).json({
						error: `payments on ${network} are paused for now; pay on another network the 402 offers`
					});
					return;
				}
				const setHeader = res.setHeader.bind(res);
				res.setHeader = (name, value) =>
					String(name).toLowerCase() === 'payment-required' && typeof value === 'string'
						? setHeader(name, withoutPaused(value, paused))
						: setHeader(name, value);
				pay(req, res, next);
			};
		}
	};
}

/** The coin's smallest units as a decimal: 1500000000000000n → "0.0015". @param {bigint} v */
function coin(v) {
	const s = v.toString().padStart(DECIMALS + 1, '0');
	const fraction = s.slice(-DECIMALS).replace(/0+$/, '');
	return `${s.slice(0, -DECIMALS)}${fraction ? `.${fraction}` : ''}`;
}

/** `eip155:8453` → `EIP155_8453` @param {string} network */
const key = (network) => network.replace(/[^a-z0-9]/gi, '_').toUpperCase();

/** @param {string} v @param {string} name */
function parseLine(v, name) {
	if (!/^\d+(\.\d{1,18})?$/.test(v))
		throw new Error(`${name}: "${v}" is not an amount in the coin, e.g. 0.001`);
	return BigInt(toUnits(v, DECIMALS));
}

/** The network a payment header names (x402 v2 in `accepted`, v1 beside the payload). @param {string | undefined} header */
function paymentNetwork(header) {
	if (!header) return null;
	try {
		const p = JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
		return p?.accepted?.network ?? p?.network ?? null;
	} catch {
		return null;
	}
}

/**
 * A 402's PAYMENT-REQUIRED header without the paused networks; left as it is when nothing else
 * would remain, or when it cannot be read.
 * @param {string} value @param {(network: string) => boolean} paused
 */
export function withoutPaused(value, paused) {
	try {
		const required = JSON.parse(Buffer.from(value, 'base64').toString('utf8'));
		if (!Array.isArray(required?.accepts)) return value;
		const accepts = required.accepts.filter((/** @type {any} */ a) => !paused(a?.network));
		if (!accepts.length || accepts.length === required.accepts.length) return value;
		return Buffer.from(JSON.stringify({ ...required, accepts })).toString('base64');
	} catch {
		return value;
	}
}

/**
 * The lines from the environment: RELAYER_WARN_<NETWORK> and RELAYER_PAUSE_<NETWORK>, e.g. RELAYER_WARN_EIP155_8453=0.002.
 * @param {Record<string, string | undefined>} env @param {string[]} networks
 */
export function linesFrom(env, networks) {
	return Object.fromEntries(
		networks.map((n) => [
			n,
			{
				warn: env[`RELAYER_WARN_${key(n)}`] || undefined,
				pause: env[`RELAYER_PAUSE_${key(n)}`] || undefined
			}
		])
	);
}
