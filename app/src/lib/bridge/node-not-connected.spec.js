// A call that reaches HTTP without a token while the books know the bridge's
// node (#580): the stream to that node was not there for it. The bridge on
// this computer answers 401 then, which says nothing about this device's
// pairing – the message must say the node is not connected, never "nicht
// gekoppelt", and offer no new pairing as the way out.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createBridgeClient, setBridgeNodeKnown, setExpectedBridge } from './client.js';
import { t } from '../i18n/index.js';
import { wayOutOf } from '../help/way-out.js';

/** @param {number} status @param {any} body */
const answers = (status, body) =>
	vi.stubGlobal(
		'fetch',
		vi.fn(
			async () =>
				new Response(JSON.stringify(body), {
					status,
					headers: { 'content-type': 'application/json' }
				})
		)
	);
const failure = (/** @type {string | null} */ token = null) =>
	createBridgeClient({ token })
		.rate('ATOM', '2024-01-02')
		.catch((/** @type {any} */ e) => e);

afterEach(() => {
	vi.unstubAllGlobals();
	setBridgeNodeKnown(() => false);
	setExpectedBridge(() => null);
});

describe('HTTP’s 401 without a token', () => {
	it('the books know the bridge’s node: it is not connected right now, no new pairing', async () => {
		answers(401, { error: 'unauthorized' });
		setBridgeNodeKnown(async () => true);
		const error = await failure();
		expect(error.message).toBe(t('messages.bridge.nodeNotConnected'));
		expect(error.message).not.toBe(t('messages.bridge.notPairedHere'));
		expect(wayOutOf(error.message)?.kind).not.toBe('unknown-device');
	});

	it('the node refused it itself (bytes, not over the stream): a 401 the caller takes its other way on (#916)', async () => {
		answers(401, { error: 'not over the bridge’s node', code: 'BRIDGE_NOT_OVER_STREAM' });
		setBridgeNodeKnown(async () => true);
		const error = await failure();
		expect(error.status).toBe(401);
		expect(error.message).toBe(t('messages.bridge.notOverStream'));
		expect(wayOutOf(error.message)).toBeNull();
	});

	it('the books know no node: this device is not paired here, as before', async () => {
		answers(401, { error: 'unauthorized' });
		expect((await failure()).message).toBe(t('messages.bridge.notPairedHere'));
	});

	it('with a token: the token is unknown there, as before', async () => {
		answers(401, { error: 'unauthorized' });
		setBridgeNodeKnown(async () => true);
		expect((await failure('old')).message).toBe(t('messages.bridge.unknownDevice'));
	});

	it('the hosted bridge is the books’: where to start it', async () => {
		answers(401, { error: 'unauthorized' });
		setBridgeNodeKnown(async () => true);
		setExpectedBridge(async () => /** @type {const} */ ('aleph'));
		expect((await failure()).message).toBe(t('messages.bridge.hostedUnreachable.aleph'));
	});
});

describe('the stream was there and failed on its way', () => {
	it('says so, with its cause, and no new pairing', async () => {
		answers(503, { code: 'BRIDGE_STREAM_FAILED', cause: 'stream reset' });
		const error = await failure();
		expect(error.message).toContain(t('messages.bridge.streamFailed'));
		expect(error.message).toContain('stream reset');
	});
});
