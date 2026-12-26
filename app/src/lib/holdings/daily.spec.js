import { describe, expect, it } from 'vitest';
import { movementsOf } from './books.js';
import {
	accountRateNeeds,
	accountView,
	dailySettings,
	dayRateNeeds,
	dayView,
	monthPeriod,
	reportedDaily,
	withManualBalance
} from './daily.js';
import { accountCsv, dayCsv } from './daily-csv.js';
import { BOOKS } from './holdings.fixtures.js';

const FIL = (/** @type {string} */ a) => {
	const neg = a.startsWith('-');
	const [i, f = ''] = a.replace('-', '').split('.');
	const v = BigInt(i + f.padEnd(18, '0'));
	return (neg ? -v : v).toString();
};

const movements = movementsOf(BOOKS);
const base = {
	movements,
	accounts: BOOKS.accounts,
	transactions: BOOKS.transactions,
	settings: dailySettings(null),
	timeZone: 'Europe/Berlin'
};

describe('daily balances (#1208)', () => {
	it('values every account at the end of the day and checks it against the sources', () => {
		// the month-end balances (23:59:59 UTC) fall on 1 January in Berlin
		const view = dayView({
			...base,
			date: '2027-01-01',
			fetched: new Map([
				['FIL@2027-01-01', '4.5'],
				['USDC@2027-01-01', '0.85']
			])
		});
		expect(view.instant).toBe('2027-01-01T22:59:59.999Z');
		expect(view.lines.map((l) => [l.account, l.asset, l.units, l.cents])).toEqual([
			['Wallet A', 'FIL', FIL('7.5'), 3375],
			['Wallet B', 'FIL', FIL('6'), 2700],
			['Wallet B', 'USDC', '1000000000', 85000]
		]);
		expect(view.totalCents).toBe(91075);
		expect(view.complete).toBe(true);
		const checks = view.lines.map((l) => l.checks.map((c) => [c.source, c.ok, c.difference]));
		expect(checks[0]).toEqual([['history', true, '0']]);
		// the explorer says 5.5: a booking of 0.5 FIL is missing
		expect(checks[1]).toEqual([['explorer', false, FIL('-0.5')]]);
		expect(view.without).toEqual([]);
	});

	it('names the accounts without a balance, and those without a rate', () => {
		const view = dayView({ ...base, date: '2025-03-15' });
		expect(view.lines.map((l) => [l.account, l.units, l.cents])).toEqual([
			['Wallet A', FIL('20'), null]
		]);
		expect(view.without.map((w) => [w.account, w.asset, w.reason, w.first])).toEqual([
			['Wallet A', 'FIL', 'no-rate', '2025-02-01'],
			['Wallet B', 'FIL', 'before-first', '2026-05-01'],
			['Wallet B', 'USDC', 'before-first', '2026-03-01']
		]);
		expect(view.complete).toBe(false);
		expect(dayRateNeeds(view, BOOKS.accounts, new Map())).toEqual([
			{ key: 'FIL', symbol: 'FIL', day: '2025-03-15' }
		]);
	});

	it('takes the rate a booking of the day was valued with', () => {
		const view = dayView({ ...base, date: '2026-05-01' });
		const b = view.lines.find((l) => l.accountId === 'acc-wallet-b-fil');
		expect(b?.rate).toBe('1');
		expect(b?.cents).toBe(750);
		expect(b?.change).toBe(FIL('7.5'));
	});

	it('shows one account day by day, newest first, with a balance typed by hand', () => {
		const settings = withManualBalance(dailySettings(null), 'acc-wallet-b-fil', '2026-05-10', {
			units: FIL('7'),
			reason: '  read from the provider’s page '
		});
		expect(settings.manual['acc-wallet-b-fil']['2026-05-10'].reason).toBe(
			'read from the provider’s page'
		);
		const view = accountView({
			...base,
			settings,
			accountId: 'acc-wallet-b-fil',
			...monthPeriod('2026-05-01', '2027-01-15')
		});
		expect(view?.days).toHaveLength(31);
		expect(view?.days[0].date).toBe('2026-05-31');
		expect(view?.days.at(-1)).toMatchObject({ date: '2026-05-01', count: 1, cents: 750 });
		const tenth = view?.days.find((d) => d.date === '2026-05-10');
		expect(tenth?.checks.map((c) => [c.source, c.ok, c.difference, c.reason])).toEqual([
			['manual', false, FIL('-0.5'), 'read from the provider’s page']
		]);
		expect(accountRateNeeds(/** @type {any} */ (view), BOOKS.accounts)).toHaveLength(30);
		expect(withManualBalance(settings, 'acc-wallet-b-fil', '2026-05-10', null).manual).toEqual({});
	});

	it('marks the days before the first booking as without a balance', () => {
		const view = accountView({
			...base,
			accountId: 'acc-wallet-b-usdc',
			from: '2026-02-27',
			to: '2026-03-02'
		});
		// 2026 is no leap year: 27 Feb to 2 March are four days
		expect(view?.days.map((d) => d.units)).toEqual(['1000000000', '1000000000', null, null]);
		expect(view?.first).toBe('2026-03-01');
	});

	it('keeps only valid balances typed by hand', () => {
		expect(
			dailySettings({
				manual: {
					a: {
						'2026-05-10': { units: '7', reason: 'ok' },
						'2026-5-1': { units: '7', reason: 'bad date' },
						'2026-05-11': { units: '7.5', reason: 'not units' },
						'2026-05-12': { units: '7', reason: ' ' }
					},
					b: 'nothing'
				}
			})
		).toEqual({ manual: { a: { '2026-05-10': { units: '7', reason: 'ok' } } } });
	});

	it('reports every month-end balance, the last sync and the balances by hand', () => {
		const settings = withManualBalance(dailySettings(null), 'acc-wallet-b-usdc', '2026-03-31', {
			units: '1000000000',
			reason: 'statement of the provider'
		});
		expect(
			reportedDaily(BOOKS.accounts, settings, 'Europe/Berlin').map((b) => [
				b.account,
				b.source,
				b.at
			])
		).toEqual([
			['acc-wallet-a-fil', 'history', '2026-12-31T23:59:59.999Z'],
			['acc-wallet-a-fil', 'sync', '2027-01-15T23:59:59.999Z'],
			['acc-wallet-b-fil', 'explorer', '2026-12-31T23:59:59.999Z'],
			['acc-wallet-b-usdc', 'manual', '2026-03-31T21:59:59.999Z']
		]);
	});

	it('a period ends today at the latest', () => {
		expect(monthPeriod('2027-01-03', '2027-01-15')).toEqual({
			from: '2027-01-01',
			to: '2027-01-15'
		});
		expect(monthPeriod('2026-02-10', '2027-01-15')).toEqual({
			from: '2026-02-01',
			to: '2026-02-28'
		});
	});
});

