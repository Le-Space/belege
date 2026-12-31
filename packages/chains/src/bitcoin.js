// A Bitcoin wallet, read only, by its account's extended public key: a zpub
// (BIP84, native SegWit, bc1q…), a ypub (BIP49, 3…), or an xpub – which
// wallets hand out for either kind, so with an xpub the address type is said
// at setup: `p2wpkh` (bc1q…) or `p2pkh` (1…).
//
// The key comes with the read (`accountKey`: Belege's app keeps one per wallet
// in the owner's sealed settings and names it in the request's body), or it is
// the one entry `getZpub` hands out: `pnpm setup:bitcoin` puts it into the
// bridge's keychain (account `bitcoin`, JSON `{ key, type }`, with `lookAhead`
// where the person set one). Either way the wallet is named by a fingerprint
// (`btc-` + 8 hex of the key's SHA-256), checked on every read, so another key
// does not book onto its account. A key that came with a read is used for that
// read only and is in no message, no result and no log.
//
// Addresses are derived here (the key is the account; /0/i receive, /1/i
// change) until 20 in a row have never been used (BIP44 gap limit). A wallet
// that gives every invoice an address of its own leaves longer gaps – 20
// invoices in a row paid by bank transfer – and would lose sight of every
// later payment; for it the person sets a higher look-ahead at setup, for the
// receive addresses only: change is sent to one address after the other.
// Each address is asked of an Esplora API (mempool.space by default, or the
// person's own), which limits how fast one may ask; the reader waits then
// (esplora.js):
//   GET /address/<a>                   chain_stats: used? balance
//   GET /address/<a>/txs/chain[/<last>] its confirmed transactions, 25 a page
// That API sees every address asked and this Mac's IP, so it can tell they
// belong together – the consent screen says so; an own Esplora avoids it.
//
// How a transaction becomes entries, from the wallet's point of view (all
// its addresses together):
//   - ours in = sum of inputs from our addresses, ours out = outputs to them
//   - all inputs ours: we sent. The fee is an entry of its own (type fee),
//     the rest is sent to the others (nothing, if all went to our change)
//   - no input ours: we received what went to our addresses
//   - some inputs ours (a payjoin or coinjoin): one entry with the net
//     change, fee included, marked in the memo – rare, and for a person
// Only confirmed transactions are booked; unconfirmed ones are counted.
// Every entry carries the transaction's shape (`utxo`, issue #1037): its
// inputs by address, its outputs, which are ours, the fee and the block – so
// the app can show where the money came from and went, and tell an
// exchange's payout wallet (many outputs, change back to itself) from a
// person. A receipt's sender is asked once more (GET /address/<sender>) for
// how many transactions it has, as a power of ten; the tip of the chain
// (GET /blocks/tip/height) gives the confirmations.
// The log gets counts, never an address, a txid or the key.

import { HDKey } from '@scure/bip32';
import { bech32, createBase58check } from '@scure/base';
import { sha256 } from '@noble/hashes/sha2.js';
import { ripemd160 } from '@noble/hashes/legacy.js';
import { toHex, utf8 } from '@le-space/ledger/bytes';

import { patientGetter } from './esplora.js';
import { txUrl } from './explorer.js';
import { createJsonFetcher, WalletError } from './http.js';
import { unitsToDecimal } from './cosmos.js';
import { FROM_THE_START, startUnknown } from './history-start.js';

/** SLIP-132 version bytes (mainnet) of each extended public key, with its private twin. */
const VERSIONS = /** @type {const} */ ({
	xpub: { public: 0x0488b21e, private: 0x0488ade4 },
	ypub: { public: 0x049d7cb2, private: 0x049d7878 },
	zpub: { public: 0x04b24746, private: 0x04b2430c }
});
/** The address type a prefix means; an xpub says nothing. */
const TYPE_OF = /** @type {const} */ ({ ypub: 'p2sh-p2wpkh', zpub: 'p2wpkh' });
export const ADDRESS_TYPES = /** @type {const} */ (['p2wpkh', 'p2sh-p2wpkh', 'p2pkh']);
const base58check = createBase58check(sha256);
/** BIP44: a wallet's addresses end after this many in a row never used. */
export const GAP_LIMIT = 20;
/**
 * The highest look-ahead a person may set. Every address is a request of about
 * a second at a public Esplora, on every sync: 200 are some five minutes, and
 * an own device that syncs through the bridge waits ten.
 */
