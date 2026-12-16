// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The launcher (#696): starts and stops the hosted bridge on Phala when its
// books ask on NEAR, and hands the bridge's quote to the contract.
//
//   1. The books call request_start on the contract.            (on chain)
//   2. tick(): the launcher sees the open start, provisions the bridge's
//      compose on Phala and keeps the app's env key.
//   3. The browser fetches that key with the KMS's signature over it
//      (startInfo), checks the signature, encrypts the start (bridge_start,
//      nothing secret) to it and uploads it, signed with a key of the books
//      (uploadEnv). The launcher checks the signature and the key on chain,
//      then creates the VM.
//   4. The VM's registrar makes a key of its own and posts its quote, which
//      binds that key to the start (quote): the launcher checks it answers the
//      open start, fetches the collateral and calls register_bridge, paying
//      the gas. The contract checks the quote and keeps the key's hash.
//   5. The browser sees the VM attested on NEAR, checks the intake key the
//      launcher shows against the hash there, seals the bridge's secrets to
//      it and uploads them, signed (uploadSecrets). The registrar fetches
//      them (secretsFor) with the fetch key whose hash came with its quote,
//      and the bridge starts. The launcher never sees them.
//   6. A stop (request_stop): the launcher deletes the VM and answers the
//      request (ack_request). So does a start nobody finishes in time.
//
// State is in memory. After a restart (recover()), open starts are provisioned
// again, and the bridges' VMs still on Phala are found by name: the name holds
// a hash of the books, not the books, so such a VM is known by the name the
// books' provisionBody gives. It counts for the limits from its creation, is
// deleted after its run time, and goes on the books' next stop or start. Its
// secrets are not handed over again: one that had them runs on, one that was
// still waiting for them is deleted by the run time or the books' next start.
//
// Limits (`limits`, set on testnet, where Le Space pays every VM and anyone
// with a little testnet NEAR can ask): at most `maxVms` VMs at once, at most
// `maxDayMs` VM time per UTC day in all, and each VM deleted after `maxRunMs`.
// A start over a limit is answered on chain with its reason.

import { createHash, createPublicKey, timingSafeEqual, verify } from 'node:crypto';
import { base58 } from '@scure/base';

export const ENV_DOMAIN = 'belege-bridge/env/1';
export const SECRETS_DOMAIN = 'belege-bridge/secrets/1';
/** A start that has no env after this long, or no quote after its VM was made, is given up. */
export const START_TIMEOUT_MS = 10 * 60_000;
const MAX_ENV_HEX = 512 * 1024;
/** The bridge's secrets: bridge.json with many devices, a sealed file, the accounts. */
const MAX_SECRETS_HEX = 2 * 1024 * 1024;

/**
 * What the books sign to hand the launcher their encrypted env.
 *
 * @param {string} books @param {string} atMs @param {string} encryptedEnv hex
 */
export function envMessage(books, atMs, encryptedEnv) {
	const digest = createHash('sha256').update(encryptedEnv).digest('hex');
	return `${ENV_DOMAIN}\n${books}\n${atMs}\n${digest}`;
}

/**
 * What the books sign to hand the attested VM its sealed secrets.
 *
 * @param {string} books @param {string} atMs @param {string} sealed hex
 */
export function secretsMessage(books, atMs, sealed) {
	const digest = createHash('sha256').update(sealed).digest('hex');
	return `${SECRETS_DOMAIN}\n${books}\n${atMs}\n${digest}`;
}

/**
 * @param {string} publicKey ed25519:<base58>
 * @param {string} message
 * @param {string} signature base64
 */
export function verifyEd25519(publicKey, message, signature) {
	const m = /^ed25519:([1-9A-HJ-NP-Za-km-z]{43,44})$/.exec(publicKey);
	if (!m) return false;
	const raw = base58.decode(m[1]);
	if (raw.length !== 32) return false;
	const key = createPublicKey({
		key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(raw)]),
		format: 'der',
		type: 'spki'
	});
	try {
		return verify(null, Buffer.from(message), key, Buffer.from(signature, 'base64'));
	} catch {
		return false;
	}
}

/**
 * @param {object} o
 * @param {ReturnType<typeof import('./near.js').nearClient>} o.near
 * @param {ReturnType<typeof import('./phala.js').phalaClient>} o.phala
 * @param {(books: string) => any} o.provisionBody the compose for the released image (provision.mjs)
 * @param {(books: string) => Promise<boolean>} [o.mayStart] the books' Credits; true for the hackathon
 * @param {{ maxVms: number, maxDayMs: number, maxRunMs: number }} [o.limits] caps on VMs, VM time a day and a VM's run time
 * @param {boolean} [o.legacyFetch] also serve an image from before the fetch key (its quote names none): its sealed secrets are handed out without one
 * @param {() => number} [o.now]
 * @param {(line: string) => void} [o.log]
 */
