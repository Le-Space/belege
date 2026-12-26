// The accounts of the lines for the annual accounts in one place (#1230):
// migration of each old setting, the proposal from the chart / SKR 03 /
// SKR 04, and what the settings page stores. Made-up charts, no real data.

import { describe, expect, it } from 'vitest';
import {
	changedProposals,
	chartSystem,
	cleanYearEndAccounts,
	heldBackKinds,
	proposedYearEndAccounts,
	yearEndAccounts,
	yearEndToStore
} from './year-end-accounts.js';
import { cleanDatevSettings } from '../booking/settings.js';

const NONE = { realised: null, valuation: null, fx: null };

const SKR04_CHART = {
	accounts: [
		{ number: '1460', name: 'Geldtransit' },
		{ number: '1800', name: 'Bank' }
	]
};
const SKR03_CHART = {
	accounts: [
		{ number: '1360', name: 'Geldtransit' },
		{ number: '1200', name: 'Bank' }
	]
};

describe('the proposal', () => {
	it('SKR 03 without a chart, SKR 04 for an SKR 04 chart', () => {
		expect(chartSystem(null)).toBe('skr03');
		expect(chartSystem(SKR03_CHART)).toBe('skr03');
		expect(chartSystem(SKR04_CHART)).toBe('skr04');
		expect(chartSystem({ accounts: [{ number: '1800', name: 'Bank' }] })).toBe('skr04');
		expect(proposedYearEndAccounts(null)).toEqual({
			realised: { gain: '2725', loss: '2325' },
			valuation: { writeDown: '4880', writeUp: '2715' },
			fx: { gain: '2660', loss: '2150' }
		});
		expect(proposedYearEndAccounts(SKR04_CHART)).toEqual({
			realised: { gain: '4905', loss: '6905' },
			valuation: { writeDown: '6270', writeUp: '4915' },
			fx: { gain: '4840', loss: '6880' }
		});
	});

	it('the chart’s account of that name first, the standard chart for the rest', () => {
		const chart = {
			accounts: [
				...SKR04_CHART.accounts,
				{ number: '4841', name: 'Erträge aus Kursdifferenzen' },
				{ number: '6881', name: 'Aufwendungen aus Kursdifferenzen' },
				{ number: '6275', name: 'Abschreibungen auf Wertpapiere des Umlaufvermögens' },
				{ number: '4916', name: 'Erträge aus Zuschreibungen des Umlaufvermögens' }
			]
		};
		expect(proposedYearEndAccounts(chart)).toEqual({
			// the chart names no account for the disposal of current assets: the standard chart's
			realised: { gain: '4905', loss: '6905' },
			// not the one on securities: the standard chart's
			valuation: { writeDown: '6270', writeUp: '4916' },
			fx: { gain: '4841', loss: '6881' }
		});
	});

	it('shown as proposal, nothing saved: every kind held back', () => {
		const s = yearEndAccounts({}, {}, SKR04_CHART);
		expect(s.source).toBe('none');
		expect(s.saved).toEqual(NONE);
		expect(heldBackKinds(s.saved)).toEqual(['realised', 'valuation', 'fx']);
		expect(s.draft).toEqual(s.proposal);
		expect(s.proposed.valuation).toEqual({ writeDown: true, writeUp: true });
	});
});

