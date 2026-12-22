// SPDX-License-Identifier: AGPL-3.0-or-later
// The classification in a browser, as in Node (browser.test.js compares the
// two). Made-up wallets; the router is Uniswap's public address.
import { classifyEntries, contractsToCheck, evmHasCode, lookUpContracts } from '../../src/index.js';

const OWN = '0x00000000000000000000000000000000000000a1';
const SHOP = '0x00000000000000000000000000000000000000c1';
const PERSON = '0x00000000000000000000000000000000000000b1';

/** @param {string} id @param {string} counterparty @param {string} [kind] */
const sent = (id, counterparty, kind = 'transfer') => ({
	id,
	chain: 'ethereum',
	account: OWN,
	hash: `0x${id}`,
	time: `2026-10-0${id.length}T08:00:00Z`,
	type: /** @type {const} */ ('sent'),
	kind,
	asset: 'ETH',
	contract: 'native',
	amount: '-0.1',
	counterparty,
	success: true
});

export default async function scenario() {
	const entries = [
		sent('a', '0x00000000000000000000000000000000000000a2'),
		sent('b', '0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad'),
		sent('c', SHOP, 'call'),
		sent('d', PERSON),
		{ ...sent('e', 'ethereum'), type: /** @type {const} */ ('fee'), kind: 'fee' }
	];
	const own = [OWN, '0x00000000000000000000000000000000000000a2'];
	const toCheck = contractsToCheck(entries, { own });
	/** @type {typeof fetch} */
	const fetch = async (_url, init) => {
		const { params } = JSON.parse(String(init?.body));
		return new Response(JSON.stringify({ result: params[0] === SHOP ? '0x60806040' : '0x' }));
	};
	const found = await lookUpContracts(toCheck, (a) =>
		evmHasCode(a, { url: 'https://rpc.example.com', fetch })
	);
	const v = classifyEntries(entries, { own, contracts: found });
	return {
		steps: entries.map((e) => [v.get(e.id)?.step, v.get(e.id)?.eigenbeleg]),
		toCheck,
		found,
		reason: v.get('c')?.reason.de
	};
}
