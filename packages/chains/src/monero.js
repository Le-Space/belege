// SPDX-License-Identifier: AGPL-3.0-or-later
// Monero, from the wallet's own export (CSV). Monero hides amounts, senders
// and receivers on its chain: nothing can be read by an address, as for the
// other chains, and there is no public source to ask. The wallet knows its
// history; it exports it, and the caller hands the file's text in. Nothing
// here fetches: the text is read where it is given (Belege's page, the
// Eigenbeleg web UI or CLI) and goes no further.
//
// Two exports are understood, recognised by their header (taken from the
// wallets' source, monero-gui `TransactionHistory::writeCSV` and monero
// `simple_wallet::export_transfers`):
//
//   Monero GUI  blockHeight,epoch,date,direction,amount,atomicAmount,fee,txid,
//               label,subaddrAccount,paymentId,description
//               amount without sign, `direction` in|out; `epoch` (Unix
//               seconds) is used, as `date` follows the language; the fee is
//               given for incoming transfers too – the sender paid it.
//   Monero CLI  block,direction,unlocked,timestamp,transaction amount,running
//               balance,hash,payment ID,fee,destination,destination amount,
//               index,note,tx key – fields padded to a width; `timestamp`
//               "YYYY-MM-DD HH:MM:SS" (UTC); further destinations of one
//               transfer in rows of their own, without a block.
//
// Only confirmed transfers count: in, out, and a mined block (CLI `block`);
// pool, pending and failed ones are left out.
//
// The CLI's `running balance` is the wallet's own balance after each transfer
// (Belege #287): a statement's balances come from it, so the bookings
// reconcile against figures the wallet worked out, not the sum of what was
// read here (`method: 'wallet'`). The GUI export has none: there the balances
// are the transfers summed from the export's first one (`method: 'sum'`).
//
// `moneroEntries` gives `WalletEntry` objects as Belege books them (a mined
// block is kind `mining`); `statementMonero` and `readMonero` give
// `LedgerEntry` objects for a period (a mined block is kind `reward`). For an
// outgoing transfer its fee is an entry of its own (`<hash>:fee`).

import { fromWalletEntry, sortEntries } from '@le-space/ledger';

export const DECIMALS = 12;
export const ASSET = 'XMR';
export const EXPLORER = 'https://xmrchain.net/tx/';

/**
 * A Monero address as a wallet shows it: a standard one (4…) or a
 * subaddress (8…), 95 characters of Monero's base58. It only names the
 * account: nothing is read by it.
 *
 * @param {string} a
 */
export const isMoneroAddress = (a) => /^[48][1-9A-HJ-NP-Za-km-z]{94}$/.test(String(a ?? '').trim());

/** Fields of one CSV line: commas, quoted fields with `""` inside. @param {string} line */
export function csvFields(line) {
	/** @type {string[]} */
	const out = [];
	let field = '';
	let quoted = false;
	for (let i = 0; i < line.length; i++) {
		const c = line[i];
		if (quoted) {
			if (c === '"' && line[i + 1] === '"') {
				field += '"';
				i++;
			} else if (c === '"') quoted = false;
			else field += c;
		} else if (c === '"') quoted = true;
		else if (c === ',') {
			out.push(field);
			field = '';
		} else field += c;
	}
	out.push(field);
	return out.map((f) => f.trim());
}

/** `1.5` (XMR) → 1500000000000n (piconero); null when it is no amount. @param {string} text */
export function toPiconero(text) {
	const m = /^(\d+)(?:\.(\d{1,12}))?$/.exec(String(text ?? '').trim());
	if (!m) return null;
	return BigInt(m[1]) * 10n ** BigInt(DECIMALS) + BigInt((m[2] ?? '').padEnd(DECIMALS, '0'));
}

/** 1500000000000n → `1.5`, signed. @param {bigint} units */
export function fromPiconero(units) {
	const sign = units < 0n ? '-' : '';
	const abs = units < 0n ? -units : units;
	const whole = abs / 10n ** BigInt(DECIMALS);
	const frac = (abs % 10n ** BigInt(DECIMALS))
		.toString()
		.padStart(DECIMALS, '0')
		.replace(/0+$/, '');
	return `${sign}${whole}${frac ? `.${frac}` : ''}`;
}

/**
 * @typedef {object} MoneroTransfer one confirmed transfer, as read
 * @property {string} hash 64 hex
 * @property {number} height
 * @property {string} time ISO 8601
 * @property {'in' | 'out' | 'block'} direction
 * @property {bigint} amount piconero, without sign
 * @property {bigint} fee piconero; counted for an outgoing one only
 * @property {string} destination the first destination of an outgoing one, else ''
 * @property {string} note the wallet's note and label, as kept there
 * @property {bigint | null} running CLI: the wallet's balance after it; GUI: null
 */