export const MAX_LOOK_AHEAD = 200;
/** Outputs (and input addresses) listed by name in `utxo`; the rest only counted and summed. */
const UTXO_LISTED = 12;
const MAX_ADDRESSES = 2000;
/** Pages of 25 transactions read per address; beyond them the read says its start is not proven. */
const MAX_PAGES = 1000;

/**
 * The fingerprint the app knows a key by: `btc-` + the first 8 hex of its
 * SHA-256. Tells two keys apart; says nothing about the addresses.
 *
 * @param {string} key
 */
export function keyFingerprint(key) {
	return `btc-${toHex(sha256(utf8(key.trim()))).slice(0, 8)}`;
}

/**
 * An extended public key and the address type to derive.
 *
 * @param {string} text xpub…, ypub… or zpub…
 * @param {string} [type] required for an xpub
 * @returns {{ account: HDKey, type: 'p2wpkh' | 'p2sh-p2wpkh' | 'p2pkh' }} throws a WalletError when it is none
 */
export function parseExtendedKey(text, type) {
	const key = String(text ?? '').trim();
	const prefix = /** @type {keyof typeof VERSIONS} */ (key.slice(0, 4));
	if (!Object.hasOwn(VERSIONS, prefix)) {
		throw new WalletError('not an extended public key (xpub, ypub or zpub)', 'WALLET_ADDRESS', 400);
	}
	const implied = prefix === 'xpub' ? null : TYPE_OF[prefix];
	const chosen = type ?? implied;
	if (!chosen || !ADDRESS_TYPES.includes(/** @type {any} */ (chosen))) {
		throw new WalletError(
			'an xpub needs its address type: p2wpkh (bc1q…) or p2pkh (1…)',
			'WALLET_ADDRESS',
			400
		);
	}
	if (implied && chosen !== implied) {
		throw new WalletError(`a ${prefix} is ${implied}, not ${chosen}`, 'WALLET_ADDRESS', 400);
	}
	/** @type {HDKey} */ let account;
	try {
		account = HDKey.fromExtendedKey(key, VERSIONS[prefix]);
	} catch {
		throw new WalletError(
			'not a valid extended public key (checksum or length)',
			'WALLET_ADDRESS',
			400
		);
	}
	if (account.privateKey) {
		throw new WalletError('that is a private key; give the public one', 'WALLET_ADDRESS', 400);
	}
	return { account, type: /** @type {'p2wpkh' | 'p2sh-p2wpkh' | 'p2pkh'} */ (chosen) };
}

/** Whether a number can be a wallet's look-ahead. @param {unknown} n @returns {n is number} */
export const isLookAhead = (n) =>
	Number.isInteger(n) && Number(n) >= GAP_LIMIT && Number(n) <= MAX_LOOK_AHEAD;

/**
 * The keychain's entry: JSON `{ key, type, lookAhead? }`, or a bare zpub/ypub.
 * `lookAhead` is how many receive addresses in a row may be unused before the
 * search ends; without one, the usual 20. One that cannot be is refused: with
 * 20 in its place, payments would go missing without a word.
 *
 * @param {string} stored
 */
