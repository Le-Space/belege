// Fake Cosmos services on 127.0.0.1 for tests: a Cosmos node (CometBFT
// JSON-RPC `status`, `tx_search`, `header`, `block`, `block_results` with a
// block's end events, the REST balance and staking params) – started with
// `earliestHeight: 1` and `txIndex: false`, an archive node – and the
// Akash Console indexer. Every address, hash and amount here is made up:
// addresses are derived from test phrases, hashes from counters.
import http from 'node:http';
import { createHash } from 'node:crypto';

import { bech32Encode, moduleAddress } from '../../src/bech32.js';
import { encodeTx } from '../../src/protobuf.js';

/** A synthetic bech32 address: the first 20 bytes of SHA-256 of a phrase. */
export const fakeCosmosAddress = (/** @type {string} */ phrase, prefix = 'n') =>
	bech32Encode(
		prefix,
		createHash('sha256').update(`belege test ${phrase}`).digest().subarray(0, 20)
	);

/** A synthetic 32-byte hash, upper-case hex (Cosmos) or 0x-lower (EVM). */
export const fakeHash = (/** @type {string} */ seed, evm = false) => {
	const hex = createHash('sha256').update(`belege test tx ${seed}`).digest('hex');
	return evm ? `0x${hex}` : hex.toUpperCase();
};

/** The addresses the samples use. */
export const NYX = {
	wallet: fakeCosmosAddress('wallet'),
	exchange: fakeCosmosAddress('exchange hot wallet'),
	friend: fakeCosmosAddress('someone else'),
	feeCollector: moduleAddress('n', 'fee_collector'),
	distribution: moduleAddress('n', 'distribution'),
	bonded: moduleAddress('n', 'bonded_tokens_pool')
};

/**
 * One transaction as tx_search hands it out (cosmos-sdk 0.53, CometBFT 0.38).
 *
 * @param {object} t
 * @param {string} t.seed makes the hash
 * @param {number} t.height
 * @param {number} [t.code] 0 = success
 * @param {string} [t.memo]
 * @param {{ payer: string, amount: string } | null} [t.fee] e.g. { payer, amount: '5000unym' }
 * @param {{ sender: string, recipient: string, amount: string }[]} [t.transfers] one per message
 * @param {string} [t.ibcReceiver] an IBC transfer's receiver on the other chain
 * @param {string} [t.ibcMemo] the IBC message's own memo, as ibc-go puts it into the event
 * @param {boolean} [t.legacyEvents] cosmos-sdk < 0.47 with CometBFT 0.34: one transfer
 *   event holding every triple, base64 keys and values, no fee event
 * @param {boolean} [t.coinEvents] also the bank keeper's coin_spent / coin_received before each transfer, as real chains emit them
 * @param {{ delegator: string, amount: string, validator?: string }[]} [t.delegations] MsgDelegate, one message each, after the transfers
 * @param {{ delegator: string, validator: string, amount: string, completionTime: string }[]} [t.undelegations]
 *   MsgUndelegate, one message each, after the delegations: the `unbond` event with its completion time
 *   (the tokens move between the module pools, not to the delegator)
 * @param {string} [t.prefix] the chain's bech32 prefix, for its fee collector
 */
