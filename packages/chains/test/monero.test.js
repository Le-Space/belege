// SPDX-License-Identifier: AGPL-3.0-or-later
// Monero from the wallet's own export (CSV): both exports, only confirmed
// transfers, an outgoing fee apart, a period's entries and its balances –
// from the wallet's running balance (CLI) or summed (GUI). Every hash,
// address, amount and note is made up (test/support/monero-export.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
	csvFields,
	fromPiconero,
	isMoneroAddress,
	moneroEntries,
	parseMoneroExport,
	readMonero,
	statementMonero,
	toPiconero
} from '../src/monero.js';
import {
	MONERO_ADDRESS,
	MONERO_DEST,
	SAMPLE_TRANSFERS,
	cliExport,
	fakeMoneroHash,
	guiExport
} from './support/monero-export.js';

const h = fakeMoneroHash;
const CLI = cliExport(SAMPLE_TRANSFERS);
const GUI = guiExport(SAMPLE_TRANSFERS);
const month = (/** @type {string} */ m, /** @type {string} */ history) => {
	const [y, mo] = m.split('-').map(Number);
	const last = new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
	return statementMonero({ account: MONERO_ADDRESS, history, from: `${m}-01`, to: last });
};

test('fields, amounts: CSV quoting and 12 decimals, exactly', () => {
	assert.deepEqual(csvFields('a, "b, c" ,"d ""e"""'), ['a', 'b, c', 'd "e"']);
	assert.equal(toPiconero('2.5'), 2_500_000_000_000n);
	assert.equal(toPiconero('0.000061000000'), 61_000_000n);
	assert.equal(toPiconero('1,5'), null);
	assert.equal(fromPiconero(-61_000_000n), '-0.000061');
	assert.equal(fromPiconero(2_500_000_000_000n), '2.5');
});

test('an address names the account: a standard one or a subaddress', () => {
	assert.ok(isMoneroAddress(MONERO_ADDRESS));
	assert.ok(isMoneroAddress(MONERO_DEST));
	assert.ok(!isMoneroAddress(`1${'A'.repeat(94)}`));
	assert.ok(!isMoneroAddress(`4${'A'.repeat(93)}`));
	assert.ok(!isMoneroAddress(`4${'0'.repeat(94)}`), 'no 0 in base58');
});

test('the GUI export: confirmed transfers only, by epoch, with note and label; a mined block is in', () => {
	const { format, transfers, skipped } = parseMoneroExport(GUI);
	assert.equal(format, 'gui');
	assert.equal(skipped, 1);
	assert.deepEqual(
		transfers.map((t) => [t.direction, fromPiconero(t.amount), t.time]),
		[
			['in', '2.5', '2025-03-01T10:00:00.000Z'],
			['in', '1.2', '2025-04-30T23:59:59.000Z'],
			['out', '0.7', '2025-05-01T00:00:00.000Z'],
			['in', '0.6', '2025-06-01T00:00:00.000Z']
		]
	);
	assert.equal(transfers[0].note, 'Einlage, privat · Primary account');
	assert.ok(transfers.every((t) => t.running === null));
});

test('the CLI export: padded fields, UTC times, a further destination kept with its transfer, a mined block, the pool left out', () => {
	const { format, transfers, skipped } = parseMoneroExport(CLI);
	assert.equal(format, 'cli');
	assert.equal(skipped, 1);
	assert.deepEqual(
		transfers.map((t) => [t.direction, fromPiconero(t.amount), fromPiconero(t.running ?? 0n)]),
		[
			['in', '2.5', '2.5'],
			['in', '1.2', '3.7'],
			['out', '0.7', '2.999939'],
			['block', '0.6', '3.599939']
		]
	);
	assert.equal(transfers[2].destination, MONERO_DEST);
	assert.equal(transfers[2].note, 'an "Lieferant"');
});

test('anything else is refused, saying what is expected', () => {
	assert.throws(() => parseMoneroExport('date;amount\n1;2'), /Not a Monero export/);
});

test('wallet entries as Belege books them: the outgoing fee apart, the incoming one not; a mined block; the balance', () => {
	const { entries, balance } = moneroEntries(parseMoneroExport(CLI).transfers);
	assert.deepEqual(
		entries.map((e) => [e.id, e.type, e.kind, e.amount]),
		[
			[`${h('a')}:received:0`, 'received', 'transfer', '2.5'],
			[`${h('b')}:received:0`, 'received', 'transfer', '1.2'],
			[`${h('c')}:sent:0`, 'sent', 'transfer', '-0.7'],
			[`${h('c')}:fee`, 'fee', 'fee', '-0.000061'],
			[`${h('e')}:received:0`, 'received', 'mining', '0.6']
		]
	);
	assert.equal(entries[2].counterparty, MONERO_DEST);
	assert.equal(entries[0].explorerUrl, `https://xmrchain.net/tx/${h('a')}`);
	assert.equal(balance, '3.599939');
});

