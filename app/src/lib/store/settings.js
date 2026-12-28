// Settings: small records in the sealed `settings` collection, one per key.
// The bridge token lives here, never in localStorage.

/**
 * @param {import('./repository.js').Collection} settings
 * @param {string} key
 * @returns {Promise<any>}
 */
export async function getSetting(settings, key) {
	const [record] = await settings.list({ where: (r) => r.key === key });
	return record?.value ?? null;
}

/**
 * @param {import('./repository.js').Collection} settings
 * @param {string} key
 * @param {unknown} value `null` clears it
 */
export async function setSetting(settings, key, value) {
	const [record] = await settings.list({ where: (r) => r.key === key });
	return settings.put({ ...(record ?? {}), key, value });
}

/**
 * A setting changed, not replaced: the stored value is read right before the
 * write and `change` says what it becomes – so a writer lays what it changed
 * over what another device wrote meanwhile, and what it does not know stays.
 * Nothing is written when `change` returns `undefined`.
 *
 * Two devices that write before each other's entry arrived still resolve by
 * the last write of the whole record.
 *
 * @param {import('./repository.js').Collection} settings
 * @param {string} key
 * @param {(stored: any) => unknown} change the stored value (null for none) → the next one
 * @returns {Promise<any>} the value as it is stored now
 */
export async function patchSetting(settings, key, change) {
	const [record] = await settings.list({ where: (r) => r.key === key });
	const stored = record?.value ?? null;
	const value = change(stored);
	if (value === undefined) return stored;
	await settings.put({ ...(record ?? {}), key, value });
	return value;
}

/** @param {unknown} v @returns {v is Record<string, any>} */
const plain = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/**
 * The fields of `after` that differ from `before`, group by group: of a
 * group (an object in both) only its changed fields; a list counts as one
 * value. Empty when nothing changed. Pure.
 *
 * @param {Record<string, any>} before
 * @param {Record<string, any>} after
 * @returns {Record<string, any>}
 */
export function changedFields(before, after) {
	/** @type {Record<string, any>} */
	const out = {};
	for (const [k, value] of Object.entries(after)) {
		const was = before?.[k];
		if (plain(value) && plain(was)) {
			const inner = changedFields(was, value);
			if (Object.keys(inner).length) out[k] = inner;
		} else if (JSON.stringify(value) !== JSON.stringify(was)) out[k] = value;
	}
	return out;
}

/**
 * `changes` (changedFields) laid over a stored value: the fields named are
 * set, a group's fields one by one; everything else – the fields another
 * device changed, the fields this version does not know – stays. Pure.
 *
 * @param {unknown} stored
 * @param {Record<string, any>} changes
 * @returns {Record<string, any>}
 */
export function layOver(stored, changes) {
	/** @type {Record<string, any>} */
	const out = plain(stored) ? { ...stored } : {};
	for (const [k, value] of Object.entries(changes))
		out[k] = plain(value) ? layOver(out[k], value) : value;
	return out;
}

/**
 * A setting's newest value as `writer` wrote it: the settings log walked
 * newest first, entries by anyone else – a member – passed over. Null when
 * that writer never wrote it, or cleared it.
 *
 * @param {any} db the settings database (OrbitDB)
 * @param {string} key the setting
 * @param {string} writer an identity id: the books' own (#627)
 */
export async function settingWrittenBy(db, key, writer) {
	for await (const entry of db.log.iterator()) {
		const record = entry.payload?.value;
		if (entry.payload?.op !== 'PUT' || record?.key !== key) continue;
		if ((await db.access.writerOf(entry)) !== writer) continue;
		return record.deleted ? null : (record.value ?? null);
	}
	return null;
}