const GUI = 'blockheight,epoch,date,direction,amount,atomicamount,fee,txid';
const CLI = 'block,direction,unlocked,timestamp,transaction amount,running balance,hash';

/**
 * The transfers of a Monero wallet export.
 *
 * @param {string} text the file's content
 * @returns {{ format: 'gui' | 'cli', transfers: MoneroTransfer[], skipped: number }}
 *   `skipped`: rows that were not a confirmed transfer (pending, pool, failed)
 */
export function parseMoneroExport(text) {
	const lines = String(text ?? '')
		.replace(/^﻿/, '')
		.split(/\r?\n/)
		.filter((l) => l.trim());
	const head = csvFields(lines[0] ?? '')
		.map((h) => h.toLowerCase())
		.join(',');
	const format = head.startsWith(GUI) ? 'gui' : head.startsWith(CLI) ? 'cli' : null;
	if (!format) {
		throw new Error(
			'Not a Monero export: expected the history CSV of the Monero GUI or of `export_transfers` (CLI).'
		);
	}
	/** @type {MoneroTransfer[]} */
	const transfers = [];
	let skipped = 0;
	for (const line of lines.slice(1)) {
		const f = csvFields(line);
		if (format === 'gui') {
			const [height, epoch, , direction, , atomic, fee, txid, label, , , description] = f;
			if (!/^(in|out)$/.test(direction) || !/^[0-9a-f]{64}$/i.test(txid) || !Number(height)) {
				skipped++;
				continue;
			}
			transfers.push({
				hash: txid.toLowerCase(),
				height: Number(height),
				time: new Date(Number(epoch) * 1000).toISOString(),
				direction: /** @type {'in' | 'out'} */ (direction),
				amount: BigInt(atomic),
				fee: toPiconero(fee) ?? 0n,
				destination: '',
				note: [description, label].filter(Boolean).join(' · '),
				running: null
			});
			continue;
		}
		const [block, direction, , timestamp, amount, running, hash, , fee, destination, , , note] = f;
		// A further destination of the transfer above: kept with it as the first only.
		if (!block) continue;
		const at = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(timestamp);
		if (!/^(in|out|block)$/.test(direction) || !/^[0-9a-f]{64}$/i.test(hash) || !at) {
			skipped++;
			continue;
		}
		transfers.push({
			hash: hash.toLowerCase(),
			height: Number(block),
			time: new Date(`${at[1]}T${at[2]}Z`).toISOString(),
			direction: /** @type {'in' | 'out' | 'block'} */ (direction),
			amount: toPiconero(amount) ?? 0n,
			fee: toPiconero(fee) ?? 0n,
			destination: destination && destination !== '-' ? destination : '',
			note: note ?? '',
			running: toPiconero(running)
		});
	}
	return { format, transfers, skipped };
}

/**
 * Oldest first: by height, and within a block in the export's own order (the sort is stable). The CLI's running
 * balance follows the wallet's order of its rows; sorted by hash inside a block, the opening or closing balance
 * was taken from the wrong row (eigenbeleg-agent#64).
 *
 * @param {MoneroTransfer[]} transfers
 */
const inOrder = (transfers) => [...transfers].sort((a, b) => a.height - b.height);

/** What a transfer did to the balance, its fee included where the wallet paid it. @param {MoneroTransfer} t */
const effect = (t) => (t.direction === 'out' ? -t.amount - t.fee : t.amount);

/**
 * A `WalletEntry` as Belege books a Monero transfer: a mined block is kind
 * `mining`, which the ledger's own kinds do not have (a `LedgerEntry` takes it
 * as `reward`).
 *
 * @typedef {Omit<import('@le-space/ledger').WalletEntry, 'kind'> & { kind: import('@le-space/ledger').WalletEntry['kind'] | 'mining' }} MoneroWalletEntry
 */

/**
 * The transfers as the entries a wallet sync books (`WalletEntry`, as Belege's
 * wallet-sync.js takes them), and the balance they leave.
 *
 * @param {MoneroTransfer[]} transfers
 * @returns {{ entries: MoneroWalletEntry[], balance: string }}
 */
