// SPDX-License-Identifier: AGPL-3.0-or-later
// The contract heuristic step by step, with made-up wallets and the public
// addresses of known contracts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyEntries, contractsToCheck, kindReason } from '../src/index.js';

const OWN = '0x00000000000000000000000000000000000000a1';
const OWN2 = '0x00000000000000000000000000000000000000a2';
const SHOP = '0x00000000000000000000000000000000000000c1'; // a made-up contract
const PERSON = '0x00000000000000000000000000000000000000b1'; // a made-up key's account
const ROUTER = '0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad'; // Uniswap's Universal Router
const ENS = '0xd6d8369e55c94ae8afa714e6cf7ab5be54d5cc81'; // ENS's ETH registrar (ENSv2)

let n = 0;
/** @param {Partial<import('../src/classify.js').Entry>} o @returns {import('../src/classify.js').Entry} */
function e(o) {
	n++;
	return {
		id: `x${n}`,
		chain: 'ethereum',
		account: OWN,
		hash: `0xh${n}`,
		time: `2026-10-${String(1 + (n % 27)).padStart(2, '0')}T08:00:00Z`,
		type: 'sent',
		kind: 'transfer',
		asset: 'ETH',
		contract: 'native',
		amount: '-0.1',
		counterparty: SHOP,
		success: true,
		...o
	};
}

test('fees, rewards, swaps and deposits are the statement’s, whatever the counterparty', () => {
	const list = [
		e({ type: 'fee', kind: 'fee', amount: '-0.001', counterparty: 'ethereum' }),
		e({ type: 'received', kind: 'reward', amount: '1' }),
		e({ kind: 'swap' }),
		e({ chain: 'near', kind: 'storage', counterparty: 'wrap.near' }),
		e({ type: 'received', kind: 'transfer', amount: '2', counterparty: PERSON })
	];
	const v = classifyEntries(list, { contracts: { [SHOP]: true } });
	assert.deepEqual(
		list.map((x) => [v.get(x.id)?.step, v.get(x.id)?.eigenbeleg]),
		[
			['kind', false],
			['kind', false],
			['kind', false],
			['kind', false],
			['incoming', false]
		]
	);
	assert.match(v.get(list[0].id)?.reason.de ?? '', /Netzwerkgebühr – belegt durch den Kontoauszug/);
	assert.match(v.get(list[1].id)?.reason.en ?? '', /like interest/);
});

test('1. to an own address: an own transfer, also to another account of the same request', () => {
	const a = e({ counterparty: OWN2 });
	const b = e({ counterparty: OWN.toUpperCase().replace('0X', '0x') });
	const c = e({ account: OWN2, type: 'received', amount: '0.1', counterparty: OWN });
	const v = classifyEntries([a, b, c], { own: [OWN, OWN2] });
	assert.equal(v.get(a.id)?.step, 'own');
	assert.equal(v.get(b.id)?.step, 'own');
	assert.equal(v.get(c.id)?.step, 'own', 'the receiving side too');
});

test('2. another asset back in the same transaction: a swap, wrap or deposit; both sides say so', () => {
	const paid = e({ counterparty: SHOP });
	const got = e({
		hash: paid.hash,
		type: 'received',
		asset: 'USDC',
		contract: '0xusdc',
		amount: '300',
		counterparty: SHOP
	});
	const v = classifyEntries([paid, got], { contracts: { [SHOP]: true } });
	assert.equal(v.get(paid.id)?.step, 'exchange');
	assert.equal(v.get(got.id)?.step, 'exchange');
	assert.equal(v.get(paid.id)?.eigenbeleg, false);
});

test('2. the same asset back from the recipient: netted; wholly refunded is nothing', () => {
	const paid = e({ amount: '-0.01', counterparty: SHOP });
	const back = e({ hash: paid.hash, type: 'received', amount: '0.01', counterparty: SHOP });
	const v = classifyEntries([paid, back], { contracts: { [SHOP]: true } });
	assert.equal(v.get(paid.id)?.step, 'refund');
	assert.equal(v.get(paid.id)?.eigenbeleg, false);
	assert.equal(v.get(back.id)?.step, 'refund');
});

