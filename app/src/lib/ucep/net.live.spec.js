// The fallback relays written into the app (net.js FALLBACK_RELAYS), against
// the real Aleph and 2n6.me: is each one still a running relay of a trusted
// account? Relays are redeployed regularly, and the list goes stale with each
// redeploy (#1216); a stale entry costs every connection attempt a dead dial
// and leaves Belege without a relay when the lookup fails. Skipped unless
// ALEPH_LIVE=1 (aleph-smoke.yml, once a day): the unit tests never dial out.
// When this fails, put the relays the lookup finds now into FALLBACK_RELAYS.
import { request } from 'node:https';
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { FALLBACK_RELAYS, TRUSTED_RELAY_OWNERS, ownedInstance, twoN6Host } from './net.js';

const TIMEOUT_MS = 20_000;

/**
 * What 2n6.me knows about a name: the instance it points to and whether it is active.
 *
 * @param {string} host
 * @returns {Promise<{ instance_hash?: string, active?: boolean }>}
 */
async function lookup(host) {
	const name = host.replace(/\.2n6\.me$/, '');
	const response = await fetch(`https://api.2n6.me/api/lookup/${encodeURIComponent(name)}`, {
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	if (!response.ok) return {};
	return response.json();
}

/**
 * The status a WebSocket upgrade over HTTP/1.1 gets: 101 from a relay that runs.
 *
 * @param {string} host
 * @returns {Promise<number>}
 */
function upgradeStatus(host) {
	return new Promise((resolve) => {
		const req = request({
			host,
			port: 443,
			path: '/',
			method: 'GET',
			timeout: TIMEOUT_MS,
			headers: {
				Connection: 'Upgrade',
				Upgrade: 'websocket',
				'Sec-WebSocket-Version': '13',
				'Sec-WebSocket-Key': randomBytes(16).toString('base64')
			}
		});
		req.on('upgrade', (res, socket) => {
			socket.destroy();
			resolve(res.statusCode ?? 0);
		});
		req.on('response', (res) => {
			res.resume();
			resolve(res.statusCode ?? 0);
		});
		req.on('timeout', () => req.destroy());
		req.on('error', () => resolve(0));
		req.end();
	});
}

describe.skipIf(process.env.ALEPH_LIVE !== '1')('the fallback relays on the real Aleph', () => {
	it.each(FALLBACK_RELAYS.map((addr) => [addr.split('/')[2], addr]))(
		'%s is a running relay of a trusted account',
		async (host) => {
			const found = await lookup(host);
			expect(found.active, `2n6.me: ${host} is not active`).toBe(true);
			const instance = String(found.instance_hash ?? '');
			expect(twoN6Host(instance), 'the name is the instance’s own').toBe(host);
			const owned = await Promise.all(
				TRUSTED_RELAY_OWNERS.map((owner) => ownedInstance(instance, owner, fetch, TIMEOUT_MS))
			);
			expect(owned.some(Boolean), `Aleph: ${host} is not a running VM of a trusted account`).toBe(
				true
			);
			expect(await upgradeStatus(host), `${host} does not answer the WebSocket upgrade`).toBe(101);
		},
		90_000
	);
});
