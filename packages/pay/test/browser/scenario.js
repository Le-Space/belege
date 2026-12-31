// SPDX-License-Identifier: AGPL-3.0-or-later
// Taking a payment in a browser: a price in the asset the payer chose, a Bitcoin payment link and an
// address per order, a payment made and found, an invoice read and its proof checked. browser.test.js runs
// it in Node and in Chromium and compares. The chain and the node are in memory; nothing goes to the network.
import { createBtcQuote } from '../../src/btc-quote.js';
import {
	BITCOIN,
	DOICHAIN,
	addressOfKey,
	broadcast,
	buildPayment,
	checkPayment,
	createQuote,
	decodeInvoice,
	inspectPayment,
	paymentUri,
	quoteHolds,
	receiveAddresses
} from '../../src/index.js';
import { NETWORKS, checkProof, httpBinding } from '../../src/lightning/index.js';
import { keepSecret, redact } from '../../src/redact.js';
import { assetAmount } from '../../src/stablecoins.js';
import { encodeInvoice, fakeChain, fakeKey, publicKeyOf, TEST_KEY } from '../support/index.js';

/** BIP84's test vector. */
const ZPUB =
	'zpub6rFR7y4Q2AijBEqTUquhVz398htDFrtymD9xYYfG1m4wAcvPhXNfE3EfH1r1ADqtfSdVCToUG868RvUUkgDKf31mGDtKsAYz2oz2AGutZYs';
/** The Lightning spec's test preimage and its hash. */
const PREIMAGE = '0001020304050607080900010203040506070809000102030405060708090102';
const PAYMENT_HASH = 'a923c2c0e4fe77061ff1cb882171f6fdf926719bb7f5ffe2e05458438c52825e';

export default async function scenario() {
	const now = () => new Date('2026-11-06T10:00:00Z');
	const order = { cents: 1190, validSeconds: 900, source: 'made up', now };

	// Bitcoin: a rate, the units, a link to an address of this order's own
	const market = createBtcQuote({
		now,
		fetch: async () => Response.json({ error: [], result: { XXBTZUSD: { c: ['90000.5', '1'] } } })
	});
	const rate = await market.rate();
	const inBtc = createQuote({ ...order, rate: '90000', decimals: BITCOIN.decimals });
	const address = receiveAddresses(BITCOIN, ZPUB)(1);
	const link = paymentUri(BITCOIN, { address, amount: inBtc.units, label: 'Bestellung 7 & 8' });

	// a dollar token
	const inUsdc = createQuote({ ...order, rate: '0.92', decimals: 6 });
	const usdc = assetAmount('eip155:8453', inUsdc.units);

	// a payment on a chain in memory, found one block deep
	const chain = fakeChain(DOICHAIN);
	const payer = receiveAddresses(DOICHAIN, ZPUB)(3);
	const to = receiveAddresses(DOICHAIN, ZPUB)(0);
	const key = fakeKey('payer');
	chain.fund(addressOfKey(chain.network, key), 500_000_000n);
	const amount = 250_000_000n;
	const made = await buildPayment({
		network: chain.network,
		server: chain.server,
		key,
		to,
		amount
	});
	const read = inspectPayment(chain.network, made.hex);
	await broadcast(chain.server, made.hex);
	chain.mine();
	const paid = await checkPayment({
		network: chain.network,
		server: chain.server,
		txid: read.txid,
		address: to,
		amount
	});

	// Lightning: an invoice for one request, and the preimage that proves it was paid
	const { requestHash } = httpBinding({
		method: 'POST',
		url: 'https://api.example.com/paid',
		body: new TextEncoder().encode('{"order":"a1"}'),
		headers: { 'content-type': 'application/json' },
		bound: ['content-type']
	});
	const payTo = publicKeyOf(TEST_KEY);
	const invoice = encodeInvoice({
		msat: 6000n,
		timestamp: 1_700_000_000,
		paymentHash: PAYMENT_HASH,
		descriptionHash: requestHash,
		expiry: 300
	});
	const requirements = {
		scheme: 'exact',
		network: NETWORKS.mainnet.caip2,
		amount: '6000',
		asset: 'BTC',
		payTo,
		maxTimeoutSeconds: 300,
		extra: {
			assetTransferMethod: 'bolt11',
			paymentFlow: 'upfront',
			requestHash,
			requestBindingProfile: 'http:1',
			requestBindingParams: { headers: ['content-type'] },
			invoice
		}
	};
	const proof = (/** @type {string} */ preimage) =>
		checkProof({
			requirements,
			accepted: requirements,
			payload: { preimage },
			now: 1_700_000_100
		});

	keepSecret('a-made-up-secret-value');
	return {
		rate,
		sats: inBtc.units.toString(),
		holds: quoteHolds(inBtc, { now }),
		link,
		usdc,
		payer,
		paid: JSON.parse(JSON.stringify(paid, (_k, v) => (typeof v === 'bigint' ? v.toString() : v))),
		payee: decodeInvoice(invoice).payee === payTo,
		proven: proof(PREIMAGE).ok,
		refused: proof('ab'.repeat(32)).ok,
		log: redact('sent a-made-up-secret-value to https://user:pass@rpc.example/')
	};
}
