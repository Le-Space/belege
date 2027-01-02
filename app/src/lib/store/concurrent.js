// Versions of a record that were written at the same time, apart: none of
// their writers had seen the other's. OrbitDB keeps one of them as the newest
// (LastWriteWins, sealed-documents.js); this tells which others there were.
//
// Neither the clock nor the time of day says so. An entry's clock is higher
// than that of every entry it links to, but a device that was offline and
// wrote more has the higher clock without having seen anything. Only the
// links do: an entry names the log's heads at its writing (`next`), so what
// can be reached from it is what its writer had.
//
// Reached or not is asked for many pairs, so the log is gone through once,
// oldest first, and every entry gets a short list of numbers: how far along
// each chain of entries its writer had read. A chain is a row of entries each
// of which had seen the one before; there are about as many as devices that
// wrote apart. Pure, and no read of its own: the entries are those the index
// was just built from.

/** @typedef {{ hash: string, next: string[], clock: { time: number }, payload: { op: string, key: string, value: any } }} LogEntry */

/**
 * @typedef {object} Version
 * @property {string} hash
 * @property {any} value the record as it was written
 */

/**
 * @typedef {object} ForkedRecord a record with versions written apart
 * @property {string} key
 * @property {Version[]} versions every version, newest first as the log orders them
 * @property {(later: string, earlier: string) => boolean} knew whether the writer of `later` had `earlier`, by hash
 */

/**
 * Who had seen what, over a whole log.
 *
 * @param {Pick<LogEntry, 'hash' | 'next' | 'clock'>[]} entries all of them, members taken out included:
 *   they carry the links
 * @returns {{ chains: number, knew: (later: string, earlier: string) => boolean } | null}
 *   null when an entry links to one that is not there: then nothing can be said
 */
export function ancestry(entries) {
	/** @type {Map<string, { seen: number[], chain: number }>} */
	const at = new Map();
	/** How many entries each chain has. @type {number[]} */
	const length = [];
	// An entry's clock is higher than that of all it links to.
	for (const entry of [...entries].sort((a, b) => a.clock.time - b.clock.time)) {
		const seen = new Array(length.length).fill(0);
		for (const hash of entry.next) {
			const parent = at.get(hash);
			if (!parent) return null;
			for (let i = 0; i < parent.seen.length; i++) {
				if (parent.seen[i] > seen[i]) seen[i] = parent.seen[i];
			}
		}
		let chain = length.findIndex((n, i) => seen[i] === n);
		if (chain < 0) chain = length.push(0) - 1;
		seen[chain] = ++length[chain];
		at.set(entry.hash, { seen, chain });
	}
	return {
		chains: length.length,
		knew: (later, earlier) => {
			const a = at.get(later);
			const b = at.get(earlier);
			if (!a || !b || later === earlier) return false;
			return (a.seen[b.chain] ?? 0) >= b.seen[b.chain];
		}
	};
}

/**
 * The records with two versions written apart, both since `since`.
 *
 * @param {LogEntry[]} entries the whole log
 * @param {LogEntry[]} counted those of it that count, newest first
 * @param {string} since ISO 8601, compared with the versions' `updatedAt`
 * @returns {Map<string, ForkedRecord>}
 */
export function forkedRecords(entries, counted, since) {
	/** @type {Map<string, ForkedRecord>} */
	const found = new Map();
	const isRecent = (/** @type {any} */ value) => String(value?.updatedAt ?? '') >= since;
	/** @type {Map<string, LogEntry[]>} */
	const byKey = new Map();
	for (const entry of counted) {
		const { op, key, value } = entry.payload;
		// Two of them recent, or there is nothing to tell: most records end here.
		if (op !== 'PUT' || !isRecent(value)) continue;
		const list = byKey.get(key);
		if (list) list.push(entry);
		else byKey.set(key, [entry]);
	}
	for (const [key, list] of byKey) if (list.length < 2) byKey.delete(key);
	if (!byKey.size) return found;
	const lineage = ancestry(entries);
	if (!lineage || lineage.chains < 2) return found;
	for (const [key, recent] of byKey) {
		// In a row where each had seen the next older one, each had seen all of them.
		if (recent.every((e, i) => i === 0 || lineage.knew(recent[i - 1].hash, e.hash))) continue;
		found.set(key, { key, versions: [], knew: () => false });
	}
	if (!found.size) return found;
	for (const { hash, payload } of counted) {
		if (payload.op === 'PUT') found.get(payload.key)?.versions.push({ hash, value: payload.value });
	}
	for (const record of found.values()) {
		// Only the pairs are kept, not the whole log's numbers.
		/** @type {Map<string, Set<string>>} */
		const had = new Map();
		for (const a of record.versions) {
			had.set(
				a.hash,
				new Set(record.versions.filter((b) => lineage.knew(a.hash, b.hash)).map((b) => b.hash))
			);
		}
		record.knew = (later, earlier) => had.get(later)?.has(earlier) ?? false;
	}
	return found;
}

/**
 * The same record with one more version, written here: its writer had all the others.
 *
 * @param {ForkedRecord} record
 * @param {Version} version
 * @returns {ForkedRecord}
 */
export function withOwnVersion(record, version) {
	const before = new Set(record.versions.map((v) => v.hash));
	return {
		key: record.key,
		versions: [version, ...record.versions],
		knew: (later, earlier) =>
			later === version.hash ? before.has(earlier) : record.knew(later, earlier)
	};
}
