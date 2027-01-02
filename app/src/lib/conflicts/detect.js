// "Changed on two devices at the same time": which of a person's decisions
// the newest version of a record lacks, because another device wrote the
// record without having seen them.
//
// The rule, for each thing a person decides (fields.js):
//   - a version changed it when it differs there from the version its writer
//     had before (the newest one of those it had seen);
//   - a change is settled by a later one whose writer had seen it;
//   - of the changes left, a person's whose value the newest version does not
//     have is a conflict – also when nobody decided the other version, but a
//     run wrote it: the decision would be lost without a word;
//   - automatic changes alone never are, nor two people who decided the same.
//
// Settling writes an ordinary version with `conflictSettled` (settle.js): it
// counts as a decision of the things it names, also where it kept what was
// there. So it settles them on every device; two devices that settle
// differently at the same time are asked once more.
//
// Found by reading alone: nothing here writes. Pure.

import { canonicalJson, sameValue } from '../same-value.js';
import { DECISIONS } from './fields.js';

/** @typedef {import('../store/concurrent.js').ForkedRecord} ForkedRecord */
/** @typedef {import('../store/concurrent.js').Version} Version */

/**
 * @typedef {object} Side one version, as it is shown
 * @property {string} hash
 * @property {string} at when it was decided, by that device's clock
 * @property {string} author who wrote it
 * @property {string[]} decided what a person decided there (fields.js `id`); empty: a run wrote it
 * @property {Record<string, any>} record the whole version
 */

/**
 * @typedef {object} Conflict
 * @property {string} collection
 * @property {string} id the record's
 * @property {string} key the same for the same conflict: what was shown is what is settled
 * @property {string[]} fields what the versions differ in, in the order of fields.js
 * @property {Side} current the version that counts now
 * @property {Side[]} others those it replaced
 * @property {boolean} both whether the two versions' decisions can be kept together
 */

/**
 * @param {string} collection
 * @param {ForkedRecord} forked
 * @param {{ since?: string }} [options] both versions are from this moment on (since.js)
 * @returns {Conflict | null}
 */
