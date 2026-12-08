// SPDX-License-Identifier: AGPL-3.0-or-later
// A Solana RPC node on 127.0.0.1 for the E2E tests: the in-memory node of
// @le-space/chains/testing/solana behind a real HTTP server, so the bridge in
// test mode can read an own Solana wallet from it as the wallet's own `rpc`
// endpoint. Addresses, signatures and amounts are made up.
//
//   const node = await startFakeSolana({ txs: [solanaTx({ … })], balances: { [W]: 1e9 } });
//   … endpoints: { rpc: node.url } …
//   await node.close();

import { createServer } from 'node:http';

import { fakeSolana } from '@le-space/chains/testing/solana';

export { fakeAddress, solanaTx } from '@le-space/chains/testing/solana';

/**
 * @param {Omit<Parameters<typeof fakeSolana>[0], 'url'>} options
 * @returns {Promise<{ url: string, calls: { method: string, params: any[] }[], close: () => Promise<void> }>}
 */
export async function startFakeSolana(options) {
	/** @type {ReturnType<typeof fakeSolana> | null} */
	let node = null;
	const server = createServer(async (req, res) => {
		const chunks = [];
		for await (const chunk of req) chunks.push(chunk);
		if (!node || req.method !== 'POST') {
			res.writeHead(405).end();
			return;
		}
		const answer = await node.fetch(node.url, {
			method: 'POST',
			body: Buffer.concat(chunks).toString('utf8')
		});
		res.writeHead(answer.status, { 'content-type': 'application/json' });
		res.end(await answer.text());
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
	const address = /** @type {import('node:net').AddressInfo} */ (server.address());
	const url = `http://127.0.0.1:${address.port}`;
	node = fakeSolana({ ...options, url });
	return {
		url,
		calls: node.calls,
		close: () => new Promise((resolve) => server.close(() => resolve(undefined)))
	};
}
