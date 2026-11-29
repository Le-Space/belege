// The hosted bridge's auto-stop in the app (#1059): the setting as the VM
// takes it, the secret, what the status page may say, the warning, the
// postponement, and recognising the VM's own FORGET. Made-up VMs and times.
import { describe, expect, it } from 'vitest';

import {
	SELF_STOP_REASON,
	autoStopOf,
	autoStopSecret,
	autoStopSetting,
	autoStopWarning,
	imageKnowsAutoStop,
	postponed,
	selfForgetOf,
	utcOffsetMinutes
} from './hosted-auto-stop.js';
import { forgetContent } from './hosted-vm.js';

const VM = 'a'.repeat(64);
const OTHER = 'b'.repeat(64);

describe('autoStopSetting', () => {
	it('is off without a valid quiet time or daily hour', () => {
		expect(autoStopSetting(null)).toBe(null);
		expect(autoStopSetting({ off: true })).toBe(null);
		expect(autoStopSetting({ idleMinutes: 5 })).toBe(null);
		expect(autoStopSetting({ idleMinutes: 2000 })).toBe(null);
		expect(autoStopSetting({ dailyAt: '25:00' })).toBe(null);
	});
	it('keeps what is valid, a bad zone or postponement dropped', () => {
		expect(
			autoStopSetting({ idleMinutes: 60, dailyAt: '18:30', tz: 'Europe/Berlin', postponeUntil: 9 })
		).toEqual({ idleMinutes: 60, dailyAt: '18:30', tz: 'Europe/Berlin', postponeUntil: 9 });
		expect(autoStopSetting({ dailyAt: '07:00', tz: 'no zone!', postponeUntil: -1 })).toEqual({
			idleMinutes: null,
			dailyAt: '07:00',
			tz: null,
			postponeUntil: 0
		});
	});
});

describe('the secret auto_stop', () => {
	it('carries the setting, the zone’s offset and the FORGET', () => {
		const forget = { api: 'https://api2.aleph.im', message: { type: 'FORGET' } };
		const winter = Date.parse('2026-01-14T12:00:00Z');
		const s = JSON.parse(
			autoStopSecret(
				{ idleMinutes: 30, dailyAt: '18:00', tz: 'Europe/Berlin', postponeUntil: 0 },
				{ now: winter, forget }
			)
		);
		expect(s).toEqual({
			v: 1,
			idleMinutes: 30,
			dailyAt: '18:00',
			tz: 'Europe/Berlin',
			utcOffsetMinutes: 60,
			postponeUntil: 0,
			forget
		});
		expect(utcOffsetMinutes('Europe/Berlin', Date.parse('2026-07-14T12:00:00Z'))).toBe(120);
	});
	it('is "off" without a setting or without a FORGET', () => {
		const off = { v: 1, idleMinutes: null, dailyAt: null };
		expect(JSON.parse(autoStopSecret(null))).toEqual(off);
		expect(
			JSON.parse(autoStopSecret({ idleMinutes: 30, dailyAt: null, tz: null, postponeUntil: 0 }))
		).toEqual(off);
	});
	it('the VM’s own FORGET names this one VM and our reason', () => {
		const c = forgetContent('0xpayer', VM, 1, SELF_STOP_REASON);
		expect(c).toEqual({
			address: '0xpayer',
			time: 1,
			hashes: [VM],
			aggregates: [],
			reason: SELF_STOP_REASON
		});
		expect(forgetContent('0xpayer', VM, 1).reason).toBe('belege: hosted bridge stopped');
	});
});

describe('what the status page says', () => {
	it('only a reason and a time; anything else is nothing', () => {
		expect(autoStopOf({ autoStop: { reason: 'idle', at: 100, stopping: false } })).toEqual({
			reason: 'idle',
			at: 100_000,
			stopping: false
		});
		expect(autoStopOf({ autoStop: { reason: 'rm -rf', at: 100 } })).toBe(null);
		expect(autoStopOf({ autoStop: { reason: 'idle', at: '100' } })).toBe(null);
		expect(autoStopOf({})).toBe(null);
		expect(imageKnowsAutoStop({ capabilities: { autoStop: 1 } })).toBe(true);
		expect(imageKnowsAutoStop({})).toBe(false);
	});
	it('warns ten minutes before, not while it is stopping', () => {
		const now = 1_000_000_000;
		const soon = { reason: /** @type {const} */ ('idle'), at: now + 9 * 60_000, stopping: false };
		expect(autoStopWarning(soon, now)).toBe(soon);
		expect(autoStopWarning({ ...soon, at: now + 11 * 60_000 }, now)).toBe(null);
		expect(autoStopWarning({ ...soon, stopping: true }, now)).toBe(null);
		expect(autoStopWarning(null, now)).toBe(null);
	});
	it('"1 Stunde später": an hour past the coming stop', () => {
		const now = 1_000_000_000;
		const setting = { idleMinutes: 30, dailyAt: null, tz: null, postponeUntil: 0 };
		const state = { reason: /** @type {const} */ ('idle'), at: now + 5 * 60_000, stopping: false };
		expect(postponed(setting, state, now).postponeUntil).toBe((now + 65 * 60_000) / 1000);
		expect(postponed(setting, null, now).postponeUntil).toBe((now + 60 * 60_000) / 1000);
	});
});

describe('the next opening', () => {
	it('knows the VM’s own FORGET from another one', () => {
		const forgets = [
			{ hash: '1', sender: null, reason: 'belege: hosted bridge stopped', hashes: [VM], at: 'x' },
			{ hash: '2', sender: null, reason: SELF_STOP_REASON, hashes: [OTHER], at: 'y' },
			{ hash: '3', sender: null, reason: SELF_STOP_REASON, hashes: [VM], at: 'z' }
		];
		expect(selfForgetOf(forgets, VM)?.hash).toBe('3');
		expect(selfForgetOf(forgets.slice(0, 2), VM)).toBe(null);
	});
});
