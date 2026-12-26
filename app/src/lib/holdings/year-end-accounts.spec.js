// The accounts of the lines for the annual accounts in one place (#1230):
// migration of each old setting, the proposal from the chart / SKR 03 /
// SKR 04, and what the settings page stores. Made-up charts, no real data.

import { describe, expect, it } from 'vitest';
import {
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
			realised: { gain: '2660', loss: '2150' },
			valuation: { writeDown: '4880', writeUp: '2715' },
			fx: { gain: '2660', loss: '2150' }
		});
		expect(proposedYearEndAccounts(SKR04_CHART)).toEqual({
			realised: { gain: '4840', loss: '6880' },
			valuation: { writeDown: '6280', writeUp: '4915' },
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
			realised: { gain: '4841', loss: '6881' },
			// not the one on securities: the standard chart's
			valuation: { writeDown: '6280', writeUp: '4916' },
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
		expect(one.draft.realised).toEqual({ gain: '2700', loss: '2150' });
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
		expect(s.draft.realised).toEqual({ gain: '2660', loss: '2150' });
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
