// SPDX-License-Identifier: AGPL-3.0-or-later
// Entries of an Ethereum wallet with a token not in the list (#93), for the
// valuation tests in Node and in Chromium. Made-up addresses and amounts.
import { entry } from '@le-space/ledger';

export const WALLET = `0x${'a1'.repeat(20)}`;
export const XYZ = `0x${'5e'.repeat(20)}`;

/** @param {Partial<import('@le-space/ledger').LedgerEntry>} f */
const e = (f) =>
	entry({
		id: `ethereum:${WALLET}:${f.id}`,
		chain: 'ethereum',
		network: 'mainnet',
		account: WALLET,
		hash: `0x${String(f.id).repeat(32).slice(0, 64)}`,
		height: 1000,
		time: '2026-10-05T12:00:00Z',
		type: 'sent',
		kind: 'transfer',
		asset: 'ETH',
		contract: 'native',
		decimals: 18,
		amount: '-1',
		counterparty: `0x${'c3'.repeat(20)}`,
		counterpartyLabel: '',
		method: '',
		memo: '',
		success: true,
		explorerUrl: '',
		priceAs: 'ETH',
		...f
	});

/** ETH sent, an unlisted token sent and received, a failed token send, and a token without a contract. */
export function tokenEntries() {
	return [
		e({ id: '01', amount: '-0.5' }),
		e({
			id: '02',
			asset: 'XYZ',
			contract: XYZ,
			listed: false,
			priceAs: '',
			amount: '-100',
			height: 1200
		}),
		e({
			id: '03',
			type: 'received',
			asset: 'XYZ',
			contract: XYZ,
			listed: false,
			priceAs: '',
			amount: '40',
			time: '2026-10-06T08:00:00Z'
		}),
		e({
			id: '04',
			asset: 'XYZ',
			contract: XYZ,
			listed: false,
			priceAs: '',
			amount: '-1',
			success: false
		}),
		// A Cosmos denom outside the list: no contract, so never asked by one.
		e({
			id: '05',
			chain: 'akash',
			asset: 'IBC-XY',
			contract: 'ibc/AB12',
			listed: false,
			priceAs: ''
		})
	];
}

/** One swap's legs share its hash. @param {string} n */
const tx = (n) => `0x${n.repeat(32)}`;

/**
 * Swaps at a DEX (#115), made-up amounts: 0.5 ETH out and 2000 XYZ in, with its gas; 100 XYZ out and
 * 30 USDC in; and one with a refund, two legs in, which keeps its market values.
 */
export function swapEntries() {
	const token = { asset: 'XYZ', contract: XYZ, listed: false, priceAs: '' };
	const swap = {
		gave: [{ asset: 'ETH', amount: '0.5', listed: true }],
		got: [{ asset: 'XYZ', amount: '2000', listed: false }],
		via: 'a router'
	};
	const sold = {
		gave: [{ asset: 'XYZ', amount: '100', listed: false }],
		got: [{ asset: 'USDC', amount: '30', listed: true }],
		via: 'a router'
	};
	const refunded = {
		gave: [{ asset: 'ETH', amount: '1', listed: true }],
		got: [
			{ asset: 'XYZ', amount: '3000', listed: false },
			{ asset: 'ETH', amount: '0.1', listed: true }
		],
		via: 'a router'
	};
	return [
		e({ id: '11', hash: tx('11'), kind: 'swap', amount: '-0.5', swap }),
		e({ id: '12', hash: tx('11'), type: 'received', kind: 'swap', ...token, amount: '2000', swap }),
		e({ id: '13', hash: tx('11'), type: 'fee', kind: 'fee', amount: '-0.001', swap }),
		e({ id: '21', hash: tx('21'), kind: 'swap', ...token, amount: '-100', swap: sold }),
		e({
			id: '22',
			hash: tx('21'),
			type: 'received',
			kind: 'swap',
			asset: 'USDC',
			contract: `0x${'0c'.repeat(20)}`,
			decimals: 6,
			priceAs: 'USDC',
			amount: '30',
			swap: sold
		}),
		e({ id: '31', hash: tx('31'), kind: 'swap', amount: '-1', swap: refunded }),
		e({
			id: '32',
			hash: tx('31'),
			type: 'received',
			kind: 'swap',
			...token,
			amount: '3000',
			swap: refunded
		}),
		e({ id: '33', hash: tx('31'), type: 'received', kind: 'swap', amount: '0.1', swap: refunded })
	];
}