export function cosmosTx({
	seed,
	height,
	code = 0,
	memo = '',
	fee = null,
	transfers = [],
	ibcReceiver,
	ibcMemo,
	legacyEvents = false,
	coinEvents = false,
	delegations = [],
	undelegations = [],
	prefix = 'n'
}) {
	/** @type {{ type: string, attributes: { key: string, value: string, index?: boolean }[] }[]} */
	const events = [];
	const attr = (/** @type {string} */ key, /** @type {string} */ value) => ({
		key,
		value,
		index: true
	});
	if (fee) {
		events.push({
			type: 'transfer',
			attributes: [
				attr('recipient', moduleAddress(prefix, 'fee_collector')),
				attr('sender', fee.payer),
				attr('amount', fee.amount)
			]
		});
		if (!legacyEvents) {
			events.push({
				type: 'tx',
				attributes: [attr('fee', fee.amount), attr('fee_payer', fee.payer)]
			});
		}
	}
	if (code === 0) {
		if (legacyEvents && transfers.length) {
			events.push({
				type: 'transfer',
				attributes: transfers.flatMap((t) => [
					attr('recipient', t.recipient),
					attr('sender', t.sender),
					attr('amount', t.amount)
				])
			});
		} else {
			transfers.forEach((t, i) => {
				events.push({
					type: 'message',
					attributes: [attr('sender', t.sender), attr('msg_index', String(i))]
				});
				// The bank keeper's own events, before the transfer they belong to.
				if (coinEvents) {
					events.push({
						type: 'coin_spent',
						attributes: [
							attr('spender', t.sender),
							attr('amount', t.amount),
							attr('msg_index', String(i))
						]
					});
					events.push({
						type: 'coin_received',
						attributes: [
							attr('receiver', t.recipient),
							attr('amount', t.amount),
							attr('msg_index', String(i))
						]
					});
				}
				events.push({
					type: 'transfer',
					attributes: [
						attr('recipient', t.recipient),
						attr('sender', t.sender),
						attr('amount', t.amount),
						attr('msg_index', String(i))
					]
				});
			});
		}
		// A delegation: the bank keeper's DelegateCoins spends and credits the
		// bonded pool without a transfer event (cosmos-sdk ≥ 0.44). Before that,
		// only the `delegate` event, its amount without a denom.
		delegations.forEach((d, n) => {
			const i = String(transfers.length + n);
			const denom = d.amount.replace(/^\d+/, '');
			if (!legacyEvents) {
				events.push({
					type: 'coin_spent',
					attributes: [attr('spender', d.delegator), attr('amount', d.amount), attr('msg_index', i)]
				});
				events.push({
					type: 'coin_received',
					attributes: [
						attr('receiver', moduleAddress(prefix, 'bonded_tokens_pool')),
						attr('amount', d.amount),
						attr('msg_index', i)
					]
				});
			}
			events.push({
				type: 'delegate',
				attributes: [
					attr('validator', d.validator ?? `${prefix}valoper1example`),
					...(legacyEvents ? [] : [attr('delegator', d.delegator)]),
					attr('amount', legacyEvents ? d.amount.slice(0, -denom.length || undefined) : d.amount),
					...(legacyEvents ? [] : [attr('msg_index', i)])
				]
			});
			if (legacyEvents) {
				events.push({
					type: 'message',
					attributes: [
						attr('action', 'delegate'),
						attr('module', 'staking'),
						attr('sender', d.delegator)
					]
				});
			}
		});
		undelegations.forEach((u, n) => {
			const i = String(transfers.length + delegations.length + n);
			events.push({
				type: 'message',
				attributes: [
					attr('action', '/cosmos.staking.v1beta1.MsgUndelegate'),
					attr('sender', u.delegator),
					attr('module', 'staking'),
					attr('msg_index', i)
				]
			});
			events.push({
				type: 'unbond',
				attributes: [
					attr('validator', u.validator),
					attr('delegator', u.delegator),
					attr('amount', u.amount),
					attr('completion_time', u.completionTime),
					attr('msg_index', i)
				]
			});
		});
		if (ibcReceiver) {
			events.push({
				type: 'ibc_transfer',
				attributes: [attr('receiver', ibcReceiver), ...(ibcMemo ? [attr('memo', ibcMemo)] : [])]
			});
		}
	}
	const b64 = (/** @type {string} */ s) => Buffer.from(s).toString('base64');
	return {
		hash: fakeHash(seed),
		height: String(height),
		index: 0,
		tx: encodeTx({
			memo,
			messageTypes: [
				...transfers.map(() => '/cosmos.bank.v1beta1.MsgSend'),
				...delegations.map(() => '/cosmos.staking.v1beta1.MsgDelegate'),
				...undelegations.map(() => '/cosmos.staking.v1beta1.MsgUndelegate')
			],
			fee: fee
				? [{ denom: fee.amount.replace(/^\d+/, ''), amount: fee.amount.match(/^\d+/)?.[0] ?? '0' }]
				: []
		}),
		tx_result: {
			code,
			log: code ? 'out of gas' : '',
			events: legacyEvents
				? events.map((e) => ({
						type: e.type,
						attributes: e.attributes.map((a) => ({ key: b64(a.key), value: b64(a.value) }))
					}))
				: events
		}
	};
}