export function moneroEntries(transfers) {
	/** @type {any[]} */
	const entries = [];
	/** @type {Map<string, number>} */
	const seen = new Map();
	let balance = 0n;
	for (const t of inOrder(transfers)) {
		const type = t.direction === 'out' ? 'sent' : 'received';
		const key = `${t.hash}:${type}`;
		const n = seen.get(key) ?? 0;
		seen.set(key, n + 1);
		const base = {
			hash: t.hash,
			height: t.height,
			time: t.time,
			date: t.time.slice(0, 10),
			asset: ASSET,
			decimals: DECIMALS,
			counterpartyLabel: '',
			memo: t.note,
			success: true,
			explorerUrl: `${EXPLORER}${t.hash}`
		};
		const signed = t.direction === 'out' ? -t.amount : t.amount;
		balance += signed;
		entries.push({
			...base,
			id: `${t.hash}:${type}:${n}`,
			type,
			kind: t.direction === 'block' ? 'mining' : 'transfer',
			amount: fromPiconero(signed),
			counterparty: t.destination
		});
		if (t.direction === 'out' && t.fee > 0n) {
			balance -= t.fee;
			entries.push({
				...base,
				id: `${t.hash}:fee`,
				type: 'fee',
				kind: 'fee',
				amount: fromPiconero(-t.fee),
				counterparty: '',
				memo: ''
			});
		}
	}
	return { entries, balance: fromPiconero(balance) };
}

/**
 * @typedef {object} ReadOptions
 * @property {string} account the wallet's address: it names the account, nothing is read by it
 * @property {string} history the wallet's export (CSV text), GUI or CLI
 * @property {string} from YYYY-MM-DD, UTC
 * @property {string} to YYYY-MM-DD, UTC, the last day included
 * @property {string} [network] `mainnet`
 */

/**
 * Every transfer of the export as `LedgerEntry` objects (a mined block kind
 * `reward`), oldest first, and what was read.
 *
 * @param {Pick<ReadOptions, 'account' | 'history' | 'network'>} p
 */
export function moneroLedger({ account, history, network = 'mainnet' }) {
	if (!isMoneroAddress(account)) throw new Error('not a Monero address (4… or 8…, 95 characters)');
	if (typeof history !== 'string' || !history.trim())
		throw new Error("Monero: the wallet's export (its history as CSV) is needed");
	const { format, transfers, skipped } = parseMoneroExport(history);
	const { entries } = moneroEntries(transfers);
	const ledger = sortEntries(
		entries.map(({ kind, ...e }) =>
			fromWalletEntry(
				{ ...e, kind: kind === 'mining' ? 'reward' : kind },
				{ chain: 'monero', network, account, priceAs: ASSET }
			)
		)
	);
	return { format, transfers: inOrder(transfers), skipped, entries: ledger };
}

/**
 * A period's entries and the balances before and after it.
 *
 * CLI export (every transfer has the wallet's running balance): the opening
 * balance is the wallet's balance after the last transfer before the period
 * (before the first one: that one's balance less what it did), the closing
 * balance the wallet's after the last transfer up to the period's end –
 * `method: 'wallet'`, and `at` names that transfer's block. Opening balance
 * plus the period's bookings is held against it; a difference stays visible.
 *
 * GUI export: the transfers summed from the export's first one –
 * `method: 'sum'`. It is only as complete as the export.
 *
 * @param {ReadOptions} p
 */
export function statementMonero(p) {
	const { from, to } = p;
	const { format, transfers, skipped, entries } = moneroLedger(p);
	const own = transfers.length > 0 && transfers.every((t) => t.running !== null);
	const day = (/** @type {MoneroTransfer} */ t) => t.time.slice(0, 10);
	const before = transfers.filter((t) => day(t) < from);
	const upTo = transfers.filter((t) => day(t) <= to);
	let opening = 0n;
	let closing = 0n;
	/** @type {{ opening: { height: number, time: string }, closing: { height: number, time: string } } | null} */
	let at = null;
	if (own) {
		const start = /** @type {bigint} */ (transfers[0].running) - effect(transfers[0]);
		const last = (/** @type {MoneroTransfer[]} */ ts) => ts[ts.length - 1];
		opening = before.length ? /** @type {bigint} */ (last(before).running) : start;
		closing = upTo.length ? /** @type {bigint} */ (last(upTo).running) : start;
		const point = (/** @type {MoneroTransfer | undefined} */ t) =>
			t ? { height: t.height, time: t.time } : { height: 0, time: '' };
		at = upTo.length ? { opening: point(last(before)), closing: point(last(upTo)) } : null;
	} else {
		opening = before.reduce((s, t) => s + effect(t), 0n);
		closing = upTo.reduce((s, t) => s + effect(t), 0n);
	}
	return {
		entries: entries.filter((e) => e.date >= from && e.date <= to),
		opening: { [ASSET]: fromPiconero(opening) },
		closing: { [ASSET]: fromPiconero(closing) },
		method: /** @type {'wallet' | 'sum'} */ (own ? 'wallet' : 'sum'),
		at,
		format,
		skipped
	};
}

/** @param {ReadOptions} p */
export async function readMonero(p) {
	return statementMonero(p).entries;
}
