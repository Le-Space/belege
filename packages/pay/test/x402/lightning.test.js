// SPDX-License-Identifier: AGPL-3.0-or-later
// Bitcoin over Lightning as an x402 offer (src/x402/lightning.js), with a node in memory that signs invoices
// with the spec's test key and "pays" them by handing out the preimage. No network, no node, no money.
// The checks of invoice and proof are test/lightning.test.js's; Eigenbeleg's API runs this step behind Express.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { NETWORKS, decodeInvoice, httpBinding } from '../../src/lightning/index.js';
import {
	BOUND_HEADERS,
	REDEEM_SECONDS,
	createLightning,
	createLightningStore,
	createX402,
	memoryLightningStore
} from '../../src/x402/index.js';
import { fakeReceiver } from '../support/index.js';
import { facilitatorStub, payment, required, serve, settlement } from './serve.js';

const LN = NETWORKS.mainnet.caip2;
const BASE = 'eip155:8453';
const START = new Date('2026-11-06T10:00:00Z');
const order = { order: 'a1' };

/** A port nobody listens on: the public URL has to be known before the server starts. */
const freePort = () =>
	/** @type {Promise<number>} */ (
		new Promise((resolve) => {
			const s = createServer().listen(0, '127.0.0.1', () => {
				const { port } = /** @type {import('node:net').AddressInfo} */ (s.address());
				s.close(() => resolve(port));
			});
		})
	);

/** A shop that takes Bitcoin over Lightning beside USDC on Base. @param {import('node:test').TestContext} t @param {any} [o] */
async function shop(t, o = {}) {
	const clock = { now: START };
	const node = fakeReceiver({ now: () => clock.now });
	const store = memoryLightningStore();
	/** The work behind the payment; a test can make it fail, or slow. */
	const work = { fail: false, wait: /** @type {Promise<void> | null} */ (null), paid: 0 };
	const market = { rate: /** @type {any} */ ({ usdPerBtc: '90000', at: '', source: 'made up' }) };
	/** @type {string[]} */
	const lines = [];
	const log = (/** @type {string} */ l) => void lines.push(l);
	const port = await freePort();
	const base = `http://127.0.0.1:${port}`;
	const kinds = [{ x402Version: 2, scheme: 'exact', network: BASE }];
	const x = await createX402({
		networks: [BASE],
		evm: { payTo: '0x1111111111111111111111111111111111111111' },
		cdp: { facilitator: facilitatorStub({ kinds }) },
		log
	});
	const lightning = createLightning({
		receiver: node,
		payTo: node.publicKey,
		store,
		quote: { rate: async () => market.rate },
		eurRate: async () => ({ rate: '80000', source: 'made up, day rate' }),
		publicUrl: base,
		usdFor: (req) => (req.path === '/paid' ? '$0.005' : null),
		priceOnly: (req) => req.method === 'GET',
		onPaid: () => void (work.paid += 1),
		now: () => clock.now,
		log,
		...o
	});
	x.server.register(/** @type {any} */ (LN), /** @type {any} */ (lightning.serverScheme));
	x.facilitator.register(/** @type {any} */ (LN), /** @type {any} */ (lightning.facilitatorScheme));
	const usdc = x.accept(BASE, '$0.005');
	const route = (/** @type {any[]} */ accepts) => payment(x.server, { '* /paid': { accepts } });
	const [plain, both] = [route([usdc]), route([usdc, lightning.accept])];
	const { post } = await serve(
		t,
		[
			/** @type {any} */ (lightning.step),
			// where no invoice could be made, the 402 is the one without Lightning
			(req, res, next) => (lightning.has(req) ? both : plain)(req, res, next),
			async () => {
				if (work.wait) await work.wait;
				return work.fail ? { status: 502 } : { ok: true };
			}
		],
		{ port, keepBody: lightning.keepBody }
	);
	const buy = (/** @type {unknown} */ body = order, headers = {}) => post('/paid', body, headers);
	const networks = async () =>
		required(await buy()).accepts.map((/** @type {any} */ a) => a.network);
	const offerOf = async (body = order) =>
		required(await buy(body)).accepts.find((/** @type {any} */ a) => a.network === LN);
	const hashOf = (/** @type {any} */ accepted) => decodeInvoice(accepted.extra.invoice).paymentHash;
	/** The header a client sends after paying the offer's invoice. */
	const pay = (/** @type {any} */ accepted, preimage = node.pay(hashOf(accepted))) => ({
		'PAYMENT-SIGNATURE': Buffer.from(
			JSON.stringify({ x402Version: 2, accepted, payload: { preimage } })
		).toString('base64')
	});
	const recordOf = (/** @type {any} */ accepted) => store.get(`${LN}:${hashOf(accepted)}`);
	const later = (/** @type {number} */ s) =>
		void (clock.now = new Date(clock.now.getTime() + s * 1000));
	return {
		node,
		work,
		market,
		lines,
		lightning,
		base,
		buy,
		networks,
		offerOf,
		hashOf,
		pay,
		recordOf,
		later
	};
}

