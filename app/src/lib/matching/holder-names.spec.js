// "Von deinen Banken gemeldet" (#29): the account holders the banks name are
// offered as company names – once per name, never one already known or
// refused. Made-up names and accounts.
import { describe, expect, it } from 'vitest';

import { holderNameOffers } from './holder-names.js';
import { cleanMatchingSettings } from './classify.js';
import { rejectHolderName } from './actions.js';
import { memoryCollection } from '../bank/test-support.js';
import { getSetting } from '../store/settings.js';

const accounts = [
	{ id: 'A', name: 'Konto A', holder: 'BEISPIEL GMBH' },
	{ id: 'B', name: 'Konto B', holder: 'Beispiel  GmbH' },
	{ id: 'C', name: 'Konto C', holder: 'Erika Mustermann' },
	{ id: 'D', name: 'Konto D' },
	{ id: 'E', name: 'Konto E', holder: 'Alt AG', deleted: true }
];

describe('holderNameOffers', () => {
	it('one offer per name, with the accounts it holds; none without a holder', () => {
		const offers = holderNameOffers({ accounts });
		expect(offers.map((o) => [o.name, o.accounts.map((a) => a.id)])).toEqual([
			['BEISPIEL GMBH', ['A', 'B']],
			['Erika Mustermann', ['C']]
		]);
	});

	it('not a name already among the company names, in either spelling', () => {
		expect(
			holderNameOffers({ accounts, companyNames: ['Beispiel GmbH'] }).map((o) => o.name)
		).toEqual(['Erika Mustermann']);
		// "Beispiel" alone is the company too (legal form dropped).
		expect(holderNameOffers({ accounts, companyNames: ['Beispiel'] }).map((o) => o.name)).toEqual([
			'Erika Mustermann'
		]);
	});

	it('not one of the own names, nor one a person refused', () => {
		expect(
			holderNameOffers({
				accounts,
				ownNames: ['erika mustermann'],
				notCompanyNames: ['BEISPIEL GMBH']
			})
		).toEqual([]);
	});

	it('"Nicht meine Firma" is kept, once', async () => {
		const settings = memoryCollection('settings').collection;
		const events = memoryCollection('events').collection;
		const store = /** @type {any} */ ({ settings, events });
		await rejectHolderName(store, 'Erika Mustermann');
		await rejectHolderName(store, 'Erika Mustermann');
		const clean = cleanMatchingSettings(await getSetting(settings, 'matching'));
		expect(clean.notCompanyNames).toEqual(['Erika Mustermann']);
	});
});
