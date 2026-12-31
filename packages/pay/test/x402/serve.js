// SPDX-License-Identifier: AGPL-3.0-or-later
// A server for the tests of ./x402, on node:http and x402's own HTTP server. It stands in for Express
// where the package takes Express handlers (the relayer watch's guard, Lightning's step): only what they
// use of a request and an answer is here. Eigenbeleg's API runs the same code behind the real Express.

import { createServer } from 'node:http';

import { x402HTTPResourceServer } from '@x402/core/server';

/** Express' surface, as far as x402/ uses it. @param {any} req @param {any} res @param {Buffer} raw */
function asExpress(req, res, raw) {
	req.originalUrl = req.url;
	req.path = req.url.split('?')[0];
	req.protocol = 'http';
	req.ip = req.socket.remoteAddress;
	req.get = (/** @type {string} */ name) => req.headers[name.toLowerCase()];
	try {
		req.body = JSON.parse(raw.toString('utf8') || '{}');
	} catch {
		req.body = {};
	}
	res.locals = {};
	res.status = (/** @type {number} */ code) => ((res.statusCode = code), res);
	res.json = (/** @type {unknown} */ body) => {
		res.setHeader('content-type', 'application/json');
		res.end(JSON.stringify(body));
	};
}

/** x402's own check of a request, as a handler. @param {any} server createX402().server @param {any} routes */
export function payment(server, routes) {
	const http = new x402HTTPResourceServer(server, routes);
	/** @type {Promise<void> | null} */
	let ready = null;
	return async (
		/** @type {any} */ req,
		/** @type {any} */ res,
		/** @type {() => unknown} */ next
	) => {
		await (ready ??= http.initialize());
		const adapter = {
			req,
			getHeader: (/** @type {string} */ name) => req.get(name),
			getMethod: () => req.method,
			getPath: () => req.path,
			getUrl: () => `${req.protocol}://${req.headers.host}${req.originalUrl}`,
			getAcceptHeader: () => req.get('accept') ?? '',
			getUserAgent: () => req.get('user-agent') ?? '',
			getBody: () => req.body
		};
		const context = {
			adapter,
			path: req.path,
			method: req.method,
			paymentHeader: req.get('payment-signature')
		};
		const r = /** @type {any} */ (await http.processHTTPRequest(context));
		const answer = (/** @type {any} */ response) => {
			for (const [name, value] of Object.entries(response.headers)) res.setHeader(name, value);
			res.status(response.status).json(response.body ?? {});
		};
		if (r.type === 'payment-error') return answer(r.response);
		if (r.type === 'no-payment-required') return next();
		// The work runs between the check and the settlement; what it answers is held back until then.
		const done = await next();
		if (Number(/** @type {any} */ (done)?.status ?? 200) >= 400) {
			await r.cancellationDispatcher.cancel({ reason: 'handler_failed' });
			return res.status(/** @type {any} */ (done).status).json(done);
		}
		const settled = /** @type {any} */ (
			await http.processSettlement(
				r.paymentPayload,
				r.paymentRequirements,
				r.declaredExtensions,
				{ request: context },
				undefined,
				r.beforeHandlerSettlement
			)
		);
		if (!settled.success) return answer(settled.response);
		for (const [name, value] of Object.entries(settled.headers)) res.setHeader(name, value);
		res.status(200).json(done ?? { ok: true });
	};
}

/**
 * Runs handlers one after the other behind a local server, closed at the test's end.
 *
 * @param {import('node:test').TestContext} t
 * @param {((req: any, res: any, next: () => unknown) => unknown)[]} handlers the last one is the work: what
 *   it returns is the answer
 * @param {{ keepBody?: (req: any, res: any, raw: Buffer) => void, port?: number }} [o]
 */
export async function serve(t, handlers, { keepBody = () => {}, port = 0 } = {}) {
	const server = createServer(async (req, res) => {
		/** @type {Buffer[]} */
		const chunks = [];
		for await (const c of req) chunks.push(c);
		const raw = Buffer.concat(chunks);
		asExpress(req, res, raw);
		if (raw.length) keepBody(req, res, raw);
		const run = (/** @type {number} */ i) => handlers[i](req, res, () => run(i + 1));
		try {
			await run(0);
		} catch (e) {
			if (!res.headersSent) res.writeHead(500);
			res.end(String(/** @type {Error} */ (e).message));
		}
	});
	server.listen(port, '127.0.0.1');
	await new Promise((r) => server.once('listening', r));
	t.after(() => server.close());
	const base = `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}`;
	return {
		base,
		/** @param {string} path @param {unknown} [body] @param {Record<string, string>} [headers] */
		post: (path, body = {}, headers = {}) =>
			fetch(`${base}${path}`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', ...headers },
				body: typeof body === 'string' ? body : JSON.stringify(body)
			})
	};
}

/** For a relayer's RPC: no test reaches a chain. @type {typeof fetch} */
export const offline = async () => {
	throw new Error('no network in this test');
};

const decoded = (/** @type {string | null} */ header) =>
	JSON.parse(Buffer.from(header ?? '', 'base64').toString('utf8') || '{}');
/** What a 402 asks for. @param {Response} r */
export const required = (r) => decoded(r.headers.get('payment-required'));
/** What a settlement said. @param {Response} r */
export const settlement = (r) => decoded(r.headers.get('payment-response'));
/** A payment for one offer of a 402, as a client sends it back. @param {any} asked the 402 @param {any} accepted @param {any} [payload] */
export const paying = (asked, accepted, payload = { signature: '0x00', authorization: {} }) => ({
	'PAYMENT-SIGNATURE': Buffer.from(
		JSON.stringify({ x402Version: 2, resource: asked.resource, accepted, payload })
	).toString('base64')
});

/**
 * A hosted facilitator that knows some networks and keeps what it is asked.
 * @param {{ kinds: any[], verify?: () => Promise<any>, settle?: () => Promise<any> }} o
 */
export function facilitatorStub({ kinds, verify, settle }) {
	/** @type {{ verified: any[], settled: any[] }} */
	const seen = { verified: [], settled: [] };
	return {
		seen,
		verify: async (/** @type {any} */ payload, /** @type {any} */ requirements) => {
			seen.verified.push({ payload, requirements });
			return verify
				? verify()
				: { isValid: true, payer: '0x2222222222222222222222222222222222222222' };
		},
		settle: async (/** @type {any} */ payload, /** @type {any} */ requirements) => {
			seen.settled.push({ payload, requirements });
			return settle
				? settle()
				: { success: true, transaction: `0x${'ab'.repeat(32)}`, network: requirements.network };
		},
		getSupported: async () => ({ kinds, extensions: [], signers: {} })
	};
}
