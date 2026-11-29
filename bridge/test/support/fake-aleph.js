// A fake Aleph API on 127.0.0.1 for tests: balance, credit history (with its
// filters and pages), its summary, and messages. Every address, hash and
// amount here is made up.
//
// For the backup (aleph-backup.js) it is also Aleph's IPFS host and takes
// STORE messages, as strictly as the real ones were measured (2026-10-02 and
// 2026-10-03):
//   POST /api/v0/add       multipart `file` → one JSON line { Name, Hash, Size }
//   POST /api/v0/messages  { message, sync }: a STORE whose item_hash is the
//                          sha-256 of its content, whose content names a CID
//                          that was added, and whose signature (personal_sign)
//                          is the sender's → 200 `processed`. A wrong
//                          signature → 202 `pending`, as Aleph answers before
//                          it rejects the message; a malformed one → 422.
//                          The content's `address` is the paying account: the
//                          sender itself, or an owner whose `security`
//                          aggregate lets the sender send STORE on that
//                          channel (otherwise 202, then `rejected`). With
//                          `payment: { type: 'credit' }` the owner needs
//                          credit for a day of the file, about 54 credits per
//                          MiB (otherwise 202, then `rejected` with error 6
//                          and the amounts, as Aleph answered); without a
//                          payment Aleph books `hold` and processes it.
//                          An AGGREGATE on channel `security`, key
//                          `security`, sent by the account itself, sets that
//                          account's authorizations. Any other AGGREGATE (the
//                          app's vault index, #406) is kept under its key for
//                          the address that sent it, its fields merged into
//                          what was there, as Aleph does; only the address
//                          itself may send one for itself.
//                          A FORGET names STOREs by item hash; as pyaleph
//                          checks it since 0.11 (aleph-im/pyaleph#1156), its
//                          sender must be one who could have sent each target:
//                          the target's owner, or a delegate the owner lets
//                          send STORE on the target's channel – whoever sent
//                          the target. Processed: the targets are
//                          `forgotten`; one not processed (or unknown) keeps
//                          it `pending`, as Aleph retries; one the sender
//                          could not have sent → `rejected`, error 3.
//   GET  /api/v0/messages/<item hash>   a STORE's or AGGREGATE's status, with
//                          `error_code` and `details` when rejected
//   GET  /api/v0/aggregates/<address>.json?keys=security   the authorizations
//   GET  /api/v0/aggregates/<address>.json?keys=<key>   any other aggregate kept
//   GET  /api/v0/aggregates/<address>.json?keys=corechannel  Aleph's core channel
//                          nodes, as `holders()` set them
//
// For the hosted bridge's VM (#587), Aleph as far as a start and a stop need it,
// with one confidential node served from the same port:
//   POST /api/v0/messages  an INSTANCE sent by its `address` or by a delegate
//                          the address's `security` aggregate lets send
//                          INSTANCE (Le Space's sub-account and the books'
//                          key), paid in credits by the address: processed
//                          when it holds a day of the VM
//                          (FAKE_INSTANCE_CREDITS_PER_HOUR), otherwise
//                          `rejected` with error 6. A FORGET of it by the
//                          address or a delegate allowed FORGET makes it
//                          `forgotten`, and the node drops it; a second
//                          FORGET of a forgotten one is `rejected` (#1036).
//                          The `port-forwarding` AGGREGATE likewise, by the
//                          address or a delegate allowed that key.
//   GET  /api/v0/messages/<item hash>   the INSTANCE with its content and
//                          status, and `forgotten_by` once forgotten; a
//                          FORGET with its sender, time and content, and
//                          `reception_time`: when it came (a pre-signed one,
//                          #1059, carries an older `time`). The right to
//                          forget is checked when the FORGET comes, against
//                          the delegations then, not when it was signed.
//   POST /api/v0/price/estimate   the VM's price, per second
//   GET  /crns.json        Aleph's node list: the fake node (FAKE_CRN), at this
//                          server's address, confidential, with room
//   POST /control/allocation/notify   the node places a processed INSTANCE;
//                          503 for one it does not know yet
//   GET  /v2/about/executions/list   what the node runs, with 443 mapped once
//                          the owner's `port-forwarding` aggregate names it;
//                          after `failStarts(true)` a VM it placed is listed
//                          as Aleph's nodes list one they could not bring up
//                          (allocation `failed`, `startup_failed`)
//
// And, for "Wer hält es?" (app backup/holders.js), what the public services
// beside Aleph answer, as `holders()` set them:
//   GET  /routing/v1/providers/<cid>   the peers announcing a CID, as NDJSON
//                          (IPFS delegated routing)
//   GET  /geo/<ip>         where an IP is, in ipwho.is' shape
//   GET  /api/v0/messages.json   STOREs by `addresses` (the sender) or
//                          `owners` (the paying account), `channels` and
//                          `refs` (a STORE's free-text `ref`), processed ones
//                          only, by `pagination` and `page`, with the total of
//                          what matched; with `msgTypes=INSTANCE`, the
//                          processed INSTANCEs by `addresses` (the sender)
//
// Any page may ask, as Aleph's API answers browsers (checked 2026-10-04): a
// preflight gets the asking origin back with POST and CONTENT-TYPE allowed,
// and every answer names that origin. With `cors.uploadPreflight` false, the
// IPFS host's `add` answers a preflight without allowing the origin, as
// ipfs.aleph.cloud does for every page but its console (aleph-im/pyaleph#1280):
// an upload that wants its progress is refused, a plain one goes through.
// With `cors.ingestGone`, `add` answers 404, as Aleph's IPFS hosts have
// since 2026-10-26; then `POST /api/v0/ipfs/add_file` (an API node's) takes
// a file and answers { status, hash, name, size } with the file's UnixFS CID
// (computed as the storage bridge computes it before the upload): without a
// `metadata` part up to 25 MiB, kept for nobody; with one – a signed STORE
// whose content names that CID, else 422 – judged like a STORE sent on its
// own (signature, grant, credits) and kept in the same call: 200 when
// processed, 202 while pending.
import http from 'node:http';
import { createHash } from 'node:crypto';

