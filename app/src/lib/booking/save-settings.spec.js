// Two devices saving the DATEV settings close together (the owner and a
// bookkeeping member): each writes only what its form changed, over the
// record as stored at that moment. Numbers are made up.
import { beforeEach, describe, expect, it } from 'vitest';

import { memoryCollection } from '../bank/test-support.js';
import { getSetting, setSetting } from '../store/settings.js';
import { saveDatevChanges } from './save-settings.js';
import { cleanDatevSettings, datevChanges } from './settings.js';

/** @type {any} */
let settings;
beforeEach(() => {
	settings = memoryCollection(/** @type {any} */ ('settings')).collection;
});

/** What a form read: the stored record, cleaned. */
const read = async () => cleanDatevSettings(await getSetting(settings, 'datev'));

describe('saveDatevChanges', () => {
	it('two interleaved saves of different fields both survive', async () => {
		await setSetting(settings, 'datev', { clientNumber: '12', suspenseAccount: '1590' });
		// Both devices open the page on the same record.
		const owner = await read();
		const member = await read();
		await saveDatevChanges(settings, owner, { ...owner, clientNumber: '34' });
		await saveDatevChanges(settings, member, { ...member, suspenseAccount: '1599' });
		expect(await read()).toMatchObject({ clientNumber: '34', suspenseAccount: '1599' });
	});

	it('of a group only the fields changed: tax keys, private share, loan accounts', async () => {
		await setSetting(settings, 'datev', {
			loanAccounts: { loan: '0730', interest: '2110', accrued: '1700' }
		});
		const owner = await read();
		const member = await read();
		await saveDatevChanges(settings, owner, {
			...owner,
			taxKeys: { ...owner.taxKeys, input19: '401' },
			privateShare: { ...owner.privateShare, mobile: 20 },
			loanAccounts: { loan: '0731', interest: '2110', accrued: '1700' }
		});
		await saveDatevChanges(settings, member, {
			...member,
			taxKeys: { ...member.taxKeys, output7: '86' },
			privateShare: { ...member.privateShare, account: '1880' },
			loanAccounts: { loan: '0730', interest: '2115', accrued: '1700' }
		});
		expect(await read()).toMatchObject({
			taxKeys: { input19: '401', output7: '86' },
			privateShare: { account: '1880', mobile: 20, landline: 0 },
			loanAccounts: { loan: '0731', interest: '2115', accrued: '1700' }
		});
	});

	it('a kind of the year-end accounts saved on one device stays when another saves another', async () => {
		const owner = await read();
		const member = await read();
		expect(owner.yearEndAccounts).toBeNull();
		await saveDatevChanges(settings, owner, {
			...owner,
			yearEndAccounts: { realised: { gain: '2725', loss: '2325' }, valuation: null, fx: null }
		});
		await saveDatevChanges(settings, member, {
			...member,
			yearEndAccounts: { realised: null, valuation: null, fx: { gain: '2660', loss: '2150' } }
		});
		expect((await read()).yearEndAccounts).toEqual({
			realised: { gain: '2725', loss: '2325' },
			valuation: null,
			fx: { gain: '2660', loss: '2150' }
		});
	});

	it('a field this version does not know is kept, on the record and in a group', async () => {
		await setSetting(settings, 'datev', {
			clientNumber: '12',
			futureField: { a: 1 },
			taxKeys: { input19: '9', later: '77' }
		});
		const form = await read();
		await saveDatevChanges(settings, form, {
			...form,
			clientNumber: '34',
			taxKeys: { ...form.taxKeys, input19: '401' }
		});
		expect(await getSetting(settings, 'datev')).toEqual({
			clientNumber: '34',
			futureField: { a: 1 },
			taxKeys: { input19: '401', later: '77' }
		});
	});

	it('nothing changed: nothing is written, and the defaults do not land in the record', async () => {
		const form = await read();
		expect(datevChanges(form, form)).toEqual({});
		await saveDatevChanges(settings, form, form);
		expect(await getSetting(settings, 'datev')).toBeNull();
		await saveDatevChanges(settings, form, { ...form, vatPeriod: 'month' });
		expect(await getSetting(settings, 'datev')).toEqual({ vatPeriod: 'month' });
	});

	it('answers the settings as stored now: with what the other device saved', async () => {
		const owner = await read();
		const member = await read();
		await saveDatevChanges(settings, owner, { ...owner, ownVatId: 'DE000000000' });
		const now = await saveDatevChanges(settings, member, { ...member, smallBusiness: true });
		expect(now).toMatchObject({ ownVatId: 'DE000000000', smallBusiness: true });
	});
});
