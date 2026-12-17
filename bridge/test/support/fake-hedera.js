// SPDX-License-Identifier: AGPL-3.0-or-later
// A Hedera Mirror Node on 127.0.0.1 for the E2E tests: the in-memory Mirror
// Node of @le-space/chains/testing/hedera behind a real HTTP server, so the
// bridge in test mode can read an own Hedera account from it as the wallet's
// own `api` endpoint. Accounts, tokens and amounts are made up.
//
//   const node = await startFakeHedera({ txs: [hederaTx({ … })], accounts: { [OURS]: { hbar: 1e8 } } });
//   … endpoints: { api: node.url } …
//   await node.close();

import { createServer } from 'node:http';

import { fakeMirror } from '@le-space/chains/testing/hedera';

export { hederaTx } from '@le-space/chains/testing/hedera';

/**
 * @param {Parameters<typeof fakeMirror>[0]} options
 * @returns {Promise<{ url: string, calls: string[], close: () => Promise<void> }>}
 */
export async function startFakeHedera(options) {
	const mirror = fakeMirror(options);
	/** @type {string[]} paths asked, as the server saw them */
	const calls = [];
	const server = createServer(async (req, res) => {
		if (req.method !== 'GET') {
			res.writeHead(405).end();
			return;
		}
		calls.push(String(req.url));
		const answer = await mirror.fetch(`${mirror.url}${req.url}`);
		res.writeHead(answer.status, { 'content-type': 'application/json' });
		res.end(await answer.text());
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
	const address = /** @type {import('node:net').AddressInfo} */ (server.address());
	return {
		url: `http://127.0.0.1:${address.port}`,
		calls,
		close: () => new Promise((resolve) => server.close(() => resolve(undefined)))
	};
}
