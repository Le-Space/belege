// Reading the conflicts of the open books, and settling one (detect.js).
//
// Settling writes one ordinary version: the chosen version's decisions over
// the record as it is now, and `conflictSettled` – when, what it was about and
// which versions were there to choose from. Nothing in the log goes away, and
// nothing but a person's click writes.

import { recordEvent } from '../activity/events.js';
import { t } from '../i18n/index.js';
import { conflictOf, keysOf } from './detect.js';
import { DECISIONS } from './fields.js';
import { FORKS_IN, FORKS_SINCE } from './since.js';

/** @typedef {import('./detect.js').Conflict} Conflict */
/** @typedef {import('../store/repository.js').Collection} Collection */

/**
 * @param {Collection} collection
 * @param {{ since?: string }} [options]
 * @returns {Promise<Conflict[]>}
 */
async function conflictsIn(collection, { since = FORKS_SINCE } = {}) {
	const forked = (await collection.forks?.()) ?? [];
	return forked.flatMap((f) => conflictOf(collection.name, f, { since }) ?? []);
}

/**
 * Every open conflict of the books, the newest first. Writes nothing.
 *
 * @param {Record<string, any>} store
 * @param {{ since?: string }} [options]
 * @returns {Promise<Conflict[]>}
 */
export async function openConflicts(store, options) {
	const found = await Promise.all(
		FORKS_IN.map((name) => (store[name] ? conflictsIn(store[name], options) : []))
	);
	const last = (/** @type {Conflict} */ c) =>
		[c.current, ...c.others]
			.map((s) => s.at)
			.sort()
			.at(-1);
	return found.flat().sort((a, b) => ((last(a) ?? '') < (last(b) ?? '') ? 1 : -1));
}

/**
 * Keep one version, or both where they go together.
 *
 * @param {Record<string, any>} store
 * @param {Pick<Conflict, 'collection' | 'id' | 'key'>} shown the conflict as the person saw it
 * @param {'current' | 'both' | string} keep the version that counts now, both, or another one's hash
 * @param {{ since?: string, now?: () => Date }} [options]
 * @returns {Promise<import('../store/repository.js').StoredRecord>}
 */
export async function settleConflict(
	store,
	shown,
	keep,
	{ since = FORKS_SINCE, now = () => new Date() } = {}
) {
	/** @type {Collection} */
	const collection = store[shown.collection];
	const conflict = (await conflictsIn(collection, { since })).find((c) => c.id === shown.id);
	// Something came meanwhile: the person looks again at what there is now.
	if (!conflict || conflict.key !== shown.key) throw new Error(t('conflict.changed'));
	const fields = DECISIONS[shown.collection].filter((d) => conflict.fields.includes(d.id));
	/** @type {Record<string, any>} */
	let patch = {};
	if (keep === 'both') {
		if (!conflict.both) throw new Error('These versions do not go together.');
		const [other] = conflict.others;
		patch = keysOf(
			fields.filter((d) => other.decided.includes(d.id)),
			other.record
		);
	} else if (keep !== 'current') {
		const other = conflict.others.find((o) => o.hash === keep);
		if (!other) throw new Error(`No version ${keep}`);
		patch = keysOf(fields, other.record);
	}
	if ('deleted' in patch) patch.deleted = patch.deleted === true;
	const record = await collection.put({
		id: conflict.id,
		...patch,
		conflictSettled: {
			at: now().toISOString(),
			fields: conflict.fields,
			versions: [conflict.current, ...conflict.others].map((s) => s.hash)
		}
	});
	await recordEvent(store.events, 'decision', {
		action: 'conflict-settled',
		kept: keep === 'current' || keep === 'both' ? keep : 'other',
		fields: conflict.fields,
		...(shown.collection === 'transactions' ? { transactionId: conflict.id } : {}),
		...(shown.collection === 'receipts' ? { receiptId: conflict.id } : {}),
		...(shown.collection === 'matches'
			? {
					matchId: conflict.id,
					transactionId: record.transactionId,
					receiptId: record.receiptId
				}
			: {})
	});
	return record;
}