test('3. a known router: a swap by name; a known service (ENS): consumption by name, the excess refunded netted', () => {
	const swap = e({ counterparty: ROUTER });
	const ens = e({ amount: '-0.0035', counterparty: ENS });
	const excess = e({ hash: ens.hash, type: 'received', amount: '0.0005', counterparty: ENS });
	const v = classifyEntries([swap, ens, excess]);
	assert.equal(v.get(swap.id)?.step, 'known');
	assert.equal(v.get(swap.id)?.contract?.kind, 'swap');
	assert.match(v.get(swap.id)?.reason.de ?? '', /^Tausch über Uniswap/);
	const s = v.get(ens.id);
	assert.equal(s?.eigenbeleg, true);
	assert.equal(s?.contract?.kind, 'service');
	assert.equal(s?.net, '-0.003');
	assert.match(
		s?.reason.en ?? '',
		/^consumption: payment to ENS .* \(after a refund, 0\.003 ETH\)$/
	);
	assert.match(s?.reason.de ?? '', /nach Erstattung 0,003 ETH/);
	assert.deepEqual([v.get(excess.id)?.step, v.get(excess.id)?.eigenbeleg], ['refund', true]);
});

test('4. wholly refunded later by the same recipient: netted, on no Eigenbeleg; a partial refund leaves it a candidate', () => {
	const paid = e({ time: '2026-11-01T08:00:00Z', amount: '-1', counterparty: SHOP });
	const r1 = e({
		time: '2026-11-03T08:00:00Z',
		type: 'received',
		amount: '0.4',
		counterparty: SHOP
	});
	const r2 = e({
		time: '2026-11-04T08:00:00Z',
		type: 'received',
		amount: '0.6',
		counterparty: SHOP
	});
	let v = classifyEntries([paid, r1, r2], { contracts: { [SHOP]: true } });
	assert.deepEqual(
		[v.get(paid.id)?.step, v.get(r1.id)?.step, v.get(r2.id)?.step],
		['refunded', 'refunded', 'refunded']
	);
	v = classifyEntries([paid, r1], { contracts: { [SHOP]: true } });
	assert.deepEqual([v.get(paid.id)?.step, v.get(r1.id)?.step], ['contract', 'incoming']);
	// A refund before the payment is none.
	const early = e({
		time: '2026-10-30T08:00:00Z',
		type: 'received',
		amount: '1',
		counterparty: SHOP
	});
	v = classifyEntries([early, paid], { contracts: { [SHOP]: true } });
	assert.equal(v.get(paid.id)?.step, 'contract');
});

test('5. and 6.: no code is a person or company (statement), code is a candidate, unknown is unchecked', () => {
	const toPerson = e({ counterparty: PERSON });
	const toShop = e({ counterparty: SHOP, kind: 'call' });
	const toWhom = e({ counterparty: '0x00000000000000000000000000000000000000d1' });
	const list = [toPerson, toShop, toWhom];
	assert.deepEqual(contractsToCheck(list, { own: [OWN] }), [PERSON, SHOP, toWhom.counterparty]);
	const v = classifyEntries(list, {
		own: [OWN],
		contracts: { [PERSON]: false, [SHOP.toUpperCase().replace('0X', '0x')]: true }
	});
	assert.deepEqual(
		list.map((x) => [v.get(x.id)?.step, v.get(x.id)?.eigenbeleg]),
		[
			['no-contract', false],
			['contract', true],
			['unchecked', false]
		]
	);
	assert.match(v.get(toPerson.id)?.reason.en ?? '', /may invoice/);
	assert.match(v.get(toShop.id)?.reason.de ?? '', /^Verbrauch vermutet/);
});

test('a failed payment paid nothing; its fee is a network fee', () => {
	const failed = e({ success: false });
	const fee = e({ hash: failed.hash, type: 'fee', kind: 'fee', amount: '-0.001', success: false });
	const v = classifyEntries([failed, fee]);
	assert.equal(v.get(failed.id)?.step, 'failed');
	assert.match(v.get(fee.id)?.reason.de ?? '', /^Netzwerkgebühr/);
});

test('NEAR: a known wrap and an own account; a mined reward is mining', () => {
	const wrap = e({
		chain: 'near',
		account: 'firma.near',
		counterparty: 'wrap.near',
		kind: 'call',
		asset: 'NEAR'
	});
	const own = e({
		chain: 'near',
		account: 'firma.near',
		counterparty: 'kasse.firma.near',
		asset: 'NEAR'
	});
	const v = classifyEntries([wrap, own], { own: ['firma.near', 'kasse.firma.near'] });
	assert.equal(v.get(wrap.id)?.contract?.kind, 'wrap');
	assert.equal(v.get(own.id)?.step, 'own');
	assert.match(
		kindReason({ type: 'received', kind: 'reward', chain: 'doichain', success: true })?.de ?? '',
		/^Mining-Ertrag/
	);
	assert.equal(kindReason({ type: 'sent', kind: 'call', chain: 'near', success: true }), null);
});

test('on another network no contract is known', () => {
	const swap = e({ counterparty: ROUTER, network: 'testnet' });
	const v = classifyEntries([swap], { contracts: { [ROUTER]: true } });
	assert.equal(v.get(swap.id)?.step, 'contract');
});