import { secp256k1 } from '@noble/curves/secp256k1.js';
import { keccak_256 } from '@noble/hashes/sha3.js';
import { unixfsCid } from '@le-space/orbitdb-storage-bridge/backends/aleph-upload';

import { toChecksumAddress } from '@le-space/chains/evm';
import { addressOf } from '../../src/aleph-backup.js';

/** The fake confidential node's hash. */
export const FAKE_CRN = 'c'.repeat(64);

/** What the fake charges for a hosted bridge's VM, per hour. */
export const FAKE_INSTANCE_CREDITS_PER_HOUR = 1800;

/** The host port the fake node maps the VM's 443 to. */
export const FAKE_MAPPED_443 = 24443;

/** The Aleph account a backup key pays from, for a spec that funds it. */
export const alephAccountOf = addressOf;

/**
 * The CID Aleph's IPFS host gives bytes: UnixFS with `ipfs add`'s defaults, as
 * the storage bridge computes it – a restore builds the DAG again from what
 * the gateway served, so a CID of another shape would be refused there.
 * @param {Uint8Array} bytes
 */
const cidOf = (bytes) => unixfsCid(bytes);

/** The address that signed a personal_sign message, or null. @param {string} signature @param {string} message */
function signerOf(signature, message) {
	try {
		const sig = Buffer.from(signature.replace(/^0x/, ''), 'hex');
		if (sig.length !== 65) return null;
		const body = new TextEncoder().encode(message);
		const prefix = new TextEncoder().encode(`\x19Ethereum Signed Message:\n${body.length}`);
		const digest = keccak_256(new Uint8Array([...prefix, ...body]));
		const recovered = new Uint8Array([sig[64] - 27, ...sig.subarray(0, 64)]);
		const pub = secp256k1.Point.fromBytes(
			secp256k1.recoverPublicKey(recovered, digest, { prehash: false })
		).toBytes(false);
		return toChecksumAddress(
			`0x${Buffer.from(keccak_256(pub.slice(1)).slice(-20)).toString('hex')}`
		);
	} catch {
		return null;
	}
}

/** A made-up 0x address from a phrase. @param {string} phrase */
export const fakeAlephAddress = (phrase) =>
	`0x${createHash('sha256').update(`aleph ${phrase}`).digest('hex').slice(0, 40)}`;

/** A made-up item hash. @param {string} phrase */
export const fakeItemHash = (phrase) => createHash('sha256').update(`item ${phrase}`).digest('hex');

/**
 * Credits a day of keeping costs, per MiB: 107.804934183756585600 for 2 MiB,
 * as Aleph asked on 2026-10-03.
 */
export const FAKE_CREDITS_PER_MIB_DAY = 107.8049341837565856 / 2;

/**
 * @typedef {object} FakeRow
 * @property {string} at ISO
 * @property {number} amount credits; negative leaves
 * @property {string} [paymentMethod] `credit_expense` for consumption
 * @property {string} [originRef] `storage`, or a billing message's hash
 * @property {string} [origin] a billed instance's item hash, or a transfer's other account
 * @property {string} [price] USD per credit, a purchase's
 * @property {string} [txHash]
 * @property {number} [count] resources billed
 * @property {number} [sizeMib]
 */

/**
 * @param {object} options
 * @param {Record<string, { balance: number, rows: FakeRow[] }>} options.accounts by address, in any
 *   case; answered only when asked in the EIP-55 checksummed form, as Aleph does (a lower-case
 *   address gets a balance of 0 and no history)
 * @param {Record<string, { type: string, name?: string, content?: any }>} [options.messages] by item
 *   hash; `content` is answered as it is (an INSTANCE's, #585), else a name in the metadata. The
 *   object is read at each request, so a test may add to it later.
 */
