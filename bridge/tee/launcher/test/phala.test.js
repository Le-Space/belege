// SPDX-License-Identifier: AGPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phalaClient } from '../src/phala.js';

/** @param {number} status @param {string} body */
const answering = (status, body) =>
	/** @type {typeof fetch} */ (async () => new Response(body, { status }));

const provisionError = async (/** @type {number} */ status, /** @type {string} */ body) => {
	const phala = phalaClient({ apiKey: 'test', fetchImpl: answering(status, body) });
	return phala.provision({ name: 'x' }).then(
		() => assert.fail('provision should throw'),
		(e) => /** @type {Error} */ (e).message
	);
};

test('a refusal names Phala’s code, message and fields', async () => {
	const message = await provisionError(
		400,
		JSON.stringify({
			error_code: 'ERR-02-009',
			message: 'Failed to get app env encrypt pubkey for abc from KMS cluster: ',
			details: [
				{ field: null, value: null, message: 'again' },
				{ field: 'kms_id', value: 'kms_qaj3xMeb', message: null }
			],
			suggestions: ['Try a different combination of parameters']
		})
	);
	assert.equal(
		message,
		'Phala POST /cvms/provision: HTTP 400 (ERR-02-009, Failed to get app env encrypt pubkey for abc from KMS cluster:, kms_id=kms_qaj3xMeb)'
	);
});

test('a refusal without a body is the status alone', async () => {
	assert.equal(await provisionError(502, ''), 'Phala POST /cvms/provision: HTTP 502');
});

test('a page instead of JSON is cut short and stripped of markup', async () => {
	const message = await provisionError(
		503,
		`<html><body><h1>Service Unavailable</h1>${'x'.repeat(500)}</body></html>`
	);
	assert.match(message, /^Phala POST \/cvms\/provision: HTTP 503 \(Service Unavailable x+\)$/);
	assert.ok(message.length < 220);
});

test('odd fields and control characters stay out of the log', async () => {
	const message = await provisionError(
		400,
		JSON.stringify({
			error_code: 'not a code\n',
			message: 'line one\nline two\u0007',
			details: [{ field: 'kms_id', value: 'a b; rm -rf /' }]
		})
	);
	assert.equal(message, 'Phala POST /cvms/provision: HTTP 400 (line one line two)');
});

test('a 422 names the fields FastAPI refused', async () => {
	const message = await provisionError(
		422,
		JSON.stringify({
			detail: [
				{ loc: ['body', 'image'], msg: 'field required', type: 'missing' },
				{ loc: ['body', 'instance_type'], msg: 'not a known type', type: 'value_error' }
			]
		})
	);
	assert.equal(
		message,
		'Phala POST /cvms/provision: HTTP 422 (body.image: field required; body.instance_type: not a known type)'
	);
});

test('list: the bridges’ VMs only, not deleted, over the pages, with the API version it reads', async () => {
	/** @type {string[]} */
	const asked = [];
	const pages = [
		{
			items: [
				{ id: 'cvm_a', name: 'belege-bridge-0123456789abcdef', created_at: '2026-12-15T08:00:00Z' },
				{ id: 'cvm_x', name: 'someone-else', created_at: '2026-12-15T08:00:00Z' },
				{ id: 'cvm_d', name: 'belege-bridge-fedcba9876543210', deleted_at: '2026-12-15T09:00:00Z' }
			],
			pages: 2
		},
		{ items: [{ id: 'cvm_b', name: 'belege-bridge-00000000ffffffff', created_at: null }], pages: 2 }
	];
	const phala = phalaClient({
		apiKey: 'test',
		fetchImpl: /** @type {typeof fetch} */ (
			async (url, init) => {
				asked.push(`${url} ${/** @type {any} */ (init?.headers)['X-Phala-Version']}`);
				return Response.json(pages[asked.length - 1]);
			}
		)
	});
	assert.deepEqual(await phala.list(), [
		{
			id: 'cvm_a',
			name: 'belege-bridge-0123456789abcdef',
			createdMs: Date.parse('2026-12-15T08:00:00Z')
		},
		{ id: 'cvm_b', name: 'belege-bridge-00000000ffffffff', createdMs: null }
	]);
	assert.deepEqual(asked, [
		'https://cloud-api.phala.com/api/v1/cvms/paginated?page=1&page_size=100 2026-01-21',
		'https://cloud-api.phala.com/api/v1/cvms/paginated?page=2&page_size=100 2026-01-21'
	]);
});

test('VM names carry the network; each launcher lists its own network’s VMs only', async () => {
	const { vmName, BRIDGE_VM } = await import('../src/phala.js');
	const hash = '0123456789abcdef'.repeat(4);
	assert.equal(vmName('testnet', hash), 'belege-bridge-0123456789abcdef');
	assert.equal(vmName('mainnet', hash), 'belege-bridge-m-0123456789abcdef');
	assert.ok(!BRIDGE_VM.testnet.test(vmName('mainnet', hash)));
	assert.ok(!BRIDGE_VM.mainnet.test(vmName('testnet', hash)));
	const items = [
		{ id: 'cvm_t', name: vmName('testnet', hash), created_at: null },
		{ id: 'cvm_m', name: vmName('mainnet', hash), created_at: null }
	];
	const answer = /** @type {typeof fetch} */ (async () => Response.json({ items, pages: 1 }));
	for (const network of /** @type {const} */ (['testnet', 'mainnet'])) {
		const phala = phalaClient({ apiKey: 'test', network, fetchImpl: answer });
		assert.deepEqual(
			(await phala.list()).map((v) => v.id),
			[network === 'testnet' ? 'cvm_t' : 'cvm_m']
		);
	}
});