export function parseStoredKey(stored) {
	/** @type {any} */ let value = null;
	try {
		value = JSON.parse(stored);
	} catch {
		value = { key: stored };
	}
	const key = String(value?.key ?? '').trim();
	const parsed = parseExtendedKey(key, value?.type || undefined);
	const lookAhead = value?.lookAhead ?? GAP_LIMIT;
	if (!isLookAhead(lookAhead)) {
		throw new WalletError(
			`the Bitcoin key's look-ahead must be a whole number from ${GAP_LIMIT} to ${MAX_LOOK_AHEAD}: run \`pnpm setup:bitcoin\``,
			'WALLET_ADDRESS',
			400
		);
	}
	return { key, ...parsed, lookAhead };
}

/** An extended private key of any prefix, wherever it stands in the text. */
const PRIVATE_KEY = /(?:^|[^A-Za-z0-9])[xyztuv]prv/i;
/** A single private key: WIF, or 32 bytes in hex. */
const LONE_PRIVATE_KEY = /^(?:[5KL][1-9A-HJ-NP-Za-km-z]{50,51}|(?:0x)?[0-9a-fA-F]{64})$/;

/**
 * What is wrong with a text typed as an account key, in one word a form can
 * explain – never the text itself:
 *   private    an extended private key (xprv, yprv, zprv …) or a lone one
 *   seed       words, as a seed phrase is written (numbered or not)
 *   format     no xpub, ypub or zpub
 *   checksum   one with a typing or copying mistake
 *   type       an xpub without its address type, or a type the key is not
 *
 * @param {unknown} text
 * @param {string} [type] required for an xpub
 * @returns {'private' | 'seed' | 'format' | 'checksum' | 'type' | null} null: it can be used
 */
export function accountKeyProblem(text, type) {
	const key = String(text ?? '').trim();
	if (PRIVATE_KEY.test(key) || LONE_PRIVATE_KEY.test(key)) return 'private';
	// "1. word", "1) word" and "1 word" count as the word.
	const words = key
		.split(/[\s,;]+/)
		.map((w) => w.replace(/^\(?\d{1,2}[.:)-]*/, ''))
		.filter(Boolean);
	if (words.length >= 3 && words.every((w) => /^\p{L}[\p{L}\p{M}]*$/u.test(w))) return 'seed';
	// Twelve words pasted from lines into a one-line field run together.
	if (/^[\p{Ll}\p{M}]{36,}$/u.test(key)) return 'seed';
	const prefix = /** @type {keyof typeof VERSIONS} */ (key.slice(0, 4));
	if (!Object.hasOwn(VERSIONS, prefix) || /\s/.test(key)) return 'format';
	const implied = prefix === 'xpub' ? null : TYPE_OF[prefix];
	try {
		parseExtendedKey(key, implied ?? 'p2wpkh');
	} catch {
		return 'checksum';
	}
	const chosen = type || implied;
	if (!chosen || !ADDRESS_TYPES.includes(/** @type {any} */ (chosen))) return 'type';
	return implied && chosen !== implied ? 'type' : null;
}

/**
 * The fingerprints one account key can go by: wallets write the same key as
 * xpub, ypub or zpub, and each text has a fingerprint of its own. Two wallets
 * that share one here are one wallet.
 *
 * @param {string} text a key `parseExtendedKey` takes
 * @returns {string[]}
 */
export function accountKeyFingerprints(text) {
	const bytes = base58check.decode(text.trim());
	return Object.values(VERSIONS).map(({ public: version }) => {
		const same = Uint8Array.from(bytes);
		new DataView(same.buffer).setUint32(0, version);
		return keyFingerprint(base58check.encode(same));
	});
}

/**
 * The key a read brings along, checked like anything a caller sends. What is
 * wrong is said without a word of what was sent.
 *
 * @param {unknown} given `{ key, type?, lookAhead? }`
 */
