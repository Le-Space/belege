#!/usr/bin/env node
// Did the hosted bridge's VM forget itself (#1059, phase 3)? After the try's
// checks nothing is sent to the VM. This reads its status page
// (`autoStop: { reason, at, stopping }`, served by Caddy, not a command) and
// asks Aleph about the INSTANCE until Aleph has processed a FORGET with the
// fixed reason that names this VM – the app's own test of it
// (hosted-vm.js `instanceStatus`, hosted-auto-stop.js `selfForgetOf`).
//
//   node wait-self-stop.mjs <instance hash> <https://host/bridge/status.json> <idle minutes>
//     env: ALEPH_API_HOST (default https://api2.aleph.im)
//
// Prints one JSON line on stdout: ok, the FORGET (hash, sender, when Aleph
// received it), the first and last auto-stop the status page said, how long
// it waited. Exits 1 when the VM did not forget itself in idle minutes + 15:
// forgotten by another FORGET, an image that cannot stop itself, a hand-over
// that never arrived, or nothing at all.

import { pathToFileURL } from 'node:url';

import { instanceStatus } from '../../../app/src/lib/integrations/hosted-vm.js';
import {
	autoStopOf,
	imageKnowsAutoStop,
	selfForgetOf
} from '../../../app/src/lib/integrations/hosted-auto-stop.js';

/** Minutes past the idle time before the try gives up. */
export const GRACE_MINUTES = 15;
/** The status page must show the setting by then, or the hand-over failed. */
export const HAND_OVER_MS = 5 * 60_000;

/**
 * @typedef {{ reason: string, at: number, stopping: boolean, seenAt: number }} SeenState
 * @typedef {{
 *   ok: boolean,
 *   error?: string,
 *   forget?: { hash: string, sender: string | null, at: string | null },
 *   autoStop: { first: SeenState | null, last: SeenState | null },
 *   waitedMs: number
 * }} SelfStop
 */

/**
 * @param {{
 *   instance: string,
 *   statusUrl: string,
 *   apiHost: string,
 *   idleMinutes: number,
 *   pollMs?: number,
 *   timeoutMs?: number,
 *   handOverMs?: number,
 *   fetch?: typeof fetch,
 *   now?: () => number,
 *   sleep?: (ms: number) => Promise<void>,
 *   log?: (line: string) => void
 * }} p
 * @returns {Promise<SelfStop>}
 */
export async function waitSelfStop({
	instance,
	statusUrl,
	apiHost,
	idleMinutes,
	pollMs = 30_000,
	timeoutMs = (idleMinutes + GRACE_MINUTES) * 60_000,
	handOverMs = HAND_OVER_MS,
	fetch: f = fetch,
	now = Date.now,
	sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
	log = () => {}
}) {
	const started = now();
	/** @type {SeenState | null} */ let first = null;
	/** @type {SeenState | null} */ let last = null;
	/** @param {string} [error] @param {any} [forget] @returns {SelfStop} */
	const end = (error, forget) => ({
		ok: !error,
		...(error ? { error } : {}),
		...(forget ? { forget: { hash: forget.hash, sender: forget.sender, at: forget.at } } : {}),
		autoStop: { first, last },
		waitedMs: now() - started
	});

	for (;;) {
		// The status page: gone once the node has dropped the VM, so a failed read is no verdict.
		const raw = await f(statusUrl, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
			.then((r) => (r.ok ? r.json() : null))
			.catch(() => null);
		if (raw) {
			if (!imageKnowsAutoStop(raw))
				return end('the image does not stop itself (no capabilities.autoStop)');
			const state = autoStopOf(raw);
			if (state) {
				const seen = { ...state, seenAt: now() };
				if (
					!last ||
					last.reason !== seen.reason ||
					last.at !== seen.at ||
					last.stopping !== seen.stopping
				) {
					log(
						`status page: ${seen.reason}, ${seen.stopping ? 'FORGET sent' : 'due'} at ${new Date(seen.at).toISOString()}`
					);
				}
				first ??= seen;
				last = seen;
			}
		}
		if (!first && !last && now() - started >= handOverMs) {
			return end('the status page never showed the auto-stop: the hand-over did not arrive');
		}

		const said = await instanceStatus(instance, { apiHost, fetch: f }).catch(() => null);
		if (said?.status === 'forgotten') {
			const own = selfForgetOf(said.forgets ?? [], instance);
			if (own) return end(undefined, own);
			return end(`forgotten by another FORGET (${said.forgottenBy.join(', ')}), not by itself`);
		}
		if (now() - started >= timeoutMs) {
			return end(`not forgotten after ${Math.round((now() - started) / 60_000)} minutes`);
		}
		await sleep(pollMs);
	}
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
	const [instance, statusUrl, minutes] = process.argv.slice(2);
	if (
		!/^[0-9a-f]{64}$/.test(instance ?? '') ||
		!/^https:\/\/[a-z0-9.-]+(:\d+)?\/bridge\/status\.json$/.test(statusUrl ?? '') ||
		!/^\d{1,4}$/.test(minutes ?? '')
	) {
		console.error(
			'usage: wait-self-stop.mjs <instance hash> <https://host/bridge/status.json> <idle minutes>'
		);
		process.exit(2);
	}
	const result = await waitSelfStop({
		instance,
		statusUrl,
		apiHost: process.env.ALEPH_API_HOST ?? 'https://api2.aleph.im',
		idleMinutes: Number(minutes),
		log: (line) => console.error(`${new Date().toISOString()} ${line}`)
	});
	console.log(JSON.stringify(result));
	process.exit(result.ok ? 0 : 1);
}