test('the 402 carries a fresh invoice for exactly this request, beside the other offer', async (t) => {
	const s = await shop(t);
	assert.equal(await s.lightning.start(), true);
	const asked = required(await s.buy());
	assert.deepEqual(
		asked.accepts.map((/** @type {any} */ a) => [a.scheme, a.network]),
		[
			['exact', BASE],
			['exact', LN]
		]
	);
	const offer = asked.accepts[1];
	// $0.005 at 90,000 USD per BTC: 5.56 satoshis, rounded up to 6; the amount is in millisatoshis
	assert.deepEqual([offer.asset, offer.amount, offer.payTo], ['BTC', '6000', s.node.publicKey]);
	// what a client checks before it pays: the hash is over its own request, and the invoice commits to it
	const { requestHash } = httpBinding({
		method: 'POST',
		url: `${s.base}/paid`,
		body: new TextEncoder().encode(JSON.stringify(order)),
		headers: { 'content-type': 'application/json' },
		bound: [...BOUND_HEADERS]
	});
	assert.equal(offer.extra.requestHash, requestHash);
	const invoice = decodeInvoice(offer.extra.invoice);
	assert.deepEqual(
		[invoice.msat, invoice.expiry, invoice.descriptionHash],
		[6000n, 300, requestHash]
	);
	const again = await s.offerOf();
	assert.notEqual(again.extra.invoice, offer.extra.invoice);
	assert.equal(again.extra.requestHash, requestHash);
});

test('paid: the preimage opens its own request once; the record names no preimage, invoice or payer', async (t) => {
	const s = await shop(t);
	const offer = await s.offerOf();
	const header = s.pay(offer);
	// another request, or a preimage that is not the invoice's, buys nothing
	assert.equal((await s.buy({ order: 'b2' }, header)).status, 402);
	const wrong = await s.buy(order, s.pay(offer, 'ab'.repeat(32)));
	assert.equal(settlement(wrong).errorReason, 'invalid_exact_lnbtc_preimage_hash_mismatch');
	assert.deepEqual([await s.recordOf(offer), s.work.paid], [null, 0]);
	const paid = await s.buy(order, header);
	assert.equal(paid.status, 200);
	const receipt = settlement(paid);
	const paymentHash = s.hashOf(offer);
	assert.deepEqual(
		[receipt.success, receipt.transaction, receipt.network, receipt.payer],
		[true, paymentHash, LN, undefined]
	);
	assert.equal(s.work.paid, 1);
	const now = START.toISOString();
	assert.deepEqual(await s.recordOf(offer), {
		v: 1,
		network: LN,
		paymentHash,
		request: offer.extra.requestHash,
		msat: '6000',
		eur: { amount: '0.004800', rate: '80000', source: 'made up, day rate', date: '2026-11-06' },
		seenAt: now,
		deliveredAt: now
	});
	const second = await s.buy(order, header);
	assert.deepEqual([second.status, settlement(second).errorReason], [402, 'duplicate_settlement']);
	const preimage = s.node.pay(paymentHash);
	assert.ok(!s.lines.join('\n').includes(preimage));
	assert.doesNotMatch(s.lines.join('\n'), /lnbc/);
});