export function parseAccountKey(given) {
	const refuse = (/** @type {string} */ why) =>
		new WalletError(`the account key sent with the request ${why}`, 'WALLET_KEY_INVALID', 400);
	const value = /** @type {any} */ (given);
	if (!value || typeof value !== 'object' || Array.isArray(value) || typeof value.key !== 'string')
		throw refuse('must be an object with a key');
	// An extended key is 111 characters; anything much longer is none.
	if (value.key.length > 200) throw refuse('is too long');
	if (value.type !== undefined && typeof value.type !== 'string')
		throw refuse('has no valid address type');
	const key = value.key.trim();
	const problem = accountKeyProblem(key, value.type);
	if (problem === 'private' || problem === 'seed')
		throw refuse('is a private key or a seed phrase; only a public key is taken');
	if (problem === 'type') throw refuse('has no valid address type');
	if (problem) throw refuse('is not a valid xpub, ypub or zpub');
	const lookAhead = value.lookAhead ?? GAP_LIMIT;
	if (!isLookAhead(lookAhead))
		throw refuse(`needs a look-ahead from ${GAP_LIMIT} to ${MAX_LOOK_AHEAD}`);
	return { key, ...parseExtendedKey(key, value.type), lookAhead };
}

/**
 * The address of the public key at `<chain>/<index>` below the account.
 *
 * @param {HDKey} account
 * @param {'p2wpkh' | 'p2sh-p2wpkh' | 'p2pkh'} type
 * @param {0 | 1} chain 0 receive, 1 change
 * @param {number} index
 */
export function deriveAddress(account, type, chain, index) {
	const pub = account.deriveChild(chain).deriveChild(index).publicKey;
	if (!pub) throw new WalletError('cannot derive a public key', 'WALLET_ADDRESS', 400);
	const hash = ripemd160(sha256(pub));
	if (type === 'p2wpkh') return bech32.encode('bc', [0, ...bech32.toWords(hash)]);
	if (type === 'p2pkh') return base58check.encode(Uint8Array.of(0x00, ...hash));
	// p2sh-p2wpkh: the script hash of `0 <20-byte key hash>`
	const redeem = Uint8Array.of(0x00, 0x14, ...hash);
	return base58check.encode(Uint8Array.of(0x05, ...ripemd160(sha256(redeem))));
}

/**
 * @typedef {object} EsploraTx the parts this module reads
 * @property {string} txid
 * @property {{ confirmed: boolean, block_height?: number, block_time?: number }} status
 * @property {number} fee sats
 * @property {{ prevout: { scriptpubkey_address?: string, value: number } | null }[]} vin
 * @property {{ scriptpubkey_address?: string, value: number }[]} vout
 */

/**
 * @typedef {object} UtxoSide one address of a transaction's inputs, or one output
 * @property {string} address '' for an output without one (OP_RETURN)
 * @property {string} sats a non-negative integer, as a string
 * @property {boolean} own one of our addresses
 * @property {number} [count] inputs: how many of the transaction's inputs came from this address
 */

/**
 * @typedef {object} UtxoShape a transaction's inputs and outputs (issue #1037)
 * @property {UtxoSide[]} inputs grouped by address, in the order they appear; ours and the first others
 * @property {UtxoSide[]} outputs in order; ours, those back to an input's address and the first others
 * @property {number} inputCount every input
 * @property {number} outputCount every output
 * @property {{ count: number, sats: string }} [moreInputs] input addresses not listed
 * @property {{ count: number, sats: string }} [moreOutputs] outputs not listed
 * @property {string} fee sats
 * @property {number} height the block
 * @property {number} [senderTxs] a receipt's sender: its transaction count, floored to a power of ten
 */

/**
 * The shape of one transaction, from our side: what the app shows as its
 * flow. Kept short – a payout of hundreds of outputs lists ours, the change
 * back to the sender and the first others, and counts the rest.
 *
 * @param {EsploraTx} tx
 * @param {Set<string>} own
 * @returns {UtxoShape}
 */