/**
 * A transaction whose hash is what a chain makes it: the SHA-256 of its
 * bytes – as an archive node's `block` is read (cosmos.js `archived`). Give
 * each such transaction a memo of its own, so their bytes differ.
 *
 * @template {{ tx: string }} T
 * @param {T} tx
 * @returns {T & { hash: string }}
 */
export const withTxHash = (tx) => ({
	...tx,
	hash: createHash('sha256').update(Buffer.from(tx.tx, 'base64')).digest('hex').toUpperCase()
});

/**
 * The event a block's end emits when an unbonding has matured: the tokens
 * back to the delegator (cosmos-sdk ≥ 0.45, the amount with its denom).
 *
 * @param {{ delegator: string, validator: string, amount: string }} u
 */
export const completeUnbonding = ({ delegator, validator, amount }) => ({
	type: 'complete_unbonding',
	attributes: [
		{ key: 'amount', value: amount, index: true },
		{ key: 'validator', value: validator, index: true },
		{ key: 'delegator', value: delegator, index: true }
	]
});

/** Block heights → times: one block a minute from a made-up start. */
export const blockTime = (/** @type {number} */ height) =>
	new Date(Date.parse('2026-09-01T00:00:00Z') + (height - 1000) * 60_000).toISOString();

/**
 * A made-up history of NYX.wallet: bought on an exchange and withdrawn to
 * the wallet, sent on, a failed send, a delegation with its reward, an IBC
 * voucher, a multi-message send, a transaction from the old event format,
 * and many small incoming ones, so tx_search needs more than one page.
 *
 * @param {object} [options]
 * @param {number} [options.filler] how many small incoming ones
 * @param {(height: number) => string} [options.time]
 */
export function sampleNyxHistory({ filler = 110 } = {}) {
	const w = NYX.wallet;
	const fee = (/** @type {string} */ amount) => ({ payer: w, amount });
	const txs = [
		// The exchange withdraws 250 NYM to the wallet; the exchange pays the fee.
		cosmosTx({
			seed: 'withdrawal',
			height: 1000,
			memo: 'Test-Memo Auszahlung',
			fee: { payer: NYX.exchange, amount: '4000unym' },
			transfers: [{ sender: NYX.exchange, recipient: w, amount: '250000000unym' }]
		}),
		// The wallet sends 12.5 NYM to someone and pays 5000 unym fee.
		cosmosTx({
			seed: 'send',
			height: 2000,
			memo: 'Rechnung Test 1',
			fee: fee('5000unym'),
			transfers: [{ sender: w, recipient: NYX.friend, amount: '12500000unym' }]
		}),
		// A failed send: only the fee leaves.
		cosmosTx({
			seed: 'failed',
			height: 2100,
			code: 5,
			fee: fee('3000unym'),
			transfers: [{ sender: w, recipient: NYX.friend, amount: '999000000unym' }]
		}),
		// A delegation, with the rewards withdrawn in the same transaction.
		cosmosTx({
			seed: 'delegate',
			height: 2200,
			fee: fee('6000unym'),
			transfers: [
				{ sender: NYX.distribution, recipient: w, amount: '1234567unym' },
				{ sender: w, recipient: NYX.bonded, amount: '100000000unym' }
			]
		}),
		// An IBC voucher arrives next to NYX: the voucher is not booked.
		cosmosTx({
			seed: 'ibc-in',
			height: 2300,
			fee: { payer: NYX.friend, amount: '2000unym' },
			transfers: [
				{ sender: NYX.friend, recipient: w, amount: '7000000ibc/ABCDEF0123456789,2000000unyx' }
			]
		}),
		// Two sends in one transaction.
		cosmosTx({
			seed: 'multi',
			height: 2400,
			memo: 'Zwei Empfänger',
			fee: fee('8000unym'),
			transfers: [
				{ sender: w, recipient: NYX.friend, amount: '1000000unym' },
				{ sender: w, recipient: NYX.exchange, amount: '2000000unym' }
			]
		}),
		// A fee-only transaction (a vote, say): nothing moves but the fee.
		cosmosTx({ seed: 'fee-only', height: 2500, fee: fee('1500unym') }),
		// The old format: base64 attributes, triples in one event, no fee event.
		cosmosTx({
			seed: 'legacy',
			height: 2600,
			fee: fee('2500unym'),
			legacyEvents: true,
			transfers: [{ sender: NYX.friend, recipient: w, amount: '3000000unym' }]
		}),
		// To itself: nothing but the fee.
		cosmosTx({
			seed: 'self',
			height: 2700,
			fee: fee('1000unym'),
			transfers: [{ sender: w, recipient: w, amount: '5000000unym' }]
		})
	];
	for (let i = 0; i < filler; i++) {
		txs.push(
			cosmosTx({
				seed: `filler-${i}`,
				height: 3000 + i,
				fee: { payer: NYX.friend, amount: '1000unym' },
				transfers: [{ sender: NYX.friend, recipient: w, amount: '1000unym' }]
			})
		);
	}
	return txs;
}