test('a month from the CLI export: the period’s ledger entries, the balances the wallet gave (method wallet)', () => {
	const may = month('2025-05', CLI);
	assert.equal(may.method, 'wallet');
	assert.equal(may.format, 'cli');
	assert.deepEqual(may.opening, { XMR: '3.7' });
	assert.deepEqual(may.closing, { XMR: '2.999939' });
	assert.deepEqual(
		may.entries.map((e) => [e.type, e.kind, e.amount, e.date]),
		[
			['sent', 'transfer', '-0.7', '2025-05-01'],
			['fee', 'fee', '-0.000061', '2025-05-01']
		]
	);
	const [sent] = may.entries;
	assert.equal(sent.schema, 'le-space.ledger/1');
	assert.equal(sent.chain, 'monero');
	assert.equal(sent.account, MONERO_ADDRESS);
	assert.equal(sent.priceAs, 'XMR');
	assert.equal(sent.id, `monero:${MONERO_ADDRESS}:${h('c')}:sent:0`);
	assert.deepEqual(may.at?.closing, { height: 3_320_000, time: '2025-05-01T00:00:00.000Z' });
	// The last second of April is April's, not May's: the boundary is UTC.
	assert.deepEqual(
		month('2025-04', CLI).entries.map((e) => e.hash),
		[h('b')]
	);
	// A mined block is a reward.
	assert.deepEqual(
		month('2025-06', CLI).entries.map((e) => e.kind),
		['reward']
	);
});

test('months without a transfer: before the first, the balance before it; after the last, the last', () => {
	const feb = month('2025-02', CLI);
	assert.deepEqual(
		[feb.opening, feb.closing, feb.entries.length, feb.at],
		[{ XMR: '0' }, { XMR: '0' }, 0, null]
	);
	const jul = month('2025-07', CLI);
	assert.deepEqual(
		[jul.opening, jul.closing, jul.entries.length],
		[{ XMR: '3.599939' }, { XMR: '3.599939' }, 0]
	);
});

test('an export that does not begin at zero: the balance before its first transfer is the wallet’s', () => {
	// Made up: the export starts with a payment out of a wallet that already held 5 XMR.
	const text = cliExport([
		{
			hash: h('9'),
			height: 3_000_000,
			time: '2025-01-10T00:00:00Z',
			direction: 'out',
			amount: '1',
			fee: '0.0001',
			running: '3.9999',
			destination: MONERO_DEST
		}
	]);
	const jan = month('2025-01', text);
	assert.deepEqual([jan.opening, jan.closing], [{ XMR: '5' }, { XMR: '3.9999' }]);
});

test('where the wallet’s running balance and the rows differ, the wallet’s figure is the closing balance', () => {
	// Made up: the wallet counts 0.05 XMR more from June on than the rows show.
	const text = cliExport(
		SAMPLE_TRANSFERS.map((t) => (t.hash === h('e') ? { ...t, running: '3.649939' } : t))
	);
	const june = month('2025-06', text);
	assert.deepEqual([june.opening, june.closing], [{ XMR: '2.999939' }, { XMR: '3.649939' }]);
	assert.deepEqual(
		june.entries.map((e) => e.amount),
		['0.6']
	);
});

test('a month from the GUI export: the transfers summed (method sum)', () => {
	const may = month('2025-05', GUI);
	assert.equal(may.method, 'sum');
	assert.equal(may.at, null);
	assert.deepEqual([may.opening, may.closing], [{ XMR: '3.7' }, { XMR: '2.999939' }]);
	assert.deepEqual(
		may.entries.map((e) => e.amount),
		['-0.7', '-0.000061']
	);
});

test('nothing is read without an address and an export', async () => {
	assert.throws(() => month('2025-05', ''), /export/);
	await assert.rejects(
		readMonero({ account: 'near.example', history: CLI, from: '2025-05-01', to: '2025-05-31' }),
		/not a Monero address/
	);
	assert.deepEqual(
		(
			await readMonero({
				account: MONERO_ADDRESS,
				history: CLI,
				from: '2025-03-01',
				to: '2025-03-31'
			})
		).map((e) => e.amount),
		['2.5']
	);
});

test("two transfers in one block: the balances follow the wallet's own order of its rows, not their hashes (eigenbeleg-agent#64)", () => {
	const h = (/** @type {string} */ c) => c.repeat(64);
	// In block 100 the wallet booked b (in 1, balance 11) before a (out 2 and its fee, balance 8.99); a's hash sorts first.
	const text = cliExport([
		{
			hash: h('0'),
			height: 90,
			time: '2025-04-01T00:00:00Z',
			direction: 'in',
			amount: '10',
			running: '10'
		},
		{
			hash: h('b'),
			height: 100,
			time: '2025-04-30T12:00:00Z',
			direction: 'in',
			amount: '1',
			running: '11'
		},
		{
			hash: h('a'),
			height: 100,
			time: '2025-04-30T12:00:00Z',
			direction: 'out',
			amount: '2',
			fee: '0.01',
			running: '8.99',
			destination: `8${'B'.repeat(94)}`
		},
		{
			hash: h('c'),
			height: 200,
			time: '2025-05-05T00:00:00Z',
			direction: 'in',
			amount: '1',
			running: '9.99'
		}
	]);
	const st = statementMonero({
		account: MONERO_ADDRESS,
		history: text,
		from: '2025-05-01',
		to: '2025-05-31'
	});
	assert.deepEqual(
		[st.opening, st.entries.map((e) => e.amount), st.closing],
		[{ XMR: '8.99' }, ['1'], { XMR: '9.99' }]
	);
	// April ends with the same row: its closing is May's opening.
	const april = statementMonero({
		account: MONERO_ADDRESS,
		history: text,
		from: '2025-04-01',
		to: '2025-04-30'
	});
	assert.deepEqual(april.closing, { XMR: '8.99' });
});