describe('daily balances as CSV (#1208)', () => {
	it('one date: every account with the facts of the day on each row', () => {
		const view = dayView({
			...base,
			date: '2027-01-01',
			fetched: new Map([
				['FIL@2027-01-01', '4.5'],
				['USDC@2027-01-01', '0.85']
			])
		});
		const lines = dayCsv(view).replace('\uFEFF', '').trim().split('\r\n');
		expect(lines[0].split(';').slice(0, 7)).toEqual([
			'datum',
			'zeitzone',
			'tagesende_utc',
			'konto',
			'sachkonto',
			'asset',
			'saldo'
		]);
		expect(lines).toHaveLength(4);
		expect(lines[2]).toBe(
			'2027-01-01;Europe/Berlin;2027-01-01T22:59:59.999Z;Wallet B;;FIL;6;0;4,5;27,00;explorer;5,5;-0,5;'
		);
	});

	it('one account: oldest first, the days before the first booking left out', () => {
		const view = accountView({
			...base,
			accountId: 'acc-wallet-b-usdc',
			from: '2026-02-27',
			to: '2026-03-02'
		});
		const lines = accountCsv(/** @type {any} */ (view))
			.trim()
			.split('\r\n');
		expect(lines.slice(1)).toEqual([
			'2026-03-01;Europe/Berlin;Wallet B;USDC;1000;1000;1;1;1000,00;;;;',
			'2026-03-02;Europe/Berlin;Wallet B;USDC;1000;0;0;;;;;;'
		]);
	});
});