/**
 * @param {object} [options]
 * @param {string} [options.network] the chain id `status` names
 * @param {any[]} [options.txs]
 * @param {Record<string, { denom: string, amount: string }[]>} [options.balances]
 * @param {number} [options.earliestHeight]
 * @param {boolean} [options.statusSaysZero] `status` claims 0 though older blocks are gone (a node restored from a snapshot)
 * @param {number} [options.failFirst] this many requests answer 503 first
 * @param {(height: number) => string} [options.time]
 * @param {any[]} [options.deployments] Akash: deployments as the node lists them (akashDeployment)
 * @param {any[] | null} [options.bmeLedger] Akash: the burn-mint module's ledger records (bmeRecord); null: a node
 *   without that route
 * @param {boolean} [options.bmeFilter] false: the node ignores `filters.source` and lists everyone's
 * @param {Record<number, any[]>} [options.endBlockEvents] a block's end (finalize-block) events, by height
 * @param {boolean} [options.txIndex] false: tx_search is refused, as on a node without a transaction index
 * @param {number} [options.latestHeight]
 * @param {string} [options.unbondingTime] the staking module's unbonding period, e.g. `1814400s`
 */
export async function startFakeCosmos({
	network = 'nyx',
	txs = sampleNyxHistory(),
	balances = {
		[NYX.wallet]: [
			{ denom: 'unym', amount: '137000000' },
			{ denom: 'unyx', amount: '2000000' },
			{ denom: 'ibc/ABCDEF0123456789', amount: '7000000' }
		]
	},
	earliestHeight = 1,
	statusSaysZero = false,
	failFirst = 0,
	time = blockTime,
	deployments = [],
	bmeLedger = null,
	bmeFilter = true,
	endBlockEvents = {},
	txIndex = true,
	latestHeight = 99999,
	unbondingTime = '1814400s'
} = {}) {
	/** @type {{ method: string, params: any }[]} */
	const calls = [];
	let failing = failFirst;
	const server = http.createServer((req, res) => {
		let raw = '';
		req.on('data', (c) => (raw += c));
		req.on('end', () => {
			const reply = (/** @type {number} */ status, /** @type {unknown} */ body) => {
				res.writeHead(status, { 'Content-Type': 'application/json' });
				res.end(JSON.stringify(body));
			};
			if (failing > 0) {
				failing--;
				res.writeHead(503, { 'Content-Type': 'text/html' });
				return res.end('<html>busy</html>');
			}
			const url = new URL(req.url ?? '/', 'http://127.0.0.1');
			const bank = /^\/cosmos\/bank\/v1beta1\/balances\/([^/]+)$/.exec(url.pathname);
			if (req.method === 'GET' && bank) {
				calls.push({ method: 'balances', params: {} });
				return reply(200, {
					balances: balances[decodeURIComponent(bank[1])] ?? [],
					pagination: { next_key: null, total: '0' }
				});
			}
			if (req.method === 'GET' && url.pathname === '/cosmos/staking/v1beta1/params') {
				calls.push({ method: 'staking-params', params: {} });
				return reply(200, { params: { unbonding_time: unbondingTime, bond_denom: 'uakt' } });
			}
			// Akash: an owner's deployments with their escrow (#305).
			if (req.method === 'GET' && url.pathname === '/akash/deployment/v1beta4/deployments/list') {
				const owner = url.searchParams.get('filters.owner');
				const mine = deployments.filter((/** @type {any} */ d) => d.deployment.id.owner === owner);
				return reply(200, {
					deployments: mine,
					pagination: { next_key: null, total: String(mine.length) }
				});
			}
			// Akash: the burn-mint module's ledger, an owner's requests, in pages.
			if (req.method === 'GET' && url.pathname === '/akash/bme/v1/ledger' && bmeLedger) {
				calls.push({ method: 'bme-ledger', params: {} });
				const source = url.searchParams.get('filters.source');
				const mine = bmeFilter
					? bmeLedger.filter((/** @type {any} */ r) => r.id.source === source)
					: bmeLedger;
				const limit = Number(url.searchParams.get('pagination.limit') ?? 100);
				const from = Number(url.searchParams.get('pagination.key') ?? 0);
				const next = from + limit < mine.length ? String(from + limit) : null;
				return reply(200, {
					records: mine.slice(from, from + limit),
					pagination: { next_key: next, total: String(mine.length) }
				});
			}
			if (req.method !== 'POST') return reply(404, { code: 5, message: 'not found' });
			/** @type {any} */ let body;
			try {
				body = JSON.parse(raw);
			} catch {
				return reply(200, {
					jsonrpc: '2.0',
					id: -1,
					error: { code: -32700, message: 'Parse error' }
				});
			}
			const { method, params = {} } = body;
			calls.push({ method, params });
			const ok = (/** @type {unknown} */ result) =>
				reply(200, { jsonrpc: '2.0', id: body.id, result });
			if (method === 'status') {
				return ok({
					node_info: { network, version: '0.38.17' },
					sync_info: {
						earliest_block_height: statusSaysZero ? '0' : String(earliestHeight),
						earliest_block_time: statusSaysZero
							? '1970-01-01T00:00:00Z'
							: time(Math.max(earliestHeight, 1000)),
						latest_block_height: String(latestHeight)
					}
				});
			}
			const gone = (/** @type {number} */ h) =>
				reply(200, {
					jsonrpc: '2.0',
					id: body.id,
					error: {
						code: -32603,
						message: 'Internal error',
						data: `height ${h} is not available, lowest height is ${earliestHeight}`
					}
				});
			if (method === 'block' || method === 'block_results') {
				const h = Number(params.height);
				if (h < earliestHeight) return gone(h);
				const here = txs.filter((tx) => Number(tx.height) === h);
				if (method === 'block') {
					return ok({
						block: {
							header: { height: String(h), time: time(h) },
							data: { txs: here.map((tx) => tx.tx) }
						}
					});
				}
				return ok({
					height: String(h),
					txs_results: here.map((tx) => ({
						code: tx.tx_result.code,
						log: tx.tx_result.log,
						events: tx.tx_result.events
					})),
					finalize_block_events: endBlockEvents[h] ?? []
				});
			}
			if (method === 'header') {
				if (Number(params.height) < earliestHeight) {
					return reply(200, {
						jsonrpc: '2.0',
						id: body.id,
						error: {
							code: -32603,
							message: 'Internal error',
							data: `height ${params.height} is not available, lowest height is ${earliestHeight}`
						}
					});
				}
				return ok({ header: { height: String(params.height), time: time(Number(params.height)) } });
			}
			if (method === 'tx_search' && !txIndex) {
				return reply(200, {
					jsonrpc: '2.0',
					id: body.id,
					error: {
						code: -32603,
						message: 'Internal error',
						data: 'transaction indexing is disabled'
					}
				});
			}
			if (method === 'tx_search') {
				// As strict as CometBFT 0.38: `prove` a JSON bool, page and per_page
				// integers or strings of digits.
				const badParam =
					('prove' in params && typeof params.prove !== 'boolean') ||
					['page', 'per_page'].some(
						(k) => k in params && !(Number.isInteger(params[k]) || /^\d+$/.test(String(params[k])))
					);
				if (badParam) {
					return reply(200, {
						jsonrpc: '2.0',
						id: body.id,
						error: {
							code: -32602,
							message: 'Invalid params',
							data: 'error converting json params to arguments: json: cannot unmarshal string into Go value of type bool'
						}
					});
				}
				const m = /^(transfer\.sender|transfer\.recipient)='([a-z0-9]+)'$/.exec(
					String(params.query)
				);
				if (!m) {
					return reply(200, {
						jsonrpc: '2.0',
						id: body.id,
						error: { code: -32603, message: 'Internal error', data: `bad query ${params.query}` }
					});
				}
				const [, key, who] = m;
				const attr = key === 'transfer.sender' ? 'sender' : 'recipient';
				const b64 = (/** @type {string} */ s) => Buffer.from(s).toString('base64');
				const matching = txs.filter(
					(tx) =>
						Number(tx.height) >= earliestHeight &&
						tx.tx_result.events.some(
							(/** @type {any} */ e) =>
								(e.type === 'transfer' || e.type === b64('transfer')) &&
								e.attributes.some(
									(/** @type {any} */ a) =>
										(a.key === attr && a.value === who) ||
										(a.key === b64(attr) && a.value === b64(who))
								)
						)
				);
				const perPage = Math.min(Number(params.per_page ?? 30), 100);
				const page = Number(params.page ?? 1);
				const sorted = [...matching].sort((a, b) =>
					params.order_by === 'desc' ? b.height - a.height : a.height - b.height
				);
				return ok({
					txs: sorted.slice((page - 1) * perPage, page * perPage),
					total_count: String(matching.length)
				});
			}
			return reply(200, {
				jsonrpc: '2.0',
				id: body.id,
				error: { code: -32601, message: 'Method not found' }
			});
		});
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
	const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
	const url = `http://127.0.0.1:${port}`;
	return {
		url,
		endpoints: { rpc: url, rest: url },
		calls,
		close: () =>
			new Promise((resolve) => {
				server.close(() => resolve(undefined));
				server.closeAllConnections?.();
			})
	};
}

/** The addresses and contracts the EVM samples use. */
/**
 * One transaction as the Akash Console indexer's `/v1/transactions/<hash>`
 * hands it out, and its row in an address's list.
 *
 * @param {object} t
 * @param {string} t.seed makes the hash
 * @param {number} t.height
 * @param {string[]} t.signers the first pays the fee
 * @param {number} [t.fee] uakt
 * @param {boolean} [t.success]
 * @param {{ type: string, data: Record<string, unknown> }[]} [t.messages] type without its package, e.g. `MsgSend`
 * @param {string} [t.hash] instead of the seed's: the hash of the same transaction on a node (withTxHash)
 */
export function consoleTx({ seed, height, signers, fee = 0, success = true, messages = [], hash }) {
	const packages = /** @type {Record<string, string>} */ ({
		MsgSend: '/cosmos.bank.v1beta1.',
		MsgMultiSend: '/cosmos.bank.v1beta1.',
		MsgDelegate: '/cosmos.staking.v1beta1.',
		MsgUndelegate: '/cosmos.staking.v1beta1.',
		MsgCloseDeployment: '/akash.deployment.v1beta3.',
		MsgWithdrawDelegatorReward: '/cosmos.distribution.v1beta1.',
		MsgTransfer: '/ibc.applications.transfer.v1.',
		MsgRecvPacket: '/ibc.core.channel.v1.',
		MsgCreateDeployment: '/akash.deployment.v1beta3.',
		MsgAccountDeposit: '/akash.escrow.v1.',
		MsgMintACT: '/akash.bme.v1.',
		MsgBurnACT: '/akash.bme.v1.',
		MsgBurnMint: '/akash.bme.v1.'
	});
	return {
		height,
		datetime: blockTime(height),
		hash: hash ?? fakeHash(seed),
		isSuccess: success,
		multisigThreshold: null,
		signers,
		error: success ? null : 'out of gas',
		gasUsed: 90000,
		gasWanted: 100000,
		fee,
		memo: '',
		messages: messages.map((m, i) => ({
			id: `msg-${seed}-${i}`,
			type: `${packages[m.type] ?? '/x.'}${m.type}`,
			data: m.data,
			relatedDeploymentId: null
		}))
	};
}

/**
 * One Akash deployment as the node lists it (#305): its escrow with what it
 * paid its providers, in decimal uact.
 *
 * `escrow` instead of the ACT: the escrow's own state, e.g. one in uakt –
 * `{ state?, transferred, funds?, deposits? }`, decimal coins.
 *
 * @param {{ owner: string, dseq: string, created: number, settled: number, uact?: string, state?: string,
 *   escrow?: { state?: string, transferred: { denom: string, amount: string }[],
 *   funds?: { denom: string, amount: string }[], deposits?: unknown[] } }} d
 */
export function akashDeployment({
	owner,
	dseq,
	created,
	settled,
	uact = '0',
	state = 'closed',
	escrow
}) {
	return {
		deployment: {
			id: { owner, dseq },
			state,
			hash: '',
			created_at: String(created),
			reclamation: null
		},
		escrow_account: {
			id: { scope: 'deployment', xid: `${owner}/${dseq}` },
			state: {
				owner,
				state: escrow?.state ?? state,
				transferred: escrow?.transferred ?? [
					{ denom: 'uact', amount: `${uact}.000000000000000000` }
				],
				settled_at: String(settled),
				funds: escrow?.funds ?? [
					{ denom: escrow?.transferred[0]?.denom ?? 'uact', amount: '0.000000000000000000' }
				],
				deposits: escrow?.deposits ?? []
			}
		}
	};
}

/**
 * One request to Akash's burn-mint module as the node's
 * `/akash/bme/v1/ledger` hands it out: a top-up (uakt for uact) or a swap
 * back (uact for uakt), executed, cancelled or still pending.
 *
 * @param {object} r
 * @param {string} r.source who asked
 * @param {number} r.height the request's block
 * @param {number} [r.sequence]
 * @param {string} [r.from] the denom handed in
 * @param {string} [r.to] the denom asked for
 * @param {'executed' | 'canceled' | 'pending'} [r.status]
 * @param {string} r.gave units handed in
 * @param {string} [r.got] units minted, before the spread
 * @param {string} [r.spread] units the module kept, in the minted denom
 * @param {string} [r.reason] why it was cancelled
 */
export function bmeRecord({
	source,
	height,
	sequence = 1,
	from = 'uakt',
	to = 'uact',
	status = 'executed',
	gave,
	got = '0',
	spread = '0',
	reason = 'minimum_mint'
}) {
	const id = {
		denom: from,
		to_denom: to,
		source,
		height: String(height),
		sequence: String(sequence)
	};
	const request = { owner: source, to: source, coins_to_burn: { denom: from, amount: gave } };
	if (status === 'canceled') {
		return {
			id,
			status: 'ledger_record_status_canceled',
			canceled_record: { ...request, cancel_reason: reason, denom_to_mint: to }
		};
	}
	if (status === 'pending') {
		return {
			id,
			status: 'ledger_record_status_pending',
			pending_record: { ...request, denom_to_mint: to }
		};
	}
	// A top-up burns AKT (kept as a remint credit) and mints ACT; a swap back
	// burns ACT and pays AKT out of that credit.
	const minting = from === 'uakt';
	const priced = (/** @type {string} */ denom, /** @type {string} */ amount) => ({
		coin: { denom, amount },
		price: '1.000000000000000000'
	});
	return {
		id,
		status: 'ledger_record_status_executed',
		executed_record: {
			burned_from: source,
			minted_to: source,
			burner: 'bme',
			minter: 'bme',
			burned: minting ? null : priced(from, gave),
			minted: minting ? priced(to, got) : null,
			spread: { denom: to, amount: spread },
			remint_credit_issued: minting ? null : priced(to, got),
			remint_credit_accrued: minting ? priced(from, gave) : null
		}
	};
}

/**
 * The Akash Console indexer: an address's transactions, newest first, and
 * one transaction by hash. Every address named in a transaction's data or
 * signers finds it.
 *
 * @param {object} [options]
 * @param {ReturnType<typeof consoleTx>[]} [options.txs]
 * @param {boolean} [options.broken] every request answers 500
 * @param {boolean} [options.withCount] the listing as before October 2026: the total
 *   `count` instead of `hasMore`
 * @param {string[]} [options.unlisted] hashes found by hash only, not in any address's
 *   listing (as the real indexer leaves some out)
 * @param {(height: number) => string} [options.timeOf] a block's time, where not one a minute
 */
export async function startFakeAkashConsole({
	txs = [],
	broken = false,
	withCount = false,
	unlisted = [],
	timeOf = blockTime
} = {}) {
	/** @type {string[]} */
	const calls = [];
	const server = http.createServer((req, res) => {
		const reply = (/** @type {number} */ status, /** @type {unknown} */ body) => {
			res.writeHead(status, { 'Content-Type': 'application/json' });
			res.end(JSON.stringify(body));
		};
		const path = String(req.url ?? '');
		calls.push(path.replace(/akash1[02-9ac-hj-np-z]+/g, '<address>'));
		if (broken) return reply(500, { error: 'down' });
		const list = /^\/v1\/addresses\/([^/]+)\/transactions\/(\d+)\/(\d+)$/.exec(path);
		if (list) {
			const address = decodeURIComponent(list[1]);
			const mine = txs
				.filter((t) => !unlisted.includes(t.hash))
				.filter((t) => JSON.stringify([t.signers, t.messages]).includes(address))
				.sort((a, b) => b.height - a.height);
			const skip = Number(list[2]);
			const limit = Number(list[3]);
			return reply(200, {
				...(withCount ? { count: mine.length } : { hasMore: skip + limit < mine.length }),
				results: mine.slice(skip, skip + limit).map((t) => ({
					height: t.height,
					datetime: t.datetime,
					hash: t.hash,
					isSuccess: t.isSuccess,
					error: t.error,
					gasUsed: t.gasUsed,
					gasWanted: t.gasWanted,
					fee: t.fee,
					memo: t.memo,
					isSigner: t.signers.includes(address),
					messages: t.messages.map((m) => ({
						id: m.id,
						type: m.type,
						amount: 0,
						isReceiver: false
					}))
				}))
			});
		}
		const block = /^\/v1\/blocks\/(\d+)$/.exec(path);
		if (block) {
			const height = Number(block[1]);
			// As the real one: the block's transactions in its order, messages by type only.
			return reply(200, {
				height,
				datetime: timeOf(height),
				transactions: txs
					.filter((t) => t.height === height)
					.map((t) => ({
						hash: t.hash,
						isSuccess: t.isSuccess,
						error: t.error,
						fee: t.fee,
						datetime: t.datetime,
						messages: t.messages.map((m) => ({ id: m.id, type: m.type, amount: 0 }))
					}))
			});
		}
		const one = /^\/v1\/transactions\/([0-9A-Fa-f]{64})$/.exec(path);
		if (one) {
			const tx = txs.find((t) => t.hash === one[1].toUpperCase());
			return tx ? reply(200, tx) : reply(404, { error: 'not found' });
		}
		return reply(404, { error: 'not found' });
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
	const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
	const url = `http://127.0.0.1:${port}`;
	return {
		url,
		calls,
		close: () =>
			new Promise((resolve) => {
				server.close(() => resolve(undefined));
				server.closeAllConnections?.();
			})
	};
}
