// Two devices saving the `loans` setting close together: a save of one
// lender leaves another lender, and the fields of the same lender it did not
// change, as stored at that moment. Names and figures are made up.
import { beforeEach, describe, expect, it } from 'vitest';

import { memoryCollection } from '../bank/test-support.js';
import { getSetting, setSetting } from '../store/settings.js';
import { cleanLoanSettings, lenderChanges } from './lenders.js';
import { createLender, saveDefaultRate, saveLender } from './mark.js';

/** @type {any} */
let store;
beforeEach(() => {
	store = { settings: memoryCollection(/** @type {any} */ ('settings')).collection };
});

const read = async () => cleanLoanSettings(await getSetting(store.settings, 'loans')).lenders;
/** The fields the lender form hands in, as it read them. @param {any} l */
const form = (l) => ({
	name: l.name,
	ibans: l.ibans,
	addresses: l.addresses,
	rates: l.rates,
	dayCount: l.dayCount,
	opening: l.opening ?? null
});

describe('saveLender', () => {
	it('two interleaved saves of different lenders both survive', async () => {
		const erika = await createLender(store, 'Erika Mustermann');
		const max = await createLender(store, 'Max Beispiel');
		// Both devices open their form on the same record.
		const [e, m] = await read();
		await saveLender(store, erika, { ...form(e), ibans: ['DE00 0000 0000 0000 0000 01'] }, e);
		await saveLender(
			store,
			max,
			{ ...form(m), rates: [{ from: '2026-01-01', percent: '2,5' }] },
			m
		);
		const [e2, m2] = await read();
		expect(e2.ibans).toEqual(['DE00000000000000000001']);
		expect(m2.rates).toEqual([{ from: '2026-01-01', percent: '2.5' }]);
	});

	it('two interleaved saves of different fields of one lender both survive', async () => {
		const id = await createLender(store, 'Erika Mustermann');
		const [owner] = await read();
		const [member] = await read();
		await saveLender(store, id, { ...form(owner), addresses: ['0xabc'] }, owner);
		await saveLender(
			store,
			id,
			{ ...form(member), opening: { cents: 123400, date: '2025-12-31', source: 'Vertrag' } },
			member
		);
		const [now] = await read();
		expect(now.addresses).toEqual(['0xabc']);
		expect(now.opening).toEqual({ cents: 123400, date: '2025-12-31', source: 'Vertrag' });
	});

	it('a lender added and a default rate saved meanwhile stay', async () => {
		const id = await createLender(store, 'Erika Mustermann');
		const [e] = await read();
		await createLender(store, 'Max Beispiel');
		await saveDefaultRate(store, '3');
		await saveLender(store, id, { ...form(e), name: 'Erika M. Mustermann' }, e);
		const stored = cleanLoanSettings(await getSetting(store.settings, 'loans'));
		expect(stored.lenders.map((l) => l.name)).toEqual(['Erika M. Mustermann', 'Max Beispiel']);
		expect(stored.defaultPercent).toBe('3');
	});

	it('a field this version does not know is kept by every writer', async () => {
		await setSetting(store.settings, 'loans', {
			lenders: [{ id: 'L1', number: 1, name: 'Erika Mustermann', later: 'kept' }],
			futureField: { a: 1 }
		});
		const [e] = await read();
		await saveLender(store, 'L1', { ...form(e), ibans: ['DE00000000000000000001'] }, e);
		await createLender(store, 'Max Beispiel');
		await saveDefaultRate(store, '2');
		const stored = await getSetting(store.settings, 'loans');
		expect(stored.futureField).toEqual({ a: 1 });
		expect(stored.lenders[0]).toMatchObject({ later: 'kept', ibans: ['DE00000000000000000001'] });
		expect(stored.lenders).toHaveLength(2);
	});

	it('says no, and writes nothing, for an empty name or another lender’s', async () => {
		const id = await createLender(store, 'Erika Mustermann');
		await createLender(store, 'Max Beispiel');
		const [e] = await read();
		const before = await getSetting(store.settings, 'loans');
		expect(await saveLender(store, id, { ...form(e), name: ' ' }, e)).toBe(false);
		expect(await saveLender(store, id, { ...form(e), name: 'max beispiel' }, e)).toBe(false);
		expect(await getSetting(store.settings, 'loans')).toEqual(before);
	});
});

describe('lenderChanges', () => {
	it('names only what differs from what the form read, as cleaned', async () => {
		await createLender(store, 'Erika Mustermann');
		const [e] = await read();
		expect(lenderChanges(e, form(e))).toEqual({});
		expect(lenderChanges(e, { ...form(e), name: 'Erika  Mustermann' })).toEqual({});
		expect(lenderChanges(e, { ...form(e), dayCount: '30/360' })).toEqual({ dayCount: '30/360' });
	});
});