export function conflictOf(collection, { key: id, versions, knew }, { since = '' } = {}) {
	const decisions = DECISIONS[collection];
	if (!decisions || versions.length < 2) return null;
	const newest = versions[0];
	// A link or a receipt that is gone, or a booking a run took out: nothing to decide about.
	const whole = decisions.find((d) => d.id === 'deleted');
	if (newest.value.deleted && (!whole || whole.automatic?.(newest.value, newest.value)))
		return null;

	/** What the writer had before: the newest version they had seen. @type {(Version | undefined)[]} */
	const before = versions.map((v, i) => versions.slice(i + 1).find((w) => knew(v.hash, w.hash)));
	const apart = (/** @type {Version} */ a, /** @type {Version} */ b) =>
		a !== b && !knew(a.hash, b.hash) && !knew(b.hash, a.hash);
	const recent = (/** @type {Version} */ v) => String(v.value.updatedAt ?? '') >= since;

	/** The changes no later one settled, by decision. @type {Map<string, { version: Version, person: boolean }[]>} */
	const open = new Map();
	for (const d of decisions) {
		/** @type {{ version: Version, person: boolean }[]} */
		const changes = [];
		versions.forEach((version, i) => {
			const was = before[i]?.value;
			// The first version made the record: no decision replaced anything there.
			if (!was) return;
			const settled = version.value.conflictSettled;
			const settles =
				Array.isArray(settled?.fields) &&
				settled.fields.includes(d.id) &&
				!sameValue(settled, was.conflictSettled);
			if (!settles && sameValue(d.value(version.value), d.value(was))) return;
			changes.push({ version, person: settles || !d.automatic?.(version.value, was) });
		});
		open.set(
			d.id,
			changes.filter((c) => !changes.some((later) => knew(later.version.hash, c.version.hash)))
		);
	}
	const has = (/** @type {import('./fields.js').Decision} */ d, /** @type {Version} */ v) =>
		sameValue(d.value(v.value), d.value(newest.value));

	/** @type {Version[]} */
	const lost = [];
	/** @type {Set<string>} */
	const named = new Set();
	for (const d of decisions) {
		for (const { version, person } of open.get(d.id) ?? []) {
			if (!person || has(d, version) || !recent(version)) continue;
			if (!versions.some((v) => recent(v) && apart(v, version))) continue;
			lost.push(version);
			named.add(d.id);
		}
	}
	if (!lost.length) return null;
	// What was decided beside it, apart from it, belongs to the choice too:
	// keeping the other version would replace that in turn.
	for (const d of decisions) {
		for (const { version, person } of open.get(d.id) ?? []) {
			if (person && recent(version) && lost.some((v) => apart(v, version))) named.add(d.id);
		}
	}
	const fields = decisions.filter((d) => named.has(d.id));

	/** Who decided what, by version. @type {Map<Version, string[]>} */
	const decided = new Map();
	for (const d of fields) {
		for (const { version, person } of open.get(d.id) ?? []) {
			if (person) decided.set(version, [...(decided.get(version) ?? []), d.id]);
		}
	}
	const byId = new Map(fields.map((d) => [d.id, d]));
	const agree = (/** @type {string[]} */ of, /** @type {Version} */ a, /** @type {Version} */ b) =>
		of.every((f) => {
			const d = /** @type {import('./fields.js').Decision} */ (byId.get(f));
			return sameValue(d.value(a.value), d.value(b.value));
		});
	// Two decisions one after the other on the same device are one version: the later.
	for (const [earlier, what] of [...decided]) {
		const into = [...decided.keys()].find(
			(later) => knew(later.hash, earlier.hash) && agree(what, later, earlier)
		);
		if (!into) continue;
		decided.set(into, [...new Set([...(decided.get(into) ?? []), ...what])]);
		decided.delete(earlier);
	}
	const side = (/** @type {Version} */ v, /** @type {string[]} */ what) => ({
		hash: v.hash,
		at: String(v.value.updatedAt ?? ''),
		author: String(v.value.author ?? ''),
		decided: fields.filter((d) => what.includes(d.id)).map((d) => d.id),
		record: v.value
	});
	/** @type {Version[]} */
	const here = [];
	/** @type {Side[]} */
	const others = [];
	/** @type {Set<string>} */
	const seen = new Set();
	for (const v of versions) {
		const what = decided.get(v);
		if (!what) continue;
		if (agree(what, v, newest)) {
			here.push(v);
			continue;
		}
		// Two devices that decided the same: shown once.
		const same = canonicalJson(fields.map((d) => d.value(v.value)));
		if (seen.has(same)) continue;
		seen.add(same);
		others.push(side(v, what));
	}
	const current = here.length
		? {
				...side(
					here[0],
					here.flatMap((v) => decided.get(v) ?? [])
				),
				record: newest.value
			}
		: side(newest, []);
	return {
		collection,
		id,
		key: canonicalJson([
			fields.map((d) => [d.id, d.value(newest.value)]),
			others.map((o) => o.hash).sort()
		]),
		fields: fields.map((d) => d.id),
		current,
		others,
		both: canKeepBoth(fields, current, others)
	};
}

/**
 * Whether both versions' decisions can hold at once: each decided something
 * the other did not touch, and together they still say one thing.
 *
 * @param {import('./fields.js').Decision[]} fields
 * @param {Side} current
 * @param {Side[]} others
 */
function canKeepBoth(fields, current, others) {
	if (others.length !== 1 || !current.decided.length) return false;
	const [other] = others;
	if (fields.some((d) => d.alone)) return false;
	if (other.decided.some((f) => current.decided.includes(f))) return false;
	// Every way to say what a booking is, decided about or not (fields.js `what`).
	const record = bothOf(fields, current, other);
	const said = Object.values(DECISIONS)
		.flat()
		.filter((d) => d.what && d.value(record) !== null);
	return said.length < 2;
}

/**
 * The current record with what the other version decided.
 *
 * @param {import('./fields.js').Decision[]} fields
 * @param {Side} current
 * @param {Side} other
 */
const bothOf = (fields, current, other) => ({
	...current.record,
	...keysOf(
		fields.filter((d) => other.decided.includes(d.id)),
		other.record
	)
});

/**
 * The keys that carry these decisions, from a version; null for one it does
 * not have (the store keeps what a write leaves out).
 *
 * @param {import('./fields.js').Decision[]} fields
 * @param {Record<string, any>} record
 * @returns {Record<string, any>}
 */
export const keysOf = (fields, record) =>
	Object.fromEntries(fields.flatMap((d) => d.keys).map((k) => [k, record[k] ?? null]));