test('work that failed after the payment: the same proof is taken again for 7 days, and one at a time', async (t) => {
	const s = await shop(t);
	const offer = await s.offerOf();
	s.work.fail = true;
	assert.equal((await s.buy(order, s.pay(offer))).status, 502);
	assert.equal((await s.recordOf(offer))?.deliveredAt, null);
	s.work.fail = false;
	s.later(6 * 86_400);
	// two at once: one is served, the other waits
	/** @type {() => void} */
	let release = () => {};
	s.work.wait = new Promise((r) => (release = () => r()));
	const one = s.buy(order, s.pay(offer));
	while (s.work.paid < 2) await new Promise((r) => setTimeout(r, 5));
	const two = await s.buy(order, s.pay(offer));
	assert.deepEqual([two.status, two.headers.get('retry-after')], [409, '5']);
	assert.match((await two.json()).error, /^exact_lnbtc_payment_in_use/);
	release();
	assert.equal((await one).status, 200);
	// never delivered, and the 7 days are over: no longer redeemed
	s.work.wait = null;
	const late = await s.offerOf();
	s.work.fail = true;
	assert.equal((await s.buy(order, s.pay(late))).status, 502);
	s.work.fail = false;
	s.later(REDEEM_SECONDS + 1);
	const tooLate = await s.buy(order, s.pay(late));
	assert.equal(settlement(tooLate).errorReason, 'duplicate_settlement');
});

test('no rate, no node, a price asked by GET: the 402 stands without Lightning; a node of another key never gets an offer', async (t) => {
	const s = await shop(t);
	assert.deepEqual(await s.networks(), [BASE, LN]);
	const { rate } = s.market;
	s.market.rate = null;
	assert.deepEqual(await s.networks(), [BASE]);
	s.market.rate = rate;
	s.node.state.down = true;
	assert.deepEqual(await s.networks(), [BASE]);
	s.node.state.down = false;
	assert.deepEqual(await s.networks(), [BASE], 'not asked again at once');
	s.later(60);
	assert.deepEqual(await s.networks(), [BASE, LN]);
	const invoices = s.node.state.asked.length;
	const price = required(await fetch(`${s.base}/paid`));
	assert.deepEqual(
		price.accepts.map((/** @type {any} */ a) => a.network),
		[BASE]
	);
	assert.equal(s.node.state.asked.length, invoices);
	// an invoice another key signed is not offered
	s.node.state.signWith = '07'.repeat(32);
	assert.deepEqual(await s.networks(), [BASE]);

	const strange = await shop(t, { payTo: fakeReceiver({ key: '07'.repeat(32) }).publicKey });
	await assert.rejects(strange.lightning.start(), /LN_PAYTO is not the public key/);
	assert.deepEqual(await strange.networks(), [BASE]);
	for (const [bad, message] of /** @type {[any, RegExp][]} */ ([
		[{ payTo: 'x' }, /LN_PAYTO/],
		[{ network: 'regtest' }, /LN_NETWORK/],
		[{ publicUrl: 'shop' }, /PUBLIC_URL/],
		[{ timeoutSeconds: 0 }, /PAY_TIMEOUT_SECONDS/]
	]))
		await assert.rejects(shop(t, bad), message);
	const few = await shop(t, { perIpPerMinute: 1 });
	assert.deepEqual([await few.networks(), await few.networks()], [[BASE, LN], [BASE]]);
});

test('the replay store on disk: one file per payment, claimed once, readable by its owner only', async (t) => {
	const dir = await mkdtemp(join(tmpdir(), 'pay-lightning-'));
	t.after(() => rm(dir, { recursive: true, force: true }));
	const store = createLightningStore({ dir: join(dir, 'ln') });
	const paymentHash = 'cd'.repeat(32);
	const key = `${LN}:${paymentHash}`;
	const record = /** @type {const} */ ({
		v: 1,
		network: LN,
		paymentHash,
		request: 'ef'.repeat(32),
		msat: '6000',
		eur: null,
		seenAt: START.toISOString(),
		deliveredAt: null
	});
	assert.equal(await store.get(key), null);
	const claims = await Promise.all([1, 2, 3].map(() => store.claim(key, record)));
	assert.deepEqual(claims.filter(Boolean), [true]);
	await store.put(key, { ...record, deliveredAt: START.toISOString() });
	// another process reads the same
	const other = createLightningStore({ dir: join(dir, 'ln') });
	assert.equal((await other.get(key))?.deliveredAt, START.toISOString());
	const files = await readdir(join(dir, 'ln'));
	assert.deepEqual(files, [`${LN.split(':')[1]}-${paymentHash}.json`]);
	const file = join(dir, 'ln', files[0]);
	assert.equal(JSON.parse(await readFile(file, 'utf8')).msat, '6000');
	assert.equal((await stat(file)).mode & 0o777, 0o600);
	await assert.rejects(store.get('lnbtc:../../etc/passwd'), /not a Lightning payment/);
});