export function utxoShape(tx, own) {
	/** @type {Map<string, UtxoSide>} */
	const byAddress = new Map();
	let inputCount = 0;
	for (const i of tx.vin) {
		if (!i.prevout) continue;
		inputCount++;
		const address = String(i.prevout.scriptpubkey_address ?? '');
		const known = byAddress.get(address);
		if (known) {
			known.sats = String(BigInt(known.sats) + BigInt(i.prevout.value ?? 0));
			known.count = (known.count ?? 1) + 1;
		} else {
			byAddress.set(address, {
				address,
				sats: String(BigInt(i.prevout.value ?? 0)),
				own: own.has(address),
				count: 1
			});
		}
	}
	const senders = new Set(byAddress.keys());
	/** @param {UtxoSide[]} all @param {(s: UtxoSide) => boolean} always */
	const keep = (all, always) => {
		const listed = [];
		let others = 0;
		let count = 0;
		let sats = 0n;
		for (const s of all) {
			if (always(s) || others < UTXO_LISTED) {
				if (!always(s)) others++;
				listed.push(s);
			} else {
				count++;
				sats += BigInt(s.sats);
			}
		}
		return { listed, more: count ? { count, sats: String(sats) } : null };
	};
	const ins = keep([...byAddress.values()], (s) => s.own);
	const outs = keep(
		tx.vout.map((o) => {
			const address = String(o.scriptpubkey_address ?? '');
			return { address, sats: String(BigInt(o.value ?? 0)), own: own.has(address) };
		}),
		(s) => s.own || (Boolean(s.address) && senders.has(s.address))
	);
	return {
		inputs: ins.listed,
		outputs: outs.listed,
		inputCount,
		outputCount: tx.vout.length,
		...(ins.more ? { moreInputs: ins.more } : {}),
		...(outs.more ? { moreOutputs: outs.more } : {}),
		fee: String(BigInt(tx.fee ?? 0)),
		height: tx.status.block_height ?? 0
	};
}

/** A transaction count floored to a power of ten: 0, 1, 10, 100, … – it changes seldom. @param {number} n */
export function txMagnitude(n) {
	const v = Math.floor(Number(n) || 0);
	return v < 1 ? 0 : 10 ** Math.floor(Math.log10(v));
}

/**
 * Entries for our transactions (pure; the tests call it directly).
 *
 * @param {EsploraTx[]} txs confirmed, each once
 * @param {Set<string>} own our addresses
 * @param {import('./registry.js').BitcoinChain} chain
 * @returns {import('./cosmos.js').WalletEntry[]}
 */
export function normalizeBitcoin(txs, own, chain) {
	/** @type {import('./cosmos.js').WalletEntry[]} */
	const entries = [];
	const decimals = chain.native.decimals;
	const btc = (/** @type {bigint} */ sats) => unitsToDecimal(sats, decimals);
	for (const tx of [...txs].sort(
		(a, b) => (a.status.block_height ?? 0) - (b.status.block_height ?? 0)
	)) {
		const inputs = tx.vin.map((i) => i.prevout).filter((p) => p !== null);
		const oursIn = inputs.filter((p) => own.has(String(p?.scriptpubkey_address ?? '')));
		const inSats = oursIn.reduce((s, p) => s + BigInt(p?.value ?? 0), 0n);
		const outSats = tx.vout
			.filter((o) => own.has(String(o.scriptpubkey_address ?? '')))
			.reduce((s, o) => s + BigInt(o.value), 0n);
		const time = new Date((tx.status.block_time ?? 0) * 1000).toISOString();
		const base = {
			hash: tx.txid,
			height: tx.status.block_height ?? 0,
			time,
			date: time.slice(0, 10),
			asset: chain.native.symbol,
			decimals,
			counterpartyLabel: '',
			success: true,
			explorerUrl: txUrl(chain.explorer, tx.txid),
			utxo: utxoShape(tx, own)
		};
		const fee = BigInt(tx.fee ?? 0);
		const allOurs = oursIn.length > 0 && oursIn.length === inputs.length;
		const firstOther = (/** @type {{ scriptpubkey_address?: string }[]} */ list) =>
			list.map((x) => String(x?.scriptpubkey_address ?? '')).find((a) => a && !own.has(a)) ?? '';

		if (allOurs) {
			const sent = inSats - outSats - fee; // what went to others
			if (sent > 0n) {
				entries.push({
					...base,
					id: `${tx.txid}:value`,
					type: 'sent',
					kind: 'transfer',
					amount: btc(-sent),
					counterparty: firstOther(tx.vout),
					memo: ''
				});
			}
			if (fee > 0n) {
				entries.push({
					...base,
					id: `${tx.txid}:fee`,
					type: 'fee',
					kind: 'fee',
					amount: btc(-fee),
					counterparty: '',
					memo: ''
				});
			}
		} else if (oursIn.length === 0) {
			if (outSats > 0n) {
				entries.push({
					...base,
					id: `${tx.txid}:value`,
					type: 'received',
					kind: 'transfer',
					amount: btc(outSats),
					counterparty: firstOther(inputs.map((p) => p ?? {})),
					memo: ''
				});
			}
		} else {
			const net = outSats - inSats;
			if (net !== 0n) {
				entries.push({
					...base,
					id: `${tx.txid}:value`,
					type: net < 0n ? 'sent' : 'received',
					kind: 'transfer',
					amount: btc(net),
					counterparty: firstOther(net < 0n ? tx.vout : inputs.map((p) => p ?? {})),
					memo: 'Inputs from several wallets: the fee is included in this amount.'
				});
			}
		}
	}
	return entries;
}