describe('the move from before', () => {
	it('the realised accounts of the DATEV settings (#1224) count as saved', () => {
		const s = yearEndAccounts({ cryptoGainAccount: '2700', cryptoLossAccount: '2400' });
		expect(s.source).toBe('migrated');
		expect(s.saved).toEqual({ ...NONE, realised: { gain: '2700', loss: '2400' } });
		expect(s.proposed.realised).toEqual({ gain: false, loss: false });
	});

	it('the write-down accounts of the holdings settings (#1221) count as saved', () => {
		const s = yearEndAccounts({}, { datevAccounts: { writeDown: '4999', writeUp: '2799' } });
		expect(s.saved).toEqual({ ...NONE, valuation: { writeDown: '4999', writeUp: '2799' } });
	});

	it('the exchange-difference accounts of the holdings settings (#1222) count as saved', () => {
		const s = yearEndAccounts(
			{},
			{ fx: { difference: 'datev', gainAccount: '2661', lossAccount: '2151' } }
		);
		expect(s.saved).toEqual({ ...NONE, fx: { gain: '2661', loss: '2151' } });
	});

	it('books that relied on #1227’s silent fallback: the proposal, not saved', () => {
		const one = yearEndAccounts({ cryptoGainAccount: '2700' });
		expect(one.saved.realised).toBeNull();
		// the account set is kept in its field, the other shows the proposal
		expect(one.draft.realised).toEqual({ gain: '2700', loss: '2325' });
		expect(one.proposed.realised).toEqual({ gain: false, loss: true });
	});

	it('once stored here, only that counts: an emptied kind stays held back', () => {
		const datev = {
			cryptoGainAccount: '2700',
			cryptoLossAccount: '2400',
			yearEndAccounts: { realised: null, valuation: { writeDown: '4880', writeUp: '2715' } }
		};
		const s = yearEndAccounts(datev, { fx: { gainAccount: '2661', lossAccount: '2151' } });
		expect(s.source).toBe('saved');
		expect(s.saved).toEqual({ ...NONE, valuation: { writeDown: '4880', writeUp: '2715' } });
		expect(s.draft.realised).toEqual({ gain: '2725', loss: '2325' });
	});

	it('the DATEV settings keep it cleaned; a bad account is no saved kind', () => {
		expect(cleanDatevSettings({}).yearEndAccounts).toBeNull();
		expect(
			cleanDatevSettings({
				yearEndAccounts: {
					realised: { gain: ' 2660 ', loss: '2150' },
					fx: { gain: 'x', loss: '2150' }
				}
			}).yearEndAccounts
		).toEqual({ realised: { gain: '2660', loss: '2150' }, valuation: null, fx: null });
		expect(cleanYearEndAccounts('nope')).toBeNull();
	});
});

describe('what the settings page stores', () => {
	const draft = {
		realised: { gain: '2660', loss: '2150' },
		valuation: { writeDown: '4880', writeUp: '' },
		fx: { gain: '2660', loss: '2150' }
	};

	it('"Konten übernehmen" saves every kind with both fields, an incomplete one stays held back', () => {
		expect(yearEndToStore(draft, NONE, ['realised', 'valuation', 'fx'])).toEqual({
			realised: { gain: '2660', loss: '2150' },
			valuation: null,
			fx: { gain: '2660', loss: '2150' }
		});
	});

	it('the general save never confirms a proposal; it keeps what was saved, with its edits', () => {
		expect(yearEndToStore(draft, NONE, [])).toEqual(NONE);
		const saved = { ...NONE, fx: { gain: '2000', loss: '2001' } };
		expect(yearEndToStore(draft, saved, [])).toEqual({
			...NONE,
			fx: { gain: '2660', loss: '2150' }
		});
		// a saved kind whose field is emptied is held back again
		const cleared = { ...draft, fx: { gain: '', loss: '2150' } };
		expect(yearEndToStore(cleared, saved, [])).toEqual(NONE);
	});

	it('moved accounts are written unchanged by the first save', () => {
		const s = yearEndAccounts({}, { datevAccounts: { writeDown: '4999', writeUp: '2799' } });
		expect(yearEndToStore(s.draft, s.saved, [])).toEqual({
			...NONE,
			valuation: { writeDown: '4999', writeUp: '2799' }
		});
	});
});