export async function startFakeAleph({ accounts: given, messages = {} }) {
	const accounts = Object.fromEntries(
		Object.entries(given).map(([address, account]) => [toChecksumAddress(address), account])
	);
	/** @type {string[]} */
	const calls = [];
	/** What was uploaded, by id. @type {Map<string, Uint8Array>} */
	const added = new Map();
	/** The STORE messages taken: their sender, CID, channel and status. */
	const stores =
		/** @type {{ sender: string, cid: string, channel: string, status: string, owner: string, time: number, itemHash: string, payment: string | null, ref?: string, errorCode?: number, details?: unknown }[]} */ ([]);
	/** Each account's `security` authorizations, by checksummed address. @type {Map<string, any[]>} */
	const authorizations = new Map();
	/** The AGGREGATE messages taken, by item hash. @type {Map<string, { status: string }>} */
	const aggregates = new Map();
	/** Other aggregates, by checksummed address, then key. @type {Map<string, Record<string, any>>} */
	const kept = new Map();
	/** The FORGET messages taken, by item hash. @type {Map<string, { status: string, errorCode?: number, time?: number, content?: any, sender?: string, receivedAt?: number }>} */
	const forgets = new Map();
	/**
	 * The INSTANCE messages taken, by item hash; `placed` once the node was told.
	 * @type {Map<string, { status: string, errorCode?: number, content: any, sender: string, address: string, time: number, placed: boolean, failed?: boolean, forgottenBy?: string[] }>}
	 */
	const instances = new Map();
	/** An INSTANCE forgotten by the FORGET `forget`: the node drops it, and Aleph says which FORGET it was. @param {any} vm @param {string} forget */
	const forgetInstance = (vm, forget) =>
		Object.assign(vm, {
			status: 'forgotten',
			placed: false,
			forgottenBy: [...(vm.forgottenBy ?? []), forget]
		});
	/** This server's own address, the fake node's too; set once it listens. */
	let self = '';
	/** How the IPFS host answers a preflight (see the head of this file). */
	const cors = {
		uploadPreflight: true,
		/** `add` answers 404, as Aleph's IPFS hosts do since 2026-10-26 */
		ingestGone: false,
		/** @type {Promise<unknown> | null} answered once this settles */
		holdUploads: /** @type {Promise<unknown> | null} */ (null)
	};
	/** How STORE messages are judged: `pending` holds every new one at pending, as Aleph does before it decides. */
	const judge = { pending: false };
	/** What "Wer hält es?" is told. */
	const network = {
		/** @type {{ name: string, multiaddress: string, status: string }[] | null} */
		nodes: null,
		/** @type {Record<string, { ID: string, Addrs: string[] }[]>} by CID */
		providers: {},
		/** @type {Record<string, { country: string, country_code: string, city: string, org: string }>} by IP */
		places: {}
	};
	/** Whether the node fails every VM it places (`failStarts()`). */
	let failStarts = false;
	/** Does `owner` let `sender` send a STORE on `channel`? @param {string} owner @param {string} sender @param {string} channel */
	const allowed = (owner, sender, channel) =>
		(authorizations.get(toChecksumAddress(owner)) ?? []).some(
			(a) =>
				String(a?.address).toLowerCase() === sender.toLowerCase() &&
				(!a.types?.length || a.types.includes('STORE')) &&
				(!a.channels?.length || a.channels.includes(channel)) &&
				(!a.chain || a.chain === 'ETH')
		);
	/**
	 * May `sender` send a message of `type` for `address`: it is the address,
	 * or the address's `security` aggregate lets it (for an AGGREGATE, also
	 * that key).
	 *
	 * @param {string} address @param {string} sender @param {string} type @param {string} [key]
	 */
	const mayActFor = (address, sender, type, key) =>
		String(address).toLowerCase() === String(sender).toLowerCase() ||
		(authorizations.get(toChecksumAddress(String(address))) ?? []).some(
			(a) =>
				String(a?.address).toLowerCase() === String(sender).toLowerCase() &&
				(!a.types?.length || a.types.includes(type)) &&
				(!key || !a.aggregate_keys?.length || a.aggregate_keys.includes(key)) &&
				(!a.chain || a.chain === 'ETH')
		);
	/**
	 * A STORE message, as Aleph judges it: its shape, the signature, the
	 * owner's grant to the sender, the owner's credits. Kept in `stores`;
	 * null when it is not a STORE this fake takes.
	 *
	 * @param {any} m @param {any} content @param {{ hashOk: boolean, signatureOk: boolean }} checks
	 */
	function takeStore(m, content, { hashOk, signatureOk }) {
		const shapeOk =
			hashOk &&
			m.chain === 'ETH' &&
			m.type === 'STORE' &&
			m.item_type === 'inline' &&
			typeof m.channel === 'string' &&
			typeof m.time === 'number' &&
			content?.item_type === 'ipfs' &&
			typeof content?.address === 'string' &&
			added.has(content?.item_hash) &&
			(content.payment === undefined || ['credit', 'hold'].includes(content.payment?.type));
		if (!shapeOk) return null;
		const payment = content.payment?.type ?? null;
		/** @type {{ status: string, errorCode?: number, details?: unknown }} */
		let verdict = { status: 'processed' };
		if (!signatureOk || judge.pending) verdict = { status: 'pending' };
		else if (content.address !== m.sender && !allowed(content.address, m.sender, m.channel)) {
			verdict = { status: 'rejected', errorCode: 3, details: { errors: ['not authorized'] } };
		} else if (payment === 'credit') {
			// The paying account is the owner, never the sender (measured 2026-10-03).
			const credits = accounts[toChecksumAddress(content.address)]?.balance ?? 0;
			const mib = /** @type {Uint8Array} */ (added.get(content.item_hash)).length / 1048576;
			const required = mib * FAKE_CREDITS_PER_MIB_DAY;
			if (credits < required) {
				verdict = {
					status: 'rejected',
					errorCode: 6,
					details: {
						errors: [
							{
								account_credits: String(credits),
								min_runtime_days: 1,
								required_credits: required.toFixed(18)
							}
						]
					}
				};
			}
		}
		stores.push({
			sender: m.sender,
			cid: content.item_hash,
			channel: m.channel,
			owner: content.address,
			time: content.time,
			itemHash: m.item_hash,
			payment,
			...(typeof content.ref === 'string' && content.ref ? { ref: content.ref } : {}),
			...(Number.isInteger(content.size) ? { size: content.size } : {}),
			...verdict
		});
		return verdict;
	}

	const server = http.createServer(async (req, res) => {
		const url = new URL(String(req.url), 'http://x');
		const origin = String(req.headers.origin ?? '*');
		const reply = (/** @type {number} */ status, /** @type {unknown} */ body) => {
			res.writeHead(status, {
				'Content-Type': 'application/json',
				'Access-Control-Allow-Origin': origin
			});
			res.end(JSON.stringify(body));
		};
		if (req.method === 'OPTIONS' && !cors.uploadPreflight && url.pathname === '/api/v0/add') {
			res.writeHead(200, { 'Access-Control-Allow-Methods': 'GET,OPTIONS,POST' });
			return res.end();
		}
		if (req.method === 'OPTIONS') {
			res.writeHead(200, {
				// As Aleph's hosts answer: never kept, every upload asks again.
				'Access-Control-Max-Age': '0',
				'Access-Control-Allow-Origin': origin,
				'Access-Control-Allow-Methods': 'POST',
				'Access-Control-Allow-Headers': 'CONTENT-TYPE'
			});
			return res.end();
		}
		calls.push(url.pathname.replace(/0x[0-9a-fA-F]{40}/g, '<address>'));
		const ipfs = /^\/ipfs\/([A-Za-z0-9]+)$/.exec(url.pathname);
		if (req.method === 'GET' && ipfs) {
			// Aleph's gateway: the bytes as they were added, readable by any page.
			const bytes = added.get(ipfs[1]);
			if (!bytes) return reply(404, { error: 'not found' });
			res.writeHead(200, {
				'Content-Type': 'application/octet-stream',
				'Access-Control-Allow-Origin': '*'
			});
			return res.end(Buffer.from(bytes));
		}
		if (req.method === 'GET' && url.pathname === '/api/v0/messages.json') {
			// Only the filters the bridge sends; and only messages Aleph kept.
			// `addresses` matches the sender, `owners` the paying account (measured).
			const senders = (url.searchParams.get('addresses') ?? '').split(',').filter(Boolean);
			const owners = (url.searchParams.get('owners') ?? '').split(',').filter(Boolean);
			const channels = (url.searchParams.get('channels') ?? '').split(',').filter(Boolean);
			const refs = (url.searchParams.get('refs') ?? '').split(',').filter(Boolean);
			const per = Math.max(1, Number(url.searchParams.get('pagination') ?? 20));
			const page = Math.max(1, Number(url.searchParams.get('page') ?? 1));
			if (url.searchParams.get('msgTypes') === 'INSTANCE') {
				// The VMs Aleph still holds (a forgotten one it no longer lists), by sender.
				const vms = [...instances]
					.filter(([, v]) => v.status === 'processed')
					.filter(([, v]) => !senders.length || senders.includes(v.sender))
					.sort(([, a], [, b]) => b.time - a.time);
				return reply(200, {
					messages: vms.slice((page - 1) * per, page * per).map(([hash, v]) => ({
						type: 'INSTANCE',
						item_hash: hash,
						sender: v.sender,
						time: v.time,
						content: v.content
					})),
					pagination_page: page,
					pagination_total: vms.length,
					pagination_per_page: per
				});
			}
			if (url.searchParams.get('msgTypes') !== 'STORE') return reply(400, { error: 'msgTypes' });
			const matched = stores
				.filter((s) => s.status === 'processed')
				.filter((s) => !senders.length || senders.includes(s.sender))
				.filter((s) => !owners.length || owners.includes(s.owner))
				.filter((s) => !channels.length || channels.includes(s.channel))
				.filter((s) => !refs.length || (s.ref && refs.includes(s.ref)))
				.sort((a, b) => b.time - a.time);
			return reply(200, {
				messages: matched.slice((page - 1) * per, page * per).map((s) => ({
					type: 'STORE',
					item_hash: s.itemHash,
					sender: s.sender,
					channel: s.channel,
					content: {
						address: s.owner,
						item_type: 'ipfs',
						item_hash: s.cid,
						...(s.payment ? { payment: { type: s.payment } } : {}),
						...(s.ref ? { ref: s.ref } : {}),
						...(Number.isInteger(s.size) ? { size: s.size } : {}),
						time: s.time
					}
				})),
				pagination_page: page,
				pagination_total: matched.length,
				pagination_per_page: per
			});
		}
		if (req.method === 'POST' && url.pathname === '/api/v0/add' && cors.ingestGone) {
			res.writeHead(404, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' });
			return res.end('404 page not found');
		}
		if (
			req.method === 'POST' &&
			(url.pathname === '/api/v0/add' || url.pathname === '/api/v0/ipfs/add_file')
		) {
			// A test may hold the answer, to look at the page while it uploads.
			if (cors.holdUploads) await cors.holdUploads;
			const form = await new Request('http://x', {
				method: 'POST',
				headers: { 'content-type': String(req.headers['content-type'] ?? '') },
				body: /** @type {any} */ (req),
				duplex: 'half'
			})
				.formData()
				.catch(() => null);
			const file = form?.get('file');
			if (!file || typeof file === 'string') return reply(400, { Message: 'no file' });
			const bytes = new Uint8Array(await file.arrayBuffer());
			if (url.pathname === '/api/v0/ipfs/add_file') {
				// An API node (measured 2026-10-27): the file's UnixFS CID, as the
				// storage bridge computes it before the upload; a signed STORE in
				// `metadata` kept in the same call once the CID it names is the one
				// made, else 422; without one at most 25 MiB.
				const metadata = form?.get('metadata');
				if (!metadata && bytes.length > 25 * 1024 * 1024) {
					return reply(413, { error: 'File too large' });
				}
				const hash = await unixfsCid(bytes);
				added.set(hash, bytes);
				if (typeof metadata !== 'string') {
					return reply(200, { status: 'success', hash, name: file.name, size: bytes.length });
				}
				let m2;
				let content2;
				try {
					m2 = JSON.parse(metadata).message;
					content2 = JSON.parse(m2.item_content);
				} catch {
					return reply(422, { error: 'Could not decode metadata' });
				}
				if (content2?.item_hash !== hash) {
					return reply(422, {
						error: `File hash does not match (${hash} != ${content2?.item_hash})`
					});
				}
				const verdict = takeStore(m2, content2, {
					hashOk:
						m2.item_hash === createHash('sha256').update(String(m2.item_content)).digest('hex'),
					signatureOk:
						signerOf(
							String(m2.signature ?? ''),
							[m2.chain, m2.sender, m2.type, m2.item_hash].join('\n')
						) === toChecksumAddress(String(m2.sender))
				});
				if (!verdict) return reply(422, { error: 'not a STORE message this fake takes' });
				return reply(verdict.status === 'processed' ? 200 : 202, {
					status: 'success',
					hash,
					name: file.name,
					size: bytes.length
				});
			}
			const hash = await cidOf(bytes);
			added.set(hash, bytes);
			// As Aleph's host answers: any page may read it (the app uploads from the browser).
			res.writeHead(200, {
				'Content-Type': 'application/json',
				'Access-Control-Allow-Origin': '*'
			});
			return res.end(
				`${JSON.stringify({ Name: file.name, Hash: hash, Size: String(bytes.length) })}\n`
			);
		}
		if (req.method === 'POST' && url.pathname === '/api/v0/messages') {
			/** @type {Buffer[]} */ const chunks = [];
			for await (const c of req) chunks.push(c);
			const m = /** @type {any} */ (
				(() => {
					try {
						return JSON.parse(Buffer.concat(chunks).toString('utf8')).message;
					} catch {
						return null;
					}
				})()
			);
			let content;
			try {
				content = JSON.parse(m?.item_content);
			} catch {
				return reply(422, { error: 'item_content is not JSON' });
			}
			const hashOk =
				m.item_hash === createHash('sha256').update(String(m.item_content)).digest('hex');
			const signed = signerOf(
				String(m.signature ?? ''),
				[m.chain, m.sender, m.type, m.item_hash].join('\n')
			);
			const signatureOk = signed === toChecksumAddress(String(m.sender));
			const answer = (/** @type {string} */ status) =>
				reply(status === 'processed' ? 200 : 202, {
					publication_status: { status: 'success', failed: [] },
					// Aleph answers before it has decided: anything but a processed message is pending here.
					message_status: status === 'processed' ? 'processed' : 'pending'
				});

			if (m?.type === 'AGGREGATE' && content?.key !== 'security') {
				const shapeOk =
					hashOk &&
					m.chain === 'ETH' &&
					m.item_type === 'inline' &&
					typeof m.channel === 'string' &&
					typeof content?.key === 'string' &&
					typeof content?.address === 'string' &&
					content?.content &&
					typeof content.content === 'object';
				if (!shapeOk) return reply(422, { error: 'not an AGGREGATE this fake takes' });
				const status =
					signatureOk && mayActFor(content.address, m.sender, 'AGGREGATE', content.key)
						? 'processed'
						: 'rejected';
				aggregates.set(m.item_hash, { status });
				if (status === 'processed') {
					const address = toChecksumAddress(content.address);
					const all = kept.get(address) ?? {};
					all[content.key] = { ...(all[content.key] ?? {}), ...content.content };
					kept.set(address, all);
				}
				return answer(status);
			}
			if (m?.type === 'AGGREGATE') {
				const shapeOk =
					hashOk &&
					m.chain === 'ETH' &&
					m.item_type === 'inline' &&
					m.channel === 'security' &&
					content?.key === 'security' &&
					content?.address === m.sender &&
					Array.isArray(content?.content?.authorizations);
				if (!shapeOk) return reply(422, { error: 'not an AGGREGATE this fake takes' });
				const status = signatureOk ? 'processed' : 'rejected';
				aggregates.set(m.item_hash, { status });
				if (status === 'processed') {
					authorizations.set(toChecksumAddress(m.sender), content.content.authorizations);
				}
				return answer(status);
			}

			if (m?.type === 'INSTANCE') {
				const shapeOk =
					hashOk &&
					m.chain === 'ETH' &&
					m.item_type === 'inline' &&
					typeof m.channel === 'string' &&
					typeof content?.address === 'string' &&
					content?.payment?.type === 'credit' &&
					/^[0-9a-f]{64}$/.test(content?.rootfs?.parent?.ref ?? '') &&
					Array.isArray(content?.environment?.trusted_execution?.measurements);
				if (!shapeOk) return reply(422, { error: 'not an INSTANCE this fake takes' });
				/** @type {{ status: string, errorCode?: number }} */
				let verdict = { status: 'processed' };
				if (!signatureOk) verdict = { status: 'rejected', errorCode: 0 };
				else if (!mayActFor(content.address, m.sender, 'INSTANCE'))
					verdict = { status: 'rejected', errorCode: 3 };
				else {
					const credits = accounts[toChecksumAddress(content.address)]?.balance ?? 0;
					if (credits < 24 * FAKE_INSTANCE_CREDITS_PER_HOUR) {
						verdict = { status: 'rejected', errorCode: 6 };
					}
				}
				instances.set(m.item_hash, {
					...verdict,
					content,
					sender: m.sender,
					address: content.address,
					time: m.time,
					placed: false
				});
				return answer(verdict.status);
			}
			if (
				m?.type === 'FORGET' &&
				content?.hashes?.some((/** @type {string} */ h) => instances.has(h))
			) {
				const own =
					hashOk &&
					signatureOk &&
					content.hashes.every((/** @type {string} */ h) => {
						const vm = instances.get(h);
						return (
							vm &&
							String(vm.address).toLowerCase() === String(content.address).toLowerCase() &&
							mayActFor(vm.address, m.sender, 'FORGET')
						);
					});
				// A FORGET of an INSTANCE forgotten already is refused, as Aleph may (#1036).
				const again = content.hashes.some(
					(/** @type {string} */ h) => instances.get(h)?.status === 'forgotten'
				);
				const verdict =
					own && !again ? { status: 'processed' } : { status: 'rejected', errorCode: 3 };
				if (verdict.status === 'processed') {
					for (const h of content.hashes) {
						const vm = instances.get(h);
						if (vm) forgetInstance(vm, m.item_hash);
					}
				}
				// When it came, as Aleph's `reception_time`: a FORGET signed long before (the hosted
				// bridge's own, #1059) carries its signing time in `time`.
				forgets.set(m.item_hash, {
					...verdict,
					time: m.time,
					content,
					sender: m.sender,
					receivedAt: Date.now() / 1000
				});
				return answer(verdict.status);
			}

			if (m?.type === 'FORGET') {
				const shapeOk =
					hashOk &&
					m.chain === 'ETH' &&
					m.item_type === 'inline' &&
					typeof m.channel === 'string' &&
					typeof content?.address === 'string' &&
					Array.isArray(content?.hashes) &&
					content.hashes.length > 0 &&
					content.hashes.length <= 1000 &&
					content.hashes.every((/** @type {unknown} */ h) => typeof h === 'string');
				if (!shapeOk) return reply(422, { error: 'not a FORGET this fake takes' });
				const targets = content.hashes.map((/** @type {string} */ h) =>
					stores.find((s) => s.itemHash === h)
				);
				/** @type {{ status: string, errorCode?: number }} */
				let verdict = { status: 'processed' };
				if (!signatureOk) verdict = { status: 'pending' };
				else if (
					targets.some(
						(/** @type {any} */ s) => !s || !['processed', 'forgotten'].includes(s.status)
					)
				) {
					verdict = { status: 'pending' };
				} else if (
					targets.some(
						(/** @type {any} */ s) =>
							s.status !== 'forgotten' &&
							toChecksumAddress(s.owner) !== toChecksumAddress(m.sender) &&
							!allowed(s.owner, m.sender, s.channel)
					)
				) {
					verdict = { status: 'rejected', errorCode: 3 };
				}
				if (verdict.status === 'processed') {
					for (const s of targets) s.status = 'forgotten';
				}
				forgets.set(m.item_hash, verdict);
				return answer(verdict.status);
			}

			const verdict = takeStore(m, content, { hashOk, signatureOk });
			if (!verdict) return reply(422, { error: 'not a STORE message this fake takes' });
			return answer(verdict.status);
		}
		if (req.method === 'POST' && url.pathname === '/api/v0/price/estimate') {
			return reply(200, { cost: String(FAKE_INSTANCE_CREDITS_PER_HOUR / 3600) });
		}
		if (req.method === 'GET' && url.pathname === '/crns.json') {
			return reply(200, {
				crns: [
					{
						hash: FAKE_CRN,
						name: 'Fake TEE node',
						address: self,
						score: 0.9,
						confidential_support: true,
						system_usage: {
							active: true,
							cpu: { count: 8, load_average: { load1: 0.5 } },
							mem: { available_kB: 8 * 1024 * 1024 },
							disk: { available_kB: 100 * 1024 * 1024 }
						}
					}
				]
			});
		}
		if (req.method === 'POST' && url.pathname === '/control/allocation/notify') {
			/** @type {Buffer[]} */ const chunks = [];
			for await (const c of req) chunks.push(c);
			let asked = '';
			try {
				asked = String(JSON.parse(Buffer.concat(chunks).toString('utf8'))?.instance ?? '');
			} catch {
				return reply(400, { error: 'not JSON' });
			}
			const vm = instances.get(asked);
			if (!vm || vm.status !== 'processed')
				return reply(503, { error: 'Node hash not yet discovered' });
			if (vm.content?.requirements?.node?.node_hash !== FAKE_CRN) {
				return reply(400, { error: 'not for this node' });
			}
			vm.placed = true;
			if (failStarts) vm.failed = true;
			return reply(200, { success: true });
		}
		if (req.method === 'GET' && url.pathname === '/v2/about/executions/list') {
			/** @type {Record<string, any>} */
			const list = {};
			for (const [hash, vm] of instances) {
				if (!vm.placed) continue;
				if (vm.failed) {
					// As a node answered on 2026-11-13 for a VM it could not bring up.
					list[hash] = {
						networking: {},
						running: false,
						allocation: {
							state: 'failed',
							attempts: 5,
							error: {
								code: 'startup_failed',
								message: 'The VM was created but did not reach the running state'
							}
						}
					};
					continue;
				}
				const forwards = kept.get(toChecksumAddress(vm.address))?.['port-forwarding'];
				const open = forwards?.[hash]?.ports?.['443']?.tcp === true;
				list[hash] = {
					running: true,
					networking: { mapped_ports: open ? { 443: { host: FAKE_MAPPED_443, tcp: true } } : {} }
				};
			}
			return reply(200, list);
		}
		if (
			req.method === 'GET' &&
			/^\/api\/v0\/aggregates\/0x[0-9a-fA-F]{40}\.json$/.test(url.pathname)
		) {
			const owner = url.pathname.slice('/api/v0/aggregates/'.length, -'.json'.length);
			if (url.searchParams.get('keys') === 'corechannel') {
				if (!network.nodes) return reply(404, { error: 'No aggregate found' });
				return reply(200, { address: owner, data: { corechannel: { nodes: network.nodes } } });
			}
			const asked = url.searchParams.get('keys') ?? '';
			if (asked && asked !== 'security') {
				const value = owner === toChecksumAddress(owner) ? kept.get(owner)?.[asked] : undefined;
				if (!value) return reply(404, { error: 'No aggregate found' });
				return reply(200, { address: owner, data: { [asked]: value } });
			}
			const list = authorizations.get(owner);
			// Aleph keys accounts by their checksummed form, as for balances.
			if (!list || owner !== toChecksumAddress(owner))
				return reply(404, { error: 'No aggregate found' });
			return reply(200, { address: owner, data: { security: { authorizations: list } } });
		}
		const routed = /^\/routing\/v1\/providers\/([A-Za-z0-9]+)$/.exec(url.pathname);
		if (req.method === 'GET' && routed) {
			const peers = network.providers[routed[1]] ?? [];
			if (!peers.length) return reply(404, { error: 'no providers' });
			res.writeHead(200, {
				'Content-Type': 'application/x-ndjson',
				'Access-Control-Allow-Origin': origin
			});
			return res.end(
				peers
					.map((p) => JSON.stringify({ Schema: 'peer', Protocols: ['transport-bitswap'], ...p }))
					.join('\n') + '\n'
			);
		}
		const geo = /^\/geo\/([0-9a-fA-F.:]+)$/.exec(url.pathname);
		if (req.method === 'GET' && geo) {
			const place = network.places[geo[1]];
			if (!place) return reply(200, { ip: geo[1], success: false, message: 'Reserved range' });
			const { org, ...rest } = place;
			return reply(200, { ip: geo[1], success: true, ...rest, connection: { org } });
		}
		const m =
			/^\/api\/v0\/addresses\/(0x[0-9a-fA-F]{40})\/(balance|credit_history(?:\/summary)?)$/.exec(
				url.pathname
			);
		if (m) {
			const account = accounts[m[1]];
			if (!account) {
				if (m[2] === 'balance') return reply(404, { error: 'unknown address' });
				if (m[2] === 'credit_history/summary') {
					return reply(200, {
						address: m[1],
						entry_count: 0,
						total_amount: 0,
						total_incoming: 0,
						total_outgoing: 0
					});
				}
				return reply(404, { error: 'no history' });
			}
			if (m[2] === 'balance') {
				return reply(200, {
					address: m[1],
					balance: 0,
					locked_amount: 0,
					credit_balance: account.balance,
					details: {},
					credit_balance_details: {}
				});
			}
			const start = Number(url.searchParams.get('startDate') ?? -Infinity);
			const end = Number(url.searchParams.get('endDate') ?? Infinity);
			const direction = url.searchParams.get('direction');
			const rows = account.rows
				.filter((r) => {
					const t = Date.parse(r.at) / 1000;
					return t >= start && t <= end;
				})
				.filter((r) => !direction || (direction === 'incoming' ? r.amount > 0 : r.amount < 0))
				.sort((a, b) => (a.at < b.at ? 1 : -1));
			if (m[2] === 'credit_history/summary') {
				const incoming = rows.filter((r) => r.amount > 0).reduce((n, r) => n + r.amount, 0);
				const outgoing = rows.filter((r) => r.amount < 0).reduce((n, r) => n + r.amount, 0);
				return reply(200, {
					address: m[1],
					entry_count: rows.length,
					total_amount: incoming + outgoing,
					total_incoming: incoming,
					total_outgoing: outgoing
				});
			}
			const per = Number(url.searchParams.get('pagination') ?? 100);
			const page = Number(url.searchParams.get('page') ?? 1);
			return reply(200, {
				address: m[1],
				credit_history: rows.slice((page - 1) * per, page * per).map((r, i) => ({
					amount: r.amount,
					price: r.price ?? null,
					bonus_amount: null,
					tx_hash: r.txHash ?? null,
					token: r.price ? 'USDC' : null,
					chain: r.price ? 'ETH' : null,
					provider: 'ALEPH',
					origin: r.origin ?? null,
					origin_ref: r.originRef ?? null,
					payment_method: r.paymentMethod ?? (r.price ? 'token' : 'credit_transfer'),
					credit_ref: fakeItemHash(`ref ${r.at} ${i}`),
					credit_index: i,
					expense_count: r.count ?? null,
					expense_size_mib: r.sizeMib ?? null,
					expiration_date: null,
					message_timestamp: r.at
				})),
				pagination_page: page,
				pagination_total: rows.length,
				pagination_per_page: per
			});
		}
		const msg = /^\/api\/v0\/messages\/([0-9a-f]{64})$/.exec(url.pathname);
		const store = msg && stores.find((s) => s.itemHash === msg[1]);
		if (store) {
			return reply(200, {
				status: store.status,
				item_hash: store.itemHash,
				...(store.errorCode !== undefined ? { error_code: store.errorCode } : {}),
				...(store.details !== undefined ? { details: store.details } : {})
			});
		}
		const aggregate = msg && aggregates.get(msg[1]);
		if (aggregate) return reply(200, { status: aggregate.status, item_hash: msg[1] });
		const vm = msg && instances.get(msg[1]);
		if (vm) {
			return reply(200, {
				status: vm.status,
				item_hash: msg[1],
				...(vm.errorCode !== undefined ? { error_code: vm.errorCode } : {}),
				...(vm.forgottenBy ? { forgotten_by: vm.forgottenBy } : {}),
				message: {
					type: 'INSTANCE',
					item_hash: msg[1],
					sender: vm.sender,
					time: vm.time,
					content: vm.content
				}
			});
		}
		const forget = msg && forgets.get(msg[1]);
		if (forget) {
			return reply(200, {
				status: forget.status,
				item_hash: msg[1],
				...(forget.errorCode !== undefined ? { error_code: forget.errorCode } : {}),
				...(forget.receivedAt !== undefined
					? { reception_time: new Date(forget.receivedAt * 1000).toISOString() }
					: {}),
				...(forget.time !== undefined
					? {
							message: {
								type: 'FORGET',
								item_hash: msg[1],
								...(forget.sender ? { sender: forget.sender } : {}),
								time: forget.time,
								content: forget.content
							}
						}
					: {})
			});
		}
		if (msg && messages[msg[1]]) {
			const { type, name, content } = messages[msg[1]];
			return reply(200, {
				status: 'processed',
				message: { type, item_hash: msg[1], content: content ?? { metadata: { name } } }
			});
		}
		return reply(404, { error: 'not found' });
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
	const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
	self = `http://127.0.0.1:${port}`;
	return {
		url: self,
		/** The VMs asked for, by item hash (#587). */
		instances,
		calls,
		added,
		stores,
		/** How STOREs are judged; a test decides a held one by setting its `status` in `stores`. */
		judge,
		/** Other aggregates kept, by address and key (the vault index, #406). */
		kept,
		cors,
		/**
		 * What "Wer hält es?" is told: Aleph's nodes, who announces which CID, and where IPs are.
		 *
		 * @param {Partial<typeof network>} told
		 */
		holders(told) {
			Object.assign(network, told);
		},
		/**
		 * Let `delegate` send `types` (and AGGREGATE `aggregateKeys`) for
		 * `address`, as an AGGREGATE of its `security` key would: what Le Space
		 * Credits do for the books' key on their sub-account.
		 *
		 * @param {string} address @param {string} delegate @param {string[]} types @param {string[]} [aggregateKeys]
		 */
		authorize(address, delegate, types, aggregateKeys = []) {
			const key = toChecksumAddress(address);
			const rest = (authorizations.get(key) ?? []).filter(
				(a) => String(a?.address).toLowerCase() !== delegate.toLowerCase()
			);
			authorizations.set(key, [
				...rest,
				{ address: delegate, types, aggregate_keys: aggregateKeys, chain: 'ETH' }
			]);
		},
		/**
		 * `address` takes back what `delegate` may send for it, as a new `security`
		 * aggregate without it would.
		 *
		 * @param {string} address @param {string} delegate
		 */
		revoke(address, delegate) {
			const key = toChecksumAddress(address);
			authorizations.set(
				key,
				(authorizations.get(key) ?? []).filter(
					(a) => String(a?.address).toLowerCase() !== delegate.toLowerCase()
				)
			);
		},
		/**
		 * Aleph forgets an INSTANCE on a FORGET sent from elsewhere (another
		 * device of the books), sent at `at` (seconds); its hash is returned.
		 * Messages about the VM from the books' own record are left as they are.
		 *
		 * @param {string} instance @param {{ at?: number, address?: string }} [p]
		 */
		forgetElsewhere(instance, { at = Date.now() / 1000, address } = {}) {
			const forget = fakeItemHash(`forget ${instance} ${at}`);
			const vm = instances.get(instance);
			const content = {
				address: address ?? vm?.address,
				time: at,
				hashes: [instance],
				aggregates: [],
				reason: 'made up'
			};
			forgets.set(forget, { status: 'processed', time: at, content, receivedAt: at });
			if (vm) forgetInstance(vm, forget);
			return forget;
		},
		/**
		 * An INSTANCE Aleph holds although this fake never took it, as if sent
		 * from another browser: processed, on the fake node.
		 *
		 * @param {string} instance @param {{ address: string, time?: number }} p
		 */
		holdInstance(instance, { address, time = Date.now() / 1000 }) {
			instances.set(instance, {
				status: 'processed',
				content: {
					address,
					time,
					metadata: { name: 'made-up' },
					requirements: { node: { node_hash: FAKE_CRN } },
					resources: { vcpus: 2 }
				},
				sender: address,
				address,
				time,
				placed: true
			});
		},
		/** From now on the node fails to bring up every VM it places, or again does not. @param {boolean} fail */
		failStarts(fail) {
			failStarts = fail;
		},
		/** Put credits on an account, as a transfer would. @param {string} address @param {number} credits */
		fund(address, credits) {
			const key = toChecksumAddress(address);
			accounts[key] = { balance: credits, rows: accounts[key]?.rows ?? [] };
		},
		close: () =>
			new Promise((resolve) => {
				server.close(() => resolve(undefined));
				server.closeAllConnections?.();
			})
	};
}