/**
 * @param {object} options
 * @param {typeof fetch} options.fetch
 * @param {() => Promise<string | null>} options.getZpub the keychain's entry (parseStoredKey), or null
 * @param {number} [options.timeoutMs]
 * @param {(ms: number) => Promise<void>} [options.sleep]
 * @param {number} [options.pauseMs] between requests, to stay under a public API's limit
 */
export function createBitcoinClient({
	fetch: f,
	getZpub,
	timeoutMs,
	sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
	pauseMs = 250
}) {
	/** @param {(url: string) => Promise<any>} getter @returns {(url: string) => Promise<any>} */
	const paced = (getter) => async (url) => {
		if (pauseMs) await sleep(pauseMs);
		return getter(url);
	};
	// For what a sync can do without (a sender's count, the tip): asked, but not waited for.
	const getOptional = paced(createJsonFetcher({ fetch: f, timeoutMs, sleep }));

	async function key() {
		const stored = await getZpub().catch(() => null);
		if (!stored) {
			throw new WalletError(
				'no Bitcoin key in the keychain: run `pnpm setup:bitcoin`',
				'WALLET_NOT_SET_UP',
				503
			);
		}
		return parseStoredKey(stored);
	}

	return {
		/** The fingerprint of the configured zpub, or null. */
		async fingerprint() {
			const stored = await getZpub().catch(() => null);
			if (!stored) return null;
			try {
				return keyFingerprint(parseStoredKey(stored).key);
			} catch {
				return null;
			}
		},

		/**
		 * @param {{ chain: import('./registry.js').BitcoinChain, address: string, endpoints: { api: string }, accountKey?: unknown }} params
		 *   `address` is the fingerprint the app knows the wallet by; `accountKey` the
		 *   wallet's own key `{ key, type?, lookAhead? }`, read instead of `getZpub`'s
		 *   and kept nowhere. `keyFrom` in the answer says which of the two was read:
		 *   a bridge from before this one leaves the parameter out and says nothing.
		 */
		async history({ chain, address, endpoints, accountKey }) {
			const sent = accountKey !== undefined && accountKey !== null;
			const {
				key: text,
				account,
				type,
				lookAhead
			} = sent ? parseAccountKey(accountKey) : await key();
			if (address !== keyFingerprint(text)) {
				if (sent) {
					throw new WalletError(
						'the account key sent with the request is not this wallet’s',
						'WALLET_KEY_MISMATCH',
						409
					);
				}
				throw new WalletError(
					'the Bitcoin key in the keychain is not the one this wallet was added with',
					'WALLET_KEY_CHANGED',
					409
				);
			}

			const get = paced(patientGetter(endpoints.api, { fetch: f, timeoutMs, sleep }));

			/** @type {Map<string, { funded: bigint, spent: bigint, txs: number }>} */
			const used = new Map();
			/** @type {Set<string>} */
			const own = new Set();
			for (const branch of /** @type {const} */ ([0, 1])) {
				const limit = branch === 0 ? lookAhead : GAP_LIMIT;
				let unused = 0;
				for (let i = 0; unused < limit; i++) {
					if (own.size >= MAX_ADDRESSES) {
						throw new WalletError('more than 2000 addresses in use', 'WALLET_TOO_LARGE', 413);
					}
					const a = deriveAddress(account, type, branch, i);
					own.add(a);
					const info = await get(`${endpoints.api}/address/${a}`);
					const s = info?.chain_stats ?? {};
					const txs = Number(s.tx_count ?? 0) + Number(info?.mempool_stats?.tx_count ?? 0);
					if (txs === 0) {
						unused++;
						continue;
					}
					unused = 0;
					used.set(a, {
						funded: BigInt(s.funded_txo_sum ?? 0),
						spent: BigInt(s.spent_txo_sum ?? 0),
						txs: Number(s.tx_count ?? 0)
					});
				}
			}

			/** @type {Map<string, EsploraTx>} */
			const confirmed = new Map();
			// An address with more pages than are read: its oldest are not among them.
			let cut = false;
			for (const [a, stats] of used) {
				if (!stats.txs) continue;
				let last = '';
				for (let page = 0; ; page++) {
					if (page >= MAX_PAGES) {
						cut = true;
						break;
					}
					/** @type {EsploraTx[]} */
					const list = await get(
						`${endpoints.api}/address/${a}/txs/chain${last ? `/${last}` : ''}`
					);
					if (!Array.isArray(list) || !list.length) break;
					for (const tx of list) if (tx?.status?.confirmed) confirmed.set(tx.txid, tx);
					last = list[list.length - 1].txid;
					if (list.length < 25) break;
				}
			}
			const balance = [...used.values()].reduce((s, u) => s + u.funded - u.spent, 0n);
			const entries = normalizeBitcoin([...confirmed.values()], own, chain);
			// A receipt's sender: how busy it is, once per address. A sender that
			// cannot be asked is left without – the app then judges by the shape.
			/** @type {Map<string, number | null>} */
			const busy = new Map();
			for (const e of entries) {
				if (e.type !== 'received' || !e.utxo || e.utxo.inputs.some((i) => i.own)) continue;
				const sender = e.utxo.inputs.find((i) => i.address)?.address;
				if (!sender) continue;
				if (!busy.has(sender)) {
					const info = await getOptional(`${endpoints.api}/address/${sender}`).catch(() => null);
					const n = Number(info?.chain_stats?.tx_count);
					busy.set(sender, Number.isFinite(n) && n > 0 ? txMagnitude(n) : null);
				}
				const n = busy.get(sender);
				if (n) e.utxo.senderTxs = n;
			}
			const tip = Number(await getOptional(`${endpoints.api}/blocks/tip/height`).catch(() => NaN));
			return {
				entries,
				balances: [
					{
						asset: chain.native.symbol,
						amount: unitsToDecimal(balance, chain.native.decimals),
						decimals: chain.native.decimals
					}
				],
				transactions: confirmed.size,
				unknownAssets: 0,
				history: {
					earliestHeight: 0,
					earliestTime: null,
					pruned: false,
					start: cut ? startUnknown('limit') : FROM_THE_START
				},
				addresses: { used: used.size, derived: own.size },
				...(Number.isInteger(tip) && tip > 0 ? { tipHeight: tip } : {}),
				keyFrom: /** @type {'request' | 'keychain'} */ (sent ? 'request' : 'keychain'),
				addressUrl: ''
			};
		}
	};
}
