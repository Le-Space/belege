// Writing the DATEV settings (settings.js) from a form: only what the person
// changed there, over the record as it is stored at that moment. A bookkeeping
// member and the owner who save different fields close together both keep
// theirs, and a field a later version stores is left alone.

import { layOver, patchSetting } from '../store/settings.js';
import { cleanDatevSettings, datevChanges } from './settings.js';

/**
 * @param {import('../store/repository.js').Collection} settings the sealed settings collection
 * @param {import('./settings.js').DatevSettings} before cleaned, as the form read them
 * @param {import('./settings.js').DatevSettings} after cleaned, as the form has them now
 * @returns {Promise<import('./settings.js').DatevSettings>} the settings as stored now, cleaned
 */
export async function saveDatevChanges(settings, before, after) {
	const changes = datevChanges(before, after);
	const stored = await patchSetting(settings, 'datev', (value) =>
		Object.keys(changes).length ? layOver(value, changes) : undefined
	);
	return cleanDatevSettings(stored);
}
