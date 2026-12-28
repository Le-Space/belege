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
	withManualBalance,
	withManualStart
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

	describe('an account that did not exist yet is told from one whose history is missing', () => {
		// Made-up accounts: what the sync, or a person, established of their start.
		/** @type {Record<string, any>[]} */
		const accounts = [
			// Wallet A: its books start on 1 Feb 2025, nothing proven of its start.
			...BOOKS.accounts.filter((a) => a.id !== 'acc-wallet-b-fil' && a.id !== 'acc-wallet-b-usdc'),
			// Wallet B, FIL: the chain's first transaction is its first booking.
			{
				...BOOKS.accounts.find((a) => a.id === 'acc-wallet-b-fil'),
				firstSeen: { at: '2026-05-01T10:00:00Z', source: 'chain', checkedOn: '2026-12-01' }
			},
			// Wallet B, USDC: on the chain since January 2026, the books start in March.
			{
				...BOOKS.accounts.find((a) => a.id === 'acc-wallet-b-usdc'),
				firstSeen: { at: '2026-01-10T08:00:00Z', source: 'chain', checkedOn: '2026-12-01' }
			},
			// Two accounts with no booking at all: one an exchange's ledger proves a start for.
			{ id: 'acc-wallet-c', kind: 'wallet', name: 'Wallet C', asset: 'FIL', decimals: 18 },
			{
				id: 'acc-exchange-d',
				kind: 'exchange',
				name: 'Exchange D',
				asset: 'FIL',
				decimals: 18,
				firstSeen: { at: '2026-08-01T00:00:00Z', source: 'ledger', checkedOn: '2026-12-01' }
			}
		];
		const view = (/** @type {string} */ date, settings = dailySettings(null)) =>
			dayView({ ...base, accounts, settings, date })
				.without.filter((w) => w.reason !== 'no-rate')
				.map((w) => [w.account, w.asset, w.reason, w.start, w.startSource]);

		it('before every start: proven ones did not exist yet, the unknown one keeps its note', () => {
			expect(view('2025-01-15')).toEqual([
				['Exchange D', 'FIL', 'not-yet', '2026-08-01', 'ledger'],
				['Wallet A', 'FIL', 'before-first', null, null],
				['Wallet B', 'FIL', 'not-yet', '2026-05-01', 'chain'],
				['Wallet B', 'USDC', 'not-yet', '2026-01-10', 'chain'],
				['Wallet C', 'FIL', 'no-bookings', null, null]
			]);
		});

		it('between the proven start and the first booking: history is missing', () => {
			expect(view('2026-02-15')).toEqual([
				['Exchange D', 'FIL', 'not-yet', '2026-08-01', 'ledger'],
				['Wallet B', 'FIL', 'not-yet', '2026-05-01', 'chain'],
				['Wallet B', 'USDC', 'history-missing', '2026-01-10', 'chain'],
				['Wallet C', 'FIL', 'no-bookings', null, null]
			]);
			// An account a ledger proves a start for, and still without a booking after it.
			expect(view('2026-09-01')).toEqual([
				['Exchange D', 'FIL', 'history-missing', '2026-08-01', 'ledger'],
				['Wallet C', 'FIL', 'no-bookings', null, null]
			]);
		});

		it('takes a person’s statement where no source proves a start, never over one', () => {
			let settings = withManualStart(dailySettings(null), 'acc-wallet-a-fil', {
				on: '2025-02-01',
				reason: ' created on that day, see the wallet’s backup note '
			});
			settings = withManualStart(settings, 'acc-wallet-b-fil', {
				on: '2020-01-01',
				reason: 'a guess'
			});
			expect(settings.starts['acc-wallet-a-fil']).toEqual({
				on: '2025-02-01',
				reason: 'created on that day, see the wallet’s backup note'
			});
			const lines = view('2025-01-15', settings);
			expect(lines[1]).toEqual(['Wallet A', 'FIL', 'not-yet', '2025-02-01', 'manual']);
			expect(lines[2]).toEqual(['Wallet B', 'FIL', 'not-yet', '2026-05-01', 'chain']);
			// Taken away again, and only complete statements are kept.
			expect(withManualStart(settings, 'acc-wallet-a-fil', null).starts).toEqual({
				'acc-wallet-b-fil': { on: '2020-01-01', reason: 'a guess' }
			});
			expect(
				dailySettings({ starts: { a: { on: '2025-2-1', reason: 'x' }, b: { on: '2025-02-01' } } })
					.starts
			).toEqual({});
		});

		it('a wallet taken over starts at its take-over, whatever the chain shows', () => {
			const taken = accounts.map((a) =>
				a.id === 'acc-wallet-b-usdc'
					? {
							...a,
							takenOver: {
								at: '2026-03-01T09:00:00+01:00',
								transactionId: 'tx-takeover',
								contra: { account: '0730' },
								setAt: '2026-12-01T10:00:00Z'
							}
						}
					: a
			);
			const line = dayView({ ...base, accounts: taken, date: '2026-02-15' }).without.find(
				(w) => w.accountId === 'acc-wallet-b-usdc'
			);
			// On the chain since January – and not the company's before March.
			expect([line?.reason, line?.start, line?.startSource]).toEqual([
				'not-yet',
				'2026-03-01',
				'takeover'
			]);
		});

		it('ignores a stored start that is no proof', () => {
			const odd = accounts.map((a) =>
				a.id === 'acc-wallet-b-fil'
					? { ...a, firstSeen: { at: 'soon', source: 'chain' } }
					: a.id === 'acc-wallet-b-usdc'
						? { ...a, firstSeen: { at: '2026-01-10T08:00:00Z', source: 'hearsay' } }
						: a
			);
			const reasons = dayView({ ...base, accounts: odd, date: '2025-01-15' }).without.map((w) => [
				w.account,
				w.asset,
				w.reason
			]);
			expect(reasons).toContainEqual(['Wallet B', 'FIL', 'before-first']);
			expect(reasons).toContainEqual(['Wallet B', 'USDC', 'before-first']);
		});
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
		).toEqual({ manual: { a: { '2026-05-10': { units: '7', reason: 'ok' } } }, starts: {} });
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
