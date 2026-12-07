// SPDX-License-Identifier: AGPL-3.0-or-later
// Made-up Monero wallet exports, as the Monero GUI and the CLI write them:
// every address, hash, amount, date and note is invented. For the tests here
// and for the Eigenbeleg's (`@le-space/chains/testing/monero`).

/** A made-up 64-hex hash from one character. @param {string} c */
export const fakeMoneroHash = (c) => c.repeat(64).slice(0, 64);

/** A made-up standard address (4…). */
export const MONERO_ADDRESS = `4${'A'.repeat(94)}`;
/** A made-up subaddress (8…), as a destination. */
export const MONERO_DEST = `8${'B'.repeat(94)}`;

const epoch = (/** @type {string} */ iso) => Math.round(Date.parse(iso) / 1000);

/**
 * @typedef {object} FakeTransfer
 * @property {string} hash 64 hex
 * @property {number} height 0 for one not yet in a block
 * @property {string} time ISO 8601, UTC
 * @property {'in' | 'out' | 'block' | 'pool' | 'pending' | 'failed'} direction
 * @property {string} amount XMR, 12 decimals at most, without sign
 * @property {string} [fee] XMR
 * @property {string} [running] XMR: the wallet's balance after it (CLI)
 * @property {string} [destination]
 * @property {string[][]} [more] further destinations: [address, amount]
 * @property {string} [note]
 */

/** `2.5` → `2.500000000000`. @param {string} x */
const twelve = (x) => {
	const [w, f = ''] = x.split('.');
	return `${w}.${f.padEnd(12, '0')}`;
};

/** Quoted as a CSV field, `"` doubled. @param {string} s */
const q = (s) => `"${s.replace(/"/g, '""')}"`;

/**
 * The Monero GUI's export (TransactionHistory::writeCSV). Its date column
 * follows the UI language; only `epoch` is read.
 *
 * @param {FakeTransfer[]} transfers
 */
export function guiExport(transfers) {
	const head =
		'blockHeight,epoch,date,direction,amount,atomicAmount,fee,txid,label,subaddrAccount,paymentId,description';
	const rows = transfers.map((t) => {
		const atomic = BigInt(twelve(t.amount).replace('.', '')).toString();
		const date = t.time.slice(0, 16).replace('T', ' ');
		// The GUI knows in and out only: a mined block is in, one not confirmed has no height.
		const confirmed = ['in', 'out', 'block'].includes(t.direction);
		return [
			confirmed ? t.height : 0,
			epoch(t.time),
			date,
			t.direction === 'out' ? 'out' : 'in',
			t.amount,
			atomic,
			t.fee ?? '0',
			t.hash,
			q('Primary account'),
			0,
			'',
			q(t.note ?? '')
		].join(',');
	});
	return [head, ...rows].join('\n');
}

/**
 * The CLI's export (`export_transfers`): fields padded to their width,
 * further destinations of a transfer in rows of their own without a block.
 *
 * @param {FakeTransfer[]} transfers
 */
export function cliExport(transfers) {
	const p = (/** @type {string | number} */ s, /** @type {number} */ n) => String(s).padStart(n);
	const head = [
		p('block', 8),
		p('direction', 9),
		p('unlocked', 9),
		p('timestamp', 25),
		p('transaction amount', 20),
		p('running balance', 20),
		p('hash', 64),
		p('payment ID', 16),
		p('fee', 14),
		p('destination', 106),
		p('destination amount', 20),
		'index',
		'note',
		'tx key'
	].join(',');
	/** @type {string[]} */
	const rows = [];
	for (const t of transfers) {
		const confirmed = ['in', 'out', 'block'].includes(t.direction);
		rows.push(
			[
				p(t.height, 8),
				p(t.direction, 9),
				p(confirmed ? 'unlocked' : 'locked', 8),
				p(t.time.slice(0, 19).replace('T', ' '), 25),
				p(twelve(t.amount), 20),
				p(twelve(t.running ?? '0'), 20),
				t.hash,
				p('0000000000000000', 16),
				p(twelve(t.fee ?? '0'), 14),
				p(t.destination ?? '-', 106),
				p(t.destination ? twelve(t.amount) : '', 20),
				'"0"',
				q(t.note ?? ''),
				''
			].join(',')
		);
		for (const [address, amount] of t.more ?? [])
			rows.push(
				[
					p('', 8),
					p('', 9),
					p('', 8),
					p('', 25),
					p('', 20),
					p('', 20),
					p('', 64),
					p('', 16),
					p('', 14),
					p(address, 106),
					p(twelve(amount), 20),
					'""',
					'""',
					''
				].join(',')
			);
	}
	return [head, ...rows].join('\n');
}

/**
 * A made-up wallet over three months (March to June 2025): a deposit, a
 * customer's payment, a payment out with its fee and a second destination
 * across a month boundary, a mined block, and a transfer still in the pool.
 * `running` is the wallet's balance after each, as the CLI writes it.
 *
 * @type {FakeTransfer[]}
 */
export const SAMPLE_TRANSFERS = [
	{
		hash: fakeMoneroHash('a'),
		height: 3_300_000,
		time: '2025-03-01T10:00:00Z',
		direction: 'in',
		amount: '2.5',
		fee: '0.00003',
		running: '2.5',
		note: 'Einlage, privat'
	},
	{
		hash: fakeMoneroHash('b'),
		height: 3_310_000,
		time: '2025-04-30T23:59:59Z',
		direction: 'in',
		amount: '1.2',
		fee: '0.00002',
		running: '3.7',
		note: 'Rechnung 2025-021 Wolkenfabrik'
	},
	{
		hash: fakeMoneroHash('c'),
		height: 3_320_000,
		time: '2025-05-01T00:00:00Z',
		direction: 'out',
		amount: '0.7',
		fee: '0.000061',
		running: '2.999939',
		destination: MONERO_DEST,
		more: [[`8${'C'.repeat(94)}`, '0.2']],
		note: 'an "Lieferant"'
	},
	{
		hash: fakeMoneroHash('e'),
		height: 3_330_000,
		time: '2025-06-01T00:00:00Z',
		direction: 'block',
		amount: '0.6',
		running: '3.599939'
	},
	{
		hash: fakeMoneroHash('f'),
		height: 0,
		time: '2025-06-02T00:00:00Z',
		direction: 'pool',
		amount: '0.1',
		running: '3.599939'
	}
];
