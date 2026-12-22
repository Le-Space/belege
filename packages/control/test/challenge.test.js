// SPDX-License-Identifier: AGPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	challengeHash,
	checkChallenge,
	createNonceGuard,
	issueChallenge,
	newSecret,
	toAscii
} from '../src/challenge.js';
import { madeUpKey } from './support.js';

const secret = madeUpKey(7);
const now = new Date('2026-12-22T10:00:00.400Z');
const fields = /** @type {[string, string][]} */ ([
	['Account', '0x00000000000000000000000000000000000000aa'],
	['Chain', 'ethereum (mainnet)'],
	['Period', '2026-01-01 to 2026-03-31'],
	['Account holder', 'Wolkenfabrik Hosting GmbH']
]);
const issue = (o = {}) =>
	issueChallenge({
		secret,
		domain: 'api.example.com',
		purpose: 'Kontoauszug (account statement)',
		fields,
		now,
		random: madeUpKey(1).slice(0, 16),
		...o
	});

test('a challenge reads as plain lines and comes back with what it was issued for', () => {
	const c = issue();
	assert.equal(c.issuedAt, '2026-12-22T10:00:00.000Z');
	assert.equal(c.expiresAt, '2026-12-22T10:10:00.000Z');
	assert.match(c.nonce, /^(01){16}[0-9a-f]{32}$/);
	assert.equal(
		c.text,
		[
			'api.example.com asks you to sign this message to show that you control the account below.',
			'Signing costs nothing, moves no funds and authorises no payment.',
			'',
			'Purpose: Kontoauszug (account statement)',
			'Account: 0x00000000000000000000000000000000000000aa',
			'Chain: ethereum (mainnet)',
			'Period: 2026-01-01 to 2026-03-31',
			'Account holder: Wolkenfabrik Hosting GmbH',
			'Issued at: 2026-12-22T10:00:00.000Z',
			'Expires at: 2026-12-22T10:10:00.000Z',
			`Nonce: ${c.nonce}`
		].join('\n')
	);
	const back = checkChallenge({
		secret,
		domain: 'api.example.com',
		text: c.text,
		now: new Date('2026-12-22T10:09:59Z')
	});
	assert.deepEqual(back, {
		purpose: 'Kontoauszug (account statement)',
		fields: Object.fromEntries(fields),
		issuedAt: c.issuedAt,
		expiresAt: c.expiresAt,
		nonce: c.nonce
	});
	// Line ends a wallet turned into CRLF read the same.
	assert.equal(
		checkChallenge({ secret, domain: 'api.example.com', text: c.text.replace(/\n/g, '\r\n'), now })
			.nonce,
		c.nonce
	);
	assert.match(challengeHash(c.text), /^[0-9a-f]{64}$/);
});

test('a changed line, another secret or another domain makes it invalid; past its expiry it is expired', () => {
	const c = issue();
	const check =
		(/** @type {string} */ text, o = {}) =>
		() =>
			checkChallenge({ secret, domain: 'api.example.com', text, now, ...o });
	const code = (/** @type {string} */ c) => (/** @type {any} */ e) => e.code === c;
	assert.throws(check(c.text.replace('Wolkenfabrik', 'Stromwerk')), code('challenge-invalid'));
	assert.throws(check(c.text.replace('10:10:00', '11:10:00')), code('challenge-invalid'));
	assert.throws(check(c.text.replace(/Nonce: ./, 'Nonce: f')), code('challenge-invalid'));
	assert.throws(check(c.text, { secret: madeUpKey(8) }), code('challenge-invalid'));
	assert.throws(check(c.text, { domain: 'other.example.com' }), code('challenge-invalid'));
	assert.throws(
		check(
			c.text
				.split('\n')
				.filter((l) => !l.startsWith('Chain'))
				.join('\n')
		),
		code('challenge-invalid')
	);
	assert.throws(check(`${c.text}\nExtra: line`), code('challenge-invalid'));
	assert.throws(check(''), code('challenge-invalid'));
	assert.throws(check(/** @type {any} */ (42)), code('challenge-invalid'));
	assert.throws(
		check(c.text, { now: new Date('2026-12-22T10:10:00Z') }),
		code('challenge-expired')
	);
});

test('what goes into a challenge is checked', () => {
	assert.throws(() => issue({ secret: new Uint8Array(16) }), /32 bytes/);
	assert.throws(() => issue({ domain: 'Not A Host' }), /domain/);
	assert.throws(() => issue({ fields: [['Nonce', 'x']] }), /label/);
	assert.throws(() => issue({ fields: [['Account', 'a\nNonce: 00']] }), /one line/);
	assert.throws(
		() =>
			issue({
				fields: [
					['Account', 'a'],
					['Account', 'b']
				]
			}),
		/each once/
	);
	assert.throws(() => issue({ ttl: 7200 }), /ttl/);
	assert.equal(newSecret().length, 32);
	assert.notEqual(
		issueChallenge({ secret, domain: 'api.example.com', purpose: 'x', fields: [] }).nonce,
		issueChallenge({ secret, domain: 'api.example.com', purpose: 'x', fields: [] }).nonce
	);
});

test('the nonce guard lets a nonce through once, until it expires', () => {
	const g = createNonceGuard();
	const c = issue();
	assert.equal(g.use(c.nonce, c.expiresAt, now), true);
	assert.equal(g.use(c.nonce, c.expiresAt, now), false);
	assert.equal(g.size, 1);
	// After its expiry it is forgotten: the challenge itself is expired by then.
	assert.equal(g.use('other', '2026-12-22T11:00:00Z', new Date('2026-12-22T10:30:00Z')), true);
	assert.equal(g.size, 1);
});

test('a challenge is plain ASCII: names go in through toAscii', () => {
	assert.equal(toAscii('Müller & Söhne GmbH – Straße 1'), 'Mueller & Soehne GmbH - Strasse 1');
	assert.equal(toAscii('Café  Ørsted\tŁódź'), 'Cafe Orsted Lodz');
	assert.equal(toAscii('株式会社'), '????');
	assert.throws(() => issue({ fields: [['Account holder', 'Müller GmbH']] }), /ASCII/);
	const c = issue({ fields: [['Account holder', toAscii('Müller GmbH')]] });
	assert.throws(
		() =>
			checkChallenge({
				secret,
				domain: 'api.example.com',
				text: c.text.replace('Mueller', 'Müller'),
				now
			}),
		(/** @type {any} */ e) => e.code === 'challenge-invalid'
	);
});