export function createLauncher({
	near,
	phala,
	provisionBody,
	mayStart = async () => true,
	limits,
	legacyFetch = false,
	now = Date.now,
	log = (l) => console.error(`[launcher] ${l}`)
}) {
	/** @type {Map<string, { atMs: string, appId?: string, composeHash?: string, envPublicKey?: string, kms?: string, envKeySignature?: string, vmId?: string, since: number, phase: string }>} */
	const starts = new Map();
	/** @type {Map<string, { vmId: string, atMs: string, intakeKey: string, fetchKeyHash: Buffer | null, since: number, sealed: string | null }>} books → a registered VM */
	const running = new Map();
	/** books → when its VM was created, for the limits. @type {Map<string, number>} */
	const vmSince = new Map();
	/** VMs found on Phala after a restart, by name: VM name → id and creation time. @type {Map<string, { vmId: string, since: number }>} */
	const found = new Map();
	/** @param {string} books */
	const nameOf = (books) => String(provisionBody(books)?.name ?? '');
	/** VM time of VMs already deleted, on the UTC day `day`. */
	let used = { day: '', ms: 0 };
	const today = () => new Date(now()).toISOString().slice(0, 10);
	/** VM time of today: deleted VMs plus the ones running now (from midnight, if they started before). */
	function usedToday() {
		if (used.day !== today()) used = { day: today(), ms: 0 };
		const midnight = Date.parse(`${today()}T00:00:00Z`);
		let ms = used.ms;
		for (const since of vmSince.values()) ms += now() - Math.max(since, midnight);
		for (const f of found.values()) ms += now() - Math.max(f.since, midnight);
		return ms;
	}
	/** Deletes a books' VM and counts its time. @param {string} books @param {string} vmId */
	function drop(books, vmId) {
		const since = vmSince.get(books);
		if (since !== undefined) {
			usedToday();
			used.ms += now() - Math.max(since, Date.parse(`${today()}T00:00:00Z`));
			vmSince.delete(books);
		}
		return phala.remove(vmId);
	}
	/** Deletes a VM found after a restart and counts its time. @param {string} name */
	function dropFound(name) {
		const f = found.get(name);
		if (!f) return Promise.resolve();
		usedToday();
		used.ms += now() - Math.max(f.since, Date.parse(`${today()}T00:00:00Z`));
		found.delete(name);
		return phala.remove(f.vmId);
	}
	/** Why a start is over a limit, or null. @param {string} books */
	function overLimit(books) {
		if (!limits) return null;
		const active = new Set([...starts.keys(), ...running.keys()]);
		active.delete(books);
		const others = [...found.keys()].filter((n) => n !== nameOf(books)).length;
		if (active.size + others >= limits.maxVms)
			return `testnet limit: at most ${limits.maxVms} bridges at once`;
		if (usedToday() >= limits.maxDayMs)
			return `testnet limit: today's ${limits.maxDayMs / 3_600_000} VM hours are used`;
		return null;
	}

	/** Checks the books' signature and that the key is theirs on chain. @param {string} books @param {string} message @param {any} body */
	async function signedByBooks(books, message, body) {
		if (!verifyEd25519(String(body.public_key), message, String(body.signature ?? '')))
			return { status: 403, error: 'bad signature' };
		if (!(await near.keyBelongsTo(books, String(body.public_key))))
			return { status: 403, error: 'not a key of these books' };
		return null;
	}

	/** @param {string} books @param {string} atMs @param {string} outcome */
	async function giveUp(books, atMs, outcome) {
		const s = starts.get(books);
		if (s?.vmId) await drop(books, s.vmId).catch((e) => log(`delete failed: ${e.message}`));
		starts.delete(books);
		await near.ack({ books, atMs, outcome }).catch((e) => log(`ack failed: ${e.message}`));
		log(`${books}: start ${atMs} given up (${outcome})`);
	}

	return {
		/** For tests and the status page. */
		/**
		 * After a restart: the bridges' VMs still on Phala, so the limits count
		 * them and a stop finds them. Call once before the first tick.
		 */
		async recover() {
			const vms = await phala.list();
			for (const v of vms) found.set(v.name, { vmId: v.id, since: v.createdMs ?? now() });
			if (vms.length) log(`${vms.length} bridge VMs found on Phala after the restart`);
			return vms.length;
		},

		state: () => ({
			...(found.size ? { found: Object.fromEntries([...found].map(([n, f]) => [n, f.vmId])) } : {}),
			...(limits ? { usedTodayMs: usedToday() } : {}),
			starts: Object.fromEntries(starts),
			running: Object.fromEntries([...running].map(([b, r]) => [b, r.vmId]))
		}),

		/** One look at the contract's open requests. */
		async tick() {
			const open = await near.requests();
			const seen = new Set();
			for (const { books, request } of open) {
				seen.add(books);
				const atMs = String(request.at_ms);
				if (request.kind === 'Stop') {
					const vm = running.get(books)?.vmId ?? starts.get(books)?.vmId;
					if (vm) await drop(books, vm);
					const wasFound = found.has(nameOf(books));
					if (wasFound) await dropFound(nameOf(books));
					running.delete(books);
					starts.delete(books);
					await near.ack({ books, atMs, outcome: vm || wasFound ? 'stopped' : 'nothing ran' });
					log(`${books}: stopped`);
					continue;
				}
				const s = starts.get(books);
				if (s && s.atMs === atMs) {
					if (now() - s.since > START_TIMEOUT_MS)
						await giveUp(books, atMs, s.vmId ? 'no quote in time' : 'no env in time');
					continue;
				}
				// A new start (or a newer one): the old VM goes.
				if (s?.vmId) await drop(books, s.vmId).catch(() => {});
				if (found.has(nameOf(books)))
					await dropFound(nameOf(books)).catch((e) => log(`delete failed: ${e.message}`));
				const old = running.get(books);
				if (old) {
					await drop(books, old.vmId).catch(() => {});
					running.delete(books);
				}
				const limited = overLimit(books);
				if (limited) {
					await near.ack({ books, atMs, outcome: limited });
					log(`${books}: start ${atMs} refused (${limited})`);
					continue;
				}
				if (!(await mayStart(books))) {
					await near.ack({ books, atMs, outcome: 'no credits' });
					continue;
				}
				const p = await phala.provision(provisionBody(books));
				starts.set(books, { atMs, ...p, since: now(), phase: 'waiting for env' });
				log(`${books}: start ${atMs} provisioned`);
			}
			// Starts the contract no longer lists were answered (registered) or replaced.
			for (const books of starts.keys()) if (!seen.has(books)) starts.delete(books);
			// A VM past its run time is deleted; the contract forgets it when its attestation expires.
			if (limits)
				for (const [name, f] of found)
					if (now() - f.since > limits.maxRunMs) {
						await dropFound(name).catch((e) => log(`delete failed: ${e.message}`));
						log(`${name}: run time over, VM found after the restart deleted`);
					}
			if (limits)
				for (const [books, r] of running)
					if (now() - (vmSince.get(books) ?? r.since) > limits.maxRunMs) {
						await drop(books, r.vmId).catch((e) => log(`delete failed: ${e.message}`));
						running.delete(books);
						log(`${books}: run time over, VM deleted`);
					}
			// A VM whose secrets never came is given up like a start.
			for (const [books, r] of running)
				if (!r.sealed && now() - r.since > START_TIMEOUT_MS) {
					await drop(books, r.vmId).catch((e) => log(`delete failed: ${e.message}`));
					running.delete(books);
					log(`${books}: no secrets in time, VM deleted`);
				}
		},

		/** @param {string} books */
		startInfo(books) {
			const r = running.get(books);
			if (r)
				return {
					at_ms: r.atMs,
					phase: r.sealed ? 'secrets handed over' : 'attested',
					intake_key: r.intakeKey
				};
			const s = starts.get(books);
			if (!s?.envPublicKey) return null;
			return {
				at_ms: s.atMs,
				app_id: s.appId,
				compose_hash: s.composeHash,
				env_public_key: s.envPublicKey,
				kms: s.kms,
				env_key_signature: s.envKeySignature,
				phase: s.phase
			};
		},

		/**
		 * @param {string} books
		 * @param {{ at_ms: string, encrypted_env: string, public_key: string, signature: string }} body
		 */
		async uploadEnv(books, body) {
			const s = starts.get(books);
			if (!s || s.atMs !== String(body?.at_ms)) return { status: 409, error: 'no such start' };
			if (s.vmId) return { status: 409, error: 'already started' };
			const env = String(body.encrypted_env ?? '');
			if (!/^[0-9a-f]+$/.test(env) || env.length > MAX_ENV_HEX)
				return { status: 400, error: 'bad env' };
			const refused = await signedByBooks(books, envMessage(books, s.atMs, env), body);
			if (refused) return refused;
			const vm = await phala.create({
				appId: /** @type {string} */ (s.appId),
				composeHash: /** @type {string} */ (s.composeHash),
				encryptedEnv: env
			});
			s.vmId = vm.id;
			s.since = now();
			vmSince.set(books, now());
			s.phase = 'booting';
			log(`${books}: VM created`);
			return { status: 202, body: { phase: s.phase } };
		},

		/**
		 * The VM's registrar.
		 *
		 * @param {{ books: string, start_at_ms: string, intake_key: string, fetch_key_hash?: string, quote: string, tcb_info: any }} body
		 */
		async quote(body) {
			const books = String(body?.books ?? '');
			const s = starts.get(books);
			if (!s?.vmId || s.atMs !== String(body.start_at_ms))
				return { status: 409, error: 'no such start' };
			const intakeKey = String(body.intake_key ?? '');
			if (!/^[0-9a-f]{64}$/.test(intakeKey)) return { status: 400, error: 'bad intake key' };
			const intakeKeyHash = createHash('sha256')
				.update(Buffer.from(intakeKey, 'hex'))
				.digest('hex');
			// The VM's own key for fetching its secrets: only its hash comes here.
			const named = body.fetch_key_hash === undefined ? '' : String(body.fetch_key_hash);
			if (named ? !/^[0-9a-f]{64}$/.test(named) : !legacyFetch)
				return { status: 400, error: 'bad fetch key' };
			const fetchKeyHash = named ? Buffer.from(named, 'hex') : null;
			const quoteHex = String(body.quote ?? '').replace(/^0x/, '');
			if (!/^[0-9a-f]+$/.test(quoteHex) || quoteHex.length > 64 * 1024)
				return { status: 400, error: 'bad quote' };
			const tcb = typeof body.tcb_info === 'string' ? JSON.parse(body.tcb_info) : body.tcb_info;
			const attestation = {
				quote: [...Buffer.from(quoteHex, 'hex')],
				collateral: await phala.collateral(quoteHex),
				tcb_info: {
					mrtd: tcb.mrtd ?? '',
					rtmr0: tcb.rtmr0 ?? '',
					rtmr1: tcb.rtmr1 ?? '',
					rtmr2: tcb.rtmr2 ?? '',
					rtmr3: tcb.rtmr3 ?? '',
					os_image_hash: tcb.os_image_hash ?? '',
					compose_hash: tcb.compose_hash ?? '',
					device_id: tcb.device_id ?? '',
					app_compose: tcb.app_compose ?? '',
					event_log: (tcb.event_log ?? []).map((/** @type {any} */ e) => ({
						imr: e.imr,
						event_type: e.event_type,
						digest: e.digest,
						event: e.event,
						event_payload: e.event_payload
					}))
				}
			};
			await near.registerBridge({ books, attestation, intakeKeyHash });
			running.set(books, {
				vmId: s.vmId,
				atMs: s.atMs,
				intakeKey,
				fetchKeyHash,
				since: now(),
				sealed: null
			});
			starts.delete(books);
			log(`${books}: bridge registered`);
			return { status: 200, body: { registered: true } };
		},

		/**
		 * The browser's secrets, sealed to the attested VM's intake key.
		 *
		 * @param {string} books
		 * @param {{ at_ms: string, sealed: string, public_key: string, signature: string }} body
		 */
		async uploadSecrets(books, body) {
			const r = running.get(books);
			if (!r || r.atMs !== String(body?.at_ms)) return { status: 409, error: 'no attested VM' };
			if (r.sealed) return { status: 409, error: 'already handed over' };
			const sealed = String(body.sealed ?? '');
			if (!/^[0-9a-f]+$/.test(sealed) || sealed.length > MAX_SECRETS_HEX)
				return { status: 400, error: 'bad secrets' };
			const refused = await signedByBooks(books, secretsMessage(books, r.atMs, sealed), body);
			if (refused) return refused;
			r.sealed = sealed;
			log(`${books}: secrets ready for the VM`);
			return { status: 202, body: { phase: 'secrets handed over' } };
		},

		/**
		 * The VM's registrar fetches its sealed secrets (only it can open them),
		 * with the fetch key whose hash came with its quote. Anyone else gets
		 * the same nothing as before the secrets came.
		 *
		 * @param {string} books @param {string} atMs @param {string} [fetchKey] 64 hex
		 */
		secretsFor(books, atMs, fetchKey = '') {
			const r = running.get(books);
			if (!r || r.atMs !== String(atMs) || !r.sealed) return null;
			if (r.fetchKeyHash) {
				if (!/^[0-9a-f]{64}$/.test(fetchKey)) return null;
				const shown = createHash('sha256').update(Buffer.from(fetchKey, 'hex')).digest();
				if (!timingSafeEqual(shown, r.fetchKeyHash)) return null;
			}
			return { sealed: r.sealed };
		}
	};
}