describe('a proposal that changed (#1237)', () => {
	// DATEV's Kontenrahmen 2026: SKR 04 6280 is "Forderungsverluste (soweit unüblich hoch)",
	// 6270 the write-down of other current assets; 2660/2150 and 4840/6880 are the
	// currency-translation accounts, 2725/2325 and 4905/6905 the disposal of current assets.
	it('the realised result goes to the disposal accounts, the exchange difference stays', () => {
		const skr03 = proposedYearEndAccounts(SKR03_CHART);
		const skr04 = proposedYearEndAccounts(SKR04_CHART);
		expect(skr03.realised).toEqual({ gain: '2725', loss: '2325' });
		expect(skr03.fx).toEqual({ gain: '2660', loss: '2150' });
		expect(skr04.realised).toEqual({ gain: '4905', loss: '6905' });
		expect(skr04.fx).toEqual({ gain: '4840', loss: '6880' });
		expect(skr03.valuation).toEqual({ writeDown: '4880', writeUp: '2715' });
		expect(skr04.valuation).toEqual({ writeDown: '6270', writeUp: '4915' });
	});

	it('a chart’s own accounts by DATEV’s names, not their special variants', () => {
		const chart = {
			accounts: [
				...SKR04_CHART.accounts,
				{ number: '4840', name: 'Erträge aus der Währungsumrechnung' },
				{ number: '4847', name: 'Erträge aus der Währungsumrechnung (nicht § 256a HGB)' },
				{
					number: '4906',
					name: 'Erträge aus dem Abgang von Gegenständen des Umlaufvermögens § 3 Nr. 40 EStG'
				},
				{
					number: '4907',
					name: 'Erträge aus dem Abgang von Gegenständen des Umlaufvermögens außer Vorräte'
				},
				{
					number: '6907',
					name: 'Verluste aus dem Abgang von Gegenständen des Umlaufvermögens außer Vorräte'
				},
				{
					number: '6272',
					name: 'Abschreibungen auf Umlaufvermögen, steuerrechtlich bedingt (soweit unüblich hoch)'
				},
				{
					number: '6271',
					name: 'Abschreibungen auf sonstige Vermögensgegenstände des Umlaufvermögens (soweit unüblich hoch)'
				},
				{ number: '6280', name: 'Forderungsverluste (soweit unüblich hoch)' }
			]
		};
		expect(proposedYearEndAccounts(chart)).toEqual({
			realised: { gain: '4907', loss: '6907' },
			valuation: { writeDown: '6271', writeUp: '4915' },
			fx: { gain: '4840', loss: '6880' }
		});
	});

	it('a saved 6280 is kept and named, with what is proposed now', () => {
		const saved = {
			realised: null,
			valuation: { writeDown: '6280', writeUp: '4915' },
			fx: { gain: '4840', loss: '6880' }
		};
		const s = yearEndAccounts({ yearEndAccounts: saved }, null, SKR04_CHART);
		// nothing saved changes
		expect(s.saved).toEqual(saved);
		expect(s.draft.valuation).toEqual({ writeDown: '6280', writeUp: '4915' });
		expect(changedProposals(s.saved, SKR04_CHART)).toEqual([
			{ kind: 'valuation', field: 'writeDown', account: '6280', proposal: '6270' }
		]);
	});

	it('saved realised accounts on the currency accounts are named too, in both charts', () => {
		expect(
			changedProposals({ ...NONE, realised: { gain: '2660', loss: '2150' } }, SKR03_CHART)
		).toEqual([
			{ kind: 'realised', field: 'gain', account: '2660', proposal: '2725' },
			{ kind: 'realised', field: 'loss', account: '2150', proposal: '2325' }
		]);
		expect(
			changedProposals({ ...NONE, realised: { gain: '4840', loss: '6880' } }, SKR04_CHART)
		).toEqual([
			{ kind: 'realised', field: 'gain', account: '4840', proposal: '4905' },
			{ kind: 'realised', field: 'loss', account: '6880', proposal: '6905' }
		]);
	});

	it('nothing to say for accounts never proposed, changed since, or not saved', () => {
		expect(changedProposals(NONE, SKR04_CHART)).toEqual([]);
		expect(
			changedProposals(
				{
					realised: { gain: '4905', loss: '6905' },
					valuation: { writeDown: '6270', writeUp: '4915' },
					// the exchange difference belongs on these accounts
					fx: { gain: '4840', loss: '6880' }
				},
				SKR04_CHART
			)
		).toEqual([]);
		// 6280 was never the SKR 03 proposal
		expect(
			changedProposals({ ...NONE, valuation: { writeDown: '6280', writeUp: '2715' } }, SKR03_CHART)
		).toEqual([]);
		// accounts set before #1230 and moved count as saved: named as well
		const moved = yearEndAccounts({ cryptoGainAccount: '2660', cryptoLossAccount: '2150' });
		expect(changedProposals(moved.saved).map((c) => c.proposal)).toEqual(['2725', '2325']);
	});
});
